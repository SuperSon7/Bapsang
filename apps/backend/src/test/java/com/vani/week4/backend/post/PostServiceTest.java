package com.vani.week4.backend.post;

import com.github.f4b6a3.ulid.UlidCreator;
import com.vani.week4.backend.global.dto.SliceResponse;
import com.vani.week4.backend.infra.S3.S3Service;
import com.vani.week4.backend.interaction.repository.LikeRepository;
import com.vani.week4.backend.interaction.service.LikeService;
import com.vani.week4.backend.post.dto.request.PostCreateRequest;
import com.vani.week4.backend.post.dto.response.PostDetailResponse;
import com.vani.week4.backend.post.dto.response.PostSummaryResponse;
import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.post.entity.PostContent;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.post.service.PostService;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.SliceImpl;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * 게시글 생성 및 조회 서비스 테스트
 * @author vani
 */
@Tag("unit")
@ExtendWith(MockitoExtension.class)
class PostServiceTest {

    private static final String AUTHOR_KEY = " profiles/photo.png ";
    private static final String AUTHOR_URL = "https://images.example.test/signed-author";

    @Mock
    private PostRepository postRepository;

    @Mock
    private LikeRepository likeRepository;

    @Mock
    private LikeService likeService;

    @Spy
    private S3Service s3Service = new S3Service(mock(S3Presigner.class));

    @InjectMocks
    private PostService postService;

    private User testUser;

    @BeforeEach
    void setUp() {
        testUser = User.createUser(
                UlidCreator.getUlid().toString(),
                "테스트유저",
                "profile-image-key"
        );
    }

    private Post postWithoutBodyImage(String id, String authorKey) {
        User author = User.createUser("author-" + id, "글쓴이", authorKey);
        Post post = PostFixture.post(id, author);
        post.setPostContent(PostContent.builder().post(post).content("사진 없는 본문").build());
        return post;
    }

    private SliceResponse<PostSummaryResponse> firstPage(List<Post> posts, boolean hasMore) {
        PageRequest page = PageRequest.of(0, posts.size());
        when(postRepository.findByCursor(null, null, page)).thenReturn(new SliceImpl<>(posts, page, hasMore));
        return postService.getPosts(null, null, page.getPageSize());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "  ")
    @DisplayName("목록에서 작성자 사진 키가 없으면 서명 없이 null을 반환한다")
    void listWithoutAuthorPhoto(String authorKey) {
        Post post = postWithoutBodyImage("post-1", authorKey);

        var page = firstPage(List.of(post), false);

        assertThat(page.items()).singleElement().satisfies(item ->
                assertThat(item.author().authorProfileUrl()).isNull());
        assertThat(page.hasMore()).isFalse();
        assertThat(page.nextCursor()).isNull();
        verify(s3Service, never()).createPresignedGetUrl(nullable(String.class));
    }

    @Test
    @DisplayName("목록은 작성자 사진 원래 키를 한 번 서명하고 마지막 글의 커서와 집계를 유지한다")
    void listWithAuthorPhoto() {
        Post photoPost = postWithoutBodyImage("newer", AUTHOR_KEY);
        Post last = postWithoutBodyImage("older", null);
        photoPost.incrementCommentCount();
        photoPost.incrementViewCount();
        photoPost.incrementViewCount();
        when(likeService.getLikeCount(photoPost.getId())).thenReturn(7);
        doReturn(AUTHOR_URL).when(s3Service).createPresignedGetUrl(AUTHOR_KEY);

        var page = firstPage(List.of(photoPost, last), true);

        assertThat(page.items()).extracting(PostSummaryResponse::postId).containsExactly("newer", "older");
        PostSummaryResponse first = page.items().getFirst();
        assertThat(first.author().authorProfileUrl()).isEqualTo(AUTHOR_URL);
        assertThat(first.stats()).isEqualTo(new PostSummaryResponse.Stats(7, 1, 2));
        assertThat(page.hasMore()).isTrue();
        assertThat(page.nextCursor()).isEqualTo(new SliceResponse.Cursor(last.getId(), last.getCreatedAt()));
        verify(s3Service).createPresignedGetUrl(AUTHOR_KEY);
        verify(s3Service).createPresignedGetUrl(nullable(String.class));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "  ")
    @DisplayName("상세에서 작성자 사진 키가 없으면 서명 없이 null을 반환한다")
    void detailWithoutAuthorPhoto(String authorKey) {
        Post post = postWithoutBodyImage("post-1", authorKey);
        when(postRepository.findById(post.getId())).thenReturn(Optional.of(post));

        PostDetailResponse detail = postService.getPostDetail(post.getId(), testUser);

        assertThat(detail.author().authorProfileUrl()).isNull();
        assertThat(detail.contentDetail().postImageUrl()).isNull();
        assertThat(detail.stats().isLiked()).isFalse();
        verify(s3Service, never()).createPresignedGetUrl(nullable(String.class));
    }

    @Test
    @DisplayName("상세는 작성자 사진 원래 키를 한 번 서명하고 조회수와 조회자의 좋아요를 반환한다")
    void detailWithAuthorPhoto() {
        Post post = postWithoutBodyImage("post-1", AUTHOR_KEY);
        post.incrementViewCount();
        post.incrementCommentCount();
        when(postRepository.findById(post.getId())).thenReturn(Optional.of(post));
        when(likeRepository.existsByUserIdAndPostId(testUser.getId(), post.getId())).thenReturn(true);
        when(likeService.getLikeCount(post.getId())).thenReturn(5);
        doReturn(AUTHOR_URL).when(s3Service).createPresignedGetUrl(AUTHOR_KEY);

        PostDetailResponse detail = postService.getPostDetail(post.getId(), testUser);

        assertThat(detail.author().authorProfileUrl()).isEqualTo(AUTHOR_URL);
        assertThat(detail.contentDetail().postImageUrl()).isNull();
        assertThat(post.getViewCount()).isEqualTo(2);
        assertThat(detail.stats()).isEqualTo(new PostDetailResponse.Stats(5, 1, 2, true));
        verify(s3Service).createPresignedGetUrl(AUTHOR_KEY);
        verify(s3Service).createPresignedGetUrl(nullable(String.class));
    }

    @Test
    @DisplayName("게시글 생성 성공 - 이미지 없이")
    void createPost_Success_WithoutImage() {
        // given
        PostCreateRequest request = new PostCreateRequest(
                "테스트 게시글 제목",
                "테스트 게시글 내용입니다.",
                null
        );

        String expectedAuthorImageUrl = "https://example.com/presigned/profile-image-key";

        when(postRepository.save(any(Post.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(likeService.getLikeCount(anyString())).thenReturn(0);
        // 작성자 프로필 presigned URL 목킹
        doReturn(expectedAuthorImageUrl).when(s3Service).createPresignedGetUrl("profile-image-key");

        // when
        PostDetailResponse response = postService.createPost(testUser, request);

        // then
        assertThat(response).isNotNull();
        assertThat(response.postId()).isNotNull();
        assertThat(response.title()).isEqualTo("테스트 게시글 제목");
        assertThat(response.contentDetail().content()).contains("테스트 게시글 내용입니다.");

        // 게시글 자체 이미지 URL은 없어야 함
        assertThat(response.contentDetail().postImageUrl()).isNull();

        // 작성자 정보 검증
        assertThat(response.author().nickname()).isEqualTo("테스트유저");
        assertThat(response.author().authorProfileUrl())
                .isEqualTo(expectedAuthorImageUrl);

        assertThat(response.stats().likeCount()).isEqualTo(0);
        assertThat(response.stats().commentCount()).isEqualTo(0);
        assertThat(response.stats().viewCount()).isEqualTo(0);
        assertThat(response.stats().isLiked()).isFalse();

        verify(postRepository, times(1)).save(any(Post.class));

        // S3 presigned URL은 "작성자 프로필" 1번만 호출되는 게 맞음
        verify(s3Service, times(1)).createPresignedGetUrl("profile-image-key");
    }

    @Test
    @DisplayName("게시글 생성 성공 - 이미지 포함")
    void createPost_Success_WithImage() {
        // given
        PostCreateRequest request = new PostCreateRequest(
                "이미지 포함 게시글",
                "이미지가 있는 게시글 내용",
                "test-image-key-12345"
        );

        String expectedImageUrl = "https://example.com/presigned-url/test-image-key-12345";

        when(postRepository.save(any(Post.class))).thenAnswer(invocation -> invocation.getArgument(0));
        doReturn(AUTHOR_URL).when(s3Service).createPresignedGetUrl("profile-image-key");
        doReturn(expectedImageUrl).when(s3Service).createPresignedGetUrl("test-image-key-12345");
        when(likeService.getLikeCount(anyString())).thenReturn(0);

        // when
        PostDetailResponse response = postService.createPost(testUser, request);

        // then
        assertThat(response).isNotNull();
        assertThat(response.postId()).isNotNull();
        assertThat(response.title()).isEqualTo("이미지 포함 게시글");
        assertThat(response.contentDetail().content()).contains("이미지가 있는 게시글 내용");
        assertThat(response.contentDetail().postImageUrl()).isEqualTo(expectedImageUrl);
        assertThat(response.author().nickname()).isEqualTo("테스트유저");

        verify(postRepository, times(1)).save(any(Post.class));
        verify(s3Service, times(1)).createPresignedGetUrl("test-image-key-12345");
    }

    @Test
    @DisplayName("게시글 생성 시 내용이 HTML 이스케이프 처리됨")
    void createPost_ContentIsHtmlEscaped() {
        doReturn(AUTHOR_URL).when(s3Service).createPresignedGetUrl("profile-image-key");
        // given
        PostCreateRequest request = new PostCreateRequest(
                "XSS 테스트 제목",
                "<script>alert('XSS')</script>일반 내용",
                null
        );

        when(postRepository.save(any(Post.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(likeService.getLikeCount(anyString())).thenReturn(0);

        // when
        PostDetailResponse response = postService.createPost(testUser, request);

        // then
        assertThat(response.contentDetail().content()).doesNotContain("<script>");
        assertThat(response.contentDetail().content()).contains("&lt;script&gt;");
        assertThat(response.contentDetail().content()).contains("일반 내용");

        verify(postRepository, times(1)).save(any(Post.class));
    }

    @Test
    @DisplayName("게시글 생성 시 초기 통계값이 0으로 설정됨")
    void createPost_InitialStatsAreZero() {
        doReturn(AUTHOR_URL).when(s3Service).createPresignedGetUrl("profile-image-key");
        // given
        PostCreateRequest request = new PostCreateRequest(
                "통계 테스트",
                "통계 초기값 확인",
                null
        );

        when(postRepository.save(any(Post.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(likeService.getLikeCount(anyString())).thenReturn(0);

        // when
        PostDetailResponse response = postService.createPost(testUser, request);

        // then
        assertThat(response.stats().viewCount()).isEqualTo(0);
        assertThat(response.stats().commentCount()).isEqualTo(0);
        assertThat(response.stats().likeCount()).isEqualTo(0);
        assertThat(response.stats().isLiked()).isFalse();
    }
}
