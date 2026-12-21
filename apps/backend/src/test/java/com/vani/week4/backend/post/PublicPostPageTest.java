package com.vani.week4.backend.post;

import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.post.entity.PostStatus;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.support.fixture.UserFixture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("test")
class PublicPostPageTest {
    @Autowired TestEntityManager em;
    @Autowired PostRepository posts;

    @Test
    void filtersBeforePagingOnBothSidesOfTheCursor() {
        var author = em.persist(UserFixture.user());
        var time = LocalDateTime.parse("2026-01-01T00:00:00.123456");
        for (String id : List.of("a", "b", "c", "d", "e", "f")) {
            Post post = PostFixture.post(id, author);
            ReflectionTestUtils.setField(post, "createdAt", id.equals("a") ? time.minusSeconds(1) : time);
            if (id.equals("f") || id.equals("b")) {
                ReflectionTestUtils.setField(post, "postStatus", PostStatus.BLOCKED);
            } else if (id.equals("d")) {
                ReflectionTestUtils.setField(post, "postStatus", PostStatus.REPORTED);
            }
            em.persist(post);
        }
        em.flush();
        em.clear();

        var size = PageRequest.of(0, 2);
        var first = posts.findByCursor(null, null, size);
        assertThat(first.getContent()).extracting(row -> row.getId()).containsExactly("e", "c");
        assertThat(first.hasNext()).isTrue();
        var last = first.getContent().getLast();
        var second = posts.findByCursor(last.getId(), last.getCreatedAt(), size);
        assertThat(second.getContent()).extracting(row -> row.getId()).containsExactly("a");
        assertThat(second.hasNext()).isFalse();
    }
}
