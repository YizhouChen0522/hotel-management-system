package com.johnny.hotel.finance;

import com.johnny.hotel.ar.ArLedgerEntry;
import com.johnny.hotel.booking.deposit.*;
import com.johnny.hotel.entity.*;
import com.johnny.hotel.payment.HotelTransactionRecord;
import com.johnny.hotel.stay.Stay;
import com.johnny.hotel.reservation.ReservationPolicy;
import com.johnny.hotel.wallet.Refund;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface FinanceDetailMapper {
    @Select("SELECT * FROM booking WHERE id=#{id}")
    Booking booking(Long id);

    @Select("SELECT * FROM booking_price_version WHERE booking_id=#{id} AND is_active=1")
    BookingPriceVersion activePrice(Long id);

    @Select("SELECT * FROM reservation_policy WHERE id=#{id}")
    ReservationPolicy policy(Long id);

    @Select("SELECT * FROM reservation_deposit_account WHERE booking_id=#{id}")
    DepositAccount deposit(Long id);

    @Select("SELECT * FROM deposit_payment WHERE account_id=#{id} ORDER BY id")
    List<DepositPayment> depositPayments(Long id);

    @Select("SELECT * FROM deposit_transfer WHERE account_id=#{id} ORDER BY id")
    List<DepositTransfer> transfers(Long id);

    @Select("SELECT * FROM deposit_refund WHERE account_id=#{id} ORDER BY id")
    List<DepositRefund> depositRefunds(Long id);

    @Select("SELECT * FROM deposit_settlement WHERE account_id=#{id} ORDER BY id")
    List<DepositSettlement> settlements(Long id);

    @Select("SELECT * FROM stay WHERE booking_id=#{id} ORDER BY id DESC LIMIT 1")
    Stay stay(Long id);

    @Select("SELECT folio.*,stay.booking_id FROM folio "
            + "JOIN stay ON stay.id=folio.stay_id WHERE stay.booking_id=#{id}")
    Folio folioByBooking(Long id);

    @Select("SELECT folio.*,stay.booking_id FROM folio "
            + "JOIN stay ON stay.id=folio.stay_id WHERE folio.id=#{id}")
    Folio folio(Long id);

    @Select("SELECT * FROM folio_item WHERE folio_id=#{id} ORDER BY id")
    List<FolioItem> charges(Long id);

    @Select("SELECT * FROM payment WHERE folio_id=#{id} ORDER BY id")
    List<Payment> payments(Long id);

    @Select("SELECT * FROM refund WHERE folio_id=#{id} ORDER BY id")
    List<Refund> refunds(Long id);

    @Select("SELECT * FROM ar_ledger_entry WHERE folio_id=#{id} ORDER BY id")
    List<ArLedgerEntry> arEntries(Long id);

    @Select("""
            SELECT movement.*
            FROM hotel_transaction_record movement
            JOIN folio ON folio.id=#{id}
            JOIN stay ON stay.id=folio.stay_id
            WHERE (movement.business_reference_type='FOLIO'
                   AND movement.business_reference_id=folio.id)
               OR (movement.business_reference_type='BOOKING'
                   AND movement.business_reference_id=stay.booking_id)
            ORDER BY movement.id
            """)
    List<HotelTransactionRecord> transactions(Long id);
}
