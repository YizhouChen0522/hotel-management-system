-- Historical rows remain NULL where the original pricing decision was not recorded.
ALTER TABLE stay_extension_nightly_rate
    ADD COLUMN dynamic_policy_id BIGINT NULL,
    ADD COLUMN dynamic_policy_version INT NULL,
    ADD COLUMN manual_override_id BIGINT NULL,
    ADD COLUMN manual_override_type VARCHAR(30) NULL,
    ADD COLUMN manual_override_value DECIMAL(10,4) NULL,
    ADD COLUMN manual_override_reason VARCHAR(500) NULL,
    ADD COLUMN manual_override_operator_id BIGINT NULL,
    ADD KEY idx_extension_dynamic_policy (dynamic_policy_id),
    ADD KEY idx_extension_manual_override (manual_override_id),
    ADD CONSTRAINT fk_extension_dynamic_policy
        FOREIGN KEY (dynamic_policy_id) REFERENCES dynamic_pricing_policy (id),
    ADD CONSTRAINT fk_extension_manual_override
        FOREIGN KEY (manual_override_id) REFERENCES manual_rate_override (id),
    ADD CONSTRAINT fk_extension_override_operator
        FOREIGN KEY (manual_override_operator_id) REFERENCES sys_user (id);
