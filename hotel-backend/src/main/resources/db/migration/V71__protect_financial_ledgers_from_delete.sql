-- V71: Protect append-only and audited financial ledgers from direct DELETE tampering.
-- Audited all tables in V1..V70:
--   - Zero foreign keys in the schema use ON DELETE CASCADE.
--   - V47+ financial ledgers (ar_ledger_entry, cash_drawer_movement, cash_handover,
--     daily_financial_summary, deposit_settlement, gateway_settlement_item,
--     hotel_expense, hotel_expense_action, hotel_expense_reversal, payroll_payment)
--     already enforce BEFORE DELETE guards.
--   - This migration closes the remaining BEFORE DELETE gap on folio_item, payment,
--     wallet_transaction, refund, deposit_payment, deposit_transfer, and deposit_refund
--     without altering any legitimate UPDATE state transitions.

DROP TRIGGER IF EXISTS folio_item_no_delete;
CREATE TRIGGER folio_item_no_delete BEFORE DELETE ON folio_item
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Folio items cannot be deleted';
END;

DROP TRIGGER IF EXISTS payment_no_delete;
CREATE TRIGGER payment_no_delete BEFORE DELETE ON payment
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payments cannot be deleted';
END;

DROP TRIGGER IF EXISTS wallet_transaction_no_delete;
CREATE TRIGGER wallet_transaction_no_delete BEFORE DELETE ON wallet_transaction
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Wallet ledger transactions cannot be deleted';
END;

DROP TRIGGER IF EXISTS refund_no_delete;
CREATE TRIGGER refund_no_delete BEFORE DELETE ON refund
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Refund records cannot be deleted';
END;

DROP TRIGGER IF EXISTS deposit_payment_no_delete;
CREATE TRIGGER deposit_payment_no_delete BEFORE DELETE ON deposit_payment
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Deposit payments cannot be deleted';
END;

DROP TRIGGER IF EXISTS deposit_transfer_no_delete;
CREATE TRIGGER deposit_transfer_no_delete BEFORE DELETE ON deposit_transfer
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Deposit transfers cannot be deleted';
END;

DROP TRIGGER IF EXISTS deposit_refund_no_delete;
CREATE TRIGGER deposit_refund_no_delete BEFORE DELETE ON deposit_refund
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Deposit refunds cannot be deleted';
END;
