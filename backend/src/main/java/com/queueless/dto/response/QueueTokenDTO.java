package com.queueless.dto.response;

import com.queueless.domain.enums.PriorityLevel;
import com.queueless.domain.enums.TokenStatus;

import java.time.Instant;

public record QueueTokenDTO(
        Long id,
        Long centreId,
        String centreName,
        String centreAddress,
        Long serviceId,
        String serviceName,
        String servicePrefix,
        Long userId,
        String customerName,
        String customerEmail,
        Long counterId,
        String counterCode,
        String counterName,
        String operatingDate,
        int sequenceNumber,
        String tokenNumber,
        PriorityLevel priorityLevel,
        String priorityReason,
        TokenStatus status,
        int recallCount,
        Integer queuePosition,
        Integer aheadCount,
        int waitingInService,
        String currentServingToken,
        int onlineCounters,
        int estimatedWaitSeconds,
        Instant joinedAt,
        Instant calledAt,
        Instant completedAt,
        Instant cancelledAt
) {
}
