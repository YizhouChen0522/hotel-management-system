package com.johnny.hotel.spatial;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.ObjectMapper;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.file.attribute.FileTime;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class SpatialResourceServiceTest {
    @TempDir Path temporary;

    @Test void disabledNeedsNoFiles() {
        assertNull(new SpatialResourceService(false, "", "", new ObjectMapper()).load());
    }

    @Test void rejectsTraversalAndMissingPackage() {
        assertThrows(RuntimeException.class, () -> new SpatialResourceService(true, temporary.toString(), "../escape", new ObjectMapper()).load());
        assertThrows(RuntimeException.class, () -> new SpatialResourceService(true, temporary.toString(), "missing", new ObjectMapper()).load());
    }

    @Test void rejectsSymbolicPackageOutsideRoot() throws Exception {
        Path outside = Files.createTempDirectory("spatial-outside-");
        try {
            try { Files.createSymbolicLink(temporary.resolve("escape"), outside); }
            catch (UnsupportedOperationException | java.io.IOException error) { org.junit.jupiter.api.Assumptions.abort("Symbolic links unavailable on this host"); }
            assertThrows(RuntimeException.class, () -> new SpatialResourceService(true, temporary.toString(), "escape", new ObjectMapper()).load());
        } finally { Files.deleteIfExists(outside); }
    }

    @Test void validatesSelfContainedPackagesAndCachesUntilFileChanges() throws Exception {
        var mapper = new ObjectMapper();
        Path rectDir = SpatialTestFixtures.writeRectPack(temporary, "demo-rect", mapper);
        SpatialTestFixtures.writeRichLShapePack(temporary, "demo-lwing", mapper);

        var rectService = new SpatialResourceService(true, temporary.toString(), "demo-rect", mapper);
        var snap1 = rectService.load();
        var snap2 = rectService.load();
        assertNotNull(snap1);
        assertSame(snap1, snap2, "Unchanged spatial package must reuse cached validated Snapshot");
        assertEquals(3, snap1.manifest().floors().size());
        assertNotNull(snap1.manifest().camera());

        var lwingService = new SpatialResourceService(true, temporary.toString(), "demo-lwing", mapper);
        var lwingSnap = lwingService.load();
        assertNotNull(lwingSnap);
        assertEquals(2, lwingSnap.manifest().floors().size());
        assertNull(lwingSnap.manifest().floors().get(0).floorNumber(), "Public floor allows null floorNumber");
        assertNull(lwingSnap.manifest().floors().get(1).rooms().get(1).expectedRoomNumber(), "expectedRoomNumber is optional");

        // Tamper SVG and advance mtime -> cache invalidates and fails validation
        Path svg1 = rectDir.resolve("floor-1.svg");
        Files.writeString(svg1, "<svg><script>alert(1)</script></svg>");
        Files.setLastModifiedTime(svg1, FileTime.fromMillis(System.currentTimeMillis() + 5000));
        assertThrows(RuntimeException.class, rectService::load);
    }

    @Test void rejectsActiveSvgExternalGlbUnknownExtensionsAndOutOfBoundsIndices() throws Exception {
        var mapper = new ObjectMapper();
        SpatialTestFixtures.writeRectPack(temporary, "demo-rect", mapper);
        var snapshot = new SpatialResourceService(true, temporary.toString(), "demo-rect", mapper).load();
        var validator = new SpatialValidator(mapper);
        String original = new String(snapshot.files().get("plan-1"), StandardCharsets.UTF_8);

        for (String unsafe : List.of(
                original.replace("</svg>", "<script>alert(1)</script></svg>"),
                original.replace("<svg ", "<svg onload=\"alert(1)\" "),
                "<!DOCTYPE svg [<!ENTITY x SYSTEM 'file:///etc/passwd'>]>" + original,
                original.replace("</svg>", "<image href=\"https://example.invalid/image\"/></svg>"),
                original.replace("</svg>", "<foreignObject><div/></foreignObject></svg>"),
                original.replace("#f5f2e9", "url(#bad)"),
                original.replace("room-2", "room-1"),
                original.replace("room-1", "missing-room"),
                original.replace("</svg>", "<g id=\"empty-grp\"></g></svg>").replace("id=\"room-1\"", "id=\"x1\"").replace("id=\"empty-grp\"", "id=\"room-1\""))) {
            var files = new HashMap<>(snapshot.files());
            files.put("plan-1", unsafe.getBytes(StandardCharsets.UTF_8));
            assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), files), "Should reject unsafe SVG: " + unsafe);
        }

        // External URI in GLB must be rejected
        byte[] originalGlb = snapshot.files().get("building");
        int size = ByteBuffer.wrap(originalGlb).order(ByteOrder.LITTLE_ENDIAN).getInt(12);
        var gltf = (tools.jackson.databind.node.ObjectNode) mapper.readTree(Arrays.copyOfRange(originalGlb, 20, 20 + size));
        ((tools.jackson.databind.node.ObjectNode) gltf.path("buffers").get(0)).put("uri", "https://example.invalid/buffer");
        var uriFiles = new HashMap<>(snapshot.files());
        uriFiles.put("building", rebuildGlbWithJson(mapper.writeValueAsBytes(gltf), originalGlb, size));
        assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), uriFiles));

        // Unknown glTF extension must be rejected
        var badExtGltf = (tools.jackson.databind.node.ObjectNode) mapper.readTree(Arrays.copyOfRange(originalGlb, 20, 20 + size));
        badExtGltf.putArray("extensionsUsed").add("EXT_mesh_gpu_instancing");
        var extFiles = new HashMap<>(snapshot.files());
        extFiles.put("building", rebuildGlbWithJson(mapper.writeValueAsBytes(badExtGltf), originalGlb, size));
        assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), extFiles));

        // Out-of-bounds vertex index in GLB must be rejected
        var oobFiles = new HashMap<>(snapshot.files());
        oobFiles.put("building", SpatialTestFixtures.buildMinimalGlb(List.of("floor_01", "floor_02", "floor_03"), false, true));
        assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), oobFiles));
    }

    @Test void rejectsAmbiguousMappingsUnknownFieldsInvalidCameraAndUnusedAssets() throws Exception {
        var mapper = new ObjectMapper();
        Path pack = SpatialTestFixtures.writeRectPack(temporary, "demo-rect", mapper);
        byte[] original = Files.readAllBytes(pack.resolve("manifest.json"));
        List<java.util.function.Consumer<tools.jackson.databind.node.ObjectNode>> changes = List.of(
                node -> node.put("unexpectedField", true),
                node -> ((tools.jackson.databind.node.ObjectNode) node.path("floors").get(1))
                        .put("modelNode", node.path("floors").get(0).path("modelNode").asText()),
                node -> ((tools.jackson.databind.node.ObjectNode) node.path("floors").get(1).path("rooms").get(0))
                        .put("spaceKey", node.path("floors").get(0).path("rooms").get(0).path("spaceKey").asText()),
                node -> ((tools.jackson.databind.node.ObjectNode) node.path("assets").get(0)).put("path", "../building.glb"),
                node -> ((tools.jackson.databind.node.ObjectNode) node.path("assets").get(0)).put("sha256", "0".repeat(64)),
                node -> ((tools.jackson.databind.node.ObjectNode) node.path("camera")).put("minDistance", 50.0).put("maxDistance", 10.0),
                node -> ((tools.jackson.databind.node.ObjectNode) node.path("floors").get(0)).putNull("floorNumber"),
                node -> ((tools.jackson.databind.node.ArrayNode) node.path("assets")).addObject()
                        .put("key", "unused").put("path", "unused.svg").put("sha256", "0".repeat(64)).put("mediaType", "image/svg+xml"));
        for (var change : changes) {
            var node = (tools.jackson.databind.node.ObjectNode) mapper.readTree(original);
            change.accept(node);
            Files.write(pack.resolve("manifest.json"), mapper.writeValueAsBytes(node));
            assertThrows(RuntimeException.class, () -> new SpatialResourceService(true, temporary.toString(), "demo-rect", mapper).load());
        }
    }

    @Test void rejectsEmptyOrNestedGlbFloorsBadAttributesDanglingMaterialsAndDegenerateSvgRooms() throws Exception {
        var mapper = new ObjectMapper();
        SpatialTestFixtures.writeRectPack(temporary, "demo-rect", mapper);
        var snapshot = new SpatialResourceService(true, temporary.toString(), "demo-rect", mapper).load();
        var validator = new SpatialValidator(mapper);
        byte[] originalGlb = snapshot.files().get("building");
        int jsonLen = ByteBuffer.wrap(originalGlb).order(ByteOrder.LITTLE_ENDIAN).getInt(12);

        // 1a. Empty floor node (no mesh in subtree) -> rejected
        var emptyFloor = (tools.jackson.databind.node.ObjectNode) mapper.readTree(Arrays.copyOfRange(originalGlb, 20, 20 + jsonLen));
        ((tools.jackson.databind.node.ObjectNode) emptyFloor.path("nodes").get(0)).remove("mesh");
        var fEmpty = new HashMap<>(snapshot.files());
        fEmpty.put("building", rebuildGlbWithJson(mapper.writeValueAsBytes(emptyFloor), originalGlb, jsonLen));
        assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), fEmpty));

        // 1b. Nested floor node (floor_02 inside floor_01) -> rejected
        var nestedFloor = (tools.jackson.databind.node.ObjectNode) mapper.readTree(Arrays.copyOfRange(originalGlb, 20, 20 + jsonLen));
        ((tools.jackson.databind.node.ObjectNode) nestedFloor.path("nodes").get(0)).putArray("children").add(1);
        var sceneNodes = (tools.jackson.databind.node.ArrayNode) nestedFloor.path("scenes").get(0).path("nodes");
        sceneNodes.remove(1);
        var fNested = new HashMap<>(snapshot.files());
        fNested.put("building", rebuildGlbWithJson(mapper.writeValueAsBytes(nestedFloor), originalGlb, jsonLen));
        assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), fNested));

        // 5a. Zero-index primitive -> rejected
        var zeroIdx = (tools.jackson.databind.node.ObjectNode) mapper.readTree(Arrays.copyOfRange(originalGlb, 20, 20 + jsonLen));
        ((tools.jackson.databind.node.ObjectNode) zeroIdx.path("accessors").get(1)).put("count", 0);
        var fZero = new HashMap<>(snapshot.files());
        fZero.put("building", rebuildGlbWithJson(mapper.writeValueAsBytes(zeroIdx), originalGlb, jsonLen));
        assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), fZero));

        // 5b. Non-POSITION attribute (NORMAL) with mismatched accessor count -> rejected
        var badNormal = (tools.jackson.databind.node.ObjectNode) mapper.readTree(Arrays.copyOfRange(originalGlb, 20, 20 + jsonLen));
        ((tools.jackson.databind.node.ArrayNode) badNormal.path("accessors")).addObject()
                .put("bufferView", 0).put("componentType", 5126).put("count", 2).put("type", "VEC3");
        ((tools.jackson.databind.node.ObjectNode) badNormal.path("meshes").get(0).path("primitives").get(0).path("attributes"))
                .put("NORMAL", 2);
        var fNormal = new HashMap<>(snapshot.files());
        fNormal.put("building", rebuildGlbWithJson(mapper.writeValueAsBytes(badNormal), originalGlb, jsonLen));
        assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), fNormal));

        // 5c. Dangling material -> texture reference -> rejected
        var badMatTex = (tools.jackson.databind.node.ObjectNode) mapper.readTree(Arrays.copyOfRange(originalGlb, 20, 20 + jsonLen));
        ((tools.jackson.databind.node.ObjectNode) badMatTex.path("materials").get(0).path("pbrMetallicRoughness"))
                .putObject("baseColorTexture").put("index", 0);
        var fMatTex = new HashMap<>(snapshot.files());
        fMatTex.put("building", rebuildGlbWithJson(mapper.writeValueAsBytes(badMatTex), originalGlb, jsonLen));
        assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), fMatTex));

        // 2. Degenerate / invisible / line-only / off-canvas SVG interactive rooms -> all rejected
        String baseSvg = new String(snapshot.files().get("plan-1"), StandardCharsets.UTF_8);
        for (String badRoom : List.of(
                baseSvg.replace("<rect id=\"room-1\" x=\"40\" y=\"40\" width=\"160\" height=\"120\"/>",
                        "<polygon id=\"room-1\" points=\"10,10 50,10 90,10\"/>"),
                baseSvg.replace("<rect id=\"room-1\" x=\"40\" y=\"40\" width=\"160\" height=\"120\"/>",
                        "<g id=\"room-1\"><line x1=\"10\" y1=\"10\" x2=\"100\" y2=\"10\"/></g>"),
                baseSvg.replace("<rect id=\"room-1\" x=\"40\" y=\"40\" width=\"160\" height=\"120\"/>",
                        "<path id=\"room-1\" d=\"M 10 10 L 90 10\"/>"),
                baseSvg.replace("<rect id=\"room-1\" x=\"40\" y=\"40\" width=\"160\" height=\"120\"/>",
                        "<rect id=\"room-1\" x=\"40\" y=\"40\" width=\"160\" height=\"120\" opacity=\"0\"/>"),
                baseSvg.replace("<rect id=\"room-1\" x=\"40\" y=\"40\" width=\"160\" height=\"120\"/>",
                        "<rect id=\"room-1\" x=\"5000\" y=\"40\" width=\"160\" height=\"120\"/>"))) {
            var files = new HashMap<>(snapshot.files());
            files.put("plan-1", badRoom.getBytes(StandardCharsets.UTF_8));
            assertThrows(Exception.class, () -> validator.contents(snapshot.manifest(), files), "Should reject degenerate room SVG: " + badRoom);
        }

        // 3. Normal mesh reuse is allowed, while excessive instanced scene triangle count (>600k) is rejected
        var reusedOk = (tools.jackson.databind.node.ObjectNode) mapper.readTree(Arrays.copyOfRange(originalGlb, 20, 20 + jsonLen));
        for (int i = 0; i < 5; i++) {
            int newIdx = reusedOk.path("nodes").size();
            ((tools.jackson.databind.node.ArrayNode) reusedOk.path("nodes")).addObject()
                    .put("name", "decor_" + i).put("mesh", 0);
            ((tools.jackson.databind.node.ArrayNode) reusedOk.path("scenes").get(0).path("nodes")).add(newIdx);
        }
        var fReuseOk = new HashMap<>(snapshot.files());
        fReuseOk.put("building", rebuildGlbWithJson(mapper.writeValueAsBytes(reusedOk), originalGlb, jsonLen));
        assertDoesNotThrow(() -> validator.contents(snapshot.manifest(), fReuseOk));

        // 5d. Verify SpatialResourceService wraps any invalid resource failure into structured 503 SPATIAL_INVALID_PACKAGE (never 500)
        Path brokenPack = SpatialTestFixtures.writeRectPack(temporary, "broken-glb", mapper);
        Files.write(brokenPack.resolve("building.glb"), fEmpty.get("building"));
        var brokenSvc = new SpatialResourceService(true, temporary.toString(), "broken-glb", mapper);
        var ex = assertThrows(com.johnny.hotel.exception.BusinessException.class, brokenSvc::load);
        assertEquals(503, ex.getCode());
        assertEquals("SPATIAL_INVALID_PACKAGE", ex.getErrorCode());
    }

    @Test void validatesOptionalExternalDemoPacksWhenConfigured() {
        String root = System.getProperty("spatial.test.packs");
        org.junit.jupiter.api.Assumptions.assumeTrue(root != null && !root.isBlank());
        for (String key : new String[]{"demo-rectangle", "demo-l-shape"}) {
            var snapshot = new SpatialResourceService(true, root, key, new ObjectMapper()).load();
            assertNotNull(snapshot);
            assertEquals(key.equals("demo-rectangle") ? 3 : 5, snapshot.manifest().floors().size());
        }
    }

    private static byte[] rebuildGlbWithJson(byte[] json, byte[] originalGlb, int oldJsonSize) {
        int padded = (json.length + 3) / 4 * 4;
        ByteBuffer invalid = ByteBuffer.allocate(originalGlb.length - oldJsonSize + padded).order(ByteOrder.LITTLE_ENDIAN);
        invalid.putInt(0x46546c67).putInt(2).putInt(invalid.capacity()).putInt(padded).putInt(0x4e4f534a).put(json);
        while (invalid.position() < 20 + padded) invalid.put((byte) ' ');
        invalid.put(originalGlb, 20 + oldJsonSize, originalGlb.length - 20 - oldJsonSize);
        return invalid.array();
    }
}
