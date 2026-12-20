package com.vani.week4.backend.comment.service;

import com.vani.week4.backend.comment.dto.CommentResponse;
import com.vani.week4.backend.comment.entity.Comment;
import com.vani.week4.backend.global.exception.PostNotFoundException;
import com.vani.week4.backend.infra.S3.S3Service;
import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.post.entity.PostContent;
import com.vani.week4.backend.post.entity.PostStatus;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.user.entity.User;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.orm.jpa.HibernatePropertiesCustomizer;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.verifyNoInteractions;

@DataJpaTest
@ActiveProfiles("test")
@Import({CommentService.class, CommentTreeAssembler.class})
class CommentReadTest {
    private static final LocalDateTime TIME = LocalDateTime.parse("2026-01-01T00:00:00.123456");

    @TestConfiguration
    static class Capture {
        final List<String> statements = new ArrayList<>();

        @Bean
        HibernatePropertiesCustomizer inspect() {
            return properties -> properties.put("hibernate.session_factory.statement_inspector",
                    (StatementInspector) sql -> {
                        statements.add(sql.toLowerCase(Locale.ROOT).replaceAll("\\s+", " "));
                        return sql;
                    });
        }
    }

    @Autowired TestEntityManager em;
    @Autowired CommentService service;
    @Autowired Capture capture;
    @MockBean S3Service storage;
    private User author;
    private Post post;

    @BeforeEach
    void prepare() {
        author = em.persist(User.createUser("internal", "rice", "users/internal/profile/x.jpg"));
        post = PostFixture.post("p", author);
        post.setPostContent(PostContent.builder().post(post).content("private body").build());
        em.persist(post);
        for (String id : List.of("c", "a", "d", "b", "z")) {
            add(id, null, 0, id.equals("z") ? TIME.minusSeconds(1) : TIME);
        }
        add("one", "d", 1, TIME);
        add("two", "one", 2, TIME.minusSeconds(1)).softDelete();
        add("three", "two", 3, TIME);
        add("other", "one", 2, TIME.plusSeconds(1));
    }

    private Comment add(String id, String parent, int depth, LocalDateTime time) {
        var row = Comment.builder().id(id).post(post).user(author).parentId(parent)
                .depth(depth).commentGroup(parent == null ? id : "d").content(id).build();
        ReflectionTestUtils.setField(row, "createdAt", time);
        return em.persist(row);
    }

    private void resetSql() {
        em.flush();
        em.clear();
        capture.statements.clear();
    }

    @ParameterizedTest
    @ValueSource(strings = {"BLOCKED", "REPORTED", "missing"})
    void invisiblePostStopsAtStatusCheck(String status) {
        boolean missing = status.equals("missing");
        if (!missing) ReflectionTestUtils.setField(post, "postStatus", PostStatus.valueOf(status));
        resetSql();
        assertThatThrownBy(() -> service.getComments(missing ? "absent" : "p", null, null, 2))
                .isInstanceOf(PostNotFoundException.class);
        assertThat(capture.statements).singleElement().satisfies(sql ->
                assertThat(sql).contains("from posts", "post_status").doesNotContain("title", "post_contents"));
        verifyNoInteractions(storage);
    }

    @Test
    void tiedRootsCrossThreePagesWithoutGaps() {
        resetSql();
        var page = service.getComments("p", null, null, 2);
        var ids = new ArrayList<String>();
        for (int i = 0; i < 3; i++) {
            page.items().forEach(root -> ids.add(root.commentId()));
            if (i < 2) {
                assertThat(page.hasMore()).isTrue();
                var cursor = page.nextCursor();
                assertThat(cursor.createdAt()).isEqualTo(TIME);
                page = service.getComments("p", cursor.id(), cursor.createdAt(), 2);
            }
        }
        assertThat(ids).containsExactly("d", "c", "b", "a", "z");
        assertThat(page.hasMore()).isFalse();
        assertThat(page.nextCursor()).isNull();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void readsOnlyVisibilityRootsAndReplies(boolean next) {
        resetSql();
        service.getComments("p", next ? "c" : null, next ? TIME : null, 2);
        assertThat(capture.statements).hasSize(3);
        assertThat(capture.statements.getFirst()).contains("from posts", "post_status")
                .doesNotContain("post_contents", "title");
        String root = capture.statements.get(1);
        assertThat(root).contains("parent_id is null").doesNotContain("is null or ");
        String predicate = root.substring(root.indexOf(" where "), root.indexOf(" order by "));
        if (next) {
            assertThat(predicate).contains("created_at", ".id");
        } else {
            assertThat(predicate).doesNotContain("created_at");
        }
        assertThat(capture.statements.getLast()).contains("parent_id is not null");
    }

    @Test
    void rootCountsGroupButNestedNodesCountDirectChildrenEvenWhenDeleted() {
        resetSql();
        CommentResponse root = service.getComments("p", null, null, 2).items().getFirst();
        assertThat(root.replyCount()).isEqualTo(4);
        assertThat(root.replies()).hasSize(1);
        var one = root.replies().getFirst();
        assertThat(one.replies()).extracting(CommentResponse::commentId).containsExactly("two", "other");
        assertThat(one.replyCount()).isEqualTo(2);
        var deleted = one.replies().getFirst();
        assertThat(deleted.content()).isEqualTo("삭제된 댓글입니다.");
        assertThat(deleted.author()).isNull();
        assertThat(deleted.replyCount()).isEqualTo(1);
        assertThat(deleted.replies().getFirst().replyCount()).isZero();
        verifyNoInteractions(storage);
    }
}
