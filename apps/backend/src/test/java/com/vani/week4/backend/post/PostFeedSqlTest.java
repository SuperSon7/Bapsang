package com.vani.week4.backend.post;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vani.week4.backend.global.ImageAudience;
import com.vani.week4.backend.infra.S3.S3Service;
import com.vani.week4.backend.interaction.service.LikeService;
import com.vani.week4.backend.post.dto.response.PostSummaryResponse;
import com.vani.week4.backend.post.entity.PostContent;
import com.vani.week4.backend.post.entity.PostStatus;
import com.vani.week4.backend.post.service.PostService;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.user.entity.User;
import jakarta.persistence.EntityManager;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.orm.jpa.HibernatePropertiesCustomizer;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@SpringBootTest(properties = "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:post-feed;MODE=MySQL}")
@ActiveProfiles("test")
@Transactional
class PostFeedSqlTest {
    private static final LocalDateTime TIME = LocalDateTime.parse("2026-01-01T00:00:00.123456");
    private static final String PHOTO = "users/author/profile/photo.jpg";

    @TestConfiguration
    static class Capture {
        final List<String> statements = new ArrayList<>();

        @Bean
        HibernatePropertiesCustomizer inspectSql() {
            return properties -> properties.put("hibernate.session_factory.statement_inspector",
                    (StatementInspector) sql -> {
                        statements.add(sql.toLowerCase(Locale.ROOT).replaceAll("\\s+", " "));
                        return sql;
                    });
        }
    }

    @Autowired Capture capture;
    @Autowired EntityManager em;
    @Autowired PostService service;
    @Autowired ObjectMapper json;
    @MockBean LikeService likes;
    @MockBean S3Service storage;

    @BeforeEach
    void setUp() {
        var author = User.createUser("author", "rice", PHOTO);
        em.persist(author);
        for (String id : List.of("c", "e", "b", "a", "d", "f")) {
            var post = PostFixture.post(id, author);
            post.setPostContent(PostContent.builder().post(post).content("body-" + id).build());
            ReflectionTestUtils.setField(post, "createdAt", id.equals("a") ? TIME.minusSeconds(1) : TIME);
            if (id.equals("f") || id.equals("d")) {
                ReflectionTestUtils.setField(post, "postStatus",
                        id.equals("f") ? PostStatus.BLOCKED : PostStatus.REPORTED);
            }
            em.persist(post);
        }
        em.flush();
        em.clear();
        capture.statements.clear();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void oneSummarySelectPerPage(boolean next) {
        service.getPosts(next ? "c" : null, next ? TIME : null, 2);
        assertThat(capture.statements).singleElement().satisfies(sql -> {
            assertThat(sql).contains("from posts", "post_status", "order by")
                    .doesNotContain("post_contents", "is null or");
            String predicate = sql.substring(sql.indexOf(" where "), sql.indexOf(" order by "));
            assertThat(predicate).contains("post_status");
            if (next) {
                assertThat(predicate).contains("created_at", ".id");
            } else {
                assertThat(predicate).doesNotContain("created_at");
            }
        });
    }

    @Test
    void tiedCursorPreservesJsonAndAudience() throws Exception {
        when(likes.getLikeCounts(anyList())).thenReturn(java.util.Map.of("e", 7));
        var first = service.getPosts(null, null, 2);
        assertThat(first.items()).extracting(PostSummaryResponse::postId).containsExactly("e", "c");
        assertThat(first.hasMore()).isTrue();
        verifyNoInteractions(storage);
        var cursor = first.nextCursor();
        assertThat(cursor.createdAt()).isEqualTo(TIME);
        assertThat(cursor.id()).isEqualTo("c");

        when(storage.createPresignedGetUrl(PHOTO)).thenReturn("signed");
        var second = service.getPosts(cursor.id(), cursor.createdAt(), 2, ImageAudience.MEMBER);
        assertThat(second.items()).extracting(PostSummaryResponse::postId).containsExactly("b", "a");
        assertThat(second.items()).allSatisfy(item -> assertThat(item.author().authorProfileUrl()).isEqualTo("signed"));
        assertThat(second.hasMore()).isFalse();
        assertThat(second.nextCursor()).isNull();
        var page = service.getPosts(null, null, 1);
        assertThat(json.valueToTree(page).toString()).isEqualTo(json.readTree("""
                {"items":[{"postId":"e","title":"테스트 게시글","createdAt":"2026-01-01T00:00:00.123456",
                "author":{"nickname":"rice","authorProfileUrl":null},
                "stats":{"likeCount":7,"commentCount":0,"viewCount":0}}],
                "nextCursor":{"id":"e","createdAt":"2026-01-01T00:00:00.123456"},"hasMore":true}
                """).toString());
    }

    @Test
    void detailStillLoadsBody() {
        assertThat(service.getPostDetail("e", null).contentDetail().content()).isEqualTo("body-e");
        assertThat(capture.statements).anyMatch(sql -> sql.contains("post_contents"));
        verify(likes).getLikeCount("e");
        verify(likes, never()).getLikeCounts(anyList());
    }
}
