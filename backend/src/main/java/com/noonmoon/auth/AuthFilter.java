package com.noonmoon.auth;

import com.noonmoon.config.AppSettings;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Runs before every request: security headers, origin check, country block and login check. */
@Component
public class AuthFilter extends OncePerRequestFilter {
    public static final String COOKIE = "nm_session";
    public static final String USER = "noonmoon.user";
    private static final Set<String> PUBLIC =
            Set.of("/api/auth/signup", "/api/auth/login", "/api/auth/logout", "/api/auth/verify", "/api/auth/forgot",
                    "/api/auth/reset", "/api/auth/appeal", "/api/public", "/api/health");
    /** What an account can't use until its email address is confirmed. */
    private static final Set<String> NEEDS_EMAIL = Set.of("/ws", "/api/ice");
    private static final int MAX_BODY = 600_000;

    private final UserStore users;
    private final AppSettings settings;

    public AuthFilter(UserStore users, AppSettings settings) {
        this.users = users;
        this.settings = settings;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        res.setHeader("Permissions-Policy", "camera=(self), microphone=(self)");
        if (settings.secureCookie) {
            res.setHeader("Strict-Transport-Security", "max-age=31536000");
        }

        String path = req.getRequestURI();
        boolean api = path.startsWith("/api/");
        if (!api && !path.equals("/ws")) {
            chain.doFilter(req, res);
            return;
        }
        if (api) {
            res.setHeader("Cache-Control", "no-store");
        }

        String country = req.getHeader("CF-IPCountry");
        if (country != null && settings.blockedCountries.contains(country.toUpperCase(Locale.ROOT))) {
            fail(res, 451, "This service is not available in your country yet.");
            return;
        }
        // Stops other websites from sending requests with a visitor's cookie.
        boolean changesData = !Set.of("GET", "HEAD").contains(req.getMethod());
        if ((changesData || !api) && !settings.origins.contains(String.valueOf(req.getHeader("Origin")))) {
            fail(res, 403, "This address is not allowed. Add it to APP_ORIGINS.");
            return;
        }
        if (req.getContentLengthLong() > MAX_BODY || req.getHeader("Transfer-Encoding") != null) {
            fail(res, 413, "That is too large to send.");
            return;
        }

        String token = token(req);
        User user = token == null ? null : users.bySession(token).orElse(null);
        if (user != null) {
            req.setAttribute(USER, user);
        }
        if (user == null && !PUBLIC.contains(path)) {
            fail(res, 401, "Please log in.");
            return;
        }
        if (user != null && settings.verifyEmail && !user.emailVerified() && NEEDS_EMAIL.contains(path)) {
            fail(res, 403, "Confirm your email address first.");
            return;
        }
        if (path.startsWith("/api/admin/") && !user.isAdmin()) {
            fail(res, 403, "Moderators only.");
            return;
        }
        chain.doFilter(req, res);
    }

    public static String token(HttpServletRequest req) {
        return cookie(req, COOKIE);
    }

    static String cookie(HttpServletRequest req, String name) {
        if (req.getCookies() != null) {
            for (Cookie c : req.getCookies()) {
                if (name.equals(c.getName()) && !c.getValue().isEmpty()) {
                    return c.getValue();
                }
            }
        }
        return null;
    }

    public String clientIp(HttpServletRequest req) {
        if (!settings.clientIpHeader.isEmpty()) {
            String value = req.getHeader(settings.clientIpHeader);
            if (value != null && !value.isBlank()) {
                return value.trim();
            }
        }
        return req.getRemoteAddr();
    }

    private static void fail(HttpServletResponse res, int status, String message) throws IOException {
        res.setStatus(status);
        res.setContentType("application/json;charset=UTF-8");
        res.getWriter().write("{\"error\":\"" + message + "\"}");
    }
}
