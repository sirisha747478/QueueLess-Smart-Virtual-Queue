package com.queueless.dto.request;

import jakarta.validation.constraints.Size;

public record CompleteTokenRequest(
        Long tokenId,

        @Size(max = 240, message = "Notes must not exceed 240 characters.")
        String notes
) {
}
