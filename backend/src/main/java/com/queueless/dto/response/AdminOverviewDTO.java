package com.queueless.dto.response;

import java.util.List;

public record AdminOverviewDTO(
        String operatingDate,
        KpisDTO kpis,
        List<HourlyVolumeDTO> hourlyVolume,
        List<WeeklyTrendDTO> weeklyTrend,
        List<ServiceBreakdownDTO> serviceBreakdown
) {
    public record KpisDTO(
            int servedToday,
            int currentlyWaiting,
            int activeCalls,
            int onlineCounters,
            int pausedCounters,
            int totalCounters,
            int avgWaitSeconds,
            int avgServiceSeconds,
            int skippedToday,
            int cancelledToday
    ) {
    }

    public record HourlyVolumeDTO(
            String hour,
            int served,
            double avgWaitMinutes
    ) {
    }

    public record WeeklyTrendDTO(
            String date,
            String label,
            int served,
            int skipped,
            int cancelled,
            int priorityServed,
            double avgWaitMinutes,
            double avgServiceMinutes
    ) {
    }

    public record ServiceBreakdownDTO(
            Long serviceId,
            String centreName,
            String serviceName,
            int waiting,
            int servedToday,
            int onlineCounters,
            double avgWaitMinutes,
            double avgServiceMinutes
    ) {
    }
}
