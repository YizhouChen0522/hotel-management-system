package com.johnny.hotel.booking.deposit;

import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.payment.RawPaymentWebhook;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.HexFormat;

@Component
public class MockDepositRefundVerifier {
    private final String secret;
    private final ObjectMapper json;

    public MockDepositRefundVerifier(
            @Value("${hotel.payments.mock.webhook-secret:}") String secret,
            ObjectMapper json) {
        this.secret = secret;
        this.json = json;
    }

    public Verified verify(RawPaymentWebhook webhook) {
        if (secret == null || secret.length() < 16) {
            throw new BusinessException(503, "MOCK refund provider is not configured");
        }
        Payload payload;
        try {
            payload = json.readValue(webhook.body(), Payload.class);
        } catch (Exception invalid) {
            throw new BusinessException("Invalid MOCK refund webhook payload");
        }
        if (payload == null || blank(payload.providerEventId)
                || blank(payload.merchantRefundNo) || blank(payload.providerRefundId)
                || blank(payload.originalProviderPaymentId)
                || payload.amount == null || payload.amount.signum() <= 0
                || blank(payload.currency)
                || !"SUCCEEDED".equals(payload.status) && !"FAILED".equals(payload.status)) {
            throw new BusinessException("Invalid MOCK refund webhook payload");
        }
        String canonical = String.join("|", payload.providerEventId,
                payload.merchantRefundNo, payload.providerRefundId,
                payload.originalProviderPaymentId, payload.status,
                payload.amount.toPlainString(), payload.currency);
        String received = webhook.firstHeader("X-Refund-Signature");
        String expected = hmac(canonical);
        if (received == null || !MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.US_ASCII),
                received.trim().toLowerCase().getBytes(StandardCharsets.US_ASCII))) {
            throw new BusinessException(401, "Invalid refund webhook signature");
        }
        return new Verified(payload.providerEventId, payload.merchantRefundNo,
                payload.providerRefundId, payload.originalProviderPaymentId,
                payload.status, payload.amount, payload.currency,
                HexFormat.of().formatHex(sha256(webhook.body())));
    }

    private String hmac(String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception failure) {
            throw new IllegalStateException("Cannot verify MOCK refund signature", failure);
        }
    }

    private byte[] sha256(byte[] value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value);
        } catch (Exception failure) {
            throw new IllegalStateException("Cannot hash MOCK refund payload", failure);
        }
    }

    private boolean blank(String value) {
        return value == null || value.isBlank();
    }

    public record Verified(String providerEventId, String merchantRefundNo,
                           String providerRefundId, String originalProviderPaymentId,
                           String status, BigDecimal amount, String currency,
                           String payloadHash) {}

    public static final class Payload {
        public String providerEventId;
        public String merchantRefundNo;
        public String providerRefundId;
        public String originalProviderPaymentId;
        public String status;
        public BigDecimal amount;
        public String currency;
        public LocalDateTime occurredAt;
    }
}
