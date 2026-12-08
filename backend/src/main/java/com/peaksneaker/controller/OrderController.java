package com.peaksneaker.controller;

import com.peaksneaker.dto.request.CheckoutRequest;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.CheckoutResponse;
import com.peaksneaker.entity.Order;
import com.peaksneaker.enums.PaymentMethod;
import com.peaksneaker.security.UserDetailsImpl;
import com.peaksneaker.service.OrderService;
import com.peaksneaker.service.PaymentService;
import com.peaksneaker.service.ShipmentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;
    private final PaymentService paymentService;
    private final ShipmentService shipmentService;

    @PostMapping("/checkout")
    public ResponseEntity<ApiResponse<CheckoutResponse>> checkout(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @Valid @RequestBody CheckoutRequest request,
            HttpServletRequest httpRequest) {

        Order order = orderService.checkout(userDetails.getId(), request);
        String paymentUrl = null;

        if (request.getPaymentMethod() == PaymentMethod.VNPAY) {
            paymentUrl = paymentService.createPaymentUrl(order, extractClientIp(httpRequest));
        }

        CheckoutResponse response = CheckoutResponse.builder()
                .orderId(order.getId())
                .paymentUrl(paymentUrl)
                .build();

        return ResponseEntity.ok(
                ApiResponse.success("Tạo đơn hàng thành công!", response)
        );
    }

    @GetMapping
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.PaginatedResponse<com.peaksneaker.dto.response.OrderResponse>>> getOrders(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {

        var orders = orderService.getOrders(userDetails.getId(), page, size);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách đơn hàng thành công!", orders));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.OrderResponse>> getOrderById(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {

        var order = orderService.getOrderById(userDetails.getId(), id);
        return ResponseEntity.ok(ApiResponse.success("Lấy chi tiết đơn hàng thành công!", order));
    }

    @GetMapping("/{id}/shipment")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.ShipmentResponse>> getShipment(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success("Lấy hành trình vận chuyển thành công",
                shipmentService.getForCustomer(userDetails.getId(), id)));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.OrderResponse>> cancelOrder(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {
        var order = orderService.cancelOrder(userDetails.getId(), id);
        return ResponseEntity.ok(ApiResponse.success("Hủy đơn hàng thành công và đã hoàn trả tồn kho.", order));
    }

    @PostMapping("/{id}/retry-payment")
    public ResponseEntity<ApiResponse<CheckoutResponse>> retryPayment(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id,
            HttpServletRequest httpRequest) {
        String paymentUrl = paymentService.retryPaymentUrl(
                userDetails.getId(), id, extractClientIp(httpRequest));
        CheckoutResponse response = CheckoutResponse.builder()
                .orderId(id)
                .paymentUrl(paymentUrl)
                .build();
        return ResponseEntity.ok(ApiResponse.success("Khởi tạo lại phiên thanh toán VNPay thành công!", response));
    }

    private String extractClientIp(HttpServletRequest httpRequest) {
        String ipAddress = httpRequest.getHeader("X-FORWARDED-FOR");
        if (ipAddress == null || ipAddress.isBlank()) {
            ipAddress = httpRequest.getRemoteAddr();
        }
        return ipAddress;
    }
}
