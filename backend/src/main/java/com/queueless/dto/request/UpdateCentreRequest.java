package com.queueless.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateCentreRequest(
        @Size(min = 2, max = 32)
        String code,

        @Size(min = 2, max = 160)
        String name,

        @Size(min = 2, max = 80)
        String category,

        @Size(min = 4, max = 255)
        String address,

        @Size(min = 2, max = 100)
        String city,

        @Pattern(regexp = "^\\d{2}:\\d{2}$", message = "Opening time must use HH:MM format.")
        String openingTime,

        @Pattern(regexp = "^\\d{2}:\\d{2}$", message = "Closing time must use HH:MM format.")
        String closingTime,

        @Min(1)
        @Max(10)
        Integer priorityRatio,

        Boolean isActive,

        String imageUrl
) {
}
