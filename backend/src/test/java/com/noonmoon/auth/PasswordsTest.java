package com.noonmoon.auth;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class PasswordsTest {
    @Test
    void acceptsOnlyTheRightPassword() {
        String stored = Passwords.hash("correct horse battery");
        assertTrue(Passwords.matches("correct horse battery", stored));
        assertFalse(Passwords.matches("correct horse batterx", stored));
    }

    @Test
    void samePasswordIsStoredDifferentlyEachTime() {
        assertNotEquals(Passwords.hash("correct horse battery"), Passwords.hash("correct horse battery"));
    }
}
