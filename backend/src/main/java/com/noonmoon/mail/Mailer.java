package com.noonmoon.mail;

import com.noonmoon.config.AppSettings;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sends email through Resend (resend.com). To use another service, change only this class.
 *
 * Mail goes out in the background, so a page never waits for it and response times don't reveal
 * whether an email address has an account.
 */
@Component
public class Mailer {
    private static final Logger log = LoggerFactory.getLogger(Mailer.class);

    private final AppSettings settings;
    private final ObjectMapper json = JsonMapper.builder().build();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final ExecutorService queue = Executors.newFixedThreadPool(2, r -> {
        Thread t = new Thread(r, "mail");
        t.setDaemon(true);
        return t;
    });

    public Mailer(AppSettings settings) {
        this.settings = settings;
        if (!settings.hasMail()) {
            log.warn("RESEND_API_KEY is not set: no email will be sent. {}", settings.isLocal()
                    ? "Links are written to this log instead."
                    : "Password reset is switched off.");
        }
        if (!settings.verifyEmail) {
            log.warn("Email verification is off. Turn it on before real people join.");
        }
    }

    public void send(String to, String subject, String text) {
        if (!settings.hasMail()) {
            // Never on a real server: anyone who can read the log could use the links.
            if (settings.isLocal()) {
                log.info("Email to {}: {}\n{}", to, subject, text);
            }
            return;
        }
        queue.execute(() -> deliver(to, subject, text));
    }

    private void deliver(String to, String subject, String text) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(settings.mailApiUrl))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + settings.resendApiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(Map.of(
                            "from", settings.mailFrom, "to", List.of(to), "subject", subject, "text", text))))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 != 2) {
                log.error("Email service answered {}: {}", response.statusCode(), response.body());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.error("Could not send an email", e);
        }
    }
}
