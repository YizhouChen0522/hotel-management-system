package com.johnny.hotel.booking.deposit;

import com.johnny.hotel.common.Result;
import com.johnny.hotel.payment.RawPaymentWebhook;
import com.johnny.hotel.reservation.ReservationAccess;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@Profile("!prod")
@RequiredArgsConstructor
@RequestMapping("/api")
public class DepositProviderRefundController {
    private final DepositProviderRefundService refunds;
    private final ReservationAccess access;

    @PostMapping("/reservations/{bookingId}/deposit-settlements/{settlementId}/refund-provider")
    @PreAuthorize("hasAnyRole('FINANCE','MANAGER','OWNER','SUPER_ADMIN')")
    public Result<DepositProviderRefundOperation> start(
            @PathVariable Long bookingId, @PathVariable Long settlementId) {
        return Result.success(refunds.startMock(bookingId, settlementId, access.actor().id()));
    }

    @PostMapping("/payments/refund-webhooks/MOCK")
    public Result<DepositProviderRefundOperation> webhook(
            @RequestHeader HttpHeaders headers, @RequestBody byte[] rawBody) {
        Map<String, List<String>> copy = new LinkedHashMap<>();
        headers.forEach((key, value) -> copy.put(key, List.copyOf(value)));
        return Result.success(refunds.receiveMock(new RawPaymentWebhook(copy, rawBody)));
    }
}
