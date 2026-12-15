package com.peaksneaker.controller.admin;

import com.peaksneaker.dto.request.CreateBatchRequest;
import com.peaksneaker.dto.request.UpdateBatchDocumentRequest;
import com.peaksneaker.dto.response.*;
import com.peaksneaker.exception.BadRequestException;
import com.peaksneaker.service.InventoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/batches")
@RequiredArgsConstructor
public class AdminBatchController {

    private final InventoryService inventoryService;

    // SD-15.2. POST /api/v1/admin/batches
    @PostMapping
    @PreAuthorize("hasAnyAuthority('PAGE_BATCHES', 'PAGE_INVENTORY', 'PAGE_FORECAST', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<BatchResponse>> createBatch(
            @Valid @RequestBody CreateBatchRequest request) {
        // SD-15.3. createBatch(request)
        BatchResponse response = inventoryService.createBatch(request);
        // SD-15.11. 201 Created
        return ResponseEntity.ok(ApiResponse.success("Nhập lô hàng kho thành công", response));
    }

    @GetMapping
    @PreAuthorize("hasAnyAuthority('PAGE_BATCHES', 'PAGE_INVENTORY', 'PAGE_FORECAST', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<PaginatedResponse<BatchResponse>>> getBatches(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long variantId,
            @RequestParam(required = false) Boolean isQuarantined,
            @RequestParam(defaultValue = "asc") String sortDir,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        Sort.Direction direction = "desc".equalsIgnoreCase(sortDir) ? Sort.Direction.DESC : Sort.Direction.ASC;
        PageRequest pageable = PageRequest.of(page, size, Sort.by(direction, "receivedDate").and(Sort.by(direction, "id")));
        PaginatedResponse<BatchResponse> response = inventoryService.getBatchesWithFilter(search, variantId, isQuarantined, pageable);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách lô hàng thành công", response));
    }

    // SD-15.14. PATCH /api/v1/admin/batches/{id}
    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('PAGE_BATCHES', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<BatchResponse>> updateBatchDocument(
            @PathVariable Long id,
            @RequestBody UpdateBatchDocumentRequest request) {
        // SD-15.15. updateBatchDocument(id, request)
        BatchResponse response = inventoryService.updateBatchDocument(id, request);
        // SD-15.19. 200 BatchResponse
        return ResponseEntity.ok(ApiResponse.success("Cập nhật chứng từ lô hàng thành công", response));
    }

    // SD-15.32. POST /api/v1/admin/batches/{id}/quarantine
    @PostMapping("/{id}/quarantine")
    @PreAuthorize("hasAnyAuthority('PAGE_BATCHES', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<BatchResponse>> toggleQuarantine(
            @PathVariable Long id,
            @Valid @RequestBody com.peaksneaker.dto.request.QuarantineBatchRequest request,
            @org.springframework.security.core.annotation.AuthenticationPrincipal com.peaksneaker.security.UserDetailsImpl userDetails) {
        String actor = userDetails != null ? userDetails.getUsername() : "ADMIN";
        // SD-15.33. toggleQuarantine(id, request)
        BatchResponse response = inventoryService.toggleQuarantine(id, request.getIsQuarantined(), request.getReason(), actor);
        String msg = Boolean.TRUE.equals(request.getIsQuarantined())
                ? "Phong tỏa lô hàng thành công. Toàn bộ tồn kho còn lại của lô đã được tạm khóa bán."
                : "Dỡ phong tỏa lô hàng thành công. Tồn kho còn lại của lô đã được mở bán trở lại.";
        // SD-15.39. 200 BatchResponse
        return ResponseEntity.ok(ApiResponse.success(msg, response));
    }

    // SD-15.22. GET /api/v1/admin/batches/trace
    @GetMapping("/trace")
    @PreAuthorize("hasAnyAuthority('PAGE_BATCHES', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.BatchTraceabilityResponse>> traceBatch(
            @RequestParam String query) {
        // SD-15.23. traceBatch(query)
        com.peaksneaker.dto.response.BatchTraceabilityResponse response = inventoryService.traceBatch(query);
        // SD-15.29. 200 OK
        return ResponseEntity.ok(ApiResponse.success("Truy xuất nguồn gốc lô hàng thành công", response));
    }

    // SD-15.42. GET /api/v1/admin/batches/{id}/supplier-claim
    @GetMapping("/{id}/supplier-claim")
    @PreAuthorize("hasAnyAuthority('PAGE_BATCHES', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.SupplierClaimResponse>> getSupplierClaim(
            @PathVariable Long id,
            @org.springframework.security.core.annotation.AuthenticationPrincipal com.peaksneaker.security.UserDetailsImpl userDetails) {
        String actor = userDetails != null ? userDetails.getUsername() : "ADMIN";
        // SD-15.43. generateSupplierClaim(id)
        com.peaksneaker.dto.response.SupplierClaimResponse response = inventoryService.generateSupplierClaim(id, actor);
        // SD-15.49. 200 OK
        return ResponseEntity.ok(ApiResponse.success("Xuất hồ sơ khiếu nại nhà cung cấp thành công", response));
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasAnyAuthority('PAGE_AUDIT_LOGS', 'PAGE_DASHBOARD', 'PAGE_BATCHES', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<PaginatedResponse<AuditLogResponse>>> getAuditLogs(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long variantId,
            @RequestParam(required = false) String categoryGroup,
            @RequestParam(required = false) String performedBy,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        if (startDate != null && endDate != null && startDate.isAfter(endDate)) {
            throw new BadRequestException("Ngày bắt đầu không được sau ngày kết thúc");
        }
        ZoneId zone = ZoneId.systemDefault();
        Instant startInstant = startDate != null ? startDate.atStartOfDay(zone).toInstant() : null;
        Instant endInstant = endDate != null ? endDate.plusDays(1).atStartOfDay(zone).minusNanos(1).toInstant() : null;

        PageRequest pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        PaginatedResponse<AuditLogResponse> response = inventoryService.getAuditLogs(
                search, variantId, categoryGroup, performedBy, startInstant, endInstant, pageable);
        return ResponseEntity.ok(ApiResponse.success("Lấy nhật ký hoạt động thành công", response));
    }

    @GetMapping("/audit-logs/summary")
    @PreAuthorize("hasAnyAuthority('PAGE_AUDIT_LOGS', 'PAGE_DASHBOARD', 'PAGE_BATCHES', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<AuditLogSummaryResponse>> getAuditLogSummary() {
        return ResponseEntity.ok(ApiResponse.success(
                "Lấy thống kê nhật ký hoạt động thành công",
                inventoryService.getAuditLogSummary()));
    }

    // SD-16.2. GET /api/v1/admin/batches/forecast
    @GetMapping("/forecast")
    @PreAuthorize("hasAnyAuthority('PAGE_FORECAST', 'PAGE_DASHBOARD', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<PaginatedResponse<InventoryForecastItemResponse>>> getInventoryForecast(
            @RequestParam(defaultValue = "30") int days,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long brandId,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) String forecastStatus,
            @RequestParam(defaultValue = "urgency") String sortBy,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        if (startDate != null && endDate != null && startDate.isAfter(endDate)) {
            throw new BadRequestException("Ngày bắt đầu không được sau ngày kết thúc");
        }
        // SD-16.3. getInventoryForecast(days, filter)
        PaginatedResponse<InventoryForecastItemResponse> response = inventoryService.getInventoryForecast(
                days, startDate, endDate, search, brandId, categoryId, forecastStatus, sortBy, page, size);
        // SD-16.8. 200 OK
        return ResponseEntity.ok(ApiResponse.success("Lấy dữ liệu dự báo tồn kho thành công", response));
    }

    @GetMapping("/forecast/summary")
    @PreAuthorize("hasAnyAuthority('PAGE_FORECAST', 'PAGE_DASHBOARD', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<InventoryForecastSummaryResponse>> getInventoryForecastSummary(
            @RequestParam(defaultValue = "30") int days,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        if (startDate != null && endDate != null && startDate.isAfter(endDate)) {
            throw new BadRequestException("Ngày bắt đầu không được sau ngày kết thúc");
        }
        return ResponseEntity.ok(ApiResponse.success(
                "Lấy tổng quan dự báo tồn kho thành công",
                inventoryService.getInventoryForecastSummary(days, startDate, endDate)));
    }

    @PostMapping("/forecast/sync")
    @PreAuthorize("hasAnyAuthority('PAGE_FORECAST', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<Integer>> syncInventoryForecast(
            @RequestParam(defaultValue = "30") int days) {
        int synced = inventoryService.syncInventoryForecastSnapshots(days);
        return ResponseEntity.ok(ApiResponse.success(
                "Đã đồng bộ " + synced + " bản ghi dự báo tồn kho vào CSDL",
                synced));
    }

    @GetMapping("/low-stock")
    @PreAuthorize("hasAnyAuthority('PAGE_DASHBOARD', 'PAGE_INVENTORY', 'PAGE_FORECAST', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<ProductVariantResponse>>> getLowStock(
            @RequestParam(defaultValue = "10") Integer threshold) {
        List<ProductVariantResponse> response = inventoryService.getLowStockVariants(threshold);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách sản phẩm cảnh báo tồn thấp thành công", response));
    }
}
