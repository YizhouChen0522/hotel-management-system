package com.johnny.hotel.spatial;

import com.johnny.hotel.businessdate.HotelTimeContextService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public final class SpatialViews {
    private SpatialViews() {}

    public record Summary(
            int totalSpaces,
            int verifiedSpaces,
            int needsReviewSpaces,
            int unboundSpaces,
            int totalRooms,
            int mappedRooms,
            int unmappedRooms,
            int orphanBindings
    ) {}

    /**
     * Operational projection stripped of guest PII (no primaryGuest, phone, email, or document info).
     * Reuses formal FrontDeskReadService.roomBoard() business semantics.
     */
    public record RoomProjection(
            Long roomId,
            String roomNumber,
            Long roomTypeId,
            String roomTypeName,
            Integer floor,
            Integer roomStatus,
            Long stayId,
            Long currentBookingId,
            LocalDate plannedCheckout,
            Long upcomingBookingId,
            LocalDate nextArrival,
            Long turnoverId,
            Integer turnoverStatus,
            Integer inspectionStatus,
            Integer blockingWorkOrderCount,
            Long blockingWorkOrderId,
            String blockingWorkOrder
    ) {}

    public record BindingInfo(
            Long id,
            Long roomId,
            String verifiedRoomNumber,
            Integer verifiedFloor,
            String verifiedPackageVersion,
            String verifiedAssetDigest,
            Integer version,
            Long verifiedBy,
            String verifiedByName,
            LocalDateTime verifiedAt,
            String currentRoomNumber,
            Integer currentRoomFloor,
            String currentRoomTypeName
    ) {}

    public record RoomCandidate(
            Long roomId,
            String roomNumber,
            Integer floor,
            String roomTypeName,
            boolean floorMatches,
            String alreadyBoundToSpaceKey
    ) {}

    public record SpaceState(
            String floorKey,
            Integer floorNumber,
            String floorAssetDigest,
            String spaceKey,
            String elementId,
            String expectedRoomNumber,
            String status,
            List<String> diagnostics,
            BindingInfo binding,
            RoomCandidate candidateRoom,
            RoomProjection room
    ) {}

    public record UnmappedRoom(
            Long roomId,
            String roomNumber,
            String roomTypeName,
            Integer floor,
            Integer roomStatus,
            Long stayId,
            Long currentBookingId,
            Long upcomingBookingId,
            Integer blockingWorkOrderCount,
            String diagnostic
    ) {}

    public record RoomOption(
            Long roomId,
            String roomNumber,
            String roomTypeName,
            Integer floor,
            Integer roomStatus,
            String boundSpaceKey
    ) {}

    public record OrphanBinding(
            Long id,
            String spaceKey,
            Long roomId,
            String verifiedRoomNumber,
            Integer verifiedFloor,
            String verifiedPackageVersion,
            Integer version,
            String currentRoomNumber,
            Integer currentRoomFloor,
            String verifiedByName,
            LocalDateTime verifiedAt
    ) {}

    public record State(
            String packageKey,
            String packageVersion,
            Map<String, String> assetDigests,
            HotelTimeContextService.View time,
            Instant fetchedAt,
            boolean canManageBindings,
            Summary summary,
            List<SpaceState> spaces,
            List<UnmappedRoom> unmappedRooms,
            List<RoomOption> availableRooms,
            List<OrphanBinding> orphanBindings
    ) {}

    public record BindRequest(
            @NotNull @Positive Long roomId,
            @NotBlank @Size(max = 80) String packageKey,
            @NotBlank @Size(max = 40) String packageVersion,
            @NotBlank @Size(min = 64, max = 64) String assetDigest,
            Integer expectedVersion,
            @Size(max = 200) String reason
    ) {}

    public record ReverifyRequest(
            @NotBlank @Size(max = 80) String packageKey,
            @NotBlank @Size(max = 40) String packageVersion,
            @NotBlank @Size(min = 64, max = 64) String assetDigest,
            @NotNull @Positive Integer expectedVersion,
            @Size(max = 200) String reason
    ) {}

    public record AuditEntry(
            Long id,
            String packageKey,
            String spaceKey,
            String action,
            Long roomId,
            Long previousRoomId,
            String verifiedRoomNumber,
            String previousRoomNumber,
            Integer verifiedFloor,
            Integer previousFloor,
            String verifiedPackageVersion,
            String previousPackageVersion,
            String verifiedAssetDigest,
            String previousAssetDigest,
            Long actorUserId,
            String actorName,
            String reason,
            LocalDateTime createTime
    ) {}
}
