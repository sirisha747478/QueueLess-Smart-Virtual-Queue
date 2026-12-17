package com.queueless.dto.request;

import jakarta.validation.constraints.Size;

public record CancelTokenRequest(
        @Size(max = 240, message = "Reason must not exceed 240 characters.")
        String reason
) {
}
