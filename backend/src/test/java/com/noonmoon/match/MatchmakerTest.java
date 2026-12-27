package com.noonmoon.match;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.noonmoon.match.Matchmaker.Seeker;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class MatchmakerTest {
    private long now = 1_000_000;
    private final Matchmaker m = new Matchmaker(() -> now);
    private final UUID a = UUID.randomUUID();
    private final UUID b = UUID.randomUUID();
    private final UUID c = UUID.randomUUID();

    private Seeker s(UUID id, String country, String want, Set<String> interests, Set<UUID> blocked) {
        return new Seeker(id, country, want, interests, blocked, now);
    }

    private Seeker plain(UUID id) {
        return s(id, "IN", null, Set.of(), Set.of());
    }

    @Test
    void pairsTwoPeopleAndEmptiesTheQueue() {
        assertTrue(m.enqueue(plain(a)).isEmpty());
        assertTrue(m.enqueue(plain(b)).isPresent());
        assertTrue(m.enqueue(plain(c)).isEmpty());
    }

    @Test
    void neverPairsSomeoneWithThemselves() {
        m.enqueue(plain(a));
        assertTrue(m.enqueue(plain(a)).isEmpty());
        assertTrue(m.sweep().isEmpty());
    }

    @Test
    void blockWorksInBothDirections() {
        m.enqueue(s(a, "IN", null, Set.of(), Set.of(b)));
        assertTrue(m.enqueue(plain(b)).isEmpty());
        now += 60_000;
        assertTrue(m.sweep().isEmpty());
    }

    @Test
    void countryChoiceMustSuitBoth() {
        m.enqueue(s(a, "IN", "BR", Set.of(), Set.of()));
        assertTrue(m.enqueue(s(b, "BR", "JP", Set.of(), Set.of())).isEmpty());
        assertTrue(m.enqueue(s(c, "BR", "IN", Set.of(), Set.of())).isPresent());
    }

    @Test
    void sharedInterestWinsOverWaitingLonger() {
        m.enqueue(s(a, "IN", null, Set.of("chess"), Set.of()));
        m.enqueue(s(b, "IN", null, Set.of("music"), Set.of()));
        var pair = m.enqueue(s(c, "IN", null, Set.of("music"), Set.of())).orElseThrow();
        assertEquals(b, pair.a().id());
        assertEquals(Set.of("music"), pair.shared());
    }

    @Test
    void acceptsAnyoneAfterFourSeconds() {
        m.enqueue(s(a, "IN", null, Set.of("chess"), Set.of()));
        assertTrue(m.enqueue(s(b, "IN", null, Set.of("music"), Set.of())).isEmpty());
        now += 3_999;
        assertTrue(m.sweep().isEmpty());
        now += 1;
        assertEquals(1, m.sweep().size());
    }

    @Test
    void doesNotRepeatAPairFor30Seconds() {
        m.enqueue(plain(a));
        m.enqueue(plain(b));
        m.enqueue(plain(a));
        assertTrue(m.enqueue(plain(b)).isEmpty());
        now += 30_000;
        assertEquals(1, m.sweep().size());
    }

    @Test
    void doesNotBringBackTheSamePersonAfterALongCall() {
        m.enqueue(plain(a));
        m.enqueue(plain(b));
        now += 600_000;
        m.sweep();
        m.parted(a, b);
        m.enqueue(plain(a));
        assertTrue(m.enqueue(plain(b)).isEmpty());
    }

    @Test
    void removedPeopleAreNotPaired() {
        m.enqueue(plain(a));
        m.remove(a);
        assertFalse(m.enqueue(plain(b)).isPresent());
    }
}
