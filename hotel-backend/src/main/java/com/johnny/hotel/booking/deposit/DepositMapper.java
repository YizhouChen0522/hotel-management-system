package com.johnny.hotel.booking.deposit;

import org.apache.ibatis.annotations.*;
import java.util.List;

@Mapper
public interface DepositMapper {
    @Select("SELECT * FROM deposit_transfer WHERE folio_id=#{folioId} FOR UPDATE") DepositTransfer byFolio(Long folioId);
    @Insert("INSERT INTO reservation_deposit_account(booking_id,currency) VALUES(#{bookingId},#{currency})")
    @Options(useGeneratedKeys=true,keyProperty="id") int open(DepositAccount account);
    @Select("SELECT * FROM reservation_deposit_account WHERE booking_id=#{bookingId}") DepositAccount byBooking(Long bookingId);
    @Select("SELECT * FROM reservation_deposit_account WHERE id=#{id} FOR UPDATE") DepositAccount lock(Long id);
    @Select("SELECT * FROM deposit_payment WHERE account_id=#{id} ORDER BY id FOR UPDATE") List<DepositPayment> payments(Long id);
    @Select("SELECT * FROM deposit_payment WHERE account_id=#{id} ORDER BY id")
    List<DepositPayment> paymentEvidence(Long id);
    @Select("SELECT * FROM deposit_refund WHERE account_id=#{id} ORDER BY id FOR UPDATE") List<DepositRefund> refunds(Long id);
    @Select("SELECT * FROM deposit_transfer WHERE account_id=#{id} ORDER BY id FOR UPDATE") List<DepositTransfer> transfers(Long id);
    @Select("SELECT * FROM deposit_settlement WHERE account_id=#{id} ORDER BY id FOR UPDATE") List<DepositSettlement> settlements(Long id);
    @Select("SELECT * FROM deposit_settlement WHERE account_id=#{id} ORDER BY create_time DESC,id DESC LIMIT #{offset},#{size}")
    List<DepositSettlement> settlementPage(@Param("id")Long id,@Param("offset")int offset,@Param("size")int size);
    @Select("SELECT COUNT(*) FROM deposit_settlement WHERE account_id=#{id}") long settlementCount(Long id);
    @Select("SELECT * FROM deposit_settlement WHERE id=#{id}") DepositSettlement settlement(Long id);
    @Select("SELECT * FROM deposit_settlement WHERE id=#{id} FOR UPDATE") DepositSettlement lockSettlement(Long id);
    @Select("SELECT * FROM deposit_refund WHERE settlement_id=#{id} FOR UPDATE")
    DepositRefund refundBySettlement(Long id);
    @Update("""
        UPDATE deposit_settlement settlement
        JOIN deposit_refund refund ON refund.settlement_id=settlement.id
        JOIN deposit_payment receipt ON receipt.id=refund.receipt_id
        SET settlement.status=1,settlement.processed_by=#{actor},
            settlement.external_reference=CONCAT('WALLET_REFUND:',refund.id),
            settlement.processed_time=NOW(6),settlement.business_date=#{businessDate}
        WHERE settlement.id=#{id} AND settlement.status=0 AND settlement.kind='REFUND'
          AND refund.status=1 AND refund.amount=settlement.amount
          AND refund.account_id=settlement.account_id
          AND receipt.account_id=settlement.account_id
          AND receipt.payment_method='WALLET' AND receipt.amount>=refund.amount
        """)
    int completeWalletSettlement(@Param("id") Long id,@Param("actor") Long actor,
                                 @Param("businessDate") java.time.LocalDate businessDate);
    @Update("""
        UPDATE deposit_settlement settlement
        JOIN cash_drawer_movement movement ON movement.source_type='DEPOSIT_SETTLEMENT_CASH'
            AND movement.source_id=settlement.id
        JOIN reservation_deposit_account account ON account.id=settlement.account_id
        SET settlement.status=1,settlement.processed_by=#{actor},
            settlement.external_reference=CONCAT('CASH_MOVEMENT:',movement.id),
            settlement.processed_time=NOW(6),settlement.business_date=#{businessDate}
        WHERE settlement.id=#{id} AND settlement.status=0 AND settlement.kind='REFUND'
          AND movement.amount=settlement.amount AND movement.operator_user_id=#{actor}
          AND movement.currency=account.currency AND movement.direction='OUT'
          AND movement.movement_type='DEPOSIT_REFUND'
        """)
    int completeCashSettlement(@Param("id") Long id,@Param("actor") Long actor,
                               @Param("businessDate") java.time.LocalDate businessDate);
    @Update("""
        UPDATE deposit_settlement settlement
        JOIN deposit_provider_refund_operation operation ON operation.settlement_id=settlement.id
        JOIN deposit_payment receipt ON receipt.id=operation.deposit_payment_id
        JOIN reservation_deposit_account account ON account.id=settlement.account_id
        SET settlement.status=1,settlement.processed_by=#{actor},
            settlement.external_reference=CONCAT('PROVIDER_REFUND:',operation.id),
            settlement.processed_time=NOW(6),settlement.business_date=#{businessDate}
        WHERE settlement.id=#{id} AND settlement.status=0 AND settlement.kind='REFUND'
          AND operation.status='SUCCEEDED' AND operation.provider_refund_id IS NOT NULL
          AND operation.amount=settlement.amount
          AND operation.currency COLLATE utf8mb4_unicode_ci
              =account.currency COLLATE utf8mb4_unicode_ci
          AND operation.provider COLLATE utf8mb4_unicode_ci
              =receipt.payment_method COLLATE utf8mb4_unicode_ci
          AND receipt.account_id=account.id AND receipt.amount>=operation.amount
        """)
    int completeProviderSettlement(@Param("id") Long id,@Param("actor") Long actor,
                                   @Param("businessDate") java.time.LocalDate businessDate);
    @Insert("INSERT INTO deposit_settlement(account_id,booking_id,kind,amount,status,event_key,created_by,business_date) VALUES(#{accountId},#{bookingId},#{kind},#{amount},#{status},#{eventKey},#{createdBy},#{businessDate})")
    @Options(useGeneratedKeys=true,keyProperty="id") int insertSettlement(DepositSettlement value);
    @Select("SELECT * FROM deposit_payment WHERE account_id=#{id} ORDER BY received_time DESC,id DESC LIMIT #{offset},#{size}")
    List<DepositPayment> paymentPage(@Param("id") Long id,@Param("offset") int offset,@Param("size") int size);
    @Select("SELECT COUNT(*) FROM deposit_payment WHERE account_id=#{id}") long paymentCount(Long id);
    @Select("SELECT * FROM deposit_refund WHERE account_id=#{id} ORDER BY create_time DESC,id DESC LIMIT #{offset},#{size}")
    List<DepositRefund> refundPage(@Param("id") Long id,@Param("offset") int offset,@Param("size") int size);
    @Select("SELECT COUNT(*) FROM deposit_refund WHERE account_id=#{id}") long refundCount(Long id);
    @Insert("""
        INSERT INTO deposit_payment(account_id,amount,payment_method,reference_no,request_key,received_by,received_time,business_date)
        VALUES(#{accountId},#{amount},#{paymentMethod},#{referenceNo},#{requestKey},#{receivedBy},#{receivedTime},#{businessDate})
        """) @Options(useGeneratedKeys=true,keyProperty="id") int receive(DepositPayment receipt);
    @Insert("""
        INSERT INTO deposit_refund(account_id,settlement_id,receipt_id,user_id,wallet_id,currency,amount,status,request_key,reason,requested_by)
        VALUES(#{accountId},#{settlementId},#{receiptId},#{userId},#{walletId},#{currency},#{amount},0,#{requestKey},#{reason},#{requestedBy})
        """) @Options(useGeneratedKeys=true,keyProperty="id") int requestRefund(DepositRefund refund);
    @Update("""
        UPDATE deposit_refund SET status=#{status},processed_by=#{actor},process_key=#{key},process_reason=#{reason},processed_time=NOW(6),business_date=CASE WHEN #{status}=1 THEN #{businessDate} ELSE business_date END
        WHERE id=#{id} AND status=0
        """) int processRefund(@Param("id") Long id,@Param("status") int status,@Param("actor") Long actor,
                                  @Param("key") String key,@Param("reason") String reason,@Param("businessDate")java.time.LocalDate businessDate);
    @Insert("""
        INSERT INTO deposit_transfer(account_id,stay_id,folio_id,payment_id,amount,event_key,transferred_by,business_date)
        VALUES(#{accountId},#{stayId},#{folioId},#{paymentId},#{amount},#{eventKey},#{transferredBy},#{businessDate})
        """) @Options(useGeneratedKeys=true,keyProperty="id") int transfer(DepositTransfer transfer);
}
