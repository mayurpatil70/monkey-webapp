package com.noonmoon.match;

import com.noonmoon.auth.AuthFilter;
import com.noonmoon.auth.User;
import com.noonmoon.common.RateLimiter;
import java.io.IOException;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/**
 * The live connection to each browser. It pairs people, passes along the messages two browsers
 * need to start a direct video call, and carries text chat. Video and audio never pass through here.
 *
 * From browser: find, next, leave, signal, chat, typing, seen, ping
 * To browser:   waiting, matched, signal, chat, delivered, typing, seen, peerLeft, pong, slowDown, error, closed
 */
@Component
public class ChatSocket extends TextWebSocketHandler {
    private static final Logger log = LoggerFactory.getLogger(ChatSocket.class);
    private static final int MAX_MESSAGE = 64 * 1024;
    private static final int MAX_CHAT = 500;
    private static final long SILENT_MS = 150_000;

    private record Room(UUID matchId, UUID a, UUID b) {
        UUID other(UUID me) {
            return me.equals(a) ? b : a;
        }
    }

    private static final class Client {
        final User user;
        final WebSocketSession session;
        volatile long lastSeen = System.currentTimeMillis();
        volatile int utcOffsetMinutes;
        /** Guarded by "lock". */
        Room room;

        Client(User user, WebSocketSession session) {
            this.user = user;
            this.session = session;
        }
    }

    private final ObjectMapper json = JsonMapper.builder().build();
    private final Matchmaker matchmaker = new Matchmaker(System::currentTimeMillis);
    private final ConcurrentHashMap<UUID, Client> clients = new ConcurrentHashMap<>();
    private final Object lock = new Object();
    private final MatchStore matches;
    private final RateLimiter limiter;

    public ChatSocket(MatchStore matches, RateLimiter limiter) {
        this.matches = matches;
        this.limiter = limiter;
    }

    public int online() {
        return clients.size();
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession raw) {
        User user = (User) raw.getAttributes().get(AuthFilter.USER);
        raw.setTextMessageSizeLimit(MAX_MESSAGE);
        Client client = new Client(user, new ConcurrentWebSocketSessionDecorator(raw, 5_000, 256 * 1024));
        Client old = clients.put(user.id(), client);
        if (old != null) {
            release(old);
            send(old, Map.of("type", "closed", "reason", "replaced"));
            close(old);
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession raw, CloseStatus status) {
        Client client = clientOf(raw);
        if (client != null && clients.remove(client.user.id(), client)) {
            release(client);
        }
    }

    @Override
    public void handleTransportError(WebSocketSession raw, Throwable error) {
        log.debug("Connection problem: {}", error.toString());
    }

    @Override
    protected void handleTextMessage(WebSocketSession raw, TextMessage message) {
        Client me = clientOf(raw);
        if (me == null) {
            return;
        }
        me.lastSeen = System.currentTimeMillis();
        if (!limiter.allow("ws:" + me.user.id(), 200, 10)) {
            send(me, Map.of("type", "slowDown"));
            return;
        }
        JsonNode in;
        try {
            in = json.readTree(message.getPayload());
        } catch (Exception e) {
            send(me, Map.of("type", "error"));
            return;
        }
        try {
            switch (in.path("type").asString("")) {
                case "find", "next" -> find(me, in);
                case "leave" -> release(me);
                case "signal" -> signal(me, in);
                case "chat" -> chat(me, in);
                case "typing" -> passOn(me, in, Map.of("type", "typing"));
                case "seen" -> passOn(me, in, Map.of("type", "seen", "id", messageId(in)));
                case "ping" -> send(me, Map.of("type", "pong", "online", online()));
                default -> { }
            }
        } catch (Exception e) {
            log.warn("Could not handle a message", e);
            send(me, Map.of("type", "error"));
        }
    }

    private void find(Client me, JsonNode in) {
        release(me);
        if (!limiter.allow("find:" + me.user.id(), 40, 60)) {
            send(me, Map.of("type", "slowDown"));
            return;
        }
        me.utcOffsetMinutes = offset(in.path("timeZone").asString(""));
        String want = in.path("country").asString("");
        String interests = in.path("interests").asString("");
        Matchmaker.Seeker seeker = new Matchmaker.Seeker(me.user.id(), me.user.country(),
                want.isEmpty() ? null : want,
                interests.isEmpty() ? Set.of() : Set.copyOf(List.of(interests.split(",")).stream().limit(5).toList()),
                matches.blockedBy(me.user.id()), System.currentTimeMillis());
        send(me, Map.of("type", "waiting", "online", online()));
        Optional<Matchmaker.Pair> pair = matchmaker.enqueue(seeker);
        // The connection may have closed while we were reading the block list.
        if (clients.get(me.user.id()) != me) {
            matchmaker.remove(me.user.id());
        }
        pair.ifPresent(this::connect);
    }

    private void connect(Matchmaker.Pair pair) {
        Client a = clients.get(pair.a().id());
        Client b = clients.get(pair.b().id());
        Room room = new Room(UUID.randomUUID(), pair.a().id(), pair.b().id());
        boolean ready = false;
        try {
            if (a != null && b != null) {
                matches.started(room.matchId(), room.a(), room.b());
                synchronized (lock) {
                    ready = clients.get(room.a()) == a && clients.get(room.b()) == b
                            && a.room == null && b.room == null;
                    if (ready) {
                        a.room = room;
                        b.room = room;
                    }
                }
            }
        } catch (RuntimeException e) {
            log.error("Could not start a match", e);
        }
        if (!ready) {
            // One side vanished at the last moment. The one still here is told to search again.
            for (Client c : new Client[] {a, b}) {
                if (c != null) {
                    send(c, Map.of("type", "peerLeft"));
                }
            }
            return;
        }
        send(a, matched(room, b, pair.shared(), true));
        send(b, matched(room, a, pair.shared(), false));
    }

    private static Map<String, Object> matched(Room room, Client peer, Set<String> shared, boolean caller) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("type", "matched");
        out.put("matchId", room.matchId().toString());
        out.put("caller", caller);
        out.put("name", peer.user.displayName());
        out.put("country", peer.user.country());
        out.put("utcOffset", peer.utcOffsetMinutes);
        out.put("shared", shared);
        return out;
    }

    private void signal(Client me, JsonNode in) {
        Client peer = peerIn(me, in.path("matchId").asString(""));
        if (peer != null) {
            send(peer, Map.of("type", "signal", "matchId", in.path("matchId").asString(""), "data", in.path("data")));
        }
    }

    private void chat(Client me, JsonNode in) {
        String text = in.path("text").asString("").trim();
        Client peer = peerIn(me, in.path("matchId").asString(""));
        if (peer == null || text.isEmpty() || !limiter.allow("chat:" + me.user.id(), 15, 10)) {
            return;
        }
        send(peer, Map.of("type", "chat", "id", messageId(in),
                "text", text.length() > MAX_CHAT ? text.substring(0, MAX_CHAT) : text));
        if (peer.session.isOpen()) {
            send(me, Map.of("type", "delivered", "id", messageId(in)));
        }
    }

    private void passOn(Client me, JsonNode in, Map<String, ?> message) {
        Client peer = peerIn(me, in.path("matchId").asString(""));
        if (peer != null) {
            send(peer, message);
        }
    }

    /** Made by the sender's browser, so both sides can talk about the same message. */
    private static String messageId(JsonNode in) {
        String id = in.path("id").asString("");
        return id.length() > 40 ? id.substring(0, 40) : id;
    }

    /** The other person, but only if the message is about the call that is running now. */
    private Client peerIn(Client me, String matchId) {
        synchronized (lock) {
            if (me.room == null || !me.room.matchId().toString().equals(matchId)) {
                return null;
            }
            return clients.get(me.room.other(me.user.id()));
        }
    }

    /** Leaves the queue and ends the current call, if any. */
    private void release(Client me) {
        if (clients.get(me.user.id()) == me || !clients.containsKey(me.user.id())) {
            matchmaker.remove(me.user.id());
        }
        Room room;
        Client peer = null;
        synchronized (lock) {
            room = me.room;
            me.room = null;
            if (room != null) {
                Client other = clients.get(room.other(me.user.id()));
                if (other != null && room.equals(other.room)) {
                    other.room = null;
                    peer = other;
                }
            }
        }
        if (room == null) {
            return;
        }
        matchmaker.parted(room.a(), room.b());
        if (peer != null) {
            send(peer, Map.of("type", "peerLeft"));
        }
        try {
            matches.ended(room.matchId());
        } catch (RuntimeException e) {
            log.warn("Could not record the end of a match", e);
        }
    }

    /** Ends the call between two people, used right after a report or block. */
    public void endCall(UUID userId, UUID matchId) {
        Client client = clients.get(userId);
        if (client != null) {
            boolean inThatCall;
            synchronized (lock) {
                inThatCall = client.room != null && client.room.matchId().equals(matchId);
            }
            if (inThatCall) {
                release(client);
            }
        }
    }

    /** Disconnects someone at once: ban, suspension or account deletion. */
    public void kick(UUID userId, String reason) {
        Client client = clients.remove(userId);
        if (client != null) {
            release(client);
            send(client, Map.of("type", "closed", "reason", reason));
            close(client);
        }
    }

    @Scheduled(fixedDelay = 1_000)
    public void tick() {
        matchmaker.sweep().forEach(this::connect);
        long now = System.currentTimeMillis();
        for (Client c : clients.values()) {
            if (now - c.lastSeen > SILENT_MS) {
                close(c);
                if (clients.remove(c.user.id(), c)) {
                    release(c);
                }
            }
        }
    }

    private Client clientOf(WebSocketSession raw) {
        User user = (User) raw.getAttributes().get(AuthFilter.USER);
        Client c = user == null ? null : clients.get(user.id());
        return c != null && c.session.getId().equals(raw.getId()) ? c : null;
    }

    private void send(Client to, Map<String, ?> message) {
        try {
            if (to.session.isOpen()) {
                to.session.sendMessage(new TextMessage(json.writeValueAsString(message)));
            }
        } catch (Exception e) {
            log.debug("Could not send: {}", e.toString());
        }
    }

    private static void close(Client c) {
        try {
            c.session.close(CloseStatus.NORMAL);
        } catch (IOException e) {
            log.debug("Could not close: {}", e.toString());
        }
    }

    /** Only the offset is shared with the other person, never the city in the zone name. */
    private static int offset(String zone) {
        try {
            return ZoneId.of(zone).getRules().getOffset(Instant.now()).getTotalSeconds() / 60;
        } catch (DateTimeException e) {
            return 0;
        }
    }
}
