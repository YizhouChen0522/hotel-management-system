package com.johnny.hotel.spatial;

import tools.jackson.databind.ObjectMapper;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.*;

/** Self-contained programmatic GLB/SVG/manifest generator for Spatial unit & integration tests. */
final class SpatialTestFixtures {
    private SpatialTestFixtures() {}

    static Path writeRectPack(Path packsRoot, String packageKey, ObjectMapper mapper) throws Exception {
        Path dir = packsRoot.resolve(packageKey);
        Files.createDirectories(dir);
        byte[] glb = buildMinimalGlb(List.of("floor_01", "floor_02", "floor_03"), false, false);
        byte[] svg1 = ("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 440\">"
                + "<rect x=\"0\" y=\"0\" width=\"800\" height=\"440\" fill=\"#f5f2e9\" stroke=\"#999999\" stroke-width=\"2\"/>"
                + "<line x1=\"40\" y1=\"220\" x2=\"760\" y2=\"220\" stroke=\"#cccccc\" stroke-width=\"4\" stroke-dasharray=\"8 4\"/>"
                + "<rect id=\"room-1\" x=\"40\" y=\"40\" width=\"160\" height=\"120\"/>"
                + "<rect id=\"room-2\" x=\"240\" y=\"40\" width=\"160\" height=\"120\"/>"
                + "</svg>").getBytes(StandardCharsets.UTF_8);
        byte[] svg2 = ("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 440\">"
                + "<rect x=\"0\" y=\"0\" width=\"800\" height=\"440\" fill=\"#f5f2e9\"/>"
                + "<rect id=\"room-1\" x=\"40\" y=\"40\" width=\"160\" height=\"120\"/>"
                + "</svg>").getBytes(StandardCharsets.UTF_8);
        byte[] svg3 = ("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 440\">"
                + "<rect x=\"0\" y=\"0\" width=\"800\" height=\"440\" fill=\"#f5f2e9\"/>"
                + "<polygon id=\"room-1\" points=\"40,40 200,40 200,150 160,180 40,180\"/>"
                + "</svg>").getBytes(StandardCharsets.UTF_8);

        Files.write(dir.resolve("building.glb"), glb);
        Files.write(dir.resolve("floor-1.svg"), svg1);
        Files.write(dir.resolve("floor-2.svg"), svg2);
        Files.write(dir.resolve("floor-3.svg"), svg3);

        var manifest = new SpatialManifest(
                1, packageKey, "1.0.0",
                Map.of("zh-CN", "测试矩形酒店", "en", "Test Rectangle Hotel"),
                "building",
                new SpatialManifest.Camera(List.of(14.0, 9.0, 14.0), List.of(0.0, 2.5, 0.0), 6.0, 32.0),
                List.of(
                        new SpatialManifest.Asset("building", "building.glb", sha256(glb), "model/gltf-binary"),
                        new SpatialManifest.Asset("plan-1", "floor-1.svg", sha256(svg1), "image/svg+xml"),
                        new SpatialManifest.Asset("plan-2", "floor-2.svg", sha256(svg2), "image/svg+xml"),
                        new SpatialManifest.Asset("plan-3", "floor-3.svg", sha256(svg3), "image/svg+xml")
                ),
                List.of(
                        new SpatialManifest.Floor("level-1", 1, Map.of("zh-CN", "1 层", "en", "Floor 1"), "floor_01", "plan-1",
                                List.of(
                                        new SpatialManifest.Room("f1-r1", "room-1", "101"),
                                        new SpatialManifest.Room("f1-r2", "room-2", "102")
                                )),
                        new SpatialManifest.Floor("level-2", 2, Map.of("zh-CN", "2 层", "en", "Floor 2"), "floor_02", "plan-2",
                                List.of(new SpatialManifest.Room("f2-r1", "room-1", "201"))),
                        new SpatialManifest.Floor("level-3", 3, Map.of("zh-CN", "3 层", "en", "Floor 3"), "floor_03", "plan-3",
                                List.of(new SpatialManifest.Room("f3-r1", "room-1", "301")))
                )
        );
        Files.write(dir.resolve("manifest.json"), mapper.writeValueAsBytes(manifest));
        return dir;
    }

    static Path writeRichLShapePack(Path packsRoot, String packageKey, ObjectMapper mapper) throws Exception {
        Path dir = packsRoot.resolve(packageKey);
        Files.createDirectories(dir);
        byte[] glb = buildMinimalGlb(List.of("lobby", "level_02"), true, false);
        byte[] lobbySvg = ("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 440\">"
                + "<rect x=\"0\" y=\"0\" width=\"800\" height=\"440\" fill=\"#eef2ed\"/>"
                + "<circle cx=\"400\" cy=\"220\" r=\"40\" fill=\"#d0dcd3\" stroke=\"#50645d\" stroke-width=\"2\"/>"
                + "<polyline points=\"80,360 120,360 120,320 160,320\" fill=\"none\" stroke=\"#666666\" stroke-width=\"3\"/>"
                + "</svg>").getBytes(StandardCharsets.UTF_8);
        byte[] floor2Svg = ("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 440\">"
                + "<rect x=\"0\" y=\"0\" width=\"800\" height=\"440\" fill=\"#f5f2e9\"/>"
                + "<path id=\"suite-a\" d=\"M 40 40 L 220 40 L 220 180 L 140 180 L 140 130 L 40 130 Z\"/>"
                + "<g id=\"suite-b\"><rect x=\"280\" y=\"40\" width=\"160\" height=\"120\"/><rect x=\"440\" y=\"60\" width=\"40\" height=\"80\"/></g>"
                + "</svg>").getBytes(StandardCharsets.UTF_8);

        Files.write(dir.resolve("building.glb"), glb);
        Files.write(dir.resolve("lobby.svg"), lobbySvg);
        Files.write(dir.resolve("floor-2.svg"), floor2Svg);

        var manifest = new SpatialManifest(
                1, packageKey, "1.0.0",
                Map.of("zh-CN", "L 形测试酒店", "en", "L-Shape Test Hotel"),
                "building",
                null,
                List.of(
                        new SpatialManifest.Asset("building", "building.glb", sha256(glb), "model/gltf-binary"),
                        new SpatialManifest.Asset("lobby", "lobby.svg", sha256(lobbySvg), "image/svg+xml"),
                        new SpatialManifest.Asset("plan-2", "floor-2.svg", sha256(floor2Svg), "image/svg+xml")
                ),
                List.of(
                        new SpatialManifest.Floor("public-lobby", null, Map.of("zh-CN", "大堂", "en", "Lobby"), "lobby", "lobby", List.of()),
                        new SpatialManifest.Floor("level-2", 2, Map.of("zh-CN", "2 层", "en", "Floor 2"), "level_02", "plan-2",
                                List.of(
                                        new SpatialManifest.Room("l2-suite-a", "suite-a", "A201"),
                                        new SpatialManifest.Room("l2-suite-b", "suite-b", null)
                                ))
                )
        );
        Files.write(dir.resolve("manifest.json"), mapper.writeValueAsBytes(manifest));
        return dir;
    }

    static byte[] buildMinimalGlb(List<String> nodeNames, boolean includeAllowedMaterialExt, boolean outOfBoundsIndex) {
        // 3 vertices (36 bytes) + 3 unsigned-short indices (6 bytes + 2 padding = 8 bytes) = 44 bytes binary chunk
        ByteBuffer bin = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
        bin.putFloat(0f).putFloat(0f).putFloat(0f);
        bin.putFloat(4f).putFloat(0f).putFloat(0f);
        bin.putFloat(0f).putFloat(3f).putFloat(0f);
        bin.putShort((short) 0).putShort((short) 1).putShort((short) (outOfBoundsIndex ? 99 : 2));
        bin.putShort((short) 0);
        byte[] binBytes = bin.array();

        StringBuilder nodesJson = new StringBuilder("[");
        StringBuilder rootIndices = new StringBuilder("[");
        for (int i = 0; i < nodeNames.size(); i++) {
            if (i > 0) { nodesJson.append(","); rootIndices.append(","); }
            nodesJson.append("{\"name\":\"").append(nodeNames.get(i)).append("\",\"mesh\":0,\"translation\":[0,").append(i * 3).append(",0]}");
            rootIndices.append(i);
        }
        nodesJson.append("]");
        rootIndices.append("]");

        String extTop = includeAllowedMaterialExt ? "\"extensionsUsed\":[\"KHR_materials_ior\"]," : "";
        String matExt = includeAllowedMaterialExt ? ",\"extensions\":{\"KHR_materials_ior\":{\"ior\":1.45}}" : "";

        String gltfJson = "{"
                + "\"asset\":{\"version\":\"2.0\"},"
                + extTop
                + "\"scene\":0,\"scenes\":[{\"nodes\":" + rootIndices + "}],"
                + "\"nodes\":" + nodesJson + ","
                + "\"materials\":[{\"name\":\"wall\",\"pbrMetallicRoughness\":{\"baseColorFactor\":[0.8,0.8,0.8,1]}" + matExt + "}],"
                + "\"meshes\":[{\"primitives\":[{\"attributes\":{\"POSITION\":0},\"indices\":1,\"material\":0}]}],"
                + "\"buffers\":[{\"byteLength\":44}],"
                + "\"bufferViews\":[{\"buffer\":0,\"byteOffset\":0,\"byteLength\":36},{\"buffer\":0,\"byteOffset\":36,\"byteLength\":6}],"
                + "\"accessors\":["
                + "{\"bufferView\":0,\"componentType\":5126,\"count\":3,\"type\":\"VEC3\",\"min\":[0,0,0],\"max\":[4,3,0]},"
                + "{\"bufferView\":1,\"componentType\":5123,\"count\":3,\"type\":\"SCALAR\"}"
                + "]}";

        byte[] rawJson = gltfJson.getBytes(StandardCharsets.UTF_8);
        int paddedJsonLen = (rawJson.length + 3) / 4 * 4;
        int totalLen = 12 + 8 + paddedJsonLen + 8 + binBytes.length;

        ByteBuffer glb = ByteBuffer.allocate(totalLen).order(ByteOrder.LITTLE_ENDIAN);
        glb.putInt(0x46546c67).putInt(2).putInt(totalLen);
        glb.putInt(paddedJsonLen).putInt(0x4e4f534a).put(rawJson);
        while (glb.position() < 20 + paddedJsonLen) glb.put((byte) ' ');
        glb.putInt(binBytes.length).putInt(0x004e4942).put(binBytes);
        return glb.array();
    }

    static String sha256(byte[] bytes) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }
}
