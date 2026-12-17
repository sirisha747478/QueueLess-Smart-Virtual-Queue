package com.queueless.service.impl;

import com.queueless.domain.entity.QueueToken;
import com.queueless.domain.entity.ServiceCategory;
import com.queueless.domain.entity.ServiceCentre;
import com.queueless.domain.entity.ServiceCounter;
import com.queueless.domain.enums.CounterStatus;
import com.queueless.domain.enums.TokenStatus;
import com.queueless.dto.response.LobbyBoardDTO;
import com.queueless.dto.response.ServiceCentreDTO;
import com.queueless.dto.response.ServiceSummaryDTO;
import com.queueless.exception.ApiException;
import com.queueless.repository.QueueTokenRepository;
import com.queueless.repository.ServiceCategoryRepository;
import com.queueless.repository.ServiceCentreRepository;
import com.queueless.repository.ServiceCounterRepository;
import com.queueless.repository.ServiceHistoryRepository;
import com.queueless.service.DirectoryService;
import com.queueless.service.QueueEngineService;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StreamUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

@Service
public class DirectoryServiceImpl implements DirectoryService {

    private final ServiceCentreRepository centreRepository;
    private final ServiceCategoryRepository serviceRepository;
    private final ServiceCounterRepository counterRepository;
    private final QueueTokenRepository tokenRepository;
    private final ServiceHistoryRepository historyRepository;
    private final QueueEngineService queueEngineService;

    public DirectoryServiceImpl(
            ServiceCentreRepository centreRepository,
            ServiceCategoryRepository serviceRepository,
            ServiceCounterRepository counterRepository,
            QueueTokenRepository tokenRepository,
            ServiceHistoryRepository historyRepository,
            QueueEngineService queueEngineService
    ) {
        this.centreRepository = centreRepository;
        this.serviceRepository = serviceRepository;
        this.counterRepository = counterRepository;
        this.tokenRepository = tokenRepository;
        this.historyRepository = historyRepository;
        this.queueEngineService = queueEngineService;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ServiceCentreDTO> listServiceCentres(boolean includeInactive) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        List<ServiceCentre> centres = includeInactive
                ? centreRepository.findAllByOrderByNameAsc()
                : centreRepository.findByActiveTrueOrderByNameAsc();

        List<ServiceCentreDTO> result = new ArrayList<>(centres.size());
        for (ServiceCentre centre : centres) {
            List<ServiceCategory> services = includeInactive
                    ? serviceRepository.findByCentreIdOrderByNameAsc(centre.getId())
                    : serviceRepository.findByCentreIdAndActiveTrueOrderByNameAsc(centre.getId());

            List<ServiceSummaryDTO> serviceSummaries = new ArrayList<>(services.size());
            int waitingTotal = 0;

            for (ServiceCategory svc : services) {
                ServiceSummaryDTO summary = buildServiceSummary(svc, today);
                waitingTotal += summary.waitingCount();
                serviceSummaries.add(summary);
            }

            List<ServiceCounter> centreCounters = counterRepository.findByCentreIdOrderByCodeAsc(centre.getId());
            int onlineCounters = (int) centreCounters.stream()
                    .filter(c -> c.getStatus() == CounterStatus.ONLINE)
                    .count();
            int servedToday = (int) historyRepository.countByCentreIdAndOperatingDateAndFinalStatus(
                    centre.getId(), today, TokenStatus.SERVED);

            result.add(new ServiceCentreDTO(
                    centre.getId(),
                    centre.getCode(),
                    centre.getName(),
                    centre.getCategory(),
                    centre.getAddress(),
                    centre.getCity(),
                    centre.getOpeningTime(),
                    centre.getClosingTime(),
                    centre.getPriorityRatio(),
                    centre.isActive(),
                    centre.getImageUrl(),
                    waitingTotal,
                    onlineCounters,
                    centreCounters.size(),
                    servedToday,
                    serviceSummaries
            ));
        }

        return result;
    }

    public ServiceSummaryDTO buildServiceSummary(ServiceCategory svc, LocalDate today) {
        int observedSeconds = queueEngineService.computeObservedServiceSeconds(svc.getId(), svc.getAvgServiceSeconds());
        int issuedToday = (int) tokenRepository.countByServiceIdAndOperatingDate(svc.getId(), today);
        int waitingCount = (int) tokenRepository.countByServiceIdAndOperatingDateAndStatus(
                svc.getId(), today, TokenStatus.WAITING);
        List<ServiceCounter> counters = counterRepository.findByServiceIdOrderByCodeAsc(svc.getId());
        int onlineCounters = (int) counters.stream()
                .filter(c -> c.getStatus() == CounterStatus.ONLINE)
                .count();
        int effectiveCounters = Math.max(1, onlineCounters);
        int estimatedWaitSeconds = (int) Math.round((waitingCount * (double) observedSeconds) / effectiveCounters);

        String currentServingToken = tokenRepository
                .findFirstByServiceIdAndOperatingDateAndStatusInOrderByCalledAtDesc(
                        svc.getId(), today, List.of(TokenStatus.SERVING, TokenStatus.CALLED))
                .map(QueueToken::getTokenNumber)
                .orElse(null);

        return new ServiceSummaryDTO(
                svc.getId(),
                svc.getCentre().getId(),
                svc.getCode(),
                svc.getName(),
                svc.getDescription(),
                svc.getPrefix(),
                svc.getAvgServiceSeconds(),
                observedSeconds,
                svc.getMaxDailyTokens(),
                issuedToday,
                waitingCount,
                onlineCounters,
                counters.size(),
                currentServingToken,
                estimatedWaitSeconds,
                svc.isPriorityEnabled(),
                svc.isActive()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public LobbyBoardDTO buildLobbyBoard() {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        List<ServiceCentre> centres = centreRepository.findByActiveTrueOrderByNameAsc();
        List<LobbyBoardDTO.LobbyCentreDTO> boardCentres = new ArrayList<>(centres.size());

        for (ServiceCentre centre : centres) {
            List<ServiceCounter> counters = counterRepository.findByCentreIdOrderByCodeAsc(centre.getId());
            List<LobbyBoardDTO.LobbyCounterCardDTO> counterCards = new ArrayList<>(counters.size());
            for (ServiceCounter c : counters) {
                QueueToken activeToken = c.getCurrentToken();
                counterCards.add(new LobbyBoardDTO.LobbyCounterCardDTO(
                        c.getId(),
                        c.getCode(),
                        c.getName(),
                        c.getService().getId(),
                        c.getService().getName(),
                        c.getStatus(),
                        activeToken != null ? activeToken.getTokenNumber() : null,
                        activeToken != null ? activeToken.getPriorityLevel() : null,
                        activeToken != null ? activeToken.getRecallCount() : 0,
                        activeToken != null ? activeToken.getCalledAt() : null
                ));
            }

            List<ServiceCategory> services = serviceRepository.findByCentreIdAndActiveTrueOrderByNameAsc(centre.getId());
            List<LobbyBoardDTO.LobbyServiceQueueDTO> serviceQueues = new ArrayList<>(services.size());
            for (ServiceCategory svc : services) {
                int maxStreak = counters.stream()
                        .filter(c -> c.getService().getId().equals(svc.getId()) && c.getStatus() == CounterStatus.ONLINE)
                        .mapToInt(ServiceCounter::getPriorityStreak)
                        .max()
                        .orElse(0);
                List<QueueToken> ordered = queueEngineService.fetchOrderedWaitingTokens(svc.getId(), today, maxStreak);
                int onlineCounters = (int) counters.stream()
                        .filter(c -> c.getService().getId().equals(svc.getId()) && c.getStatus() == CounterStatus.ONLINE)
                        .count();
                int observedSeconds = queueEngineService.computeObservedServiceSeconds(svc.getId(), svc.getAvgServiceSeconds());
                int estimatedWait = (int) Math.round((ordered.size() * (double) observedSeconds) / Math.max(1, onlineCounters));

                List<LobbyBoardDTO.NextTokenDTO> nextTokens = new ArrayList<>();
                int limit = Math.min(5, ordered.size());
                for (int i = 0; i < limit; i++) {
                    QueueToken t = ordered.get(i);
                    nextTokens.add(new LobbyBoardDTO.NextTokenDTO(
                            t.getTokenNumber(),
                            t.getPriorityLevel(),
                            i + 1
                    ));
                }

                serviceQueues.add(new LobbyBoardDTO.LobbyServiceQueueDTO(
                        svc.getId(),
                        svc.getName(),
                        svc.getPrefix(),
                        ordered.size(),
                        onlineCounters,
                        estimatedWait,
                        nextTokens
                ));
            }

            boardCentres.add(new LobbyBoardDTO.LobbyCentreDTO(
                    centre.getId(),
                    centre.getName(),
                    centre.getCategory(),
                    centre.getCity(),
                    counterCards,
                    serviceQueues
            ));
        }

        return new LobbyBoardDTO(today.toString(), Instant.now(), boardCentres);
    }

    @Override
    public String getPostgreSqlSchema() {
        try {
            ClassPathResource resource = new ClassPathResource("db/migration/V1__init_schema.sql");
            return StreamUtils.copyToString(resource.getInputStream(), StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "SCHEMA_UNAVAILABLE", "PostgreSQL schema migration file could not be read.");
        }
    }
}
