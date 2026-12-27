package com.noonmoon.match;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class MatchStore {
    private final JdbcTemplate db;

    public MatchStore(JdbcTemplate db) {
        this.db = db;
    }

    public void started(UUID matchId, UUID a, UUID b) {
        db.update("INSERT INTO matches (id, user_a, user_b) VALUES (?, ?, ?)", matchId, a, b);
    }

    public void ended(UUID matchId) {
        db.update("UPDATE matches SET ended_at = now() WHERE id = ? AND ended_at IS NULL", matchId);
    }

    /** The other person in a match, only if "me" really was in it within the last day. */
    public Optional<UUID> partner(UUID matchId, UUID me) {
        List<UUID> found = db.query("SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END AS other FROM matches"
                        + " WHERE id = ? AND (user_a = ? OR user_b = ?) AND started_at > now() - interval '1 day'",
                (rs, n) -> rs.getObject("other", UUID.class), me, matchId, me, me);
        return found.stream().findFirst();
    }

    public void block(UUID blocker, UUID blocked) {
        db.update("INSERT INTO blocks (blocker, blocked) VALUES (?, ?) ON CONFLICT DO NOTHING", blocker, blocked);
    }

    public Set<UUID> blockedBy(UUID user) {
        return new HashSet<>(db.query("SELECT blocked FROM blocks WHERE blocker = ?",
                (rs, n) -> rs.getObject("blocked", UUID.class), user));
    }
}
