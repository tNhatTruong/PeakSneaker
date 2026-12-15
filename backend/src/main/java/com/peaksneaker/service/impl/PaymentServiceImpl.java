package com.peaksneaker.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.peaksneaker.config.VnpayConfig;
import com.peaksneaker.dto.response.VnpayIpnResponse;
import com.peaksneaker.entity.Order;
import com.peaksneaker.entity.Payment;
import com.peaksneaker.enums.OrderStatus;
import com.peaksneaker.enums.PaymentMethod;
import com.peaksneaker.enums.PaymentStatus;
import com.peaksneaker.exception.BadRequestException;
import com.peaksneaker.exception.ResourceNotFoundException;
import com.peaksneaker.repository.OrderRepository;
import com.peaksneaker.repository.PaymentRepository;
import com.peaksneaker.service.PaymentService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentServiceImpl implements PaymentService {
    private static final ZoneId VNPAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter VNPAY_DATE_FORMATTER = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final VnpayConfig vnpayConfig;
    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final ObjectMapper objectMapper;

    @Override
    public String createPaymentUrl(Order order, String ipAddress) {
        Payment payment = paymentRepository.findFirstByOrderOrderByCreatedAtDesc(order)
                .orElseThrow(() -> new BadRequestException("Không tìm thấy giao dịch thanh toán của đơn hàng."));
        return buildVnpayUrl(order, payment, ipAddress);
    }

    // SD-07.26. retryPaymentUrl(orderId, clientIp)
    @Override
    @Transactional
    public String retryPaymentUrl(Long userId, Long orderId, String ipAddress) {
        // SD-07.27. findById(orderId) / SD-07.28. Optional
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Đơn hàng", "id", orderId));

        if (order.getUser() == null || !order.getUser().getId().equals(userId)) {
            throw new BadRequestException("Bạn không có quyền thanh toán lại đơn hàng này.");
        }
        if (order.getPaymentMethod() != PaymentMethod.VNPAY) {
            throw new BadRequestException("Chỉ hỗ trợ thanh toán lại đối với đơn hàng chọn cổng VNPay.");
        }
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw new BadRequestException("Không thể thanh toán lại cho đơn hàng đã bị hủy.");
        }
        if (order.getPaymentStatus() == PaymentStatus.PAID) {
            throw new BadRequestException("Đơn hàng này đã được thanh toán thành công.");
        }
        if (order.getPaymentStatus() == PaymentStatus.REFUNDED) {
            throw new BadRequestException("Đơn hàng này đã được hoàn tiền.");
        }

        String uniqueSuffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        String newTxnRef = "VNP-" + order.getOrderCode() + "-" + uniqueSuffix;

        Payment retryPayment = Payment.builder()
                .order(order)
                .paymentMethod(PaymentMethod.VNPAY)
                .transactionId(newTxnRef)
                .amount(order.getFinalAmount())
                .status(PaymentStatus.PENDING)
                .build();
        // SD-07.29. save(newPayment) / SD-07.30. savedPayment
        paymentRepository.save(retryPayment);

        order.setPaymentStatus(PaymentStatus.PENDING);
        order.setUpdatedAt(Instant.now());
        orderRepository.save(order);

        // SD-07.31. CheckoutResponse(paymentUrl)
        return buildVnpayUrl(order, retryPayment, ipAddress);
    }

    @Override
    public Optional<Long> findOrderIdByTransactionId(String transactionId) {
        if (transactionId == null || transactionId.isBlank()) {
            return Optional.empty();
        }
        return paymentRepository.findByTransactionId(transactionId)
                .map(payment -> payment.getOrder() != null ? payment.getOrder().getId() : null);
    }

    private String buildVnpayUrl(Order order, Payment payment, String ipAddress) {
        Map<String, String> params = new HashMap<>();
        params.put("vnp_Version", "2.1.0");
        params.put("vnp_Command", "pay");
        params.put("vnp_TmnCode", vnpayConfig.vnp_TmnCode);
        params.put("vnp_Amount", String.valueOf(order.getFinalAmount().longValue() * 100));
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_TxnRef", payment.getTransactionId());
        params.put("vnp_OrderInfo", "Thanh toan don hang " + order.getOrderCode());
        params.put("vnp_OrderType", "other");
        params.put("vnp_Locale", "vn");
        params.put("vnp_ReturnUrl", vnpayConfig.vnp_ReturnUrl);
        params.put("vnp_IpAddr", normalizeClientIp(ipAddress));

        ZonedDateTime now = ZonedDateTime.now(VNPAY_ZONE);
        params.put("vnp_CreateDate", VNPAY_DATE_FORMATTER.format(now));
        params.put("vnp_ExpireDate", VNPAY_DATE_FORMATTER.format(now.plusMinutes(15)));

        String hashData = buildEncodedParameters(params);
        String secureHash = vnpayConfig.hmacSHA512(vnpayConfig.vnp_HashSecret, hashData);
        return vnpayConfig.vnp_PayUrl + "?" + hashData + "&vnp_SecureHash=" + secureHash;
    }

    private String normalizeClientIp(String ipAddress) {
        if (ipAddress == null || ipAddress.isBlank()) {
            return "127.0.0.1";
        }
        String candidate = ipAddress.contains(",")
                ? ipAddress.split(",")[0].trim()
                : ipAddress.trim();
        // VNPay Sandbox yêu cầu địa chỉ IPv4 hợp lệ; quy đổi IPv6 localhost (::1 / 0:0:0:0:0:0:0:1) về 127.0.0.1
        if (candidate.isEmpty() || candidate.contains(":")) {
            return "127.0.0.1";
        }
        return candidate;
    }

    // SD-07.20. processVnpayReturn(params)
    @Override
    @Transactional
    public boolean processVnpayReturn(Map<String, String> requestFields) {
        Map<String, String> fields = new HashMap<>(requestFields);
        String secureHash = fields.remove("vnp_SecureHash");
        fields.remove("vnp_SecureHashType");

        String signedData = buildEncodedParameters(fields);
        String expectedHash = vnpayConfig.hmacSHA512(vnpayConfig.vnp_HashSecret, signedData);
        if (secureHash == null || !expectedHash.equalsIgnoreCase(secureHash)) {
            return false;
        }

        Payment payment = paymentRepository.findByTransactionId(fields.get("vnp_TxnRef")).orElse(null);
        if (payment == null || !String.valueOf(payment.getAmount().longValue() * 100)
                .equals(fields.get("vnp_Amount"))) {
            return false;
        }

        payment.setProviderResponse(serializeProviderResponse(fields));
        if ("00".equals(fields.get("vnp_ResponseCode"))) {
            if (payment.getStatus() != PaymentStatus.PAID) {
                payment.markSuccess(payment.getTransactionId());
                paymentRepository.save(payment);
                orderRepository.save(payment.getOrder());
            }
            return true;
        }

        if (payment.getStatus() != PaymentStatus.PAID) {
            payment.markFailed();
            paymentRepository.save(payment);
            orderRepository.save(payment.getOrder());
        }
        return false;
    }

    // SD-07.3. processVnpayIpn(params)
    @Override
    @Transactional
    public VnpayIpnResponse processVnpayIpn(Map<String, String> requestFields) {
        Map<String, String> fields = new HashMap<>(requestFields);
        String secureHash = fields.remove("vnp_SecureHash");
        fields.remove("vnp_SecureHashType");

        // SD-07.4. verifyHmacSha512(params)
        String signedData = buildEncodedParameters(fields);
        String expectedHash = vnpayConfig.hmacSHA512(vnpayConfig.vnp_HashSecret, signedData);
        if (secureHash == null || !expectedHash.equalsIgnoreCase(secureHash)) {
            return new VnpayIpnResponse("97", "Invalid Checksum");
        }

        String txnRef = fields.get("vnp_TxnRef");
        // SD-07.5. findByTransactionId(vnp_TxnRef) / SD-07.6. Optional
        Payment payment = paymentRepository.findByTransactionId(txnRef).orElse(null);
        if (payment == null) {
            return new VnpayIpnResponse("01", "Order not found");
        }

        if (!String.valueOf(payment.getAmount().longValue() * 100).equals(fields.get("vnp_Amount"))) {
            return new VnpayIpnResponse("04", "Invalid Amount");
        }

        if (payment.getStatus() == PaymentStatus.PAID) {
            return new VnpayIpnResponse("02", "Order already confirmed");
        }

        payment.setProviderResponse(serializeProviderResponse(fields));
        if ("00".equals(fields.get("vnp_ResponseCode"))) {
            payment.markSuccess(payment.getTransactionId());
            // SD-07.7. save(payment) / SD-07.8. savedPayment
            paymentRepository.save(payment);
            // SD-07.9. save(order) / SD-07.10. savedOrder
            orderRepository.save(payment.getOrder());
            // SD-07.11. Map(RspCode=00)
            return new VnpayIpnResponse("00", "Confirm Success");
        } else {
            payment.markFailed();
            // SD-07.13. save(payment) / SD-07.14. savedPayment
            paymentRepository.save(payment);
            orderRepository.save(payment.getOrder());
            // SD-07.15. Map(RspCode=00)
            return new VnpayIpnResponse("00", "Confirm Success");
        }
    }

    private String serializeProviderResponse(Map<String, String> fields) {
        try {
            return objectMapper.writeValueAsString(fields);
        } catch (JsonProcessingException e) {
            log.warn("Không thể tuần tự hóa phản hồi VNPay sang JSON: {}", e.getMessage());
            return "{}";
        }
    }

    private String buildEncodedParameters(Map<String, String> params) {
        return params.entrySet().stream()
                .filter(entry -> entry.getValue() != null && !entry.getValue().isEmpty())
                .sorted(Map.Entry.comparingByKey())
                .map(entry -> URLEncoder.encode(entry.getKey(), StandardCharsets.US_ASCII)
                        + "=" + URLEncoder.encode(entry.getValue(), StandardCharsets.US_ASCII))
                .reduce((left, right) -> left + "&" + right)
                .orElse("");
    }
}
