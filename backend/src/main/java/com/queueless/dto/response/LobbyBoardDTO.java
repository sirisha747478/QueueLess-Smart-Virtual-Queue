package com.queueless.dto.response;

import com.queueless.domain.enums.CounterStatus;
import com.queueless.domain.enums.PriorityLevel;

import java.time.Instant;
import java.util.List;

public record LobbyBoardDTO(
        String operatingDate,
        Instant generatedAt,
        List<LobbyCentreDTO> centres
) {
    public record LobbyCentreDTO(
            Long id,
            String name,
            String category,
            String city,
            List<LobbyCounterCardDTO> counters,
            List<LobbyServiceQueueDTO> services
    ) {
    }

    public record LobbyCounterCardDTO(
            Long counterId,
            String counterCode,
            String counterName,
            Long serviceId,
            String serviceName,
            CounterStatus status,
            String currentTokenNumber,
            PriorityLevel currentTokenPriority,
            int recallCount,
            Instant calledAt
    ) {
    }

    public record LobbyServiceQueueDTO(
            Long serviceId,
            String serviceName,
            String prefix,
            int waitingCount,
            int onlineCounters,
            int estimatedWaitSeconds,
            List<NextTokenDTO> nextTokens
    ) {
    }

    public record NextTokenDTO(
            String tokenNumber,
            PriorityLevel priorityLevel,
            int position
    ) {
    }
}
