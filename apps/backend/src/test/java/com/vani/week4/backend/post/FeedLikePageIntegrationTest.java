package com.vani.week4.backend.post;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.f4b6a3.ulid.UlidCreator;
import com.vani.week4.backend.interaction.entity.Like;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.support.fixture.UserFixture;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@Import(PostFeedSqlTest.Capture.class)
class FeedLikePageIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired EntityManager em;
    @Autowired PostFeedSqlTest.Capture capture;
    @Autowired @Qualifier("likesRedisTemplate") RedisTemplate<String, Object> redis;

    @ParameterizedTest
    @CsvSource({"20,0", "20,10", "20,20", "100,0", "100,50", "100,100"})
    void firstReadGroupsOnlyMissesAndSecondReadNeedsNoCount(int size, int warm) throws Exception {
        String prefix = UlidCreator.getUlid().toString().substring(5);
        var author = UserFixture.user("author-" + prefix.substring(0, 16), "rice");
        em.persist(author);
        var ids = new ArrayList<String>();
        var keys = new ArrayList<String>();
        var expected = new ArrayList<Integer>();
        try {
            for (int i = 0; i < size; i++) {
                String id = prefix + "%03d".formatted(size - i);
                var post = PostFixture.post(id, author);
                ReflectionTestUtils.setField(post, "createdAt", LocalDateTime.of(2091, 1, 1, 0, 0));
                em.persist(post);
                if (i % 2 == 0) em.persist(new Like(author, post));
                ids.add(id);
                keys.add("post:like:" + id);
                expected.add(i < warm ? 100 + i : (i % 2 == 0 ? 1 : 0));
                if (i < warm) redis.opsForValue().set(keys.get(i), expected.get(i));
            }
            em.flush();
            em.clear();
            for (int pass = 0; pass < 2; pass++) {
                capture.statements.clear();
                var response = mvc.perform(get("/api/v1/posts").param("size", String.valueOf(size)))
                        .andExpect(status().isOk()).andReturn().getResponse();
                var items = json.readTree(response.getContentAsByteArray()).get("items");
                assertThat(items.size()).isEqualTo(size);
                for (int i = 0; i < size; i++) {
                    assertThat(items.get(i).get("postId").asText()).isEqualTo(ids.get(i));
                    assertThat(items.get(i).at("/stats/likeCount").intValue()).isEqualTo(expected.get(i));
                }
                var groupQueries = capture.statements.stream().filter(sql -> sql.contains("user_post_like")).toList();
                int expectedQueries = pass == 0 && warm < size ? 1 : 0;
                assertThat(groupQueries).hasSize(expectedQueries).allSatisfy(sql -> assertThat(sql).contains("group by"));
                assertThat(capture.statements).hasSize(1 + expectedQueries);
            }
            assertThat(redis.opsForValue().multiGet(keys))
                    .containsExactlyElementsOf(expected.stream().map(Object::toString).toList());
        } finally {
            if (!keys.isEmpty()) redis.delete(keys);
        }
    }
}
