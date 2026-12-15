package com.peaksneaker.controller.admin;

import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.DashboardSummaryResponse;
import com.peaksneaker.dto.response.RevenueChartResponse;
import com.peaksneaker.service.DashboardService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService dashboardService;

    // SD-21.2. GET /api/v1/admin/dashboard/summary
    @GetMapping("/summary")
    @PreAuthorize("hasAnyAuthority('PAGE_DASHBOARD', 'PAGE_ORDERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<DashboardSummaryResponse>> getSummary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        // SD-21.3. getSummary(from, to)
        DashboardSummaryResponse summary = dashboardService.getSummary(from, to);
        // SD-21.11. 200 DashboardSummaryResponse
        return ResponseEntity.ok(ApiResponse.success("Lấy thông tin tổng quan dashboard thành công", summary));
    }

    // SD-21.12. GET /api/v1/admin/dashboard/revenue-chart
    @GetMapping("/revenue-chart")
    @PreAuthorize("hasAnyAuthority('PAGE_DASHBOARD', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<RevenueChartResponse>>> getRevenueChart(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        // SD-21.13. getRevenueChart(from, to)
        List<RevenueChartResponse> chartData = dashboardService.getRevenueChart(from, to);
        // SD-21.17. 200 RevenueChartResponse
        return ResponseEntity.ok(ApiResponse.success("Lấy thông tin biểu đồ doanh thu thành công", chartData));
    }
}
