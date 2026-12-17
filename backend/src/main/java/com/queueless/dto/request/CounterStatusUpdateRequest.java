package com.queueless.dto.request;

import com.queueless.domain.enums.CounterStatus;
import jakarta.validation.constraints.NotNull;

public record CounterStatusUpdateRequest(
        @NotNull(message = "Counter status is required.")
        CounterStatus status,

        Long reassignCounterId,

        Boolean returnTokenToQueue
) {
}
