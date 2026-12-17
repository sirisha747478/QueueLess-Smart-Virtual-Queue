package com.queueless.service;

import com.queueless.domain.entity.QueueToken;
import com.queueless.dto.request.CancelTokenRequest;
import com.queueless.dto.request.JoinQueueRequest;
import com.queueless.dto.response.QueueTokenDTO;
import com.queueless.dto.response.ServiceHistoryDTO;

import java.time.LocalDate;
import java.util.List;

public interface QueueEngineService {

    int computeObservedServiceSeconds(Long serviceId, int fallbackAvgSeconds);

    List<QueueToken> fetchOrderedWaitingTokens(Long serviceId, LocalDate operatingDate, int priorityStreak);

    void recalculateServiceQueue(Long serviceId, LocalDate operatingDate, Integer streakOverride);

    QueueTokenDTO joinQueue(Long userId, JoinQueueRequest request);

    QueueTokenDTO cancelToken(Long actorUserId, boolean isAdmin, Long tokenId, CancelTokenRequest request);

    List<QueueTokenDTO> getCustomerTokens(Long userId);

    List<ServiceHistoryDTO> getCustomerHistory(Long userId);

    QueueTokenDTO toTokenDto(
            QueueToken token,
            Integer queuePosition,
            Integer waitingInService,
            String currentServingToken,
            Integer onlineCounters,
            boolean includeEmail
    );
}
