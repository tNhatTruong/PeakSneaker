package com.peaksneaker.controller;

import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.VnpayIpnResponse;
import com.peaksneaker.service.PaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/payment")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    // SD-07.19. GET /api/v1/payment/vnpay-return
    @GetMapping("/vnpay-return")
    public ResponseEntity<ApiResponse<String>> vnpayReturn(@RequestParam Map<String, String> queryParams) {
        // SD-07.20. processVnpayReturn(params)
        boolean isSuccess = paymentService.processVnpayReturn(queryParams);
        // SD-07.21. Map(orderId, code)
        String orderId = paymentService.findOrderIdByTransactionId(queryParams.get("vnp_TxnRef"))
                .map(String::valueOf)
                .orElse(null);
        if (isSuccess) {
            // SD-07.22. 200 OK
            return ResponseEntity.ok(ApiResponse.success("Thanh toán thành công!", orderId));
        } else {
            return ResponseEntity.badRequest().body(ApiResponse.<String>builder()
                    .status("error")
                    .message("Thanh toán thất bại hoặc chữ ký không hợp lệ!")
                    .data(orderId)
                    .build());
        }
    }

    // SD-07.2. GET /api/v1/payment/vnpay-ipn
    @GetMapping("/vnpay-ipn")
    public ResponseEntity<VnpayIpnResponse> vnpayIpn(@RequestParam Map<String, String> queryParams) {
        // SD-07.3. processVnpayIpn(params)
        VnpayIpnResponse response = paymentService.processVnpayIpn(queryParams);
        // SD-07.12. 200 OK / SD-07.16. 200 OK
        return ResponseEntity.ok(response);
    }
}
