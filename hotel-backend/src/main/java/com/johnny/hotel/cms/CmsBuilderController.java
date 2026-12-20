package com.johnny.hotel.cms;

import com.johnny.hotel.common.Result;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.pagination.PageResult;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

public class CmsBuilderController {
    @RestController
    @RequestMapping("/api/admin/cms/builder")
    @PreAuthorize("hasAnyRole('MANAGER','OWNER','SUPER_ADMIN')")
    public static class Staff {
        private final CmsBuilderService service;
        private final Path mediaRoot;

        public Staff(CmsBuilderService service,
                     @Value("${hotel.cms.media.local-root:./data/cms-media}") String mediaRoot) {
            this.service = service;
            this.mediaRoot = Path.of(mediaRoot).toAbsolutePath().normalize();
        }

        @PostMapping("/pages")
        public Result<CmsBuilderModels.Page> create(@Valid @RequestBody CmsBuilderModels.Create request) {
            return Result.success(service.create(request));
        }

        @PostMapping("/pages/draft")
        public Result<CmsBuilderModels.Page> createDraft(
                @Valid @RequestBody CmsBuilderModels.CreateDraft request) {
            return Result.success(service.createDraft(request));
        }

        @GetMapping("/pages")
        public Result<PageResult<CmsBuilderModels.StaffSummary>> pages(
                @RequestParam(required = false) String query,
                @RequestParam(required = false) Integer page,
                @RequestParam(required = false) Integer pageSize) {
            return Result.success(service.staffPages(query, page, pageSize));
        }

        @GetMapping("/pages/{id}")
        public Result<CmsBuilderModels.Page> detail(@PathVariable Long id) {
            return Result.success(service.detail(id));
        }

        @GetMapping("/pages/{id}/versions")
        public Result<List<CmsBuilderModels.Version>> versions(@PathVariable Long id) {
            return Result.success(service.versions(id));
        }

        @PutMapping("/pages/{id}/draft")
        public Result<CmsBuilderModels.Page> save(@PathVariable Long id,
                @Valid @RequestBody CmsBuilderModels.Save request) {
            return Result.success(service.save(id, request));
        }

        @PostMapping("/pages/{id}/publish")
        public Result<CmsBuilderModels.Page> publish(@PathVariable Long id,
                @Valid @RequestBody CmsBuilderModels.Publish request) {
            return Result.success(service.publish(id, request));
        }

        @PostMapping("/pages/{id}/unpublish")
        public Result<Void> unpublish(@PathVariable Long id) {
            service.unpublish(id);
            return Result.success();
        }

        @GetMapping("/media/{id}/preview")
        public ResponseEntity<Resource> previewMedia(@PathVariable Long id) {
            var media = service.previewMedia(id);
            Path file = mediaRoot.resolve(media.getStorageKey()).normalize();
            if (!file.getParent().equals(mediaRoot) || !Files.isRegularFile(file)) {
                throw new BusinessException(404, "Media not found");
            }
            return ResponseEntity.ok().contentType(MediaType.parseMediaType(media.getContentType()))
                    .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                    .header("X-Content-Type-Options", "nosniff")
                    .body(new FileSystemResource(file));
        }
    }

    @RestController
    @RequestMapping("/api/public/site/dynamic")
    @RequiredArgsConstructor
    public static class Public {
        private final CmsBuilderService service;

        @GetMapping
        public Result<List<CmsBuilderModels.PublicSummary>> pages(
                @RequestParam(defaultValue = "zh-CN") String locale) {
            return Result.success(service.publicList(locale));
        }

        @GetMapping("/{slug}")
        public Result<CmsBuilderModels.PublicPage> page(@PathVariable String slug,
                @RequestParam(defaultValue = "zh-CN") String locale) {
            return Result.success(service.publicPage(slug, locale));
        }
    }
}
