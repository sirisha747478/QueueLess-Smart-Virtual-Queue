package com.queueless.controller;

import com.queueless.dto.request.CancelTokenRequest;
import com.queueless.dto.request.JoinQueueRequest;
import com.queueless.dto.response.NotificationDTO;
import com.queueless.dto.response.QueueTokenDTO;
import com.queueless.dto.response.ServiceHistoryDTO;
import com.queueless.security.AuthUserPrincipal;
import com.queueless.service.NotificationService;
import com.queueless.service.QueueEngineService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/customer")
@Tag(name = "Customer Queue Portal")
public class CustomerController {

    private final QueueEngineService queueEngineService;
    private final NotificationService notificationService;

    public CustomerController(
            QueueEngineService queueEngineService,
            NotificationService notificationService
    ) {
        this.queueEngineService = queueEngineService;
        this.notificationService = notificationService;
    }

    @GetMapping("/tokens")
    @Operation(summary = "List active queue tokens held by the current customer")
    public Map<String, List<QueueTokenDTO>> getActiveTokens(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return Map.of("tokens", queueEngineService.getCustomerTokens(principal.getId()));
    }

    @PostMapping("/tokens/join")
    @Operation(summary = "Join a service queue and generate a unique digital token")
    public ResponseEntity<Map<String, QueueTokenDTO>> joinQueue(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @Valid @RequestBody JoinQueueRequest request
    ) {
        QueueTokenDTO token = queueEngineService.joinQueue(principal.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("token", token));
    }

    @PostMapping("/tokens/{id}/cancel")
    @Operation(summary = "Cancel an active digital token owned by the customer")
    public Map<String, QueueTokenDTO> cancelToken(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable("id") Long tokenId,
            @Valid @RequestBody(required = false) CancelTokenRequest request
    ) {
        QueueTokenDTO token = queueEngineService.cancelToken(principal.getId(), false, tokenId, request);
        return Map.of("token", token);
    }

    @GetMapping("/history")
    @Operation(summary = "Retrieve customer visit and service history")
    public Map<String, List<ServiceHistoryDTO>> getHistory(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return Map.of("history", queueEngineService.getCustomerHistory(principal.getId()));
    }

    @GetMapping("/notifications")
    @Operation(summary = "List in-app notifications for the current customer")
    public Map<String, List<NotificationDTO>> getNotifications(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return Map.of("notifications", notificationService.listForUser(principal.getId()));
    }

    @PatchMapping("/notifications/{id}/read")
    @Operation(summary = "Mark a single notification as read")
    public Map<String, NotificationDTO> markNotificationRead(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable("id") Long notificationId
    ) {
        return Map.of("notification", notificationService.markRead(principal.getId(), notificationId));
    }

    @PostMapping("/notifications/read-all")
    @Operation(summary = "Mark all customer notifications as read")
    public Map<String, Boolean> markAllRead(@AuthenticationPrincipal AuthUserPrincipal principal) {
        notificationService.markAllRead(principal.getId());
        return Map.of("updated", true);
    }
}
