package com.queueless.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class QueueLessIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void fullEndToEndQueueLifecycleAndRbacWorkflow() throws Exception {
        // 1. Initial status shows adminClaimed = false
        mockMvc.perform(get("/api/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.adminClaimed", is(false)));

        // 2. First-run admin bootstrap succeeds, second attempt returns 409
        MvcResult adminRes = mockMvc.perform(post("/api/auth/bootstrap-admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Primary Admin",
                                  "email": "admin@queueless.test",
                                  "password": "AdminPassword123!"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andExpect(jsonPath("$.user.role", is("ADMIN")))
                .andReturn();

        String adminJwt = objectMapper.readTree(adminRes.getResponse().getContentAsString())
                .get("token").asText();

        mockMvc.perform(post("/api/auth/bootstrap-admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Second Admin",
                                  "email": "admin2@queueless.test",
                                  "password": "AdminPassword123!"
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code", is("ADMIN_ALREADY_CLAIMED")));

        // 3. Admin creates centre, service, counter, and staff account
        MvcResult centreRes = mockMvc.perform(post("/api/admin/centres")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "TEST-HOSP",
                                  "name": "Test Medical Centre",
                                  "category": "Healthcare",
                                  "address": "100 Main St",
                                  "city": "San Jose",
                                  "openingTime": "08:00",
                                  "closingTime": "18:00",
                                  "priorityRatio": 2
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        long centreId = objectMapper.readTree(centreRes.getResponse().getContentAsString())
                .path("centre").path("id").asLong();

        MvcResult serviceRes = mockMvc.perform(post("/api/admin/services")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "centreId": %d,
                                  "code": "TEST-TRIAGE",
                                  "name": "Triage Intake",
                                  "description": "Emergency and general triage intake",
                                  "prefix": "T",
                                  "avgServiceSeconds": 300,
                                  "maxDailyTokens": 100,
                                  "priorityEnabled": true
                                }
                                """.formatted(centreId)))
                .andExpect(status().isCreated())
                .andReturn();
        long serviceId = objectMapper.readTree(serviceRes.getResponse().getContentAsString())
                .path("service").path("id").asLong();

        MvcResult counterRes = mockMvc.perform(post("/api/admin/counters")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "centreId": %d,
                                  "serviceId": %d,
                                  "code": "T-01",
                                  "name": "Desk 1"
                                }
                                """.formatted(centreId, serviceId)))
                .andExpect(status().isCreated())
                .andReturn();
        long counterId = objectMapper.readTree(counterRes.getResponse().getContentAsString())
                .path("counter").path("id").asLong();

        mockMvc.perform(post("/api/admin/users/staff")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Staff One",
                                  "email": "staff1@queueless.test",
                                  "phone": "+1-555-0001",
                                  "password": "StaffPassword123!",
                                  "counterId": %d
                                }
                                """.formatted(counterId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.role", is("STAFF")));

        MvcResult staffLoginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "staff1@queueless.test",
                                  "password": "StaffPassword123!"
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String staffJwt = objectMapper.readTree(staffLoginRes.getResponse().getContentAsString())
                .get("token").asText();

        // 4. Register two customers and verify RBAC isolation
        MvcResult cust1Res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Alice Customer",
                                  "email": "alice@queueless.test",
                                  "password": "CustomerPass123!"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String cust1Jwt = objectMapper.readTree(cust1Res.getResponse().getContentAsString())
                .get("token").asText();

        MvcResult cust2Res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Bob Emergency",
                                  "email": "bob@queueless.test",
                                  "password": "CustomerPass123!"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String cust2Jwt = objectMapper.readTree(cust2Res.getResponse().getContentAsString())
                .get("token").asText();

        // Unauthenticated -> 401; Customer hitting admin/staff -> 403
        mockMvc.perform(get("/api/customer/tokens"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/overview")
                        .header("Authorization", "Bearer " + cust1Jwt))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/staff/workspace")
                        .header("Authorization", "Bearer " + cust1Jwt))
                .andExpect(status().isForbidden());

        // 5. Alice joins NORMAL, duplicate blocked, Bob joins EMERGENCY
        MvcResult join1Res = mockMvc.perform(post("/api/customer/tokens/join")
                        .header("Authorization", "Bearer " + cust1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "serviceId": %d,
                                  "priorityLevel": "NORMAL"
                                }
                                """.formatted(serviceId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token.tokenNumber", is("T-001")))
                .andReturn();
        long aliceTokenId = objectMapper.readTree(join1Res.getResponse().getContentAsString())
                .path("token").path("id").asLong();

        mockMvc.perform(post("/api/customer/tokens/join")
                        .header("Authorization", "Bearer " + cust1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "serviceId": %d,
                                  "priorityLevel": "NORMAL"
                                }
                                """.formatted(serviceId)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code", is("DUPLICATE_ACTIVE_TOKEN")));

        MvcResult join2Res = mockMvc.perform(post("/api/customer/tokens/join")
                        .header("Authorization", "Bearer " + cust2Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "serviceId": %d,
                                  "priorityLevel": "EMERGENCY",
                                  "priorityReason": "Acute dizziness at reception"
                                }
                                """.formatted(serviceId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token.tokenNumber", is("T-002")))
                .andExpect(jsonPath("$.token.queuePosition", is(1)))
                .andReturn();
        long bobTokenId = objectMapper.readTree(join2Res.getResponse().getContentAsString())
                .path("token").path("id").asLong();

        // 6. Staff calls next -> Bob's EMERGENCY token T-002 is called first, recalled, and served
        mockMvc.perform(post("/api/staff/counter/call-next")
                        .header("Authorization", "Bearer " + staffJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workspace.counter.currentTokenNumber", is("T-002")));

        mockMvc.perform(post("/api/staff/counter/recall")
                        .header("Authorization", "Bearer " + staffJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workspace.counter.currentTokenRecallCount", is(1)));

        mockMvc.perform(post("/api/staff/counter/serve")
                        .header("Authorization", "Bearer " + staffJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tokenId\": %d}".formatted(bobTokenId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workspace.counter.servedToday", is(1)));

        // Double serve returns 409 NO_ACTIVE_TOKEN
        mockMvc.perform(post("/api/staff/counter/serve")
                        .header("Authorization", "Bearer " + staffJwt))
                .andExpect(status().isConflict());

        // 7. Staff calls Alice T-001, tests offline handoff guard, returns Alice to queue, then Alice cancels
        mockMvc.perform(post("/api/staff/counter/call-next")
                        .header("Authorization", "Bearer " + staffJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workspace.counter.currentTokenNumber", is("T-001")));

        mockMvc.perform(patch("/api/staff/counter/status")
                        .header("Authorization", "Bearer " + staffJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"OFFLINE\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code", is("ACTIVE_TOKEN_HANDOFF_REQUIRED")));

        mockMvc.perform(patch("/api/staff/counter/status")
                        .header("Authorization", "Bearer " + staffJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"OFFLINE\", \"returnTokenToQueue\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workspace.counter.status", is("OFFLINE")))
                .andExpect(jsonPath("$.workspace.waitingQueue[0].tokenNumber", is("T-001")));

        // Admin overrides Alice's waiting token priority with audit reason
        mockMvc.perform(patch("/api/admin/tokens/" + aliceTokenId + "/priority")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "priorityLevel": "PRIORITY",
                                  "reason": "Re-routed after counter downtime"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token.priorityLevel", is("PRIORITY")));

        // Bob cannot cancel Alice's token (403); Alice cancels her own token (200)
        mockMvc.perform(post("/api/customer/tokens/" + aliceTokenId + "/cancel")
                        .header("Authorization", "Bearer " + cust2Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\": \"Unauthorized attempt\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/customer/tokens/" + aliceTokenId + "/cancel")
                        .header("Authorization", "Bearer " + cust1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\": \"No longer needed\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token.status", is("CANCELLED")));

        // 8. Admin CSV report export & public PostgreSQL schema export
        mockMvc.perform(get("/api/admin/reports/export?range=daily")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Test Medical Centre")))
                .andExpect(content().string(containsString("Triage Intake")));

        mockMvc.perform(get("/api/schema/postgresql"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("CREATE TABLE queue_tokens")));

        // Verify Bob received notifications
        MvcResult notifRes = mockMvc.perform(get("/api/customer/notifications")
                        .header("Authorization", "Bearer " + cust2Jwt))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode notifs = objectMapper.readTree(notifRes.getResponse().getContentAsString()).path("notifications");
        org.junit.jupiter.api.Assertions.assertTrue(notifs.size() >= 3);
    }
}
