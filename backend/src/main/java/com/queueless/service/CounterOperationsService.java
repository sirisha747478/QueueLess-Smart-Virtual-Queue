package com.queueless.service;

import com.queueless.domain.enums.TokenStatus;
import com.queueless.dto.request.CompleteTokenRequest;
import com.queueless.dto.request.CounterStatusUpdateRequest;
import com.queueless.dto.response.StaffWorkspaceDTO;

public interface CounterOperationsService {

    StaffWorkspaceDTO getStaffWorkspace(Long staffUserId);

    StaffWorkspaceDTO callNext(Long staffUserId);

    StaffWorkspaceDTO completeCurrentToken(Long staffUserId, TokenStatus outcome, CompleteTokenRequest request);

    StaffWorkspaceDTO recallCurrentToken(Long staffUserId);

    StaffWorkspaceDTO transitionCounterStatus(
            Long actorUserId,
            Long counterId,
            boolean isAdmin,
            CounterStatusUpdateRequest request
    );
}
