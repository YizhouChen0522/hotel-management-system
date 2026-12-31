package com.johnny.hotel.frontdesk;

import com.johnny.hotel.common.Result;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/staff")
@PreAuthorize("hasAnyRole('STAFF', 'MANAGER', 'OWNER', 'SUPER_ADMIN')")
@RequiredArgsConstructor
public class FrontDeskReadController {
    private final FrontDeskReadService reads;
    private final RoomTimelineService timeline;

    @GetMapping("/dashboard/front-desk")
    public Result<FrontDeskViews.Dashboard> dashboard(Authentication authentication) {
        return Result.success(reads.dashboard((Long) authentication.getDetails()));
    }

    @GetMapping("/rooms/board")
    public Result<FrontDeskViews.RoomBoard> rooms(Authentication authentication) {
        return Result.success(reads.roomBoard((Long) authentication.getDetails()));
    }

    @GetMapping("/rooms/timeline")
    public Result<RoomTimelineViews.Timeline> timeline(Authentication authentication,
            @RequestParam(required = false) LocalDate start,
            @RequestParam(required = false) Integer days,
            @RequestParam(required = false) Long roomId,
            @RequestParam(required = false) String roomNumber,
            @RequestParam(required = false) Long roomTypeId,
            @RequestParam(required = false) Integer page) {
        return Result.success(timeline.read((Long) authentication.getDetails(),
                start, days, roomId, roomNumber, roomTypeId, page));
    }
}
