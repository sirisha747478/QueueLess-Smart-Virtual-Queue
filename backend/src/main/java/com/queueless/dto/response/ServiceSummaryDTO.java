package com.queueless.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

public record ServiceSummaryDTO(
        Long id,
        Long centreId,
        String code,
        String name,
        String description,
        String prefix,
        int avgServiceSeconds,
        int observedServiceSeconds,
        int maxDailyTokens,
        int issuedToday,
        int waitingCount,
        int onlineCounters,
        int totalCounters,
        String currentServingToken,
        int estimatedWaitSeconds,
        boolean priorityEnabled,
        @JsonProperty("isActive") boolean isActive
) {
}
