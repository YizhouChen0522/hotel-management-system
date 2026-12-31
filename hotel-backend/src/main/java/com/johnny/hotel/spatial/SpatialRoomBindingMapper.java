package com.johnny.hotel.spatial;

import org.apache.ibatis.annotations.*;

import java.util.List;

@Mapper
public interface SpatialRoomBindingMapper {
    @Select("""
            SELECT b.id, b.package_key, b.space_key, b.room_id,
                   b.verified_room_number, b.verified_floor,
                   b.verified_package_version, b.verified_asset_digest,
                   b.version, b.created_by, b.verified_by,
                   COALESCE(NULLIF(TRIM(u.real_name), ''), u.username) AS verified_by_name,
                   b.verified_at, b.create_time, b.update_time
            FROM hotel_spatial_room_binding b
            LEFT JOIN sys_user u ON u.id = b.verified_by
            WHERE b.package_key = #{packageKey}
            ORDER BY b.space_key ASC, b.id ASC
            """)
    List<SpatialRoomBinding> selectByPackageKey(@Param("packageKey") String packageKey);

    @Select("""
            SELECT id, package_key, space_key, room_id,
                   verified_room_number, verified_floor,
                   verified_package_version, verified_asset_digest,
                   version, created_by, verified_by, verified_at, create_time, update_time
            FROM hotel_spatial_room_binding
            WHERE package_key = #{packageKey} AND space_key = #{spaceKey}
            FOR UPDATE
            """)
    SpatialRoomBinding selectBySpaceForUpdate(@Param("packageKey") String packageKey, @Param("spaceKey") String spaceKey);

    @Select("""
            SELECT id, package_key, space_key, room_id,
                   verified_room_number, verified_floor,
                   verified_package_version, verified_asset_digest,
                   version, created_by, verified_by, verified_at, create_time, update_time
            FROM hotel_spatial_room_binding
            WHERE package_key = #{packageKey} AND room_id = #{roomId}
            FOR UPDATE
            """)
    SpatialRoomBinding selectByRoomForUpdate(@Param("packageKey") String packageKey, @Param("roomId") Long roomId);

    @Insert("""
            INSERT INTO hotel_spatial_room_binding (
                package_key, space_key, room_id,
                verified_room_number, verified_floor,
                verified_package_version, verified_asset_digest,
                version, created_by, verified_by, verified_at, create_time, update_time
            ) VALUES (
                #{packageKey}, #{spaceKey}, #{roomId},
                #{verifiedRoomNumber}, #{verifiedFloor},
                #{verifiedPackageVersion}, #{verifiedAssetDigest},
                1, #{createdBy}, #{verifiedBy}, NOW(6), NOW(6), NOW(6)
            )
            """)
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(SpatialRoomBinding binding);

    @Update("""
            UPDATE hotel_spatial_room_binding
            SET room_id = #{roomId},
                verified_room_number = #{verifiedRoomNumber},
                verified_floor = #{verifiedFloor},
                verified_package_version = #{verifiedPackageVersion},
                verified_asset_digest = #{verifiedAssetDigest},
                verified_by = #{verifiedBy},
                verified_at = NOW(6),
                version = version + 1,
                update_time = NOW(6)
            WHERE id = #{id} AND version = #{expectedVersion}
            """)
    int updateWithVersion(@Param("id") Long id,
                          @Param("roomId") Long roomId,
                          @Param("verifiedRoomNumber") String verifiedRoomNumber,
                          @Param("verifiedFloor") Integer verifiedFloor,
                          @Param("verifiedPackageVersion") String verifiedPackageVersion,
                          @Param("verifiedAssetDigest") String verifiedAssetDigest,
                          @Param("verifiedBy") Long verifiedBy,
                          @Param("expectedVersion") Integer expectedVersion);

    @Delete("""
            DELETE FROM hotel_spatial_room_binding
            WHERE id = #{id} AND version = #{expectedVersion}
            """)
    int deleteWithVersion(@Param("id") Long id, @Param("expectedVersion") Integer expectedVersion);

    @Insert("""
            INSERT INTO hotel_spatial_room_binding_audit (
                package_key, space_key, action,
                room_id, previous_room_id,
                verified_room_number, previous_room_number,
                verified_floor, previous_floor,
                verified_package_version, previous_package_version,
                verified_asset_digest, previous_asset_digest,
                actor_user_id, reason, create_time
            ) VALUES (
                #{packageKey}, #{spaceKey}, #{action},
                #{roomId}, #{previousRoomId},
                #{verifiedRoomNumber}, #{previousRoomNumber},
                #{verifiedFloor}, #{previousFloor},
                #{verifiedPackageVersion}, #{previousPackageVersion},
                #{verifiedAssetDigest}, #{previousAssetDigest},
                #{actorUserId}, #{reason}, NOW(6)
            )
            """)
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insertAudit(SpatialRoomBindingAudit audit);

    @Select("""
            SELECT a.id, a.package_key, a.space_key, a.action,
                   a.room_id, a.previous_room_id,
                   a.verified_room_number, a.previous_room_number,
                   a.verified_floor, a.previous_floor,
                   a.verified_package_version, a.previous_package_version,
                   a.verified_asset_digest, a.previous_asset_digest,
                   a.actor_user_id,
                   COALESCE(NULLIF(TRIM(u.real_name), ''), u.username) AS actor_name,
                   a.reason, a.create_time
            FROM hotel_spatial_room_binding_audit a
            LEFT JOIN sys_user u ON u.id = a.actor_user_id
            WHERE a.package_key = #{packageKey}
            ORDER BY a.create_time DESC, a.id DESC
            LIMIT #{limit}
            """)
    List<SpatialRoomBindingAudit> selectRecentAudit(@Param("packageKey") String packageKey, @Param("limit") int limit);
}
