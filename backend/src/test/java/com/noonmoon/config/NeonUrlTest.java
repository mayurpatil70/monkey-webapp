package com.noonmoon.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class NeonUrlTest {
    @Test
    void readsTheStringNeonShows() {
        NeonUrl u = NeonUrl.parse("postgresql://neondb_owner:np%40g_a+b@ep-cool-sun-a1-pooler.ap-southeast-1.aws.neon.tech"
                + "/neondb?sslmode=require&channel_binding=require");
        assertEquals("jdbc:postgresql://ep-cool-sun-a1.ap-southeast-1.aws.neon.tech:5432/neondb?sslmode=require", u.jdbcUrl());
        assertEquals("neondb_owner", u.user());
        assertEquals("np@g_a+b", u.password());
    }

    @Test
    void localDatabaseNeedsNoSsl() {
        assertEquals("jdbc:postgresql://localhost:5432/noonmoon",
                NeonUrl.parse("postgresql://postgres:postgres@localhost:5432/noonmoon").jdbcUrl());
    }

    @Test
    void explainsAWrongValue() {
        assertThrows(IllegalArgumentException.class, () -> NeonUrl.parse("jdbc:postgresql://host/db"));
        assertThrows(IllegalArgumentException.class, () -> NeonUrl.parse("postgresql://host/db"));
    }
}
