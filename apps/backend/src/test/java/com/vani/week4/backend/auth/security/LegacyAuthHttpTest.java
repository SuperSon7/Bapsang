package com.vani.week4.backend.auth.security;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.HashMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"bapsang.auth.keycloak.enabled=false", "spring.datasource.url=jdbc:h2:mem:legacy-http;MODE=MySQL"})
@AutoConfigureMockMvc
@Transactional
class LegacyAuthHttpTest extends IdentityHttpTestSupport {
    @SpyBean(name = "redisTemplate") RedisTemplate<String, String> redis;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void isolatedRefreshStore() {
        var stored = new HashMap<String, String>();
        ValueOperations<String, String> values = mock(ValueOperations.class);
        doReturn(values).when(redis).opsForValue();
        when(values.get(anyString())).thenAnswer(call -> stored.get(call.getArgument(0)));
        doAnswer(call -> { stored.put(call.getArgument(0), call.getArgument(1)); return null; })
                .when(values).set(anyString(), anyString(), any(Duration.class));
        doAnswer(call -> stored.remove(call.getArgument(0)) != null).when(redis).delete(anyString());
    }

    @Test
    void legacyLoginRefreshRotationAndLogoutKeepTheirContract() throws Exception {
        var login = mvc.perform(post("/api/v1/auth/tokens").servletPath("/api/v1/auth/tokens").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@example.invalid\",\"password\":\"Fixture123!\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse();
        String access = login.getHeader("Authorization");
        String refresh = login.getCookie("refreshToken").getValue();
        self(access);
        var rotated = mvc.perform(post("/api/v1/auth/refresh").servletPath("/api/v1/auth/refresh").cookie(new Cookie("refreshToken", refresh)))
                .andExpect(status().isNoContent()).andReturn().getResponse();
        String nextRefresh = rotated.getCookie("refreshToken").getValue();
        assertThat(nextRefresh).isNotEqualTo(refresh);
        mvc.perform(post("/api/v1/auth/refresh").servletPath("/api/v1/auth/refresh").cookie(new Cookie("refreshToken", refresh)))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/logout").servletPath("/api/v1/auth/logout").cookie(new Cookie("refreshToken", nextRefresh)))
                .andExpect(status().isNoContent()).andExpect(cookie().maxAge("refreshToken", 0));
        mvc.perform(post("/api/v1/auth/refresh").servletPath("/api/v1/auth/refresh").cookie(new Cookie("refreshToken", nextRefresh)))
                .andExpect(status().isUnauthorized());
        self(rotated.getHeader("Authorization"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME='USER_IDENTITY_LINKS'", Long.class)).isZero();
    }

    private void self(String authorization) throws Exception {
        mvc.perform(get("/api/v1/users/me").header("Authorization", authorization)).andExpect(status().isOk())
                .andExpect(content().json("{\"nickname\":\"local-A\",\"email\":\"a@example.invalid\",\"presignedProfileImageUrl\":null}", true));
    }
}
