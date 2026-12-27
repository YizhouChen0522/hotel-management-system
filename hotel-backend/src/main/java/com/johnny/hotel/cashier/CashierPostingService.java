package com.johnny.hotel.cashier;

import com.johnny.hotel.businessdate.BusinessDateService;
import com.johnny.hotel.cashier.CashierModels.Movement;
import com.johnny.hotel.cashier.CashierModels.Shift;
import com.johnny.hotel.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class CashierPostingService {
    private final CashierMapper db;
    private final BusinessDateService dates;
    private final Clock clock;

    @Transactional(propagation = Propagation.MANDATORY)
    public Movement post(Long operator, String direction, String type, BigDecimal amount,
                         String currency, String sourceType, Long sourceId,
                         String requestKey, String note) {
        var old = db.movementBySource(sourceType, sourceId);
        if (old != null) {
            if (old.getAmount().compareTo(amount) != 0 || !old.getDirection().equals(direction)) {
                throw new BusinessException("Cash source idempotency conflict");
            }
            return old;
        }
        var shift = db.activeByOperator(operator);
        if (shift == null || !"ACTIVE".equals(shift.getStatus())) {
            throw new BusinessException("Operator has no active cashier shift");
        }
        return postOnLockedShift(shift, operator, direction, type, amount, currency,
                sourceType, sourceId, requestKey, note);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Movement postForShift(Long shiftId, Long expectedDrawerId, Long operator,
                                 String direction, String type, BigDecimal amount,
                                 String currency, String sourceType, Long sourceId,
                                 String requestKey, String note) {
        var old = db.movementBySource(sourceType, sourceId);
        if (old != null) {
            if (old.getAmount().compareTo(amount) != 0 || !old.getDirection().equals(direction)
                    || !shiftId.equals(old.getShiftId())) {
                throw new BusinessException("Cash source idempotency conflict");
            }
            return old;
        }
        var shift = db.lockShift(shiftId);
        if (shift == null || !"ACTIVE".equals(shift.getStatus())) {
            throw new BusinessException("Original cashier shift is no longer active");
        }
        if (expectedDrawerId != null && !expectedDrawerId.equals(shift.getDrawerId())) {
            throw new BusinessException("Original cash drawer mismatch");
        }
        if (operator != null && !operator.equals(shift.getOperatorUserId())) {
            throw new BusinessException("Original cashier shift operator mismatch");
        }
        return postOnLockedShift(shift, shift.getOperatorUserId(), direction, type, amount,
                currency, sourceType, sourceId, requestKey, note);
    }

    private Movement postOnLockedShift(Shift shift, Long operator, String direction, String type,
                                       BigDecimal amount, String currency, String sourceType,
                                       Long sourceId, String requestKey, String note) {
        var drawer = db.lockDrawer(shift.getDrawerId());
        if (drawer == null || !shift.getId().equals(drawer.getActiveShiftId())
                || !drawer.getCurrency().equals(currency)) {
            throw new BusinessException("Active cash drawer mismatch");
        }
        if ("OUT".equals(direction) && currentExpected(shift).compareTo(amount) < 0) {
            throw new BusinessException("Cash drawer has insufficient expected cash for payout");
        }
        var movement = Movement.builder().drawerId(drawer.getId()).shiftId(shift.getId())
                .direction(direction).movementType(type).amount(amount.setScale(2))
                .currency(currency).sourceType(sourceType).sourceId(sourceId)
                .requestKey(requestKey).operatorUserId(operator)
                .occurredAt(LocalDateTime.now(clock)).postingBusinessDate(dates.postingDate())
                .note(note).build();
        if (db.insertMovement(movement) != 1) {
            throw new BusinessException("Cash movement failed");
        }
        return movement;
    }

    BigDecimal currentExpected(Shift shift) {
        if (shift.getOpeningCount() == null) {
            return db.expected(shift.getId());
        }
        BigDecimal total = shift.getOpeningCount();
        var movements = db.lockShiftMovements(shift.getId());
        if (movements != null) {
            for (Movement m : movements) {
                total = "IN".equals(m.getDirection()) ? total.add(m.getAmount()) : total.subtract(m.getAmount());
            }
        }
        return total;
    }
}
