package com.queueless.dto.request;

import com.queueless.domain.enums.PriorityLevel;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record OverridePriorityRequest(
        @NotNull(message = "Priority level is required.")
        PriorityLevel priorityLevel,

        @NotBlank(message = "Audit reason is required for priority overrides.")
        @Size(min = 4, max = 280, message = "Audit reason must be between 4 and 280 characters.")
        String reason
) {
}
