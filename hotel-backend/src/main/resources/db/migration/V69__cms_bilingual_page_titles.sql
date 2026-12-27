ALTER TABLE site_page_version
    ADD COLUMN title_en VARCHAR(200) NULL AFTER title,
    ADD COLUMN detail_title_locale VARCHAR(16) NOT NULL DEFAULT 'zh-CN' AFTER title_en;
