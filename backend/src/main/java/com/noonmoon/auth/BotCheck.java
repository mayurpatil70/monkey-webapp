package com.noonmoon.auth;

import com.noonmoon.common.ApiException;
import com.noonmoon.config.AppSettings;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/** Cloudflare Turnstile. Does nothing until both Turnstile values are set. */
@Component
public class BotCheck {
    private static final Logger log = LoggerFactory.getLogger(BotCheck.class);

    private final AppSettings settings;
    private final ObjectMapper json = JsonMapper.builder().build();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public BotCheck(AppSettings settings) {
        this.settings = settings;
    }

    public void require(String token) {
        if (settings.turnstileSecret.isEmpty()) {
            return;
        }
        if (token == null || token.isBlank() || token.length() > 2048) {
            throw new ApiException(400, "Complete the check that shows you are a person.");
        }
        boolean passed;
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(settings.turnstileVerifyUrl))
                    .timeout(Duration.ofSeconds(8))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString("secret=" + encode(settings.turnstileSecret)
                            + "&response=" + encode(token)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            passed = Boolean.TRUE.equals(json.readValue(response.body(), Map.class).get("success"));
        } catch (Exception e) {
            if (e instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            log.error("Could not reach Turnstile", e);
            throw new ApiException(503, "We couldn't check that you are a person. Try again in a minute.");
        }
        if (!passed) {
            throw new ApiException(400, "The check that you are a person did not pass. Try it again.");
        }
    }

    private static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
