package com.vani.week4.backend;

import com.vani.week4.backend.comment.entity.Comment;
import com.vani.week4.backend.comment.repository.CommentRepository;
import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.support.fixture.UserFixture;
import com.vani.week4.backend.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Slice;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mockStatic;

@DataJpaTest
@ActiveProfiles("test")
class CursorOrderTest {
    private static final LocalDateTime TIME = LocalDateTime.parse("2026-01-01T12:30:00.123456");
    private static final LocalDateTime EARLIER = TIME.minusNanos(1_000);
    private static final PageRequest PAGE = PageRequest.of(0, 2);

    @Autowired TestEntityManager em;
    @Autowired PostRepository posts;
    @Autowired CommentRepository comments;
    private User author;

    @BeforeEach
    void setUp() {
        author = em.persist(UserFixture.user());
    }

    @Test
    void postsCrossTiedPagesAndIncludeEarlierRowOnce() {
        for (String id : List.of("b", "a", "d", "c")) {
            em.persist(post(id, TIME));
        }
        em.persist(post("z", EARLIER));
        flushAndClear();

        List<String> ids = new ArrayList<>();
        Slice<Post> page = posts.findByCursor(null, null, PAGE);
        for (int i = 0; i < 3; i++) {
            assertThat(page.hasNext()).isEqualTo(i < 2);
            page.forEach(row -> ids.add(row.getId()));
            Post last = page.getContent().getLast();
            assertThat(last.getCreatedAt()).isEqualTo(i < 2 ? TIME : EARLIER);
            page = posts.findByCursor(last.getId(), last.getCreatedAt(), PAGE);
        }
        assertThat(page.getContent()).isEmpty();
        assertThat(ids).containsExactly("d", "c", "b", "a", "z");
    }

    @Test
    void rootsCrossTiedPagesAndIncludeEarlierRowOnce() {
        Post post = em.persist(post("p", EARLIER));
        for (String id : List.of("b", "a", "d", "c")) {
            em.persist(comment(id, post, null, TIME));
        }
        em.persist(comment("z", post, null, EARLIER));
        flushAndClear();

        List<String> ids = new ArrayList<>();
        Slice<Comment> page = comments.findTopLevelComments("p", null, null, PAGE);
        for (int i = 0; i < 3; i++) {
            assertThat(page.hasNext()).isEqualTo(i < 2);
            page.forEach(row -> ids.add(row.getId()));
            Comment last = page.getContent().getLast();
            assertThat(last.getCreatedAt()).isEqualTo(i < 2 ? TIME : EARLIER);
            page = comments.findTopLevelComments("p", last.getCreatedAt(), last.getId(), PAGE);
        }
        assertThat(page.getContent()).isEmpty();
        assertThat(ids).containsExactly("d", "c", "b", "a", "z");
    }

    @Test
    void tiedRepliesFollowAscendingIdWithinGroup() {
        Post post = em.persist(post("p", EARLIER));
        em.persist(comment("root", post, null, EARLIER));
        for (String id : List.of("c", "a", "b")) {
            em.persist(comment(id, post, "root", TIME));
        }
        flushAndClear();

        assertThat(comments.findRepliesByCommentGroupIn(List.of("root")))
                .extracting(Comment::getId).containsExactly("a", "b", "c");
    }

    @Test
    void postTruncatesBeforePersistence() {
        Post post = post("p", TIME.plusNanos(999));
        assertThat(post.getCreatedAt()).isEqualTo(TIME);
        em.persist(post);
        flushAndClear();
        assertThat(em.find(Post.class, "p").getCreatedAt()).isEqualTo(TIME);
    }

    @Test
    void commentTruncatesBeforePersistence() {
        Post post = em.persist(post("p", EARLIER));
        Comment root = comment("root", post, null, TIME.plusNanos(999));
        assertThat(root.getCreatedAt()).isEqualTo(TIME);
        em.persist(root);
        flushAndClear();
        assertThat(em.find(Comment.class, "root").getCreatedAt()).isEqualTo(TIME);
    }

    private Post post(String id, LocalDateTime time) {
        try (var clock = mockStatic(LocalDateTime.class)) {
            clock.when(LocalDateTime::now).thenReturn(time);
            return Post.builder().id(id).user(author).title(id).build();
        }
    }

    private Comment comment(String id, Post post, String parent, LocalDateTime time) {
        try (var clock = mockStatic(LocalDateTime.class)) {
            clock.when(LocalDateTime::now).thenReturn(time);
            return Comment.builder().id(id).post(post).user(author).content(id)
                    .parentId(parent).depth(parent == null ? 0 : 1)
                    .commentGroup(parent == null ? id : parent).build();
        }
    }

    private void flushAndClear() {
        em.flush();
        em.clear();
    }
}
