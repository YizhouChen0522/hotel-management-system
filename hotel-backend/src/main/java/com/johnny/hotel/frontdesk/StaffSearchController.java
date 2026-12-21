package com.johnny.hotel.frontdesk;

import com.johnny.hotel.common.Result;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/staff/search")
@PreAuthorize("hasAnyRole('STAFF', 'MANAGER', 'OWNER', 'SUPER_ADMIN')")
@RequiredArgsConstructor
public class StaffSearchController {
    private final StaffSearchService search;

    @GetMapping
    public Result<StaffSearchService.Match> exact(@RequestParam String type,
                                                   @RequestParam String value,
                                                   Authentication authentication) {
        return Result.success(search.exact((Long) authentication.getDetails(), type, value));
    }
}
