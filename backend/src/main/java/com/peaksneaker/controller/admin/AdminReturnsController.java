package com.peaksneaker.controller.admin;

import com.peaksneaker.dto.request.UpdateReturnStatusRequest;
import com.peaksneaker.dto.request.OrderReturnFilterDto;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.OrderReturnFilterOptionsResponse;
import com.peaksneaker.dto.response.OrderReturnResponse;
import com.peaksneaker.dto.response.PaginatedResponse;
import com.peaksneaker.enums.PaymentMethod;
import com.peaksneaker.enums.ReturnReasonCode;
import com.peaksneaker.enums.ReturnStatus;
import com.peaksneaker.enums.ReturnType;
import com.peaksneaker.security.UserDetailsImpl;
import com.peaksneaker.service.OrderReturnService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/admin/returns")
@RequiredArgsConstructor
@PreAuthorize("hasAnyAuthority('PAGE_RETURNS', 'PAGE_DASHBOARD', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
public class AdminReturnsController {

    private final OrderReturnService orderReturnService;

    @GetMapping
    public ResponseEntity<ApiResponse<PaginatedResponse<OrderReturnResponse>>> getAllReturns(
            @RequestParam(required = false) ReturnStatus status,
            @RequestParam(required = false) String query,
            @RequestParam(required = false) ReturnReasonCode reasonCode,
            @RequestParam(required = false) ReturnType returnType,
            @RequestParam(required = false) PaymentMethod paymentMethod,
            @RequestParam(required = false) Long productId,
            @RequestParam(required = false) Long orderId,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        PageRequest pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        OrderReturnFilterDto filter = OrderReturnFilterDto.builder()
                .query(query)
                .status(status)
                .reasonCode(reasonCode)
                .returnType(returnType)
                .paymentMethod(paymentMethod)
                .productId(productId)
                .orderId(orderId)
                .from(from)
                .to(to)
                .build();
        Page<OrderReturnResponse> result = orderReturnService.searchReturns(filter, pageable);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách yêu cầu đổi trả thành công", PaginatedResponse.from(result)));
    }

    @GetMapping("/filter-options")
    public ResponseEntity<ApiResponse<OrderReturnFilterOptionsResponse>> getFilterOptions() {
        return ResponseEntity.ok(ApiResponse.success(orderReturnService.getFilterOptions()));
    }

    // SD-12.2. GET /api/v1/admin/returns/{id}
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<OrderReturnResponse>> getReturnById(@PathVariable Long id) {
        // SD-12.3. getReturnById(id)
        OrderReturnResponse response = orderReturnService.getReturnById(id);
        // SD-12.7. 200 OrderReturnResponse
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    // SD-12.10. PATCH /api/v1/admin/returns/{id}/status / SD-12.19. PATCH /api/v1/admin/returns/{id}/status / SD-12.28. PATCH /api/v1/admin/returns/{id}/status / SD-12.36. PATCH /api/v1/admin/returns/{id}/status / SD-12.42. PATCH /api/v1/admin/returns/{id}/status
    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyAuthority('PAGE_RETURNS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<OrderReturnResponse>> processReturn(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @Valid @RequestBody UpdateReturnStatusRequest request) {
        String adminEmail = userDetails != null ? userDetails.getUsername() : "ADMIN";
        // SD-12.11. processReturn(id, request, email) / SD-12.20. processReturn(id, request, email) / SD-12.29. processReturn(id, request, email) / SD-12.37. processReturn(id, request, email) / SD-12.43. processReturn(id, request, email)
        OrderReturnResponse response = orderReturnService.processReturn(id, request, adminEmail);
        // SD-12.16. 200 OrderReturnResponse / SD-12.25. 200 OrderReturnResponse / SD-12.34. 200 OrderReturnResponse / SD-12.41. 200 GOODS_RECEIVED / SD-12.52. 200 COMPLETED
        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái đổi trả thành công", response));
    }
}
