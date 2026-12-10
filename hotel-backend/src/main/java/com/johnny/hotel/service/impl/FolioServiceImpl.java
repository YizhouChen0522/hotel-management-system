package com.johnny.hotel.service.impl;

import com.johnny.hotel.dto.FolioItemCommand;
import com.johnny.hotel.dto.RoomChangeBillingCommand;
import com.johnny.hotel.dto.pricing.NightlyRate;
import com.johnny.hotel.dto.pricing.RoomPriceQuote;
import com.johnny.hotel.entity.*;
import com.johnny.hotel.mapper.*;
import java.util.Objects;
import static com.johnny.hotel.service.support.BillingRules.*;
import com.johnny.hotel.entity.Folio;
import com.johnny.hotel.entity.FolioItem;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.mapper.BookingMapper;
import com.johnny.hotel.mapper.FolioItemMapper;
import com.johnny.hotel.mapper.FolioMapper;
import com.johnny.hotel.service.FolioFinancialService;
import com.johnny.hotel.service.FolioService;
import com.johnny.hotel.service.PricingService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class FolioServiceImpl implements FolioService {

    private final StayRoomAssignmentMapper assignments;
    private final com.johnny.hotel.stay.StayMapper stays;
    private final com.johnny.hotel.stay.StayPlan stayPlan;
    private final com.johnny.hotel.stay.StayAdjustmentMapper stayAdjustments;
    private final RoomBillingEventMapper events;
    private final BookingPriceVersionMapper versions;
    private final com.johnny.hotel.service.support.PriceSnapshotValidator snapshots;
    private final BookingMapper bookingMapper;

    private final FolioMapper folioMapper;

    private final FolioItemMapper folioItemMapper;

    private final PricingService pricingService;

    private final FolioFinancialService folioFinancialService;
    private final com.johnny.hotel.businessdate.BusinessDateService businessDates;

    @Value("${hotel.currency}")
    private String hotelCurrency;

    @Override
    @Transactional
    public Folio ensureFolioExists(
            Long stayId) {

        var stay=stays.find(stayId);require(stay!=null && stay.getStatus()==1,"Only actual in-house Stay may have a Folio");
        Long bookingId=stay.getBookingId();
        Booking booking =
                bookingMapper.selectByIdForUpdate(bookingId);

        if (booking == null) {
            throw new BusinessException(
                    "Booking does not exist"
            );
        }

        Folio existing = folioMapper.selectByBookingIdForUpdate(bookingId);

        if (existing != null) {
            return existing;
        }

        require(assignments.selectByStayId(stayId).isEmpty(),"Cannot reconstruct a missing Folio for existing assignments");
        BookingPriceVersion version = versions.selectActiveByBookingId(bookingId);
        require(version != null, "Price snapshot must exist before account creation");
        snapshots.validate(booking, version.getCurrency());
        Folio folio = Folio.builder()
                .stayId(stayId).bookingId(bookingId)
                .status(com.johnny.hotel.enums.FolioStatus.COMPLETED.getCode())
                .currency(version.getCurrency())
                .totalAmount(BigDecimal.ZERO)
                .paidAmount(BigDecimal.ZERO)
                .balanceAmount(BigDecimal.ZERO)
                .build();
        int inserted =
                folioMapper.insert(folio);

        if (inserted != 1 || folio.getId() == null) {

            throw new BusinessException(
                    "Failed to create folio"
            );
        }

        return folio;
    }

    @Override
    @Transactional
    public FolioItem addItem(
            Long stayId,
            FolioItemCommand command,
            Long operatorId) {

        List<FolioItem> items =
                addItems(
                        stayId,
                        List.of(command),
                        operatorId
                );

        return items.get(0);
    }
    @Override
    @Transactional
    public List<FolioItem> addItems(Long stayId, List<FolioItemCommand> commands, Long operatorId) {
        require(commands != null && !commands.isEmpty(), "Folio items cannot be empty");
        var postingDate=businessDates.postingDate();
        return addItemsAt(stayId, commands, operatorId, postingDate, false);
    }

    @Override
    @Transactional
    public List<FolioItem> addOverdueExtensionItems(Long stayId, List<FolioItemCommand> commands,
                                                     Long operatorId) {
        require(commands != null && commands.size() == 1,
                "Overdue recovery requires exactly one nightly charge");
        var postingDate = businessDates.overdueExtensionPostingDate();
        return addItemsAt(stayId, commands, operatorId, postingDate, true);
    }

    private List<FolioItem> addItemsAt(Long stayId, List<FolioItemCommand> commands,
                                       Long operatorId, java.time.LocalDate postingDate,
                                       boolean overdueRecovery) {
        var identity=stays.find(stayId);require(identity!=null,"Stay does not exist");
        Long bookingId=identity.getBookingId();
        Booking booking = bookingMapper.selectByIdForUpdate(bookingId);
        var stay=stays.lock(stayId);
        require(booking != null, "Booking does not exist");
        // Assignment reads precede the Folio lock. Every writer of these rows owns Booking first.
        List<StayRoomAssignment> segments = assignments.selectByBookingId(bookingId);
        Folio folio = folioMapper.selectByBookingIdForUpdate(bookingId);
        require(folio != null, "Folio does not exist");
        require(folio.getClosedTime() == null && stay.getStatus()==1,
                "Cannot add fees to a finalized or void account");
        if (overdueRecovery) {
            validateOverdueExtension(stayId, folio, commands.get(0), postingDate);
        }
        List<FolioItem> ledger = new ArrayList<>(folioItemMapper.selectByFolioIdForUpdate(folio.getId()));
        List<FolioItem> result = new ArrayList<>();
        for (FolioItemCommand command : commands) {
            item(command);
            boolean roomCharge = "ROOM_CHARGE".equals(command.getItemType());
            boolean reversal = "ROOM_RATE_ADJUSTMENT".equals(command.getItemType()) || "EARLY_CHECKOUT_REVERSAL".equals(command.getItemType());
            if (roomCharge || reversal) {
                require(stay.getStatus()==1, "Room charges require a checked-in booking");
                require(command.getQuantity().compareTo(BigDecimal.ONE) == 0, "Room charge quantity must be one");
                require(command.getRoomAssignmentId() != null, "Room charges require an assignment");
            }
            if (command.getRoomAssignmentId() != null) {
                StayRoomAssignment segment = segments.stream().filter(a -> a.getId().equals(command.getRoomAssignmentId())).findFirst().orElse(null);
                require(segment != null && Objects.equals(segment.getRoomId(), command.getRoomId())
                        && Objects.equals(segment.getRoomTypeId(), command.getRoomTypeId()), "Assignment, booking, room or room type mismatch");
                require(!command.getBusinessDate().isBefore(segment.getStartTime().toLocalDate())
                        && (command.getBusinessDate().isBefore(stayPlan.chargedThrough(booking)) || command.getStayAdjustmentId()!=null && command.getBusinessDate().equals(stayPlan.chargedThrough(booking))), "Charge date is outside the assignment contract");
            } else require(command.getRoomId() == null && command.getRoomTypeId() == null, "Room attribution requires an assignment");
            boolean stayFee=java.util.Set.of("EARLY_CHECKOUT_REVERSAL","LATE_CHECKOUT_FEE","LATE_CHECKOUT_CONFLICT_FEE","STAY_FEE_REVERSAL").contains(command.getItemType());
            require(!stayFee || command.getStayAdjustmentId()!=null,"Stay fee requires a registered adjustment");
            if(command.getStayAdjustmentId()!=null)require(stayAdjustments.forStay(stayId).stream().anyMatch(a->a.getId().equals(command.getStayAdjustmentId())&&a.getFolioId().equals(folio.getId())),"Stay adjustment belongs to another account");
            String key = roomCharge ? "ROOM:" + command.getRoomAssignmentId() + ":" + command.getBusinessDate()
                    : reversal ? "REV:" + command.getSourceItemId() : command.getEventKey();
            require(key != null && !key.isBlank(), "A stable billing event key is required");
            FolioItem candidate = FolioItem.builder().folioId(folio.getId()).eventKey(key)
                    .itemType(command.getItemType()).description(command.getDescription().trim()).businessDate(command.getBusinessDate())
                    .postingBusinessDate(postingDate)
                    .quantity(command.getQuantity()).unitPrice(command.getUnitPrice()).amount(command.getAmount())
                    .roomId(command.getRoomId()).roomTypeId(command.getRoomTypeId()).roomAssignmentId(command.getRoomAssignmentId())
                    .sourceItemId(command.getSourceItemId()).stayAdjustmentId(command.getStayAdjustmentId()).refundable(Boolean.TRUE.equals(command.getRefundable()) ? 1 : 0).createdBy(operatorId).build();
            candidate.setSourceType(command.getSourceType());
            candidate.setSourceId(command.getSourceId());
            FolioItem existing = ledger.stream().filter(i -> key.equalsIgnoreCase(i.getEventKey())).findFirst().orElse(null);
            if (existing != null) {
                require(sameItem(existing, candidate), "Billing event key was already used with different content");
                result.add(existing);
                continue;
            }
            if (candidate.getSourceItemId() != null) {
                FolioItem source = ledger.stream().filter(i -> i.getId().equals(candidate.getSourceItemId())).findFirst().orElse(null);
                require(source != null && source.getAmount().signum() > 0, "Source charge must belong to this folio");
                require(Objects.equals(source.getBusinessDate(), candidate.getBusinessDate())
                        && Objects.equals(source.getRoomAssignmentId(), candidate.getRoomAssignmentId())
                        && Objects.equals(source.getRoomId(), candidate.getRoomId()) && Objects.equals(source.getRoomTypeId(), candidate.getRoomTypeId()), "Credit attribution must match its source");
                BigDecimal credits = ledger.stream().filter(i -> source.getId().equals(i.getSourceItemId())).map(FolioItem::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
                require(source.getAmount().add(credits).add(candidate.getAmount()).signum() >= 0, "Credit exceeds remaining source amount");
                if (reversal) require("ROOM_CHARGE".equals(source.getItemType()) && candidate.getAmount().negate().compareTo(source.getAmount()) == 0 && credits.signum() == 0,
                        "Room reversal must reverse an untouched complete nightly charge");
                else require(!"ROOM_CHARGE".equals(source.getItemType()), "Room rate discounts require a separate policy");
            }
            one(folioItemMapper.insert(candidate));
            require(candidate.getId() != null, "Folio item insert did not return an id");
            ledger.add(candidate); result.add(candidate);
        }
        folioFinancialService.recalculateSummary(folio.getId());
        return result;
    }

    private void validateOverdueExtension(Long stayId, Folio folio,
                                           FolioItemCommand command,
                                           java.time.LocalDate postingDate) {
        var adjustment = stayAdjustments.forStay(stayId).stream()
                .filter(row -> Objects.equals(row.getId(), command.getStayAdjustmentId()))
                .findFirst().orElse(null);
        require(adjustment != null && adjustment.getAdjustmentType() == 1
                        && Objects.equals(adjustment.getFolioId(), folio.getId())
                        && postingDate.equals(adjustment.getOldEnd())
                        && postingDate.plusDays(1).equals(adjustment.getNewEnd())
                        && postingDate.equals(command.getBusinessDate())
                        && "ROOM_CHARGE".equals(command.getItemType())
                        && Objects.equals(command.getRoomAssignmentId(), adjustment.getAssignmentId()),
                "Overdue recovery must post only the next audited night of this Stay");
    }

    @Override
    @Transactional
    public void applyRoomChangeBilling(RoomChangeBillingCommand command) {
        require(command != null, "Room change command is required");
        var stay=stays.find(command.getStayId());require(stay!=null,"Stay does not exist");
        Booking booking = bookingMapper.selectByIdForUpdate(stay.getBookingId());

        if (booking == null) {
            throw new BusinessException(
                    "Booking does not exist"
            );
        }

        List<StayRoomAssignment> history = assignments.selectByBookingId(booking.getId());
        StayRoomAssignment old = history.stream().filter(a -> a.getId().equals(command.getOldAssignmentId())).findFirst().orElse(null);
        StayRoomAssignment next = history.stream().filter(a -> a.getId().equals(command.getNewAssignmentId())).findFirst().orElse(null);
        require(old != null && next != null && old.getBookingId().equals(booking.getId()) && next.getBookingId().equals(booking.getId()), "Room change assignments must belong to this booking");
        int oldIndex = -1, nextIndex = -1;
        for (int i = 0; i < history.size(); i++) {
            if (history.get(i).getId().equals(old.getId())) oldIndex = i;
            if (history.get(i).getId().equals(next.getId())) nextIndex = i;
        }
        require(oldIndex >= 0 && nextIndex == oldIndex + 1, "Room change must connect adjacent stay segments");
        require(Objects.equals(old.getRoomId(), command.getOldRoomId()) && Objects.equals(next.getRoomId(), command.getNewRoomId())
                && Objects.equals(old.getRoomTypeId(), command.getOldRoomTypeId()) && Objects.equals(next.getRoomTypeId(), command.getNewRoomTypeId())
                && old.getEndTime() != null && old.getEndTime().equals(next.getStartTime()) && "ROOM_CHANGE".equals(next.getAssignmentType())
                && next.getStartTime().toLocalDate().equals(command.getChangeDate()) && stayPlan.end(booking).equals(command.getCheckOutDate()), "Room change command does not match actual stay history");
        List<RoomBillingEvent> completed = events.selectByStayIdForUpdate(stay.getId());
        RoomBillingEvent previous = completed.stream().filter(e -> e.getOldAssignmentId().equals(old.getId()) || e.getNewAssignmentId().equals(next.getId())).findFirst().orElse(null);
        if (previous != null) {
            require(previous.getOldAssignmentId().equals(old.getId()) && previous.getNewAssignmentId().equals(next.getId()) && previous.getChangeDate().equals(command.getChangeDate()), "Room change event conflicts with history");
            return;
        }
        require(stays.byBooking(booking.getId())!=null && stays.byBooking(booking.getId()).getStatus()==1 && next.getEndTime() == null && next.getStayId().equals(stays.byBooking(booking.getId()).getId()), "Room change requires the current active stay");
        require(!command.getChangeDate().isBefore(booking.getCheckInDate()) && !command.getChangeDate().isAfter(stayPlan.end(booking)), "Room change is outside contracted dates");
        Folio folio = folioMapper.selectByBookingIdForUpdate(booking.getId());
        require(folio != null && folio.getClosedTime() == null, "Account is missing or finalized");
        snapshots.validate(booking, folio.getCurrency());
        List<FolioItem> oldFutureCharges = folioItemMapper.selectByFolioIdForUpdate(folio.getId()).stream()
                .filter(i -> "ROOM_CHARGE".equals(i.getItemType()) && old.getId().equals(i.getRoomAssignmentId()) && !i.getBusinessDate().isBefore(command.getChangeDate())).toList();
        require(oldFutureCharges.size() == java.time.temporal.ChronoUnit.DAYS.between(command.getChangeDate(), stayPlan.end(booking))
                && oldFutureCharges.stream().map(FolioItem::getBusinessDate).distinct().count() == oldFutureCharges.size(), "Remaining nightly charges are incomplete");
        if (oldFutureCharges.isEmpty()) {
            require(command.getChangeDate().equals(stayPlan.end(booking)),"Remaining room charges are missing");
            one(events.insert(RoomBillingEvent.builder().stayId(stay.getId()).oldAssignmentId(old.getId()).newAssignmentId(next.getId()).changeDate(command.getChangeDate()).newChargesTotal(BigDecimal.ZERO).build()));
            return;
        }

        List<FolioItemCommand> ledgerCommands =
                new ArrayList<>();

        for (FolioItem oldCharge : oldFutureCharges) {

            BigDecimal reversedAmount =
                    oldCharge.getAmount().negate();

            ledgerCommands.add(
                    FolioItemCommand.builder()
                            .itemType("ROOM_RATE_ADJUSTMENT")
                            .description(
                                    "Reversal of room charge for "
                                            + oldCharge.getBusinessDate()
                                            + " due to room change"
                            )
                            .businessDate(oldCharge.getBusinessDate())
                            .quantity(BigDecimal.ONE)
                            .unitPrice(reversedAmount)
                            .amount(reversedAmount)
                            .roomId(command.getOldRoomId())
                            .roomTypeId(command.getOldRoomTypeId())
                            .roomAssignmentId(command.getOldAssignmentId())
                            .sourceItemId(oldCharge.getId())
                            .refundable(true)
                            .build()
            );
        }


        boolean roomTypeChanged =
                !command.getOldRoomTypeId().equals(command.getNewRoomTypeId());

        if (!roomTypeChanged) {
            for (FolioItem oldCharge : oldFutureCharges) {

                ledgerCommands.add(
                        FolioItemCommand.builder()
                                .itemType("ROOM_CHARGE")
                                .description(
                                        "Room charge for "
                                                + oldCharge.getBusinessDate()
                                                + " after room change"
                                )
                                .businessDate(oldCharge.getBusinessDate())
                                .quantity(BigDecimal.ONE)
                                .unitPrice(oldCharge.getAmount())
                                .amount(oldCharge.getAmount())
                                .roomId(command.getNewRoomId())
                                .roomTypeId(command.getNewRoomTypeId())
                                .roomAssignmentId(command.getNewAssignmentId())
                                .sourceItemId(null)
                                .refundable(true)
                                .build()
                );
            }

        } else {

            RoomPriceQuote newQuote =
                    pricingService.quoteRoomType(
                            command.getNewRoomTypeId(),
                            command.getChangeDate(),
                            command.getCheckOutDate()
                    );

            if (newQuote.getNightlyRates() == null
                    || newQuote.getNightlyRates().isEmpty()) {

                throw new BusinessException(
                        "New room type pricing does not exist"
                );
            }

            for (NightlyRate nightlyRate
                    : newQuote.getNightlyRates()) {

                ledgerCommands.add(
                        FolioItemCommand.builder()
                                .itemType("ROOM_CHARGE")
                                .description(
                                        "Room charge for "
                                                + nightlyRate.getStayDate()
                                                + " after room type change"
                                )
                                .businessDate(nightlyRate.getStayDate())
                                .quantity(BigDecimal.ONE)
                                .unitPrice(nightlyRate.getPrice())
                                .amount(nightlyRate.getPrice())
                                .roomId(command.getNewRoomId())
                                .roomTypeId(command.getNewRoomTypeId())
                                .roomAssignmentId(command.getNewAssignmentId())
                                .sourceItemId(null)
                                .refundable(true)
                                .build()
                );
            }
        }

        var charges = ledgerCommands.stream().filter(c -> "ROOM_CHARGE".equals(c.getItemType())).toList();
        require(charges.size() == java.time.temporal.ChronoUnit.DAYS.between(command.getChangeDate(), command.getCheckOutDate())
                && charges.stream().map(FolioItemCommand::getBusinessDate).distinct().count() == charges.size(), "New nightly quote is incomplete");
        addItems(
                command.getStayId(),
                ledgerCommands,
                command.getOperatorId()
        );
        BigDecimal total = ledgerCommands.stream().filter(c -> "ROOM_CHARGE".equals(c.getItemType())).map(FolioItemCommand::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        one(events.insert(RoomBillingEvent.builder().stayId(stay.getId()).oldAssignmentId(old.getId()).newAssignmentId(next.getId())
                .changeDate(command.getChangeDate()).newChargesTotal(total).build()));
    }

    private boolean sameItem(FolioItem a, FolioItem b) {
        return Objects.equals(a.getStayAdjustmentId(),b.getStayAdjustmentId()) && Objects.equals(a.getSourceType(),b.getSourceType()) && Objects.equals(a.getSourceId(),b.getSourceId()) && Objects.equals(a.getItemType(), b.getItemType()) && Objects.equals(a.getDescription(), b.getDescription())
                && Objects.equals(a.getBusinessDate(), b.getBusinessDate()) && a.getAmount().compareTo(b.getAmount()) == 0
                && a.getQuantity().compareTo(b.getQuantity()) == 0 && a.getUnitPrice().compareTo(b.getUnitPrice()) == 0
                && Objects.equals(a.getRoomAssignmentId(), b.getRoomAssignmentId()) && Objects.equals(a.getRoomId(), b.getRoomId())
                && Objects.equals(a.getRoomTypeId(), b.getRoomTypeId()) && Objects.equals(a.getSourceItemId(), b.getSourceItemId())
                && Objects.equals(a.getRefundable(), b.getRefundable());
    }
}
