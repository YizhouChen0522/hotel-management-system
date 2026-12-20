ALTER TABLE site_page_version
    ADD COLUMN theme_key VARCHAR(32) NOT NULL DEFAULT 'BUSINESS',
    ADD COLUMN visible_from DATETIME(6) NULL,
    ADD COLUMN visible_until DATETIME(6) NULL,
    ADD COLUMN builder_enabled TINYINT(1) NOT NULL DEFAULT 0;

CREATE INDEX idx_site_page_version_schedule
    ON site_page_version(page_id, status, visible_from, version_no);
