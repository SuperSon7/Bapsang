package com.vani.week4.backend.auth.security;

import com.vani.week4.backend.auth.identity.LocalIdentityLinks;
import com.vani.week4.backend.user.entity.User;
import com.vani.week4.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidationException;

@RequiredArgsConstructor
public class LocalKeycloakAuthenticator {
    private final JwtDecoder decoder;
    private final LocalIdentityLinks links;
    private final UserRepository users;

    public User authenticate(String token) {
        try {
            var jwt = decoder.decode(token);
            String userId = links.findUserId(jwt.getClaimAsString("iss"), jwt.getSubject())
                    .orElseThrow(() -> new Rejected("T004"));
            return users.findById(userId).filter(User::isActive).filter(user -> user.getUserRole() != null)
                    .orElseThrow(() -> new Rejected("T004"));
        } catch (JwtValidationException e) {
            throw new Rejected(e.getErrors().stream().allMatch(error -> "T002".equals(error.getErrorCode()))
                    ? "T002" : "T003");
        } catch (JwtException | IllegalArgumentException e) {
            throw new Rejected("T003");
        }
    }

    public static class Rejected extends RuntimeException {
        public Rejected(String code) {
            super(code);
        }
    }
}
