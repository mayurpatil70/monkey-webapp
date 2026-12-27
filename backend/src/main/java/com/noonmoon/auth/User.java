package com.noonmoon.auth;

import java.time.Instant;
import java.util.UUID;

public record User(UUID id, String email, String displayName, String country, String interests,
                   String role, String status, Instant suspendedUntil, boolean emailVerified) {

    /** Suspended with no end date means "until a moderator reviews it". */
    public boolean canUseService() {
        return switch (status) {
            case "ACTIVE" -> true;
            case "SUSPENDED" -> suspendedUntil != null && suspendedUntil.isBefore(Instant.now());
            default -> false;
        };
    }

    public boolean isAdmin() {
        return "ADMIN".equals(role);
    }
}
