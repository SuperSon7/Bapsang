package com.vani.week4.backend.post;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vani.week4.backend.interaction.entity.Like;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.support.fixture.UserFixture;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@Import(PostFeedSqlTest.Capture.class)
class FeedLikeReadTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired EntityManager em;
    @Autowired PostFeedSqlTest.Capture capture;
    @MockBean(name = "likesRedisTemplate") RedisTemplate<String, Object> redis;
    private final ValueOperations<String, Object> values = mock();

    private List<String> seed(int size) {
        var author = UserFixture.user("feed-author", "rice");
        em.persist(author);
        for (int i = 0; i <= size; i++) {
            var post = PostFixture.post("feed-%03d".formatted(i), author);
            ReflectionTestUtils.setField(post, "createdAt", LocalDateTime.of(2090, 1, 1, 0, 0));
            post.updateLikeCount(10 + i);
            em.persist(post);
        }
        em.flush();
        em.clear();
        capture.statements.clear();
        when(redis.opsForValue()).thenReturn(values);
        return IntStream.iterate(size, i -> i > 0, i -> i - 1).mapToObj(i -> "feed-%03d".formatted(i)).toList();
    }

    @ParameterizedTest
    @ValueSource(ints = {20, 100})
    void warmPageUsesOneMultiGetAndKeepsIdOrder(int size) throws Exception {
        var ids = seed(size);
        var keys = ids.stream().map(id -> "post:like:" + id).toList();
        var cached = IntStream.range(0, size).<Object>mapToObj(i -> String.valueOf(200 + i)).toList();
        when(values.multiGet(keys)).thenReturn(cached);
        when(values.get(anyString())).thenAnswer(call -> cached.get(keys.indexOf(call.getArgument(0))));

        var response = mvc.perform(get("/api/v1/posts").param("size", String.valueOf(size)))
                .andExpect(status().isOk()).andReturn().getResponse();
        var page = json.readTree(response.getContentAsByteArray());
        assertThat(page.get("items").size()).isEqualTo(size);
        for (int i = 0; i < size; i++) {
            var item = page.get("items").get(i);
            assertThat(item.get("postId").asText()).isEqualTo(ids.get(i));
            assertThat(item.at("/stats/likeCount").intValue()).isEqualTo(200 + i);
        }
        assertThat(page.at("/nextCursor/id").asText()).isEqualTo(ids.getLast());
        assertThat(page.get("hasMore").asBoolean()).isTrue();
        assertThat(capture.statements).singleElement().asString().doesNotContain("post_contents");
        verify(values).multiGet(keys);
        verifyNoMoreInteractions(values);
    }

    @Test
    void emptyPageSkipsLikeLookups() throws Exception {
        capture.statements.clear();
        var response = mvc.perform(get("/api/v1/posts").param("cursorId", "old")
                        .param("cursorCreatedAt", "1900-01-01T00:00:00"))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(json.readTree(response.getContentAsByteArray()).get("items").isEmpty()).isTrue();
        assertThat(capture.statements).hasSize(1);
        verifyNoInteractions(redis);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void lostConnectionDuringRecoveryUsesStoredCounts(boolean failDuringReread) throws Exception {
        var keys = seed(2).stream().map(id -> "post:like:" + id).toList();
        var outage = new RedisConnectionFailureException("fixture offline");
        when(values.multiGet(keys)).thenReturn(java.util.Arrays.asList(null, null)).thenThrow(outage);
        var fill = when(redis.executePipelined(any(org.springframework.data.redis.core.RedisCallback.class)));
        if (failDuringReread) fill.thenReturn(List.of(false, false));
        else fill.thenThrow(outage);

        var response = mvc.perform(get("/api/v1/posts").param("size", "2"))
                .andExpect(status().isOk()).andReturn().getResponse();
        var items = json.readTree(response.getContentAsByteArray()).get("items");
        assertThat(items.get(0).at("/stats/likeCount").intValue()).isEqualTo(12);
        assertThat(items.get(1).at("/stats/likeCount").intValue()).isEqualTo(11);
        assertThat(capture.statements).hasSize(2).anyMatch(sql -> sql.contains("group by"));
        verify(redis).executePipelined(any(org.springframework.data.redis.core.RedisCallback.class));
        verify(values, times(failDuringReread ? 2 : 1)).multiGet(keys);
        verifyNoMoreInteractions(values);
    }

    @Test
    void unavailableRedisReturnsStoredCountFromPageSelect() throws Exception {
        seed(2);
        var outage = new RedisConnectionFailureException("fixture offline");
        when(values.get(anyString())).thenThrow(outage);
        when(values.multiGet(anyCollection())).thenThrow(outage);

        var response = mvc.perform(get("/api/v1/posts").param("size", "2"))
                .andExpect(status().isOk()).andReturn().getResponse();
        var items = json.readTree(response.getContentAsByteArray()).get("items");
        assertThat(items.get(0).at("/stats/likeCount").intValue()).isEqualTo(12);
        assertThat(items.get(1).at("/stats/likeCount").intValue()).isEqualTo(11);
        assertThat(capture.statements).singleElement().asString().contains("like_count").doesNotContain("post_contents");
        verify(values).multiGet(anyCollection());
        verifyNoMoreInteractions(values);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void redisFailureRecountsOnlyNullStoredCounts(boolean failDuringFill) throws Exception {
        var users = IntStream.range(0, 3).mapToObj(i -> UserFixture.user("u" + i, "nick" + i)).toList();
        users.forEach(em::persist);
        var ids = List.of("p4", "p3", "p2", "p1");
        var relations = List.of(0, 1, 3, 2);
        for (int i = 0; i < ids.size(); i++) {
            var post = PostFixture.post(ids.get(i), users.getFirst());
            ReflectionTestUtils.setField(post, "createdAt", LocalDateTime.of(2091, 1, 1, 0, 0));
            post.updateLikeCount(i == 3 ? 5000 : null);
            em.persist(post);
            for (int j = 0; j < relations.get(i); j++) em.persist(new Like(users.get(j), post));
        }
        em.flush();
        em.clear();
        capture.statements.clear();

        var keys = ids.stream().map(id -> "post:like:" + id).toList();
        var outage = new RedisConnectionFailureException("fixture offline");
        when(redis.opsForValue()).thenReturn(values);
        if (failDuringFill) {
            when(values.multiGet(keys)).thenReturn(java.util.Collections.nCopies(ids.size(), null));
            when(redis.executePipelined(any(RedisCallback.class))).thenThrow(outage);
        } else {
            when(values.multiGet(keys)).thenThrow(outage);
        }

        var response = mvc.perform(get("/api/v1/posts").param("size", "4"))
                .andExpect(status().isOk()).andReturn().getResponse();
        var items = json.readTree(response.getContentAsByteArray()).get("items");
        var expected = List.of(0, 1, 3, 5000);
        assertThat(items.size()).isEqualTo(ids.size());
        for (int i = 0; i < ids.size(); i++) {
            assertThat(items.get(i).get("postId").asText()).isEqualTo(ids.get(i));
            assertThat(items.get(i).at("/stats/likeCount")).isEqualTo(json.getNodeFactory().numberNode(expected.get(i)));
        }
        assertThat(capture.statements).hasSize(failDuringFill ? 3 : 2);
        var groupSizes = capture.statements.stream().filter(sql -> sql.contains("group by"))
                .map(sql -> sql.chars().filter(c -> c == '?').count()).toList();
        assertThat(groupSizes).isEqualTo(failDuringFill ? List.of(4L, 3L) : List.of(3L));
        verify(redis).opsForValue();
        verify(values).multiGet(keys);
        verify(redis, times(failDuringFill ? 1 : 0)).executePipelined(any(RedisCallback.class));
        verifyNoMoreInteractions(redis, values);
    }
}
