package com.noonmoon.common;

import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Counts calls per key in fixed time windows. Kept in memory, so it is per server. */
@Component
public class RateLimiter {
    private record Window(long endsAt, int count) {}

    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    public boolean allow(String key, int limit, long seconds) {
        long now = System.currentTimeMillis();
        Window w = windows.compute(key, (k, old) -> old == null || old.endsAt() <= now
                ? new Window(now + seconds * 1000, 1)
                : new Window(old.endsAt(), old.count() + 1));
        return w.count() <= limit;
    }

    public void check(String key, int limit, long seconds) {
        if (!allow(key, limit, seconds)) {
            throw new ApiException(429, "Too many tries. Wait a few minutes and try again.");
        }
    }

    @Scheduled(fixedDelay = 60_000)
    public void forgetOld() {
        long now = System.currentTimeMillis();
        windows.values().removeIf(w -> w.endsAt() <= now);
    }
}
