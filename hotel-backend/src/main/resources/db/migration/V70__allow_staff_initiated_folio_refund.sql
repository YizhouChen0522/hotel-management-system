-- Allow active operational staff (excluding HR_ADMIN unless SUPER_ADMIN) to initiate PENDING folio refunds
-- on behalf of a guest, while strictly enforcing maker-checker separation (processed_by <> requested_by).

DROP TRIGGER refund_insert_guard;
DROP TRIGGER refund_update_guard;
DROP TRIGGER wallet_transaction_insert_guard;

DELIMITER $$
CREATE TRIGGER refund_insert_guard BEFORE INSERT ON refund FOR EACH ROW
BEGIN
    IF NEW.amount<=0 OR NEW.status<>0 OR NEW.destination<>'HOTEL_WALLET'
       OR (NEW.requested_by<>NEW.user_id AND NOT EXISTS(
            SELECT 1 FROM sys_user u
            JOIN sys_user_role ur ON ur.user_id=u.id
            JOIN sys_role sr ON sr.id=ur.role_id
            WHERE u.id=NEW.requested_by AND u.status=1
              AND sr.role_code IN ('STAFF','FINANCE','MANAGER','OWNER','SUPER_ADMIN')
              AND (NOT EXISTS(
                    SELECT 1 FROM sys_user_role ur2
                    JOIN sys_role sr2 ON sr2.id=ur2.role_id
                    WHERE ur2.user_id=u.id AND sr2.role_code='HR_ADMIN')
                   OR EXISTS(
                    SELECT 1 FROM sys_user_role ur3
                    JOIN sys_role sr3 ON sr3.id=ur3.role_id
                    WHERE ur3.user_id=u.id AND sr3.role_code='SUPER_ADMIN'))
       ))
       OR NEW.processed_by IS NOT NULL OR NEW.process_key IS NOT NULL OR NEW.process_reason IS NOT NULL OR NEW.processed_time IS NOT NULL
       OR LENGTH(NEW.request_key)<8 OR LENGTH(TRIM(NEW.reason))=0
       OR NOT EXISTS(SELECT 1 FROM folio f JOIN wallet w ON w.id=NEW.wallet_id WHERE f.id=NEW.folio_id AND f.currency=NEW.currency AND w.currency=NEW.currency AND f.closed_time IS NULL) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid refund request';
    END IF;
END$$

CREATE TRIGGER refund_update_guard BEFORE UPDATE ON refund FOR EACH ROW
BEGIN
    IF OLD.status<>0 OR NEW.status NOT IN (1,2) OR NEW.id<>OLD.id OR NEW.folio_id<>OLD.folio_id OR NEW.booking_id<>OLD.booking_id
       OR NEW.user_id<>OLD.user_id OR NEW.wallet_id<>OLD.wallet_id OR NEW.currency<>OLD.currency OR NEW.amount<>OLD.amount
       OR NEW.destination<>OLD.destination OR NEW.request_key<>OLD.request_key OR NEW.reason<>OLD.reason
       OR NEW.requested_by<>OLD.requested_by OR NEW.create_time<>OLD.create_time
       OR NEW.processed_by IS NULL OR NEW.processed_by=NEW.user_id OR NEW.processed_by=NEW.requested_by
       OR NEW.process_key IS NULL OR LENGTH(NEW.process_key)<8
       OR NEW.process_reason IS NULL OR LENGTH(TRIM(NEW.process_reason))=0 OR NEW.processed_time IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Refund facts are immutable; only pending refunds may be resolved by another operator';
    END IF;
    IF NEW.status=1 AND NOT EXISTS(SELECT 1 FROM wallet_transaction WHERE source_type='REFUND' AND source_id=NEW.id
        AND wallet_id=NEW.wallet_id AND transaction_type=2 AND amount=NEW.amount AND operator_user_id=NEW.processed_by) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Successful refund requires its wallet credit';
    END IF;
    IF NEW.status=2 AND EXISTS(SELECT 1 FROM wallet_transaction WHERE source_type='REFUND' AND source_id=NEW.id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Credited refund cannot fail';
    END IF;
END$$

CREATE TRIGGER wallet_transaction_insert_guard BEFORE INSERT ON wallet_transaction FOR EACH ROW
BEGIN
    IF NEW.transaction_type NOT IN (1,2,3,5,6) OR NEW.amount=0 OR NEW.balance_before<0 OR NEW.balance_after<0
       OR NEW.balance_after<>NEW.balance_before+NEW.amount OR LENGTH(NEW.request_key)<8
       OR NOT EXISTS(SELECT 1 FROM wallet WHERE id=NEW.wallet_id AND balance=NEW.balance_before FOR UPDATE) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid wallet ledger amount or balance';
    END IF;
    IF NEW.transaction_type=1 AND (NEW.amount<=0 OR NEW.source_type<>'TOP_UP_REQUEST'
       OR NOT EXISTS(SELECT 1 FROM wallet_top_up t JOIN wallet w ON w.id=t.wallet_id
            WHERE t.id=NEW.source_id AND t.wallet_id=NEW.wallet_id AND t.status=0 AND t.amount=NEW.amount
            AND t.requested_by<>NEW.operator_user_id AND w.status=1 FOR UPDATE)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid top-up ledger source';
    END IF;
    IF NEW.transaction_type=2 AND (NEW.amount<=0 OR NEW.source_type<>'REFUND'
       OR NEW.request_key<>CONCAT('refund:',NEW.source_id)
       OR NOT EXISTS(SELECT 1 FROM refund r WHERE r.id=NEW.source_id AND r.wallet_id=NEW.wallet_id
            AND r.status=0 AND r.amount=NEW.amount AND r.destination='HOTEL_WALLET'
            AND r.user_id<>NEW.operator_user_id AND r.requested_by<>NEW.operator_user_id FOR UPDATE)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid refund ledger source';
    END IF;
    IF NEW.transaction_type=3 AND (NEW.amount>=0 OR NEW.source_type<>'PAYMENT'
       OR NOT EXISTS(SELECT 1 FROM payment p JOIN folio f ON f.id=p.folio_id JOIN stay s ON s.id=f.stay_id JOIN booking b ON b.id=s.booking_id JOIN wallet w ON w.user_id=b.user_id
            WHERE p.id=NEW.source_id AND p.payment_method='WALLET' AND p.status='SUCCESS' AND p.amount=-NEW.amount
            AND p.created_by=NEW.operator_user_id AND w.id=NEW.wallet_id AND w.currency=f.currency
            AND p.request_key=CONCAT('checkout-wallet:',f.id) AND NEW.request_key=p.request_key FOR UPDATE)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid wallet payment ledger source';
    END IF;
    IF NEW.transaction_type=5 AND (NEW.amount<=0 OR NEW.source_type<>'DEPOSIT_REFUND'
       OR NEW.request_key<>CONCAT('deposit-refund:',NEW.source_id)
       OR NOT EXISTS(SELECT 1 FROM deposit_refund r WHERE r.id=NEW.source_id AND r.wallet_id=NEW.wallet_id
            AND r.status=0 AND r.amount=NEW.amount AND r.user_id<>NEW.operator_user_id AND r.requested_by<>NEW.operator_user_id FOR UPDATE)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid deposit refund ledger source';
    END IF;
    IF NEW.transaction_type=6 AND (NEW.amount>=0 OR NEW.source_type<>'DEPOSIT_PAYMENT'
       OR NOT EXISTS(SELECT 1 FROM deposit_payment p
            JOIN reservation_deposit_account a ON a.id=p.account_id
            JOIN booking b ON b.id=a.booking_id JOIN wallet w ON w.user_id=b.user_id
            WHERE p.id=NEW.source_id AND p.payment_method='WALLET' AND p.amount=-NEW.amount
            AND p.received_by=NEW.operator_user_id AND b.user_id=NEW.operator_user_id
            AND b.reservation_source='CUSTOMER_PORTAL' AND b.total_price=p.amount
            AND b.portal_request_key=p.request_key AND NEW.request_key=p.request_key
            AND w.id=NEW.wallet_id AND w.currency=a.currency FOR UPDATE)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invalid reservation deposit wallet source';
    END IF;
END$$
DELIMITER ;
