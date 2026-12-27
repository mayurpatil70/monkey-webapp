package com.noonmoon.ice;

import com.noonmoon.auth.AuthFilter;
import com.noonmoon.auth.User;
import com.noonmoon.common.ApiException;
import com.noonmoon.common.RateLimiter;
import com.noonmoon.config.AppSettings;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/**
 * Tells the browser which servers help two people connect. STUN is free and enough on many home
 * networks. TURN relays the video when a direct link is impossible, which is common on mobile data.
 */
@RestController
public class IceController {
    private static final Logger log = LoggerFactory.getLogger(IceController.class);
    private static final int VALID_SECONDS = 4 * 3600;
    private static final List<Map<String, String>> STUN_ONLY =
            List.of(Map.of("urls", "stun:stun.cloudflare.com:3478"));

    private final AppSettings settings;
    private final RateLimiter limiter;
    private final ObjectMapper json = JsonMapper.builder().build();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public IceController(AppSettings settings, RateLimiter limiter) {
        this.settings = settings;
        this.limiter = limiter;
    }

    @GetMapping("/api/ice")
    public Map<String, Object> ice(@RequestAttribute(AuthFilter.USER) User me) {
        limiter.check("ice:" + me.id(), 30, 3600);
        Object servers = STUN_ONLY;
        if (settings.hasTurn()) {
            try {
                servers = cloudflare();
            } catch (Exception e) {
                if (e instanceof InterruptedException) {
                    Thread.currentThread().interrupt();
                }
                log.error("Could not get TURN details from Cloudflare", e);
                if (settings.relayOnly) {
                    // Never fall back to a direct link here: it would show people's IP addresses.
                    throw new ApiException(503, "Video calls are unavailable right now. Try again in a minute.");
                }
            }
        }
        return Map.of("iceServers", servers, "relayOnly", settings.relayOnly);
    }

    private Object cloudflare() throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create("https://rtc.live.cloudflare.com/v1/turn/keys/"
                        + settings.turnKeyId + "/credentials/generate-ice-servers"))
                .timeout(Duration.ofSeconds(8))
                .header("Authorization", "Bearer " + settings.turnApiToken)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"ttl\":" + VALID_SECONDS + "}"))
                .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() / 100 != 2) {
            throw new IllegalStateException("Cloudflare answered " + response.statusCode());
        }
        Object servers = json.readValue(response.body(), Map.class).get("iceServers");
        if (servers == null) {
            throw new IllegalStateException("Cloudflare sent no iceServers");
        }
        return servers;
    }
}
