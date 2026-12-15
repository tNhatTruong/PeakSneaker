package com.peaksneaker.service;

import com.peaksneaker.dto.response.AdminAuditLogResponse;
import com.peaksneaker.dto.response.AdminAuditLogSummaryResponse;
import com.peaksneaker.dto.response.PaginatedResponse;
import com.peaksneaker.entity.AdminAuditLog;

import java.time.Instant;

public interface AdminAuditLogService {

    void recordInNewTransaction(AdminAuditLog entry);

    PaginatedResponse<AdminAuditLogResponse> getLogs(
            String search,
            String module,
            String actorEmail,
            String status,
            Instant startDate,
            Instant endDate,
            int page,
            int size
    );

    AdminAuditLogSummaryResponse getSummary();
}
