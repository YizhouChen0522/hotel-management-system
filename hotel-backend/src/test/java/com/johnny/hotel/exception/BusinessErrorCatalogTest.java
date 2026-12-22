package com.johnny.hotel.exception;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class BusinessErrorCatalogTest {
    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void checkInBlockerKeepsStatusAndMessageWithStableCode() {
        var response = handler.handleBusinessException(
                new BusinessException(409, "Guest registration is not confirmed"));

        assertEquals(409, response.getStatusCode().value());
        assertEquals(409, response.getBody().getCode());
        assertEquals("Guest registration is not confirmed", response.getBody().getMessage());
        assertEquals("CHECKIN_GUEST_REGISTRATION", response.getBody().getErrorCode());
    }

    @Test
    void uncataloguedLegacyErrorRemainsCompatible() {
        var response = handler.handleBusinessException(
                new BusinessException("Legacy rule with a detailed explanation"));

        assertEquals(400, response.getStatusCode().value());
        assertEquals("Legacy rule with a detailed explanation", response.getBody().getMessage());
        assertNull(response.getBody().getErrorCode());
    }

    @Test
    void refundSafetyBlockerHasSpecificCode() {
        var response = handler.handleBusinessException(new BusinessException(409,
                "External reference alone cannot prove a refund. Use a verified channel-specific settlement workflow"));

        assertEquals("REFUND_EXTERNAL_PROOF_REQUIRED", response.getBody().getErrorCode());
    }

    @Test
    void explicitCodeDoesNotDependOnLegacyMessageText() {
        var response = handler.handleBusinessException(new BusinessException(
                409, "CHECKOUT_ADJUSTMENT_REQUIRED", "Departure on 2026-12-24 requires an adjustment"));

        assertEquals(409, response.getStatusCode().value());
        assertEquals("Departure on 2026-12-24 requires an adjustment", response.getBody().getMessage());
        assertEquals("CHECKOUT_ADJUSTMENT_REQUIRED", response.getBody().getErrorCode());
    }
}
