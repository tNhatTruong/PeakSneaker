package com.peaksneaker.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.peaksneaker.dto.request.CreateVoucherRequest;
import com.peaksneaker.dto.request.VoucherCheckRequest;
import com.peaksneaker.dto.request.VoucherRequest;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.PaginatedResponse;
import com.peaksneaker.dto.response.VoucherCheckResponse;
import com.peaksneaker.dto.response.VoucherDetailResponse;
import com.peaksneaker.dto.response.VoucherResponse;
import com.peaksneaker.service.VoucherService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("api/v1/vouchers")
@RequiredArgsConstructor
public class VoucherController {
    private final VoucherService voucherService;

    @PostMapping
    public ResponseEntity<ApiResponse<PaginatedResponse<VoucherResponse>>> getVouchers(@RequestBody VoucherRequest params) {
        PaginatedResponse<VoucherResponse> vouchers = voucherService.getVouchers(params);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách voucher thành công", vouchers));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('PAGE_VOUCHERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<VoucherDetailResponse>> getVoucher(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success("Lấy chi tiết khuyến mãi thành công", voucherService.getVoucher(id)));
    }

    // SD-17.2. POST /api/v1/vouchers/create
    @PostMapping("/create")
    @PreAuthorize("hasAnyAuthority('PAGE_VOUCHERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<VoucherResponse>> createVoucher(@Valid @RequestBody CreateVoucherRequest request) {
        // SD-17.3. createVoucher(request) / SD-17.7. 400 Bad Request
        VoucherResponse voucher = voucherService.createVoucher(request);
        // SD-17.12. 201 Created
        return ResponseEntity.ok(ApiResponse.success("Tạo voucher thành công", voucher));
    }

    // SD-17.15. PUT /api/v1/vouchers/{id}
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('PAGE_VOUCHERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<VoucherResponse>> updateVoucher(
            @PathVariable Long id,
            @Valid @RequestBody CreateVoucherRequest request) {
        // SD-17.16. updateVoucher(id, request)
        VoucherResponse voucher = voucherService.updateVoucher(id, request);
        // SD-17.22. 200 VoucherResponse
        return ResponseEntity.ok(ApiResponse.success("Cập nhật voucher thành công", voucher));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('PAGE_VOUCHERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteVoucher(@PathVariable Long id) {
        voucherService.deleteVoucher(id);
        return ResponseEntity.ok(ApiResponse.success("Xóa voucher thành công", null));
    }

    @PostMapping("/check")
    public ResponseEntity<ApiResponse<VoucherCheckResponse>> checkVoucher(@Valid @RequestBody VoucherCheckRequest request) {
        VoucherCheckResponse response = voucherService.checkVoucher(request);
        return ResponseEntity.ok(ApiResponse.success("Kiểm tra voucher", response));
    }
}
