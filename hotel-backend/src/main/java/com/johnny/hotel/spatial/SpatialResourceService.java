package com.johnny.hotel.spatial;

import com.johnny.hotel.exception.BusinessException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.MessageDigest;
import java.util.*;

@Service
public class SpatialResourceService {
    private final boolean enabled;
    private final String root;
    private final String activePackage;
    private final ObjectMapper json;
    private final SpatialValidator validator;
    private volatile CachedSnapshot cache;

    public SpatialResourceService(@Value("${hotel.spatial.enabled:false}") boolean enabled,
            @Value("${hotel.spatial.packs-root:}") String root,
            @Value("${hotel.spatial.active-package:}") String activePackage, ObjectMapper json) {
        this.enabled = enabled;
        this.root = root;
        this.activePackage = activePackage;
        this.json = json;
        this.validator = new SpatialValidator(json);
    }

    public record Snapshot(SpatialManifest manifest, Map<String, byte[]> files) {}
    private record FileStamp(Path realPath, long size, long lastModifiedMillis) {}
    private record CachedSnapshot(Path packRealPath, Map<String, FileStamp> stamps, Snapshot snapshot) {}

    public Snapshot load() {
        if (!enabled || root.isBlank() || activePackage.isBlank()) return null;
        try {
            require(activePackage.matches("[a-zA-Z0-9_-]{1,80}"));
            Path base = Path.of(root).toRealPath();
            Path pack = base.resolve(activePackage).toRealPath();
            require(pack.startsWith(base) && !pack.equals(base));

            CachedSnapshot existing = this.cache;
            if (existing != null && matchesCache(existing, pack)) {
                return existing.snapshot();
            }

            synchronized (this) {
                existing = this.cache;
                if (existing != null && matchesCache(existing, pack)) {
                    return existing.snapshot();
                }

                Map<String, FileStamp> stamps = new LinkedHashMap<>();
                byte[] manifestBytes = read(pack, "manifest.json", 262144, stamps);
                SpatialManifest manifest = json.readerFor(SpatialManifest.class)
                        .with(tools.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                        .readValue(manifestBytes);
                require(activePackage.equals(manifest.packageKey()));
                validator.manifest(manifest);
                Map<String, byte[]> files = new HashMap<>();
                long total = 0;
                for (var asset : manifest.assets()) {
                    byte[] bytes = read(pack, asset.path(),
                            asset.mediaType().equals("image/svg+xml") ? 524288 : 20971520, stamps);
                    total += bytes.length;
                    require(total <= 33554432);
                    require(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes))
                            .equals(asset.sha256()));
                    files.put(asset.key(), bytes);
                }
                validator.contents(manifest, files);
                Snapshot loaded = new Snapshot(manifest, Map.copyOf(files));
                this.cache = new CachedSnapshot(pack, Map.copyOf(stamps), loaded);
                return loaded;
            }
        } catch (Exception failure) {
            throw new BusinessException(503, "SPATIAL_INVALID_PACKAGE", "Spatial package unavailable or invalid");
        }
    }

    private boolean matchesCache(CachedSnapshot cached, Path pack) {
        if (!cached.packRealPath().equals(pack)) return false;
        try {
            for (var entry : cached.stamps().entrySet()) {
                Path currentReal = pack.resolve(entry.getKey()).toRealPath();
                if (!currentReal.equals(entry.getValue().realPath()) || !currentReal.startsWith(pack)) return false;
                BasicFileAttributes attrs = Files.readAttributes(currentReal, BasicFileAttributes.class);
                if (!attrs.isRegularFile()
                        || attrs.size() != entry.getValue().size()
                        || attrs.lastModifiedTime().toMillis() != entry.getValue().lastModifiedMillis()) {
                    return false;
                }
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private byte[] read(Path root, String relative, int limit, Map<String, FileStamp> stamps) throws Exception {
        require(relative != null && relative.matches("[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*\\.(json|glb|svg)"));
        Path path = root.resolve(relative).toRealPath();
        require(path.startsWith(root) && Files.isRegularFile(path));
        BasicFileAttributes attrs = Files.readAttributes(path, BasicFileAttributes.class);
        require(attrs.size() <= limit);
        try (var input = Files.newInputStream(path)) {
            byte[] bytes = input.readNBytes(limit + 1);
            require(bytes.length <= limit);
            stamps.put(relative, new FileStamp(path, attrs.size(), attrs.lastModifiedTime().toMillis()));
            return bytes;
        }
    }

    static void require(boolean valid) {
        if (!valid) throw new IllegalArgumentException("Invalid spatial resource");
    }
}
