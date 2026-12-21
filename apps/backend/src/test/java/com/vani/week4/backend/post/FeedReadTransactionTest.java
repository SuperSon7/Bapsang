package com.vani.week4.backend.post;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.f4b6a3.ulid.UlidCreator;
import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.support.fixture.UserFixture;
import com.vani.week4.backend.user.entity.User;
import com.zaxxer.hikari.HikariDataSource;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentMatchers;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static java.util.concurrent.TimeUnit.SECONDS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

@SpringBootTest(properties = {
        "spring.datasource.hikari.connection-timeout=750",
        "spring.datasource.hikari.minimum-idle=0",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:feed-read;MODE=MySQL;DB_CLOSE_DELAY=-1}"
})
@ActiveProfiles("test")
@AutoConfigureMockMvc
class FeedReadTransactionTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired EntityManager em;
    @Autowired PlatformTransactionManager transactions;
    @Autowired HikariDataSource pool;
    @SpyBean(name = "likesRedisTemplate") RedisTemplate<String, Object> redis;

    @ParameterizedTest(name = "pool={0}, readers={1}, outer RR={2}")
    @CsvSource({"1,1,false", "2,2,false", "2,1,false", "2,1,true"})
    @Timeout(30)
    void vanishedWinnerReturnsCommittedCount(int poolSize, int readers, boolean outerRepeatableRead) throws Exception {
        String postId = UlidCreator.getUlid().toString();
        String userId = UlidCreator.getUlid().toString();
        String key = "post:like:" + postId;
        var tx = new TransactionTemplate(transactions);
        tx.executeWithoutResult(status -> {
            var author = UserFixture.user(userId, "reader");
            var post = PostFixture.post(postId, author);
            ReflectionTestUtils.setField(post, "createdAt", LocalDateTime.of(2099, 1, 1, 0, 0));
            em.persist(author);
            em.persist(post);
        });

        int originalMax = pool.getMaximumPoolSize();
        var metrics = pool.getHikariPoolMXBean();
        // The fixture writer commits independently even while all application connections are in use.
        try (var writer = DriverManager.getConnection(pool.getJdbcUrl(), pool.getUsername(), pool.getPassword());
             var workers = Executors.newFixedThreadPool(readers)) {
            pool.setMaximumPoolSize(poolSize);
            metrics.softEvictConnections();
            var beforeFill = new CyclicBarrier(readers, () -> {
                assertThat(metrics.getActiveConnections()).isEqualTo(readers);
                insertCommittedLike(writer, userId, postId);
                redis.opsForValue().set(key, 1);
            });
            var afterFill = new CyclicBarrier(readers, () -> assertThat(redis.delete(key)).isTrue());
            // Each reader has already counted zero. Let all real SETNX commands lose before removing the winner.
            doAnswer(invocation -> {
                beforeFill.await(5, SECONDS);
                Object result = invocation.callRealMethod();
                assertThat(result).isEqualTo(List.of(false));
                afterFill.await(5, SECONDS);
                return result;
            }).when(redis).executePipelined(ArgumentMatchers.<RedisCallback<?>>any());

            var requests = new ArrayList<Future<MockHttpServletResponse>>();
            for (int i = 0; i < readers; i++) {
                requests.add(workers.submit(() -> readPage(outerRepeatableRead)));
            }
            var responses = new ArrayList<MockHttpServletResponse>();
            for (var request : requests) responses.add(request.get(10, SECONDS));

            assertThat(metrics.getActiveConnections()).isZero();
            assertThat(metrics.getThreadsAwaitingConnection()).isZero();
            assertThat(redis.hasKey(key)).isFalse();
            try (var count = writer.prepareStatement("SELECT COUNT(*) FROM user_post_like WHERE post_id = ?")) {
                count.setString(1, postId);
                try (var rows = count.executeQuery()) {
                    assertThat(rows.next()).isTrue();
                    assertThat(rows.getInt(1)).isOne();
                }
            }
            assertThat(responses).extracting(MockHttpServletResponse::getStatus).containsOnly(200);
            for (var response : responses) {
                var post = json.readTree(response.getContentAsByteArray()).at("/items/0");
                assertThat(post.path("postId").asText()).isEqualTo(postId);
                assertThat(post.at("/stats/likeCount").intValue()).isOne();
            }
        } finally {
            pool.setMaximumPoolSize(originalMax);
            redis.delete(key);
            tx.executeWithoutResult(status -> {
                em.createNativeQuery("DELETE FROM user_post_like WHERE post_id = :id")
                        .setParameter("id", postId).executeUpdate();
                em.remove(em.find(Post.class, postId));
                em.remove(em.find(User.class, userId));
            });
        }
    }

    private MockHttpServletResponse readPage(boolean outerRepeatableRead) {
        if (!outerRepeatableRead) return performGet();
        var outer = new TransactionTemplate(transactions);
        outer.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        outer.setReadOnly(true);
        return outer.execute(status -> performGet());
    }

    private MockHttpServletResponse performGet() {
        try {
            return mvc.perform(get("/api/v1/posts").param("size", "1")).andReturn().getResponse();
        } catch (Exception failure) {
            throw new AssertionError(failure);
        }
    }

    private static void insertCommittedLike(Connection writer, String userId, String postId) {
        try (var insert = writer.prepareStatement("INSERT INTO user_post_like (user_id, post_id) VALUES (?, ?)")) {
            insert.setString(1, userId);
            insert.setString(2, postId);
            assertThat(writer.getAutoCommit()).isTrue();
            assertThat(insert.executeUpdate()).isOne();
        } catch (SQLException failure) {
            throw new AssertionError(failure);
        }
    }
}
