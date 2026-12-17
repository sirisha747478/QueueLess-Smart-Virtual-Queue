package com.queueless.service.impl;

import com.queueless.domain.entity.QueueEvent;
import com.queueless.domain.entity.QueueToken;
import com.queueless.domain.entity.ServiceCategory;
import com.queueless.domain.entity.ServiceCounter;
import com.queueless.domain.entity.ServiceHistory;
import com.queueless.domain.entity.User;
import com.queueless.domain.enums.CounterStatus;
import com.queueless.domain.enums.NotificationType;
import com.queueless.domain.enums.PriorityLevel;
import com.queueless.domain.enums.TokenStatus;
import com.queueless.dto.request.CompleteTokenRequest;
import com.queueless.dto.request.CounterStatusUpdateRequest;
import com.queueless.dto.response.CounterDTO;
import com.queueless.dto.response.QueueTokenDTO;
import com.queueless.dto.response.ServiceHistoryDTO;
import com.queueless.dto.response.StaffWorkspaceDTO;
import com.queueless.exception.ApiException;
import com.queueless.repository.QueueEventRepository;
import com.queueless.repository.QueueTokenRepository;
import com.queueless.repository.ServiceCategoryRepository;
import com.queueless.repository.ServiceCounterRepository;
import com.queueless.repository.ServiceHistoryRepository;
import com.queueless.repository.UserRepository;
import com.queueless.service.CounterOperationsService;
import com.queueless.service.NotificationService;
import com.queueless.service.QueueEngineService;
import com.queueless.websocket.WebSocketSessionRegistry;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

@Service
public class CounterOperationsServiceImpl implements CounterOperationsService {

    private final ServiceCounterRepository counterRepository;
    private final ServiceCategoryRepository serviceRepository;
    private final QueueTokenRepository tokenRepository;
    private final QueueEventRepository eventRepository;
    private final ServiceHistoryRepository historyRepository;
    private final UserRepository userRepository;
    private final QueueEngineService queueEngineService;
    private final NotificationService notificationService;
    private final WebSocketSessionRegistry webSocketRegistry;

    public CounterOperationsServiceImpl(
            ServiceCounterRepository counterRepository,
            ServiceCategoryRepository serviceRepository,
            QueueTokenRepository tokenRepository,
            QueueEventRepository eventRepository,
            ServiceHistoryRepository historyRepository,
            UserRepository userRepository,
            QueueEngineService queueEngineService,
            NotificationService notificationService,
            WebSocketSessionRegistry webSocketRegistry
    ) {
        this.counterRepository = counterRepository;
        this.serviceRepository = serviceRepository;
        this.tokenRepository = tokenRepository;
        this.eventRepository = eventRepository;
        this.historyRepository = historyRepository;
        this.userRepository = userRepository;
        this.queueEngineService = queueEngineService;
        this.notificationService = notificationService;
        this.webSocketRegistry = webSocketRegistry;
    }

    @Override
    @Transactional(readOnly = true)
    public StaffWorkspaceDTO getStaffWorkspace(Long staffUserId) {
        ServiceCounter counter = counterRepository.findByStaffUserIdWithDetails(staffUserId).orElse(null);
        if (counter == null) {
            return new StaffWorkspaceDTO(null, 2, List.of(), List.of(), List.of());
        }
        return buildWorkspace(counter);
    }

    @Override
    @Transactional
    public StaffWorkspaceDTO callNext(Long staffUserId) {
        ServiceCounter counter = requireAssignedCounterForUpdate(staffUserId);
        if (counter.getStatus() != CounterStatus.ONLINE) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "COUNTER_NOT_ONLINE",
                    "Resume your counter to ONLINE status before calling the next customer."
            );
        }
        if (counter.getCurrentToken() != null) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "COUNTER_BUSY",
                    "Complete or skip the current active token before calling the next customer."
            );
        }

        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        ServiceCategory service = serviceRepository.findByIdForUpdate(counter.getService().getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found."));

        List<QueueToken> ordered = queueEngineService.fetchOrderedWaitingTokens(
                service.getId(), today, counter.getPriorityStreak());
        if (ordered.isEmpty()) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "QUEUE_EMPTY",
                    "No customers are currently waiting in this service queue."
            );
        }

        QueueToken nextToken = tokenRepository.findByIdForUpdate(ordered.get(0).getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TOKEN_NOT_FOUND", "Next token unavailable."));

        if (nextToken.getStatus() != TokenStatus.WAITING) {
            throw new ApiException(HttpStatus.CONFLICT, "TOKEN_CONFLICT", "Token was already claimed by another counter.");
        }

        Instant now = Instant.now();
        nextToken.setCounter(counter);
        nextToken.setStatus(TokenStatus.CALLED);
        nextToken.setCalledAt(now);
        nextToken.setEstimatedWaitSeconds(0);
        nextToken = tokenRepository.save(nextToken);

        if (nextToken.getPriorityLevel() == PriorityLevel.PRIORITY) {
            counter.setPriorityStreak(counter.getPriorityStreak() + 1);
        } else if (nextToken.getPriorityLevel() == PriorityLevel.NORMAL) {
            counter.setPriorityStreak(0);
        }
        counter.setCurrentToken(nextToken);
        counterRepository.save(counter);

        User staffActor = userRepository.findById(staffUserId).orElse(counter.getStaffUser());
        QueueEvent event = new QueueEvent();
        event.setToken(nextToken);
        event.setCounter(counter);
        event.setActorUser(staffActor);
        event.setEventType("TOKEN_CALLED");
        event.setPreviousStatus(TokenStatus.WAITING.name());
        event.setNewStatus(TokenStatus.CALLED.name());
        event.setNotes("Called to " + counter.getCode() + " (" + counter.getName() + ")");
        eventRepository.save(event);

        notificationService.createNotification(
                nextToken.getUser(),
                nextToken,
                NotificationType.TOKEN_CALLED,
                "Now serving " + nextToken.getTokenNumber() + " at " + counter.getCode(),
                "Please proceed to " + counter.getName() + " (" + counter.getCode() + ") for " + service.getName() + "."
        );

        queueEngineService.recalculateServiceQueue(service.getId(), today, counter.getPriorityStreak());

        webSocketRegistry.broadcastQueueUpdated(
                "TOKEN_CALLED",
                counter.getCentre().getId(),
                service.getId(),
                counter.getId(),
                nextToken.getTokenNumber()
        );

        return buildWorkspace(counter);
    }

    @Override
    @Transactional
    public StaffWorkspaceDTO completeCurrentToken(Long staffUserId, TokenStatus outcome, CompleteTokenRequest request) {
        if (outcome != TokenStatus.SERVED && outcome != TokenStatus.SKIPPED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_OUTCOME", "Unsupported completion outcome.");
        }

        ServiceCounter counter = requireAssignedCounterForUpdate(staffUserId);
        QueueToken activeRef = counter.getCurrentToken();
        if (activeRef == null) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "NO_ACTIVE_TOKEN",
                    "There is no active token assigned to your counter."
            );
        }

        QueueToken token = tokenRepository.findByIdForUpdate(activeRef.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TOKEN_NOT_FOUND", "Active token not found."));

        if (request != null && request.tokenId() != null && !request.tokenId().equals(token.getId())) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "TOKEN_MISMATCH",
                    "Your counter state changed; refresh before completing this token."
            );
        }
        if (token.getStatus().isTerminal()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "TOKEN_ALREADY_FINALIZED",
                    "This token has already been completed."
            );
        }

        TokenStatus previousStatus = token.getStatus();
        Instant now = Instant.now();
        Instant calledOrJoined = token.getCalledAt() != null ? token.getCalledAt() : token.getJoinedAt();
        int waitSeconds = (int) Math.max(0, Duration.between(token.getJoinedAt(), calledOrJoined).getSeconds());
        int serviceSeconds = outcome == TokenStatus.SERVED
                ? (int) Math.max(1, Duration.between(calledOrJoined, now).getSeconds())
                : 0;

        counter.setCurrentToken(null);
        counterRepository.save(counter);

        token.setStatus(outcome);
        token.setCompletedAt(now);
        token.setEstimatedWaitSeconds(0);
        token = tokenRepository.save(token);

        User staffActor = userRepository.findById(staffUserId).orElse(counter.getStaffUser());

        ServiceHistory history = new ServiceHistory();
        history.setToken(token);
        history.setCentre(token.getCentre());
        history.setService(token.getService());
        history.setCounter(counter);
        history.setUser(token.getUser());
        history.setStaffUser(staffActor);
        history.setOperatingDate(token.getOperatingDate());
        history.setTokenNumber(token.getTokenNumber());
        history.setPriorityLevel(token.getPriorityLevel());
        history.setFinalStatus(outcome);
        history.setWaitSeconds(waitSeconds);
        history.setServiceSeconds(serviceSeconds);
        history.setCompletedAt(now);
        historyRepository.save(history);

        String eventType = outcome == TokenStatus.SERVED ? "TOKEN_SERVED" : "TOKEN_SKIPPED";
        String notes = request != null && request.notes() != null && !request.notes().isBlank()
                ? request.notes().trim()
                : (outcome == TokenStatus.SERVED
                        ? "Served at " + counter.getCode()
                        : "Skipped at " + counter.getCode() + " (no response)");

        QueueEvent event = new QueueEvent();
        event.setToken(token);
        event.setCounter(counter);
        event.setActorUser(staffActor);
        event.setEventType(eventType);
        event.setPreviousStatus(previousStatus.name());
        event.setNewStatus(outcome.name());
        event.setNotes(notes);
        eventRepository.save(event);

        if (outcome == TokenStatus.SKIPPED) {
            notificationService.createNotification(
                    token.getUser(),
                    token,
                    NotificationType.TOKEN_SKIPPED,
                    "Token skipped: " + token.getTokenNumber(),
                    "Your token was marked skipped at " + counter.getName() + " after no response."
            );
        }

        queueEngineService.recalculateServiceQueue(
                token.getService().getId(),
                token.getOperatingDate(),
                counter.getPriorityStreak()
        );

        webSocketRegistry.broadcastQueueUpdated(
                eventType,
                counter.getCentre().getId(),
                token.getService().getId(),
                counter.getId(),
                token.getTokenNumber()
        );

        return buildWorkspace(counter);
    }

    @Override
    @Transactional
    public StaffWorkspaceDTO recallCurrentToken(Long staffUserId) {
        ServiceCounter counter = requireAssignedCounterForUpdate(staffUserId);
        QueueToken activeRef = counter.getCurrentToken();
        if (activeRef == null) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "NO_ACTIVE_TOKEN",
                    "There is no active token assigned to recall."
            );
        }

        QueueToken token = tokenRepository.findByIdForUpdate(activeRef.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TOKEN_NOT_FOUND", "Active token not found."));

        token.setRecallCount(token.getRecallCount() + 1);
        token = tokenRepository.save(token);

        User staffActor = userRepository.findById(staffUserId).orElse(counter.getStaffUser());
        QueueEvent event = new QueueEvent();
        event.setToken(token);
        event.setCounter(counter);
        event.setActorUser(staffActor);
        event.setEventType("TOKEN_RECALLED");
        event.setPreviousStatus(token.getStatus().name());
        event.setNewStatus(token.getStatus().name());
        event.setNotes("Recall #" + token.getRecallCount() + " issued at " + counter.getCode());
        eventRepository.save(event);

        notificationService.createNotification(
                token.getUser(),
                token,
                NotificationType.TOKEN_RECALLED,
                "Final call: " + token.getTokenNumber() + " at " + counter.getCode(),
                "Counter " + counter.getName() + " is recalling your token (Attempt #" + token.getRecallCount() + ")."
        );

        webSocketRegistry.broadcastQueueUpdated(
                "TOKEN_RECALLED",
                counter.getCentre().getId(),
                token.getService().getId(),
                counter.getId(),
                token.getTokenNumber()
        );

        return buildWorkspace(counter);
    }

    @Override
    @Transactional
    public StaffWorkspaceDTO transitionCounterStatus(
            Long actorUserId,
            Long counterId,
            boolean isAdmin,
            CounterStatusUpdateRequest request
    ) {
        ServiceCounter counter = isAdmin
                ? counterRepository.findByIdForUpdate(counterId)
                        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "COUNTER_NOT_FOUND", "Counter not found."))
                : requireAssignedCounterForUpdate(actorUserId);

        User actor = userRepository.findById(actorUserId).orElse(null);
        CounterStatus previousStatus = counter.getStatus();
        CounterStatus nextStatus = request.status();
        QueueToken activeRef = counter.getCurrentToken();

        if (nextStatus == CounterStatus.OFFLINE && activeRef != null) {
            QueueToken activeToken = tokenRepository.findByIdForUpdate(activeRef.getId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TOKEN_NOT_FOUND", "Active token not found."));

            if (request.reassignCounterId() != null) {
                ServiceCounter targetCounter = counterRepository.findByIdForUpdate(request.reassignCounterId())
                        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TARGET_COUNTER_NOT_FOUND", "Target counter not found."));

                if (targetCounter.getId().equals(counter.getId())
                        || !targetCounter.getService().getId().equals(counter.getService().getId())) {
                    throw new ApiException(
                            HttpStatus.BAD_REQUEST,
                            "INVALID_REASSIGNMENT",
                            "Target counter must belong to the same service."
                    );
                }
                if (targetCounter.getStatus() != CounterStatus.ONLINE || targetCounter.getCurrentToken() != null) {
                    throw new ApiException(
                            HttpStatus.CONFLICT,
                            "TARGET_COUNTER_UNAVAILABLE",
                            "Target counter must be ONLINE and idle to accept a reassigned token."
                    );
                }

                counter.setCurrentToken(null);
                targetCounter.setCurrentToken(activeToken);
                activeToken.setCounter(targetCounter);
                tokenRepository.save(activeToken);
                counterRepository.save(targetCounter);

                QueueEvent event = new QueueEvent();
                event.setToken(activeToken);
                event.setCounter(targetCounter);
                event.setActorUser(actor);
                event.setEventType("TOKEN_REASSIGNED");
                event.setPreviousStatus(activeToken.getStatus().name());
                event.setNewStatus(activeToken.getStatus().name());
                event.setNotes("Reassigned from " + counter.getCode() + " to " + targetCounter.getCode());
                eventRepository.save(event);

                notificationService.createNotification(
                        activeToken.getUser(),
                        activeToken,
                        NotificationType.TOKEN_REASSIGNED,
                        "Counter updated for " + activeToken.getTokenNumber(),
                        "Your token has been reassigned to " + targetCounter.getName() + " (" + targetCounter.getCode() + ")."
                );
            } else if (Boolean.TRUE.equals(request.returnTokenToQueue())) {
                TokenStatus prevTokStatus = activeToken.getStatus();
                counter.setCurrentToken(null);
                activeToken.setCounter(null);
                activeToken.setStatus(TokenStatus.WAITING);
                activeToken.setCalledAt(null);
                tokenRepository.save(activeToken);

                QueueEvent event = new QueueEvent();
                event.setToken(activeToken);
                event.setCounter(counter);
                event.setActorUser(actor);
                event.setEventType("TOKEN_RETURNED_TO_QUEUE");
                event.setPreviousStatus(prevTokStatus.name());
                event.setNewStatus(TokenStatus.WAITING.name());
                event.setNotes("Returned to waiting queue when " + counter.getCode() + " went offline");
                eventRepository.save(event);

                notificationService.createNotification(
                        activeToken.getUser(),
                        activeToken,
                        NotificationType.TOKEN_REASSIGNED,
                        "Returned to priority queue: " + activeToken.getTokenNumber(),
                        counter.getCode() + " went offline; your token was placed back at the front of the queue."
                );

                queueEngineService.recalculateServiceQueue(
                        activeToken.getService().getId(),
                        activeToken.getOperatingDate(),
                        counter.getPriorityStreak()
                );
            } else {
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "ACTIVE_TOKEN_HANDOFF_REQUIRED",
                        "Counter has an active token. Reassign it to another online counter or return it to the waiting queue first."
                );
            }
        }

        counter.setStatus(nextStatus);
        counter = counterRepository.save(counter);

        QueueEvent statusEvent = new QueueEvent();
        statusEvent.setCounter(counter);
        statusEvent.setActorUser(actor);
        statusEvent.setEventType("COUNTER_STATUS_CHANGED");
        statusEvent.setPreviousStatus(previousStatus.name());
        statusEvent.setNewStatus(nextStatus.name());
        statusEvent.setNotes("Counter " + counter.getCode() + " changed from " + previousStatus + " to " + nextStatus);
        eventRepository.save(statusEvent);

        queueEngineService.recalculateServiceQueue(
                counter.getService().getId(),
                LocalDate.now(ZoneOffset.UTC),
                counter.getPriorityStreak()
        );

        webSocketRegistry.broadcastCounterUpdated(
                counter.getCentre().getId(),
                counter.getService().getId(),
                counter.getId(),
                nextStatus
        );
        webSocketRegistry.broadcastQueueUpdated(
                "COUNTER_STATUS_CHANGED",
                counter.getCentre().getId(),
                counter.getService().getId(),
                counter.getId(),
                null
        );

        return buildWorkspace(counter);
    }

    private ServiceCounter requireAssignedCounterForUpdate(Long staffUserId) {
        return counterRepository.findByStaffUserIdForUpdate(staffUserId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "NO_COUNTER_ASSIGNED",
                        "No service counter is currently assigned to your staff account."
                ));
    }

    private StaffWorkspaceDTO buildWorkspace(ServiceCounter counter) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        ServiceCounter loaded = counterRepository.findById(counter.getId()).orElse(counter);
        Long serviceId = loaded.getService().getId();

        CounterDTO counterDto = toCounterDto(loaded, today);

        List<ServiceCounter> alternatives = counterRepository
                .findByServiceIdAndIdNotAndStatusAndCurrentTokenIsNullOrderByCodeAsc(
                        serviceId, loaded.getId(), CounterStatus.ONLINE);
        List<StaffWorkspaceDTO.AlternativeCounterDTO> altDtos = alternatives.stream()
                .map(c -> new StaffWorkspaceDTO.AlternativeCounterDTO(
                        c.getId(),
                        c.getCode(),
                        c.getName(),
                        c.getStaffUser() != null ? c.getStaffUser().getFullName() : null
                ))
                .toList();

        List<QueueToken> orderedWaiting = queueEngineService.fetchOrderedWaitingTokens(
                serviceId, today, loaded.getPriorityStreak());
        int onlineCounters = (int) counterRepository.countByServiceIdAndStatus(serviceId, CounterStatus.ONLINE);
        String currentServing = loaded.getCurrentToken() != null
                ? loaded.getCurrentToken().getTokenNumber()
                : null;

        List<QueueTokenDTO> waitingDtos = new ArrayList<>(orderedWaiting.size());
        for (int i = 0; i < orderedWaiting.size(); i++) {
            waitingDtos.add(queueEngineService.toTokenDto(
                    orderedWaiting.get(i),
                    i + 1,
                    orderedWaiting.size(),
                    currentServing,
                    onlineCounters,
                    false
            ));
        }

        List<ServiceHistoryDTO> recentCompleted = historyRepository
                .findByCounterIdAndOperatingDateWithDetails(loaded.getId(), today, PageRequest.of(0, 12))
                .stream()
                .map(QueueEngineServiceImpl::toHistoryDto)
                .toList();

        return new StaffWorkspaceDTO(
                counterDto,
                loaded.getCentre().getPriorityRatio(),
                altDtos,
                waitingDtos,
                recentCompleted
        );
    }

    public CounterDTO toCounterDto(ServiceCounter c, LocalDate today) {
        QueueToken active = c.getCurrentToken();
        int waitingCount = (int) tokenRepository.countByServiceIdAndOperatingDateAndStatus(
                c.getService().getId(), today, TokenStatus.WAITING);
        int servedToday = (int) historyRepository.countByCounterIdAndOperatingDateAndFinalStatus(
                c.getId(), today, TokenStatus.SERVED);

        return new CounterDTO(
                c.getId(),
                c.getCentre().getId(),
                c.getCentre().getName(),
                c.getService().getId(),
                c.getService().getName(),
                c.getService().getPrefix(),
                c.getStaffUser() != null ? c.getStaffUser().getId() : null,
                c.getStaffUser() != null ? c.getStaffUser().getFullName() : null,
                c.getStaffUser() != null ? c.getStaffUser().getEmail() : null,
                c.getCode(),
                c.getName(),
                c.getStatus(),
                c.getPriorityStreak(),
                active != null ? active.getId() : null,
                active != null ? active.getTokenNumber() : null,
                active != null ? active.getStatus() : null,
                active != null ? active.getPriorityLevel() : null,
                active != null ? active.getUser().getFullName() : null,
                active != null ? active.getRecallCount() : 0,
                active != null ? active.getCalledAt() : null,
                active != null ? active.getJoinedAt() : null,
                waitingCount,
                servedToday,
                c.getUpdatedAt()
        );
    }
}
