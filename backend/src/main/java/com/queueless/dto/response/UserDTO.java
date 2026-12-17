package com.queueless.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.queueless.domain.enums.RoleName;

import java.time.Instant;

public record UserDTO(
        Long id,
        RoleName role,
        String fullName,
        String email,
        String phone,
        @JsonProperty("isActive") boolean isActive,
        boolean emailNotificationsEnabled,
        Long assignedCounterId,
        String assignedCounterCode,
        String assignedCounterName,
        String assignedCentreName,
        Instant createdAt
) {
}
