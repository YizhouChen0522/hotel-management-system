package com.johnny.hotel.spatial;

import java.util.List;
import java.util.Map;

/** Version 1 resource contract. Files contain geometry, never database identifiers. */
public record SpatialManifest(int schemaVersion, String packageKey, String packageVersion,
        Map<String, String> name, String model, Camera camera, List<Asset> assets, List<Floor> floors) {
    public record Camera(List<Double> position, List<Double> target, Double minDistance, Double maxDistance) {}
    public record Asset(String key, String path, String sha256, String mediaType) {}
    public record Floor(String floorKey, Integer floorNumber, Map<String, String> label,
            String modelNode, String floorPlan, List<Room> rooms) {}
    public record Room(String spaceKey, String elementId, String expectedRoomNumber) {}
}
