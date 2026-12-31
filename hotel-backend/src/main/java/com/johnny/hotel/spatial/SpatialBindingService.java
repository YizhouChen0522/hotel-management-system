package com.johnny.hotel.spatial;

import com.johnny.hotel.entity.Room;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.frontdesk.FrontDeskReadService;
import com.johnny.hotel.frontdesk.FrontDeskViews;
import com.johnny.hotel.guest.GuestAccess;
import com.johnny.hotel.mapper.RoomMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
public class SpatialBindingService {
    private static final Set<String> MANAGER_ROLES = Set.of("MANAGER", "OWNER", "SUPER_ADMIN");

    private final SpatialResourceService resources;
    private final SpatialRoomBindingMapper bindings;
    private final FrontDeskReadService frontDeskReads;
    private final RoomMapper roomMapper;
    private final GuestAccess access;

    @Transactional(readOnly = true)
    public SpatialViews.State readState(Long actor) {
        access.employee(actor);
        boolean canManage = canManageBindings(actor);
        var snapshot = resources.load();
        if (snapshot == null) {
            return null;
        }
        var manifest = snapshot.manifest();
        var board = frontDeskReads.roomBoard(actor);
        var existingBindings = bindings.selectByPackageKey(manifest.packageKey());
        return assembleState(manifest, board, existingBindings, canManage);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SpatialViews.State upsertBinding(Long actor, String spaceKey, SpatialViews.BindRequest request) {
        requireManager(actor);
        var snapshot = requireActiveSnapshot();
        var manifest = snapshot.manifest();
        var located = requireSpace(manifest, spaceKey);
        verifyPackageMatch(manifest, located.floorDigest(), request.packageKey(), request.packageVersion(), request.assetDigest());

        Room room = roomMapper.selectByIdForUpdate(request.roomId());
        if (room == null) {
            throw new BusinessException(404, "ROOM_NOT_FOUND", "Room does not exist");
        }
        if (located.floor().floorNumber() != null && !located.floor().floorNumber().equals(room.getFloor())) {
            throw new BusinessException(409, "SPATIAL_FLOOR_MISMATCH",
                    "Selected room floor does not match manifest floor",
                    Map.of("roomNumber", room.getRoomNumber(), "roomFloor", room.getFloor(),
                            "floorNumber", located.floor().floorNumber()));
        }

        SpatialRoomBinding existing = bindings.selectBySpaceForUpdate(manifest.packageKey(), spaceKey);
        SpatialRoomBinding byRoom = bindings.selectByRoomForUpdate(manifest.packageKey(), room.getId());
        if (byRoom != null && !byRoom.getSpaceKey().equals(spaceKey)) {
            throw new BusinessException(409, "SPATIAL_DUPLICATE_ROOM_BINDING",
                    "Room is already bound to another space in this package",
                    Map.of("roomNumber", room.getRoomNumber(), "spaceKey", byRoom.getSpaceKey()));
        }

        String reason = normalizeReason(request.reason());
        if (existing == null) {
            if (request.expectedVersion() != null) {
                throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                        "Binding state changed concurrently; refresh and try again");
            }
            SpatialRoomBinding created = new SpatialRoomBinding();
            created.setPackageKey(manifest.packageKey());
            created.setSpaceKey(spaceKey);
            created.setRoomId(room.getId());
            created.setVerifiedRoomNumber(room.getRoomNumber());
            created.setVerifiedFloor(room.getFloor());
            created.setVerifiedPackageVersion(manifest.packageVersion());
            created.setVerifiedAssetDigest(located.floorDigest());
            created.setCreatedBy(actor);
            created.setVerifiedBy(actor);
            try {
                bindings.insert(created);
            } catch (DuplicateKeyException conflict) {
                throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                        "Binding state changed concurrently; refresh and try again");
            }
            recordAudit(manifest.packageKey(), spaceKey, "CREATE",
                    room.getId(), null,
                    room.getRoomNumber(), null,
                    room.getFloor(), null,
                    manifest.packageVersion(), null,
                    located.floorDigest(), null,
                    actor, reason);
        } else {
            if (request.expectedVersion() == null || !request.expectedVersion().equals(existing.getVersion())) {
                throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                        "Binding was updated by another operator; refresh and retry");
            }
            int updated;
            try {
                updated = bindings.updateWithVersion(existing.getId(), room.getId(), room.getRoomNumber(),
                        room.getFloor(), manifest.packageVersion(), located.floorDigest(), actor, request.expectedVersion());
            } catch (DuplicateKeyException conflict) {
                throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                        "Binding state changed concurrently; refresh and try again");
            }
            if (updated != 1) {
                throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                        "Binding was updated by another operator; refresh and retry");
            }
            recordAudit(manifest.packageKey(), spaceKey, "UPDATE",
                    room.getId(), existing.getRoomId(),
                    room.getRoomNumber(), existing.getVerifiedRoomNumber(),
                    room.getFloor(), existing.getVerifiedFloor(),
                    manifest.packageVersion(), existing.getVerifiedPackageVersion(),
                    located.floorDigest(), existing.getVerifiedAssetDigest(),
                    actor, reason);
        }

        return assembleState(manifest, frontDeskReads.roomBoard(actor),
                bindings.selectByPackageKey(manifest.packageKey()), true);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SpatialViews.State reverifyBinding(Long actor, String spaceKey, SpatialViews.ReverifyRequest request) {
        requireManager(actor);
        var snapshot = requireActiveSnapshot();
        var manifest = snapshot.manifest();
        var located = requireSpace(manifest, spaceKey);
        verifyPackageMatch(manifest, located.floorDigest(), request.packageKey(), request.packageVersion(), request.assetDigest());

        SpatialRoomBinding existing = bindings.selectBySpaceForUpdate(manifest.packageKey(), spaceKey);
        if (existing == null) {
            throw new BusinessException(404, "SPATIAL_BINDING_NOT_FOUND", "Spatial room binding not found");
        }
        if (!request.expectedVersion().equals(existing.getVersion())) {
            throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                    "Binding was updated by another operator; refresh and retry");
        }

        Room room = roomMapper.selectByIdForUpdate(existing.getRoomId());
        if (room == null) {
            throw new BusinessException(404, "ROOM_NOT_FOUND", "Room does not exist");
        }
        if (located.floor().floorNumber() != null && !located.floor().floorNumber().equals(room.getFloor())) {
            throw new BusinessException(409, "SPATIAL_FLOOR_MISMATCH",
                    "Bound room floor does not match manifest floor",
                    Map.of("roomNumber", room.getRoomNumber(), "roomFloor", room.getFloor(),
                            "floorNumber", located.floor().floorNumber()));
        }

        int updated = bindings.updateWithVersion(existing.getId(), room.getId(), room.getRoomNumber(),
                room.getFloor(), manifest.packageVersion(), located.floorDigest(), actor, request.expectedVersion());
        if (updated != 1) {
            throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                    "Binding was updated by another operator; refresh and retry");
        }
        recordAudit(manifest.packageKey(), spaceKey, "REVERIFY",
                room.getId(), existing.getRoomId(),
                room.getRoomNumber(), existing.getVerifiedRoomNumber(),
                room.getFloor(), existing.getVerifiedFloor(),
                manifest.packageVersion(), existing.getVerifiedPackageVersion(),
                located.floorDigest(), existing.getVerifiedAssetDigest(),
                actor, normalizeReason(request.reason()));

        return assembleState(manifest, frontDeskReads.roomBoard(actor),
                bindings.selectByPackageKey(manifest.packageKey()), true);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SpatialViews.State unbind(Long actor, String spaceKey, String packageKey, Integer expectedVersion, String reason) {
        requireManager(actor);
        var snapshot = requireActiveSnapshot();
        var manifest = snapshot.manifest();
        if (packageKey == null || !manifest.packageKey().equals(packageKey)) {
            throw new BusinessException(409, "SPATIAL_PACKAGE_MISMATCH",
                    "Spatial package version or key changed; reload the spatial map");
        }
        if (expectedVersion == null || expectedVersion < 1) {
            throw new BusinessException(400, "VALIDATION_FIELD_REQUIRED",
                    "expectedVersion is required", Map.of("field", "expectedVersion"));
        }

        SpatialRoomBinding existing = bindings.selectBySpaceForUpdate(manifest.packageKey(), spaceKey);
        if (existing == null) {
            throw new BusinessException(404, "SPATIAL_BINDING_NOT_FOUND", "Spatial room binding not found");
        }
        if (!expectedVersion.equals(existing.getVersion())) {
            throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                    "Binding was updated by another operator; refresh and retry");
        }

        int deleted = bindings.deleteWithVersion(existing.getId(), expectedVersion);
        if (deleted != 1) {
            throw new BusinessException(409, "SPATIAL_BINDING_CONFLICT",
                    "Binding was updated by another operator; refresh and retry");
        }
        recordAudit(manifest.packageKey(), spaceKey, "UNBIND",
                null, existing.getRoomId(),
                null, existing.getVerifiedRoomNumber(),
                null, existing.getVerifiedFloor(),
                manifest.packageVersion(), existing.getVerifiedPackageVersion(),
                null, existing.getVerifiedAssetDigest(),
                actor, normalizeReason(reason));

        return assembleState(manifest, frontDeskReads.roomBoard(actor),
                bindings.selectByPackageKey(manifest.packageKey()), true);
    }

    @Transactional(readOnly = true)
    public List<SpatialViews.AuditEntry> recentAudit(Long actor, int limit) {
        requireManager(actor);
        var snapshot = resources.load();
        if (snapshot == null) {
            return List.of();
        }
        int clamped = Math.max(1, Math.min(limit, 100));
        return bindings.selectRecentAudit(snapshot.manifest().packageKey(), clamped).stream()
                .map(entry -> new SpatialViews.AuditEntry(
                        entry.getId(), entry.getPackageKey(), entry.getSpaceKey(), entry.getAction(),
                        entry.getRoomId(), entry.getPreviousRoomId(),
                        entry.getVerifiedRoomNumber(), entry.getPreviousRoomNumber(),
                        entry.getVerifiedFloor(), entry.getPreviousFloor(),
                        entry.getVerifiedPackageVersion(), entry.getPreviousPackageVersion(),
                        entry.getVerifiedAssetDigest(), entry.getPreviousAssetDigest(),
                        entry.getActorUserId(), entry.getActorName(), entry.getReason(), entry.getCreateTime()))
                .toList();
    }

    private SpatialViews.State assembleState(
            SpatialManifest manifest,
            FrontDeskViews.RoomBoard board,
            List<SpatialRoomBinding> existingBindings,
            boolean canManage) {
        Map<String, String> digestByAsset = new HashMap<>();
        for (var asset : manifest.assets()) {
            digestByAsset.put(asset.key(), asset.sha256());
        }

        Map<Long, FrontDeskViews.Room> roomsById = new LinkedHashMap<>();
        Map<String, FrontDeskViews.Room> roomsByExactNumber = new HashMap<>();
        Map<String, List<FrontDeskViews.Room>> roomsByLowerNumber = new HashMap<>();
        for (var room : board.rooms()) {
            roomsById.put(room.getRoomId(), room);
            if (room.getRoomNumber() != null) {
                String trimmed = room.getRoomNumber().trim();
                roomsByExactNumber.putIfAbsent(trimmed, room);
                roomsByLowerNumber.computeIfAbsent(trimmed.toLowerCase(Locale.ROOT), ignored -> new ArrayList<>()).add(room);
            }
        }

        Map<String, SpatialRoomBinding> bindingBySpace = new HashMap<>();
        Map<Long, List<String>> spacesByRoomId = new HashMap<>();
        for (var binding : existingBindings) {
            bindingBySpace.put(binding.getSpaceKey(), binding);
            spacesByRoomId.computeIfAbsent(binding.getRoomId(), ignored -> new ArrayList<>()).add(binding.getSpaceKey());
        }

        Set<String> manifestSpaceKeys = new HashSet<>();
        Set<Long> verifiedRoomIds = new HashSet<>();
        List<SpatialViews.SpaceState> spaces = new ArrayList<>();
        int verifiedCount = 0;
        int needsReviewCount = 0;
        int unboundCount = 0;

        for (var floor : manifest.floors()) {
            String floorDigest = digestByAsset.get(floor.floorPlan());
            for (var roomSpec : floor.rooms()) {
                manifestSpaceKeys.add(roomSpec.spaceKey());
                SpatialRoomBinding binding = bindingBySpace.get(roomSpec.spaceKey());
                if (binding == null) {
                    unboundCount++;
                    SpatialViews.RoomCandidate candidate = findCandidate(
                            roomSpec.expectedRoomNumber(), floor.floorNumber(),
                            roomsByExactNumber, roomsByLowerNumber, spacesByRoomId);
                    spaces.add(new SpatialViews.SpaceState(
                            floor.floorKey(), floor.floorNumber(), floorDigest,
                            roomSpec.spaceKey(), roomSpec.elementId(), roomSpec.expectedRoomNumber(),
                            "UNBOUND_IN_MODEL", List.of("UNBOUND_IN_MODEL"),
                            null, candidate, null));
                    continue;
                }

                FrontDeskViews.Room liveRoom = roomsById.get(binding.getRoomId());
                List<String> diagnostics = new ArrayList<>();
                if (liveRoom == null) {
                    diagnostics.add("ROOM_MISSING");
                } else {
                    if (!Objects.equals(liveRoom.getRoomNumber(), binding.getVerifiedRoomNumber())) {
                        diagnostics.add("ROOM_NUMBER_CHANGED");
                    }
                    boolean storedFloorChanged = !Objects.equals(liveRoom.getFloor(), binding.getVerifiedFloor());
                    boolean manifestFloorConflict = floor.floorNumber() != null
                            && !Objects.equals(floor.floorNumber(), liveRoom.getFloor());
                    if (storedFloorChanged || manifestFloorConflict) {
                        diagnostics.add("FLOOR_MISMATCH");
                    }
                }
                if (!Objects.equals(manifest.packageVersion(), binding.getVerifiedPackageVersion())) {
                    diagnostics.add("MODEL_VERSION_MISMATCH");
                }
                if (!Objects.equals(floorDigest, binding.getVerifiedAssetDigest())) {
                    diagnostics.add("ASSET_DIGEST_CHANGED");
                }
                if (spacesByRoomId.getOrDefault(binding.getRoomId(), List.of()).size() > 1) {
                    diagnostics.add("DUPLICATE_BINDING");
                }

                SpatialViews.BindingInfo bindingInfo = new SpatialViews.BindingInfo(
                        binding.getId(),
                        binding.getRoomId(),
                        binding.getVerifiedRoomNumber(),
                        binding.getVerifiedFloor(),
                        binding.getVerifiedPackageVersion(),
                        binding.getVerifiedAssetDigest(),
                        binding.getVersion(),
                        binding.getVerifiedBy(),
                        binding.getVerifiedByName(),
                        binding.getVerifiedAt(),
                        liveRoom == null ? null : liveRoom.getRoomNumber(),
                        liveRoom == null ? null : liveRoom.getFloor(),
                        liveRoom == null ? null : liveRoom.getRoomTypeName()
                );

                if (diagnostics.isEmpty() && liveRoom != null) {
                    verifiedCount++;
                    verifiedRoomIds.add(liveRoom.getRoomId());
                    spaces.add(new SpatialViews.SpaceState(
                            floor.floorKey(), floor.floorNumber(), floorDigest,
                            roomSpec.spaceKey(), roomSpec.elementId(), roomSpec.expectedRoomNumber(),
                            "VERIFIED", List.of(),
                            bindingInfo, null, toProjection(liveRoom)));
                } else {
                    needsReviewCount++;
                    // Strictly withhold operational data whenever mapping certainty is broken.
                    spaces.add(new SpatialViews.SpaceState(
                            floor.floorKey(), floor.floorNumber(), floorDigest,
                            roomSpec.spaceKey(), roomSpec.elementId(), roomSpec.expectedRoomNumber(),
                            "NEEDS_REVIEW", List.copyOf(diagnostics),
                            bindingInfo, null, null));
                }
            }
        }

        List<SpatialViews.OrphanBinding> orphans = new ArrayList<>();
        for (var binding : existingBindings) {
            if (!manifestSpaceKeys.contains(binding.getSpaceKey())) {
                FrontDeskViews.Room liveRoom = roomsById.get(binding.getRoomId());
                orphans.add(new SpatialViews.OrphanBinding(
                        binding.getId(), binding.getSpaceKey(), binding.getRoomId(),
                        binding.getVerifiedRoomNumber(), binding.getVerifiedFloor(),
                        binding.getVerifiedPackageVersion(), binding.getVersion(),
                        liveRoom == null ? null : liveRoom.getRoomNumber(),
                        liveRoom == null ? null : liveRoom.getFloor(),
                        binding.getVerifiedByName(), binding.getVerifiedAt()));
            }
        }

        List<SpatialViews.UnmappedRoom> unmappedRooms = new ArrayList<>();
        List<SpatialViews.RoomOption> availableRooms = new ArrayList<>();
        List<FrontDeskViews.Room> sortedRooms = new ArrayList<>(board.rooms());
        sortedRooms.sort(Comparator.comparing(FrontDeskViews.Room::getFloor, Comparator.nullsLast(Integer::compareTo))
                .thenComparing(FrontDeskViews.Room::getRoomNumber, Comparator.nullsLast(String::compareToIgnoreCase))
                .thenComparing(FrontDeskViews.Room::getRoomId));

        for (var room : sortedRooms) {
            List<String> boundSpaces = spacesByRoomId.get(room.getRoomId());
            String boundSpaceKey = (boundSpaces != null && !boundSpaces.isEmpty()) ? boundSpaces.get(0) : null;
            if (canManage) {
                availableRooms.add(new SpatialViews.RoomOption(
                        room.getRoomId(), room.getRoomNumber(), room.getRoomTypeName(),
                        room.getFloor(), room.getRoomStatus(), boundSpaceKey));
            }
            if (boundSpaceKey == null) {
                unmappedRooms.add(new SpatialViews.UnmappedRoom(
                        room.getRoomId(), room.getRoomNumber(), room.getRoomTypeName(),
                        room.getFloor(), room.getRoomStatus(),
                        room.getStayId(), room.getCurrentBookingId(), room.getUpcomingBookingId(),
                        room.getBlockingWorkOrderCount(), "UNMAPPED_IN_DB"));
            }
        }

        var summary = new SpatialViews.Summary(
                spaces.size(), verifiedCount, needsReviewCount, unboundCount,
                board.rooms().size(), verifiedRoomIds.size(), unmappedRooms.size(), orphans.size());

        return new SpatialViews.State(
                manifest.packageKey(), manifest.packageVersion(),
                Map.copyOf(digestByAsset),
                board.time(), Instant.now(), canManage,
                summary, spaces, unmappedRooms, availableRooms, orphans);
    }

    private SpatialViews.RoomCandidate findCandidate(
            String expectedRoomNumber,
            Integer manifestFloorNumber,
            Map<String, FrontDeskViews.Room> byExact,
            Map<String, List<FrontDeskViews.Room>> byLower,
            Map<Long, List<String>> spacesByRoomId) {
        if (expectedRoomNumber == null || expectedRoomNumber.isBlank()) {
            return null;
        }
        String trimmed = expectedRoomNumber.trim();
        FrontDeskViews.Room matched = byExact.get(trimmed);
        if (matched == null) {
            List<FrontDeskViews.Room> lowerMatches = byLower.get(trimmed.toLowerCase(Locale.ROOT));
            if (lowerMatches != null && lowerMatches.size() == 1) {
                matched = lowerMatches.get(0);
            }
        }
        if (matched == null) {
            return null;
        }
        boolean floorMatches = manifestFloorNumber == null || Objects.equals(manifestFloorNumber, matched.getFloor());
        List<String> boundSpaces = spacesByRoomId.get(matched.getRoomId());
        String alreadyBound = (boundSpaces != null && !boundSpaces.isEmpty()) ? boundSpaces.get(0) : null;
        return new SpatialViews.RoomCandidate(
                matched.getRoomId(), matched.getRoomNumber(), matched.getFloor(),
                matched.getRoomTypeName(), floorMatches, alreadyBound);
    }

    private SpatialViews.RoomProjection toProjection(FrontDeskViews.Room room) {
        return new SpatialViews.RoomProjection(
                room.getRoomId(),
                room.getRoomNumber(),
                room.getRoomTypeId(),
                room.getRoomTypeName(),
                room.getFloor(),
                room.getRoomStatus(),
                room.getStayId(),
                room.getCurrentBookingId(),
                room.getPlannedCheckout(),
                room.getUpcomingBookingId(),
                room.getNextArrival(),
                room.getTurnoverId(),
                room.getTurnoverStatus(),
                room.getInspectionStatus(),
                room.getBlockingWorkOrderCount(),
                room.getBlockingWorkOrderId(),
                room.getBlockingWorkOrder()
        );
    }

    private void recordAudit(String packageKey, String spaceKey, String action,
                             Long roomId, Long previousRoomId,
                             String roomNumber, String previousRoomNumber,
                             Integer floor, Integer previousFloor,
                             String packageVersion, String previousPackageVersion,
                             String assetDigest, String previousAssetDigest,
                             Long actor, String reason) {
        SpatialRoomBindingAudit audit = new SpatialRoomBindingAudit();
        audit.setPackageKey(packageKey);
        audit.setSpaceKey(spaceKey);
        audit.setAction(action);
        audit.setRoomId(roomId);
        audit.setPreviousRoomId(previousRoomId);
        audit.setVerifiedRoomNumber(roomNumber);
        audit.setPreviousRoomNumber(previousRoomNumber);
        audit.setVerifiedFloor(floor);
        audit.setPreviousFloor(previousFloor);
        audit.setVerifiedPackageVersion(packageVersion);
        audit.setPreviousPackageVersion(previousPackageVersion);
        audit.setVerifiedAssetDigest(assetDigest);
        audit.setPreviousAssetDigest(previousAssetDigest);
        audit.setActorUserId(actor);
        audit.setReason(reason);
        bindings.insertAudit(audit);
    }

    private boolean canManageBindings(Long actor) {
        return access.activeRoles(actor).stream().anyMatch(MANAGER_ROLES::contains);
    }

    private void requireManager(Long actor) {
        access.employee(actor);
        if (!canManageBindings(actor)) {
            throw new AccessDeniedException("Spatial binding management requires MANAGER, OWNER, or SUPER_ADMIN role");
        }
    }

    private SpatialResourceService.Snapshot requireActiveSnapshot() {
        var snapshot = resources.load();
        if (snapshot == null) {
            throw new BusinessException(404, "SPATIAL_NOT_CONFIGURED", "Spatial package is not configured");
        }
        return snapshot;
    }

    private record LocatedSpace(SpatialManifest.Floor floor, SpatialManifest.Room room, String floorDigest) {}

    private LocatedSpace requireSpace(SpatialManifest manifest, String spaceKey) {
        Map<String, String> digests = new HashMap<>();
        for (var asset : manifest.assets()) {
            digests.put(asset.key(), asset.sha256());
        }
        for (var floor : manifest.floors()) {
            for (var room : floor.rooms()) {
                if (room.spaceKey().equals(spaceKey)) {
                    return new LocatedSpace(floor, room, digests.get(floor.floorPlan()));
                }
            }
        }
        throw new BusinessException(404, "SPATIAL_SPACE_NOT_FOUND", "Spatial space key not found in active manifest");
    }

    private void verifyPackageMatch(SpatialManifest manifest, String expectedDigest,
                                    String packageKey, String packageVersion, String assetDigest) {
        if (!manifest.packageKey().equals(packageKey)
                || !manifest.packageVersion().equals(packageVersion)
                || !Objects.equals(expectedDigest, assetDigest)) {
            throw new BusinessException(409, "SPATIAL_PACKAGE_MISMATCH",
                    "Spatial package version or floor asset changed; reload before modifying bindings");
        }
    }

    private String normalizeReason(String reason) {
        if (reason == null) return null;
        String trimmed = reason.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
