package com.queueless.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record ServiceCentreDTO(
        Long id,
        String code,
        String name,
        String category,
        String address,
        String city,
        String openingTime,
        String closingTime,
        int priorityRatio,
        @JsonProperty("isActive") boolean isActive,
        String imageUrl,
        int waitingTotal,
        int onlineCounters,
        int totalCounters,
        int servedToday,
        List<ServiceSummaryDTO> services
) {
}
