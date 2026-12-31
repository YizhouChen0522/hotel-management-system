package com.johnny.hotel.spatial;

import com.johnny.hotel.HotelBackendApplication;
import com.johnny.hotel.support.IsolatedWalletDatabase;
import com.johnny.hotel.support.WalletDevelopmentGuard;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes=HotelBackendApplication.class, properties={"hotel.wallet.isolated.fixture=true", "spring.cache.type=none", "hotel.spatial.enabled=true", "hotel.spatial.active-package=demo-rect"})
@AutoConfigureMockMvc
@EnabledIfSystemProperty(named="hotel.wallet.dev.tests", matches="true")
class SpatialAccessDevelopmentTest {
    private static Path tempPacksRoot;

    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        try {
            if (tempPacksRoot == null) {
                tempPacksRoot = Files.createTempDirectory("spatial-access-packs-");
                SpatialTestFixtures.writeRectPack(tempPacksRoot, "demo-rect", new ObjectMapper());
            }
        } catch (Exception e) {
            throw new IllegalStateException("Failed to initialize self-contained spatial test pack", e);
        }
        var settings = WalletDevelopmentGuard.settings();
        registry.add("spring.datasource.url", IsolatedWalletDatabase::url);
        registry.add("spring.datasource.username", () -> settings.get("DB_USERNAME"));
        registry.add("spring.datasource.password", () -> settings.get("DB_PASSWORD"));
        registry.add("spring.data.redis.password", () -> settings.get("REDIS_PASSWORD"));
        registry.add("hotel.spatial.packs-root", () -> tempPacksRoot.toString());
    }

    @AfterAll static void cleanupTempPacks() throws Exception {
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

    @Test void authenticatesManifestAndEveryAssetAndRejectsOldVersion() throws Exception {
        mvc.perform(get("/api/staff/spatial/manifest")).andExpect(status().isUnauthorized());
        var snapshot = resources.load();
        String digest = snapshot.manifest().assets().get(0).sha256();
        for (String role : List.of("STAFF", "MANAGER", "OWNER", "SUPER_ADMIN", "FINANCE", "HR_ADMIN", "CUSTOMER")) {
            String username = "spatial_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
            jdbc.update("INSERT INTO sys_user(username,password,real_name,email,status) VALUES(?,'x','Spatial test',?,1)", username, username + "@test.invalid");
            Long id = jdbc.queryForObject("SELECT id FROM sys_user WHERE username=?", Long.class, username);
            jdbc.update("INSERT INTO sys_user_role(user_id,role_id) SELECT ?,id FROM sys_role WHERE role_code=?", id, role);
            var auth = new UsernamePasswordAuthenticationToken(username, null, List.of(new SimpleGrantedAuthority("ROLE_" + role), new SimpleGrantedAuthority("SURFACE_PMS_INTERNAL")));
            auth.setDetails(id);
            try {
                boolean allowed = Set.of("STAFF", "MANAGER", "OWNER", "SUPER_ADMIN").contains(role);
                mvc.perform(get("/api/staff/spatial/manifest").with(authentication(auth))).andExpect(status().is(allowed ? 200 : 403));
                mvc.perform(get("/api/staff/spatial/assets/building").param("packageKey", "demo-rect").param("packageVersion", "1.0.0").param("digest", digest).with(authentication(auth)))
                        .andExpect(status().is(allowed ? 200 : 403));
                if (allowed) {
                    mvc.perform(get("/api/staff/spatial/assets/building").param("packageKey", "demo-rect").param("packageVersion", "0.0.0").param("digest", digest).with(authentication(auth))).andExpect(status().isConflict());
                    jdbc.update("UPDATE sys_user SET status=0 WHERE id=?", id);
                    mvc.perform(get("/api/staff/spatial/manifest").with(authentication(auth))).andExpect(status().isForbidden());
                }
            } finally {
                jdbc.update("DELETE FROM sys_user_role WHERE user_id=?", id);
                jdbc.update("DELETE FROM sys_user WHERE id=?", id);
            }
        }
    }
}
