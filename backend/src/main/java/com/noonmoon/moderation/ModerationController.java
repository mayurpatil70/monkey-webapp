package com.noonmoon.moderation;

import com.noonmoon.auth.AuthFilter;
import com.noonmoon.auth.User;
import com.noonmoon.common.ApiException;
import com.noonmoon.common.RateLimiter;
import com.noonmoon.match.ChatSocket;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** /api/admin/** is limited to moderators in AuthFilter. */
@RestController
public class ModerationController {
    public record Report(String matchId, boolean automatic, String reason, String details, String snapshot) {}

    public record Block(String matchId) {}

    public record Action(String action, String note) {}

    public record Decision(boolean accept) {}

    private final ModerationService service;
    private final ModerationStore store;
    private final RateLimiter limiter;
    private final ChatSocket sockets;
    private final AppealStore appeals;

    public ModerationController(ModerationService service, ModerationStore store, RateLimiter limiter,
                                ChatSocket sockets, AppealStore appeals) {
        this.service = service;
        this.store = store;
        this.limiter = limiter;
        this.sockets = sockets;
        this.appeals = appeals;
    }

    @PostMapping("/api/reports")
    public ResponseEntity<Void> report(@RequestAttribute(AuthFilter.USER) User me, @RequestBody Report in) {
        limiter.check("report:" + me.id(), 30, 3600);
        service.report(me.id(), id(in.matchId()), in.automatic(), in.reason(), in.details(), in.snapshot());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/api/blocks")
    public ResponseEntity<Void> block(@RequestAttribute(AuthFilter.USER) User me, @RequestBody Block in) {
        limiter.check("block:" + me.id(), 60, 3600);
        service.block(me.id(), id(in.matchId()));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/admin/reports")
    public List<ModerationStore.ReportRow> open() {
        return store.open();
    }

    @GetMapping("/api/admin/flagged")
    public List<ModerationStore.FlagRow> flagged() {
        return store.flagged();
    }

    @GetMapping("/api/admin/appeals")
    public List<AppealStore.Row> appeals() {
        return appeals.list();
    }

    @PostMapping("/api/admin/appeals/{id}")
    public ResponseEntity<Void> decide(@RequestAttribute(AuthFilter.USER) User admin, @PathVariable("id") String appealId,
                                       @RequestBody Decision in) {
        service.decideAppeal(admin.id(), id(appealId), in.accept());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/admin/totals")
    public Map<String, Object> totals() {
        Map<String, Object> out = new HashMap<>(store.totals());
        out.put("online", sockets.online());
        return out;
    }

    @GetMapping("/api/admin/reports/{id}/snapshot")
    public ResponseEntity<byte[]> snapshot(@PathVariable("id") String reportId) {
        byte[] picture = store.snapshot(id(reportId)).orElseThrow(() -> new ApiException(404, "No picture."));
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).body(picture);
    }

    @PostMapping("/api/admin/users/{id}/action")
    public ResponseEntity<Void> act(@RequestAttribute(AuthFilter.USER) User admin, @PathVariable("id") String userId,
                                    @RequestBody Action in) {
        service.act(admin.id(), id(userId), in.action(), in.note());
        return ResponseEntity.noContent().build();
    }

    private static UUID id(String s) {
        try {
            return UUID.fromString(s == null ? "" : s);
        } catch (IllegalArgumentException e) {
            throw new ApiException(400, "That id is not valid.");
        }
    }
}
