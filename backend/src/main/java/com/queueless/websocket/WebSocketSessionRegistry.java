package com.queueless.websocket;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.queueless.domain.enums.CounterStatus;
import com.queueless.dto.response.NotificationDTO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class WebSocketSessionRegistry {

    private static final Logger log = LoggerFactory.getLogger(WebSocketSessionRegistry.class);

    public static class ClientConnection {
        private final WebSocketSession session;
        private final String clientId;
        private final Set<String> rooms = ConcurrentHashMap.newKeySet();
        private volatile Long userId;

        public ClientConnection(WebSocketSession session, String clientId) {
            this.session = session;
            this.clientId = clientId;
            this.rooms.add("public");
        }

        public WebSocketSession getSession() {
            return session;
        }

        public String getClientId() {
            return clientId;
        }

        public Set<String> getRooms() {
            return rooms;
        }

        public Long getUserId() {
            return userId;
        }

        public void setUserId(Long userId) {
            this.userId = userId;
        }
    }

    private final ConcurrentHashMap<String, ClientConnection> sessions = new ConcurrentHashMap<>();
    private final ObjectMapper objectMapper;

    public WebSocketSessionRegistry(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public ClientConnection register(WebSocketSession session, String clientId) {
        ClientConnection conn = new ClientConnection(session, clientId);
        sessions.put(session.getId(), conn);
        return conn;
    }

    public ClientConnection get(String sessionId) {
        return sessions.get(sessionId);
    }

    public void unregister(String sessionId) {
        sessions.remove(sessionId);
    }

    public void sendToSession(WebSocketSession session, Object payload) {
        if (!session.isOpen()) {
            return;
        }
        try {
            String json = objectMapper.writeValueAsString(payload);
            synchronized (session) {
                if (session.isOpen()) {
                    session.sendMessage(new TextMessage(json));
                }
            }
        } catch (IOException ex) {
            log.debug("Failed to send WebSocket message to session {}", session.getId(), ex);
        }
    }

    public void broadcastQueueUpdated(
            String eventType,
            Long centreId,
            Long serviceId,
            Long counterId,
            String tokenNumber
    ) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "queue:updated");
        payload.put("eventType", eventType);
        payload.put("centreId", centreId);
        payload.put("serviceId", serviceId);
        payload.put("counterId", counterId);
        payload.put("tokenNumber", tokenNumber);
        payload.put("timestamp", Instant.now().toString());

        List<String> targetRooms = List.of(
                "public",
                "centre:" + centreId,
                "service:" + serviceId
        );
        runAfterCommit(() -> broadcastToRooms(targetRooms, payload));
    }

    public void broadcastCounterUpdated(
            Long centreId,
            Long serviceId,
            Long counterId,
            CounterStatus status
    ) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "counter:updated");
        payload.put("centreId", centreId);
        payload.put("serviceId", serviceId);
        payload.put("counterId", counterId);
        payload.put("status", status.name());
        payload.put("timestamp", Instant.now().toString());

        List<String> targetRooms = List.of(
                "public",
                "centre:" + centreId,
                "service:" + serviceId
        );
        runAfterCommit(() -> broadcastToRooms(targetRooms, payload));
    }

    public void sendNotification(Long userId, NotificationDTO notification) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "notification:created");
        payload.put("notification", notification);

        String userRoom = "user:" + userId;
        runAfterCommit(() -> broadcastToRooms(List.of(userRoom), payload));
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private void broadcastToRooms(List<String> targetRooms, Object payload) {
        String json;
        try {
            json = objectMapper.writeValueAsString(payload);
        } catch (IOException ex) {
            log.warn("Unable to serialize WebSocket event", ex);
            return;
        }
        TextMessage message = new TextMessage(json);
        for (ClientConnection conn : sessions.values()) {
            if (!conn.getSession().isOpen()) {
                continue;
            }
            boolean subscribed = false;
            for (String room : targetRooms) {
                if (conn.getRooms().contains(room)) {
                    subscribed = true;
                    break;
                }
            }
            if (!subscribed) {
                continue;
            }
            try {
                synchronized (conn.getSession()) {
                    if (conn.getSession().isOpen()) {
                        conn.getSession().sendMessage(message);
                    }
                }
            } catch (IOException ex) {
                log.debug("Failed sending broadcast to client {}", conn.getClientId(), ex);
            }
        }
    }
}
