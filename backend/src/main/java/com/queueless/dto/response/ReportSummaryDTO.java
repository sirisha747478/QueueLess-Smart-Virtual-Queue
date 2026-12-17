package com.queueless.dto.response;

import java.util.List;

public record ReportSummaryDTO(
        String range,
        List<ReportRowDTO> rows
) {
    public record ReportRowDTO(
            String period,
            String centreName,
            String serviceName,
            int totalCompleted,
            int served,
            int skipped,
            int cancelled,
            int emergencyCount,
            int priorityCount,
            int avgWaitSeconds,
            int avgServiceSeconds
    ) {
    }
}
