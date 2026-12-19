package com.vani.week4.backend.auth.service;

import com.vani.week4.backend.auth.dto.request.LoginRequest;
import com.vani.week4.backend.auth.dto.request.SignUpRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "bapsang.auth.keycloak.enabled=false")
@ActiveProfiles("test")
@Transactional
class RefreshTokenRedisIntegrationTest {
    @Autowired
    private AuthService service;

    @Autowired
    @Qualifier("redisTokenConnectionFactory")
    private LettuceConnectionFactory connections;

    @Test
    void loginAndRotationStoreUtf8WithFourteenDayTtlAndLogoutDeletesTheKey() {
        String unique = UUID.randomUUID().toString();
        String email = unique + "@example.invalid";
        String password = UUID.randomUUID().toString().substring(0, 12) + "a!1";
        String userId = service.signUp(new SignUpRequest(email, password, "테스트회원", null)).userId();
        byte[] key = userId.getBytes(StandardCharsets.UTF_8);
        assertThat(connections.getDatabase()).isZero();

        try (RedisConnection redis = connections.getConnection()) {
            try {
                long started = System.nanoTime();
                String original = service.login(new LoginRequest(email, password)).refreshToken();
                assertStoredTokenAndTtl(redis, key, original, started);

                // 갱신 시 TTL을 새로 주는지 확인할 수 있도록 기존 키의 남은 시간을 줄인다.
                assertThat(redis.keyCommands().pExpire(key, Duration.ofMinutes(10).toMillis())).isTrue();
                started = System.nanoTime();
                String current = service.reissueTokens(original).refreshToken();
                assertThat(original.equals(current)).as("refresh replaced").isFalse();
                assertStoredTokenAndTtl(redis, key, current, started);

                service.deleteToken(current);
                assertThat(redis.keyCommands().exists(key)).isFalse();
            } finally {
                redis.keyCommands().del(key);
            }
        }
    }

    private void assertStoredTokenAndTtl(RedisConnection redis, byte[] key, String token, long started) {
        byte[] stored = redis.stringCommands().get(key);
        assertThat(Arrays.equals(stored, token.getBytes(StandardCharsets.UTF_8)))
                .as("raw UTF-8 user key and refresh value").isTrue();
        long remaining = redis.keyCommands().pTtl(key);
        long elapsed = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        long lifetime = Duration.ofDays(14).toMillis();
        // Redis 서버 시계와 테스트 JVM 타이머의 해상도 차이를 허용한다.
        assertThat(remaining).isBetween(lifetime - elapsed - Duration.ofSeconds(1).toMillis(), lifetime);
    }
}
