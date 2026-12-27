package com.noonmoon.match;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.LongSupplier;

/**
 * Decides who meets whom. No networking or database here, so it is easy to test.
 *
 * Rules, in order: never pair people where either has blocked the other, respect both people's
 * country choice, don't repeat a pair for 30 seconds after their call ends, prefer a shared interest. After 4 seconds
 * of waiting a shared interest is no longer required.
 */
public class Matchmaker {
    static final long INTEREST_WAIT_MS = 4_000;
    static final long REPEAT_WAIT_MS = 30_000;

    /** wantCountry is null for "anywhere". */
    public record Seeker(UUID id, String country, String wantCountry, Set<String> interests, Set<UUID> blocked,
                         long since) {}

    public record Pair(Seeker a, Seeker b, Set<String> shared) {}

    private record PairKey(UUID low, UUID high) {
        static PairKey of(UUID x, UUID y) {
            return x.compareTo(y) < 0 ? new PairKey(x, y) : new PairKey(y, x);
        }
    }

    private final LongSupplier clock;
    private final LinkedHashMap<UUID, Seeker> waiting = new LinkedHashMap<>();
    private final Map<PairKey, Long> recent = new HashMap<>();

    public Matchmaker(LongSupplier clock) {
        this.clock = clock;
    }

    /** Joins the queue and pairs straight away if someone suitable is waiting. */
    public synchronized Optional<Pair> enqueue(Seeker seeker) {
        waiting.remove(seeker.id());
        Optional<Pair> pair = findFor(seeker);
        if (pair.isPresent()) {
            take(pair.get());
        } else {
            waiting.put(seeker.id(), seeker);
        }
        return pair;
    }

    /** Called every second: picks up people whose waiting time has loosened the rules. */
    public synchronized List<Pair> sweep() {
        long now = clock.getAsLong();
        recent.values().removeIf(t -> now - t >= REPEAT_WAIT_MS);
        List<Pair> pairs = new ArrayList<>();
        for (Seeker s : List.copyOf(waiting.values())) {
            if (waiting.containsKey(s.id())) {
                findFor(s).ifPresent(p -> {
                    take(p);
                    pairs.add(p);
                });
            }
        }
        return pairs;
    }

    /** Called when a call ends, so pressing Next never brings the same person straight back. */
    public synchronized void parted(UUID a, UUID b) {
        recent.put(PairKey.of(a, b), clock.getAsLong());
    }

    public synchronized void remove(UUID id) {
        waiting.remove(id);
    }

    private void take(Pair p) {
        waiting.remove(p.a().id());
        waiting.remove(p.b().id());
        recent.put(PairKey.of(p.a().id(), p.b().id()), clock.getAsLong());
    }

    private Optional<Pair> findFor(Seeker s) {
        long now = clock.getAsLong();
        Pair fallback = null;
        for (Seeker other : waiting.values()) {
            if (!allowed(s, other, now)) {
                continue;
            }
            Set<String> shared = new HashSet<>(s.interests());
            shared.retainAll(other.interests());
            Pair pair = new Pair(other, s, shared);
            if (!shared.isEmpty()) {
                return Optional.of(pair);
            }
            boolean noOneIsPicky = s.interests().isEmpty() && other.interests().isEmpty();
            boolean waitedEnough = now - Math.min(s.since(), other.since()) >= INTEREST_WAIT_MS;
            if (fallback == null && (noOneIsPicky || waitedEnough)) {
                fallback = pair;
            }
        }
        return Optional.ofNullable(fallback);
    }

    private boolean allowed(Seeker a, Seeker b, long now) {
        if (a.id().equals(b.id()) || a.blocked().contains(b.id()) || b.blocked().contains(a.id())) {
            return false;
        }
        if (a.wantCountry() != null && !a.wantCountry().equals(b.country())) {
            return false;
        }
        if (b.wantCountry() != null && !b.wantCountry().equals(a.country())) {
            return false;
        }
        Long last = recent.get(PairKey.of(a.id(), b.id()));
        return last == null || now - last >= REPEAT_WAIT_MS;
    }
}
