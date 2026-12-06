package com.johnny.hotel.booking.deposit;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface DepositProviderRefundMapper {
    @Select("SELECT * FROM deposit_provider_refund_operation WHERE settlement_id=#{settlementId} ORDER BY id DESC LIMIT 1")
    DepositProviderRefundOperation bySettlement(Long settlementId);

    @Select("SELECT * FROM deposit_provider_refund_operation WHERE merchant_refund_no=#{merchantNo}")
    DepositProviderRefundOperation byMerchant(String merchantNo);

    @Select("SELECT * FROM deposit_provider_refund_operation WHERE id=#{id} FOR UPDATE")
    DepositProviderRefundOperation lock(Long id);

    @Insert("""
            INSERT INTO deposit_provider_refund_operation(
                settlement_id,deposit_payment_id,payment_attempt_id,provider,
                merchant_refund_no,original_provider_payment_id,amount,currency,status,initiated_by)
            VALUES(#{settlementId},#{depositPaymentId},#{paymentAttemptId},#{provider},
                #{merchantRefundNo},#{originalProviderPaymentId},#{amount},#{currency},#{status},#{initiatedBy})
            """)
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(DepositProviderRefundOperation operation);

    @Insert("""
            INSERT INTO deposit_provider_refund_event(provider,provider_event_id,operation_id,payload_hash,status)
            VALUES(#{provider},#{eventId},#{operationId},#{hash},#{status})
            ON DUPLICATE KEY UPDATE provider_event_id=VALUES(provider_event_id)
            """)
    int ensureEvent(@Param("provider") String provider,
                    @Param("eventId") String eventId,
                    @Param("operationId") Long operationId,
                    @Param("hash") String hash,
                    @Param("status") String status);

    @Select("""
            SELECT payload_hash FROM deposit_provider_refund_event
            WHERE provider=#{provider} AND provider_event_id=#{eventId} FOR UPDATE
            """)
    String lockEventHash(@Param("provider") String provider, @Param("eventId") String eventId);

    @Update("""
            UPDATE deposit_provider_refund_operation
            SET status=#{status},provider_refund_id=#{providerRefundId},completed_at=NOW(6)
            WHERE id=#{id} AND status='PENDING'
            """)
    int finish(@Param("id") Long id, @Param("status") String status,
               @Param("providerRefundId") String providerRefundId);
}
