package com.johnny.hotel.cms;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;
import java.util.List;

public final class CmsBuilderModels {
    private CmsBuilderModels() {}

    public record Create(
            @NotBlank String slug,
            @NotBlank String locale,
            @NotBlank String title,
            String titleEn,
            String detailTitleLocale,
            @NotBlank String themeKey) {
        public Create(String slug, String locale, String title, String themeKey) {
            this(slug, locale, title, null, "zh-CN", themeKey);
        }
    }

    public record CreateDraft(
            @NotBlank String slug,
            @NotBlank String locale,
            @NotBlank String title,
            String titleEn,
            String detailTitleLocale,
            @NotBlank String themeKey,
            LocalDateTime visibleFrom,
            LocalDateTime visibleUntil,
            @NotNull List<@Valid Block> blocks) {
        public CreateDraft(
                String slug,
                String locale,
                String title,
                String themeKey,
                LocalDateTime visibleFrom,
                LocalDateTime visibleUntil,
                List<Block> blocks) {
            this(slug, locale, title, null, "zh-CN", themeKey, visibleFrom, visibleUntil, blocks);
        }
    }

    public record Save(
            @NotBlank String title,
            String titleEn,
            String detailTitleLocale,
            @NotBlank String themeKey,
            @NotNull Integer expectedVersion,
            LocalDateTime visibleFrom,
            LocalDateTime visibleUntil,
            boolean replaceLegacy,
            @NotNull List<@Valid Block> blocks) {
        public Save(
                String title,
                String themeKey,
                Integer expectedVersion,
                LocalDateTime visibleFrom,
                LocalDateTime visibleUntil,
                boolean replaceLegacy,
                List<Block> blocks) {
            this(title, null, "zh-CN", themeKey, expectedVersion, visibleFrom, visibleUntil, replaceLegacy, blocks);
        }
    }

    public record Publish(@NotNull Integer expectedVersion) {}

    public record Block(
            @NotBlank String id,
            @NotBlank String type,
            String text,
            Long mediaId,
            String alt,
            String caption,
            String fontFamily,
            String fontSize,
            String color,
            String alignment) {}

    public record Page(
            Long id,
            String slug,
            String locale,
            String status,
            String title,
            String titleEn,
            String detailTitleLocale,
            String themeKey,
            Integer version,
            LocalDateTime visibleFrom,
            LocalDateTime visibleUntil,
            LocalDateTime publishedAt,
            int legacySectionCount,
            List<Block> blocks) {}

    public record Version(
            Long id,
            Integer version,
            String title,
            String titleEn,
            String detailTitleLocale,
            String status,
            String themeKey,
            LocalDateTime visibleFrom,
            LocalDateTime visibleUntil,
            LocalDateTime publishedAt) {}

    public record StaffSummary(
            Long id,
            String slug,
            String locale,
            String title,
            String titleEn,
            String detailTitleLocale,
            String status,
            Integer version,
            boolean published,
            LocalDateTime updateTime) {}

    public record PublicSummary(
            String slug,
            String title,
            String titleEn,
            String detailTitleLocale,
            String themeKey,
            LocalDateTime publishedAt) {}

    public record PublicBlock(
            String id,
            String type,
            String text,
            String mediaUrl,
            String alt,
            String caption,
            String fontFamily,
            String fontSize,
            String color,
            String alignment) {}

    public record PublicPage(
            String slug,
            String locale,
            String title,
            String titleEn,
            String detailTitleLocale,
            String themeKey,
            Integer version,
            LocalDateTime publishedAt,
            List<PublicBlock> blocks) {}
}
