package com.johnny.hotel.spatial;

import com.johnny.hotel.common.Result;
import com.johnny.hotel.exception.BusinessException;
import com.johnny.hotel.guest.GuestAccess;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/staff/spatial")
@PreAuthorize("hasAnyRole('STAFF','MANAGER','OWNER','SUPER_ADMIN')")
@RequiredArgsConstructor
public class SpatialController {
    private final SpatialResourceService resources;
    private final SpatialBindingService bindings;
    private final GuestAccess access;

    @GetMapping("/manifest")
    public ResponseEntity<Result<SpatialManifest>> manifest(Authentication authentication) {
        access.employee((Long) authentication.getDetails());
        var snapshot = resources.load();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Result.success(snapshot == null ? null : snapshot.manifest()));
    }

    @GetMapping("/assets/{key}")
    public ResponseEntity<byte[]> asset(Authentication authentication, @PathVariable String key,
            @RequestParam String packageKey, @RequestParam String packageVersion, @RequestParam String digest) {
        access.employee((Long) authentication.getDetails());
        var snapshot = resources.load();
        if (snapshot == null) throw new BusinessException(404, "RESOURCE_NOT_FOUND", "Spatial asset unavailable");
        var manifest = snapshot.manifest();
        var asset = manifest.assets().stream().filter(item -> item.key().equals(key)).findFirst()
                .orElseThrow(() -> new BusinessException(404, "RESOURCE_NOT_FOUND", "Spatial asset unavailable"));
        if (!manifest.packageKey().equals(packageKey) || !manifest.packageVersion().equals(packageVersion)
                || !asset.sha256().equals(digest)) {
            throw new BusinessException(409, "SPATIAL_PACKAGE_MISMATCH", "Spatial package changed");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                .contentType(MediaType.parseMediaType(asset.mediaType())).body(snapshot.files().get(key));
    }

    @GetMapping("/state")
    public ResponseEntity<Result<SpatialViews.State>> state(Authentication authentication) {
        var result = bindings.readState((Long) authentication.getDetails());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Result.success(result));
    }

    @PutMapping("/bindings/{spaceKey}")
    @PreAuthorize("hasAnyRole('MANAGER','OWNER','SUPER_ADMIN')")
    public ResponseEntity<Result<SpatialViews.State>> upsertBinding(
            Authentication authentication,
            @PathVariable String spaceKey,
            @Valid @RequestBody SpatialViews.BindRequest request) {
        var result = bindings.upsertBinding((Long) authentication.getDetails(), spaceKey, request);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Result.success(result));
    }

    @PostMapping("/bindings/{spaceKey}/reverify")
    @PreAuthorize("hasAnyRole('MANAGER','OWNER','SUPER_ADMIN')")
    public ResponseEntity<Result<SpatialViews.State>> reverifyBinding(
            Authentication authentication,
            @PathVariable String spaceKey,
            @Valid @RequestBody SpatialViews.ReverifyRequest request) {
        var result = bindings.reverifyBinding((Long) authentication.getDetails(), spaceKey, request);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Result.success(result));
    }

    @DeleteMapping("/bindings/{spaceKey}")
    @PreAuthorize("hasAnyRole('MANAGER','OWNER','SUPER_ADMIN')")
    public ResponseEntity<Result<SpatialViews.State>> unbind(
            Authentication authentication,
            @PathVariable String spaceKey,
            @RequestParam String packageKey,
            @RequestParam Integer expectedVersion,
            @RequestParam(required = false) String reason) {
        var result = bindings.unbind((Long) authentication.getDetails(), spaceKey, packageKey, expectedVersion, reason);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Result.success(result));
    }

    @GetMapping("/bindings/audit")
    @PreAuthorize("hasAnyRole('MANAGER','OWNER','SUPER_ADMIN')")
    public ResponseEntity<Result<List<SpatialViews.AuditEntry>>> audit(
            Authentication authentication,
            @RequestParam(defaultValue = "50") int limit) {
        var result = bindings.recentAudit((Long) authentication.getDetails(), limit);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Result.success(result));
    }
}
