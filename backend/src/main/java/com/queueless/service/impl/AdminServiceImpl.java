package com.queueless.service.impl;

import com.queueless.domain.entity.QueueEvent;
import com.queueless.domain.entity.QueueToken;
import com.queueless.domain.entity.Role;
import com.queueless.domain.entity.ServiceCategory;
import com.queueless.domain.entity.ServiceCentre;
import com.queueless.domain.entity.ServiceCounter;
import com.queueless.domain.entity.ServiceHistory;
import com.queueless.domain.entity.User;
import com.queueless.domain.enums.CounterStatus;
import com.queueless.domain.enums.PriorityLevel;
import com.queueless.domain.enums.RoleName;
import com.queueless.domain.enums.TokenStatus;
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
import com.queueless.exception.ApiException;
import com.queueless.repository.QueueEventRepository;
import com.queueless.repository.QueueTokenRepository;
import com.queueless.repository.RoleRepository;
import com.queueless.repository.ServiceCategoryRepository;
import com.queueless.repository.ServiceCentreRepository;
import com.queueless.repository.ServiceCounterRepository;
import com.queueless.repository.ServiceHistoryRepository;
import com.queueless.repository.UserRepository;
import com.queueless.service.AdminService;
import com.queueless.service.AuthService;
import com.queueless.service.CounterOperationsService;
import com.queueless.service.QueueEngineService;
import com.queueless.websocket.WebSocketSessionRegistry;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

@Service
public class AdminServiceImpl implements AdminService {

    private final ServiceCentreRepository centreRepository;
    private final ServiceCategoryRepository serviceRepository;
    private final ServiceCounterRepository counterRepository;
    private final QueueTokenRepository tokenRepository;
    private final QueueEventRepository eventRepository;
    private final ServiceHistoryRepository historyRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthService authService;
    private final DirectoryServiceImpl directoryService;
    private final QueueEngineServiceImpl queueEngineService;
    private final CounterOperationsServiceImpl counterOperationsService;
    private final WebSocketSessionRegistry webSocketRegistry;

    public AdminServiceImpl(
            ServiceCentreRepository centreRepository,
            ServiceCategoryRepository serviceRepository,
            ServiceCounterRepository counterRepository,
            QueueTokenRepository tokenRepository,
            QueueEventRepository eventRepository,
            ServiceHistoryRepository historyRepository,
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            AuthService authService,
            DirectoryServiceImpl directoryService,
            QueueEngineServiceImpl queueEngineService,
            CounterOperationsServiceImpl counterOperationsService,
            WebSocketSessionRegistry webSocketRegistry
    ) {
        this.centreRepository = centreRepository;
        this.serviceRepository = serviceRepository;
        this.counterRepository = counterRepository;
        this.tokenRepository = tokenRepository;
        this.eventRepository = eventRepository;
        this.historyRepository = historyRepository;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.authService = authService;
        this.directoryService = directoryService;
        this.queueEngineService = queueEngineService;
        this.counterOperationsService = counterOperationsService;
        this.webSocketRegistry = webSocketRegistry;
    }

    @Override
    @Transactional(readOnly = true)
    public AdminOverviewDTO getOverview() {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        LocalDate weekStart = today.minusDays(6);

        List<ServiceHistory> weekHistory = historyRepository.findByOperatingDateBetweenWithDetails(weekStart, today);
        List<ServiceHistory> todayHistory = weekHistory.stream()
                .filter(h -> h.getOperatingDate().equals(today))
                .toList();

        int servedToday = 0;
        int skippedToday = 0;
        int cancelledToday = 0;
        long waitSum = 0;
        long serviceSum = 0;
        for (ServiceHistory h : todayHistory) {
            if (h.getFinalStatus() == TokenStatus.SERVED) {
                servedToday++;
                waitSum += h.getWaitSeconds();
                serviceSum += h.getServiceSeconds();
            } else if (h.getFinalStatus() == TokenStatus.SKIPPED) {
                skippedToday++;
            } else if (h.getFinalStatus() == TokenStatus.CANCELLED) {
                cancelledToday++;
            }
        }
        int avgWaitSeconds = servedToday > 0 ? (int) Math.round(waitSum / (double) servedToday) : 0;
        int avgServiceSeconds = servedToday > 0 ? (int) Math.round(serviceSum / (double) servedToday) : 0;

        List<QueueToken> activeToday = tokenRepository.findByOperatingDateAndStatusInWithDetails(
                today, List.of(TokenStatus.WAITING, TokenStatus.CALLED, TokenStatus.SERVING));
        int currentlyWaiting = (int) activeToday.stream().filter(t -> t.getStatus() == TokenStatus.WAITING).count();
        int activeCalls = (int) activeToday.stream().filter(t -> t.getStatus() != TokenStatus.WAITING).count();

        List<ServiceCounter> allCounters = counterRepository.findAllWithDetailsOrderByCentreAndCode();
        int onlineCounters = (int) allCounters.stream().filter(c -> c.getStatus() == CounterStatus.ONLINE).count();
        int pausedCounters = (int) allCounters.stream().filter(c -> c.getStatus() == CounterStatus.PAUSED).count();

        AdminOverviewDTO.KpisDTO kpis = new AdminOverviewDTO.KpisDTO(
                servedToday,
                currentlyWaiting,
                activeCalls,
                onlineCounters,
                pausedCounters,
                allCounters.size(),
                avgWaitSeconds,
                avgServiceSeconds,
                skippedToday,
                cancelledToday
        );

        // Hourly volume for today
        Map<Integer, List<ServiceHistory>> byHour = new TreeMap<>();
        for (ServiceHistory h : todayHistory) {
            if (h.getFinalStatus() == TokenStatus.SERVED) {
                int hour = ZonedDateTime.ofInstant(h.getCompletedAt(), ZoneOffset.UTC).getHour();
                byHour.computeIfAbsent(hour, k -> new ArrayList<>()).add(h);
            }
        }
        List<AdminOverviewDTO.HourlyVolumeDTO> hourlyVolume = new ArrayList<>();
        for (Map.Entry<Integer, List<ServiceHistory>> entry : byHour.entrySet()) {
            List<ServiceHistory> list = entry.getValue();
            double avgWaitMin = list.stream().mapToInt(ServiceHistory::getWaitSeconds).average().orElse(0.0) / 60.0;
            hourlyVolume.add(new AdminOverviewDTO.HourlyVolumeDTO(
                    String.format("%02d:00", entry.getKey()),
                    list.size(),
                    roundOneDecimal(avgWaitMin)
            ));
        }

        // Weekly trend across 7 consecutive dates
        Map<LocalDate, List<ServiceHistory>> byDate = new HashMap<>();
        for (ServiceHistory h : weekHistory) {
            byDate.computeIfAbsent(h.getOperatingDate(), k -> new ArrayList<>()).add(h);
        }
        List<AdminOverviewDTO.WeeklyTrendDTO> weeklyTrend = new ArrayList<>(7);
        for (int i = 0; i < 7; i++) {
            LocalDate d = weekStart.plusDays(i);
            List<ServiceHistory> dayRows = byDate.getOrDefault(d, List.of());
            int dServed = 0;
            int dSkipped = 0;
            int dCancelled = 0;
            int dPriority = 0;
            double dWait = 0;
            double dSvc = 0;
            for (ServiceHistory h : dayRows) {
                if (h.getFinalStatus() == TokenStatus.SERVED) {
                    dServed++;
                    dWait += h.getWaitSeconds();
                    dSvc += h.getServiceSeconds();
                    if (h.getPriorityLevel() != PriorityLevel.NORMAL) {
                        dPriority++;
                    }
                } else if (h.getFinalStatus() == TokenStatus.SKIPPED) {
                    dSkipped++;
                } else if (h.getFinalStatus() == TokenStatus.CANCELLED) {
                    dCancelled++;
                }
            }
            weeklyTrend.add(new AdminOverviewDTO.WeeklyTrendDTO(
                    d.toString(),
                    d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH),
                    dServed,
                    dSkipped,
                    dCancelled,
                    dPriority,
                    dServed > 0 ? roundOneDecimal((dWait / dServed) / 60.0) : 0.0,
                    dServed > 0 ? roundOneDecimal((dSvc / dServed) / 60.0) : 0.0
            ));
        }

        // Service breakdown
        List<ServiceCentre> centres = centreRepository.findAllByOrderByNameAsc();
        List<AdminOverviewDTO.ServiceBreakdownDTO> breakdown = new ArrayList<>();
        for (ServiceCentre centre : centres) {
            List<ServiceCategory> services = serviceRepository.findByCentreIdOrderByNameAsc(centre.getId());
            for (ServiceCategory svc : services) {
                int waiting = (int) activeToday.stream()
                        .filter(t -> t.getService().getId().equals(svc.getId()) && t.getStatus() == TokenStatus.WAITING)
                        .count();
                List<ServiceHistory> svcToday = todayHistory.stream()
                        .filter(h -> h.getService().getId().equals(svc.getId()) && h.getFinalStatus() == TokenStatus.SERVED)
                        .toList();
                int svcOnline = (int) allCounters.stream()
                        .filter(c -> c.getService().getId().equals(svc.getId()) && c.getStatus() == CounterStatus.ONLINE)
                        .count();
                double avgW = svcToday.stream().mapToInt(ServiceHistory::getWaitSeconds).average().orElse(0.0) / 60.0;
                double avgS = svcToday.isEmpty()
                        ? svc.getAvgServiceSeconds() / 60.0
                        : svcToday.stream().mapToInt(ServiceHistory::getServiceSeconds).average().orElse(0.0) / 60.0;
                breakdown.add(new AdminOverviewDTO.ServiceBreakdownDTO(
                        svc.getId(),
                        centre.getName(),
                        svc.getName(),
                        waiting,
                        svcToday.size(),
                        svcOnline,
                        roundOneDecimal(avgW),
                        roundOneDecimal(avgS)
                ));
            }
        }

        return new AdminOverviewDTO(today.toString(), kpis, hourlyVolume, weeklyTrend, breakdown);
    }

    @Override
    @Transactional
    public ServiceCentreDTO createCentre(CreateCentreRequest request) {
        String normalizedCode = request.code().trim().toUpperCase(Locale.ROOT);
        if (centreRepository.findByCodeIgnoreCase(normalizedCode).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "CENTRE_CODE_EXISTS", "A service centre with this code already exists.");
        }

        ServiceCentre centre = new ServiceCentre();
        centre.setCode(normalizedCode);
        centre.setName(request.name().trim());
        centre.setCategory(request.category().trim());
        centre.setAddress(request.address().trim());
        centre.setCity(request.city().trim());
        centre.setOpeningTime(request.openingTime().trim());
        centre.setClosingTime(request.closingTime().trim());
        centre.setPriorityRatio(request.priorityRatio() != null ? request.priorityRatio() : 2);
        centre.setActive(true);
        centre.setImageUrl(request.imageUrl() != null && !request.imageUrl().isBlank() ? request.imageUrl().trim() : null);
        centre = centreRepository.save(centre);

        final Long savedId = centre.getId();
        return directoryService.listServiceCentres(true).stream()
                .filter(c -> c.id().equals(savedId))
                .findFirst()
                .orElseThrow();
    }

    @Override
    @Transactional
    public ServiceCentreDTO updateCentre(Long centreId, UpdateCentreRequest request) {
        ServiceCentre centre = centreRepository.findById(centreId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CENTRE_NOT_FOUND", "Service centre not found."));

        if (request.code() != null && !request.code().isBlank()) {
            String nextCode = request.code().trim().toUpperCase(Locale.ROOT);
            centreRepository.findByCodeIgnoreCase(nextCode).ifPresent(existing -> {
                if (!existing.getId().equals(centreId)) {
                    throw new ApiException(HttpStatus.CONFLICT, "CENTRE_CODE_EXISTS", "Another centre already uses this code.");
                }
            });
            centre.setCode(nextCode);
        }
        if (request.name() != null && !request.name().isBlank()) centre.setName(request.name().trim());
        if (request.category() != null && !request.category().isBlank()) centre.setCategory(request.category().trim());
        if (request.address() != null && !request.address().isBlank()) centre.setAddress(request.address().trim());
        if (request.city() != null && !request.city().isBlank()) centre.setCity(request.city().trim());
        if (request.openingTime() != null && !request.openingTime().isBlank()) centre.setOpeningTime(request.openingTime().trim());
        if (request.closingTime() != null && !request.closingTime().isBlank()) centre.setClosingTime(request.closingTime().trim());
        if (request.priorityRatio() != null) centre.setPriorityRatio(request.priorityRatio());
        if (request.isActive() != null) centre.setActive(request.isActive());
        if (request.imageUrl() != null) centre.setImageUrl(request.imageUrl().isBlank() ? null : request.imageUrl().trim());

        centreRepository.save(centre);
        return directoryService.listServiceCentres(true).stream()
                .filter(c -> c.id().equals(centreId))
                .findFirst()
                .orElseThrow();
    }

    @Override
    @Transactional
    public ServiceSummaryDTO createService(CreateServiceRequest request) {
        ServiceCentre centre = centreRepository.findById(request.centreId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CENTRE_NOT_FOUND", "Service centre not found."));

        String normalizedCode = request.code().trim().toUpperCase(Locale.ROOT);
        String normalizedPrefix = request.prefix().trim().toUpperCase(Locale.ROOT);
        if (serviceRepository.existsByCodeIgnoreCase(normalizedCode)) {
            throw new ApiException(HttpStatus.CONFLICT, "SERVICE_CODE_EXISTS", "Service code already exists.");
        }
        if (serviceRepository.existsByCentreIdAndPrefixIgnoreCase(centre.getId(), normalizedPrefix)) {
            throw new ApiException(HttpStatus.CONFLICT, "PREFIX_EXISTS", "Token prefix is already in use at this centre.");
        }

        ServiceCategory svc = new ServiceCategory();
        svc.setCentre(centre);
        svc.setCode(normalizedCode);
        svc.setName(request.name().trim());
        svc.setDescription(request.description().trim());
        svc.setPrefix(normalizedPrefix);
        svc.setAvgServiceSeconds(request.avgServiceSeconds() != null ? request.avgServiceSeconds() : 360);
        svc.setMaxDailyTokens(request.maxDailyTokens() != null ? request.maxDailyTokens() : 300);
        svc.setPriorityEnabled(request.priorityEnabled() == null || request.priorityEnabled());
        svc.setActive(true);
        svc = serviceRepository.save(svc);

        return directoryService.buildServiceSummary(svc, LocalDate.now(ZoneOffset.UTC));
    }

    @Override
    @Transactional
    public ServiceSummaryDTO updateService(Long serviceId, UpdateServiceRequest request) {
        ServiceCategory svc = serviceRepository.findByIdWithCentre(serviceId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found."));

        if (request.code() != null && !request.code().isBlank()) {
            String nextCode = request.code().trim().toUpperCase(Locale.ROOT);
            if (serviceRepository.existsByCodeIgnoreCaseAndIdNot(nextCode, serviceId)) {
                throw new ApiException(HttpStatus.CONFLICT, "SERVICE_CODE_EXISTS", "Another service already uses that code.");
            }
            svc.setCode(nextCode);
        }
        if (request.prefix() != null && !request.prefix().isBlank()) {
            String nextPrefix = request.prefix().trim().toUpperCase(Locale.ROOT);
            if (serviceRepository.existsByCentreIdAndPrefixIgnoreCaseAndIdNot(svc.getCentre().getId(), nextPrefix, serviceId)) {
                throw new ApiException(HttpStatus.CONFLICT, "PREFIX_EXISTS", "Prefix is already used by another service at this centre.");
            }
            svc.setPrefix(nextPrefix);
        }
        if (request.name() != null && !request.name().isBlank()) svc.setName(request.name().trim());
        if (request.description() != null && !request.description().isBlank()) svc.setDescription(request.description().trim());
        if (request.avgServiceSeconds() != null) svc.setAvgServiceSeconds(request.avgServiceSeconds());
        if (request.maxDailyTokens() != null) svc.setMaxDailyTokens(request.maxDailyTokens());
        if (request.priorityEnabled() != null) svc.setPriorityEnabled(request.priorityEnabled());
        if (request.isActive() != null) svc.setActive(request.isActive());

        svc = serviceRepository.save(svc);
        return directoryService.buildServiceSummary(svc, LocalDate.now(ZoneOffset.UTC));
    }

    @Override
    @Transactional(readOnly = true)
    public List<CounterDTO> listCounters() {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        return counterRepository.findAllWithDetailsOrderByCentreAndCode()
                .stream()
                .map(c -> counterOperationsService.toCounterDto(c, today))
                .toList();
    }

    @Override
    @Transactional
    public CounterDTO createCounter(CreateCounterRequest request) {
        ServiceCentre centre = centreRepository.findById(request.centreId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CENTRE_NOT_FOUND", "Service centre not found."));
        ServiceCategory service = serviceRepository.findByIdWithCentre(request.serviceId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found."));
        if (!service.getCentre().getId().equals(centre.getId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CENTRE_SERVICE_MISMATCH", "Service does not belong to the selected centre.");
        }

        String normalizedCode = request.code().trim().toUpperCase(Locale.ROOT);
        if (counterRepository.existsByCentreIdAndCodeIgnoreCase(centre.getId(), normalizedCode)) {
            throw new ApiException(HttpStatus.CONFLICT, "COUNTER_CODE_EXISTS", "Counter code already exists at this centre.");
        }

        User staffUser = null;
        if (request.staffUserId() != null) {
            staffUser = validateAssignableStaff(request.staffUserId(), null);
        }

        ServiceCounter counter = new ServiceCounter();
        counter.setCentre(centre);
        counter.setService(service);
        counter.setStaffUser(staffUser);
        counter.setCode(normalizedCode);
        counter.setName(request.name().trim());
        counter.setStatus(CounterStatus.ONLINE);
        counter.setPriorityStreak(0);
        counter = counterRepository.save(counter);

        return counterOperationsService.toCounterDto(counter, LocalDate.now(ZoneOffset.UTC));
    }

    @Override
    @Transactional
    public CounterDTO updateCounter(Long counterId, UpdateCounterRequest request) {
        ServiceCounter counter = counterRepository.findByIdForUpdate(counterId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "COUNTER_NOT_FOUND", "Counter not found."));

        if (request.serviceId() != null) {
            ServiceCategory service = serviceRepository.findByIdWithCentre(request.serviceId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "Service not found."));
            if (!service.getCentre().getId().equals(counter.getCentre().getId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "CENTRE_SERVICE_MISMATCH", "Service must belong to the same centre.");
            }
            counter.setService(service);
        }
        if (request.name() != null && !request.name().isBlank()) {
            counter.setName(request.name().trim());
        }
        if (request.staffUserId() != null) {
            counter.setStaffUser(validateAssignableStaff(request.staffUserId(), counter.getId()));
        } else {
            counter.setStaffUser(null);
        }

        counter = counterRepository.save(counter);
        return counterOperationsService.toCounterDto(counter, LocalDate.now(ZoneOffset.UTC));
    }

    private User validateAssignableStaff(Long staffUserId, Long currentCounterId) {
        User staff = userRepository.findById(staffUserId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "STAFF_NOT_FOUND", "Staff user account not found."));
        if (staff.getRole().getName() != RoleName.STAFF || !staff.isActive()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_STAFF_USER", "Selected user is not an active staff account.");
        }
        counterRepository.findByStaffUserId(staffUserId).ifPresent(existing -> {
            if (currentCounterId == null || !existing.getId().equals(currentCounterId)) {
                throw new ApiException(HttpStatus.CONFLICT, "STAFF_ALREADY_ASSIGNED", "That staff member is already assigned to another counter.");
            }
        });
        return staff;
    }

    @Override
    @Transactional
    public CounterDTO setCounterStatus(Long adminUserId, Long counterId, CounterStatusUpdateRequest request) {
        counterOperationsService.transitionCounterStatus(adminUserId, counterId, true, request);
        ServiceCounter updated = counterRepository.findById(counterId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "COUNTER_NOT_FOUND", "Counter not found."));
        return counterOperationsService.toCounterDto(updated, LocalDate.now(ZoneOffset.UTC));
    }

    @Override
    @Transactional(readOnly = true)
    public List<QueueTokenDTO> listQueues(String statusFilter, Long centreId) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        List<QueueToken> tokens = tokenRepository.findRecentWithDetails(PageRequest.of(0, 200));
        String filter = statusFilter == null ? "ACTIVE" : statusFilter.trim().toUpperCase(Locale.ROOT);

        List<QueueToken> filtered = tokens.stream()
                .filter(t -> centreId == null || t.getCentre().getId().equals(centreId))
                .filter(t -> {
                    if ("ALL".equals(filter)) return true;
                    if ("ACTIVE".equals(filter)) return t.getStatus().isActive();
                    return t.getStatus().name().equals(filter);
                })
                .toList();

        Map<Long, List<QueueToken>> orderedWaitingCache = new HashMap<>();
        Map<Long, String> servingCache = new HashMap<>();
        Map<Long, Integer> onlineCache = new HashMap<>();

        List<QueueTokenDTO> result = new ArrayList<>(filtered.size());
        for (QueueToken t : filtered) {
            Long serviceId = t.getService().getId();
            List<QueueToken> ordered = orderedWaitingCache.computeIfAbsent(
                    serviceId,
                    sid -> queueEngineService.fetchOrderedWaitingTokens(sid, today, 0)
            );
            String serving = servingCache.computeIfAbsent(
                    serviceId,
                    sid -> queueEngineService.findCurrentServingTokenNumber(sid, today)
            );
            int online = onlineCache.computeIfAbsent(
                    serviceId,
                    sid -> (int) counterRepository.countByServiceIdAndStatus(sid, CounterStatus.ONLINE)
            );
            Integer pos = t.getStatus() == TokenStatus.WAITING
                    ? QueueEngineServiceImpl.resolvePosition(ordered, t.getId())
                    : null;
            result.add(queueEngineService.toTokenDto(t, pos, ordered.size(), serving, online, true));
        }

        return result;
    }

    @Override
    @Transactional
    public QueueTokenDTO overrideTokenPriority(Long adminUserId, Long tokenId, OverridePriorityRequest request) {
        QueueToken token = tokenRepository.findByIdForUpdate(tokenId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TOKEN_NOT_FOUND", "Queue token not found."));

        if (token.getStatus() != TokenStatus.WAITING) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "PRIORITY_OVERRIDE_NOT_WAITING",
                    "Priority can only be overridden while the token is still WAITING."
            );
        }

        User admin = userRepository.findById(adminUserId).orElse(null);
        PriorityLevel prev = token.getPriorityLevel();
        token.setPriorityLevel(request.priorityLevel());
        token.setPriorityReason(request.reason().trim());
        token = tokenRepository.save(token);

        QueueEvent event = new QueueEvent();
        event.setToken(token);
        event.setActorUser(admin);
        event.setEventType("PRIORITY_OVERRIDDEN");
        event.setPreviousStatus(prev.name());
        event.setNewStatus(request.priorityLevel().name());
        event.setNotes(request.reason().trim());
        eventRepository.save(event);

        queueEngineService.recalculateServiceQueue(token.getService().getId(), token.getOperatingDate(), null);

        webSocketRegistry.broadcastQueueUpdated(
                "PRIORITY_OVERRIDDEN",
                token.getCentre().getId(),
                token.getService().getId(),
                null,
                token.getTokenNumber()
        );

        QueueToken refreshed = tokenRepository.findByIdWithDetails(token.getId()).orElse(token);
        List<QueueToken> ordered = queueEngineService.fetchOrderedWaitingTokens(
                refreshed.getService().getId(), refreshed.getOperatingDate(), 0);
        Integer pos = QueueEngineServiceImpl.resolvePosition(ordered, refreshed.getId());
        String serving = queueEngineService.findCurrentServingTokenNumber(
                refreshed.getService().getId(), refreshed.getOperatingDate());
        int online = (int) counterRepository.countByServiceIdAndStatus(
                refreshed.getService().getId(), CounterStatus.ONLINE);

        return queueEngineService.toTokenDto(refreshed, pos, ordered.size(), serving, online, true);
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserDTO> listLoginUsers() {
        return userRepository.findAllLoginUsersOrderByCreatedAtDesc()
                .stream()
                .map(authService::toUserDto)
                .toList();
    }

    @Override
    @Transactional
    public UserDTO createStaffUser(CreateStaffUserRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_TAKEN", "An account with this email already exists.");
        }

        Role staffRole = roleRepository.findByName(RoleName.STAFF)
                .orElseThrow(() -> new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "ROLE_MISSING", "STAFF role not configured."));

        ServiceCounter targetCounter = null;
        if (request.counterId() != null) {
            targetCounter = counterRepository.findByIdForUpdate(request.counterId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "COUNTER_NOT_FOUND", "Selected counter not found."));
            if (targetCounter.getStaffUser() != null && targetCounter.getStaffUser().isCanLogin()) {
                throw new ApiException(HttpStatus.CONFLICT, "COUNTER_ALREADY_STAFFED", "Selected counter already has a login staff member assigned.");
            }
        }

        User staff = new User();
        staff.setRole(staffRole);
        staff.setFullName(request.fullName().trim());
        staff.setEmail(normalizedEmail);
        staff.setPhone(request.phone() != null && !request.phone().isBlank() ? request.phone().trim() : null);
        staff.setPasswordHash(passwordEncoder.encode(request.password()));
        staff.setCanLogin(true);
        staff.setActive(true);
        staff.setEmailNotificationsEnabled(true);
        staff = userRepository.save(staff);

        if (targetCounter != null) {
            targetCounter.setStaffUser(staff);
            counterRepository.save(targetCounter);
        }

        return authService.toUserDto(staff);
    }

    @Override
    @Transactional
    public UserDTO updateUserStatus(Long adminUserId, Long targetUserId, UpdateUserStatusRequest request) {
        if (adminUserId.equals(targetUserId) && Boolean.FALSE.equals(request.isActive())) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "SELF_DEACTIVATION_BLOCKED",
                    "Administrators cannot deactivate their own active session account."
            );
        }

        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User account not found."));
        target.setActive(Boolean.TRUE.equals(request.isActive()));
        target = userRepository.save(target);
        return authService.toUserDto(target);
    }

    @Override
    @Transactional(readOnly = true)
    public List<QueueEventDTO> listEvents(String eventType, int limit) {
        String filter = (eventType == null || eventType.isBlank() || "ALL".equalsIgnoreCase(eventType))
                ? null
                : eventType.trim();
        int safeLimit = Math.max(1, Math.min(200, limit));
        return eventRepository.findRecentEvents(filter, PageRequest.of(0, safeLimit))
                .stream()
                .map(AdminServiceImpl::toEventDto)
                .toList();
    }

    private static QueueEventDTO toEventDto(QueueEvent qe) {
        String serviceName = null;
        String centreName = null;
        if (qe.getToken() != null) {
            serviceName = qe.getToken().getService().getName();
            centreName = qe.getToken().getCentre().getName();
        } else if (qe.getCounter() != null) {
            serviceName = qe.getCounter().getService().getName();
            centreName = qe.getCounter().getCentre().getName();
        }

        return new QueueEventDTO(
                qe.getId(),
                qe.getToken() != null ? qe.getToken().getId() : null,
                qe.getToken() != null ? qe.getToken().getTokenNumber() : null,
                qe.getCounter() != null ? qe.getCounter().getId() : null,
                qe.getCounter() != null ? qe.getCounter().getCode() : null,
                serviceName,
                centreName,
                qe.getActorUser() != null ? qe.getActorUser().getId() : null,
                qe.getActorUser() != null ? qe.getActorUser().getFullName() : null,
                qe.getActorUser() != null ? qe.getActorUser().getRole().getName() : null,
                qe.getEventType(),
                qe.getPreviousStatus(),
                qe.getNewStatus(),
                qe.getNotes(),
                qe.getCreatedAt()
        );
    }

    private static double roundOneDecimal(double val) {
        return Math.round(val * 10.0) / 10.0;
    }
}
