package com.vani.week4.backend.auth.service;

import com.vani.week4.backend.auth.dto.request.LoginRequest;
import com.vani.week4.backend.auth.dto.response.LoginResponse;
import com.vani.week4.backend.auth.dto.response.TokenResponse;
import com.vani.week4.backend.auth.entity.Auth;
import com.vani.week4.backend.auth.entity.ProviderType;
import com.vani.week4.backend.auth.repository.AuthRepository;
import com.vani.week4.backend.auth.security.JwtTokenProvider;
import com.vani.week4.backend.global.ErrorCode;
import com.vani.week4.backend.global.exception.InvalidTokenException;
import com.vani.week4.backend.support.fixture.UserFixture;
import com.vani.week4.backend.user.entity.User;
import com.vani.week4.backend.user.repository.UserRepository;
import com.vani.week4.backend.user.service.UserService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@Tag("unit")
class RefreshTokenLifecycleTest {
    private final User user = UserFixture.user();
    private final AuthRepository accounts = mock(AuthRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final PasswordEncoder passwords = mock(PasswordEncoder.class);
    private final Map<String, String> stored = new HashMap<>();
    private final String signingKey = Base64.getEncoder()
            .encodeToString(Keys.secretKeyFor(SignatureAlgorithm.HS256).getEncoded());
    private final JwtTokenProvider tokens = new JwtTokenProvider(signingKey,
            Duration.ofMinutes(5).toMillis(), Duration.ofDays(14).toMillis());
    private AuthService service;

    @BeforeEach
    void setUp() {
        RedisTemplate<String, String> redis = mock();
        ValueOperations<String, String> values = mock();
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(call -> stored.get(call.getArgument(0)));
        doAnswer(call -> {
            stored.put(call.getArgument(0), call.getArgument(1));
            return null;
        }).when(values).set(anyString(), anyString(), any(Duration.class));
        when(redis.delete(anyString())).thenAnswer(call -> stored.remove(call.getArgument(0)) != null);
        service = new AuthService(accounts, users, tokens, passwords, redis, mock(UserService.class));
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
    }

    private LoginResponse login() {
        String email = "reader@example.invalid";
        String password = UUID.randomUUID().toString();
        Auth account = Auth.ceateAuth(user, user.getId(), email, ProviderType.LOCAL, "fixture-hash");
        when(accounts.findByEmail(email)).thenReturn(Optional.of(account));
        when(passwords.matches(password, account.getPasswordHash())).thenReturn(true);
        return service.login(new LoginRequest(email, password));
    }

    private void assertCurrentRefresh(String candidate) {
        assertThat(candidate).isNotNull();
        assertThat(candidate.equals(stored.get(user.getId()))).as("current refresh stored for user").isTrue();
    }

    private void assertAccessForUser(String access) {
        Claims claims = tokens.parse(access).getBody();
        assertThat(claims.getSubject()).isEqualTo(user.getId());
        assertThat(claims.get("role", String.class)).isEqualTo(user.getUserRole().name());
    }

    @Test
    void loginStoresTheIssuedRefreshForItsUser() {
        LoginResponse login = login();

        assertCurrentRefresh(login.refreshToken());
        Claims refreshClaims = tokens.parse(login.refreshToken()).getBody();
        assertThat(refreshClaims.getSubject()).isEqualTo(user.getId());
        assertThat(refreshClaims.get("typ", String.class)).isEqualTo("refresh");
        assertAccessForUser(login.accessToken());
    }

    @Test
    void currentRefreshCanBeUsedBeforeLogout() {
        String current = login().refreshToken();

        TokenResponse next = service.reissueTokens(current);

        assertAccessForUser(next.accessToken());
        assertCurrentRefresh(next.refreshToken());
    }

    @Test
    void rotationStoresADifferentValidRefreshAndIssuesAccess() {
        String previous = login().refreshToken();

        TokenResponse rotated = service.reissueTokens(previous);

        assertAccessForUser(rotated.accessToken());
        assertThat(previous.equals(rotated.refreshToken())).as("refresh replaced").isFalse();
        Claims refresh = tokens.parse(rotated.refreshToken()).getBody();
        assertThat(refresh.getSubject()).isEqualTo(user.getId());
        assertThat(refresh.get("typ", String.class)).isEqualTo("refresh");
        assertCurrentRefresh(rotated.refreshToken());
    }

    @Test
    void reusingPreviousRefreshLeavesCurrentRefreshUsable() {
        String previous = login().refreshToken();
        String current = service.reissueTokens(previous).refreshToken();

        assertUnauthorized(previous);

        assertCurrentRefresh(current);
        assertCurrentRefresh(service.reissueTokens(current).refreshToken());
    }

    @Test
    void expiredRefreshIsRejectedEvenWhenItIsStillStored() {
        Instant expiredAt = Instant.parse("2020-01-15T00:00:00Z");
        String expired = Jwts.builder()
                .setSubject(user.getId()).claim("typ", "refresh").setId(UUID.randomUUID().toString())
                .setIssuedAt(Date.from(expiredAt.minus(Duration.ofDays(14))))
                .setExpiration(Date.from(expiredAt))
                .signWith(Keys.hmacShaKeyFor(Base64.getDecoder().decode(signingKey)), SignatureAlgorithm.HS256)
                .compact();
        stored.put(user.getId(), expired);

        assertThrows(ExpiredJwtException.class, () -> tokens.parse(expired));
        assertUnauthorized(expired);
        assertCurrentRefresh(expired);
    }

    @Test
    void logoutRemovesStoredRefreshAndPreventsFurtherRefresh() {
        String current = login().refreshToken();
        assertCurrentRefresh(current);

        service.deleteToken(current);

        assertThat(stored.containsKey(user.getId())).isFalse();
        assertUnauthorized(current);
        assertThat(stored.containsKey(user.getId())).isFalse();
    }

    private void assertUnauthorized(String refresh) {
        InvalidTokenException rejected = assertThrows(InvalidTokenException.class,
                () -> service.reissueTokens(refresh));
        assertThat(rejected.getErrorCode()).isEqualTo(ErrorCode.UNAUTHORIZED);
    }
}
