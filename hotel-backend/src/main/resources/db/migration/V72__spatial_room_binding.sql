-- V72: Independent spatial room binding persistence and append-only operation audit.
-- Connects versioned spatial package spaceKey entries to verified PMS room.id records
-- without altering core V1 room, booking, stay, or financial tables.

CREATE TABLE hotel_spatial_room_binding (
    id BIGINT NOT NULL AUTO_INCREMENT,
    package_key VARCHAR(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    space_key VARCHAR(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    room_id BIGINT NOT NULL,
    verified_room_number VARCHAR(50) COLLATE utf8mb4_unicode_ci NOT NULL,
    verified_floor INT NOT NULL,
    verified_package_version VARCHAR(40) COLLATE utf8mb4_unicode_ci NOT NULL,
    verified_asset_digest VARCHAR(64) COLLATE utf8mb4_unicode_ci NOT NULL,
    version INT NOT NULL DEFAULT 1,
    created_by BIGINT NOT NULL,
    verified_by BIGINT NOT NULL,
    verified_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    create_time DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    update_time DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uk_spatial_binding_package_space (package_key, space_key),
    UNIQUE KEY uk_spatial_binding_package_room (package_key, room_id),
    KEY idx_spatial_binding_room (room_id),
    CONSTRAINT fk_spatial_binding_room FOREIGN KEY (room_id) REFERENCES room (id),
    CONSTRAINT fk_spatial_binding_created_by FOREIGN KEY (created_by) REFERENCES sys_user (id),
    CONSTRAINT fk_spatial_binding_verified_by FOREIGN KEY (verified_by) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE hotel_spatial_room_binding_audit (
    id BIGINT NOT NULL AUTO_INCREMENT,
    package_key VARCHAR(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    space_key VARCHAR(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    action VARCHAR(24) COLLATE utf8mb4_unicode_ci NOT NULL,
    room_id BIGINT NULL,
    previous_room_id BIGINT NULL,
    verified_room_number VARCHAR(50) COLLATE utf8mb4_unicode_ci NULL,
    previous_room_number VARCHAR(50) COLLATE utf8mb4_unicode_ci NULL,
    verified_floor INT NULL,
    previous_floor INT NULL,
    verified_package_version VARCHAR(40) COLLATE utf8mb4_unicode_ci NOT NULL,
    previous_package_version VARCHAR(40) COLLATE utf8mb4_unicode_ci NULL,
    verified_asset_digest VARCHAR(64) COLLATE utf8mb4_unicode_ci NULL,
    previous_asset_digest VARCHAR(64) COLLATE utf8mb4_unicode_ci NULL,
    actor_user_id BIGINT NOT NULL,
    reason VARCHAR(200) COLLATE utf8mb4_unicode_ci NULL,
    create_time DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY idx_spatial_binding_audit_pkg_time (package_key, create_time, id),
    KEY idx_spatial_binding_audit_space (package_key, space_key, id),
    CONSTRAINT fk_spatial_binding_audit_actor FOREIGN KEY (actor_user_id) REFERENCES sys_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS spatial_binding_audit_no_update;
CREATE TRIGGER spatial_binding_audit_no_update BEFORE UPDATE ON hotel_spatial_room_binding_audit
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Spatial binding audit records are immutable';
END;

DROP TRIGGER IF EXISTS spatial_binding_audit_no_delete;
CREATE TRIGGER spatial_binding_audit_no_delete BEFORE DELETE ON hotel_spatial_room_binding_audit
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Spatial binding audit records cannot be deleted';
END;
