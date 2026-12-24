package com.johnny.hotel.settlement;

import java.util.Map;

/**
 * Maps known fixed system-generated settlement reconciliation reasons to stable codes.
 * Unknown, manual, or third-party text returns null so callers display the original text verbatim.
 */
public final class SettlementReasonCatalog {
    private static final Map<String, String> EXACT_CODES = Map.of(
            "Source money event is missing", "SOURCE_EVENT_MISSING",
            "Provider reference mismatch", "PROVIDER_REFERENCE_MISMATCH",
            "Provider mismatch", "PROVIDER_MISMATCH",
            "Currency mismatch", "CURRENCY_MISMATCH",
            "Gross amount mismatch", "GROSS_AMOUNT_MISMATCH",
            "Direction mismatch", "DIRECTION_MISMATCH",
            "Item net amount mismatch", "ITEM_NET_AMOUNT_MISMATCH",
            "Batch totals mismatch", "BATCH_TOTALS_MISMATCH"
    );

    private SettlementReasonCatalog() {
    }

    public static String codeFor(String exceptionReason) {
        if (exceptionReason == null || exceptionReason.isBlank()) {
            return null;
        }
        return EXACT_CODES.get(exceptionReason.trim());
    }
}
