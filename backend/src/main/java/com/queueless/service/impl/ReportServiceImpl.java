package com.queueless.service.impl;

import com.queueless.domain.entity.ServiceHistory;
import com.queueless.domain.enums.PriorityLevel;
import com.queueless.domain.enums.TokenStatus;
import com.queueless.dto.response.ReportSummaryDTO;
import com.queueless.repository.ServiceHistoryRepository;
import com.queueless.service.ReportService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ReportServiceImpl implements ReportService {

    private final ServiceHistoryRepository historyRepository;

    public ReportServiceImpl(ServiceHistoryRepository historyRepository) {
        this.historyRepository = historyRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public ReportSummaryDTO buildReportSummary(String range) {
        String normalizedRange = "weekly".equalsIgnoreCase(range) ? "weekly" : "daily";
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        LocalDate startDate = "weekly".equals(normalizedRange) ? today.minusDays(6) : today;

        List<ServiceHistory> historyRows = historyRepository.findByOperatingDateBetweenWithDetails(startDate, today);

        record GroupKey(String period, String centreName, String serviceName) {}
        Map<GroupKey, List<ServiceHistory>> grouped = new LinkedHashMap<>();

        historyRows.stream()
                .sorted(Comparator
                        .comparing(ServiceHistory::getOperatingDate).reversed()
                        .thenComparing(h -> h.getCentre().getName())
                        .thenComparing(h -> h.getService().getName()))
                .forEach(h -> grouped
                        .computeIfAbsent(new GroupKey(
                                h.getOperatingDate().toString(),
                                h.getCentre().getName(),
                                h.getService().getName()), k -> new ArrayList<>())
                        .add(h));

        List<ReportSummaryDTO.ReportRowDTO> rows = new ArrayList<>(grouped.size());
        for (Map.Entry<GroupKey, List<ServiceHistory>> entry : grouped.entrySet()) {
            GroupKey key = entry.getKey();
            List<ServiceHistory> group = entry.getValue();
            int served = 0;
            int skipped = 0;
            int cancelled = 0;
            int emergency = 0;
            int priority = 0;
            long waitSum = 0;
            long serviceSum = 0;

            for (ServiceHistory h : group) {
                if (h.getPriorityLevel() == PriorityLevel.EMERGENCY) emergency++;
                else if (h.getPriorityLevel() == PriorityLevel.PRIORITY) priority++;

                if (h.getFinalStatus() == TokenStatus.SERVED) {
                    served++;
                    waitSum += h.getWaitSeconds();
                    serviceSum += h.getServiceSeconds();
                } else if (h.getFinalStatus() == TokenStatus.SKIPPED) {
                    skipped++;
                } else if (h.getFinalStatus() == TokenStatus.CANCELLED) {
                    cancelled++;
                }
            }

            int avgWait = served > 0 ? (int) Math.round(waitSum / (double) served) : 0;
            int avgService = served > 0 ? (int) Math.round(serviceSum / (double) served) : 0;

            rows.add(new ReportSummaryDTO.ReportRowDTO(
                    key.period(),
                    key.centreName(),
                    key.serviceName(),
                    group.size(),
                    served,
                    skipped,
                    cancelled,
                    emergency,
                    priority,
                    avgWait,
                    avgService
            ));
        }

        return new ReportSummaryDTO(normalizedRange, rows);
    }

    @Override
    @Transactional(readOnly = true)
    public String exportReportCsv(String range) {
        ReportSummaryDTO summary = buildReportSummary(range);
        StringBuilder sb = new StringBuilder();
        sb.append("Period,Centre,Service,Total Completed,Served,Skipped,Cancelled,Emergency,Priority,Avg Wait (s),Avg Service (s)\n");

        for (ReportSummaryDTO.ReportRowDTO row : summary.rows()) {
            sb.append(sanitizeCsvCell(row.period())).append(',')
                    .append(sanitizeCsvCell(row.centreName())).append(',')
                    .append(sanitizeCsvCell(row.serviceName())).append(',')
                    .append(row.totalCompleted()).append(',')
                    .append(row.served()).append(',')
                    .append(row.skipped()).append(',')
                    .append(row.cancelled()).append(',')
                    .append(row.emergencyCount()).append(',')
                    .append(row.priorityCount()).append(',')
                    .append(row.avgWaitSeconds()).append(',')
                    .append(row.avgServiceSeconds()).append('\n');
        }
        return sb.toString();
    }

    /**
     * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and quotes CSV special characters.
     */
    public static String sanitizeCsvCell(String rawValue) {
        if (rawValue == null) {
            return "";
        }
        String sanitized = rawValue;
        if (!sanitized.isEmpty()) {
            char first = sanitized.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                sanitized = "'" + sanitized;
            }
        }
        boolean needsQuotes = sanitized.contains(",")
                || sanitized.contains("\"")
                || sanitized.contains("\n")
                || sanitized.contains("\r");
        if (needsQuotes) {
            return "\"" + sanitized.replace("\"", "\"\"") + "\"";
        }
        return sanitized;
    }
}
