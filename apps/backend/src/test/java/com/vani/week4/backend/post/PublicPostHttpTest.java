package com.vani.week4.backend.post;

import com.vani.week4.backend.auth.security.JwtTokenProvider;
import com.vani.week4.backend.interaction.entity.Like;
import com.vani.week4.backend.interaction.service.LikeService;
import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.post.entity.PostContent;
import com.vani.week4.backend.post.entity.PostStatus;
import com.vani.week4.backend.support.fixture.CommentFixture;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.support.fixture.UserFixture;
import com.vani.week4.backend.user.entity.User;
import com.vani.week4.backend.comment.entity.Comment;
import com.vani.week4.backend.comment.service.CommentService;
import com.vani.week4.backend.infra.S3.S3Service;
import com.vani.week4.backend.interaction.repository.LikeRepository;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.post.service.PostService;
import java.util.concurrent.CompletableFuture;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

import java.net.URI;
import java.util.List;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:public-posts;MODE=MySQL")
@ActiveProfiles("test")
@AutoConfigureMockMvc
@Transactional
class PublicPostHttpTest {
    private static final String POSTS = "/api/v1/posts";
    private static final String DETAIL = POSTS + "/post-1";
    private static final String COMMENTS = DETAIL + "/comments";
    private static final String IMAGE = "https://example.invalid/users/internal-author/post/image.png";

    @Autowired MockMvc mvc;
    @Autowired EntityManager em;
    @Autowired JwtTokenProvider tokens;
    @Value("${jwt.secret}") String secret;
    @MockBean LikeService counts;
    @MockBean S3Presigner signer;
    private Post post;
    private User reader;
    private String token;

    @BeforeEach
    void setUp() throws Exception {
        var signed = mock(PresignedGetObjectRequest.class);
        when(signed.url()).thenReturn(URI.create(IMAGE).toURL());
        when(signer.presignGetObject(ArgumentMatchers.<Consumer<GetObjectPresignRequest.Builder>>any()))
                .thenReturn(signed);
        User author = User.createUser("internal-author", "author", "users/internal-author/profile/photo.png");
        reader = UserFixture.user("internal-reader", "reader");
        em.persist(author);
        em.persist(reader);
        post = PostFixture.post(author);
        post.setPostContent(PostContent.builder().post(post).content("visible")
                .postImageKey("users/internal-author/post/image.png").build());
        em.persist(post);
        var root = CommentFixture.rootComment(post, author);
        em.persist(root);
        em.persist(Comment.builder().id("reply").post(post).user(author).content("reply")
                .parentId(root.getId()).commentGroup(root.getCommentGroup()).depth(1).build());
        em.persist(new Like(reader, post));
        em.flush();
        token = tokens.generateAccessToken(reader.getId(), reader.getUserRole());
    }

    @ParameterizedTest
    @ValueSource(strings = {POSTS, DETAIL, COMMENTS})
    void guestsSeeContentWithoutPrivateIdentifiers(String path) throws Exception {
        var response = mvc.perform(get(path)).andExpect(status().isOk())
                .andExpect(jsonPath("$..email").doesNotExist())
                .andExpect(jsonPath("$..userId").doesNotExist());
        assertThat(response.andReturn().getResponse().getContentAsString())
                .contains("author").doesNotContain("internal-author", "internal-reader");
        verifyNoInteractions(signer);
        if (path.equals(DETAIL)) {
            response.andExpect(jsonPath("$.stats.isLiked").value(false))
                    .andExpect(jsonPath("$.stats.viewCount").value(1));
        }
        assertThat(views()).isEqualTo(path.equals(DETAIL) ? 1 : 0);
    }

    @Test
    void headerAndCookiePersonalizeDetail() throws Exception {
        for (var request : List.of(get(DETAIL).header("Authorization", "Bearer " + token),
                get(DETAIL).cookie(new Cookie("accessToken", token)))) {
            mvc.perform(request).andExpect(status().isOk())
                    .andExpect(request().attribute("authenticatedUserId", reader.getId()))
                    .andExpect(request().attribute("role", reader.getUserRole()))
                    .andExpect(jsonPath("$.stats.isLiked").value(true))
                    .andExpect(jsonPath("$.author.authorProfileUrl").value(IMAGE))
                    .andExpect(jsonPath("$.contentDetail.postImageUrl").value(IMAGE));
        }
        assertThat(views()).isEqualTo(2);
    }

    @ParameterizedTest
    @EnumSource(value = PostStatus.class, names = {"BLOCKED", "REPORTED"})
    void hiddenPostsAreMissingEvenForAuthor(PostStatus hidden) throws Exception {
        ReflectionTestUtils.setField(post, "postStatus", hidden);
        em.flush();
        String owner = tokens.generateAccessToken(post.getUser().getId(), post.getUser().getUserRole());
        for (String path : List.of(DETAIL, COMMENTS)) {
            for (var request : List.of(get(path).header("Authorization", "Bearer " + owner), get(path))) {
                mvc.perform(request).andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.errorCode").value("E404-1"));
            }
        }
        assertThat(views()).isZero();
        verifyNoInteractions(signer, counts);
    }

    @ParameterizedTest
    @ValueSource(strings = {POSTS, DETAIL, COMMENTS})
    void failedCredentialsNeverBecomeGuestRequests(String path) throws Exception {
        String expired = new JwtTokenProvider(secret, -60000, 0)
                .generateAccessToken(reader.getId(), reader.getUserRole());
        rejected(get(path).header("Authorization", "Bearer " + expired)
                .cookie(new Cookie("accessToken", token)), "T002");
        rejected(get(path).cookie(new Cookie("accessToken", "")), "T003");
        rejected(get(path).cookie(new Cookie("accessToken", "invalid")), "T003");
        rejected(get(path).header("Authorization", "Bearer " + token + "invalid"), "T003");
        rejected(get(path).header("Authorization", "Bearer "), "T003");
        rejected(get(path).header("Authorization", "Basic invalid"), "T001");
        assertThat(views()).isZero();
    }

    @Test
    void onlyThreeGetRoutesArePublic() throws Exception {
        for (var request : List.of(post(POSTS), patch(DETAIL), delete(DETAIL), post(COMMENTS),
                patch(COMMENTS + "/c"), delete(COMMENTS + "/c"), post(DETAIL + "/likes"),
                get("/api/v1/users/me"), get(DETAIL + "/likes"), get(COMMENTS + "/c"),
                get(POSTS + "/"), head(DETAIL))) {
            rejected(request, "T001");
        }
    }

    @Test
    void readerCannotEditAnotherUsersPost() throws Exception {
        mvc.perform(patch(DETAIL).header("Authorization", "Bearer " + token)
                        .contentType("application/json").content("{\"title\":\"changed\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.errorCode").value("E401-1"));
        assertThat(post.getTitle()).isNotEqualTo("changed");
    }

    private void rejected(MockHttpServletRequestBuilder request, String code) throws Exception {
        mvc.perform(request).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value(code));
    }

    @Autowired PostService postService;
    @Autowired CommentService commentService;

    @ParameterizedTest
    @ValueSource(strings = {"users/internal-author/profile/x.png", "unknown.png",
            "temp/00e66007-c436-4224-8961-067dbb4308cb.jpg",
            "public/posts/00e66007-c436-4224-8961-067dbb4308cb.jpg",
            "public/profiles/00e66007-c436-4224-8961-067dbb4308cb.png"})
    void directGuestReadsDoNotTrustStoredKeys(String key) {
        post.getUser().updateProfileImageKey(key);
        post.getPostContent().updatePostImageKey(key);
        var detail = postService.getPostDetail(post.getId(), null);
        assertThat(detail.contentDetail().postImageUrl()).isNull();
        assertThat(detail.author().authorProfileUrl()).isNull();
        assertThat(postService.getPosts(null, null, 10).items().getFirst().author().authorProfileUrl()).isNull();
        var root = commentService.getComments(post.getId(), null, null, 10).items().getFirst();
        assertThat(root.author().authorProfileImageUrl()).isNull();
        assertThat(root.replies().getFirst().author().authorProfileImageUrl()).isNull();
        verifyNoInteractions(signer);
    }

    @Test
    void guestDetailOnAnotherThreadSkipsSigning() {
        var repo = mock(PostRepository.class);
        when(repo.findById(post.getId())).thenReturn(java.util.Optional.of(post));
        var storage = mock(S3Service.class);
        var service = new PostService(repo, mock(LikeRepository.class), counts, storage);
        CompletableFuture.runAsync(() -> service.getPostDetail(post.getId(), null)).join();
        verifyNoInteractions(storage);
    }

    @Test
    void memberStillSeesAuthorAndCommentPhotos() throws Exception {
        mvc.perform(get(POSTS).header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.items[0].author.authorProfileUrl").value(IMAGE));
        mvc.perform(get(COMMENTS).header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.items[0].author.authorProfileImageUrl").value(IMAGE))
                .andExpect(jsonPath("$.items[0].replies[0].author.authorProfileImageUrl").value(IMAGE));
    }

    @Test
    void missingPostCommentsAreNotFoundForGuestAndMember() throws Exception {
        String path = POSTS + "/missing/comments";
        for (var request : List.of(get(path), get(path).header("Authorization", "Bearer " + token))) {
            mvc.perform(request).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.errorCode").value("E404-1"));
        }
        verifyNoInteractions(signer);
    }

    private int views() {
        em.flush();
        em.clear();
        return em.find(Post.class, "post-1").getViewCount();
    }
}
