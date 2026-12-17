package com.queueless.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateCounterRequest(
        @NotNull(message = "Centre ID is required.")
        Long centreId,

        @NotNull(message = "Service ID is required.")
        Long serviceId,

        Long staffUserId,

        @NotBlank(message = "Counter code is required.")
        @Size(min = 2, max = 32)
        String code,

        @NotBlank(message = "Counter name is required.")
        @Size(min = 2, max = 120)
        String name
) {
}
