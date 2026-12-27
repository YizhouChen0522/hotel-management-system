package com.johnny.hotel.stay;
import com.johnny.hotel.entity.Booking;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.time.LocalDate;
import java.util.List;
/** Caller holds the Room row inside a READ_COMMITTED transaction (or invokes outside a transaction).
 * Reusing the caller's connection avoids HikariCP connection-pool starvation deadlocks under concurrency. */
@Service @RequiredArgsConstructor
public class RoomConflictReader {
    private final RoomConflictMapper mapper;
    private final com.johnny.hotel.mapper.StayRoomAssignmentMapper assignments;
    /** Caller owns Booking and Stay; obtain current routing identity before locking physical rooms. */
    @Transactional(propagation=Propagation.REQUIRED,isolation=Isolation.READ_COMMITTED,readOnly=true)
    public com.johnny.hotel.entity.StayRoomAssignment activeAssignment(Long stayId){return assignments.activeIdentity(stayId);}
    @Transactional(propagation=Propagation.REQUIRED,isolation=Isolation.READ_COMMITTED,readOnly=true)
    public List<Booking> overlapping(Long room,Long excluded,LocalDate start,LocalDate end){return mapper.overlapping(room,excluded,start,end);}
    @Transactional(propagation=Propagation.REQUIRED,isolation=Isolation.READ_COMMITTED,readOnly=true)
    public List<Booking> arriving(Long room,Long excluded,LocalDate date){return mapper.arriving(room,excluded,date);}
}
