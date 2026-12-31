package com.johnny.hotel.spatial;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import java.io.ByteArrayInputStream;
import java.nio.*;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import static com.johnny.hotel.spatial.SpatialResourceService.require;

final class SpatialValidator {
    private static final long MAX_RAW_MESH_TRIANGLES = 300_000L;
    private static final long MAX_SCENE_RENDERED_TRIANGLES = 600_000L;
    private static final Pattern NUMBER_TOKEN = Pattern.compile("[-+]?(?:\\d+\\.?\\d*|\\.\\d+)");

    private static final Set<String> ALLOWED_GLTF_EXTENSIONS = Set.of(
            "KHR_materials_ior",
            "KHR_materials_specular",
            "KHR_materials_clearcoat",
            "KHR_materials_unlit",
            "KHR_materials_emissive_strength",
            "KHR_texture_transform"
    );
    private static final Set<String> ALLOWED_SVG_TAGS = Set.of(
            "svg", "g", "rect", "polygon", "polyline", "line", "circle", "ellipse", "path"
    );
    private static final Set<String> ALLOWED_ROOM_TAGS = Set.of("rect", "polygon", "path", "g");
    private static final Set<String> CLOSED_AREA_TAGS = Set.of("rect", "polygon", "circle", "ellipse", "path");
    private static final Set<String> ALLOWED_SVG_ATTRS = Set.of(
            "xmlns", "viewBox", "id",
            "x", "y", "rx", "ry", "width", "height",
            "points", "x1", "y1", "x2", "y2", "cx", "cy", "r", "d",
            "fill", "stroke", "stroke-width", "stroke-dasharray", "opacity", "fill-opacity", "stroke-opacity"
    );

    private final ObjectMapper json;
    SpatialValidator(ObjectMapper json) { this.json = json; }
    private static boolean key(String value) { return value != null && value.matches("[a-zA-Z0-9_-]{1,80}"); }

    void manifest(SpatialManifest m) {
        require(m != null && m.schemaVersion() == 1 && key(m.packageKey())
                && m.packageVersion() != null && m.packageVersion().matches("[0-9]+\\.[0-9]+\\.[0-9]+"));
        label(m.name());
        camera(m.camera());
        require(m.assets() != null && m.assets().size() >= 2 && m.assets().size() <= 65
                && m.floors() != null && !m.floors().isEmpty() && m.floors().size() <= 64);
        Set<String> assets = new HashSet<>(), paths = new HashSet<>(), floors = new HashSet<>(), nodes = new HashSet<>(), spaces = new HashSet<>();
        for (var a : m.assets()) {
            require(a != null && key(a.key()) && assets.add(a.key()) && a.path() != null && paths.add(a.path()));
            require(a.sha256() != null && a.sha256().matches("[a-f0-9]{64}"));
            require(Set.of("image/svg+xml", "model/gltf-binary").contains(a.mediaType()));
            require(a.path().endsWith(a.mediaType().equals("image/svg+xml") ? ".svg" : ".glb"));
        }
        require(assets.contains(m.model()));
        Set<String> referencedAssets = new HashSet<>();
        referencedAssets.add(m.model());
        for (var f : m.floors()) {
            require(f != null && key(f.floorKey()) && floors.add(f.floorKey()) && key(f.modelNode()) && nodes.add(f.modelNode()));
            label(f.label());
            require(assets.contains(f.floorPlan()) && f.rooms() != null && f.rooms().size() <= 200);
            referencedAssets.add(f.floorPlan());
            // Floors containing bindable guest rooms MUST define a positive floorNumber; pure public floors may omit it.
            if (f.rooms().isEmpty()) {
                require(f.floorNumber() == null || f.floorNumber() > 0);
            } else {
                require(f.floorNumber() != null && f.floorNumber() > 0);
            }
            Set<String> elements = new HashSet<>();
            for (var r : f.rooms()) {
                require(r != null && key(r.spaceKey()) && spaces.add(r.spaceKey()) && key(r.elementId()) && elements.add(r.elementId()));
                require(r.expectedRoomNumber() == null || (!r.expectedRoomNumber().isBlank() && r.expectedRoomNumber().length() <= 50));
            }
        }
        require(referencedAssets.equals(assets));
    }

    private void camera(SpatialManifest.Camera cam) {
        if (cam == null) return;
        vec3(cam.position());
        vec3(cam.target());
        double dx = cam.position().get(0) - cam.target().get(0);
        double dy = cam.position().get(1) - cam.target().get(1);
        double dz = cam.position().get(2) - cam.target().get(2);
        require(dx * dx + dy * dy + dz * dz > 1e-6);
        if (cam.minDistance() != null) require(Double.isFinite(cam.minDistance()) && cam.minDistance() > 0 && cam.minDistance() <= 500);
        if (cam.maxDistance() != null) require(Double.isFinite(cam.maxDistance()) && cam.maxDistance() > 0 && cam.maxDistance() <= 1000);
        if (cam.minDistance() != null && cam.maxDistance() != null) require(cam.minDistance() < cam.maxDistance());
    }

    private void vec3(List<Double> values) {
        require(values != null && values.size() == 3);
        for (Double v : values) require(v != null && Double.isFinite(v) && Math.abs(v) <= 1000);
    }

    void contents(SpatialManifest m, Map<String, byte[]> files) throws Exception {
        require(m.assets().stream().anyMatch(a -> a.key().equals(m.model()) && a.mediaType().equals("model/gltf-binary")));
        glb(files.get(m.model()), m);
        for (var floor : m.floors()) {
            require(m.assets().stream().anyMatch(a -> a.key().equals(floor.floorPlan()) && a.mediaType().equals("image/svg+xml")));
            svg(files.get(floor.floorPlan()), floor);
        }
    }

    private void glb(byte[] bytes, SpatialManifest manifest) throws Exception {
        require(bytes != null && bytes.length >= 28);
        ByteBuffer buffer = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        require(buffer.getInt() == 0x46546c67 && buffer.getInt() == 2 && buffer.getInt() == bytes.length);
        int jsonLength = buffer.getInt();
        require(jsonLength > 0 && jsonLength % 4 == 0 && jsonLength <= buffer.remaining() - 4 && buffer.getInt() == 0x4e4f534a);
        byte[] jsonBytes = new byte[jsonLength];
        buffer.get(jsonBytes);
        JsonNode model = json.readTree(jsonBytes);
        require(model != null && model.isObject());
        require(model.path("asset").path("version").asText().equals("2.0"));
        require(model.path("skins").isMissingNode() || (model.path("skins").isArray() && model.path("skins").isEmpty()));
        require(model.path("animations").isMissingNode() || (model.path("animations").isArray() && model.path("animations").isEmpty()));
        require(model.path("extensionsRequired").isMissingNode() || (model.path("extensionsRequired").isArray() && model.path("extensionsRequired").isEmpty()));
        if (model.has("extensionsUsed")) {
            require(model.path("extensionsUsed").isArray());
            for (var ext : model.path("extensionsUsed")) require(ext.isString() && ALLOWED_GLTF_EXTENSIONS.contains(ext.asText()));
        }
        rejectExternalAndUnknownExtensions(model, 0);
        require(buffer.remaining() >= 8);
        int binLength = buffer.getInt();
        require(buffer.getInt() == 0x004e4942 && binLength >= 0 && binLength == buffer.remaining());
        int binaryStart = buffer.position();

        JsonNode buffersNode = model.path("buffers");
        JsonNode bufferViewsNode = model.path("bufferViews");
        JsonNode accessorsNode = model.path("accessors");
        JsonNode nodesNode = model.path("nodes");
        JsonNode meshesNode = model.path("meshes");
        JsonNode scenesNode = model.path("scenes");
        JsonNode materialsNode = model.path("materials");
        JsonNode texturesNode = model.path("textures");
        JsonNode imagesNode = model.path("images");
        JsonNode samplersNode = model.path("samplers");

        require(buffersNode.isArray() && buffersNode.size() == 1);
        long declaredBufLen = buffersNode.get(0).path("byteLength").asLong(-1);
        require(declaredBufLen >= 0 && declaredBufLen <= binLength);
        require(nodesNode.isArray() && !nodesNode.isEmpty() && nodesNode.size() <= 2048);
        require(meshesNode.isArray() && !meshesNode.isEmpty() && meshesNode.size() <= 1024);
        require(scenesNode.isArray() && !scenesNode.isEmpty());
        require(bufferViewsNode.isArray() && accessorsNode.isArray());
        require(imagesNode.isMissingNode() || (imagesNode.isArray() && imagesNode.size() <= 32));
        require(materialsNode.isMissingNode() || materialsNode.isArray());
        require(texturesNode.isMissingNode() || texturesNode.isArray());
        require(samplersNode.isMissingNode() || samplersNode.isArray());

        // Validate bufferViews
        for (var view : bufferViewsNode) {
            require(view.isObject());
            long start = view.path("byteOffset").asLong(0);
            long length = view.path("byteLength").asLong(-1);
            require(view.path("buffer").isInt() && view.path("buffer").asInt() == 0);
            require(start >= 0 && length >= 0 && start <= binLength && length <= binLength - start);
        }

        // Validate accessors
        long entries = 0;
        for (var accessor : accessorsNode) {
            require(accessor.isObject() && !accessor.has("sparse"));
            long count = accessor.path("count").asLong(-1);
            require(count >= 0 && count <= 1_000_000L);
            entries += count;
            require(entries <= 2_000_000L);
            require(accessor.path("bufferView").isInt());
            int viewIndex = accessor.path("bufferView").asInt(-1);
            require(viewIndex >= 0 && viewIndex < bufferViewsNode.size());
            var view = bufferViewsNode.get(viewIndex);
            int component = switch (accessor.path("componentType").asInt(-1)) {
                case 5120, 5121 -> 1;
                case 5122, 5123 -> 2;
                case 5125, 5126 -> 4;
                default -> 0;
            };
            int width = switch (accessor.path("type").asText("")) {
                case "SCALAR" -> 1;
                case "VEC2" -> 2;
                case "VEC3" -> 3;
                case "VEC4", "MAT2" -> 4;
                case "MAT3" -> 9;
                case "MAT4" -> 16;
                default -> 0;
            };
            long stride = view.path("byteStride").asLong((long) component * width);
            long offset = accessor.path("byteOffset").asLong(0);
            long viewLen = view.path("byteLength").asLong(-1);
            require(component > 0 && width > 0 && stride >= (long) component * width && stride <= 252 && offset >= 0);
            long needed = count == 0 ? 0 : (count - 1) * stride + (long) component * width;
            require(offset <= viewLen && needed <= viewLen - offset);
        }

        // Validate images (embedded PNG/JPEG + decode dimensions)
        long pixels = 0;
        if (imagesNode.isArray()) {
            for (var image : imagesNode) {
                require(image.isObject());
                require(Set.of("image/png", "image/jpeg").contains(image.path("mimeType").asText("")));
                require(image.path("bufferView").isInt());
                int index = image.path("bufferView").asInt(-1);
                require(index >= 0 && index < bufferViewsNode.size());
                var view = bufferViewsNode.get(index);
                int offset = Math.toIntExact(view.path("byteOffset").asLong(0));
                int size = Math.toIntExact(view.path("byteLength").asLong(-1));
                require(size > 0);
                try (var input = javax.imageio.ImageIO.createImageInputStream(
                        new ByteArrayInputStream(bytes, binaryStart + offset, size))) {
                    var readers = javax.imageio.ImageIO.getImageReaders(input);
                    require(readers.hasNext());
                    var reader = readers.next();
                    try {
                        reader.setInput(input);
                        int w = reader.getWidth(0);
                        int h = reader.getHeight(0);
                        require(w > 0 && h > 0 && w <= 4096 && h <= 4096);
                        pixels += (long) w * h;
                    } finally {
                        reader.dispose();
                    }
                }
            }
        }
        require(pixels <= 16_777_216L);

        // Validate textures -> image & sampler references
        int imageCount = imagesNode.isArray() ? imagesNode.size() : 0;
        int samplerCount = samplersNode.isArray() ? samplersNode.size() : 0;
        int textureCount = texturesNode.isArray() ? texturesNode.size() : 0;
        if (texturesNode.isArray()) {
            for (var texture : texturesNode) {
                require(texture.isObject());
                require(texture.path("source").isInt());
                int src = texture.path("source").asInt(-1);
                require(src >= 0 && src < imageCount);
                if (texture.has("sampler")) {
                    require(texture.path("sampler").isInt());
                    int sampler = texture.path("sampler").asInt(-1);
                    require(sampler >= 0 && sampler < samplerCount);
                }
            }
        }

        // Validate materials -> texture reference integrity (including allowlisted PBR extensions)
        int materialCount = materialsNode.isArray() ? materialsNode.size() : 0;
        if (materialsNode.isArray()) {
            for (var material : materialsNode) {
                require(material.isObject());
                validateMaterialTextures(material, textureCount);
            }
        }

        // Validate meshes (raw triangle budget, non-POSITION attribute counts, non-empty indices, materials)
        long[] meshTriangles = new long[meshesNode.size()];
        long rawTriangles = 0;
        for (int mi = 0; mi < meshesNode.size(); mi++) {
            var mesh = meshesNode.get(mi);
            require(mesh.isObject() && mesh.path("primitives").isArray() && !mesh.path("primitives").isEmpty());
            long thisMeshTris = 0;
            for (var primitive : mesh.path("primitives")) {
                require(primitive.isObject());
                require(primitive.path("mode").asInt(4) == 4 && !primitive.has("targets"));
                var attrs = primitive.path("attributes");
                require(attrs.isObject() && attrs.path("POSITION").isInt());
                int position = attrs.path("POSITION").asInt(-1);
                require(position >= 0 && position < accessorsNode.size());
                var posAccessor = accessorsNode.get(position);
                int vertexCount = posAccessor.path("count").asInt(-1);
                require(vertexCount > 0 && posAccessor.path("type").asText("").equals("VEC3")
                        && posAccessor.path("componentType").asInt(-1) == 5126);
                require(posAccessor.path("min").isArray() && posAccessor.path("min").size() == 3
                        && posAccessor.path("max").isArray() && posAccessor.path("max").size() == 3);
                for (int axis = 0; axis < 3; axis++) {
                    require(posAccessor.path("min").get(axis).isNumber() && posAccessor.path("max").get(axis).isNumber());
                    require(posAccessor.path("min").get(axis).asDouble() <= posAccessor.path("max").get(axis).asDouble());
                }
                var positionView = bufferViewsNode.get(posAccessor.path("bufferView").asInt());
                int positionStart = binaryStart + Math.toIntExact(positionView.path("byteOffset").asLong(0) + posAccessor.path("byteOffset").asLong(0));
                int positionStride = Math.toIntExact(positionView.path("byteStride").asLong(12));
                for (int vertex = 0; vertex < vertexCount; vertex++) {
                    for (int axis = 0; axis < 3; axis++) {
                        require(Float.isFinite(buffer.getFloat(positionStart + vertex * positionStride + axis * 4)));
                    }
                }

                // Validate EVERY non-POSITION vertex attribute accessor exists and matches vertexCount
                for (String attrName : attrs.propertyNames()) {
                    if ("POSITION".equals(attrName)) continue;
                    JsonNode idxNode = attrs.get(attrName);
                    require(idxNode != null && idxNode.isInt());
                    int attrAccessorIdx = idxNode.asInt(-1);
                    require(attrAccessorIdx >= 0 && attrAccessorIdx < accessorsNode.size());
                    var attrAccessor = accessorsNode.get(attrAccessorIdx);
                    require(attrAccessor.path("count").asInt(-1) == vertexCount);
                    if ("NORMAL".equals(attrName)) {
                        require("VEC3".equals(attrAccessor.path("type").asText("")) && attrAccessor.path("componentType").asInt(-1) == 5126);
                    } else if ("TANGENT".equals(attrName)) {
                        require("VEC4".equals(attrAccessor.path("type").asText("")) && attrAccessor.path("componentType").asInt(-1) == 5126);
                    } else if (attrName.startsWith("TEXCOORD_")) {
                        int ct = attrAccessor.path("componentType").asInt(-1);
                        require("VEC2".equals(attrAccessor.path("type").asText("")) && (ct == 5126 || ct == 5121 || ct == 5123));
                    } else if (attrName.startsWith("COLOR_")) {
                        String t = attrAccessor.path("type").asText("");
                        int ct = attrAccessor.path("componentType").asInt(-1);
                        require(("VEC3".equals(t) || "VEC4".equals(t)) && (ct == 5126 || ct == 5121 || ct == 5123));
                    }
                }

                if (primitive.has("indices")) {
                    require(primitive.path("indices").isInt());
                    int indexIdx = primitive.path("indices").asInt(-1);
                    require(indexIdx >= 0 && indexIdx < accessorsNode.size());
                    var idxAccessor = accessorsNode.get(indexIdx);
                    require(idxAccessor.path("type").asText("").equals("SCALAR"));
                    int compType = idxAccessor.path("componentType").asInt(-1);
                    require(compType == 5121 || compType == 5123 || compType == 5125);
                    int idxCount = idxAccessor.path("count").asInt(-1);
                    // Reject zero-index / empty degenerate geometry
                    require(idxCount > 0 && idxCount % 3 == 0);
                    validateIndicesInBounds(buffer, binaryStart,
                            bufferViewsNode.get(idxAccessor.path("bufferView").asInt()),
                            idxAccessor, compType, idxCount, vertexCount);
                    thisMeshTris += idxCount / 3L;
                } else {
                    require(vertexCount >= 3 && vertexCount % 3 == 0);
                    thisMeshTris += vertexCount / 3L;
                }
                if (primitive.has("material")) {
                    require(primitive.path("material").isInt());
                    int matIdx = primitive.path("material").asInt(-1);
                    require(matIdx >= 0 && matIdx < materialCount);
                }
            }
            meshTriangles[mi] = thisMeshTris;
            rawTriangles += thisMeshTris;
            require(rawTriangles <= MAX_RAW_MESH_TRIANGLES);
        }

        // Validate nodes, tree acyclicity, unique names, non-nested floor nodes, pickable floor geometry & rendered triangle budget
        Set<String> names = new HashSet<>();
        for (var node : nodesNode) {
            require(node.isObject());
            String name = node.path("name").asText("");
            if (!name.isBlank()) require(names.add(name));
            if (node.has("mesh")) {
                require(node.path("mesh").isInt());
                int meshIdx = node.path("mesh").asInt(-1);
                require(meshIdx >= 0 && meshIdx < meshesNode.size());
            }
            if (node.has("children")) require(node.path("children").isArray());
        }
        Set<String> floorNodeNames = new HashSet<>();
        for (var floor : manifest.floors()) {
            floorNodeNames.add(floor.modelNode());
            require(names.contains(floor.modelNode()));
        }

        int[] states = new int[nodesNode.size()];
        for (int i = 0; i < states.length; i++) visitNode(nodesNode, i, states, 0);

        int sceneIndex = model.path("scene").asInt(0);
        require(sceneIndex >= 0 && sceneIndex < scenesNode.size());
        JsonNode defaultScene = scenesNode.get(sceneIndex);
        require(defaultScene.isObject() && defaultScene.path("nodes").isArray());

        Set<Integer> visibleNodes = new HashSet<>();
        Map<String, Long> floorTriangles = new HashMap<>();
        long[] renderedTriangles = new long[]{0L};
        for (var sceneRoot : defaultScene.path("nodes")) {
            require(sceneRoot.isInt());
            traverseSceneNode(nodesNode, sceneRoot.asInt(-1), visibleNodes, floorNodeNames,
                    null, meshTriangles, floorTriangles, renderedTriangles);
        }
        require(renderedTriangles[0] <= MAX_SCENE_RENDERED_TRIANGLES);
        for (var floor : manifest.floors()) {
            Long tris = floorTriangles.get(floor.modelNode());
            // Every referenced floor node must be reachable AND contain non-empty pickable mesh geometry
            require(tris != null && tris > 0);
        }
    }

    private void validateMaterialTextures(JsonNode material, int textureCount) {
        var pbr = material.path("pbrMetallicRoughness");
        if (!pbr.isMissingNode()) {
            require(pbr.isObject());
            checkTextureInfo(pbr.path("baseColorTexture"), textureCount);
            checkTextureInfo(pbr.path("metallicRoughnessTexture"), textureCount);
        }
        checkTextureInfo(material.path("normalTexture"), textureCount);
        checkTextureInfo(material.path("occlusionTexture"), textureCount);
        checkTextureInfo(material.path("emissiveTexture"), textureCount);
        var extensions = material.path("extensions");
        if (extensions.isObject()) {
            for (String extName : extensions.propertyNames()) {
                var extBody = extensions.get(extName);
                if (extBody != null && extBody.isObject()) {
                    for (String field : extBody.propertyNames()) {
                        if (field.endsWith("Texture")) {
                            checkTextureInfo(extBody.get(field), textureCount);
                        }
                    }
                }
            }
        }
    }

    private void checkTextureInfo(JsonNode texInfo, int textureCount) {
        if (texInfo == null || texInfo.isMissingNode() || texInfo.isNull()) return;
        require(texInfo.isObject() && texInfo.path("index").isInt());
        int idx = texInfo.path("index").asInt(-1);
        require(idx >= 0 && idx < textureCount);
    }

    private void validateIndicesInBounds(ByteBuffer buffer, int binaryStart, JsonNode view, JsonNode accessor,
            int compType, int count, int vertexCount) {
        int elemSize = compType == 5121 ? 1 : (compType == 5123 ? 2 : 4);
        int start = binaryStart + Math.toIntExact(view.path("byteOffset").asLong(0) + accessor.path("byteOffset").asLong(0));
        int stride = Math.toIntExact(view.path("byteStride").asLong(elemSize));
        for (int i = 0; i < count; i++) {
            int pos = start + i * stride;
            long val = switch (compType) {
                case 5121 -> Byte.toUnsignedLong(buffer.get(pos));
                case 5123 -> Short.toUnsignedLong(buffer.getShort(pos));
                default -> Integer.toUnsignedLong(buffer.getInt(pos));
            };
            require(val < vertexCount);
        }
    }

    private void visitNode(JsonNode nodes, int index, int[] states, int depth) {
        require(index >= 0 && index < states.length && depth < 64 && states[index] != 1);
        if (states[index] == 2) return;
        states[index] = 1;
        var children = nodes.get(index).path("children");
        if (children.isArray()) {
            for (var child : children) {
                require(child.isInt());
                visitNode(nodes, child.asInt(-1), states, depth + 1);
            }
        }
        states[index] = 2;
    }

    private void traverseSceneNode(JsonNode nodes, int index, Set<Integer> visited,
            Set<String> floorNodeNames, String activeFloorNode,
            long[] meshTriangles, Map<String, Long> floorTriangles, long[] renderedTriangles) {
        // glTF scene nodes form a strict tree: repeated parents would make picking ambiguous.
        require(index >= 0 && index < nodes.size() && visited.add(index));
        var node = nodes.get(index);
        String name = node.path("name").asText("");
        String currentFloor = activeFloorNode;
        if (floorNodeNames.contains(name)) {
            // Reject nested floor nodes (floor inside another floor causes ambiguous picking/highlighting)
            require(activeFloorNode == null);
            currentFloor = name;
            floorTriangles.putIfAbsent(currentFloor, 0L);
        }
        if (node.has("mesh")) {
            long tris = meshTriangles[node.path("mesh").asInt()];
            renderedTriangles[0] += tris;
            require(renderedTriangles[0] <= MAX_SCENE_RENDERED_TRIANGLES);
            if (currentFloor != null) {
                floorTriangles.merge(currentFloor, tris, Long::sum);
            }
        }
        var children = node.path("children");
        if (children.isArray()) {
            for (var child : children) {
                require(child.isInt());
                traverseSceneNode(nodes, child.asInt(-1), visited, floorNodeNames,
                        currentFloor, meshTriangles, floorTriangles, renderedTriangles);
            }
        }
    }

    private void rejectExternalAndUnknownExtensions(JsonNode node, int depth) {
        require(depth < 64);
        if (node.isNumber()) require(Double.isFinite(node.asDouble()) && Math.abs(node.asDouble()) <= 1_000_000_000);
        if (node.isObject()) {
            require(!node.has("uri"));
            if (node.has("extensions")) {
                var extObj = node.path("extensions");
                require(extObj.isObject());
                for (String extName : extObj.propertyNames()) {
                    require(ALLOWED_GLTF_EXTENSIONS.contains(extName));
                }
            }
        }
        if (node.isContainer()) for (var child : node) rejectExternalAndUnknownExtensions(child, depth + 1);
    }

    private void svg(byte[] bytes, SpatialManifest.Floor floor) throws Exception {
        require(bytes != null && bytes.length > 0);
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
        factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        Element root = factory.newDocumentBuilder().parse(new ByteArrayInputStream(bytes)).getDocumentElement();
        require(root.getTagName().equals("svg"));
        double[] viewBox = numbers(root.getAttribute("viewBox"));
        require(viewBox.length == 4 && viewBox[2] > 0 && viewBox[3] > 0);
        var all = root.getElementsByTagName("*");
        require(all.getLength() <= 1000);
        Set<String> ids = new HashSet<>();
        Map<String, Element> idElements = new HashMap<>();
        for (int i = -1; i < all.getLength(); i++) {
            Element e = i < 0 ? root : (Element) all.item(i);
            String tag = e.getTagName();
            require(ALLOWED_SVG_TAGS.contains(tag));
            var attributes = e.getAttributes();
            for (int j = 0; j < attributes.getLength(); j++) {
                var attribute = attributes.item(j);
                String name = attribute.getNodeName(), value = attribute.getNodeValue();
                require(ALLOWED_SVG_ATTRS.contains(name));
                require(value.length() <= 20000);
                if (name.equals("xmlns")) require(value.equals("http://www.w3.org/2000/svg"));
                else if (name.equals("fill") || name.equals("stroke")) require(value.matches("#[a-fA-F0-9]{3}|#[a-fA-F0-9]{6}|none"));
                else if (name.equals("d")) require(value.matches("[MmLlHhVvCcSsQqTtAaZz0-9.,+\\-\\s]{1,20000}"));
                else if (name.equals("opacity") || name.equals("fill-opacity") || name.equals("stroke-opacity")) {
                    double op = Double.parseDouble(value);
                    require(Double.isFinite(op) && op >= 0 && op <= 1);
                } else if (!name.equals("id")) numbers(value);
            }
            String id = e.getAttribute("id");
            if (!id.isEmpty()) {
                require(key(id) && ids.add(id) && ALLOWED_ROOM_TAGS.contains(tag));
                idElements.put(id, e);
            }
            if (tag.equals("rect")) require(Double.parseDouble(e.getAttribute("width")) > 0 && Double.parseDouble(e.getAttribute("height")) > 0);
            if (tag.equals("polygon")) {
                double[] pts = numbers(e.getAttribute("points"));
                require(pts.length >= 6 && pts.length % 2 == 0 && pts.length <= 512);
            }
            if (tag.equals("polyline")) {
                double[] pts = numbers(e.getAttribute("points"));
                require(pts.length >= 4 && pts.length % 2 == 0 && pts.length <= 512);
            }
            if (tag.equals("circle")) require(Double.parseDouble(e.getAttribute("r")) > 0);
            if (tag.equals("ellipse")) require(Double.parseDouble(e.getAttribute("rx")) > 0 && Double.parseDouble(e.getAttribute("ry")) > 0);
            if (tag.equals("path")) require(!e.getAttribute("d").isBlank());
        }
        Set<String> roomIds = new HashSet<>();
        for (var room : floor.rooms()) roomIds.add(room.elementId());
        for (String roomId : roomIds) {
            Element target = idElements.get(roomId);
            require(target != null);
            require(isVisibleHierarchy(target));
            if (target.getTagName().equals("g")) {
                require(!containsNestedRoomId(target, roomIds));
                validateRoomGroup(target, viewBox);
            } else {
                validateRoomShape(target, viewBox);
            }
        }
    }

    private boolean isVisibleHierarchy(Element element) {
        Node current = element;
        while (current instanceof Element el) {
            String opacity = el.getAttribute("opacity");
            if (!opacity.isEmpty() && Double.parseDouble(opacity) <= 0.0) return false;
            String fillOpacity = el.getAttribute("fill-opacity");
            if (!fillOpacity.isEmpty() && Double.parseDouble(fillOpacity) <= 0.0) return false;
            current = el.getParentNode();
        }
        return true;
    }

    private void validateRoomGroup(Element group, double[] viewBox) {
        var children = group.getElementsByTagName("*");
        int validClosedShapes = 0;
        for (int i = 0; i < children.getLength(); i++) {
            Element el = (Element) children.item(i);
            String tag = el.getTagName();
            if ("g".equals(tag)) continue;
            if (CLOSED_AREA_TAGS.contains(tag)) {
                require(isVisibleHierarchy(el));
                validateRoomShape(el, viewBox);
                validClosedShapes++;
            }
        }
        // Reject empty or line/polyline-only room groups with zero clickable 2D area
        require(validClosedShapes > 0);
    }

    private void validateRoomShape(Element el, double[] viewBox) {
        String tag = el.getTagName();
        double minX, minY, maxX, maxY;
        switch (tag) {
            case "rect" -> {
                double x = parseOptDouble(el.getAttribute("x"), 0);
                double y = parseOptDouble(el.getAttribute("y"), 0);
                double w = Double.parseDouble(el.getAttribute("width"));
                double h = Double.parseDouble(el.getAttribute("height"));
                require(w > 0 && h > 0);
                minX = x; minY = y; maxX = x + w; maxY = y + h;
            }
            case "circle" -> {
                double cx = parseOptDouble(el.getAttribute("cx"), 0);
                double cy = parseOptDouble(el.getAttribute("cy"), 0);
                double r = Double.parseDouble(el.getAttribute("r"));
                require(r > 0);
                minX = cx - r; minY = cy - r; maxX = cx + r; maxY = cy + r;
            }
            case "ellipse" -> {
                double cx = parseOptDouble(el.getAttribute("cx"), 0);
                double cy = parseOptDouble(el.getAttribute("cy"), 0);
                double rx = Double.parseDouble(el.getAttribute("rx"));
                double ry = Double.parseDouble(el.getAttribute("ry"));
                require(rx > 0 && ry > 0);
                minX = cx - rx; minY = cy - ry; maxX = cx + rx; maxY = cy + ry;
            }
            case "polygon" -> {
                double[] pts = numbers(el.getAttribute("points"));
                require(pts.length >= 6 && pts.length % 2 == 0);
                double area2 = 0;
                minX = Double.POSITIVE_INFINITY; minY = Double.POSITIVE_INFINITY;
                maxX = Double.NEGATIVE_INFINITY; maxY = Double.NEGATIVE_INFINITY;
                int n = pts.length / 2;
                for (int i = 0; i < n; i++) {
                    double x1 = pts[i * 2], y1 = pts[i * 2 + 1];
                    double x2 = pts[((i + 1) % n) * 2], y2 = pts[((i + 1) % n) * 2 + 1];
                    area2 += (x1 * y2 - x2 * y1);
                    if (x1 < minX) minX = x1;
                    if (x1 > maxX) maxX = x1;
                    if (y1 < minY) minY = y1;
                    if (y1 > maxY) maxY = y1;
                }
                // Reject collinear / zero-area degenerate polygons
                require(Math.abs(area2) > 1e-3);
            }
            case "path" -> {
                double[] bbox = validateRoomPathAndBounds(el.getAttribute("d"));
                minX = bbox[0]; minY = bbox[1]; maxX = bbox[2]; maxY = bbox[3];
            }
            default -> throw new IllegalArgumentException("Unsupported interactive room shape: " + tag);
        }
        // Reject completely off-canvas rooms outside viewBox
        double vbMinX = viewBox[0], vbMinY = viewBox[1], vbMaxX = viewBox[0] + viewBox[2], vbMaxY = viewBox[1] + viewBox[3];
        require(maxX > vbMinX && minX < vbMaxX && maxY > vbMinY && minY < vbMaxY);
    }

    /**
     * Validates an SVG room path command stream and computes its conservative bounding box.
     * Rejects malformed commands, open single-segment lines, and zero-area/collinear paths.
     */
    private double[] validateRoomPathAndBounds(String d) {
        String trimmed = d == null ? "" : d.trim();
        require(!trimmed.isEmpty() && (trimmed.charAt(0) == 'M' || trimmed.charAt(0) == 'm'));
        double curX = 0, curY = 0, startX = 0, startY = 0;
        double minX = Double.POSITIVE_INFINITY, minY = Double.POSITIVE_INFINITY;
        double maxX = Double.NEGATIVE_INFINITY, maxY = Double.NEGATIVE_INFINITY;
        int drawCmds = 0;
        boolean hasClose = false;

        int idx = 0;
        int len = trimmed.length();
        char cmd = 0;
        while (idx < len) {
            while (idx < len && (Character.isWhitespace(trimmed.charAt(idx)) || trimmed.charAt(idx) == ',')) idx++;
            if (idx >= len) break;
            char ch = trimmed.charAt(idx);
            if (Character.isLetter(ch)) {
                cmd = ch;
                idx++;
            } else {
                require(cmd != 0);
                if (cmd == 'M') cmd = 'L';
                else if (cmd == 'm') cmd = 'l';
            }
            if (cmd == 'Z' || cmd == 'z') {
                curX = startX;
                curY = startY;
                hasClose = true;
                cmd = 0;
                continue;
            }
            int arity = switch (Character.toUpperCase(cmd)) {
                case 'M', 'L', 'T' -> 2;
                case 'H', 'V' -> 1;
                case 'C' -> 6;
                case 'S', 'Q' -> 4;
                case 'A' -> 7;
                default -> 0;
            };
            require(arity > 0);
            double[] args = new double[arity];
            for (int k = 0; k < arity; k++) {
                while (idx < len && (Character.isWhitespace(trimmed.charAt(idx)) || trimmed.charAt(idx) == ',')) idx++;
                Matcher m = NUMBER_TOKEN.matcher(trimmed);
                require(m.find(idx) && m.start() == idx);
                double val = Double.parseDouble(m.group());
                require(Double.isFinite(val) && Math.abs(val) <= 100000);
                args[k] = val;
                idx = m.end();
            }
            boolean rel = Character.isLowerCase(cmd);
            char upper = Character.toUpperCase(cmd);
            switch (upper) {
                case 'M' -> {
                    curX = rel ? curX + args[0] : args[0];
                    curY = rel ? curY + args[1] : args[1];
                    startX = curX;
                    startY = curY;
                }
                case 'L', 'T' -> {
                    curX = rel ? curX + args[0] : args[0];
                    curY = rel ? curY + args[1] : args[1];
                    drawCmds++;
                }
                case 'H' -> {
                    curX = rel ? curX + args[0] : args[0];
                    drawCmds++;
                }
                case 'V' -> {
                    curY = rel ? curY + args[0] : args[0];
                    drawCmds++;
                }
                case 'Q', 'S' -> {
                    double cx1 = rel ? curX + args[0] : args[0], cy1 = rel ? curY + args[1] : args[1];
                    minX = Math.min(minX, cx1); maxX = Math.max(maxX, cx1);
                    minY = Math.min(minY, cy1); maxY = Math.max(maxY, cy1);
                    curX = rel ? curX + args[2] : args[2];
                    curY = rel ? curY + args[3] : args[3];
                    drawCmds++;
                }
                case 'C' -> {
                    for (int p = 0; p < 4; p += 2) {
                        double cx = rel ? curX + args[p] : args[p], cy = rel ? curY + args[p + 1] : args[p + 1];
                        minX = Math.min(minX, cx); maxX = Math.max(maxX, cx);
                        minY = Math.min(minY, cy); maxY = Math.max(maxY, cy);
                    }
                    curX = rel ? curX + args[4] : args[4];
                    curY = rel ? curY + args[5] : args[5];
                    drawCmds++;
                }
                case 'A' -> {
                    require(args[0] >= 0 && args[1] >= 0);
                    curX = rel ? curX + args[5] : args[5];
                    curY = rel ? curY + args[6] : args[6];
                    drawCmds++;
                }
            }
            minX = Math.min(minX, curX); maxX = Math.max(maxX, curX);
            minY = Math.min(minY, curY); maxY = Math.max(maxY, curY);
        }
        require(drawCmds >= 2 && hasClose);
        require((maxX - minX) > 1e-3 && (maxY - minY) > 1e-3);
        return new double[]{minX, minY, maxX, maxY};
    }

    private double parseOptDouble(String raw, double fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        double v = Double.parseDouble(raw.trim());
        require(Double.isFinite(v) && Math.abs(v) <= 100000);
        return v;
    }

    private boolean containsNestedRoomId(Element group, Set<String> roomIds) {
        var children = group.getElementsByTagName("*");
        for (int i = 0; i < children.getLength(); i++) {
            Node child = children.item(i);
            if (child instanceof Element el) {
                String cid = el.getAttribute("id");
                if (!cid.isEmpty() && roomIds.contains(cid)) return true;
            }
        }
        return false;
    }

    private double[] numbers(String value) {
        require(value != null && value.matches("[-0-9., ]{1,20000}"));
        return Arrays.stream(value.trim().split("[ ,]+")).mapToDouble(part -> {
            double number = Double.parseDouble(part);
            require(Double.isFinite(number) && Math.abs(number) <= 100000);
            return number;
        }).toArray();
    }

    private void label(Map<String, String> label) {
        require(label != null && label.keySet().equals(Set.of("zh-CN", "en")));
        for (String value : label.values()) require(value != null && !value.isBlank() && value.length() <= 160);
    }
}
