package com.noonmoon.config;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Everything under "app:" in application.yml. */
@Component
public class AppSettings {
    public final String databaseUrl;
    public final List<String> origins;
    public final boolean secureCookie;
    public final String clientIpHeader;
    public final Set<String> blockedCountries;
    public final String supportEmail;
    public final int retentionDays;
    public final String turnKeyId;
    public final String turnApiToken;
    public final boolean relayOnly;
    /** The site's own address, used in email links. Never taken from the request. */
    public final String publicUrl;
    public final String resendApiKey;
    public final String mailFrom;
    public final String mailApiUrl;
    public final boolean verifyEmail;
    public final String turnstileSiteKey;
    public final String turnstileSecret;
    public final String turnstileVerifyUrl;

    public AppSettings(Environment env) {
        databaseUrl = env.getRequiredProperty("app.database-url");
        origins = split(env.getRequiredProperty("app.origins"));
        secureCookie = env.getProperty("app.secure-cookie", Boolean.class, false);
        clientIpHeader = env.getProperty("app.client-ip-header", "").trim();
        blockedCountries = split(env.getProperty("app.blocked-countries", "")).stream()
                .map(c -> c.toUpperCase(Locale.ROOT)).collect(Collectors.toUnmodifiableSet());
        supportEmail = env.getProperty("app.support-email", "");
        retentionDays = env.getProperty("app.retention-days", Integer.class, 180);
        turnKeyId = env.getProperty("app.turn.key-id", "").trim();
        turnApiToken = env.getProperty("app.turn.api-token", "").trim();
        relayOnly = env.getProperty("app.turn.relay-only", Boolean.class, false);
        publicUrl = origins.get(0);
        if (!isLocal() && databaseUrl.contains("@localhost")) {
            throw new IllegalStateException("DATABASE_URL is not set. Copy the connection string from Neon"
                    + " (console.neon.tech, Connect) into this server's environment settings.");
        }
        resendApiKey = env.getProperty("app.mail.resend-api-key", "").trim();
        mailFrom = env.getProperty("app.mail.from", "").trim();
        mailApiUrl = env.getProperty("app.mail.api-url", "https://api.resend.com/emails");
        String verify = env.getProperty("app.mail.require-verification", "").trim();
        verifyEmail = verify.isEmpty() ? hasMail() : Boolean.parseBoolean(verify);
        turnstileSiteKey = env.getProperty("app.turnstile.site-key", "").trim();
        turnstileSecret = env.getProperty("app.turnstile.secret", "").trim();
        turnstileVerifyUrl = env.getProperty("app.turnstile.verify-url",
                "https://challenges.cloudflare.com/turnstile/v0/siteverify");
        if (hasMail() && mailFrom.isEmpty()) {
            throw new IllegalStateException("RESEND_API_KEY needs MAIL_FROM, such as NoonMoon <hello@your-domain.com>");
        }
        if (verifyEmail && !hasMail() && !isLocal()) {
            throw new IllegalStateException("REQUIRE_EMAIL_VERIFICATION=true needs RESEND_API_KEY and MAIL_FROM");
        }
        if (turnstileSiteKey.isEmpty() != turnstileSecret.isEmpty()) {
            throw new IllegalStateException("Set both TURNSTILE_SITE_KEY and TURNSTILE_SECRET, or neither");
        }
        if (relayOnly && !hasTurn()) {
            throw new IllegalStateException(
                    "RELAY_ONLY=true needs CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_API_TOKEN");
        }
    }

    public boolean hasTurn() {
        return !turnKeyId.isEmpty() && !turnApiToken.isEmpty();
    }

    public boolean hasMail() {
        return !resendApiKey.isEmpty();
    }

    /** True when the site runs on the developer's own computer. */
    public boolean isLocal() {
        return publicUrl.startsWith("http://localhost");
    }

    private static List<String> split(String value) {
        return Arrays.stream(value.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }
}
