package com.queueless.dto.response;

import java.util.List;

public record StaffWorkspaceDTO(
        CounterDTO counter,
        int priorityRatio,
        List<AlternativeCounterDTO> alternativeCounters,
        List<QueueTokenDTO> waitingQueue,
        List<ServiceHistoryDTO> recentCompleted
) {
    public record AlternativeCounterDTO(
            Long id,
            String code,
            String name,
            String staffName
    ) {
    }
}
