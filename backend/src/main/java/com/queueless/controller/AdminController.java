package com.queueless.controller;

import com.queueless.dto.request.CancelTokenRequest;
import com.queueless.dto.request.CounterStatusUpdateRequest;
import com.queueless.dto.request.CreateCentreRequest;
import com.queueless.dto.request.CreateCounterRequest;
import com.queueless.dto.request.CreateServiceRequest;
import com.queueless.dto.request.CreateStaffUserRequest;
import com.queueless.dto.request.OverridePriorityRequest;
import com.queueless.dto.request.UpdateCentreRequest;
import com.queueless.dto.request.UpdateCounterRequest;
import com.queueless.dto.request.UpdateServiceRequest;
import com.queueless.dto.request.UpdateUserStatusRequest;
import com.queueless.dto.response.AdminOverviewDTO;
import com.queueless.dto.response.CounterDTO;
import com.queueless.dto.response.QueueEventDTO;
import com.queueless.dto.response.QueueTokenDTO;
import com.queueless.dto.response.ReportSummaryDTO;
import com.queueless.dto.response.ServiceCentreDTO;
import com.queueless.dto.response.ServiceSummaryDTO;
import com.queueless.dto.response.UserDTO;
import com.queueless.security.AuthUserPrincipal;
import com.queueless.service.AdminService;
import com.queueless.service.DirectoryService;
import com.queueless.service.QueueEngineService;
import com.queueless.service.ReportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@Tag(name = "Administrator Management & Analytics")
public class AdminController {

    private final AdminService adminService;
    private final DirectoryService directoryService;
    private final QueueEngineService queueEngineService;
    private final ReportService reportService;

    public AdminController(
            AdminService adminService,
            DirectoryService directoryService,
            QueueEngineService queueEngineService,
            ReportService reportService
    ) {
        this.adminService = adminService;
        this.directoryService = directoryService;
        this.queueEngineService = queueEngineService;
        this.reportService = reportService;
    }

    @GetMapping("/overview")
    @Operation(summary = "Get daily KPIs, hourly throughput, 7-day trend, and service breakdown")
    public AdminOverviewDTO getOverview() {
        return adminService.getOverview();
    }

    @GetMapping("/centres")
    @Operation(summary = "List all service centres including archived locations")
    public Map<String, List<ServiceCentreDTO>> getCentres() {
        return Map.of("centres", directoryService.listServiceCentres(true));
    }

    @PostMapping("/centres")
    @Operation(summary = "Create a new service centre")
    public ResponseEntity<Map<String, ServiceCentreDTO>> createCentre(
            @Valid @RequestBody CreateCentreRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("centre", adminService.createCentre(request)));
    }

    @PatchMapping("/centres/{id}")
    @Operation(summary = "Update or archive/activate a service centre")
    public Map<String, ServiceCentreDTO> updateCentre(
            @PathVariable("id") Long centreId,
            @Valid @RequestBody UpdateCentreRequest request
    ) {
        return Map.of("centre", adminService.updateCentre(centreId, request));
    }

    @PostMapping("/services")
    @Operation(summary = "Create a new service category under a centre")
    public ResponseEntity<Map<String, ServiceSummaryDTO>> createService(
            @Valid @RequestBody CreateServiceRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("service", adminService.createService(request)));
    }

    @PatchMapping("/services/{id}")
    @Operation(summary = "Update or pause/activate a service category")
    public Map<String, ServiceSummaryDTO> updateService(
            @PathVariable("id") Long serviceId,
            @Valid @RequestBody UpdateServiceRequest request
    ) {
        return Map.of("service", adminService.updateService(serviceId, request));
    }

    @GetMapping("/counters")
    @Operation(summary = "List all service counters across centres")
    public Map<String, List<CounterDTO>> getCounters() {
        return Map.of("counters", adminService.listCounters());
    }

    @PostMapping("/counters")
    @Operation(summary = "Create a service counter and optionally bind staff")
    public ResponseEntity<Map<String, CounterDTO>> createCounter(
            @Valid @RequestBody CreateCounterRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("counter", adminService.createCounter(request)));
    }

    @PatchMapping("/counters/{id}")
    @Operation(summary = "Update counter details, service lane, or assigned staff")
    public Map<String, CounterDTO> updateCounter(
            @PathVariable("id") Long counterId,
            @Valid @RequestBody UpdateCounterRequest request
    ) {
        return Map.of("counter", adminService.updateCounter(counterId, request));
    }

    @PatchMapping("/counters/{id}/status")
    @Operation(summary = "Set counter status with safe active-token reassignment or return-to-queue")
    public Map<String, CounterDTO> updateCounterStatus(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable("id") Long counterId,
            @Valid @RequestBody CounterStatusUpdateRequest request
    ) {
        return Map.of("counter", adminService.setCounterStatus(principal.getId(), counterId, request));
    }

    @GetMapping("/queues")
    @Operation(summary = "Monitor queue tokens filtered by status and/or centre")
    public Map<String, List<QueueTokenDTO>> getQueues(
            @RequestParam(value = "status", defaultValue = "ACTIVE") String status,
            @RequestParam(value = "centreId", required = false) Long centreId
    ) {
        return Map.of("tokens", adminService.listQueues(status, centreId));
    }

    @PatchMapping("/tokens/{id}/priority")
    @Operation(summary = "Override a waiting token's priority level with mandatory audit reason")
    public Map<String, QueueTokenDTO> overrideTokenPriority(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable("id") Long tokenId,
            @Valid @RequestBody OverridePriorityRequest request
    ) {
        return Map.of("token", adminService.overrideTokenPriority(principal.getId(), tokenId, request));
    }

    @PostMapping("/tokens/{id}/cancel")
    @Operation(summary = "Cancel any active queue token from the admin console")
    public Map<String, QueueTokenDTO> cancelToken(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable("id") Long tokenId,
            @Valid @RequestBody(required = false) CancelTokenRequest request
    ) {
        return Map.of("token", queueEngineService.cancelToken(principal.getId(), true, tokenId, request));
    }

    @GetMapping("/users")
    @Operation(summary = "List login-capable customer, staff, and admin accounts")
    public Map<String, List<UserDTO>> getUsers() {
        return Map.of("users", adminService.listLoginUsers());
    }

    @PostMapping("/users/staff")
    @Operation(summary = "Provision a new counter staff account")
    public ResponseEntity<Map<String, UserDTO>> createStaffUser(
            @Valid @RequestBody CreateStaffUserRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("user", adminService.createStaffUser(request)));
    }

    @PatchMapping("/users/{id}/status")
    @Operation(summary = "Activate or deactivate a customer or staff account")
    public Map<String, UserDTO> updateUserStatus(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable("id") Long userId,
            @Valid @RequestBody UpdateUserStatusRequest request
    ) {
        return Map.of("user", adminService.updateUserStatus(principal.getId(), userId, request));
    }

    @GetMapping("/events")
    @Operation(summary = "Query immutable queue lifecycle audit events")
    public Map<String, List<QueueEventDTO>> getEvents(
            @RequestParam(value = "eventType", required = false) String eventType,
            @RequestParam(value = "limit", defaultValue = "80") int limit
    ) {
        return Map.of("events", adminService.listEvents(eventType, limit));
    }

    @GetMapping("/reports")
    @Operation(summary = "Build daily or weekly aggregated queue performance report")
    public ReportSummaryDTO getReports(@RequestParam(value = "range", defaultValue = "weekly") String range) {
        return reportService.buildReportSummary(range);
    }

    @GetMapping("/reports/export")
    @Operation(summary = "Export formula-sanitized CSV report for daily or weekly range")
    public ResponseEntity<String> exportReportCsv(
            @RequestParam(value = "range", defaultValue = "weekly") String range
    ) {
        String normalizedRange = "weekly".equalsIgnoreCase(range) ? "weekly" : "daily";
        String csv = reportService.exportReportCsv(normalizedRange);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"queueless-" + normalizedRange + "-report.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=utf-8"))
                .body(csv);
    }
}
