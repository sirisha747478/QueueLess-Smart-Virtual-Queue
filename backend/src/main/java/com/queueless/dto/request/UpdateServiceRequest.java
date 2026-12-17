package com.queueless.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateServiceRequest(
        @Size(min = 2, max = 48)
        String code,

        @Size(min = 2, max = 140)
        String name,

        @Size(min = 4, max = 400)
        String description,

        @Pattern(regexp = "^[A-Za-z0-9]{1,5}$", message = "Token prefix must be 1–5 alphanumeric characters.")
        String prefix,

        @Min(60)
        @Max(7200)
        Integer avgServiceSeconds,

        @Min(1)
        @Max(5000)
        Integer maxDailyTokens,

        Boolean priorityEnabled,

        Boolean isActive
) {
}
