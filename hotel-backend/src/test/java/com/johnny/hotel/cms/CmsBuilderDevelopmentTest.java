package com.johnny.hotel.cms;

import com.johnny.hotel.HotelBackendApplication;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.support.IsolatedWalletDatabase;
import com.johnny.hotel.support.WalletDevelopmentGuard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = HotelBackendApplication.class,
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"spring.cache.type=none", "logging.level.org.springframework=WARN",
                "hotel.wallet.isolated.fixture=true",
                "hotel.cms.media.local-root=./target/cms-builder-test-media"})
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@EnabledIfSystemProperty(named = "hotel.wallet.dev.tests", matches = "true")
class CmsBuilderDevelopmentTest {
    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        var settings = WalletDevelopmentGuard.settings();
        registry.add("spring.datasource.url", IsolatedWalletDatabase::url);
        registry.add("spring.datasource.username", () -> settings.get("DB_USERNAME"));
        registry.add("spring.datasource.password", () -> settings.get("DB_PASSWORD"));
        registry.add("spring.data.redis.password", () -> settings.get("REDIS_PASSWORD"));
    }

    @Autowired private CmsBuilderService builder;
    @Autowired private CmsService legacy;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private MockMvc mvc;
    @Autowired private Clock clock;
    private Long manager;

    @BeforeAll
    void createManager() {
        String latestVersion = jdbc.queryForObject(
                "SELECT version FROM flyway_schema_history WHERE success=1 ORDER BY installed_rank DESC LIMIT 1",
                String.class);
        org.junit.jupiter.api.Assertions.assertNotNull(latestVersion);
        assertTrue(Integer.parseInt(latestVersion) >= 67, "Expected Flyway version >= 67, got " + latestVersion);
        String username = "cmsbuilder" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        jdbc.update("INSERT INTO sys_user(username,password,real_name,email,status) VALUES(?,?,'CMS Builder Test',?,1)",
                username, "invalid", username + "@test.invalid");
        manager = jdbc.queryForObject("SELECT id FROM sys_user WHERE username=?", Long.class, username);
        jdbc.update("INSERT INTO sys_user_role(user_id,role_id) SELECT ?,id FROM sys_role WHERE role_code='MANAGER'", manager);
    }

    private UsernamePasswordAuthenticationToken auth(String role) {
        var token = new UsernamePasswordAuthenticationToken("cms-builder-test", null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role),
                        new SimpleGrantedAuthority("SURFACE_" +
                                ("CUSTOMER".equals(role) ? "CUSTOMER_PUBLIC" : "PMS_INTERNAL"))));
        token.setDetails(manager);
        return token;
    }

    @Test
    void staffPageListAndCombinedDraftCreation() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(auth("MANAGER"));
        String slug = "cms-list-" + UUID.randomUUID().toString().substring(0, 8);
        var block = new CmsBuilderModels.Block("builder-list", "TEXT", "列表正文", null,
                null, null, "SANS", "NORMAL", "DEFAULT", "LEFT");
        var draft = builder.createDraft(new CmsBuilderModels.CreateDraft(
                slug, "zh-CN", "列表标题", "SPRING", null, null, List.of(block)));
        var listed = builder.staffPages(slug, 1, 20).getItems();
        assertEquals(1, listed.size());
        assertEquals("列表标题", listed.get(0).title());
        assertEquals("DRAFT", listed.get(0).status());
        assertEquals(draft.version(), listed.get(0).version());
        assertEquals(false, listed.get(0).published());

        String invalidSlug = slug + "-invalid";
        var invalidBlock = new CmsBuilderModels.Block("invalid", "TEXT", "无效", null,
                null, null, "SANS", "NORMAL", "DEFAULT", "LEFT");
        assertThrows(BusinessException.class, () -> builder.createDraft(
                new CmsBuilderModels.CreateDraft(invalidSlug, "zh-CN", "无效草稿", "SPRING",
                        null, null, List.of(invalidBlock))));
        assertEquals(0, jdbc.queryForObject(
                "SELECT COUNT(*) FROM site_page WHERE slug=?", Integer.class, invalidSlug));

        mvc.perform(get("/api/admin/cms/builder/pages")
                .with(authentication(auth("HR_ADMIN")))).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/cms/builder/pages")
                .with(authentication(auth("CUSTOMER")))).andExpect(status().isForbidden());
        SecurityContextHolder.clearContext();
    }

    @Test
    void builderDraftScheduleVersionAndAuthorization() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(auth("MANAGER"));
        String slug = "cms-uat-" + UUID.randomUUID().toString().substring(0, 8);
        var page = builder.create(new CmsBuilderModels.Create(slug, "zh-CN", "活动一", "SPRING"));
        assertEquals("DRAFT", page.status());
        assertThrows(BusinessException.class, () -> builder.create(
                new CmsBuilderModels.Create(slug, "zh-CN", "重复", "BUSINESS")));
        assertThrows(BusinessException.class, () -> builder.publicPage(slug, "zh-CN"));

        var block = new CmsBuilderModels.Block("builder-intro", "TEXT", "活动正文", null,
                null, null, "SANS", "NORMAL", "DEFAULT", "LEFT");
        page = builder.save(page.id(), new CmsBuilderModels.Save("活动一", "SPRING", page.version(),
                null, null, false, List.of(block)));
        Long pageId = page.id();
        assertThrows(BusinessException.class, () -> legacy.publish(pageId));
        page = builder.publish(page.id(), new CmsBuilderModels.Publish(page.version()));
        assertEquals("活动正文", builder.publicPage(slug, "zh-CN").blocks().get(0).text());

        var later = LocalDateTime.now(clock).plusDays(1);
        var draft = builder.save(page.id(), new CmsBuilderModels.Save("活动二", "NEW_YEAR",
                page.version(), later, null, false, List.of(block)));
        assertEquals("活动一", builder.publicPage(slug, "zh-CN").title());
        assertThrows(BusinessException.class, () -> builder.publish(draft.id(),
                new CmsBuilderModels.Publish(draft.version() - 1)));
        builder.publish(draft.id(), new CmsBuilderModels.Publish(draft.version()));
        assertEquals("活动一", builder.publicPage(slug, "zh-CN").title());
        assertTrue(builder.versions(page.id()).stream().filter(v -> "PUBLISHED".equals(v.status())).count() >= 2);

        var expired = builder.save(page.id(), new CmsBuilderModels.Save("已下线", "BUSINESS",
                draft.version(), null, LocalDateTime.now(clock).minusMinutes(1),
                false, List.of(block)));
        builder.publish(expired.id(), new CmsBuilderModels.Publish(expired.version()));
        assertThrows(BusinessException.class, () -> builder.publicPage(slug, "zh-CN"));
        assertTrue(builder.publicList("zh-CN").stream().noneMatch(item -> slug.equals(item.slug())));

        mvc.perform(get("/api/admin/cms/builder/pages/{id}", page.id())
                .with(authentication(auth("HR_ADMIN")))).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/cms/builder/pages/{id}", page.id())
                .with(authentication(auth("CUSTOMER")))).andExpect(status().isForbidden());
        SecurityContextHolder.clearContext();
        mvc.perform(get("/api/admin/cms/builder/pages/{id}", page.id()).with(anonymous()))
                .andExpect(status().isUnauthorized());
        SecurityContextHolder.getContext().setAuthentication(auth("MANAGER"));
        builder.unpublish(page.id());
        assertThrows(BusinessException.class, () -> builder.publicPage(slug, "zh-CN"));
        SecurityContextHolder.clearContext();
    }

    @Test
    void publishedVideoSupportsByteRanges() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(auth("MANAGER"));
        byte[] video = {(byte) 0x1a, 0x45, (byte) 0xdf, (byte) 0xa3,
                1, 2, 3, 4, 5, 6, 7, 8};
        var media = legacy.upload("VIDEO", new MockMultipartFile(
                "file", "range-test.webm", "video/webm", video));
        String slug = "cms-range-" + UUID.randomUUID().toString().substring(0, 8);
        var page = builder.create(new CmsBuilderModels.Create(slug, "zh-CN", "Range test", "BUSINESS"));
        var block = new CmsBuilderModels.Block("builder-video", "VIDEO", null,
                media.getId(), null, null, "SANS", "NORMAL", "DEFAULT", "LEFT");
        page = builder.save(page.id(), new CmsBuilderModels.Save("Range test", "BUSINESS",
                page.version(), null, null, false, List.of(block)));
        builder.publish(page.id(), new CmsBuilderModels.Publish(page.version()));
        SecurityContextHolder.clearContext();

        mvc.perform(get("/api/public/site/media/{key}", media.getStorageKey())
                        .header("Range", "bytes=0-3"))
                .andExpect(status().isPartialContent())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .header().string("Content-Range", "bytes 0-3/12"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .content().bytes(new byte[]{(byte) 0x1a, 0x45, (byte) 0xdf, (byte) 0xa3}));
    }
}
