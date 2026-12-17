package com.queueless.dto.response;

import com.queueless.domain.enums.PriorityLevel;
import com.queueless.domain.enums.TokenStatus;

import java.time.Instant;

public record ServiceHistoryDTO(
        Long id,
        Long tokenId,
        Long centreId,
        String centreName,
        Long serviceId,
        String serviceName,
        Long counterId,
        String counterCode,
        String customerName,
        String staffName,
        String operatingDate,
        String tokenNumber,
        PriorityLevel priorityLevel,
        TokenStatus finalStatus,
        int waitSeconds,
        int serviceSeconds,
        Instant completedAt
) {
}
