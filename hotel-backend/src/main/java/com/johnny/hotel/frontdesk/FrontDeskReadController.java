package com.johnny.hotel.frontdesk;

import com.johnny.hotel.common.Result;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/staff")
@PreAuthorize("hasAnyRole('STAFF', 'MANAGER', 'OWNER', 'SUPER_ADMIN')")
@RequiredArgsConstructor
public class FrontDeskReadController {
    private final FrontDeskReadService reads;

    @GetMapping("/dashboard/front-desk")
    public Result<FrontDeskViews.Dashboard> dashboard(Authentication authentication) {
        return Result.success(reads.dashboard((Long) authentication.getDetails()));
    }

    @GetMapping("/rooms/board")
    public Result<FrontDeskViews.RoomBoard> rooms(Authentication authentication) {
        return Result.success(reads.roomBoard((Long) authentication.getDetails()));
    }
}
