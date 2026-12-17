package com.queueless.dto.response;

public record SystemStatusDTO(
        boolean adminClaimed,
        boolean adminManagedByEnv,
        String operatingDate
) {
}
