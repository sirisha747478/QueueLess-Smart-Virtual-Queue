package com.queueless.unit;

import com.queueless.domain.entity.QueueToken;
import com.queueless.domain.enums.PriorityLevel;
import com.queueless.service.impl.QueueEngineServiceImpl;
import com.queueless.service.impl.ReportServiceImpl;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AntiStarvationAndEtaTest {

    private QueueToken makeToken(long id, int seq, PriorityLevel priority, long offsetSeconds) {
        QueueToken t = new QueueToken();
        t.setId(id);
        t.setSequenceNumber(seq);
        t.setTokenNumber("H-" + String.format("%03d", seq));
        t.setPriorityLevel(priority);
        t.setJoinedAt(Instant.parse("2026-01-01T09:00:00Z").plusSeconds(offsetSeconds));
        return t;
    }

    @Test
    void emergencyFirstAndAntiStarvationCapsConsecutivePriorityTurns() {
        QueueToken n1 = makeToken(1, 101, PriorityLevel.NORMAL, 10);
        QueueToken n2 = makeToken(2, 102, PriorityLevel.NORMAL, 20);
        QueueToken p1 = makeToken(3, 103, PriorityLevel.PRIORITY, 30);
        QueueToken p2 = makeToken(4, 104, PriorityLevel.PRIORITY, 40);
        QueueToken p3 = makeToken(5, 105, PriorityLevel.PRIORITY, 50);
        QueueToken e1 = makeToken(6, 106, PriorityLevel.EMERGENCY, 60);

        // priorityRatio = 2, initialStreak = 0 -> E1, P1, P2, N1 (anti-starvation), P3, N2
        List<QueueToken> ordered = QueueEngineServiceImpl.orderWaitingWithAntiStarvation(
                List.of(n1, n2, p1, p2, p3, e1), 2, 0);

        List<String> actualNumbers = ordered.stream().map(QueueToken::getTokenNumber).toList();
        assertEquals(List.of("H-106", "H-103", "H-104", "H-101", "H-105", "H-102"), actualNumbers);
    }

    @Test
    void initialStreakAtRatioPromotesOldestNormalImmediatelyAfterEmergency() {
        QueueToken n1 = makeToken(1, 101, PriorityLevel.NORMAL, 10);
        QueueToken p1 = makeToken(2, 102, PriorityLevel.PRIORITY, 20);
        QueueToken e1 = makeToken(3, 103, PriorityLevel.EMERGENCY, 30);

        List<QueueToken> ordered = QueueEngineServiceImpl.orderWaitingWithAntiStarvation(
                List.of(n1, p1, e1), 2, 2);

        List<String> actualNumbers = ordered.stream().map(QueueToken::getTokenNumber).toList();
        assertEquals(List.of("H-103", "H-101", "H-102"), actualNumbers);
    }

    @Test
    void weightedEtaFallsBackToBaselineAndWeightsRecentSamplesHigher() {
        assertEquals(360, QueueEngineServiceImpl.computeWeightedServiceSeconds(List.of(), 360));

        // 5 recent samples descending from newest (120) to oldest (300)
        int weighted = QueueEngineServiceImpl.computeWeightedServiceSeconds(
                List.of(120, 180, 240, 300, 300), 600);
        // Weighted average = (120*5 + 180*4 + 240*3 + 300*2 + 300*1) / 15 = 2940 / 15 = 196
        assertEquals(196, weighted);
    }

    @Test
    void csvSanitizerNeutralizesFormulaInjectionAndQuotesCommas() {
        assertEquals("'=SUM(A1:A2)", ReportServiceImpl.sanitizeCsvCell("=SUM(A1:A2)"));
        assertEquals("'+cmd", ReportServiceImpl.sanitizeCsvCell("+cmd"));
        assertEquals("'-100", ReportServiceImpl.sanitizeCsvCell("-100"));
        assertEquals("'@HYPERLINK", ReportServiceImpl.sanitizeCsvCell("@HYPERLINK"));
        assertEquals("\"Metro, General\"", ReportServiceImpl.sanitizeCsvCell("Metro, General"));
    }
}
