ALTER TABLE deposit_refund
    ADD COLUMN settlement_id BIGINT NULL,
    ADD UNIQUE KEY uk_deposit_refund_settlement (settlement_id),
    ADD CONSTRAINT fk_deposit_refund_settlement
        FOREIGN KEY (settlement_id) REFERENCES deposit_settlement(id);
