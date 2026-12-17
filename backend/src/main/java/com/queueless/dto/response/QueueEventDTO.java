package com.queueless.dto.response;

import com.queueless.domain.enums.RoleName;

import java.time.Instant;

public record QueueEventDTO(
        Long id,
        Long tokenId,
        String tokenNumber,
        Long counterId,
        String counterCode,
        String serviceName,
        String centreName,
        Long actorUserId,
        String actorName,
        RoleName actorRole,
        String eventType,
        String previousStatus,
        String newStatus,
        String notes,
        Instant createdAt
) {
}
