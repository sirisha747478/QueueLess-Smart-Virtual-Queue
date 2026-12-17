package com.queueless.controller;

import com.queueless.dto.response.LobbyBoardDTO;
import com.queueless.dto.response.ServiceCentreDTO;
import com.queueless.dto.response.SystemStatusDTO;
import com.queueless.service.AuthService;
import com.queueless.service.DirectoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@Tag(name = "Public Directory & Lobby Board")
public class PublicController {

    private final AuthService authService;
    private final DirectoryService directoryService;

    public PublicController(AuthService authService, DirectoryService directoryService) {
        this.authService = authService;
        this.directoryService = directoryService;
    }

    @GetMapping("/status")
    @Operation(summary = "Get system operating date and administrator bootstrap status")
    public SystemStatusDTO getStatus() {
        return authService.getSystemStatus();
    }

    @GetMapping("/centres")
    @Operation(summary = "List active service centres with live wait times and services")
    public Map<String, List<ServiceCentreDTO>> getCentres() {
        return Map.of("centres", directoryService.listServiceCentres(false));
    }

    @GetMapping("/board")
    @Operation(summary = "Fetch live lobby display board snapshot across active centres")
    public LobbyBoardDTO getBoard() {
        return directoryService.buildLobbyBoard();
    }

    @GetMapping("/schema/postgresql")
    @Operation(summary = "Download authoritative PostgreSQL DDL schema script")
    public ResponseEntity<String> getPostgreSqlSchema() {
        String sql = directoryService.getPostgreSqlSchema();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"queueless_postgresql_schema.sql\"")
                .contentType(MediaType.parseMediaType("application/sql; charset=utf-8"))
                .body(sql);
    }
}
