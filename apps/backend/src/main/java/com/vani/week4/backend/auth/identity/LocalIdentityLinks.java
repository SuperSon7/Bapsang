package com.vani.week4.backend.auth.identity;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;

import java.nio.charset.StandardCharsets;
import java.util.Optional;

/** Explicit local fixture links; authentication never creates or updates them. */
@RequiredArgsConstructor
public class LocalIdentityLinks {
    private final JdbcTemplate jdbc;

    public Optional<String> findUserId(String issuer, String subject) {
        return jdbc.query("SELECT user_id FROM user_identity_links WHERE issuer = ? AND subject = ?",
                (row, index) -> row.getString("user_id"), bytes(issuer, 512), bytes(subject, 255))
                .stream().findFirst();
    }

    public void link(String issuer, String subject, String userId) {
        if (userId == null || userId.isBlank()) {
            throw new IllegalArgumentException("An existing internal user ID is required");
        }
        jdbc.update("INSERT INTO user_identity_links (issuer, subject, user_id) VALUES (?, ?, ?)",
                bytes(issuer, 512), bytes(subject, 255), userId);
    }

    private byte[] bytes(String value, int limit) {
        if (value == null || value.isBlank() || value.getBytes(StandardCharsets.UTF_8).length > limit) {
            throw new IllegalArgumentException("Identity value is empty or exceeds its byte limit");
        }
        return value.getBytes(StandardCharsets.UTF_8);
    }
}
