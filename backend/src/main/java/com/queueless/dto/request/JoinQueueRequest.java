package com.queueless.dto.request;

import com.queueless.domain.enums.PriorityLevel;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record JoinQueueRequest(
        @NotNull(message = "Service ID is required.")
        Long serviceId,

        PriorityLevel priorityLevel,

        @Size(max = 280, message = "Priority reason must not exceed 280 characters.")
        String priorityReason
) {
}
