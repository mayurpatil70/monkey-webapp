package com.noonmoon.auth;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** Accounts and login sessions. Only a hash of each session token is stored. */
@Repository
public class UserStore {
    public static final int SESSION_DAYS = 14;
    private static final String COLUMNS =
            "u.id, u.email, u.display_name, u.country, u.interests, u.role, u.status, u.suspended_until,"
                    + " u.email_verified_at IS NOT NULL AS verified";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final RowMapper<User> USER = (rs, n) -> {
        Timestamp until = rs.getTimestamp("suspended_until");
        return new User(rs.getObject("id", UUID.class), rs.getString("email"), rs.getString("display_name"),
                rs.getString("country"), rs.getString("interests"), rs.getString("role"), rs.getString("status"),
                until == null ? null : until.toInstant(), rs.getBoolean("verified"));
    };

    private final JdbcTemplate db;

    public UserStore(JdbcTemplate db) {
        this.db = db;
    }

    public UUID create(String email, String passwordHash, String name, LocalDate born, String country,
                       String interests, String ip, String device) {
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO users (id, email, password_hash, display_name, birth_date, country, interests, signup_ip, last_ip,"
                        + " device_id, flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE"
                        // Only a hint for moderators: families share devices, and phones share network addresses.
                        + " WHEN EXISTS (SELECT 1 FROM users b WHERE b.status IN ('BANNED', 'SUSPENDED') AND b.device_id = ?)"
                        + " THEN 'DEVICE'"
                        + " WHEN EXISTS (SELECT 1 FROM users b WHERE b.status IN ('BANNED', 'SUSPENDED') AND b.last_ip = ?"
                        + " AND b.last_seen_at > now() - interval '30 days') THEN 'NETWORK' END)",
                id, email, passwordHash, name, Date.valueOf(born), country, interests, ip, ip, device, device, ip);
        return id;
    }

    public Optional<User> byEmail(String email) {
        return db.query("SELECT " + COLUMNS + " FROM users u WHERE lower(u.email) = lower(?) AND u.status <> 'DELETED'",
                USER, email).stream().findFirst();
    }

    public String passwordHash(UUID id) {
        return db.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, id);
    }

    public void updateProfile(UUID id, String name, String country, String interests) {
        db.update("UPDATE users SET display_name = ?, country = ?, interests = ? WHERE id = ?",
                name, country, interests, id);
    }

    public String openSession(UUID userId, String ip, String device) {
        String token = randomToken();
        db.update("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, now() + ? * interval '1 day')",
                sha256(token), userId, SESSION_DAYS);
        db.update("UPDATE users SET last_seen_at = now(), last_ip = ?, device_id = ? WHERE id = ?", ip, device, userId);
        return token;
    }

    public Optional<User> bySession(String token) {
        List<User> found = db.query("SELECT " + COLUMNS + " FROM sessions s JOIN users u ON u.id = s.user_id"
                + " WHERE s.token_hash = ? AND s.expires_at > now()", USER, sha256(token));
        return found.stream().findFirst().filter(User::canUseService);
    }

    public void closeSession(String token) {
        db.update("DELETE FROM sessions WHERE token_hash = ?", sha256(token));
    }

    public void closeAllSessions(UUID userId) {
        db.update("DELETE FROM sessions WHERE user_id = ?", userId);
    }

    /** Logs the person out everywhere. The nightly clean-up erases the row after the retention period. */
    public void markDeleted(UUID userId) {
        db.update("UPDATE users SET status = 'DELETED', deleted_at = now() WHERE id = ?", userId);
        closeAllSessions(userId);
    }

    /** Makes a one-time link token. An earlier unused one for the same purpose stops working. */
    public String emailToken(UUID userId, String purpose, int hours) {
        String token = randomToken();
        db.update("INSERT INTO email_tokens (token_hash, user_id, purpose, expires_at)"
                        + " VALUES (?, ?, ?, now() + ? * interval '1 hour') ON CONFLICT (user_id, purpose)"
                        + " DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at",
                sha256(token), userId, purpose, hours);
        return token;
    }

    /** Uses up a token. Deleting and reading in one step means it can never work twice. */
    public Optional<UUID> useEmailToken(String token, String purpose) {
        return db.query("DELETE FROM email_tokens WHERE token_hash = ? AND purpose = ? AND expires_at > now()"
                        + " RETURNING user_id", (rs, n) -> rs.getObject("user_id", UUID.class), sha256(token), purpose)
                .stream().findFirst();
    }

    public void markVerified(UUID userId) {
        db.update("UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id = ?", userId);
    }

    public void setPassword(UUID userId, String passwordHash) {
        db.update("UPDATE users SET password_hash = ? WHERE id = ?", passwordHash, userId);
    }

    static String randomToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String sha256(String token) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
