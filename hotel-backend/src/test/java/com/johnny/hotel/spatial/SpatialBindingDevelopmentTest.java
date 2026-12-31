package com.johnny.hotel.spatial;

import com.johnny.hotel.HotelBackendApplication;
import com.johnny.hotel.dto.ApproveBookingRequest;
import com.johnny.hotel.dto.CreateBookingRequest;
import com.johnny.hotel.dto.RoomRequest;
import com.johnny.hotel.guest.GuestRequests;
import com.johnny.hotel.guest.GuestRole;
import com.johnny.hotel.guest.GuestService;
import com.johnny.hotel.service.BookingService;
import com.johnny.hotel.service.RoomService;
import com.johnny.hotel.support.IsolatedWalletDatabase;
import com.johnny.hotel.support.WalletDevelopmentGuard;
import com.johnny.hotel.wallet.WalletRequests;
import com.johnny.hotel.wallet.WalletService;
import com.johnny.hotel.workorder.RoomWorkOrderService;
import com.johnny.hotel.workorder.WorkOrderRequests;
import com.johnny.hotel.workorder.WorkOrderSeverity;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(
        classes = HotelBackendApplication.class,
        properties = {
                "hotel.wallet.isolated.fixture=true",
                "spring.cache.type=none",
                "hotel.spatial.enabled=true",
                "hotel.spatial.active-package=demo-rect"
        }
)
@AutoConfigureMockMvc
@EnabledIfSystemProperty(named = "hotel.wallet.dev.tests", matches = "true")
class SpatialBindingDevelopmentTest {
    private static Path tempPacksRoot;
    private static final ObjectMapper JSON = new ObjectMapper();

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        try {
            if (tempPacksRoot == null) {
                tempPacksRoot = Files.createTempDirectory("spatial-binding-packs-");
                SpatialTestFixtures.writeRectPack(tempPacksRoot, "demo-rect", JSON);
            }
        } catch (Exception e) {
            throw new IllegalStateException("Failed to prepare isolated spatial pack", e);
        }
        var settings = WalletDevelopmentGuard.settings();
        registry.add("spring.datasource.url", IsolatedWalletDatabase::url);
        registry.add("spring.datasource.username", () -> settings.get("DB_USERNAME"));
        registry.add("spring.datasource.password", () -> settings.get("DB_PASSWORD"));
        registry.add("spring.data.redis.password", () -> settings.get("REDIS_PASSWORD"));
        registry.add("hotel.spatial.packs-root", () -> tempPacksRoot.toString());
    }

    @AfterAll
    static void cleanupTempPacks() throws Exception {
        if (tempPacksRoot != null && Files.exists(tempPacksRoot)) {
            try (var walk = Files.walk(tempPacksRoot)) {
                walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                    try { Files.deleteIfExists(p); } catch (Exception ignored) {}
                });
            }
        }
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired SpatialResourceService resources;
    @Autowired SpatialBindingService bindingService;
    @Autowired RoomService roomService;
    @Autowired BookingService bookingService;
    @Autowired GuestService guestService;
    @Autowired WalletService walletService;
    @Autowired RoomWorkOrderService workOrderService;

    private String run;
    private Long roomTypeId;
    private Long r101;
    private Long r102;
    private Long r201;
    private Long r301;

    @BeforeEach
    void resetPackAndSeedRooms() throws Exception {
        // Restore canonical v1.0.0 pack before every test so drift tests don't leak across tests.
        SpatialTestFixtures.writeRectPack(tempPacksRoot, "demo-rect", JSON);
        jdbc.update("DELETE FROM hotel_spatial_room_binding WHERE package_key = 'demo-rect'");
        run = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        List<Long> typeIds = jdbc.query("SELECT id FROM room_type ORDER BY id LIMIT 1", (rs, i) -> rs.getLong(1));
        if (typeIds.isEmpty()) {
            jdbc.update("INSERT INTO room_type(type_name,description,base_price,capacity,status) VALUES('Spatial Standard','Test',280.00,2,1)");
            roomTypeId = jdbc.queryForObject("SELECT id FROM room_type ORDER BY id DESC LIMIT 1", Long.class);
        } else {
            roomTypeId = typeIds.get(0);
        }
        r101 = ensureRoom("101", 1);
        r102 = ensureRoom("102", 1);
        r201 = ensureRoom("201", 2);
        r301 = ensureRoom("301", 3);
    }

    private Long ensureRoom(String number, int floor) {
        List<Long> ids = jdbc.query("SELECT id FROM room WHERE room_number = ?", (rs, i) -> rs.getLong(1), number);
        if (!ids.isEmpty()) {
            jdbc.update("UPDATE room SET floor = ?, status = 1 WHERE id = ?", floor, ids.get(0));
            return ids.get(0);
        }
        jdbc.update("INSERT INTO room(room_number,room_type_id,floor,status,create_time,update_time) VALUES(?,?,?,1,NOW(),NOW())",
                number, roomTypeId, floor);
        return jdbc.queryForObject("SELECT id FROM room WHERE room_number = ?", Long.class, number);
    }

    private UsernamePasswordAuthenticationToken createUser(String role) {
        String username = "sp_" + role.toLowerCase(Locale.ROOT) + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        jdbc.update("INSERT INTO sys_user(username,password,real_name,email,status) VALUES(?,'x',?,?,1)",
                username, "Spatial " + role, username + "@test.invalid");
        Long id = jdbc.queryForObject("SELECT id FROM sys_user WHERE username = ?", Long.class, username);
        jdbc.update("INSERT INTO sys_user_role(user_id,role_id) SELECT ?, id FROM sys_role WHERE role_code = ?", id, role);
        var auth = new UsernamePasswordAuthenticationToken(username, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role), new SimpleGrantedAuthority("SURFACE_PMS_INTERNAL")));
        auth.setDetails(id);
        return auth;
    }

    private String floorDigest(String floorPlanAssetKey) {
        return resources.load().manifest().assets().stream()
                .filter(a -> a.key().equals(floorPlanAssetKey))
                .findFirst().orElseThrow().sha256();
    }

    @Test
    void v71ToV72UpgradeAndAuditImmutability() throws Exception {
        // Verify isolated database already migrated cleanly from empty DB to V72
        Integer v72Count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE version = '72' AND success = 1", Integer.class);
        assertEquals(1, v72Count, "Empty DB migration must apply V72 cleanly");

        // Now test explicit V71 -> V72 in-place upgrade on a fresh disposable schema
        var settings = WalletDevelopmentGuard.settings();
        String user = settings.get("DB_USERNAME");
        String pass = settings.get("DB_PASSWORD");
        String schema = "hotel_v72_upgrade_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String adminUrl = "jdbc:mysql://localhost:3306/?useUnicode=true&characterEncoding=utf-8&serverTimezone=UTC";
        String schemaUrl = "jdbc:mysql://localhost:3306/" + schema
                + "?useUnicode=true&characterEncoding=utf-8&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true";

        try (var conn = DriverManager.getConnection(adminUrl, user, pass);
             var stmt = conn.createStatement()) {
            stmt.executeUpdate("CREATE DATABASE `" + schema + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        }
        try {
            var r71 = Flyway.configure().dataSource(schemaUrl, user, pass)
                    .locations("classpath:db/migration").target("71").load().migrate();
            assertEquals("71", r71.targetSchemaVersion);

            var r72 = Flyway.configure().dataSource(schemaUrl, user, pass)
                    .locations("classpath:db/migration").target("72").load().migrate();
            assertEquals("72", r72.targetSchemaVersion);
            assertEquals(1, r72.migrationsExecuted);

            try (var conn = DriverManager.getConnection(schemaUrl, user, pass);
                 var stmt = conn.createStatement()) {
                stmt.executeUpdate("INSERT INTO sys_user(username,password,real_name,email,status) VALUES('v72_mgr','x','Mgr','v72@test.local',1)");
                var rs = stmt.executeQuery("SELECT id FROM sys_user WHERE username='v72_mgr'");
                rs.next();
                long mgrId = rs.getLong(1);
                stmt.executeUpdate("INSERT INTO hotel_spatial_room_binding_audit(package_key,space_key,action,room_id,verified_room_number,verified_floor,verified_package_version,verified_asset_digest,actor_user_id) "
                        + "VALUES('demo-rect','f1-r1','CREATE',1,'101',1,'1.0.0','" + "a".repeat(64) + "'," + mgrId + ")");
                var updEx = assertThrows(java.sql.SQLException.class,
                        () -> stmt.executeUpdate("UPDATE hotel_spatial_room_binding_audit SET reason='tamper' WHERE space_key='f1-r1'"));
                assertEquals(1644, updEx.getErrorCode());
                var delEx = assertThrows(java.sql.SQLException.class,
                        () -> stmt.executeUpdate("DELETE FROM hotel_spatial_room_binding_audit WHERE space_key='f1-r1'"));
                assertEquals(1644, delEx.getErrorCode());
            }
        } finally {
            try (var conn = DriverManager.getConnection(adminUrl, user, pass);
                 var stmt = conn.createStatement()) {
                stmt.executeUpdate("DROP DATABASE IF EXISTS `" + schema + "`");
            }
        }
    }

    @Test
    void rbacMatrixEnforcesReadAndWriteBoundariesBeforeValidation() throws Exception {
        mvc.perform(get("/api/staff/spatial/state")).andExpect(status().isUnauthorized());

        for (String role : List.of("STAFF", "MANAGER", "OWNER", "SUPER_ADMIN", "FINANCE", "HR_ADMIN", "CUSTOMER")) {
            var auth = createUser(role);
            boolean canRead = Set.of("STAFF", "MANAGER", "OWNER", "SUPER_ADMIN").contains(role);
            boolean canWrite = Set.of("MANAGER", "OWNER", "SUPER_ADMIN").contains(role);

            var readResult = mvc.perform(get("/api/staff/spatial/state").with(authentication(auth)))
                    .andExpect(status().is(canRead ? 200 : 403))
                    .andReturn();
            if (canRead) {
                JsonNode body = JSON.readTree(readResult.getResponse().getContentAsString());
                assertEquals(canWrite, body.path("data").path("canManageBindings").asBoolean());
            }

            // Send intentionally invalid payload {} to prove HTTP filter-layer RBAC rejects unauthorized roles with 403 (never 400).
            mvc.perform(put("/api/staff/spatial/bindings/f1-r1")
                            .with(authentication(auth))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().is(canWrite ? 400 : 403));

            mvc.perform(post("/api/staff/spatial/bindings/f1-r1/reverify")
                            .with(authentication(auth))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().is(canWrite ? 400 : 403));

            mvc.perform(delete("/api/staff/spatial/bindings/f1-r1")
                            .param("packageKey", "demo-rect")
                            .param("expectedVersion", "1")
                            .with(authentication(auth)))
                    .andExpect(status().is(canWrite ? 404 : 403));

            mvc.perform(get("/api/staff/spatial/bindings/audit").with(authentication(auth)))
                    .andExpect(status().is(canWrite ? 200 : 403));

            if (canWrite) {
                // Disabled manager must also be blocked at service layer
                jdbc.update("UPDATE sys_user SET status = 0 WHERE id = ?", (Long) auth.getDetails());
                mvc.perform(get("/api/staff/spatial/state").with(authentication(auth)))
                        .andExpect(status().isForbidden());
                mvc.perform(get("/api/staff/spatial/bindings/audit").with(authentication(auth)))
                        .andExpect(status().isForbidden());
            }
        }
    }

    @Test
    void bindingLifecycleCandidateReassignUnbindAndAudit() throws Exception {
        var staff = createUser("STAFF");
        var manager = createUser("MANAGER");
        String digest1 = floorDigest("plan-1");

        // 1. Before confirmation: f1-r1 is UNBOUND_IN_MODEL, room is NULL (even though room 101 exists!), candidate is advisory only
        String rawBefore = mvc.perform(get("/api/staff/spatial/state").with(authentication(staff)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode stateBefore = JSON.readTree(rawBefore).path("data");
        JsonNode f1r1Before = findSpace(stateBefore, "f1-r1");
        assertEquals("UNBOUND_IN_MODEL", f1r1Before.path("status").asText());
        assertTrue(f1r1Before.path("room").isNull(), "Unbound space must never expose live PMS business data");
        assertEquals(r101.longValue(), f1r1Before.path("candidateRoom").path("roomId").asLong());
        assertTrue(f1r1Before.path("candidateRoom").path("floorMatches").asBoolean());

        // 2. Confirm binding f1-r1 -> r101
        String bindBody = JSON.writeValueAsString(Map.of(
                "roomId", r101, "packageKey", "demo-rect", "packageVersion", "1.0.0",
                "assetDigest", digest1, "reason", "Initial floor 1 survey"));
        String rawBound = mvc.perform(put("/api/staff/spatial/bindings/f1-r1")
                        .with(authentication(manager))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bindBody))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode f1r1Bound = findSpace(JSON.readTree(rawBound).path("data"), "f1-r1");
        assertEquals("VERIFIED", f1r1Bound.path("status").asText());
        assertEquals(1, f1r1Bound.path("binding").path("version").asInt());
        assertEquals("101", f1r1Bound.path("room").path("roomNumber").asText());

        // 3. Reassign f1-r1 -> r102 with expectedVersion = 1
        String reassignBody = JSON.writeValueAsString(Map.of(
                "roomId", r102, "packageKey", "demo-rect", "packageVersion", "1.0.0",
                "assetDigest", digest1, "expectedVersion", 1, "reason", "Corrected room swap"));
        String rawReassigned = mvc.perform(put("/api/staff/spatial/bindings/f1-r1")
                        .with(authentication(manager))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(reassignBody))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode f1r1Reassigned = findSpace(JSON.readTree(rawReassigned).path("data"), "f1-r1");
        assertEquals("VERIFIED", f1r1Reassigned.path("status").asText());
        assertEquals(2, f1r1Reassigned.path("binding").path("version").asInt());
        assertEquals("102", f1r1Reassigned.path("room").path("roomNumber").asText());

        // 4. Unbind f1-r1 with expectedVersion = 2
        String rawUnbound = mvc.perform(delete("/api/staff/spatial/bindings/f1-r1")
                        .param("packageKey", "demo-rect")
                        .param("expectedVersion", "2")
                        .param("reason", "Floor remodel")
                        .with(authentication(manager)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode f1r1After = findSpace(JSON.readTree(rawUnbound).path("data"), "f1-r1");
        assertEquals("UNBOUND_IN_MODEL", f1r1After.path("status").asText());
        assertTrue(f1r1After.path("room").isNull());

        // 5. Audit preserves CREATE, UPDATE, and UNBIND permanently with before/after room & resource traceability
        String rawAudit = mvc.perform(get("/api/staff/spatial/bindings/audit").with(authentication(manager)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode auditItems = JSON.readTree(rawAudit).path("data");
        Map<String, JsonNode> byAction = new HashMap<>();
        for (JsonNode item : auditItems) {
            if ("f1-r1".equals(item.path("spaceKey").asText())) byAction.putIfAbsent(item.path("action").asText(), item);
        }
        assertTrue(byAction.keySet().containsAll(List.of("CREATE", "UPDATE", "UNBIND")));
        assertEquals("101", byAction.get("UPDATE").path("previousRoomNumber").asText());
        assertEquals("102", byAction.get("UPDATE").path("verifiedRoomNumber").asText());
        assertEquals("1.0.0", byAction.get("UPDATE").path("previousPackageVersion").asText());
        assertEquals(digest1, byAction.get("UPDATE").path("previousAssetDigest").asText());
        assertEquals("102", byAction.get("UNBIND").path("previousRoomNumber").asText());
        assertTrue(byAction.get("UNBIND").path("verifiedRoomNumber").isNull());
        assertTrue(byAction.get("UNBIND").path("roomId").isNull());
    }

    @Test
    void floorMismatchDuplicateAndConcurrentOverwriteProtection() throws Exception {
        var mgr1 = createUser("MANAGER");
        var mgr2 = createUser("OWNER");
        String digest1 = floorDigest("plan-1");

        // 1. Floor mismatch rejected: binding floor-2 room (201) to floor-1 space (f1-r1)
        String wrongFloor = JSON.writeValueAsString(Map.of(
                "roomId", r201, "packageKey", "demo-rect", "packageVersion", "1.0.0", "assetDigest", digest1));
        mvc.perform(put("/api/staff/spatial/bindings/f1-r1")
                        .with(authentication(mgr1))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(wrongFloor))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("SPATIAL_FLOOR_MISMATCH"));

        // 2. Bind f1-r1 -> r101, then attempt duplicate bind f1-r2 -> r101
        String bindR101 = JSON.writeValueAsString(Map.of(
                "roomId", r101, "packageKey", "demo-rect", "packageVersion", "1.0.0", "assetDigest", digest1));
        mvc.perform(put("/api/staff/spatial/bindings/f1-r1")
                        .with(authentication(mgr1))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bindR101))
                .andExpect(status().isOk());

        mvc.perform(put("/api/staff/spatial/bindings/f1-r2")
                        .with(authentication(mgr2))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bindR101))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("SPATIAL_DUPLICATE_ROOM_BINDING"));

        // 3. Stale expectedVersion rejected
        String staleUpdate = JSON.writeValueAsString(Map.of(
                "roomId", r102, "packageKey", "demo-rect", "packageVersion", "1.0.0",
                "assetDigest", digest1, "expectedVersion", 99));
        mvc.perform(put("/api/staff/spatial/bindings/f1-r1")
                        .with(authentication(mgr2))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(staleUpdate))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("SPATIAL_BINDING_CONFLICT"));

        // 4. True multi-threaded concurrent create on f1-r2 -> r102: exactly 1 succeeds, 1 gets 409 conflict
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch start = new CountDownLatch(1);
            Callable<Object> task1 = () -> {
                SecurityContextHolder.getContext().setAuthentication(mgr1);
                try {
                    start.await();
                    return bindingService.upsertBinding((Long) mgr1.getDetails(), "f1-r2",
                            new SpatialViews.BindRequest(r102, "demo-rect", "1.0.0", digest1, null, "t1"));
                } catch (Throwable t) {
                    return t;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            };
            Callable<Object> task2 = () -> {
                SecurityContextHolder.getContext().setAuthentication(mgr2);
                try {
                    start.await();
                    return bindingService.upsertBinding((Long) mgr2.getDetails(), "f1-r2",
                            new SpatialViews.BindRequest(r102, "demo-rect", "1.0.0", digest1, null, "t2"));
                } catch (Throwable t) {
                    return t;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            };
            Future<Object> f1 = pool.submit(task1);
            Future<Object> f2 = pool.submit(task2);
            start.countDown();
            List<Object> results = List.of(f1.get(15, TimeUnit.SECONDS), f2.get(15, TimeUnit.SECONDS));
            long ok = results.stream().filter(r -> r instanceof SpatialViews.State).count();
            long conflict = results.stream().filter(r -> r instanceof com.johnny.hotel.exception.BusinessException be && be.getCode() == 409).count();
            assertEquals(1, ok, "Exactly one concurrent binding attempt must win");
            assertEquals(1, conflict, "Losing concurrent binding attempt must fail with 409 conflict");
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void roomRenameFloorDriftAndModelVersionChangeFreezeBusinessDataUntilReverified() throws Exception {
        var manager = createUser("MANAGER");
        String digest1 = floorDigest("plan-1");
        String digest2 = floorDigest("plan-2");

        // Bind f1-r1 -> r101 and f2-r1 -> r201
        bindingService.upsertBinding((Long) manager.getDetails(), "f1-r1",
                new SpatialViews.BindRequest(r101, "demo-rect", "1.0.0", digest1, null, "seed"));
        bindingService.upsertBinding((Long) manager.getDetails(), "f2-r1",
                new SpatialViews.BindRequest(r201, "demo-rect", "1.0.0", digest2, null, "seed"));

        // 1. Rename room 101 -> 101A via formal RoomService.updateRoom()
        RoomRequest renameReq = new RoomRequest();
        renameReq.setRoomNumber("101A");
        renameReq.setRoomTypeId(roomTypeId);
        renameReq.setFloor(1);
        roomService.updateRoom(r101, renameReq);

        try {
            var stateAfterRename = bindingService.readState((Long) manager.getDetails());
            var s1 = stateAfterRename.spaces().stream().filter(s -> s.spaceKey().equals("f1-r1")).findFirst().orElseThrow();
            assertEquals("NEEDS_REVIEW", s1.status());
            assertTrue(s1.diagnostics().contains("ROOM_NUMBER_CHANGED"));
            assertNull(s1.room(), "Uncertain binding after room rename must freeze business data");

            // Reverify restores VERIFIED and shows new room number 101A
            var reverified = bindingService.reverifyBinding((Long) manager.getDetails(), "f1-r1",
                    new SpatialViews.ReverifyRequest("demo-rect", "1.0.0", digest1, s1.binding().version(), "Confirmed 101A"));
            var s1Ok = reverified.spaces().stream().filter(s -> s.spaceKey().equals("f1-r1")).findFirst().orElseThrow();
            assertEquals("VERIFIED", s1Ok.status());
            assertEquals("101A", s1Ok.room().roomNumber());

            // 2. Change room 201 floor from 2 -> 3 -> triggers FLOOR_MISMATCH, blocks reverify until fixed
            RoomRequest moveFloor = new RoomRequest();
            moveFloor.setRoomNumber("201");
            moveFloor.setRoomTypeId(roomTypeId);
            moveFloor.setFloor(3);
            roomService.updateRoom(r201, moveFloor);

            var stateAfterFloorDrift = bindingService.readState((Long) manager.getDetails());
            var s2 = stateAfterFloorDrift.spaces().stream().filter(s -> s.spaceKey().equals("f2-r1")).findFirst().orElseThrow();
            assertEquals("NEEDS_REVIEW", s2.status());
            assertTrue(s2.diagnostics().contains("FLOOR_MISMATCH"));
            assertNull(s2.room());

            var floorErr = assertThrows(com.johnny.hotel.exception.BusinessException.class,
                    () -> bindingService.reverifyBinding((Long) manager.getDetails(), "f2-r1",
                            new SpatialViews.ReverifyRequest("demo-rect", "1.0.0", digest2, s2.binding().version(), "should fail")));
            assertEquals("SPATIAL_FLOOR_MISMATCH", floorErr.getErrorCode());

            // Restore room 201 back to floor 2 -> back to VERIFIED automatically (since verifiedFloor=2 & manifest=2)
            moveFloor.setFloor(2);
            roomService.updateRoom(r201, moveFloor);

            // 2b. Same packageKey + SAME packageVersion (1.0.0) with changed floor-1.svg digest freezes binding & rejects stale digest!
            Path packDir = tempPacksRoot.resolve("demo-rect");
            byte[] sameVerSvg1 = ("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 440\">"
                    + "<rect x=\"0\" y=\"0\" width=\"800\" height=\"440\" fill=\"#f5f2e9\"/>"
                    + "<rect id=\"room-1\" x=\"42\" y=\"40\" width=\"160\" height=\"120\"/>"
                    + "<rect id=\"room-2\" x=\"242\" y=\"40\" width=\"160\" height=\"120\"/>"
                    + "</svg>").getBytes(StandardCharsets.UTF_8);
            Files.write(packDir.resolve("floor-1.svg"), sameVerSvg1);
            var origManifest = JSON.readValue(Files.readAllBytes(packDir.resolve("manifest.json")), SpatialManifest.class);
            String sameVerDigest1 = SpatialTestFixtures.sha256(sameVerSvg1);
            List<SpatialManifest.Asset> sameVerAssets = origManifest.assets().stream()
                    .map(a -> a.key().equals("plan-1") ? new SpatialManifest.Asset(a.key(), a.path(), sameVerDigest1, a.mediaType()) : a)
                    .toList();
            var sameVerManifest = new SpatialManifest(1, origManifest.packageKey(), "1.0.0",
                    origManifest.name(), origManifest.model(), origManifest.camera(), sameVerAssets, origManifest.floors());
            Files.write(packDir.resolve("manifest.json"), JSON.writerWithDefaultPrettyPrinter().writeValueAsBytes(sameVerManifest));

            var stateSameVer = bindingService.readState((Long) manager.getDetails());
            assertEquals(sameVerDigest1, stateSameVer.assetDigests().get("plan-1"));
            var s1SameVer = stateSameVer.spaces().stream().filter(s -> s.spaceKey().equals("f1-r1")).findFirst().orElseThrow();
            assertEquals("NEEDS_REVIEW", s1SameVer.status());
            assertTrue(s1SameVer.diagnostics().contains("ASSET_DIGEST_CHANGED"));
            assertFalse(s1SameVer.diagnostics().contains("MODEL_VERSION_MISMATCH"));
            assertNull(s1SameVer.room(), "Same-version digest drift must freeze business data");
            var staleDigestErr = assertThrows(com.johnny.hotel.exception.BusinessException.class,
                    () -> bindingService.reverifyBinding((Long) manager.getDetails(), "f1-r1",
                            new SpatialViews.ReverifyRequest("demo-rect", "1.0.0", digest1, s1SameVer.binding().version(), "stale digest")));
            assertEquals("SPATIAL_PACKAGE_MISMATCH", staleDigestErr.getErrorCode());

            // 3. Upgrade manifest packageVersion to 1.1.0, modify floor-1.svg, and remove f2-r1 from floor 2 (creating an orphan binding!)
            byte[] newSvg1 = ("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 440\">"
                    + "<rect x=\"0\" y=\"0\" width=\"800\" height=\"440\" fill=\"#f5f2e9\"/>"
                    + "<rect id=\"room-1\" x=\"45\" y=\"40\" width=\"160\" height=\"120\"/>"
                    + "<rect id=\"room-2\" x=\"245\" y=\"40\" width=\"160\" height=\"120\"/>"
                    + "</svg>").getBytes(StandardCharsets.UTF_8);
            byte[] newSvg2 = ("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 440\">"
                    + "<rect x=\"0\" y=\"0\" width=\"800\" height=\"440\" fill=\"#f5f2e9\"/>"
                    + "</svg>").getBytes(StandardCharsets.UTF_8);
            Files.write(packDir.resolve("floor-1.svg"), newSvg1);
            Files.write(packDir.resolve("floor-2.svg"), newSvg2);
            var oldManifest = JSON.readValue(Files.readAllBytes(packDir.resolve("manifest.json")), SpatialManifest.class);
            String newDigest1 = SpatialTestFixtures.sha256(newSvg1);
            String newDigest2 = SpatialTestFixtures.sha256(newSvg2);
            List<SpatialManifest.Asset> updatedAssets = oldManifest.assets().stream().map(a -> {
                if (a.key().equals("plan-1")) return new SpatialManifest.Asset(a.key(), a.path(), newDigest1, a.mediaType());
                if (a.key().equals("plan-2")) return new SpatialManifest.Asset(a.key(), a.path(), newDigest2, a.mediaType());
                return a;
            }).toList();
            List<SpatialManifest.Floor> updatedFloors = oldManifest.floors().stream().map(f ->
                    f.floorKey().equals("level-2")
                            ? new SpatialManifest.Floor(f.floorKey(), null, f.label(), f.modelNode(), f.floorPlan(), List.of())
                            : f).toList();
            var v11Manifest = new SpatialManifest(1, oldManifest.packageKey(), "1.1.0",
                    oldManifest.name(), oldManifest.model(), oldManifest.camera(), updatedAssets, updatedFloors);
            // Ensure distinct mtime/size for cache invalidation
            Files.write(packDir.resolve("manifest.json"), JSON.writerWithDefaultPrettyPrinter().writeValueAsBytes(v11Manifest));

            var stateV11 = bindingService.readState((Long) manager.getDetails());
            var s1V11 = stateV11.spaces().stream().filter(s -> s.spaceKey().equals("f1-r1")).findFirst().orElseThrow();
            assertEquals("NEEDS_REVIEW", s1V11.status());
            assertTrue(s1V11.diagnostics().contains("MODEL_VERSION_MISMATCH"));
            assertTrue(s1V11.diagnostics().contains("ASSET_DIGEST_CHANGED"));
            assertNull(s1V11.room(), "Model version & digest change must freeze business data until reverified");
            assertEquals(1, stateV11.orphanBindings().size());
            assertEquals("f2-r1", stateV11.orphanBindings().get(0).spaceKey());

            // Clean up orphan binding & reverify f1-r1 on v1.1.0
            bindingService.unbind((Long) manager.getDetails(), "f2-r1", "demo-rect",
                    stateV11.orphanBindings().get(0).version(), "Removed in v1.1.0");
            var finalState = bindingService.reverifyBinding((Long) manager.getDetails(), "f1-r1",
                    new SpatialViews.ReverifyRequest("demo-rect", "1.1.0", newDigest1, s1V11.binding().version(), "Verified v1.1.0"));
            assertEquals(0, finalState.orphanBindings().size());
            var s1Final = finalState.spaces().stream().filter(s -> s.spaceKey().equals("f1-r1")).findFirst().orElseThrow();
            assertEquals("VERIFIED", s1Final.status());
            assertNotNull(s1Final.room());
        } finally {
            // Restore room 101 number cleanly for subsequent tests
            jdbc.update("UPDATE room SET room_number = '101', floor = 1 WHERE id = ?", r101);
            jdbc.update("UPDATE room SET room_number = '201', floor = 2 WHERE id = ?", r201);
        }
    }

    @Test
    void realPmsRoomBoardLinkageStripsGuestPiiAndHonorsReleaseEligibility() throws Exception {
        var staff = createUser("STAFF");
        var manager = createUser("MANAGER");
        var owner = createUser("OWNER");
        var customer = createUser("CUSTOMER");
        Long staffId = (Long) staff.getDetails();
        Long managerId = (Long) manager.getDetails();
        Long ownerId = (Long) owner.getDetails();
        Long customerId = (Long) customer.getDetails();
        String digest1 = floorDigest("plan-1");

        // Ensure an active reservation policy exists in isolated DB
        Integer activePolicy = jdbc.queryForObject("SELECT COUNT(*) FROM reservation_policy WHERE status = 1", Integer.class);
        if (activePolicy == null || activePolicy == 0) {
            jdbc.update("INSERT INTO reservation_policy(version_no,name,status,created_by,activated_by) VALUES(99,?,1,?,?)",
                    "Spatial Test Policy " + run, ownerId, ownerId);
            Long policyId = jdbc.queryForObject("SELECT id FROM reservation_policy WHERE version_no = 99", Long.class);
            jdbc.update("INSERT INTO reservation_policy_band(policy_id,min_lead_days,max_lead_days,refund_percent) VALUES(?,0,NULL,100)", policyId);
        }

        LocalDate businessDate = jdbc.queryForObject(
                "SELECT business_date FROM hotel_business_date_control WHERE id = 1", LocalDate.class);

        // Bind f1-r1 -> r101 and f1-r2 -> r102
        bindingService.upsertBinding(managerId, "f1-r1",
                new SpatialViews.BindRequest(r101, "demo-rect", "1.0.0", digest1, null, "bind 101"));
        bindingService.upsertBinding(managerId, "f1-r2",
                new SpatialViews.BindRequest(r102, "demo-rect", "1.0.0", digest1, null, "bind 102"));

        // Fund customer wallet cleanly via WalletService
        jdbc.update("INSERT INTO wallet(user_id,balance,currency,status) VALUES(?,0.00,'CNY',1)", customerId);
        Long walletId = jdbc.queryForObject("SELECT id FROM wallet WHERE user_id = ?", Long.class, customerId);
        SecurityContextHolder.getContext().setAuthentication(customer);
        var topUpReq = new WalletRequests.TopUp();
        topUpReq.setAmount(new BigDecimal("2000.00"));
        topUpReq.setRequestKey("sp-topup-" + run);
        var topUp = walletService.createTopUp(walletId, topUpReq);
        SecurityContextHolder.getContext().setAuthentication(staff);
        var dec = new WalletRequests.Decision();
        dec.setRequestKey("sp-topup-ok-" + run);
        dec.setReason("Approved");
        walletService.confirm(walletId, topUp.id(), dec);

        // 1. Create booking #1 via formal BookingService, approve with room r101, register guest with secret PII, and check in!
        SecurityContextHolder.getContext().setAuthentication(customer);
        CreateBookingRequest b1Req = new CreateBookingRequest();
        b1Req.setRequestKey("sp-bk1-" + run);
        b1Req.setRoomTypeId(roomTypeId);
        b1Req.setGuestCount(1);
        b1Req.setCheckInDate(businessDate);
        b1Req.setCheckOutDate(businessDate.plusDays(2));
        Long occupiedBookingId = bookingService.createBooking(b1Req, customerId).getId();

        SecurityContextHolder.getContext().setAuthentication(manager);
        ApproveBookingRequest approve1 = new ApproveBookingRequest();
        approve1.setAssignedRoomId(r101);
        bookingService.approveBooking(occupiedBookingId, approve1, managerId);
        var secretProfile = GuestRequests.Profile.builder()
                .firstName("SecretGuest")
                .lastName("PrivacyCheck")
                .nationality("CN")
                .documentType("PASSPORT")
                .documentNumber("SP-" + run)
                .build();
        guestService.addToBooking(occupiedBookingId,
                GuestRequests.Add.builder().role(GuestRole.PRIMARY).profile(secretProfile).build(), managerId);
        guestService.confirm(occupiedBookingId, managerId);
        bookingService.checkIn(occupiedBookingId, managerId);
        Long stayId = jdbc.queryForObject("SELECT id FROM stay WHERE booking_id = ?", Long.class, occupiedBookingId);

        // 2. Create booking #2 (PENDING without assigned room -> must NOT appear on any bound space!)
        SecurityContextHolder.getContext().setAuthentication(customer);
        CreateBookingRequest b2Req = new CreateBookingRequest();
        b2Req.setRequestKey("sp-bk2-" + run);
        b2Req.setRoomTypeId(roomTypeId);
        b2Req.setGuestCount(1);
        b2Req.setCheckInDate(businessDate.plusDays(1));
        b2Req.setCheckOutDate(businessDate.plusDays(2));
        Long unassignedBookingId = bookingService.createBooking(b2Req, customerId).getId();
        assertNotNull(unassignedBookingId);

        // 3. Put r102 into MAINTENANCE via RoomService + create blocking work order via RoomWorkOrderService
        SecurityContextHolder.getContext().setAuthentication(manager);
        roomService.setRoomMaintenance(r102);
        var wo = workOrderService.report(WorkOrderRequests.Report.builder()
                .roomId(r102)
                .requestKey("sp-wo-" + run)
                .damageType("HVAC")
                .description("Compressor noise")
                .severity(WorkOrderSeverity.HIGH)
                .blocksRoomRelease(true)
                .build());
        Long workOrderId = wo.getId();
        SecurityContextHolder.clearContext();

        String rawState = mvc.perform(get("/api/staff/spatial/state").with(authentication(staff)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        // Strict PII check: guest name and primaryGuest property must NEVER appear in Spatial payload
        assertFalse(rawState.contains("SecretGuest"), "Guest first name must not leak into Spatial state");
        assertFalse(rawState.contains("PrivacyCheck"), "Guest last name must not leak into Spatial state");
        assertFalse(rawState.contains("primaryGuest"), "primaryGuest field must be stripped server-side");

        JsonNode state = JSON.readTree(rawState).path("data");
        JsonNode room101 = findSpace(state, "f1-r1").path("room");
        assertEquals(4, room101.path("roomStatus").asInt());
        assertEquals(stayId.longValue(), room101.path("stayId").asLong());
        assertEquals(occupiedBookingId.longValue(), room101.path("currentBookingId").asLong());
        assertEquals(businessDate.plusDays(2).toString(), room101.path("plannedCheckout").asText());

        JsonNode room102 = findSpace(state, "f1-r2").path("room");
        assertEquals(3, room102.path("roomStatus").asInt());
        assertEquals(1, room102.path("blockingWorkOrderCount").asInt());
        assertEquals(workOrderId.longValue(), room102.path("blockingWorkOrderId").asLong());
        assertTrue(room102.path("upcomingBookingId").isNull(), "Unassigned booking must not attach to a spatial room");

            // On-demand release eligibility for maintenance room r102
            mvc.perform(get("/api/admin/rooms/{id}/release-eligibility", r102).with(authentication(staff)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.allowed").value(false))
                    .andExpect(jsonPath("$.data.reasonCode").value("ROOM_RELEASE_WORK_ORDER"));

            // Exact roomId Room Timeline lookup does NOT match 1010, while manual roomNumber fuzzy search still matches both
            ensureRoom("1010", 1);
            mvc.perform(get("/api/staff/rooms/timeline").param("roomId", String.valueOf(r101)).with(authentication(staff)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.totalRooms").value(1))
                    .andExpect(jsonPath("$.data.rooms[0].roomId").value(r101));
            mvc.perform(get("/api/staff/rooms/timeline").param("roomNumber", "101").with(authentication(staff)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.totalRooms").value(2));
    }

    private JsonNode findSpace(JsonNode state, String spaceKey) {
        for (JsonNode s : state.path("spaces")) {
            if (spaceKey.equals(s.path("spaceKey").asText())) return s;
        }
        fail("Space not found: " + spaceKey);
        return null;
    }
}
