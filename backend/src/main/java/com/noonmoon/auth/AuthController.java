package com.noonmoon.auth;

import com.noonmoon.common.ApiException;
import com.noonmoon.common.RateLimiter;
import com.noonmoon.config.AppSettings;
import com.noonmoon.match.ChatSocket;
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
                         List<String> interests, boolean acceptRules) {}

    public record Login(String email, String password) {}

    public record Profile(String displayName, String country, List<String> interests) {}

    public record Me(String displayName, String country, List<String> interests, boolean admin) {}

    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final Pattern NAME = Pattern.compile("^[\\p{L}\\p{M}\\p{N} ._-]{2,20}$");
    private static final Set<String> COUNTRIES = Set.of(Locale.getISOCountries());

    private final UserStore users;
    private final RateLimiter limiter;
    private final AuthFilter filter;
    private final AppSettings settings;
    private final ChatSocket sockets;

    public AuthController(UserStore users, RateLimiter limiter, AuthFilter filter, AppSettings settings,
                          ChatSocket sockets) {
        this.users = users;
        this.limiter = limiter;
        this.filter = filter;
        this.settings = settings;
        this.sockets = sockets;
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
        String password = in.password() == null ? "" : in.password();
        if (password.length() < 10 || password.length() > 128) {
            throw new ApiException(400, "Use a password of 10 to 128 characters.");
        }
        if (!in.acceptRules()) {
            throw new ApiException(400, "You need to accept the rules to join.");
        }
        LocalDate born = birthDate(in.birthDate());
        if (Period.between(born, LocalDate.now(ZoneOffset.UTC)).getYears() < 18) {
            throw new ApiException(403, "You must be 18 or older to use this service.");
        }
        String name = name(in.displayName());
        String country = country(in.country());
        try {
            UUID id = users.create(email, Passwords.hash(password), name, born, country, interests(in.interests()), ip);
            return withCookie(users.openSession(id, ip), users.byEmail(email).orElseThrow());
        } catch (DuplicateKeyException e) {
            throw new ApiException(409, "An account with this email already exists. Log in instead.");
        }
    }

    @PostMapping("/api/auth/login")
    public ResponseEntity<Me> login(@RequestBody Login in, HttpServletRequest req) {
        String ip = filter.clientIp(req);
        String email = text(in.email());
        limiter.check("login-ip:" + ip, 60, 600);
        limiter.check("login:" + email.toLowerCase(Locale.ROOT), 10, 600);

        String password = in.password() == null ? "" : in.password();
        if (password.length() > 128) {
            throw new ApiException(401, "Email or password is wrong.");
        }
        User user = users.byEmail(email).orElse(null);
        String stored = user == null ? Passwords.DUMMY : users.passwordHash(user.id());
        if (!Passwords.matches(password, stored) || user == null) {
            throw new ApiException(401, "Email or password is wrong.");
        }
        if (!user.canUseService()) {
            throw new ApiException(403, "This account is " + ("BANNED".equals(user.status()) ? "banned" : "paused")
                    + " because of reports. To appeal, write to " + settings.supportEmail + ".");
        }
        return withCookie(users.openSession(user.id(), ip), user);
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
        return new Me(name, country, list(interests), user.isAdmin());
    }

    @DeleteMapping("/api/me")
    public ResponseEntity<Void> delete(@RequestAttribute(AuthFilter.USER) User user) {
        users.markDeleted(user.id());
        sockets.kick(user.id(), "deleted");
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO)).build();
    }

    @GetMapping("/api/public")
    public Map<String, Object> publicInfo() {
        return Map.of("online", sockets.online(), "supportEmail", settings.supportEmail);
    }

    @GetMapping("/api/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    private ResponseEntity<Me> withCookie(String token, User user) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie(token, Duration.ofDays(UserStore.SESSION_DAYS)))
                .body(view(user));
    }

    private String cookie(String value, Duration age) {
        return AuthFilter.COOKIE + "=" + value + "; Path=/; Max-Age=" + age.toSeconds() + "; HttpOnly; SameSite=Lax"
                + (settings.secureCookie ? "; Secure" : "");
    }

    private static Me view(User u) {
        return new Me(u.displayName(), u.country(), list(u.interests()), u.isAdmin());
    }

    private static List<String> list(String interests) {
        return interests.isEmpty() ? List.of() : List.of(interests.split(","));
    }

    private static String text(String s) {
        return s == null ? "" : s.trim();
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
