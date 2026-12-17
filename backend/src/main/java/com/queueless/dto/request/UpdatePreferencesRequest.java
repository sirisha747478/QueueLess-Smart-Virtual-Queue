package com.queueless.dto.request;

import jakarta.validation.constraints.NotNull;

public record UpdatePreferencesRequest(
        @NotNull(message = "emailNotificationsEnabled is required.")
        Boolean emailNotificationsEnabled
) {
}
