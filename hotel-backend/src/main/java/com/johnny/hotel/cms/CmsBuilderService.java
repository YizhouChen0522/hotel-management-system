package com.johnny.hotel.cms;

import com.johnny.hotel.cms.CmsBuilderModels.Block;
import com.johnny.hotel.cms.CmsBuilderModels.PublicBlock;
import com.johnny.hotel.cms.CmsModels.Media;
import com.johnny.hotel.cms.CmsModels.Page;
import com.johnny.hotel.cms.CmsModels.PageVersion;
import com.johnny.hotel.cms.CmsModels.Section;
import com.johnny.hotel.config.CacheConfig;
import com.johnny.hotel.entity.SysAuditLog;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.mapper.SysAuditLogMapper;
import com.johnny.hotel.pagination.PageResult;
import com.johnny.hotel.pagination.PaginationSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CmsBuilderService {
    private static final Set<String> THEMES = Set.of("BUSINESS", "SPRING", "NEW_YEAR");
    private static final Set<String> TYPES = Set.of("TEXT", "IMAGE", "VIDEO");
    private static final Set<String> FONTS = Set.of("SANS", "SERIF");
    private static final Set<String> SIZES = Set.of("SMALL", "NORMAL", "LARGE", "HERO");
    private static final Set<String> COLORS = Set.of("DEFAULT", "MUTED", "ACCENT");
    private static final Set<String> ALIGNMENTS = Set.of("LEFT", "CENTER", "RIGHT");

    private final CmsMapper db;
    private final CmsAccess access;
    private final SysAuditLogMapper audits;
    private final Clock clock;
    private final ObjectMapper json;
    private final PaginationSupport pages;

    @Transactional
    public CmsBuilderModels.Page createDraft(CmsBuilderModels.CreateDraft request) {
        CmsBuilderModels.Page created = create(new CmsBuilderModels.Create(
                request.slug(), request.locale(), request.title(),
                request.titleEn(), request.detailTitleLocale(), request.themeKey()));
        return save(created.id(), new CmsBuilderModels.Save(
                request.title(), request.titleEn(), request.detailTitleLocale(), request.themeKey(), created.version(),
                request.visibleFrom(), request.visibleUntil(), false, request.blocks()));
    }

    public PageResult<CmsBuilderModels.StaffSummary> staffPages(String query, Integer page, Integer pageSize) {
        access.writer();
        String search = query == null || query.isBlank() ? null : query.trim();
        var window = pages.window(page, pageSize, true);
        var items = db.builderPages(search, window.offset(), window.pageSize()).stream()
                .map(row -> new CmsBuilderModels.StaffSummary(
                        ((Number) row.get("id")).longValue(),
                        (String) row.get("slug"),
                        (String) row.get("locale"),
                        (String) row.get("title"),
                        (String) row.get("title_en"),
                        detailTitleLocaleOrDefault((String) row.get("detail_title_locale")),
                        (String) row.get("status"),
                        ((Number) row.get("version_no")).intValue(),
                        ((Number) row.get("published")).intValue() != 0,
                        (LocalDateTime) row.get("update_time")))
                .toList();
        return pages.result(window, items, db.builderPageCount(search));
    }

    @Transactional
    public CmsBuilderModels.Page create(CmsBuilderModels.Create request) {
        Long actor = access.writer();
        String slug = request.slug().trim().toLowerCase(Locale.ROOT);
        require(slug.matches("[a-z0-9][a-z0-9-]{0,119}"), "Invalid page slug");
        require(Set.of("zh-CN", "en").contains(request.locale()), "Unsupported locale");
        theme(request.themeKey());
        String title = title(request.title());
        String titleEn = optionalTitle(request.titleEn());
        String detailTitleLocale = detailTitleLocale(request.detailTitleLocale());
        Page page = Page.builder().slug(slug).locale(request.locale()).createdBy(actor).build();
        try {
            require(db.insertPage(page) == 1, "Page creation failed");
        } catch (DuplicateKeyException exception) {
            throw new BusinessException(409, "Slug already exists. Open the existing page to edit and publish a new version.");
        }
        PageVersion draft = PageVersion.builder().pageId(page.getId()).versionNo(1)
                .status("DRAFT").title(title).titleEn(titleEn).detailTitleLocale(detailTitleLocale)
                .themeKey(request.themeKey())
                .createdBy(actor).updatedBy(actor).build();
        require(db.insertBuilderVersion(draft) == 1, "Draft creation failed");
        audit(actor, "CMS_PAGE_CREATED", page.getId(), draft.getVersionNo());
        return view(page, draft);
    }

    public CmsBuilderModels.Page detail(Long id) {
        access.writer();
        Page page = db.page(id);
        require(page != null, "Page not found");
        PageVersion version = current(page.getId());
        require(version != null, "Page version not found");
        return view(page, version);
    }

    public List<CmsBuilderModels.Version> versions(Long id) {
        access.writer();
        require(db.page(id) != null, "Page not found");
        return db.versions(id).stream().map(version -> new CmsBuilderModels.Version(
                version.getId(), version.getVersionNo(), version.getTitle(),
                version.getTitleEn(), detailTitleLocaleOrDefault(version.getDetailTitleLocale()),
                version.getStatus(), themeOrDefault(version.getThemeKey()), version.getVisibleFrom(),
                version.getVisibleUntil(), version.getPublishedAt())).toList();
    }

    @Transactional
    public CmsBuilderModels.Page save(Long id, CmsBuilderModels.Save request) {
        Long actor = access.writer();
        Page page = db.lockPage(id);
        require(page != null, "Page not found");
        PageVersion current = current(id);
        require(current != null, "Page version not found");
        conflict(current.getVersionNo().equals(request.expectedVersion()), "Page changed. Reload before saving.");
        String title = title(request.title());
        String titleEn = optionalTitle(request.titleEn());
        String detailTitleLocale = detailTitleLocale(request.detailTitleLocale());
        theme(request.themeKey());
        require(request.visibleFrom() == null || request.visibleUntil() == null
                || request.visibleFrom().isBefore(request.visibleUntil()), "End time must be after start time");
        require(request.blocks().size() <= 100, "Page has too many blocks");

        List<Section> previous = db.sections(current.getId());
        long legacyCount = previous.stream().filter(section -> !isBuilderSection(section)).count();
        require(legacyCount == 0 || request.replaceLegacy(),
                "Legacy content exists. Confirm replacement before saving the builder page.");
        validateBlocks(request.blocks());

        PageVersion draft = db.draft(id);
        if (draft == null) {
            draft = PageVersion.builder().pageId(id).versionNo(db.maxVersion(id) + 1)
                    .status("DRAFT").title(title).titleEn(titleEn).detailTitleLocale(detailTitleLocale)
                    .themeKey(request.themeKey())
                    .visibleFrom(request.visibleFrom()).visibleUntil(request.visibleUntil())
                    .createdBy(actor).updatedBy(actor).build();
            require(db.insertBuilderVersion(draft) == 1, "Draft creation failed");
        } else {
            draft.setTitle(title);
            draft.setTitleEn(titleEn);
            draft.setDetailTitleLocale(detailTitleLocale);
            draft.setThemeKey(request.themeKey());
            draft.setVisibleFrom(request.visibleFrom());
            draft.setVisibleUntil(request.visibleUntil());
            draft.setUpdatedBy(actor);
            conflict(db.updateBuilderDraft(draft) == 1, "Draft changed concurrently");
            draft = db.draft(id);
            db.clearSections(draft.getId());
        }
        int order = 0;
        for (Block block : request.blocks()) {
            Section section = Section.builder().pageVersionId(draft.getId())
                    .sectionKey(block.id()).sectionType(block.type()).sortOrder(order++)
                    .payload(json.writeValueAsString(block)).visibility("PUBLIC")
                    .status("ACTIVE").build();
            require(db.insertSection(section) == 1, "Block save failed");
        }
        audit(actor, "CMS_DRAFT_SAVED", id, draft.getVersionNo());
        return view(page, draft);
    }

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = CacheConfig.CMS_BUILDER_PUBLIC_LIST, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.CMS_BUILDER_PUBLIC_PAGE, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.CMS_PUBLIC_PAGE, allEntries = true)
    })
    public CmsBuilderModels.Page publish(Long id, CmsBuilderModels.Publish request) {
        Long actor = access.writer();
        Page page = db.lockPage(id);
        require(page != null, "Page not found");
        PageVersion draft = db.draft(id);
        require(draft != null, "Save a draft before publishing");
        conflict(draft.getVersionNo().equals(request.expectedVersion()), "Draft changed. Reload before publishing.");
        List<Section> sections = db.sections(draft.getId());
        require(sections.stream().allMatch(this::isBuilderSection),
                "Convert legacy sections before publishing through the builder");
        validateBlocks(sections.stream().map(this::readBlock).toList());
        require(db.publishBuilder(draft.getId(), draft.getVersionNo(), actor, now()) == 1,
                "Publish changed concurrently");
        audit(actor, "CMS_PAGE_PUBLISHED", id, draft.getVersionNo());
        return view(page, db.latest(id));
    }

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = CacheConfig.CMS_BUILDER_PUBLIC_LIST, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.CMS_BUILDER_PUBLIC_PAGE, allEntries = true),
            @CacheEvict(cacheNames = CacheConfig.CMS_PUBLIC_PAGE, allEntries = true)
    })
    public void unpublish(Long id) {
        Long actor = access.writer();
        require(db.lockPage(id) != null, "Page not found");
        require(db.archivePublished(id, actor) > 0, "No published version to unpublish");
        audit(actor, "CMS_PAGE_UNPUBLISHED", id, 0);
    }

    @Cacheable(
            cacheNames = CacheConfig.CMS_BUILDER_PUBLIC_LIST,
            key = "#locale == null ? 'zh-CN' : #locale",
            condition = "!T(org.springframework.transaction.support.TransactionSynchronizationManager).isActualTransactionActive()"
    )
    public List<CmsBuilderModels.PublicSummary> publicList(String locale) {
        String selected = supportedLocale(locale);
        LocalDateTime instant = now();
        List<CmsBuilderModels.PublicSummary> pages = new ArrayList<>(db.activePages(selected, instant).stream().map(row -> new CmsBuilderModels.PublicSummary(
                (String) row.get("slug"), (String) row.get("title"),
                (String) row.get("title_en"), detailTitleLocaleOrDefault((String) row.get("detail_title_locale")),
                themeOrDefault((String) row.get("theme_key")), (LocalDateTime) row.get("published_at")))
                .toList());
        for (Map<String, Object> row : db.legacyActivePages(selected, instant)) {
            String slug = (String) row.get("slug");
            if (pages.stream().noneMatch(page -> page.slug().equals(slug))) {
                pages.add(new CmsBuilderModels.PublicSummary(slug, (String) row.get("title"),
                        (String) row.get("title_en"), detailTitleLocaleOrDefault((String) row.get("detail_title_locale")),
                        "BUSINESS", (LocalDateTime) row.get("published_at")));
            }
        }
        return pages;
    }

    @Cacheable(
            cacheNames = CacheConfig.CMS_BUILDER_PUBLIC_PAGE,
            key = "#slug + ':' + (#locale == null ? 'zh-CN' : #locale)",
            condition = "!T(org.springframework.transaction.support.TransactionSynchronizationManager).isActualTransactionActive()"
    )
    public CmsBuilderModels.PublicPage publicPage(String slug, String locale) {
        String selected = supportedLocale(locale);
        LocalDateTime instant = now();
        Page page = db.pageBySlug(slug, selected);
        if (page == null && !selected.equals("zh-CN")) page = db.pageBySlug(slug, "zh-CN");
        if (page == null) throw new BusinessException(404, "Page not found");
        PageVersion version = db.activeVersion(page.getId(), instant);
        if (version == null || version.getVisibleUntil() != null
                && !version.getVisibleUntil().isAfter(instant)) {
            throw new BusinessException(404, "Page not found");
        }
        List<PublicBlock> blocks = new ArrayList<>();
        for (Section section : db.sections(version.getId())) {
            if (!isBuilderSection(section) || !"PUBLIC".equals(section.getVisibility())) continue;
            Block block = readBlock(section);
            String mediaUrl = null;
            if (block.mediaId() != null) {
                Media media = db.media(block.mediaId());
                if (media != null && "ACTIVE".equals(media.getStatus())) mediaUrl = media.getPublicUrl();
            }
            blocks.add(new PublicBlock(block.id(), block.type(), block.text(), mediaUrl,
                    block.alt(), block.caption(), block.fontFamily(), block.fontSize(),
                    block.color(), block.alignment()));
        }
        return new CmsBuilderModels.PublicPage(page.getSlug(), page.getLocale(), version.getTitle(),
                version.getTitleEn(), detailTitleLocaleOrDefault(version.getDetailTitleLocale()),
                themeOrDefault(version.getThemeKey()), version.getVersionNo(),
                version.getPublishedAt(), blocks);
    }

    public Media previewMedia(Long id) {
        access.writer();
        Media media = db.media(id);
        require(media != null && "ACTIVE".equals(media.getStatus()), "Media not found");
        return media;
    }

    private CmsBuilderModels.Page view(Page page, PageVersion version) {
        List<Block> blocks = new ArrayList<>();
        int legacy = 0;
        for (Section section : db.sections(version.getId())) {
            if (isBuilderSection(section)) blocks.add(readBlock(section));
            else legacy++;
        }
        return new CmsBuilderModels.Page(page.getId(), page.getSlug(), page.getLocale(),
                version.getStatus(), version.getTitle(), version.getTitleEn(),
                detailTitleLocaleOrDefault(version.getDetailTitleLocale()), themeOrDefault(version.getThemeKey()),
                version.getVersionNo(), version.getVisibleFrom(), version.getVisibleUntil(),
                version.getPublishedAt(), legacy, blocks);
    }

    private PageVersion current(Long id) {
        PageVersion draft = db.draft(id);
        return draft != null ? draft : db.latest(id);
    }

    private boolean isBuilderSection(Section section) {
        if (!TYPES.contains(section.getSectionType())) return false;
        try {
            return section.getSectionKey().startsWith("builder-")
                    && json.readTree(section.getPayload()).path("id").isTextual();
        } catch (Exception ignored) {
            return false;
        }
    }

    private Block readBlock(Section section) {
        try {
            return json.readValue(section.getPayload(), Block.class);
        } catch (Exception exception) {
            throw new BusinessException("Invalid builder block");
        }
    }

    private void validateBlocks(List<Block> blocks) {
        Set<String> keys = new HashSet<>();
        for (Block block : blocks) {
            require(block.id() != null && block.id().matches("builder-[A-Za-z0-9_-]{1,72}")
                    && keys.add(block.id()), "Invalid or duplicate block ID");
            require(TYPES.contains(block.type()), "Unsupported block type");
            require(FONTS.contains(block.fontFamily()) && SIZES.contains(block.fontSize())
                    && COLORS.contains(block.color()) && ALIGNMENTS.contains(block.alignment()),
                    "Unsupported block formatting");
            if ("TEXT".equals(block.type())) {
                require(block.text() != null && block.text().length() <= 12000,
                        "Text block is too long");
                require(block.mediaId() == null, "Text block cannot contain media");
            } else {
                require(block.mediaId() != null, "Image or video is required");
                Media media = db.media(block.mediaId());
                require(media != null && "ACTIVE".equals(media.getStatus())
                        && block.type().equals(media.getAssetType()), "Active compatible media required");
                require(block.alt() == null || block.alt().length() <= 300, "Alt text is too long");
                require(block.caption() == null || block.caption().length() <= 1000,
                        "Caption is too long");
            }
        }
    }

    private String title(String value) {
        String title = value.trim();
        require(!title.isEmpty() && title.length() <= 200, "Title must contain 1–200 characters");
        return title;
    }

    private String optionalTitle(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        if (trimmed.isEmpty()) return null;
        require(trimmed.length() <= 200, "English title must be at most 200 characters");
        return trimmed;
    }

    private String detailTitleLocale(String value) {
        if (value == null || value.isBlank()) return "zh-CN";
        String trimmed = value.trim();
        require(Set.of("zh-CN", "en").contains(trimmed), "Unsupported detail title locale");
        return trimmed;
    }

    private String detailTitleLocaleOrDefault(String value) {
        return Set.of("zh-CN", "en").contains(value) ? value : "zh-CN";
    }

    private void theme(String key) {
        require(THEMES.contains(key), "Unsupported theme");
    }

    private String themeOrDefault(String key) {
        return THEMES.contains(key) ? key : "BUSINESS";
    }

    private String supportedLocale(String locale) {
        return Set.of("zh-CN", "en").contains(locale) ? locale : "zh-CN";
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    private void require(boolean condition, String message) {
        if (!condition) throw new BusinessException(message);
    }

    private void conflict(boolean condition, String message) {
        if (!condition) throw new BusinessException(409, message);
    }

    private void audit(Long actor, String action, Long page, Integer version) {
        require(audits.insert(SysAuditLog.builder().operatorId(actor).action(action)
                .detail("Page " + page + " version " + version).build()) == 1, "CMS audit failed");
    }
}
