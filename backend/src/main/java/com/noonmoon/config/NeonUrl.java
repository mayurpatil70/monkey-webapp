package com.noonmoon.config;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

/**
 * Turns the connection string Neon shows (postgresql://user:pass@host/db?sslmode=require...)
 * into the three values the Java driver needs.
 */
public record NeonUrl(String jdbcUrl, String user, String password) {

    public static NeonUrl parse(String raw) {
        String value = raw.trim();
        if (value.startsWith("jdbc:")) {
            throw new IllegalArgumentException(
                    "DATABASE_URL must start with postgresql:// - paste it exactly as Neon shows it");
        }
        URI uri = URI.create(value);
        String host = uri.getHost();
        if (host == null || uri.getRawUserInfo() == null || uri.getPath() == null || uri.getPath().length() < 2) {
            throw new IllegalArgumentException("DATABASE_URL must look like postgresql://user:password@host/database");
        }
        // The app keeps its own small pool, and migrations need a direct session,
        // so Neon's "-pooler" address is swapped for the direct one.
        host = host.replaceFirst("-pooler(?=\\.)", "");
        int port = uri.getPort() == -1 ? 5432 : uri.getPort();
        boolean local = host.equals("localhost") || host.equals("127.0.0.1");
        String[] login = uri.getRawUserInfo().split(":", 2);
        return new NeonUrl(
                "jdbc:postgresql://" + host + ":" + port + uri.getPath() + (local ? "" : "?sslmode=require"),
                decode(login[0]),
                login.length > 1 ? decode(login[1]) : "");
    }

    private static String decode(String s) {
        return URLDecoder.decode(s.replace("+", "%2B"), StandardCharsets.UTF_8);
    }
}
