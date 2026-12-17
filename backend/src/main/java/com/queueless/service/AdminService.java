package com.queueless.service;

import com.queueless.dto.request.CounterStatusUpdateRequest;
import com.queueless.dto.request.CreateCentreRequest;
import com.queueless.dto.request.CreateCounterRequest;
import com.queueless.dto.request.CreateServiceRequest;
import com.queueless.dto.request.CreateStaffUserRequest;
import com.queueless.dto.request.OverridePriorityRequest;
import com.queueless.dto.request.UpdateCentreRequest;
import com.queueless.dto.request.UpdateCounterRequest;
import com.queueless.dto.request.UpdateServiceRequest;
import com.queueless.dto.request.UpdateUserStatusRequest;
import com.queueless.dto.response.AdminOverviewDTO;
import com.queueless.dto.response.CounterDTO;
import com.queueless.dto.response.QueueEventDTO;
import com.queueless.dto.response.QueueTokenDTO;
import com.queueless.dto.response.ServiceCentreDTO;
import com.queueless.dto.response.ServiceSummaryDTO;
import com.queueless.dto.response.UserDTO;

import java.util.List;

public interface AdminService {

    AdminOverviewDTO getOverview();

    ServiceCentreDTO createCentre(CreateCentreRequest request);

    ServiceCentreDTO updateCentre(Long centreId, UpdateCentreRequest request);

    ServiceSummaryDTO createService(CreateServiceRequest request);

    ServiceSummaryDTO updateService(Long serviceId, UpdateServiceRequest request);

    List<CounterDTO> listCounters();

    CounterDTO createCounter(CreateCounterRequest request);

    CounterDTO updateCounter(Long counterId, UpdateCounterRequest request);

    CounterDTO setCounterStatus(Long adminUserId, Long counterId, CounterStatusUpdateRequest request);

    List<QueueTokenDTO> listQueues(String statusFilter, Long centreId);

    QueueTokenDTO overrideTokenPriority(Long adminUserId, Long tokenId, OverridePriorityRequest request);

    List<UserDTO> listLoginUsers();

    UserDTO createStaffUser(CreateStaffUserRequest request);

    UserDTO updateUserStatus(Long adminUserId, Long targetUserId, UpdateUserStatusRequest request);

    List<QueueEventDTO> listEvents(String eventType, int limit);
}
