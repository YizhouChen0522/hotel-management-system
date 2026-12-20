package com.johnny.hotel.cms;

import com.johnny.hotel.exception.BusinessException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class LocalMediaStorageService implements MediaStorageService {
    private static final Map<String, Set<String>> ALLOWED = Map.of(
            "IMAGE", Set.of("jpg:image/jpeg", "jpeg:image/jpeg", "png:image/png", "webp:image/webp"),
            "VIDEO", Set.of("mp4:video/mp4", "webm:video/webm"),
            "MODEL_3D", Set.of("glb:model/gltf-binary", "gltf:model/gltf+json",
                    "glb:application/octet-stream", "gltf:application/octet-stream")
    );

    private final Path root;
    private final long maxBytes;

    public LocalMediaStorageService(
            @Value("${hotel.cms.media.local-root:./data/cms-media}") String root,
            @Value("${hotel.cms.media.max-bytes:52428800}") long maxBytes) {
        this.root = Path.of(root).toAbsolutePath().normalize();
        this.maxBytes = maxBytes;
    }

    @Override
    public Stored store(MultipartFile file, String type) {
        if (file == null || file.isEmpty() || file.getSize() > maxBytes) {
            throw new BusinessException("Invalid media size");
        }

        String filename = Optional.ofNullable(file.getOriginalFilename()).orElse("");
        if (filename.contains("..") || filename.contains("/") || filename.contains("\\")) {
            throw new BusinessException("Invalid media filename");
        }
        String extension = filename.contains(".")
                ? filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)
                : "";
        String contentType = Optional.ofNullable(file.getContentType()).orElse("").toLowerCase(Locale.ROOT);
        if (!ALLOWED.getOrDefault(type, Set.of()).contains(extension + ":" + contentType)) {
            throw new BusinessException("Unsupported media type");
        }

        String key = UUID.randomUUID() + "." + extension;
        Path target = root.resolve(key).normalize();
        if (!target.getParent().equals(root)) {
            throw new BusinessException("Invalid storage key");
        }

        boolean created = false;
        try {
            Files.createDirectories(root);
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] signature = new byte[16];
            int signatureLength = 0;
            long total = 0;

            try (InputStream input = file.getInputStream()) {
                try (OutputStream output = Files.newOutputStream(target, StandardOpenOption.CREATE_NEW)) {
                    created = true;
                    byte[] buffer = new byte[8192];
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        total += count;
                        if (total > maxBytes) {
                            throw new BusinessException("Invalid media size");
                        }
                        if (signatureLength < signature.length) {
                            int copied = Math.min(count, signature.length - signatureLength);
                            System.arraycopy(buffer, 0, signature, signatureLength, copied);
                            signatureLength += copied;
                        }
                        digest.update(buffer, 0, count);
                        output.write(buffer, 0, count);
                    }
                }
            }

            if (total == 0 || !matchesSignature(extension, signature, signatureLength)) {
                throw new BusinessException("Media content does not match its declared type");
            }
            return new Stored(key, "/api/public/site/media/" + key,
                    total, HexFormat.of().formatHex(digest.digest()));
        } catch (BusinessException exception) {
            if (created) {
                deleteFailedUpload(target);
            }
            throw exception;
        } catch (Exception exception) {
            if (created) {
                deleteFailedUpload(target);
            }
            throw new BusinessException("Media storage failed");
        }
    }

    private void deleteFailedUpload(Path target) {
        try {
            Files.deleteIfExists(target);
        } catch (Exception ignored) {
            // Preserve the original upload error.
        }
    }

    private boolean matchesSignature(String extension, byte[] bytes, int length) {
        return switch (extension) {
            case "jpg", "jpeg" -> length >= 3 && (bytes[0] & 255) == 0xff
                    && (bytes[1] & 255) == 0xd8 && (bytes[2] & 255) == 0xff;
            case "png" -> length >= 8 && (bytes[0] & 255) == 0x89
                    && bytes[1] == 0x50 && bytes[2] == 0x4e && bytes[3] == 0x47;
            case "webp" -> length >= 12 && ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP");
            case "mp4" -> length >= 8 && ascii(bytes, 4, "ftyp");
            case "webm" -> length >= 4 && (bytes[0] & 255) == 0x1a
                    && (bytes[1] & 255) == 0x45 && (bytes[2] & 255) == 0xdf
                    && (bytes[3] & 255) == 0xa3;
            case "glb" -> length >= 4 && ascii(bytes, 0, "glTF");
            case "gltf" -> length > 1 && (bytes[0] == '{' || bytes[0] == '[');
            default -> false;
        };
    }

    private boolean ascii(byte[] bytes, int offset, String value) {
        if (bytes.length < offset + value.length()) {
            return false;
        }
        for (int index = 0; index < value.length(); index++) {
            if (bytes[offset + index] != (byte) value.charAt(index)) {
                return false;
            }
        }
        return true;
    }
}
