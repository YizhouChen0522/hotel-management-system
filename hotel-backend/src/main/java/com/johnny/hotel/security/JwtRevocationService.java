package com.johnny.hotel.security;

import com.johnny.hotel.config.HotelRedisProperties;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.util.JwtUtil;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.util.Date;
import java.util.HexFormat;

/** Redis-backed JWT revocation blacklist for active logout invalidation. */
@Slf4j
@Service
@RequiredArgsConstructor
public class JwtRevocationService {
    private final StringRedisTemplate redis;
    private final JwtUtil jwtUtil;
    private final HotelRedisProperties settings;
    private final Clock clock;

    public void revokeFromHeader(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            return;
        }
        String token = authorizationHeader.substring(7).trim();
        if (!token.isEmpty()) {
            revoke(token);
        }
    }

    public void revoke(String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        Claims claims;
        try {
            claims = jwtUtil.parseToken(token);
        } catch (RuntimeException ignored) {
            return;
        }
        Date expiration = claims.getExpiration();
        if (expiration == null) {
            return;
        }
        long remainingMs = expiration.getTime() - clock.millis();
        if (remainingMs <= 0) {
            return;
        }
        try {
            redis.opsForValue().set(key(token), "1", Duration.ofMillis(remainingMs));
        } catch (RuntimeException e) {
            log.error("Redis unavailable during JWT logout revocation; blacklist entry could not be stored", e);
            throw new BusinessException(503, "AUTH_LOGOUT_UNAVAILABLE", "Logout revocation service temporarily unavailable");
        }
    }

    public boolean isRevoked(String token) {
        if (token == null || token.isBlank()) {
            return false;
        }
        try {
            return Boolean.TRUE.equals(redis.hasKey(key(token)));
        } catch (RuntimeException e) {
            // Security-first fail-closed: when Redis is unavailable, revocation status cannot be
            // verified, so revoked tokens must not silently regain access.
            log.error("Redis unavailable during JWT blacklist check; failing closed (rejecting token)", e);
            return true;
        }
    }

    public String key(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return settings.getPrefix() + "jwt:blacklist:" + HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
