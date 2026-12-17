package com.queueless.dto.request;

import jakarta.validation.constraints.Size;

public record UpdateCounterRequest(
        Long serviceId,
        Long staffUserId,
        @Size(min = 2, max = 120)
        String name
) {
}
