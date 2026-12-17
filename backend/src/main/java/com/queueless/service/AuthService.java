package com.queueless.service;

import com.queueless.domain.entity.User;
import com.queueless.dto.request.BootstrapAdminRequest;
import com.queueless.dto.request.LoginRequest;
import com.queueless.dto.request.RegisterRequest;
import com.queueless.dto.request.UpdatePreferencesRequest;
import com.queueless.dto.response.AuthResponse;
import com.queueless.dto.response.SystemStatusDTO;
import com.queueless.dto.response.UserDTO;

public interface AuthService {

    SystemStatusDTO getSystemStatus();

    AuthResponse bootstrapAdmin(BootstrapAdminRequest request);

    AuthResponse register(RegisterRequest request);

    AuthResponse login(LoginRequest request);

    UserDTO getMe(Long userId);

    UserDTO updatePreferences(Long userId, UpdatePreferencesRequest request);

    UserDTO toUserDto(User user);
}
