package com.vani.week4.backend.auth.security;

import com.vani.week4.backend.auth.identity.LocalIdentityLinks;
import com.vani.week4.backend.user.entity.UserRole;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"bapsang.auth.keycloak.enabled=true", "spring.datasource.url=jdbc:h2:mem:keycloak-http;MODE=MySQL"})
@ActiveProfiles("local")
@AutoConfigureMockMvc
@Transactional
class LocalKeycloakHttpTest extends IdentityHttpTestSupport {
    static final KeycloakJwtFixture realm;
    static { try { realm = new KeycloakJwtFixture(); } catch (Exception e) { throw new ExceptionInInitializerError(e); } }
    @Autowired LocalIdentityLinks links;

    @DynamicPropertySource
    static void issuer(DynamicPropertyRegistry registry) { registry.add("bapsang.auth.keycloak.issuer", () -> realm.issuer); }

    @AfterAll
    static void close() { realm.close(); }

    @BeforeEach
    void link() {
        links.link(realm.issuer, KeycloakJwtFixture.SUBJECT_A, a.getId());
        links.link(realm.issuer, KeycloakJwtFixture.SUBJECT_B, b.getId());
    }

    @Test
    void linkedIdentityKeepsInternalIdRoleAndOwnership() throws Exception {
        String token = realm.token(Map.of());
        var result = mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(a.getId())).andReturn();
        assertThat(result.getRequest().getAttribute("role")).isEqualTo(UserRole.USER);
        mvc.perform(patch("/api/v1/posts/" + own.getId()).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"after\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("after"));
        mvc.perform(patch("/api/v1/posts/" + other.getId()).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"stolen\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.errorCode").value("E401-1"));
        assertThat(posts.findById(other.getId()).orElseThrow().getTitle()).isEqualTo("before");
    }

    @Test
    void rejectsUnlinkedSameEmailWithoutWritingAnyIdentityRows() throws Exception {
        long[] before = counts();
        rejected(realm.token(Map.of("sub", "unlinked", "email", "a@example.invalid")), "T004");
        assertThat(counts()).containsExactly(before);
    }

    @Test
    void preservesTokenErrorContractAndRejectsLegacyFallback() throws Exception {
        mvc.perform(get("/api/v1/users/me")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("T001"));
        rejected(realm.token(Map.of("iss", realm.issuer + "/other")), "T003");
        rejected(realm.token(Map.of("aud", "other")), "T003");
        rejected(realm.token(Map.of("exp", Instant.now().minusSeconds(1).getEpochSecond())), "T002");
        rejected(realm.token(Map.of("nbf", Instant.now().plusSeconds(60).getEpochSecond())), "T003");
        rejected(legacyTokens.generateAccessToken(a.getId(), UserRole.USER), "T003");
        try (var forged = new KeycloakJwtFixture()) { rejected(forged.token(Map.of("iss", realm.issuer)), "T003"); }
    }

    private void rejected(String token, String code) throws Exception {
        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value(code));
    }

    private long[] counts() {
        return new long[]{users.count(), auths.count(), jdbc.queryForObject("SELECT COUNT(*) FROM user_identity_links", Long.class)};
    }
}
