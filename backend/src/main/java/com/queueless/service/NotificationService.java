package com.queueless.service;

import com.queueless.domain.entity.QueueToken;
import com.queueless.domain.entity.User;
import com.queueless.domain.enums.NotificationType;
import com.queueless.dto.response.NotificationDTO;

import java.util.List;

public interface NotificationService {

    NotificationDTO createNotification(
            User user,
            QueueToken token,
            NotificationType type,
            String title,
            String message
    );

    List<NotificationDTO> listForUser(Long userId);

    NotificationDTO markRead(Long userId, Long notificationId);

    void markAllRead(Long userId);
}
