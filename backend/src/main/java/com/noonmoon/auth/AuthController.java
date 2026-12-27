package com.noonmoon.auth;

import com.noonmoon.common.ApiException;
import com.noonmoon.common.RateLimiter;
import com.noonmoon.config.AppSettings;
import com.noonmoon.mail.Mailer;
import com.noonmoon.match.ChatSocket;
import com.noonmoon.moderation.AppealStore;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AuthController {
    public record Signup(String email, String password, String displayName, String birthDate, String country,
                         List<String> interests, boolean acceptRules, String botToken) {}

    public record Login(String email, String password) {}

    public record Token(String token) {}

    public record Forgot(String email) {}

    public record Reset(String token, String password) {}

    public record Appeal(String email, String password, String message) {}

    public record Profile(String displayName, String country, List<String> interests) {}

    public record Me(String displayName, String country, List<String> interests, boolean admin, String email,
                     boolean mustConfirmEmail) {}

    private static final String DEVICE_COOKIE = "nm_device";
    private static final Pattern DEVICE = Pattern.compile("^[A-Za-z0-9_-]{43}$");
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final Pattern NAME = Pattern.compile("^[\\p{L}\\p{M}\\p{N} ._-]{2,20}$");
    private static final Set<String> COUNTRIES = Set.of(Locale.getISOCountries());

    private final UserStore users;
    private final RateLimiter limiter;
    private final AuthFilter filter;
    private final AppSettings settings;
    private final ChatSocket sockets;
    private final Mailer mailer;
    private final BotCheck bots;
    private final AppealStore appeals;

    public AuthController(UserStore users, RateLimiter limiter, AuthFilter filter, AppSettings settings,
                          ChatSocket sockets, Mailer mailer, BotCheck bots, AppealStore appeals) {
        this.users = users;
        this.limiter = limiter;
        this.filter = filter;
        this.settings = settings;
        this.sockets = sockets;
        this.mailer = mailer;
        this.bots = bots;
        this.appeals = appeals;
    }

    @PostMapping("/api/auth/signup")
    public ResponseEntity<Me> signup(@RequestBody Signup in, HttpServletRequest req) {
        String ip = filter.clientIp(req);
        // Generous, because many phones on one mobile network share an IP address.
        limiter.check("signup:" + ip, 30, 3600);

        String email = text(in.email());
        if (email.length() > 254 || !EMAIL.matcher(email).matches()) {
            throw new ApiException(400, "Enter a valid email address.");
        }
        String password = newPassword(in.password());
        if (!in.acceptRules()) {
            throw new ApiException(400, "You need to accept the rules to join.");
        }
        LocalDate born = birthDate(in.birthDate());
        if (Period.between(born, LocalDate.now(ZoneOffset.UTC)).getYears() < 18) {
            throw new ApiException(403, "You must be 18 or older to use this service.");
        }
        String name = name(in.displayName());
        String country = country(in.country());
        bots.require(in.botToken());
        String device = device(req);
        try {
            UUID id = users.create(email, Passwords.hash(password), name, born, country, interests(in.interests()), ip,
                    device);
            User user = users.byEmail(email).orElseThrow();
            sendConfirmation(user);
            return withCookies(users.openSession(id, ip, device), device, user);
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "An account with this email already exists. Log in instead.");
        }
    }

    @PostMapping("/api/auth/login")
    public ResponseEntity<Me> login(@RequestBody Login in, HttpServletRequest req) {
        User user = authenticate(in.email(), in.password(), req);
        if (!user.canUseService()) {
            throw new ApiException(403, "This account is " + ("BANNED".equals(user.status()) ? "banned" : "paused")
                    + " because of reports. If you think that is a mistake, you can appeal.");
        }
        String device = device(req);
        return withCookies(users.openSession(user.id(), filter.clientIp(req), device), device, user);
    }

    /** For accounts that can't log in, so the password is checked here instead of a session. */
    @PostMapping("/api/auth/appeal")
    public ResponseEntity<Void> appeal(@RequestBody Appeal in, HttpServletRequest req) {
        String message = text(in.message());
        if (message.length() < 20 || message.length() > 1000) {
            throw new ApiException(400, "Explain what happened in 20 to 1,000 characters.");
        }
        User user = authenticate(in.email(), in.password(), req);
        if (user.canUseService()) {
            throw new ApiException(409, "This account isn't paused or banned. You can log in.");
        }
        if (!appeals.add(user.id(), message)) {
            throw new ApiException(409, "You already appealed in the last 30 days. We will email you our decision.");
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/api/auth/verify")
    public ResponseEntity<Void> verify(@RequestBody Token in, HttpServletRequest req) {
        limiter.check("token:" + filter.clientIp(req), 60, 3600);
        users.markVerified(owner(in.token(), "VERIFY"));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/api/me/resend")
    public ResponseEntity<Void> resend(@RequestAttribute(AuthFilter.USER) User user) {
        if (!user.emailVerified()) {
            limiter.check("resend:" + user.id(), 5, 3600);
            sendConfirmation(user);
        }
        return ResponseEntity.noContent().build();
    }

    /** Always gives the same answer, so nobody can use it to find out who has an account. */
    @PostMapping("/api/auth/forgot")
    public ResponseEntity<Void> forgot(@RequestBody Forgot in, HttpServletRequest req) {
        if (!settings.hasMail() && !settings.isLocal()) {
            throw new ApiException(503, "We can't send email right now. Write to " + settings.supportEmail + ".");
        }
        String email = text(in.email());
        limiter.check("forgot-ip:" + filter.clientIp(req), 20, 3600);
        limiter.check("forgot:" + email.toLowerCase(Locale.ROOT), 5, 3600);
        users.byEmail(email).ifPresent(user -> mailer.send(user.email(), "Set a new password",
                "Hello " + user.displayName() + ",\n\nOpen this link to set a new password. It works once, for one hour:\n\n"
                        + link("/reset", users.emailToken(user.id(), "RESET", 1))
                        + "\n\nIf you didn't ask for this, ignore this email. Your password stays the same.\n"));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/api/auth/reset")
    public ResponseEntity<Void> reset(@RequestBody Reset in, HttpServletRequest req) {
        limiter.check("token:" + filter.clientIp(req), 60, 3600);
        String password = newPassword(in.password());
        UUID id = owner(in.token(), "RESET");
        users.setPassword(id, Passwords.hash(password));
        // Opening the link also proves the address is theirs.
        users.markVerified(id);
        users.closeAllSessions(id);
        sockets.kick(id, "loggedOut");
        return ResponseEntity.noContent().build();
    }

    private UUID owner(String token, String purpose) {
        return users.useEmailToken(text(token), purpose)
                .orElseThrow(() -> new ApiException(410, "This link has expired or was already used."));
    }

    private void sendConfirmation(User user) {
        if (settings.verifyEmail) {
            mailer.send(user.email(), "Confirm your email address",
                    "Hello " + user.displayName() + ",\n\nOpen this link to confirm your email address. It works for 24 hours:\n\n"
                            + link("/verify", users.emailToken(user.id(), "VERIFY", 24))
                            + "\n\nIf you didn't create an account, ignore this email.\n");
        }
    }

    /** The token follows a #, so browsers never send it to a server or to other sites. */
    private String link(String page, String token) {
        return settings.publicUrl + page + "#" + token;
    }

    private User authenticate(String rawEmail, String rawPassword, HttpServletRequest req) {
        String ip = filter.clientIp(req);
        String email = text(rawEmail);
        limiter.check("login-ip:" + ip, 60, 600);
        limiter.check("login:" + email.toLowerCase(Locale.ROOT), 10, 600);

        String password = rawPassword == null ? "" : rawPassword;
        if (password.length() > 128) {
            throw new ApiException(401, "Email or password is wrong.");
        }
        User user = users.byEmail(email).orElse(null);
        String stored = user == null ? Passwords.DUMMY : users.passwordHash(user.id());
        if (!Passwords.matches(password, stored) || user == null) {
            throw new ApiException(401, "Email or password is wrong.");
        }
        return user;
    }

    @PostMapping("/api/auth/logout")
    public ResponseEntity<Void> logout(HttpServletRequest req) {
        String token = AuthFilter.token(req);
        if (token != null) {
            users.closeSession(token);
        }
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO)).build();
    }

    @GetMapping("/api/me")
    public Me me(@RequestAttribute(AuthFilter.USER) User user) {
        return view(user);
    }

    @PutMapping("/api/me")
    public Me update(@RequestAttribute(AuthFilter.USER) User user, @RequestBody Profile in) {
        String name = name(in.displayName());
        String country = country(in.country());
        String interests = interests(in.interests());
        users.updateProfile(user.id(), name, country, interests);
        return new Me(name, country, list(interests), user.isAdmin(), user.email(), mustConfirm(user));
    }

    @DeleteMapping("/api/me")
    public ResponseEntity<Void> delete(@RequestAttribute(AuthFilter.USER) User user) {
        users.markDeleted(user.id());
        sockets.kick(user.id(), "deleted");
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO)).build();
    }

    @GetMapping("/api/public")
    public Map<String, Object> publicInfo() {
        return Map.of("online", sockets.online(), "supportEmail", settings.supportEmail,
                "botCheckKey", settings.turnstileSiteKey);
    }

    @GetMapping("/api/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    private ResponseEntity<Me> withCookies(String token, String device, User user) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie(token, Duration.ofDays(UserStore.SESSION_DAYS)),
                        cookie(DEVICE_COOKIE, device, Duration.ofDays(365)))
                .body(view(user));
    }

    /** A random id kept in the browser. It helps moderators notice a banned person signing up again. */
    private static String device(HttpServletRequest req) {
        String known = AuthFilter.cookie(req, DEVICE_COOKIE);
        return known != null && DEVICE.matcher(known).matches() ? known : UserStore.randomToken();
    }

    private String cookie(String value, Duration age) {
        return cookie(AuthFilter.COOKIE, value, age);
    }

    private String cookie(String name, String value, Duration age) {
        return name + "=" + value + "; Path=/; Max-Age=" + age.toSeconds() + "; HttpOnly; SameSite=Lax"
                + (settings.secureCookie ? "; Secure" : "");
    }

    private boolean mustConfirm(User u) {
        return settings.verifyEmail && !u.emailVerified();
    }

    private Me view(User u) {
        return new Me(u.displayName(), u.country(), list(u.interests()), u.isAdmin(), u.email(), mustConfirm(u));
    }

    private static List<String> list(String interests) {
        return interests.isEmpty() ? List.of() : List.of(interests.split(","));
    }

    private static String text(String s) {
        return s == null ? "" : s.trim();
    }

    private static String newPassword(String s) {
        if (s == null || s.length() < 10 || s.length() > 128) {
            throw new ApiException(400, "Use a password of 10 to 128 characters.");
        }
        return s;
    }

    private static LocalDate birthDate(String s) {
        try {
            LocalDate d = LocalDate.parse(text(s));
            if (d.isAfter(LocalDate.now(ZoneOffset.UTC)) || d.getYear() < 1900) {
                throw new ApiException(400, "Enter your real date of birth.");
            }
            return d;
        } catch (DateTimeParseException e) {
            throw new ApiException(400, "Enter your date of birth.");
        }
    }

    private static String name(String s) {
        String name = text(s).replaceAll("\\s+", " ");
        if (!NAME.matcher(name).matches()) {
            throw new ApiException(400, "Use a name of 2 to 20 letters or numbers.");
        }
        return name;
    }

    private String country(String s) {
        String c = text(s).toUpperCase(Locale.ROOT);
        if (!COUNTRIES.contains(c)) {
            throw new ApiException(400, "Choose your country.");
        }
        if (settings.blockedCountries.contains(c)) {
            throw new ApiException(451, "This service is not available in your country yet.");
        }
        return c;
    }

    /** Up to 5 short tags, lower case, stored as "music,football". */
    static String interests(List<String> in) {
        if (in == null) {
            return "";
        }
        return in.stream().filter(s -> s != null)
                .flatMap(s -> Arrays.stream(s.split(",")))
                .map(s -> s.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{M}\\p{N} -]", "").trim())
                .filter(s -> !s.isEmpty() && s.length() <= 24)
                .distinct().limit(5).collect(Collectors.joining(","));
    }
}
