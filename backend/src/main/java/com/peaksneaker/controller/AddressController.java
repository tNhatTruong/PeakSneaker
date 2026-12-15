package com.peaksneaker.controller;

import com.peaksneaker.dto.request.AddressRequest;
import com.peaksneaker.dto.response.AddressResponse;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.security.UserDetailsImpl;
import com.peaksneaker.service.AddressService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/addresses")
@RequiredArgsConstructor
public class AddressController {

    private final AddressService addressService;

    // SD-03.33. POST / PUT / DELETE /api/v1/addresses
    @PostMapping
    public ResponseEntity<ApiResponse<AddressResponse>> createAddress(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @Valid @RequestBody AddressRequest request) {
        // SD-03.34. createAddress / updateAddress / deleteAddress
        AddressResponse response = addressService.createAddress(userDetails.getId(), request);
        // SD-03.38. 200 AddressResponse
        return ResponseEntity.ok(ApiResponse.success("Thêm địa chỉ thành công", response));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<AddressResponse>>> getUserAddresses(
            @AuthenticationPrincipal UserDetailsImpl userDetails) {
        List<AddressResponse> responses = addressService.getUserAddresses(userDetails.getId());
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách địa chỉ thành công", responses));
    }

    // SD-03.33. POST / PUT / DELETE /api/v1/addresses
    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<AddressResponse>> updateAddress(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id,
            @Valid @RequestBody AddressRequest request) {
        // SD-03.34. createAddress / updateAddress / deleteAddress
        AddressResponse response = addressService.updateAddress(userDetails.getId(), id, request);
        // SD-03.38. 200 AddressResponse
        return ResponseEntity.ok(ApiResponse.success("Cập nhật địa chỉ thành công", response));
    }

    // SD-03.33. POST / PUT / DELETE /api/v1/addresses
    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteAddress(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {
        // SD-03.34. createAddress / updateAddress / deleteAddress
        addressService.deleteAddress(userDetails.getId(), id);
        // SD-03.38. 200 AddressResponse
        return ResponseEntity.ok(ApiResponse.success("Xóa địa chỉ thành công", null));
    }
}
