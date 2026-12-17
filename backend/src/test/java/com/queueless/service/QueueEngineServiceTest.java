package com.queueless.service;

import com.queueless.domain.entity.QueueToken;
import com.queueless.domain.entity.Role;
import com.queueless.domain.entity.ServiceCategory;
import com.queueless.domain.entity.ServiceCentre;
import com.queueless.domain.entity.User;
import com.queueless.domain.enums.PriorityLevel;
import com.queueless.domain.enums.RoleName;
import com.queueless.domain.enums.TokenStatus;
import com.queueless.dto.request.CancelTokenRequest;
import com.queueless.dto.request.JoinQueueRequest;
import com.queueless.exception.ApiException;
import com.queueless.repository.NotificationRepository;
import com.queueless.repository.QueueEventRepository;
import com.queueless.repository.QueueTokenRepository;
import com.queueless.repository.ServiceCategoryRepository;
import com.queueless.repository.ServiceCounterRepository;
import com.queueless.repository.ServiceHistoryRepository;
import com.queueless.repository.UserRepository;
import com.queueless.service.impl.QueueEngineServiceImpl;
import com.queueless.websocket.WebSocketSessionRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class QueueEngineServiceTest {

    @Mock
    private QueueTokenRepository tokenRepository;
    @Mock
    private ServiceCategoryRepository serviceRepository;
    @Mock
    private ServiceCounterRepository counterRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private QueueEventRepository eventRepository;
    @Mock
    private ServiceHistoryRepository historyRepository;
    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private WebSocketSessionRegistry webSocketRegistry;

    @InjectMocks
    private QueueEngineServiceImpl queueEngineService;

    private ServiceCentre centre;
    private ServiceCategory service;
    private User customer;

    @BeforeEach
    void setUp() {
        centre = new ServiceCentre();
        centre.setId(1L);
        centre.setName("Metro General Hospital");
        centre.setAddress("420 Civic Medical Way");
        centre.setPriorityRatio(2);
        centre.setActive(true);

        service = new ServiceCategory();
        service.setId(10L);
        service.setCentre(centre);
        service.setCode("HOSP-OPD");
        service.setName("Outpatient Triage");
        service.setPrefix("H");
        service.setAvgServiceSeconds(420);
        service.setMaxDailyTokens(200);
        service.setPriorityEnabled(true);
        service.setActive(true);

        Role customerRole = new Role();
        customerRole.setId(1L);
        customerRole.setName(RoleName.CUSTOMER);

        customer = new User();
        customer.setId(100L);
        customer.setRole(customerRole);
        customer.setFullName("Jordan Lee");
        customer.setEmail("jordan@example.com");
        customer.setActive(true);
    }

    @Test
    void joinQueueRejectsDuplicateActiveToken() {
        when(serviceRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(service));
        when(userRepository.findById(100L)).thenReturn(Optional.of(customer));

        QueueToken existing = new QueueToken();
        existing.setId(55L);
        existing.setStatus(TokenStatus.WAITING);
        when(tokenRepository.findFirstByUserIdAndServiceIdAndOperatingDateAndStatusIn(
                eq(100L), eq(10L), any(LocalDate.class), anyCollection()))
                .thenReturn(Optional.of(existing));

        ApiException ex = assertThrows(ApiException.class, () ->
                queueEngineService.joinQueue(100L, new JoinQueueRequest(10L, PriorityLevel.NORMAL, null)));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("DUPLICATE_ACTIVE_TOKEN", ex.getCode());
    }

    @Test
    void joinQueueRejectsEmergencyWithoutReason() {
        when(serviceRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(service));
        when(userRepository.findById(100L)).thenReturn(Optional.of(customer));

        ApiException ex = assertThrows(ApiException.class, () ->
                queueEngineService.joinQueue(100L, new JoinQueueRequest(10L, PriorityLevel.EMERGENCY, "ok")));

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertEquals("EMERGENCY_REASON_REQUIRED", ex.getCode());
    }

    @Test
    void joinQueueRejectsWhenDailyCapacityReached() {
        when(serviceRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(service));
        when(userRepository.findById(100L)).thenReturn(Optional.of(customer));
        when(tokenRepository.findFirstByUserIdAndServiceIdAndOperatingDateAndStatusIn(
                eq(100L), eq(10L), any(LocalDate.class), anyCollection()))
                .thenReturn(Optional.empty());
        when(tokenRepository.countByServiceIdAndOperatingDate(eq(10L), any(LocalDate.class)))
                .thenReturn(200L);

        ApiException ex = assertThrows(ApiException.class, () ->
                queueEngineService.joinQueue(100L, new JoinQueueRequest(10L, PriorityLevel.NORMAL, null)));

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals("DAILY_LIMIT_REACHED", ex.getCode());
    }

    @Test
    void cancelTokenRejectsOtherCustomerAndTerminalTokens() {
        QueueToken token = new QueueToken();
        token.setId(88L);
        token.setUser(customer);
        token.setService(service);
        token.setCentre(centre);
        token.setStatus(TokenStatus.SERVED);
        token.setJoinedAt(Instant.now());

        when(tokenRepository.findByIdForUpdate(88L)).thenReturn(Optional.of(token));

        ApiException forbidden = assertThrows(ApiException.class, () ->
                queueEngineService.cancelToken(999L, false, 88L, new CancelTokenRequest("Not mine")));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatus());

        ApiException finalized = assertThrows(ApiException.class, () ->
                queueEngineService.cancelToken(100L, false, 88L, new CancelTokenRequest("Too late")));
        assertEquals(HttpStatus.CONFLICT, finalized.getStatus());
        assertEquals("TOKEN_ALREADY_FINALIZED", finalized.getCode());
    }
}
