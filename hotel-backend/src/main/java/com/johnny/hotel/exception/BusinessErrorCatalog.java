package com.johnny.hotel.exception;

import java.util.Map;

/**
 * Stable client identifiers for existing business failures. The legacy message and HTTP status
 * remain unchanged. Add codes only for messages whose meaning is specific and stable.
 */
final class BusinessErrorCatalog {
    private static final Map<String, String> CODES = Map.ofEntries(
            Map.entry("Only pending or approved reservations can be cancelled", "BOOKING_CANCELLATION_STATE"),
            Map.entry("Reservation already converted to a Stay", "BOOKING_ALREADY_CHECKED_IN"),
            Map.entry("Legacy reservation with deposit requires an explicit cancellation policy decision", "BOOKING_CANCELLATION_POLICY_REQUIRED"),
            Map.entry("Resolve existing deposit refund requests before rejecting the reservation", "BOOKING_PENDING_DEPOSIT_REFUND"),
            Map.entry("Original deposit source cannot be assigned to a supported refund channel", "DEPOSIT_SOURCE_UNVERIFIED"),
            Map.entry("Original wallet deposit payment cannot be verified", "DEPOSIT_WALLET_PAYMENT_UNVERIFIED"),
            Map.entry("Original trusted provider deposit payment cannot be verified", "DEPOSIT_PROVIDER_PAYMENT_UNVERIFIED"),
            Map.entry("Only approved bookings can be checked in", "CHECKIN_BOOKING_NOT_APPROVED"),
            Map.entry("Booking does not have an assigned room", "CHECKIN_ROOM_NOT_ASSIGNED"),
            Map.entry("Check-in is supported only on the contracted arrival date", "CHECKIN_ARRIVAL_DATE"),
            Map.entry("Guest registration is not confirmed", "CHECKIN_GUEST_REGISTRATION"),
            Map.entry("Assigned room is not in booked status", "CHECKIN_ROOM_STATUS"),
            Map.entry("Assigned room type does not match booking room type", "CHECKIN_ROOM_TYPE"),
            Map.entry("Explicit Early Checkout or Extension is required for this departure date", "CHECKOUT_ADJUSTMENT_REQUIRED"),
            Map.entry("Late cutoff reached; explicit Extension is required", "CHECKOUT_LATE_EXTENSION_REQUIRED"),
            Map.entry("Explicit Late Checkout adjustment is required", "CHECKOUT_LATE_ADJUSTMENT_REQUIRED"),
            Map.entry("Active Stay assignment is missing", "CHECKOUT_ASSIGNMENT_MISSING"),
            Map.entry("Room must be in MAINTENANCE before release", "ROOM_RELEASE_STATUS"),
            Map.entry("An active stay or reservation still uses this room", "ROOM_RELEASE_OCCUPIED"),
            Map.entry("Complete or cancel the blocking WorkOrder first", "ROOM_RELEASE_WORK_ORDER"),
            Map.entry("Complete the open repair before release", "ROOM_RELEASE_REPAIR"),
            Map.entry("Complete cleaning and inspection before release", "ROOM_RELEASE_CLEANING"),
            Map.entry("The latest inspection must pass before release", "ROOM_RELEASE_INSPECTION"),
            Map.entry("External reference alone cannot prove a refund. Use a verified channel-specific settlement workflow", "REFUND_EXTERNAL_PROOF_REQUIRED"),
            Map.entry("Refund requires a recorded reservation cancellation", "REFUND_CANCELLATION_REQUIRED"),
            Map.entry("Refund obligation not found", "REFUND_OBLIGATION_MISSING"),
            Map.entry("Wallet settlement requires finance authority", "REFUND_FINANCE_AUTHORITY"),
            Map.entry("Cashier state changed", "CASHIER_STATE_CHANGED")
    );

    private BusinessErrorCatalog() {
    }

    static String codeFor(String message) {
        return CODES.get(message);
    }
}
