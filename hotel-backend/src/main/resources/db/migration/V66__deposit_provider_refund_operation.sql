ALTER TABLE deposit_refund
    ADD COLUMN receipt_id BIGINT NULL,
    ADD KEY idx_deposit_refund_receipt (receipt_id),
    ADD CONSTRAINT fk_deposit_refund_receipt FOREIGN KEY (receipt_id) REFERENCES deposit_payment(id);

CREATE TABLE deposit_provider_refund_operation (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    settlement_id BIGINT NOT NULL,
    deposit_payment_id BIGINT NOT NULL,
    payment_attempt_id BIGINT NOT NULL,
    provider VARCHAR(30) NOT NULL,
    merchant_refund_no VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    provider_refund_id VARCHAR(100) NULL,
    original_provider_payment_id VARCHAR(100) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    status VARCHAR(20) NOT NULL,
    initiated_by BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    completed_at DATETIME(6) NULL,
    KEY idx_deposit_provider_refund_settlement (settlement_id, id),
    UNIQUE KEY uk_deposit_provider_refund_merchant (merchant_refund_no),
    UNIQUE KEY uk_deposit_provider_refund_provider_id (provider, provider_refund_id),
    CONSTRAINT fk_deposit_provider_refund_settlement FOREIGN KEY (settlement_id) REFERENCES deposit_settlement(id),
    CONSTRAINT fk_deposit_provider_refund_receipt FOREIGN KEY (deposit_payment_id) REFERENCES deposit_payment(id),
    CONSTRAINT fk_deposit_provider_refund_attempt FOREIGN KEY (payment_attempt_id) REFERENCES payment_attempt(id),
    CONSTRAINT fk_deposit_provider_refund_actor FOREIGN KEY (initiated_by) REFERENCES sys_user(id),
    CONSTRAINT chk_deposit_provider_refund_amount CHECK (amount > 0),
    CONSTRAINT chk_deposit_provider_refund_status CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deposit_provider_refund_event (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    provider VARCHAR(30) NOT NULL,
    provider_event_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    operation_id BIGINT NOT NULL,
    payload_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    status VARCHAR(20) NOT NULL,
    received_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE KEY uk_deposit_provider_refund_event (provider, provider_event_id),
    CONSTRAINT fk_deposit_provider_refund_event_operation FOREIGN KEY (operation_id)
        REFERENCES deposit_provider_refund_operation(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
