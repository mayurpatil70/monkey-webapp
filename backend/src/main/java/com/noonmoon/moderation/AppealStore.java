package com.noonmoon.moderation;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class AppealStore {
    public record Row(String id, String userId, String name, String status, String message, String createdAt,
                      String reasons) {}

    public record Open(UUID userId, String email, String name) {}

    private final JdbcTemplate db;

    public AppealStore(JdbcTemplate db) {
        this.db = db;
    }

    /** False if this account already appealed in the last 30 days. */
    public boolean add(UUID user, String message) {
        return db.update("INSERT INTO appeals (id, user_id, message) SELECT ?, ?, ? WHERE NOT EXISTS"
                        + " (SELECT 1 FROM appeals WHERE user_id = ? AND (status = 'OPEN'"
                        + " OR created_at > now() - interval '30 days')) ON CONFLICT DO NOTHING",
                UUID.randomUUID(), user, message, user) == 1;
    }

    public Optional<Open> open(UUID id) {
        return db.query("SELECT u.id, u.email, u.display_name FROM appeals a JOIN users u ON u.id = a.user_id"
                        + " WHERE a.id = ? AND a.status = 'OPEN'",
                (rs, n) -> new Open(rs.getObject("id", UUID.class), rs.getString("email"),
                        rs.getString("display_name")), id).stream().findFirst();
    }

    public void closeFor(UUID user, String status) {
        db.update("UPDATE appeals SET status = ?, reviewed_at = now() WHERE user_id = ? AND status = 'OPEN'",
                status, user);
    }

    public List<Row> list() {
        return db.query("SELECT a.id, a.user_id, u.display_name, u.status, a.message, a.created_at,"
                        + " coalesce((SELECT string_agg(DISTINCT r.reason, ',') FROM reports r WHERE r.reported = u.id"
                        + " AND r.status <> 'DISMISSED'), '') AS reasons"
                        + " FROM appeals a JOIN users u ON u.id = a.user_id WHERE a.status = 'OPEN'"
                        + " ORDER BY a.created_at LIMIT 100",
                (rs, n) -> new Row(rs.getString("id"), rs.getString("user_id"), rs.getString("display_name"),
                        rs.getString("status"), rs.getString("message"),
                        rs.getTimestamp("created_at").toInstant().toString(), rs.getString("reasons")));
    }
}
