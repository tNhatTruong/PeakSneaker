package com.peaksneaker.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.peaksneaker.config.VnpayConfig;
import com.peaksneaker.dto.response.VnpayIpnResponse;
import com.peaksneaker.entity.Order;
import com.peaksneaker.entity.Payment;
import com.peaksneaker.entity.User;
import com.peaksneaker.enums.PaymentMethod;
import com.peaksneaker.enums.PaymentStatus;
import com.peaksneaker.repository.OrderRepository;
import com.peaksneaker.repository.PaymentRepository;
import com.peaksneaker.security.RateLimitingFilter;
import com.peaksneaker.service.impl.PaymentServiceImpl;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RemediationRegressionTests {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private PaymentRepository paymentRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void vnpayUrlUsesAsiaHoChiMinhTimezoneAndIpnStoresValidJson() throws Exception {
        VnpayConfig config = new VnpayConfig();
        config.vnp_PayUrl = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
        config.vnp_ReturnUrl = "http://localhost:5173/vnpay-return";
        config.vnp_TmnCode = "DEMO_TMN";
        config.vnp_HashSecret = "DEMO_HASH_SECRET_KEY_1234567890";

        PaymentServiceImpl paymentService = new PaymentServiceImpl(config, orderRepository, paymentRepository, objectMapper);

        Order order = Order.builder()
                .id(99L)
                .orderCode("PS-20261205-TEST01")
                .finalAmount(BigDecimal.valueOf(2_500_000))
                .paymentMethod(PaymentMethod.VNPAY)
                .paymentStatus(PaymentStatus.PENDING)
                .build();

        Payment payment = Payment.builder()
                .id(10L)
                .order(order)
                .paymentMethod(PaymentMethod.VNPAY)
                .transactionId("VNP-PS-20261205-TEST01")
                .amount(BigDecimal.valueOf(2_500_000))
                .status(PaymentStatus.PENDING)
                .build();

        when(paymentRepository.findFirstByOrderOrderByCreatedAtDesc(order)).thenReturn(Optional.of(payment));
        when(paymentRepository.findByTransactionId("VNP-PS-20261205-TEST01")).thenReturn(Optional.of(payment));

        ZonedDateTime beforeVn = ZonedDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusSeconds(5);
        String url = paymentService.createPaymentUrl(order, "127.0.0.1");
        ZonedDateTime afterVn = ZonedDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusSeconds(5);

        Map<String, String> queryParams = new HashMap<>();
        String query = url.substring(url.indexOf('?') + 1);
        for (String pair : query.split("&")) {
            String[] kv = pair.split("=", 2);
            queryParams.put(
                    URLDecoder.decode(kv[0], StandardCharsets.US_ASCII),
                    URLDecoder.decode(kv[1], StandardCharsets.US_ASCII)
            );
        }

        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
        ZonedDateTime createdVn = LocalDateTime.parse(queryParams.get("vnp_CreateDate"), fmt)
                .atZone(ZoneId.of("Asia/Ho_Chi_Minh"));
        ZonedDateTime expireVn = LocalDateTime.parse(queryParams.get("vnp_ExpireDate"), fmt)
                .atZone(ZoneId.of("Asia/Ho_Chi_Minh"));

        assertFalse(createdVn.isBefore(beforeVn), "vnp_CreateDate must match Asia/Ho_Chi_Minh UTC+7");
        assertFalse(createdVn.isAfter(afterVn), "vnp_CreateDate must match Asia/Ho_Chi_Minh UTC+7");
        assertEquals(15L, Duration.between(createdVn, expireVn).toMinutes());

        // Simulate VNPay IPN callback and verify providerResponse is valid JSON
        Map<String, String> ipnFields = new HashMap<>();
        ipnFields.put("vnp_Amount", "250000000");
        ipnFields.put("vnp_ResponseCode", "00");
        ipnFields.put("vnp_TxnRef", "VNP-PS-20261205-TEST01");
        String signed = "vnp_Amount=250000000&vnp_ResponseCode=00&vnp_TxnRef=VNP-PS-20261205-TEST01";
        ipnFields.put("vnp_SecureHash", config.hmacSHA512(config.vnp_HashSecret, signed));

        VnpayIpnResponse ipnResponse = paymentService.processVnpayIpn(ipnFields);
        assertEquals("00", ipnResponse.getRspCode());
        assertEquals(PaymentStatus.PAID, payment.getStatus());

        JsonNode parsedJson = objectMapper.readTree(payment.getProviderResponse());
        assertEquals("00", parsedJson.get("vnp_ResponseCode").asText());
        assertEquals("VNP-PS-20261205-TEST01", parsedJson.get("vnp_TxnRef").asText());
    }

    @Test
    void rateLimitingFilterReturns429WhenContactThresholdExceeded() throws Exception {
        RateLimitingFilter filter = new RateLimitingFilter();
        ReflectionTestUtils.setField(filter, "enabled", true);
        ReflectionTestUtils.setField(filter, "contactLimit", 2);

        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/contacts");
            req.setRemoteAddr("198.51.100.42");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertEquals(200, res.getStatus());
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/v1/contacts");
        blockedReq.setRemoteAddr("198.51.100.42");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        filter.doFilter(blockedReq, blockedRes, new MockFilterChain());

        assertEquals(429, blockedRes.getStatus());
        assertNotNull(blockedRes.getHeader("Retry-After"));
    }

    @Test
    void googleUserWithoutPasswordHashReportsHasPasswordFalseUntilSet() {
        User googleUser = User.builder()
                .email("oauth.user@example.com")
                .firstName("OAuth")
                .lastName("User")
                .passwordHash(null)
                .googleId("google-sub-123")
                .build();

        assertFalse(googleUser.getHasPassword());

        googleUser.setPasswordHash("$2a$10$validBcryptHashValuePlaceholder");
        assertTrue(googleUser.getHasPassword());
    }
}
