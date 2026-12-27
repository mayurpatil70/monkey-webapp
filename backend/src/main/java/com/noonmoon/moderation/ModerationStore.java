package com.noonmoon.moderation;

import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ModerationStore {
    public record ReportRow(String id, String reportedId, String reportedName, String reportedStatus, String source,
                            String reason, String details, boolean hasSnapshot, String createdAt, int openAgainst) {}

    public record FlagRow(String userId, String name, String country, String flag, String createdAt) {}

    private final JdbcTemplate db;

    public ModerationStore(JdbcTemplate db) {
        this.db = db;
    }

    /** False if this person already reported this call. */
    public boolean addReport(UUID matchId, UUID reporter, UUID reported, String source, String reason, String details,
                             byte[] snapshot) {
        return db.update("INSERT INTO reports (id, match_id, reporter, reported, source, reason, details, snapshot)"
                        + " VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (match_id, reporter, source) DO NOTHING",
                UUID.randomUUID(), matchId, reporter, reported, source, reason, details, snapshot) == 1;
    }

    /** Different people who reported this user in the last 24 hours and whose report is still open. */
    public int reporters(UUID reported, String source, boolean severeOnly) {
        Integer n = db.queryForObject("SELECT count(DISTINCT reporter) FROM reports WHERE reported = ? AND source = ?"
                        + " AND status = 'OPEN' AND created_at > now() - interval '24 hours'"
                        + (severeOnly ? " AND reason IN ('UNDERAGE', 'SEXUAL', 'THREAT')" : ""),
                Integer.class, reported, source);
        return n == null ? 0 : n;
    }

    /** hours = 0 means until a moderator reviews it. Banned accounts are left as they are. */
    public boolean suspend(UUID user, int hours) {
        return db.update("UPDATE users SET status = 'SUSPENDED',"
                + " suspended_until = CASE WHEN ? = 0 THEN NULL ELSE now() + ? * interval '1 hour' END"
                + " WHERE id = ? AND status IN ('ACTIVE', 'SUSPENDED') AND role <> 'ADMIN'", hours, hours, user) == 1;
    }

    public boolean ban(UUID user) {
        return db.update("UPDATE users SET status = 'BANNED', suspended_until = NULL"
                + " WHERE id = ? AND status <> 'DELETED' AND role <> 'ADMIN'", user) == 1;
    }

    public boolean clear(UUID user) {
        return db.update("UPDATE users SET status = 'ACTIVE', suspended_until = NULL, flag = NULL"
                + " WHERE id = ? AND status <> 'DELETED'", user) == 1;
    }

    public void closeReports(UUID user, String status) {
        db.update("UPDATE reports SET status = ?, reviewed_at = now() WHERE reported = ? AND status = 'OPEN'",
                status, user);
    }

    public void log(UUID actor, UUID user, String action, String note) {
        db.update("INSERT INTO moderation_log (actor, user_id, action, note) VALUES (?, ?, ?, ?)",
                actor, user, action, note);
    }

    public List<ReportRow> open() {
        return db.query("SELECT r.id, r.reported, u.display_name, u.status, r.source, r.reason, r.details,"
                        + " r.snapshot IS NOT NULL AS has_snapshot, r.created_at,"
                        + " count(*) OVER (PARTITION BY r.reported) AS open_against"
                        + " FROM reports r JOIN users u ON u.id = r.reported WHERE r.status = 'OPEN'"
                        + " ORDER BY (r.reason IN ('UNDERAGE', 'SEXUAL', 'THREAT')) DESC, r.created_at LIMIT 100",
                (rs, n) -> new ReportRow(rs.getString("id"), rs.getString("reported"), rs.getString("display_name"),
                        rs.getString("status"), rs.getString("source"), rs.getString("reason"),
                        rs.getString("details"), rs.getBoolean("has_snapshot"),
                        instant(rs.getTimestamp("created_at")), rs.getInt("open_against")));
    }

    /** New accounts that share a device or network with someone banned or paused. */
    public List<FlagRow> flagged() {
        return db.query("SELECT id, display_name, country, flag, created_at FROM users"
                        + " WHERE flag IS NOT NULL AND status = 'ACTIVE' ORDER BY flag = 'DEVICE' DESC, created_at DESC LIMIT 100",
                (rs, n) -> new FlagRow(rs.getString("id"), rs.getString("display_name"), rs.getString("country"),
                        rs.getString("flag"), instant(rs.getTimestamp("created_at"))));
    }

    public Optional<byte[]> snapshot(UUID reportId) {
        return db.query("SELECT snapshot FROM reports WHERE id = ? AND snapshot IS NOT NULL",
                (rs, n) -> rs.getBytes("snapshot"), reportId).stream().findFirst();
    }

    public Map<String, Object> totals() {
        return db.queryForMap("SELECT (SELECT count(*) FROM users WHERE status = 'ACTIVE') AS users,"
                + " (SELECT count(*) FROM users WHERE created_at > now() - interval '24 hours') AS signups,"
                + " (SELECT count(*) FROM matches WHERE started_at > now() - interval '24 hours') AS calls,"
                + " (SELECT count(*) FROM reports WHERE status = 'OPEN') AS reports,"
                + " (SELECT count(*) FROM appeals WHERE status = 'OPEN') AS appeals");
    }

    public void purge(int days) {
        db.update("DELETE FROM sessions WHERE expires_at < now()");
        db.update("DELETE FROM email_tokens WHERE expires_at < now()");
        db.update("DELETE FROM matches WHERE started_at < now() - ? * interval '1 day'", days);
        db.update("DELETE FROM users WHERE status = 'DELETED' AND deleted_at < now() - ? * interval '1 day'", days);
    }

    private static String instant(Timestamp t) {
        return t.toInstant().toString();
    }
}
