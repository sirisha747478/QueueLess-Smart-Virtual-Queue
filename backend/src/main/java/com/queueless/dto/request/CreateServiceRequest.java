package com.queueless.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateServiceRequest(
        @NotNull(message = "Centre ID is required.")
        Long centreId,

        @NotBlank(message = "Service code is required.")
        @Size(min = 2, max = 48)
        String code,

        @NotBlank(message = "Service name is required.")
        @Size(min = 2, max = 140)
        String name,

        @NotBlank(message = "Description is required.")
        @Size(min = 4, max = 400)
        String description,

        @NotBlank(message = "Token prefix is required.")
        @Pattern(regexp = "^[A-Za-z0-9]{1,5}$", message = "Token prefix must be 1–5 alphanumeric characters.")
        String prefix,

        @Min(value = 60, message = "Average service duration must be at least 60 seconds.")
        @Max(value = 7200, message = "Average service duration must not exceed 7200 seconds.")
        Integer avgServiceSeconds,

        @Min(value = 1, message = "Max daily tokens must be at least 1.")
        @Max(value = 5000, message = "Max daily tokens must not exceed 5000.")
        Integer maxDailyTokens,

        Boolean priorityEnabled
) {
}
