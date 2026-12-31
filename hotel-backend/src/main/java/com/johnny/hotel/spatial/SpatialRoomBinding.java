package com.johnny.hotel.spatial;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class SpatialRoomBinding {
    private Long id;
    private String packageKey;
    private String spaceKey;
    private Long roomId;
    private String verifiedRoomNumber;
    private Integer verifiedFloor;
    private String verifiedPackageVersion;
    private String verifiedAssetDigest;
    private Integer version;
    private Long createdBy;
    private Long verifiedBy;
    private String verifiedByName;
    private LocalDateTime verifiedAt;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}
