package com.queueless.websocket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.queueless.domain.entity.User;
import com.queueless.repository.UserRepository;
import com.queueless.security.JwtService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Component
public class QueueWebSocketHandler extends TextWebSocketHandler {

    private final WebSocketSessionRegistry registry;
    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public QueueWebSocketHandler(
            WebSocketSessionRegistry registry,
            JwtService jwtService,
            UserRepository userRepository,
            ObjectMapper objectMapper
    ) {
        this.registry = registry;
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        String clientId = UUID.randomUUID().toString();
        registry.register(session, clientId);
        registry.sendToSession(session, Map.of(
                "type", "connected",
                "clientId", clientId,
                "serverTime", Instant.now().toString()
        ));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        WebSocketSessionRegistry.ClientConnection conn = registry.get(session.getId());
        if (conn == null) {
            return;
        }
        try {
            JsonNode root = objectMapper.readTree(message.getPayload());
            String type = root.path("type").asText("");
            switch (type) {
                case "subscribe" -> {
                    JsonNode roomsNode = root.path("rooms");
                    if (roomsNode.isArray()) {
                        for (JsonNode roomNode : roomsNode) {
                            String room = roomNode.asText("").trim();
                            if (!room.isEmpty() && !room.startsWith("user:")) {
                                conn.getRooms().add(room);
                            }
                        }
                    }
                }
                case "auth" -> handleAuthFrame(session, conn, root.path("token").asText(""));
                case "logout" -> {
                    if (conn.getUserId() != null) {
                        conn.getRooms().remove("user:" + conn.getUserId());
                        conn.setUserId(null);
                    }
                }
                default -> {
                    // Ignore unknown message frames cleanly
                }
            }
        } catch (Exception ignored) {
            // Ignore malformed JSON frames cleanly
        }
    }

    private void handleAuthFrame(
            WebSocketSession session,
            WebSocketSessionRegistry.ClientConnection conn,
            String token
    ) {
        if (token == null || token.isBlank()) {
            registry.sendToSession(session, Map.of(
                    "type", "auth_error",
                    "message", "Missing WebSocket authentication token."
            ));
            return;
        }
        try {
            Claims claims = jwtService.parseToken(token.trim());
            Long userId = Long.parseLong(claims.getSubject());
            User user = userRepository.findById(userId).orElse(null);
            if (user == null || !user.isActive() || !user.isCanLogin()) {
                registry.sendToSession(session, Map.of(
                        "type", "auth_error",
                        "message", "Account inactive or unauthorized."
                ));
                return;
            }
            if (conn.getUserId() != null) {
                conn.getRooms().remove("user:" + conn.getUserId());
            }
            conn.setUserId(user.getId());
            conn.getRooms().add("user:" + user.getId());
            registry.sendToSession(session, Map.of(
                    "type", "authenticated",
                    "userId", user.getId(),
                    "role", user.getRole().getName().name()
            ));
        } catch (JwtException | IllegalArgumentException ex) {
            registry.sendToSession(session, Map.of(
                    "type", "auth_error",
                    "message", "Invalid or expired WebSocket token."
            ));
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        registry.unregister(session.getId());
    }
}
