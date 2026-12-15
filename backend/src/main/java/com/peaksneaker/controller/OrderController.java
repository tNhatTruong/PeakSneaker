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

    // SD-06.2. POST /api/v1/orders/checkout
    @PostMapping("/checkout")
    public ResponseEntity<ApiResponse<CheckoutResponse>> checkout(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @Valid @RequestBody CheckoutRequest request,
            HttpServletRequest httpRequest) {

        // SD-06.3. checkout(userId, request)
        Order order = orderService.checkout(userDetails.getId(), request);
        String paymentUrl = null;

        if (request.getPaymentMethod() == PaymentMethod.VNPAY) {
            paymentUrl = paymentService.createPaymentUrl(order, extractClientIp(httpRequest));
        }

        // SD-06.21. CheckoutResponse / SD-06.24. CheckoutResponse(paymentUrl)
        CheckoutResponse response = CheckoutResponse.builder()
                .orderId(order.getId())
                .paymentUrl(paymentUrl)
                .build();

        // SD-06.22. 201 Created / SD-06.25. 201 Created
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

    // SD-08.2. GET /api/v1/orders/{id}
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.OrderResponse>> getOrderById(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {

        // SD-08.3. getOrderById(userId, id)
        var order = orderService.getOrderById(userDetails.getId(), id);
        // SD-08.7. 200 OrderResponse
        return ResponseEntity.ok(ApiResponse.success("Lấy chi tiết đơn hàng thành công!", order));
    }

    @GetMapping("/{id}/shipment")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.ShipmentResponse>> getShipment(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success("Lấy hành trình vận chuyển thành công",
                shipmentService.getForCustomer(userDetails.getId(), id)));
    }

    // SD-08.10. POST /api/v1/orders/{id}/cancel
    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.OrderResponse>> cancelOrder(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {
        // SD-08.11. cancelOrder(userId, id, reason)
        var order = orderService.cancelOrder(userDetails.getId(), id);
        // SD-08.17. 200 OrderResponse
        return ResponseEntity.ok(ApiResponse.success("Hủy đơn hàng thành công và đã hoàn trả tồn kho.", order));
    }

    // SD-08.20. POST /api/v1/orders/{id}/confirm-received
    @PostMapping("/{id}/confirm-received")
    public ResponseEntity<ApiResponse<com.peaksneaker.dto.response.OrderResponse>> confirmOrderReceived(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id) {
        // SD-08.21. confirmOrderReceived(userId, id)
        var order = orderService.confirmOrderReceived(userDetails.getId(), id);
        // SD-08.27. 200 OrderResponse
        return ResponseEntity.ok(ApiResponse.success("Xác nhận đã nhận hàng thành công. Đơn hàng đã hoàn thành.", order));
    }

    // SD-07.25. POST /api/v1/orders/{id}/retry-payment / SD-08.36. retryPayment(orderId)
    @PostMapping("/{id}/retry-payment")
    public ResponseEntity<ApiResponse<CheckoutResponse>> retryPayment(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long id,
            HttpServletRequest httpRequest) {
        // SD-07.26. retryPaymentUrl(orderId, clientIp)
        String paymentUrl = paymentService.retryPaymentUrl(
                userDetails.getId(), id, extractClientIp(httpRequest));
        // SD-07.31. CheckoutResponse(paymentUrl)
        CheckoutResponse response = CheckoutResponse.builder()
                .orderId(id)
                .paymentUrl(paymentUrl)
                .build();
        // SD-07.32. 200 OK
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
