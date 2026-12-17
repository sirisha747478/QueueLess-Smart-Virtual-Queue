package com.queueless.service.impl;

import com.queueless.domain.entity.Notification;
import com.queueless.domain.entity.QueueToken;
import com.queueless.domain.entity.User;
import com.queueless.domain.enums.NotificationType;
import com.queueless.dto.response.NotificationDTO;
import com.queueless.exception.ApiException;
import com.queueless.repository.NotificationRepository;
import com.queueless.service.NotificationService;
import com.queueless.websocket.WebSocketSessionRegistry;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class NotificationServiceImpl implements NotificationService {

    private final NotificationRepository notificationRepository;
    private final WebSocketSessionRegistry webSocketRegistry;

    public NotificationServiceImpl(
            NotificationRepository notificationRepository,
            WebSocketSessionRegistry webSocketRegistry
    ) {
        this.notificationRepository = notificationRepository;
        this.webSocketRegistry = webSocketRegistry;
    }

    @Override
    @Transactional
    public NotificationDTO createNotification(
            User user,
            QueueToken token,
            NotificationType type,
            String title,
            String message
    ) {
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setToken(token);
        notification.setType(type);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setChannel(user.isEmailNotificationsEnabled() ? "IN_APP_EMAIL" : "IN_APP");
        notification.setRead(false);
        notification = notificationRepository.save(notification);

        NotificationDTO dto = toDto(notification);
        webSocketRegistry.sendNotification(user.getId(), dto);
        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<NotificationDTO> listForUser(Long userId) {
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(0, 50))
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Override
    @Transactional
    public NotificationDTO markRead(Long userId, Long notificationId) {
        Notification notification = notificationRepository.findByIdAndUserId(notificationId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "NOTIFICATION_NOT_FOUND",
                        "Notification not found."
                ));
        notification.setRead(true);
        notification = notificationRepository.save(notification);
        return toDto(notification);
    }

    @Override
    @Transactional
    public void markAllRead(Long userId) {
        notificationRepository.markAllReadByUserId(userId);
    }

    private NotificationDTO toDto(Notification n) {
        return new NotificationDTO(
                n.getId(),
                n.getUser().getId(),
                n.getToken() != null ? n.getToken().getId() : null,
                n.getType(),
                n.getTitle(),
                n.getMessage(),
                n.getChannel(),
                n.isRead(),
                n.getCreatedAt()
        );
    }
}
