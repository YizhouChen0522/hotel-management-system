package com.johnny.hotel.stay;
import org.apache.ibatis.annotations.*;
import java.util.List;
@Mapper
public interface StayAdjustmentMapper {
    @Select("SELECT * FROM stay_adjustment WHERE stay_id=#{id} ORDER BY id FOR UPDATE")
    List<StayAdjustment> forStay(Long id);
    @Select("SELECT * FROM stay_adjustment WHERE stay_id=#{id} ORDER BY id")
    List<StayAdjustment> readByStayId(Long id);
    @Select("SELECT * FROM stay_extension_nightly_rate WHERE stay_id=#{id} ORDER BY stay_date FOR UPDATE")
    List<ExtensionNightlyRate> nights(Long id);
    @Select("SELECT * FROM stay_extension_nightly_rate WHERE stay_id=#{id} ORDER BY stay_date")
    List<ExtensionNightlyRate> readNights(Long id);
    @Insert("""
        INSERT INTO stay_adjustment(stay_id,folio_id,assignment_id,adjustment_type,old_end,new_end,effective_time,request_key,reason,operator_id,previous_late_id,conflict_booking_id,locked_rate,rate_source,basis_item_id)
        VALUES(#{stayId},#{folioId},#{assignmentId},#{adjustmentType},#{oldEnd},#{newEnd},#{effectiveTime},#{requestKey},#{reason},#{operatorId},#{previousLateId},#{conflictBookingId},#{lockedRate},#{rateSource},#{basisItemId})
        """) @Options(useGeneratedKeys=true,keyProperty="id")
    int insert(StayAdjustment adjustment);
    @Insert("""
        INSERT INTO stay_extension_nightly_rate(
            adjustment_id,stay_id,stay_date,room_type_id,rate_amount,rate_source,currency,
            dynamic_policy_id,dynamic_policy_version,manual_override_id,manual_override_type,
            manual_override_value,manual_override_reason,manual_override_operator_id)
        VALUES(
            #{adjustmentId},#{stayId},#{stayDate},#{roomTypeId},#{rateAmount},#{rateSource},#{currency},
            #{dynamicPolicyId},#{dynamicPolicyVersion},#{manualOverrideId},#{manualOverrideType},
            #{manualOverrideValue},#{manualOverrideReason},#{manualOverrideOperatorId})
        """) @Options(useGeneratedKeys=true,keyProperty="id")
    int insertNight(ExtensionNightlyRate rate);
}
