package com.johnny.hotel.vo;

import com.fasterxml.jackson.annotation.JsonInclude;

public record RoomReleaseEligibility(
        boolean allowed,
        String reason,
        @JsonInclude(JsonInclude.Include.NON_NULL) String reasonCode) {
    public RoomReleaseEligibility(boolean allowed, String reason) {
        this(allowed, reason, null);
    }
}
