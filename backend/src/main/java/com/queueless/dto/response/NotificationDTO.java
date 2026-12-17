package com.queueless.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.queueless.domain.enums.NotificationType;

import java.time.Instant;

public record NotificationDTO(
        Long id,
        Long userId,
        Long tokenId,
        NotificationType type,
        String title,
        String message,
        String channel,
        @JsonProperty("isRead") boolean isRead,
        Instant createdAt
) {
}
