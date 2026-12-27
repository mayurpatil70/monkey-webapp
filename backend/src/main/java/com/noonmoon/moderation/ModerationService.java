package com.noonmoon.moderation;

import com.noonmoon.auth.UserStore;
import com.noonmoon.common.ApiException;
import com.noonmoon.config.AppSettings;
import com.noonmoon.mail.Mailer;
import com.noonmoon.match.ChatSocket;
import com.noonmoon.match.MatchStore;
import java.util.Base64;
import java.util.Set;
import java.util.UUID;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Reports, blocks and automatic suspensions.
 *
 * One report never suspends anyone by itself, because reports can be false. Several different
 * people reporting the same account within 24 hours does.
 */
@Service
public class ModerationService {
    static final Set<String> REASONS = Set.of("UNDERAGE", "SEXUAL", "THREAT", "HARASSMENT", "SCAM", "OTHER");
    static final int SEVERE_LIMIT = 2;
    static final int ANY_LIMIT = 4;
    static final int AUTO_LIMIT = 3;
    private static final int MAX_SNAPSHOT = 250_000;

    private final ModerationStore store;
    private final MatchStore matches;
    private final UserStore users;
    private final ChatSocket sockets;
    private final AppSettings settings;
    private final AppealStore appeals;
    private final Mailer mailer;

    public ModerationService(ModerationStore store, MatchStore matches, UserStore users, ChatSocket sockets,
                             AppSettings settings, AppealStore appeals, Mailer mailer) {
        this.store = store;
        this.matches = matches;
        this.users = users;
        this.sockets = sockets;
        this.settings = settings;
        this.appeals = appeals;
        this.mailer = mailer;
    }

    public void report(UUID me, UUID matchId, boolean automatic, String reason, String details, String snapshot) {
        UUID other = partner(matchId, me);
        String why = automatic ? "SEXUAL" : reason;
        if (why == null || !REASONS.contains(why)) {
            throw new ApiException(400, "Choose a reason for the report.");
        }
        String text = details == null ? "" : details.trim();
        // A picture that may show a child must never be copied or stored, so it is dropped here
        // even if a browser sends one. The report itself is still saved.
        boolean keepPicture = !automatic && !"UNDERAGE".equals(why);
        store.addReport(matchId, me, other, automatic ? "AUTO" : "USER", why,
                text.length() > 500 ? text.substring(0, 500) : text, keepPicture ? jpeg(snapshot) : null);
        if (!automatic) {
            matches.block(me, other);
        }
        sockets.endCall(me, matchId);
        suspendIfNeeded(other);
    }

    public void block(UUID me, UUID matchId) {
        matches.block(me, partner(matchId, me));
        sockets.endCall(me, matchId);
    }

    private void suspendIfNeeded(UUID user) {
        boolean severe = store.reporters(user, "USER", true) >= SEVERE_LIMIT
                || store.reporters(user, "AUTO", false) >= AUTO_LIMIT;
        boolean many = store.reporters(user, "USER", false) >= ANY_LIMIT;
        if ((severe || many) && store.suspend(user, severe ? 0 : 24)) {
            store.log(null, user, "AUTO_SUSPEND", severe ? "Until reviewed" : "24 hours");
            throwOut(user, "suspended");
        }
    }

    public void act(UUID admin, UUID user, String action, String note) {
        boolean done = switch (action == null ? "" : action) {
            case "SUSPEND" -> store.suspend(user, 72);
            case "BAN" -> store.ban(user);
            case "CLEAR" -> store.clear(user);
            default -> throw new ApiException(400, "Unknown action.");
        };
        if (!done) {
            throw new ApiException(409, "That account can't be changed.");
        }
        store.closeReports(user, "CLEAR".equals(action) ? "DISMISSED" : "ACTIONED");
        store.log(admin, user, action, note == null ? "" : note);
        if ("CLEAR".equals(action)) {
            appeals.closeFor(user, "ACCEPTED");
        } else {
            throwOut(user, "BAN".equals(action) ? "banned" : "suspended");
        }
    }

    public void decideAppeal(UUID admin, UUID appealId, boolean accept) {
        AppealStore.Open appeal = appeals.open(appealId)
                .orElseThrow(() -> new ApiException(409, "That appeal was already decided."));
        if (accept) {
            act(admin, appeal.userId(), "CLEAR", "Appeal accepted");
            mailer.send(appeal.email(), "Your appeal was accepted",
                    "Hello " + appeal.name() + ",\n\nWe looked at your account again and removed the restriction. "
                            + "You can log in now.\n\n" + settings.publicUrl + "/login\n");
        } else {
            appeals.closeFor(appeal.userId(), "REJECTED");
            store.log(admin, appeal.userId(), "APPEAL_REJECTED", "");
            mailer.send(appeal.email(), "Your appeal was not accepted",
                    "Hello " + appeal.name() + ",\n\nWe looked at your account again and the decision stays the same, "
                            + "because our rules were broken.\n\n" + settings.publicUrl + "/rules\n");
        }
    }

    private void throwOut(UUID user, String reason) {
        users.closeAllSessions(user);
        sockets.kick(user, reason);
    }

    private UUID partner(UUID matchId, UUID me) {
        return matches.partner(matchId, me).orElseThrow(() -> new ApiException(404, "That call is no longer available."));
    }

    private static byte[] jpeg(String dataUrl) {
        String prefix = "data:image/jpeg;base64,";
        if (dataUrl == null || !dataUrl.startsWith(prefix)) {
            return null;
        }
        try {
            byte[] b = Base64.getDecoder().decode(dataUrl.substring(prefix.length()));
            boolean isJpeg = b.length > 3 && (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8 && (b[2] & 0xff) == 0xff;
            return isJpeg && b.length <= MAX_SNAPSHOT ? b : null;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /** Once a day at 03:30 India time (22:00 UTC): old records are erased. */
    @Scheduled(cron = "0 0 22 * * *", zone = "UTC")
    public void cleanUp() {
        store.purge(settings.retentionDays);
    }
}
