package com.queueless.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record BootstrapAdminRequest(
        @NotBlank(message = "Administrator name is required.")
        @Size(min = 2, max = 120, message = "Full name must be between 2 and 120 characters.")
        String fullName,

        @NotBlank(message = "Administrator email is required.")
        @Email(message = "Enter a valid email address.")
        @Size(max = 180)
        String email,

        @NotBlank(message = "Password is required.")
        @Size(min = 8, max = 120, message = "Password must be at least 8 characters.")
        String password
) {
}
