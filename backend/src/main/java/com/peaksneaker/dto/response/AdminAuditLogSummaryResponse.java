package com.peaksneaker.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminAuditLogSummaryResponse {
    private long totalCount;
    private long successCount;
    private long failedCount;
    private Map<String, Long> moduleCounts;
    private List<String> actors;
}
