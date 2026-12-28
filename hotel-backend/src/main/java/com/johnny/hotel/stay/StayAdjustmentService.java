package com.johnny.hotel.stay;

import com.johnny.hotel.dto.FolioItemCommand;
import com.johnny.hotel.entity.*;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.mapper.*;
import com.johnny.hotel.service.*;
import com.johnny.hotel.wallet.RefundAccess;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.math.*;
import java.util.*;
import static com.johnny.hotel.service.support.BillingRules.*;

@Service @RequiredArgsConstructor
public class StayAdjustmentService {
    private final Clock clock;
    @org.springframework.beans.factory.annotation.Value("${hotel.currency}") private String hotelCurrency;
    private final StayTimes times;
    private final StayAdjustmentMapper adjustments;
    private final BookingMapper bookings;
    private final StayContext stayContext;
    private final StayMapper stays;
    private final RoomMapper rooms;
    private final StayRoomAssignmentMapper assignments;
    private final FolioMapper folios;
    private final FolioItemMapper items;
    private final FolioService ledger;
    private final StayPricing pricing;
    private final RoomConflictReader conflicts;
    private final RefundAccess access;
    private final com.johnny.hotel.guest.GuestAccess operationalAccess;
    private final SysAuditLogMapper audits;
    private Long actor(){Long id=access.actor();access.operational(id,false);return id;}
    @Transactional(readOnly=true)
    public List<StayAdjustment> list(Long stayId) {
        actor();
        require(stayContext.reservation(stayId) != null, "Booking does not exist");
        return adjustments.readByStayId(stayId);
    }
    @Transactional(readOnly = true)
    public List<ExtensionNightlyRate> nightlyRates(Long stayId) {
        actor();
        require(stayContext.reservation(stayId) != null, "Booking does not exist");
        return adjustments.readNights(stayId);
    }
    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public StayAdjustment apply(Long stayId,StayAdjustmentRequest request) {
        return applyAs(stayId, request, actor());
    }

    private StayAdjustment applyAs(Long stayId, StayAdjustmentRequest request, Long actor) {
        operationalAccess.employee(actor);require(request!=null&&request.getType()!=null,"Adjustment type is required");
        require(request.getRequestKey()!=null&&request.getRequestKey().matches("[A-Za-z0-9_-]{8,64}"),"Invalid request key");
        require(request.getReason()!=null&&!request.getReason().isBlank()&&request.getReason().length()<=255,"Reason is required (255 characters maximum)");
        var booking=stayContext.lockReservation(stayId);require(booking!=null,"Booking does not exist");
        var history=adjustments.forStay(stayId);
        var retry=history.stream().filter(a->a.getRequestKey().equals(request.getRequestKey())).findFirst().orElse(null);
        if(retry!=null){require(retry.getAdjustmentType()==request.getType().getCode()&&retry.getReason().equals(request.getReason().trim())&&(request.getType()!=StayAdjustmentType.EXTENSION?request.getNewEnd()==null:Objects.equals(retry.getNewEnd(),request.getNewEnd())),"Request key already used for another adjustment");return retry;}
        var stay=stays.lock(stayId);
        require(stay!=null && stay.getStatus()==StayStatus.IN_HOUSE.getCode(),"Stay adjustments require an in-house Stay");
        var assignment=conflicts.activeAssignment(stay.getId());
        require(assignment!=null,"Active assignment is missing");
        var room=rooms.selectByIdForUpdate(assignment.getRoomId());
        assignment=assignments.selectActiveByStayId(stayId);
        require(room!=null&&room.getStatus()==4&&assignment!=null&&assignment.getRoomId().equals(room.getId())&&assignment.getRoomTypeId().equals(room.getRoomTypeId()),"Current room or assignment is inconsistent");
        var folio=folios.selectByStayIdForUpdate(stayId);require(folio!=null&&folio.getClosedTime()==null,"Folio is finalized");
        var posted=items.selectByFolioIdForUpdate(folio.getId());
        var now=LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);var today=now.toLocalDate();
        var end=StayPlan.end(booking,history);
        require(!now.isBefore(assignment.getStartTime())&&!today.isBefore(booking.getCheckInDate()),"Adjustment precedes actual stay");
        require(history.stream().noneMatch(a->a.getAdjustmentType()==2),"Early departure already processed");
        var a=StayAdjustment.builder().stayId(stayId).folioId(folio.getId()).assignmentId(assignment.getId()).operatorId(actor)
                .adjustmentType(request.getType().getCode()).oldEnd(end).newEnd(end).effectiveTime(now).requestKey(request.getRequestKey()).reason(request.getReason().trim()).build();
        var commands=new ArrayList<FolioItemCommand>();
        var previous=activeLate(history);
        if(request.getType()==StayAdjustmentType.EXTENSION) {
            if (!(request.getNewEnd()!=null && request.getNewEnd().equals(end.plusDays(1)))) {
                throw BusinessException.coded("STAY_EXTENSION_ONE_NIGHT_ONLY",
                        "A confirmed Stay extension must add exactly one night");
            }
            require(history.stream().noneMatch(prior -> prior.getAdjustmentType() == 1
                            && prior.getOldEnd().isAfter(today)),
                    "An earlier future extension is already confirmed; wait until its added night begins");
            var collisions=conflicts.overlapping(room.getId(),booking.getId(),end,request.getNewEnd());
            require(collisions.isEmpty(),"Extension conflicts with a future reservation; explicitly change room first");
            a.setNewEnd(request.getNewEnd());a.setPreviousLateId(previous==null?null:previous.getId());
            require(folio.getCurrency().equals(hotelCurrency),"Current rate currency differs from Folio currency");
            var decisions = pricing.explain(room.getRoomTypeId(), end, a.getNewEnd());
            if (!(decisions.size() == 1 && end.equals(decisions.get(0).getStayDate()))) {
                throw BusinessException.coded("STAY_EXTENSION_ONE_NIGHT_ONLY",
                        "Extension quote must cover exactly one night");
            }
            one(adjustments.insert(a));
            var decision = decisions.get(0);
            one(adjustments.insertNight(ExtensionNightlyRate.builder()
                    .adjustmentId(a.getId())
                    .stayId(stayId)
                    .roomTypeId(room.getRoomTypeId())
                    .stayDate(decision.getStayDate())
                    .rateAmount(decision.getFinalRate())
                    .rateSource(decision.getRateSource())
                    .currency(folio.getCurrency())
                    .dynamicPolicyId(decision.getDynamicPolicyId())
                    .dynamicPolicyVersion(decision.getDynamicPolicyVersion())
                    .manualOverrideId(decision.getManualOverrideId())
                    .manualOverrideType(decision.getManualOverrideType())
                    .manualOverrideValue(decision.getManualValue())
                    .manualOverrideReason(decision.getManualOverrideReason())
                    .manualOverrideOperatorId(decision.getManualOverrideOperatorId())
                    .build()));
            commands.add(charge(a, assignment, "ROOM_CHARGE", decision.getStayDate(),
                    decision.getFinalRate(), null));
            reverseLate(a,previous,posted,commands);
        } else if(request.getType()==StayAdjustmentType.EARLY_CHECKOUT) {
            if (!(request.getNewEnd()==null&&today.isBefore(end))) {
                throw BusinessException.coded("STAY_EARLY_CHECKOUT_DATE_INVALID",
                        "Early checkout must precede the effective departure date");
            }
            a.setNewEnd(today);one(adjustments.insert(a));
            var unused=posted.stream().filter(i->"ROOM_CHARGE".equals(i.getItemType())&&!i.getBusinessDate().isBefore(today)&&posted.stream().noneMatch(c->i.getId().equals(c.getSourceItemId()))).toList();
            require(unused.size()==ChronoUnit.DAYS.between(today,end),"Unused nightly room charges are incomplete");
            for(var source:unused)commands.add(reverse(a,source,"EARLY_CHECKOUT_REVERSAL"));
        } else {
            require(request.getNewEnd()==null&&today.equals(end),"Late checkout is only supported on the effective departure day");
            require(now.toLocalTime().isBefore(times.getLateCutoff()),"Late cutoff reached; explicit Extension and an additional night are required");
            var arrivals=conflicts.arriving(room.getId(),booking.getId(),today);
            boolean conflict=!now.toLocalTime().isBefore(times.getNormalCheckin())&&!arrivals.isEmpty();
            if(now.toLocalTime().isAfter(times.freeUntil())) {
                if(conflict) {require(folio.getCurrency().equals(hotelCurrency),"Current rate currency differs from Folio currency");a.setConflictBookingId(arrivals.get(0).getId());var n=pricing.quote(room.getRoomTypeId(),today,today.plusDays(1)).getNightlyRates().get(0);a.setLockedRate(n.getPrice());a.setRateSource(n.getRateSource());}
                else {var source=lastNight(posted,end);a.setBasisItemId(source.getId());a.setLockedRate(source.getAmount());a.setRateSource("LOCKED_NIGHT");}
            }
            if(previous!=null)require(!Objects.equals(previous.getConflictBookingId(),a.getConflictBookingId())||(previous.getLockedRate()==null)!=(a.getLockedRate()==null)||!previous.getAssignmentId().equals(a.getAssignmentId()),"Late checkout is already recorded; reuse its request key");
            a.setPreviousLateId(previous==null?null:previous.getId());one(adjustments.insert(a));
            reverseLate(a,previous,posted,commands);
            if(a.getLockedRate()!=null)commands.add(charge(a,assignment,conflict?"LATE_CHECKOUT_CONFLICT_FEE":"LATE_CHECKOUT_FEE",today,lateAmount(a),null));
        }
        if (!commands.isEmpty()) ledger.addItems(folio.getStayId(), commands, actor);
        one(audits.insert(SysAuditLog.builder().operatorId(actor).targetUserId(booking.getUserId()).action("STAY_"+request.getType().name())
                .detail("Booking "+stayId+", adjustment "+a.getId()+", effective end "+a.getOldEnd()+" -> "+a.getNewEnd()+", reason: "+a.getReason()+(a.getConflictBookingId()==null?"":"; conflicting booking "+a.getConflictBookingId()+" requires manual relocation / Room Change")).build()));
        return adjustments.forStay(stayId).stream().filter(r->r.getId().equals(a.getId())).findFirst().orElseThrow();
    }
    static StayAdjustment activeLate(List<StayAdjustment> history){StayAdjustment last=null;for(var r:history){if(r.getAdjustmentType()==3)last=r;else if(r.getAdjustmentType()==1)last=null;}return last;}
    static FolioItem lastNight(List<FolioItem> posted,LocalDate end){var rows=posted.stream().filter(i->"ROOM_CHARGE".equals(i.getItemType())&&end.minusDays(1).equals(i.getBusinessDate())&&posted.stream().noneMatch(c->i.getId().equals(c.getSourceItemId()))).toList();require(rows.size()==1,"Last effective locked night is missing or duplicated");return rows.get(0);}
    static BigDecimal lateAmount(StayAdjustment a){return money(a.getLockedRate().multiply(a.getConflictBookingId()==null?new BigDecimal("0.5"):BigDecimal.ONE).setScale(2,RoundingMode.HALF_UP),12);}
    private FolioItemCommand charge(StayAdjustment a,StayRoomAssignment segment,String type,LocalDate date,BigDecimal amount,Long source){return FolioItemCommand.builder().itemType(type).businessDate(date).description(type+" for "+date).quantity(BigDecimal.ONE).unitPrice(amount).amount(amount).roomId(segment.getRoomId()).roomTypeId(segment.getRoomTypeId()).roomAssignmentId(segment.getId()).sourceItemId(source).stayAdjustmentId(a.getId()).eventKey("STAY:"+a.getId()+":"+type+":"+date).refundable(true).build();}
    private FolioItemCommand reverse(StayAdjustment a,FolioItem source,String type){return FolioItemCommand.builder().itemType(type).businessDate(source.getBusinessDate()).description(type+" of item "+source.getId()).quantity(BigDecimal.ONE).unitPrice(source.getAmount().negate()).amount(source.getAmount().negate()).roomId(source.getRoomId()).roomTypeId(source.getRoomTypeId()).roomAssignmentId(source.getRoomAssignmentId()).sourceItemId(source.getId()).stayAdjustmentId(a.getId()).eventKey("STAY:"+a.getId()+":REV:"+source.getId()).refundable(true).build();}
    private void reverseLate(StayAdjustment a,StayAdjustment previous,List<FolioItem> posted,List<FolioItemCommand> commands){if(previous==null)return;for(var i:posted)if(previous.getId().equals(i.getStayAdjustmentId())&&Set.of("LATE_CHECKOUT_FEE","LATE_CHECKOUT_CONFLICT_FEE").contains(i.getItemType()))commands.add(reverse(a,i,"STAY_FEE_REVERSAL"));}
}
