package com.queueless.dto.response;

public record AuthResponse(String token, UserDTO user) {
}
