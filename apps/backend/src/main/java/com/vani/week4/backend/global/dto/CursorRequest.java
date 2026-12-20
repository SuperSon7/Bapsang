package com.vani.week4.backend.global.dto;

import com.vani.week4.backend.global.exception.InvalidCursorRequestException;

import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;

public record CursorRequest(String id, LocalDateTime createdAt, int size) {

    public static CursorRequest parse(String id, String createdAt, int size) {
        if (size < 1 || size > 100) {
            throw new InvalidCursorRequestException();
        }
        if (id == null && createdAt == null) {
            return new CursorRequest(null, null, size);
        }
        if (id == null || id.isBlank() || createdAt == null) {
            throw new InvalidCursorRequestException();
        }
        try {
            return new CursorRequest(id, LocalDateTime.parse(createdAt), size);
        } catch (DateTimeParseException ex) {
            throw new InvalidCursorRequestException();
        }
    }
}
