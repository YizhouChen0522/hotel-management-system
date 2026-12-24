package com.johnny.hotel.businessdate;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.johnny.hotel.nightaudit.NightAuditBlocker;
import com.johnny.hotel.nightaudit.NightAuditMapper;
import com.johnny.hotel.nightaudit.NightAuditRun;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class HotelTimeContextService {
    private final HotelTimeAuthority time;
    private final BusinessDateService dates;
    private final NightAuditMapper audits;

    public record View(String zoneId, LocalDate hotelDate, ZonedDateTime hotelDateTime,
                       LocalDate businessDate, String businessDateStatus, String reason,
                       @JsonInclude(JsonInclude.Include.NON_NULL) String reasonCode,
                       @JsonInclude(JsonInclude.Include.NON_NULL) Map<String, Object> reasonParams) {
        public View(String zoneId, LocalDate hotelDate, ZonedDateTime hotelDateTime,
                    LocalDate businessDate, String businessDateStatus, String reason) {
            this(zoneId, hotelDate, hotelDateTime, businessDate, businessDateStatus, reason, null, null);
        }
    }

    public View current() {
        ZonedDateTime now = time.hotelDateTime();
        LocalDate hotelDate = now.toLocalDate();
        BusinessDateControl control = dates.current();
        LocalDate businessDate = control.getBusinessDate();
        String status;
        String reason = null;
        String reasonCode = null;
        Map<String, Object> reasonParams = null;

        if (businessDate.isAfter(hotelDate)) {
            status = "BLOCKED";
            reasonCode = "BUSINESS_DATE_AHEAD_OF_HOTEL_DATE";
            reasonParams = Map.of("businessDate", businessDate.toString(), "hotelDate", hotelDate.toString());
            reason = "Business Date is ahead of Hotel Date; an operator must investigate.";
        } else if (businessDate.equals(hotelDate) && "OPEN".equals(control.getState())) {
            status = "CURRENT";
        } else {
            NightAuditRun run = audits.byDate(businessDate);
            if (run != null && "BLOCKED".equals(run.getStatus())) {
                status = "BLOCKED";
                List<NightAuditBlocker> blockers = audits.blockers(run.getId());
                if (blockers.isEmpty()) {
                    reasonCode = "NIGHT_AUDIT_BLOCKED";
                    reasonParams = Map.of("businessDate", businessDate.toString());
                    reason = run.getLastError();
                } else {
                    NightAuditBlocker first = blockers.get(0);
                    reasonCode = "NIGHT_AUDIT_BLOCKED_DETAIL";
                    Map<String, Object> params = new LinkedHashMap<>();
                    params.put("businessDate", businessDate.toString());
                    params.put("blockerType", first.getBlockerType());
                    params.put("objectType", first.getObjectType());
                    params.put("objectId", first.getObjectId());
                    reasonParams = params;
                    reason = first.getBlockerType()
                            + " " + first.getObjectType() + " #" + first.getObjectId()
                            + ": " + first.getReason();
                }
            } else if (run != null && "RUNNING".equals(run.getStatus())) {
                status = "CATCHING_UP";
                reasonCode = "NIGHT_AUDIT_RUNNING";
                reasonParams = Map.of("businessDate", businessDate.toString());
                reason = "Night Audit is processing " + businessDate + ".";
            } else if (run != null && "FAILED".equals(run.getStatus())) {
                status = "BLOCKED";
                reasonCode = "NIGHT_AUDIT_FAILED";
                reasonParams = Map.of("businessDate", businessDate.toString());
                reason = "Night Audit failed on " + businessDate + ": " + run.getLastError();
            } else if (businessDate.isBefore(hotelDate.minusDays(1))) {
                status = "STALE";
                reasonCode = "BUSINESS_DATE_STALE";
                reasonParams = Map.of("businessDate", businessDate.toString(), "hotelDate", hotelDate.toString());
                reason = "Business Date is " + businessDate
                        + "; Night Audit must catch up to Hotel Date " + hotelDate + ".";
            } else {
                status = "PENDING_AUDIT";
                reasonCode = "NIGHT_AUDIT_PENDING";
                reasonParams = Map.of("businessDate", businessDate.toString());
                reason = "Night Audit must advance Business Date " + businessDate + ".";
            }
        }
        return new View(time.zoneId().getId(), hotelDate, now, businessDate, status, reason, reasonCode, reasonParams);
    }
}
