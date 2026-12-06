package com.johnny.hotel.finance;

import com.johnny.hotel.finance.FinanceWorkbenchModels.*;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.math.BigDecimal;
import java.util.List;

@Mapper
public interface FinanceWorkbenchMapper {
    @Select("SELECT COUNT(*) FROM refund WHERE status=0")
    long pendingWalletRefunds();

    @Select("SELECT COUNT(*) FROM deposit_refund WHERE status=0")
    long pendingDepositRefunds();

    @Select("SELECT COUNT(*) FROM deposit_settlement WHERE kind='REFUND' AND status=0")
    long pendingDepositSettlements();

    @Select("SELECT COUNT(*) FROM folio WHERE closed_time IS NULL AND balance_amount<>0")
    long outstandingFolios();

    @Select("SELECT currency,"
            + "SUM(CASE WHEN balance_amount>0 THEN balance_amount ELSE 0 END) due_amount,"
            + "SUM(CASE WHEN balance_amount<0 THEN -balance_amount ELSE 0 END) credit_amount "
            + "FROM folio WHERE closed_time IS NULL AND balance_amount<>0 "
            + "GROUP BY currency ORDER BY currency")
    List<CurrencyTotal> outstandingFolioBalances();

    @Select("SELECT COUNT(*) FROM cashier_shift WHERE status IN ('ACTIVE','CLOSING')")
    long activeCashierShifts();

    @Select("SELECT id,direction,amount,currency,source_type,source_id,business_date,occurred_at "
            + "FROM hotel_transaction_record ORDER BY id DESC LIMIT 8")
    List<RecentMovement> recentMovements();

    @Select("""
            <script>
            SELECT x.* FROM (
              SELECT r.id,'FOLIO_WALLET' type,r.folio_id folio_id,r.booking_id booking_id,
                     r.amount,r.currency,r.status,r.destination,r.reason,r.process_reason,
                     r.requested_by,COALESCE(ru.real_name,ru.username) requester_name,
                     r.processed_by,COALESCE(pu.real_name,pu.username) processor_name,
                     r.create_time,r.processed_time
              FROM refund r
              LEFT JOIN sys_user ru ON ru.id=r.requested_by
              LEFT JOIN sys_user pu ON pu.id=r.processed_by
              UNION ALL
              SELECT d.id,'DEPOSIT_WALLET',NULL,a.booking_id,d.amount,d.currency,d.status,
                     'HOTEL_WALLET',d.reason COLLATE utf8mb4_unicode_ci,
                     d.process_reason COLLATE utf8mb4_unicode_ci,d.requested_by,
                     COALESCE(ru.real_name,ru.username),d.processed_by,
                     COALESCE(pu.real_name,pu.username),d.create_time,d.processed_time
              FROM deposit_refund d
              JOIN reservation_deposit_account a ON a.id=d.account_id
              LEFT JOIN sys_user ru ON ru.id=d.requested_by
              LEFT JOIN sys_user pu ON pu.id=d.processed_by
            ) x
            <where>
              <if test='status!=null'>x.status=#{status}</if>
              <if test='type!=null'>AND x.type=#{type}</if>
            </where>
            ORDER BY x.create_time DESC,x.type,x.id DESC LIMIT #{offset},#{size}
            </script>
            """)
    List<RefundRow> refunds(@Param("status") Integer status, @Param("type") String type,
                            @Param("offset") int offset, @Param("size") int size);

    @Select("""
            <script>
            SELECT (SELECT COUNT(*) FROM refund r
                    <where><if test='status!=null'>r.status=#{status}</if></where>)
                   <if test='type!=null'> * (#{type}='FOLIO_WALLET')</if>
                 + (SELECT COUNT(*) FROM deposit_refund d
                    <where><if test='status!=null'>d.status=#{status}</if></where>)
                   <if test='type!=null'> * (#{type}='DEPOSIT_WALLET')</if>
            </script>
            """)
    long refundCount(@Param("status") Integer status, @Param("type") String type);

    @Select("SELECT id,booking_id,kind,amount,status,create_time FROM deposit_settlement "
            + "WHERE kind='REFUND' AND status=0 ORDER BY id DESC LIMIT #{offset},#{size}")
    List<DepositSettlementRow> pendingSettlements(@Param("offset") int offset, @Param("size") int size);

    @Select("SELECT COUNT(*) FROM deposit_settlement WHERE kind='REFUND' AND status=0")
    long pendingSettlementCount();

    String SETTLEMENT_FROM = """
            FROM deposit_settlement settlement
            JOIN reservation_deposit_account account ON account.id=settlement.account_id
            LEFT JOIN reservation_cancellation cancellation ON cancellation.booking_id=settlement.booking_id
            WHERE 1=1
            <if test='status!=null'>AND settlement.status=#{status}</if>
            <if test='kind!=null'>AND settlement.kind=#{kind}</if>
            <if test='bookingId!=null'>AND settlement.booking_id=#{bookingId}</if>
            """;

    String SETTLEMENT_COLUMNS = """
            settlement.id,settlement.booking_id,settlement.account_id,
            settlement.kind,settlement.amount,account.currency,settlement.status,
            (SELECT GROUP_CONCAT(DISTINCT payment.payment_method ORDER BY payment.payment_method)
             FROM deposit_payment payment WHERE payment.account_id=account.id) source_channels,
            CASE WHEN settlement.kind='REFUND' THEN 'ORIGINAL_SOURCE'
                 ELSE 'HOTEL_FORFEITURE' END target_channel,
            settlement.created_by,settlement.processed_by,settlement.external_reference,
            settlement.business_date,settlement.create_time,settlement.processed_time,
            cancellation.reason cancellation_reason
            """;

    @Select("<script>SELECT " + SETTLEMENT_COLUMNS + SETTLEMENT_FROM
            + " ORDER BY settlement.id DESC LIMIT #{offset},#{size}</script>")
    List<SettlementRow> settlementPage(@Param("status") Integer status,
                                       @Param("kind") String kind,
                                       @Param("bookingId") Long bookingId,
                                       @Param("offset") int offset,
                                       @Param("size") int size);

    @Select("<script>SELECT COUNT(*) " + SETTLEMENT_FROM + "</script>")
    long settlementCount(@Param("status") Integer status,
                         @Param("kind") String kind,
                         @Param("bookingId") Long bookingId);

    @Select("SELECT " + SETTLEMENT_COLUMNS + " FROM deposit_settlement settlement "
            + "JOIN reservation_deposit_account account ON account.id=settlement.account_id "
            + "LEFT JOIN reservation_cancellation cancellation ON cancellation.booking_id=settlement.booking_id "
            + "WHERE settlement.id=#{id}")
    SettlementRow settlement(Long id);
}
