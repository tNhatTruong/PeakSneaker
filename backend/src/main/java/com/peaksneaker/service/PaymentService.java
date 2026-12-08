package com.peaksneaker.service;

import com.peaksneaker.dto.response.VnpayIpnResponse;
import com.peaksneaker.entity.Order;

import java.util.Map;
import java.util.Optional;

public interface PaymentService {
    String createPaymentUrl(Order order, String ipAddress);
    String retryPaymentUrl(Long userId, Long orderId, String ipAddress);
    boolean processVnpayReturn(Map<String, String> fields);
    VnpayIpnResponse processVnpayIpn(Map<String, String> fields);
    Optional<Long> findOrderIdByTransactionId(String transactionId);
}
