package com.vani.week4.backend.auth.security;

import com.vani.week4.backend.auth.identity.LocalIdentityLinks;
import com.vani.week4.backend.user.entity.User;
import com.vani.week4.backend.user.entity.UserRole;
import com.vani.week4.backend.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.Collections;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class LocalKeycloakAuthenticatorTest {
    private KeycloakJwtFixture realm;
    private LocalKeycloakAuthenticator authenticator;
    private final LocalIdentityLinks links = mock(LocalIdentityLinks.class);
    private final UserRepository users = mock(UserRepository.class);

    @BeforeEach
    void setUp() throws Exception {
        realm = new KeycloakJwtFixture();
        authenticator = new LocalKeycloakAuthenticator(LocalKeycloakConfiguration.decoder(realm.issuer, "bapsang-api"), links, users);
    }

    @AfterEach
    void close() { realm.close(); }

    @Test
    void validatesClaimsBeforeLookingUpAnIdentity() throws Exception {
        for (var change : Map.<String, Object>of("iss", realm.issuer + "/other", "aud", "other-api",
                "nbf", Instant.now().plusSeconds(60).getEpochSecond(), "typ", "ID", "sub", " ").entrySet()) {
            rejected(realm.token(Map.of(change.getKey(), change.getValue())), "T003");
        }
        for (String missing : new String[]{"iss", "aud", "exp", "sub", "typ"}) {
            rejected(realm.token(Collections.singletonMap(missing, null)), "T003");
        }
        rejected(realm.token(Map.of("exp", Instant.now().minusSeconds(1).getEpochSecond())), "T002");
        rejected("malformed", "T003");
        rejected("", "T003");
        rejected(realm.token(Map.of("sub", 123)), "T003");
        rejected(realm.token(Map.of("exp", "invalid")), "T003");
        try (var otherSigner = new KeycloakJwtFixture()) {
            rejected(otherSigner.token(Map.of("iss", realm.issuer)), "T003");
        }
        verifyNoInteractions(links, users);
    }

    @Test
    void usesOnlyTheExplicitLinkAndInternalRole() throws Exception {
        var user = User.createUser("existing-ulid", "local-A", null);
        when(links.findUserId(realm.issuer, KeycloakJwtFixture.SUBJECT_A)).thenReturn(Optional.of(user.getId()));
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
        assertThat(authenticator.authenticate(realm.token(Map.of()))).isSameAs(user);
        assertThat(user.getUserRole()).isEqualTo(UserRole.USER);
        rejected(realm.token(Map.of("sub", KeycloakJwtFixture.SUBJECT_B)), "T004");
        user.updateUserStatus(com.vani.week4.backend.user.entity.UserStatus.DELETED);
        rejected(realm.token(Map.of()), "T004");
        verify(users, never()).save(any());
        verify(links, never()).link(any(), any(), any());
    }

    private void rejected(String token, String code) {
        assertThatThrownBy(() -> authenticator.authenticate(token))
                .isInstanceOf(LocalKeycloakAuthenticator.Rejected.class).hasMessage(code);
    }
}
