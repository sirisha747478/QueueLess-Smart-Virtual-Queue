package com.queueless.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateCentreRequest(
        @NotBlank(message = "Centre code is required.")
        @Size(min = 2, max = 32)
        String code,

        @NotBlank(message = "Centre name is required.")
        @Size(min = 2, max = 160)
        String name,

        @NotBlank(message = "Category is required.")
        @Size(min = 2, max = 80)
        String category,

        @NotBlank(message = "Address is required.")
        @Size(min = 4, max = 255)
        String address,

        @NotBlank(message = "City is required.")
        @Size(min = 2, max = 100)
        String city,

        @NotBlank(message = "Opening time is required.")
        @Pattern(regexp = "^\\d{2}:\\d{2}$", message = "Opening time must use HH:MM format.")
        String openingTime,

        @NotBlank(message = "Closing time is required.")
        @Pattern(regexp = "^\\d{2}:\\d{2}$", message = "Closing time must use HH:MM format.")
        String closingTime,

        @Min(value = 1, message = "Priority ratio must be between 1 and 10.")
        @Max(value = 10, message = "Priority ratio must be between 1 and 10.")
        Integer priorityRatio,

        String imageUrl
) {
}
