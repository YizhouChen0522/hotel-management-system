package com.johnny.hotel.util;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class JwtConfigurationTest {
    @Test
    void signingKeyAndLifetimeMustBeValidAtStartup() {
        String validKey = "isolated-test-jwt-key-with-at-least-thirty-two-bytes";

        assertThrows(IllegalArgumentException.class, () -> new JwtUtil("short", 60_000));
        assertThrows(IllegalArgumentException.class, () -> new JwtUtil(validKey, 0));
        assertDoesNotThrow(() -> new JwtUtil(validKey, 60_000));
    }
}
