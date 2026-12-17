package com.queueless.dto.response;

import com.queueless.domain.enums.CounterStatus;
import com.queueless.domain.enums.PriorityLevel;
import com.queueless.domain.enums.TokenStatus;

import java.time.Instant;

public record CounterDTO(
        Long id,
        Long centreId,
        String centreName,
        Long serviceId,
        String serviceName,
        String servicePrefix,
        Long staffUserId,
        String staffName,
        String staffEmail,
        String code,
        String name,
        CounterStatus status,
        int priorityStreak,
        Long currentTokenId,
        String currentTokenNumber,
        TokenStatus currentTokenStatus,
        PriorityLevel currentTokenPriority,
        String currentTokenCustomerName,
        int currentTokenRecallCount,
        Instant currentTokenCalledAt,
        Instant currentTokenJoinedAt,
        int waitingCount,
        int servedToday,
        Instant updatedAt
) {
}
