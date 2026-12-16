package com.johnny.hotel.controller;

import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class HealthControllerTest {
    @Test
    void readinessRequiresBothDatabaseAndRedis() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        RedisConnectionFactory redis = mock(RedisConnectionFactory.class);
        RedisConnection connection = mock(RedisConnection.class);
        HealthController health = new HealthController(jdbc, redis);

        when(jdbc.queryForObject("SELECT 1", Integer.class)).thenReturn(1);
        when(redis.getConnection()).thenReturn(connection);
        when(connection.ping()).thenReturn("PONG");
        assertEquals(200, health.ready().getStatusCode().value());

        when(connection.ping()).thenThrow(new IllegalStateException("Redis unavailable"));
        assertEquals(503, health.ready().getStatusCode().value());

        when(jdbc.queryForObject("SELECT 1", Integer.class))
                .thenThrow(new IllegalStateException("Database unavailable"));
        assertEquals(503, health.ready().getStatusCode().value());
    }
}
