package com.johnny.hotel.nightaudit;

import com.johnny.hotel.businessdate.BusinessDateService;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.guest.GuestAccess;
import com.johnny.hotel.payment.ReservationPaymentFulfillmentService;
import com.johnny.hotel.reservation.ReservationLifecycleService;
import com.johnny.hotel.finance.RevenueRecognitionService;
import com.johnny.hotel.pagination.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
public class NightAuditService {
    private final NightAuditMapper db;
    private final NightAuditStateService state;
    private final BusinessDateService dates;
    private final ReservationPaymentFulfillmentService fulfillment;
    private final ReservationLifecycleService reservations;
    private final GuestAccess access;
    private final RevenueRecognitionService revenue;
    private final PaginationSupport pages;

    public record View(NightAuditRun run, List<NightAuditBlocker> blockers) {}

    public record Precheck(LocalDate businessDate, String businessDateState,
                           List<NightAuditBlocker> blockers, int recoverablePayments,
                           int eligibleNoShows, List<Long> overdueStayIds) {}

    public View execute(String requestKey, Long actor) {
        manager(actor);
        if (requestKey == null || requestKey.isBlank() || requestKey.length() > 100) {
            throw new BusinessException("Night Audit request key is required (100 characters maximum)");
        }

        var control = dates.current();
        var prior = db.byRequest(requestKey);
        if (prior != null && "COMPLETED".equals(prior.getStatus())) {
            return view(prior);
        }
        if (prior != null && !control.getBusinessDate().equals(prior.getBusinessDate())) {
            throw new BusinessException("Night Audit request key belongs to another Business Date");
        }

        var run = state.begin(requestKey, actor);
        if (Set.of("COMPLETED", "BLOCKED").contains(run.getStatus())) {
            return view(run);
        }

        String token = state.claim(run.getId());
        if (token == null) {
            return view(db.byDate(run.getBusinessDate()));
        }
        state.prepare(run.getId(), token);
        try {
            recoverPayments(run, token);
            processArrivals(run, token, actor);
            if (!db.blockers(run.getId()).isEmpty()) {
                return view(state.block(run.getId(), token));
            }
            state.step(run.getId(), token, "REVENUE_RECOGNITION");
            revenue.recognize(run.getBusinessDate());
            state.step(run.getId(), token, "DAILY_SUMMARY");
            revenue.summarize(run.getBusinessDate(), run.getId());
            state.step(run.getId(), token, "FINAL_VALIDATION");
            return view(state.finish(run.getId(), token, actor));
        } catch (Exception failure) {
            return view(state.fail(run.getId(), token, failure.getMessage()));
        }
    }

    private void recoverPayments(NightAuditRun run, String token) {
        state.step(run.getId(), token, "PAYMENT_RECOVERY");
        for (Long id : db.incompletePayments(run.getBusinessDate())) {
            try {
                fulfillment.fulfill(id);
            } catch (Exception failure) {
                state.addBlocker(run.getId(), "PAYMENT_FULFILLMENT", "PAYMENT_ATTEMPT",
                        id, failure.getMessage());
            }
        }
        for (Long id : db.incompletePayments(run.getBusinessDate())) {
            state.addBlocker(run.getId(), "PAYMENT_FULFILLMENT", "PAYMENT_ATTEMPT", id,
                    "Successful payment fulfillment remains incomplete");
        }
    }

    private void processArrivals(NightAuditRun run, String token, Long actor) {
        state.step(run.getId(), token, "ARRIVALS");
        for (Long id : db.pendingArrivals(run.getBusinessDate())) {
            state.addBlocker(run.getId(), "PENDING_ARRIVAL", "BOOKING", id,
                    "Arrival is still pending hotel approval");
        }
        for (Long id : db.approvedArrivals(run.getBusinessDate())) {
            try {
                reservations.noShowForNightAudit(id, actor,
                        "Night Audit no-show for " + run.getBusinessDate(), run.getBusinessDate());
            } catch (Exception failure) {
                state.addBlocker(run.getId(), "NO_SHOW", "BOOKING", id, failure.getMessage());
            }
        }
    }
    public Precheck precheck(Long actor) {
        read(actor);
        var control = dates.current();
        var businessDate = control.getBusinessDate();
        var run = Optional.ofNullable(db.byDate(businessDate))
                .orElse(NightAuditRun.builder().id(-1L).businessDate(businessDate).build());
        var blockers = new ArrayList<NightAuditBlocker>();
        for (Long id : db.pendingArrivals(businessDate)) {
            blockers.add(block(run, "PENDING_ARRIVAL", "BOOKING", id,
                    "Arrival is still pending hotel approval"));
        }
        return new Precheck(businessDate, control.getState(), blockers,
                db.incompletePayments(businessDate).size(), db.approvedArrivals(businessDate).size(),
                db.overdueStays(businessDate));
    }

    public View status(Long actor) {
        read(actor);
        var run = db.latest();
        return run == null ? new View(null, List.of()) : view(run);
    }

    public PageResult<NightAuditRun> history(Long actor, LocalDate from, LocalDate to,
                                             String status, Integer page, Integer size) {
        read(actor);
        if (from != null && to != null && from.isAfter(to)) {
            throw new BusinessException("Night Audit date range is invalid");
        }
        String normalized = status == null || status.isBlank()
                ? null : status.trim().toUpperCase(Locale.ROOT);
        if (normalized != null && !Set.of("STARTING", "RUNNING", "BLOCKED", "FAILED", "COMPLETED")
                .contains(normalized)) {
            throw new BusinessException("Invalid Night Audit status");
        }
        var window = pages.window(page, size, true);
        return pages.result(window,
                db.history(from, to, normalized, window.offset(), pages.limit(window)),
                db.historyCount(from, to, normalized));
    }

    private View view(NightAuditRun run) {
        return new View(run, run == null ? List.of() : db.blockers(run.getId()));
    }

    private NightAuditBlocker block(NightAuditRun run, String type, String object,
                                    Long id, String reason) {
        return NightAuditBlocker.builder().runId(run.getId()).blockerType(type)
                .objectType(object).objectId(id).reason(reason).active(1).build();
    }

    private void manager(Long actor) {
        var roles = access.activeRoles(actor);
        if (roles.stream().noneMatch(Set.of("MANAGER", "OWNER", "SUPER_ADMIN")::contains)) {
            throw new org.springframework.security.access.AccessDeniedException("Night Audit execution denied");
        }
    }

    private void read(Long actor) {
        var roles = access.activeRoles(actor);
        if (roles.stream().noneMatch(Set.of("STAFF", "FINANCE", "MANAGER", "OWNER", "SUPER_ADMIN")::contains)) {
            throw new org.springframework.security.access.AccessDeniedException("Night Audit access denied");
        }
    }
}
