package com.queueless.controller;

import com.queueless.domain.enums.TokenStatus;
import com.queueless.dto.request.CompleteTokenRequest;
import com.queueless.dto.request.CounterStatusUpdateRequest;
import com.queueless.dto.response.StaffWorkspaceDTO;
import com.queueless.security.AuthUserPrincipal;
import com.queueless.service.CounterOperationsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/staff")
@Tag(name = "Counter Staff Desk")
public class StaffController {

    private final CounterOperationsService counterOperationsService;

    public StaffController(CounterOperationsService counterOperationsService) {
        this.counterOperationsService = counterOperationsService;
    }

    @GetMapping("/workspace")
    @Operation(summary = "Fetch assigned counter state, ordered queue, and recent completed services")
    public StaffWorkspaceDTO getWorkspace(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return counterOperationsService.getStaffWorkspace(principal.getId());
    }

    @PostMapping("/counter/call-next")
    @Operation(summary = "Call the next customer token using anti-starvation priority scheduling")
    public Map<String, StaffWorkspaceDTO> callNext(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return Map.of("workspace", counterOperationsService.callNext(principal.getId()));
    }

    @PostMapping("/counter/serve")
    @Operation(summary = "Mark the counter's active token as SERVED and update rolling ETA")
    public Map<String, StaffWorkspaceDTO> serveCurrent(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @Valid @RequestBody(required = false) CompleteTokenRequest request
    ) {
        return Map.of("workspace",
                counterOperationsService.completeCurrentToken(principal.getId(), TokenStatus.SERVED, request));
    }

    @PostMapping("/counter/skip")
    @Operation(summary = "Mark the counter's active token as SKIPPED when customer does not respond")
    public Map<String, StaffWorkspaceDTO> skipCurrent(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @Valid @RequestBody(required = false) CompleteTokenRequest request
    ) {
        return Map.of("workspace",
                counterOperationsService.completeCurrentToken(principal.getId(), TokenStatus.SKIPPED, request));
    }

    @PostMapping("/counter/recall")
    @Operation(summary = "Re-notify the active token holder and increment recall attempt counter")
    public Map<String, StaffWorkspaceDTO> recallCurrent(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return Map.of("workspace", counterOperationsService.recallCurrentToken(principal.getId()));
    }

    @PatchMapping("/counter/status")
    @Operation(summary = "Transition assigned counter between ONLINE, PAUSED, and OFFLINE with token handoff")
    public Map<String, StaffWorkspaceDTO> updateStatus(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @Valid @RequestBody CounterStatusUpdateRequest request
    ) {
        return Map.of("workspace",
                counterOperationsService.transitionCounterStatus(principal.getId(), null, false, request));
    }
}
