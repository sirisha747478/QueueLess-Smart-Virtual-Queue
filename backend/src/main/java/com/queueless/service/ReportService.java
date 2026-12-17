package com.queueless.service;

import com.queueless.dto.response.ReportSummaryDTO;

public interface ReportService {

    ReportSummaryDTO buildReportSummary(String range);

    String exportReportCsv(String range);
}
