package com.vani.week4.backend.auth.security;

import com.vani.week4.backend.auth.identity.LocalIdentityLinks;
import com.vani.week4.backend.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import com.nimbusds.jwt.SignedJWT;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.text.ParseException;

@Configuration(proxyBeanMethods = false)
@Profile("local & !prod")
@ConditionalOnProperty(name = "bapsang.auth.keycloak.enabled", havingValue = "true")
public class LocalKeycloakConfiguration {
    @Bean
    LocalKeycloakAuthenticator localKeycloakAuthenticator(LocalIdentityLinks links, UserRepository users,
            @Value("${bapsang.auth.keycloak.issuer:http://localhost:18080/realms/bapsang-local}") String issuer,
            @Value("${bapsang.auth.keycloak.audience:bapsang-api}") String audience) {
        return new LocalKeycloakAuthenticator(decoder(issuer, audience), links, users);
    }

    static NimbusJwtDecoder decoder(String issuer, String audience) {
        if (issuer.isBlank() || issuer.getBytes(StandardCharsets.UTF_8).length > 512 || audience.isBlank()) {
            throw new IllegalArgumentException("Issuer and audience must be configured");
        }
        // RS256 only; keys come from configuration, never from an untrusted token URL.
        var decoder = NimbusJwtDecoder.withJwkSetUri(issuer + "/protocol/openid-connect/certs").build();
        decoder.setJwtValidator(jwt -> {
            Instant now = Instant.now();
            Object subject = rawSubject(jwt);
            if (!issuer.equals(jwt.getClaimAsString("iss")) || jwt.getAudience() == null || !jwt.getAudience().contains(audience)
                    || !(subject instanceof String sub) || sub.isBlank()
                    || sub.getBytes(StandardCharsets.UTF_8).length > 255
                    || !"Bearer".equals(jwt.getClaimAsString("typ")) || jwt.getExpiresAt() == null
                    || (jwt.getNotBefore() != null && jwt.getNotBefore().isAfter(now))) {
                return failure("T003");
            }
            return jwt.getExpiresAt().isAfter(now) ? OAuth2TokenValidatorResult.success() : failure("T002");
        });
        return decoder;
    }

    private static OAuth2TokenValidatorResult failure(String code) {
        return OAuth2TokenValidatorResult.failure(new OAuth2Error(code, "Access token rejected", null));
    }

    private static Object rawSubject(Jwt jwt) {
        try {
            // Nimbus coerces numeric subjects to strings; inspect the already verified payload.
            return SignedJWT.parse(jwt.getTokenValue()).getPayload().toJSONObject().get("sub");
        } catch (ParseException e) {
            return null;
        }
    }
}
