package com.peaksneaker.controller.admin;

import com.peaksneaker.dto.response.AdminAuditLogResponse;
import com.peaksneaker.dto.response.AdminAuditLogSummaryResponse;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.PaginatedResponse;
import com.peaksneaker.service.AdminAuditLogService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

@RestController
@RequestMapping("/api/v1/admin/audit-logs")
@RequiredArgsConstructor
@PreAuthorize("hasAnyAuthority('PAGE_AUDIT_LOGS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
public class AdminAuditLogController {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final AdminAuditLogService adminAuditLogService;

    // SD-19.17. GET /api/v1/admin/audit-logs
    @GetMapping
    public ResponseEntity<ApiResponse<PaginatedResponse<AdminAuditLogResponse>>> getAuditLogs(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String module,
            @RequestParam(required = false) String actorEmail,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Instant startInstant = startDate != null ? startDate.atStartOfDay(VN_ZONE).toInstant() : null;
        Instant endInstant = endDate != null ? endDate.plusDays(1).atStartOfDay(VN_ZONE).minusNanos(1).toInstant() : null;

        // SD-19.18. getLogs(filter, pageable)
        PaginatedResponse<AdminAuditLogResponse> result = adminAuditLogService.getLogs(
                search, module, actorEmail, status, startInstant, endInstant, page, size
        );
        // SD-19.22. 200 OK
        return ResponseEntity.ok(ApiResponse.success("OK", result));
    }

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<AdminAuditLogSummaryResponse>> getSummary() {
        return ResponseEntity.ok(ApiResponse.success("OK", adminAuditLogService.getSummary()));
    }
}
