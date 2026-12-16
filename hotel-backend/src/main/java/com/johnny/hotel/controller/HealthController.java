package com.johnny.hotel.controller;

import com.johnny.hotel.common.Result;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
    private final JdbcTemplate jdbc;
    private final RedisConnectionFactory redis;

    public HealthController(JdbcTemplate jdbc, RedisConnectionFactory redis) {
        this.jdbc = jdbc;
        this.redis = redis;
    }

    @GetMapping("/api/health")
    public String health() {
        return "Backend is running successfully!";
    }

    @GetMapping("/api/health/ready")
    public ResponseEntity<Result<String>> ready() {
        try {
            Integer database = jdbc.queryForObject("SELECT 1", Integer.class);
            if (database == null || database != 1) {
                return unavailable();
            }

            try (var connection = redis.getConnection()) {
                if (!"PONG".equalsIgnoreCase(connection.ping())) {
                    return unavailable();
                }
            }
            return ResponseEntity.ok(Result.success("Ready"));
        } catch (RuntimeException failure) {
            return unavailable();
        }
    }

    private ResponseEntity<Result<String>> unavailable() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Result.error(503, "Required dependency unavailable"));
    }
}
