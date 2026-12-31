package com.johnny.hotel.spatial;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class SpatialRoomBindingAudit {
    private Long id;
    private String packageKey;
    private String spaceKey;
    private String action;
    private Long roomId;
    private Long previousRoomId;
    private String verifiedRoomNumber;
    private String previousRoomNumber;
    private Integer verifiedFloor;
    private Integer previousFloor;
    private String verifiedPackageVersion;
    private String previousPackageVersion;
    private String verifiedAssetDigest;
    private String previousAssetDigest;
    private Long actorUserId;
    private String actorName;
    private String reason;
    private LocalDateTime createTime;
}
