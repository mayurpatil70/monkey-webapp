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
        if (relayOnly && !hasTurn()) {
            throw new IllegalStateException(
                    "RELAY_ONLY=true needs CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_API_TOKEN");
        }
    }

    public boolean hasTurn() {
        return !turnKeyId.isEmpty() && !turnApiToken.isEmpty();
    }

    private static List<String> split(String value) {
        return Arrays.stream(value.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }
}
