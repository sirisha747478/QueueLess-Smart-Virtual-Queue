package com.queueless.controller;

import com.queueless.dto.request.BootstrapAdminRequest;
import com.queueless.dto.request.LoginRequest;
import com.queueless.dto.request.RegisterRequest;
import com.queueless.dto.request.UpdatePreferencesRequest;
import com.queueless.dto.response.AuthResponse;
import com.queueless.dto.response.UserDTO;
import com.queueless.security.AuthUserPrincipal;
import com.queueless.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentication & Preferences")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/bootstrap-admin")
    @Operation(summary = "One-time first-run administrator initialization")
    public ResponseEntity<AuthResponse> bootstrapAdmin(@Valid @RequestBody BootstrapAdminRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.bootstrapAdmin(request));
    }

    @PostMapping("/register")
    @Operation(summary = "Register a new customer account")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate customer, staff, or administrator credentials")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @GetMapping("/me")
    @Operation(summary = "Return the currently authenticated user profile")
    public Map<String, UserDTO> me(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return Map.of("user", authService.getMe(principal.getId()));
    }

    @PatchMapping("/preferences")
    @Operation(summary = "Update user notification alert preferences")
    public Map<String, UserDTO> updatePreferences(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @Valid @RequestBody UpdatePreferencesRequest request
    ) {
        return Map.of("user", authService.updatePreferences(principal.getId(), request));
    }
}
