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
import com.queueless.dto.request.CancelTokenRequest;
import com.queueless.dto.request.JoinQueueRequest;
import com.queueless.dto.response.QueueTokenDTO;
import com.queueless.dto.response.ServiceHistoryDTO;
import com.queueless.exception.ApiException;
import com.queueless.repository.NotificationRepository;
import com.queueless.repository.QueueEventRepository;
import com.queueless.repository.QueueTokenRepository;
import com.queueless.repository.ServiceCategoryRepository;
import com.queueless.repository.ServiceCounterRepository;
import com.queueless.repository.ServiceHistoryRepository;
import com.queueless.repository.UserRepository;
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
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class QueueEngineServiceImpl implements QueueEngineService {

    private static final List<TokenStatus> ACTIVE_STATUSES =
            List.of(TokenStatus.WAITING, TokenStatus.CALLED, TokenStatus.SERVING);

    private final QueueTokenRepository tokenRepository;
    private final ServiceCategoryRepository serviceRepository;
    private final ServiceCounterRepository counterRepository;
    private final UserRepository userRepository;
    private final QueueEventRepository eventRepository;
    private final ServiceHistoryRepository historyRepository;
    private final NotificationRepository notificationRepository;
    private final NotificationService notificationService;
    private final WebSocketSessionRegistry webSocketRegistry;

    public QueueEngineServiceImpl(
            QueueTokenRepository tokenRepository,
            ServiceCategoryRepository serviceRepository,
            ServiceCounterRepository counterRepository,
            UserRepository userRepository,
            QueueEventRepository eventRepository,
            ServiceHistoryRepository historyRepository,
            NotificationRepository notificationRepository,
            NotificationService notificationService,
            WebSocketSessionRegistry webSocketRegistry
    ) {
        this.tokenRepository = tokenRepository;
        this.serviceRepository = serviceRepository;
        this.counterRepository = counterRepository;
        this.userRepository = userRepository;
        this.eventRepository = eventRepository;
        this.historyRepository = historyRepository;
        this.notificationRepository = notificationRepository;
        this.notificationService = notificationService;
        this.webSocketRegistry = webSocketRegistry;
    }

    /**
     * Pure deterministic anti-starvation priority scheduler:
     * 1. EMERGENCY tokens are always dispatched first in FIFO arrival order.
     * 2. PRIORITY tokens precede NORMAL tokens until consecutive priority streak reaches priorityRatio.
     * 3. Once priorityStreak >= priorityRatio, the oldest NORMAL token is guaranteed next and streak resets.
     */
    public static List<QueueToken> orderWaitingWithAntiStarvation(
            List<QueueToken> waitingTokens,
            int priorityRatio,
            int initialStreak
    ) {
        int ratio = Math.max(1, priorityRatio);
        Comparator<QueueToken> fifo = Comparator
                .comparing(QueueToken::getJoinedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparingInt(QueueToken::getSequenceNumber);

        List<QueueToken> emergency = new ArrayList<>();
        List<QueueToken> priorityList = new ArrayList<>();
        List<QueueToken> normalList = new ArrayList<>();

        for (QueueToken t : waitingTokens) {
            if (t.getPriorityLevel() == PriorityLevel.EMERGENCY) {
                emergency.add(t);
            } else if (t.getPriorityLevel() == PriorityLevel.PRIORITY) {
                priorityList.add(t);
            } else {
                normalList.add(t);
            }
        }

        emergency.sort(fifo);
        priorityList.sort(fifo);
        normalList.sort(fifo);

        Deque<QueueToken> priorityQueue = new ArrayDeque<>(priorityList);
        Deque<QueueToken> normalQueue = new ArrayDeque<>(normalList);

        List<QueueToken> ordered = new ArrayList<>(waitingTokens.size());
        ordered.addAll(emergency);

        int streak = Math.max(0, initialStreak);
        while (!priorityQueue.isEmpty() || !normalQueue.isEmpty()) {
            if (priorityQueue.isEmpty()) {
                ordered.add(normalQueue.pollFirst());
                streak = 0;
            } else if (normalQueue.isEmpty()) {
                ordered.add(priorityQueue.pollFirst());
                streak++;
            } else if (streak >= ratio) {
                ordered.add(normalQueue.pollFirst());
                streak = 0;
            } else {
                ordered.add(priorityQueue.pollFirst());
                streak++;
            }
        }

        return ordered;
    }

    /**
     * Weighted rolling average service time using linearly decaying recency weights.
     * Most recent samples carry higher weight; blends with configured baseline when sample count < 5.
     */
    public static int computeWeightedServiceSeconds(List<Integer> recentDurationsDesc, int fallbackAvgSeconds) {
        int baseline = Math.max(60, Math.min(7200, fallbackAvgSeconds));
        if (recentDurationsDesc == null || recentDurationsDesc.isEmpty()) {
            return baseline;
        }
        int n = recentDurationsDesc.size();
        double weightedSum = 0.0;
        double weightTotal = 0.0;
        for (int i = 0; i < n; i++) {
            int duration = Math.max(30, Math.min(7200, recentDurationsDesc.get(i)));
            double weight = (n - i);
            weightedSum += duration * weight;
            weightTotal += weight;
        }
        double observed = weightedSum / weightTotal;
        double blended = n < 5 ? (0.65 * observed + 0.35 * baseline) : observed;
        return (int) Math.max(60, Math.min(7200, Math.round(blended)));
    }

    @Override
    @Transactional(readOnly = true)
    public int computeObservedServiceSeconds(Long serviceId, int fallbackAvgSeconds) {
        List<Integer> recent = historyRepository.findRecentServiceDurations(
                serviceId, TokenStatus.SERVED, PageRequest.of(0, 20));
        return computeWeightedServiceSeconds(recent, fallbackAvgSeconds);
    }

    @Override
    @Transactional(readOnly = true)
    public List<QueueToken> fetchOrderedWaitingTokens(Long serviceId, LocalDate operatingDate, int priorityStreak) {
        ServiceCategory service = serviceRepository.findByIdWithCentre(serviceId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found."));
        List<QueueToken> rawWaiting = tokenRepository.findWaitingByServiceAndDate(
                serviceId, operatingDate, TokenStatus.WAITING);
        return orderWaitingWithAntiStarvation(rawWaiting, service.getCentre().getPriorityRatio(), priorityStreak);
    }

    @Override
    @Transactional
    public void recalculateServiceQueue(Long serviceId, LocalDate operatingDate, Integer streakOverride) {
        ServiceCategory service = serviceRepository.findByIdWithCentre(serviceId)
                .orElse(null);
        if (service == null) {
            return;
        }
        int baseStreak = streakOverride != null ? streakOverride : resolveServiceMaxStreak(serviceId);
        List<QueueToken> waiting = tokenRepository.findWaitingByServiceAndDate(
                serviceId, operatingDate, TokenStatus.WAITING);
        List<QueueToken> ordered = orderWaitingWithAntiStarvation(
                waiting, service.getCentre().getPriorityRatio(), baseStreak);

        int observedSeconds = computeObservedServiceSeconds(serviceId, service.getAvgServiceSeconds());
        int onlineCounters = (int) counterRepository.countByServiceIdAndStatus(serviceId, CounterStatus.ONLINE);
        int effectiveCounters = Math.max(1, onlineCounters);

        for (int i = 0; i < ordered.size(); i++) {
            QueueToken token = ordered.get(i);
            int estWait = (int) Math.round((i * (double) observedSeconds) / effectiveCounters);
            if (token.getEstimatedWaitSeconds() != estWait) {
                token.setEstimatedWaitSeconds(estWait);
                tokenRepository.save(token);
            }
            if (i < 2 && !notificationRepository.existsByTokenIdAndType(token.getId(), NotificationType.TURN_APPROACHING)) {
                notificationService.createNotification(
                        token.getUser(),
                        token,
                        NotificationType.TURN_APPROACHING,
                        "Your turn is approaching: " + token.getTokenNumber(),
                        "You are currently #" + (i + 1) + " in queue for " + service.getName() + ". Please stay near the counter."
                );
            }
        }
    }

    private int resolveServiceMaxStreak(Long serviceId) {
        return counterRepository.findByServiceIdOrderByCodeAsc(serviceId).stream()
                .filter(c -> c.getStatus() == CounterStatus.ONLINE)
                .mapToInt(ServiceCounter::getPriorityStreak)
                .max()
                .orElse(0);
    }

    @Override
    @Transactional
    public QueueTokenDTO joinQueue(Long userId, JoinQueueRequest request) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        ServiceCategory service = serviceRepository.findByIdForUpdate(request.serviceId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "Selected service was not found."));

        if (!service.isActive() || !service.getCentre().isActive()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "SERVICE_INACTIVE",
                    "This service is currently closed or paused from accepting new tokens."
            );
        }

        User customer = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Customer account not found."));

        PriorityLevel priorityLevel = request.priorityLevel() != null ? request.priorityLevel() : PriorityLevel.NORMAL;
        if (priorityLevel != PriorityLevel.NORMAL && !service.isPriorityEnabled()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "PRIORITY_DISABLED",
                    "Priority or emergency requests are disabled for this service."
            );
        }

        String trimmedReason = request.priorityReason() != null ? request.priorityReason().trim() : null;
        if (trimmedReason != null && trimmedReason.isEmpty()) {
            trimmedReason = null;
        }
        if (priorityLevel == PriorityLevel.EMERGENCY && (trimmedReason == null || trimmedReason.length() < 4)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "EMERGENCY_REASON_REQUIRED",
                    "Provide a short reason (at least 4 characters) for an emergency priority request."
            );
        }

        boolean alreadyActive = tokenRepository
                .findFirstByUserIdAndServiceIdAndOperatingDateAndStatusIn(userId, service.getId(), today, ACTIVE_STATUSES)
                .isPresent();
        if (alreadyActive) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "DUPLICATE_ACTIVE_TOKEN",
                    "You already hold an active token for this service today."
            );
        }

        long issuedToday = tokenRepository.countByServiceIdAndOperatingDate(service.getId(), today);
        if (issuedToday >= service.getMaxDailyTokens()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "DAILY_LIMIT_REACHED",
                    "This service has reached its daily token capacity."
            );
        }

        int nextSequence = tokenRepository.findMaxSequenceNumber(service.getId(), today) + 1;
        String tokenNumber = String.format("%s-%03d", service.getPrefix(), nextSequence);

        QueueToken token = new QueueToken();
        token.setCentre(service.getCentre());
        token.setService(service);
        token.setUser(customer);
        token.setOperatingDate(today);
        token.setSequenceNumber(nextSequence);
        token.setTokenNumber(tokenNumber);
        token.setPriorityLevel(priorityLevel);
        token.setPriorityReason(trimmedReason);
        token.setStatus(TokenStatus.WAITING);
        token.setRecallCount(0);
        token.setEstimatedWaitSeconds(0);
        token.setJoinedAt(Instant.now());
        token = tokenRepository.save(token);

        QueueEvent event = new QueueEvent();
        event.setToken(token);
        event.setActorUser(customer);
        event.setEventType("TOKEN_ISSUED");
        event.setPreviousStatus(null);
        event.setNewStatus(TokenStatus.WAITING.name());
        event.setNotes(priorityLevel == PriorityLevel.NORMAL
                ? "Customer joined remote virtual queue"
                : "Joined with " + priorityLevel.name() + " priority" + (trimmedReason != null ? ": " + trimmedReason : ""));
        eventRepository.save(event);

        recalculateServiceQueue(service.getId(), today, null);

        QueueToken refreshed = tokenRepository.findByIdWithDetails(token.getId()).orElse(token);
        List<QueueToken> ordered = fetchOrderedWaitingTokens(service.getId(), today, resolveServiceMaxStreak(service.getId()));
        Integer position = resolvePosition(ordered, refreshed.getId());

        notificationService.createNotification(
                customer,
                refreshed,
                NotificationType.TOKEN_ISSUED,
                "Digital token issued: " + refreshed.getTokenNumber(),
                "You joined " + service.getName() + " at " + service.getCentre().getName()
                        + (position != null ? " (Position #" + position + ")." : ".")
        );

        webSocketRegistry.broadcastQueueUpdated(
                "TOKEN_ISSUED",
                service.getCentre().getId(),
                service.getId(),
                null,
                refreshed.getTokenNumber()
        );

        String currentServing = findCurrentServingTokenNumber(service.getId(), today);
        int onlineCounters = (int) counterRepository.countByServiceIdAndStatus(service.getId(), CounterStatus.ONLINE);
        return toTokenDto(refreshed, position, ordered.size(), currentServing, onlineCounters, true);
    }

    @Override
    @Transactional
    public QueueTokenDTO cancelToken(Long actorUserId, boolean isAdmin, Long tokenId, CancelTokenRequest request) {
        QueueToken token = tokenRepository.findByIdForUpdate(tokenId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TOKEN_NOT_FOUND", "Queue token not found."));

        if (!isAdmin && !token.getUser().getId().equals(actorUserId)) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "FORBIDDEN",
                    "You can only cancel your own queue tokens."
            );
        }
        if (token.getStatus().isTerminal()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "TOKEN_ALREADY_FINALIZED",
                    "Completed or cancelled tokens cannot be modified."
            );
        }

        User actor = userRepository.findById(actorUserId).orElse(token.getUser());
        TokenStatus previousStatus = token.getStatus();
        Instant now = Instant.now();

        ServiceCounter boundCounter = token.getCounter();
        if (boundCounter != null) {
            ServiceCounter lockedCounter = counterRepository.findByIdForUpdate(boundCounter.getId()).orElse(boundCounter);
            if (lockedCounter.getCurrentToken() != null && lockedCounter.getCurrentToken().getId().equals(token.getId())) {
                lockedCounter.setCurrentToken(null);
                counterRepository.save(lockedCounter);
            }
        }

        token.setStatus(TokenStatus.CANCELLED);
        token.setCancelledAt(now);
        token.setCompletedAt(now);
        token.setEstimatedWaitSeconds(0);
        token = tokenRepository.save(token);

        int waitSeconds = (int) Math.max(0, Duration.between(
                token.getJoinedAt(),
                token.getCalledAt() != null ? token.getCalledAt() : now
        ).getSeconds());

        ServiceHistory history = new ServiceHistory();
        history.setToken(token);
        history.setCentre(token.getCentre());
        history.setService(token.getService());
        history.setCounter(boundCounter);
        history.setUser(token.getUser());
        history.setStaffUser(boundCounter != null ? boundCounter.getStaffUser() : null);
        history.setOperatingDate(token.getOperatingDate());
        history.setTokenNumber(token.getTokenNumber());
        history.setPriorityLevel(token.getPriorityLevel());
        history.setFinalStatus(TokenStatus.CANCELLED);
        history.setWaitSeconds(waitSeconds);
        history.setServiceSeconds(0);
        history.setCompletedAt(now);
        historyRepository.save(history);

        String cancelReason = request != null && request.reason() != null && !request.reason().isBlank()
                ? request.reason().trim()
                : (isAdmin ? "Cancelled by administrator" : "Cancelled by customer");

        QueueEvent event = new QueueEvent();
        event.setToken(token);
        event.setCounter(boundCounter);
        event.setActorUser(actor);
        event.setEventType("TOKEN_CANCELLED");
        event.setPreviousStatus(previousStatus.name());
        event.setNewStatus(TokenStatus.CANCELLED.name());
        event.setNotes(cancelReason);
        eventRepository.save(event);

        notificationService.createNotification(
                token.getUser(),
                token,
                NotificationType.TOKEN_CANCELLED,
                "Token cancelled: " + token.getTokenNumber(),
                cancelReason
        );

        recalculateServiceQueue(token.getService().getId(), token.getOperatingDate(), null);

        webSocketRegistry.broadcastQueueUpdated(
                "TOKEN_CANCELLED",
                token.getCentre().getId(),
                token.getService().getId(),
                boundCounter != null ? boundCounter.getId() : null,
                token.getTokenNumber()
        );

        QueueToken detailed = tokenRepository.findByIdWithDetails(token.getId()).orElse(token);
        int waitingCount = (int) tokenRepository.countByServiceIdAndOperatingDateAndStatus(
                detailed.getService().getId(), detailed.getOperatingDate(), TokenStatus.WAITING);
        String currentServing = findCurrentServingTokenNumber(detailed.getService().getId(), detailed.getOperatingDate());
        int onlineCounters = (int) counterRepository.countByServiceIdAndStatus(
                detailed.getService().getId(), CounterStatus.ONLINE);

        return toTokenDto(detailed, null, waitingCount, currentServing, onlineCounters, true);
    }

    @Override
    @Transactional(readOnly = true)
    public List<QueueTokenDTO> getCustomerTokens(Long userId) {
        List<QueueToken> active = tokenRepository.findByUserIdAndStatusInWithDetails(userId, ACTIVE_STATUSES);
        Map<Long, List<QueueToken>> orderedCache = new HashMap<>();
        Map<Long, String> servingCache = new HashMap<>();
        Map<Long, Integer> onlineCountersCache = new HashMap<>();

        List<QueueTokenDTO> result = new ArrayList<>(active.size());
        for (QueueToken t : active) {
            Long serviceId = t.getService().getId();
            List<QueueToken> ordered = orderedCache.computeIfAbsent(serviceId,
                    sid -> fetchOrderedWaitingTokens(sid, t.getOperatingDate(), resolveServiceMaxStreak(sid)));
            String serving = servingCache.computeIfAbsent(serviceId,
                    sid -> findCurrentServingTokenNumber(sid, t.getOperatingDate()));
            int online = onlineCountersCache.computeIfAbsent(serviceId,
                    sid -> (int) counterRepository.countByServiceIdAndStatus(sid, CounterStatus.ONLINE));
            Integer pos = t.getStatus() == TokenStatus.WAITING ? resolvePosition(ordered, t.getId()) : null;
            result.add(toTokenDto(t, pos, ordered.size(), serving, online, true));
        }
        return result;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ServiceHistoryDTO> getCustomerHistory(Long userId) {
        return historyRepository.findByUserIdWithDetails(userId, PageRequest.of(0, 50))
                .stream()
                .map(QueueEngineServiceImpl::toHistoryDto)
                .toList();
    }

    @Override
    public QueueTokenDTO toTokenDto(
            QueueToken token,
            Integer queuePosition,
            Integer waitingInService,
            String currentServingToken,
            Integer onlineCounters,
            boolean includeEmail
    ) {
        Integer aheadCount = queuePosition != null ? Math.max(0, queuePosition - 1) : null;
        return new QueueTokenDTO(
                token.getId(),
                token.getCentre().getId(),
                token.getCentre().getName(),
                token.getCentre().getAddress(),
                token.getService().getId(),
                token.getService().getName(),
                token.getService().getPrefix(),
                token.getUser().getId(),
                token.getUser().getFullName(),
                includeEmail ? token.getUser().getEmail() : null,
                token.getCounter() != null ? token.getCounter().getId() : null,
                token.getCounter() != null ? token.getCounter().getCode() : null,
                token.getCounter() != null ? token.getCounter().getName() : null,
                token.getOperatingDate().toString(),
                token.getSequenceNumber(),
                token.getTokenNumber(),
                token.getPriorityLevel(),
                token.getPriorityReason(),
                token.getStatus(),
                token.getRecallCount(),
                queuePosition,
                aheadCount,
                waitingInService != null ? waitingInService : 0,
                currentServingToken,
                onlineCounters != null ? onlineCounters : 0,
                token.getEstimatedWaitSeconds(),
                token.getJoinedAt(),
                token.getCalledAt(),
                token.getCompletedAt(),
                token.getCancelledAt()
        );
    }

    public static ServiceHistoryDTO toHistoryDto(ServiceHistory sh) {
        return new ServiceHistoryDTO(
                sh.getId(),
                sh.getToken().getId(),
                sh.getCentre().getId(),
                sh.getCentre().getName(),
                sh.getService().getId(),
                sh.getService().getName(),
                sh.getCounter() != null ? sh.getCounter().getId() : null,
                sh.getCounter() != null ? sh.getCounter().getCode() : null,
                sh.getUser().getFullName(),
                sh.getStaffUser() != null ? sh.getStaffUser().getFullName() : null,
                sh.getOperatingDate().toString(),
                sh.getTokenNumber(),
                sh.getPriorityLevel(),
                sh.getFinalStatus(),
                sh.getWaitSeconds(),
                sh.getServiceSeconds(),
                sh.getCompletedAt()
        );
    }

    public String findCurrentServingTokenNumber(Long serviceId, LocalDate operatingDate) {
        return tokenRepository.findFirstByServiceIdAndOperatingDateAndStatusInOrderByCalledAtDesc(
                        serviceId, operatingDate, List.of(TokenStatus.SERVING, TokenStatus.CALLED))
                .map(QueueToken::getTokenNumber)
                .orElse(null);
    }

    public static Integer resolvePosition(List<QueueToken> orderedWaiting, Long tokenId) {
        for (int i = 0; i < orderedWaiting.size(); i++) {
            if (orderedWaiting.get(i).getId().equals(tokenId)) {
                return i + 1;
            }
        }
        return null;
    }
}
