package com.peaksneaker.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.peaksneaker.dto.request.OrderReturnItemRequest;
import com.peaksneaker.dto.request.OrderReturnRequest;
import com.peaksneaker.dto.request.UpdateReturnItemRequest;
import com.peaksneaker.dto.request.UpdateReturnStatusRequest;
import com.peaksneaker.entity.Order;
import com.peaksneaker.entity.OrderItem;
import com.peaksneaker.entity.OrderReturn;
import com.peaksneaker.entity.OrderReturnItem;
import com.peaksneaker.entity.ProductVariant;
import com.peaksneaker.entity.User;
import com.peaksneaker.enums.OrderStatus;
import com.peaksneaker.enums.PaymentMethod;
import com.peaksneaker.enums.PaymentStatus;
import com.peaksneaker.enums.ReturnReasonCode;
import com.peaksneaker.enums.ReturnStatus;
import com.peaksneaker.enums.ReturnType;
import com.peaksneaker.exception.BadRequestException;
import com.peaksneaker.repository.InventoryAuditLogRepository;
import com.peaksneaker.repository.OrderRepository;
import com.peaksneaker.repository.OrderReturnItemRepository;
import com.peaksneaker.repository.OrderReturnRepository;
import com.peaksneaker.repository.ProductVariantRepository;
import com.peaksneaker.repository.UserRepository;
import com.peaksneaker.service.EmailService;
import com.peaksneaker.service.InventoryService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrderReturnServiceImplTest {

    @Mock private OrderReturnRepository orderReturnRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private UserRepository userRepository;
    @Mock private ProductVariantRepository productVariantRepository;
    @Mock private OrderReturnItemRepository orderReturnItemRepository;
    @Mock private InventoryAuditLogRepository inventoryAuditLogRepository;
    @Mock private InventoryService inventoryService;
    @Mock private EmailService emailService;
    @Mock private ObjectMapper objectMapper;

    @InjectMocks
    private OrderReturnServiceImpl service;

    @Test
    void cannotSkipRequiredRmaSteps() {
        OrderReturn orderReturn = OrderReturn.builder()
                .id(1L)
                .status(ReturnStatus.REQUESTED)
                .items(new ArrayList<>())
                .build();
        when(orderReturnRepository.findById(1L)).thenReturn(Optional.of(orderReturn));

        UpdateReturnStatusRequest request = new UpdateReturnStatusRequest();
        request.setStatus(ReturnStatus.COMPLETED);

        assertThatThrownBy(() -> service.processReturn(1L, request, "admin@peaksneaker.com"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Không thể chuyển RMA");
        verify(orderReturnRepository, never()).save(orderReturn);
    }

    @Test
    void terminalRmaCannotBeProcessedAgain() {
        OrderReturn orderReturn = OrderReturn.builder()
                .id(2L)
                .status(ReturnStatus.COMPLETED)
                .items(new ArrayList<>())
                .build();
        when(orderReturnRepository.findById(2L)).thenReturn(Optional.of(orderReturn));

        UpdateReturnStatusRequest request = new UpdateReturnStatusRequest();
        request.setStatus(ReturnStatus.APPROVED);

        assertThatThrownBy(() -> service.processReturn(2L, request, "admin@peaksneaker.com"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Không thể chuyển RMA");
        verify(orderReturnRepository, never()).save(orderReturn);
    }

    @Test
    void completingRefundReturnPreservesPriorStepQuantitiesAndMarksOrderRefunded() {
        Order order = Order.builder()
                .id(10L)
                .orderCode("PS-TEST-010")
                .subtotalAmount(new BigDecimal("2900000"))
                .discountAmount(BigDecimal.ZERO)
                .paymentMethod(PaymentMethod.VNPAY)
                .paymentStatus(PaymentStatus.PAID)
                .build();
        OrderItem orderItem = OrderItem.builder()
                .id(100L)
                .order(order)
                .productName("Nike Air Force 1")
                .quantity(2)
                .unitPrice(new BigDecimal("1450000"))
                .build();
        OrderReturnItem returnItem = OrderReturnItem.builder()
                .id(200L)
                .orderItem(orderItem)
                .requestedQuantity(2)
                .approvedQuantity(1)
                .receivedQuantity(1)
                .restockableQuantity(0)
                .build();
        OrderReturn orderReturn = OrderReturn.builder()
                .id(3L)
                .order(order)
                .returnType(ReturnType.RETURN_REFUND)
                .reasonCode(ReturnReasonCode.DEFECTIVE_PRODUCT)
                .reason("Keo đế bị hở")
                .status(ReturnStatus.GOODS_RECEIVED)
                .refundAmount(BigDecimal.ZERO)
                .items(new ArrayList<>(List.of(returnItem)))
                .build();
        when(orderReturnRepository.findById(3L)).thenReturn(Optional.of(orderReturn));
        when(orderReturnRepository.save(orderReturn)).thenReturn(orderReturn);

        UpdateReturnItemRequest decision = new UpdateReturnItemRequest();
        decision.setReturnItemId(200L);
        decision.setApprovedQuantity(2);
        decision.setReceivedQuantity(2);
        decision.setRestockableQuantity(1);

        UpdateReturnStatusRequest request = new UpdateReturnStatusRequest();
        request.setStatus(ReturnStatus.COMPLETED);
        request.setRefundAmount(new BigDecimal("1450000"));
        request.setItems(List.of(decision));

        service.processReturn(3L, request, "admin@peaksneaker.com");

        assertThat(returnItem.getApprovedQuantity()).isEqualTo(1);
        assertThat(returnItem.getReceivedQuantity()).isEqualTo(1);
        assertThat(returnItem.getRestockableQuantity()).isZero();
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REFUNDED);
        verify(orderRepository).save(order);
    }

    @Test
    void completingExchangeWithDefectiveZeroRestockableStillDeductsReplacementStockAndBatches() {
        Order order = Order.builder()
                .id(11L)
                .orderCode("PS-TEST-011")
                .subtotalAmount(new BigDecimal("3000000"))
                .discountAmount(BigDecimal.ZERO)
                .paymentMethod(PaymentMethod.COD)
                .paymentStatus(PaymentStatus.PAID)
                .build();
        ProductVariant replacementVariant = ProductVariant.builder()
                .id(501L)
                .sku("NK-AF1-43")
                .stockQuantity(5)
                .build();
        OrderItem orderItem = OrderItem.builder()
                .id(101L)
                .order(order)
                .productName("Nike Air Force 1")
                .quantity(1)
                .unitPrice(new BigDecimal("3000000"))
                .build();
        OrderReturnItem returnItem = OrderReturnItem.builder()
                .id(201L)
                .orderItem(orderItem)
                .requestedQuantity(1)
                .approvedQuantity(1)
                .receivedQuantity(1)
                .restockableQuantity(0)
                .replacementVariant(replacementVariant)
                .build();
        OrderReturn orderReturn = OrderReturn.builder()
                .id(4L)
                .order(order)
                .returnType(ReturnType.EXCHANGE)
                .reasonCode(ReturnReasonCode.DEFECTIVE_PRODUCT)
                .reason("Bung keo mũi giày")
                .status(ReturnStatus.GOODS_RECEIVED)
                .refundAmount(BigDecimal.ZERO)
                .items(new ArrayList<>(List.of(returnItem)))
                .build();

        when(orderReturnRepository.findById(4L)).thenReturn(Optional.of(orderReturn));
        when(orderReturnRepository.save(orderReturn)).thenReturn(orderReturn);
        when(productVariantRepository.findByIdWithLock(501L)).thenReturn(Optional.of(replacementVariant));

        UpdateReturnStatusRequest request = new UpdateReturnStatusRequest();
        request.setStatus(ReturnStatus.COMPLETED);

        service.processReturn(4L, request, "admin@peaksneaker.com");

        assertThat(replacementVariant.getStockQuantity()).isEqualTo(4);
        assertThat(returnItem.getRestockedAt()).isNotNull();
        verify(productVariantRepository).save(replacementVariant);
        verify(inventoryService).deductBatches(501L, 1);
    }

    @Test
    void completedOrderCannotCreateReturnRequest() {
        User user = User.builder().id(99L).email("buyer@peaksneaker.com").build();
        Order completedOrder = Order.builder()
                .id(12L)
                .user(user)
                .orderCode("PS-TEST-012")
                .status(OrderStatus.COMPLETED)
                .deliveredAt(java.time.Instant.now().minus(1, java.time.temporal.ChronoUnit.DAYS))
                .items(new ArrayList<>())
                .build();

        when(userRepository.findById(99L)).thenReturn(Optional.of(user));
        when(orderRepository.findById(12L)).thenReturn(Optional.of(completedOrder));

        OrderReturnItemRequest itemReq = new OrderReturnItemRequest();
        itemReq.setOrderItemId(102L);
        itemReq.setQuantity(1);

        OrderReturnRequest request = new OrderReturnRequest();
        request.setOrderId(12L);
        request.setReturnType(ReturnType.EXCHANGE);
        request.setReasonCode(ReturnReasonCode.WRONG_SIZE);
        request.setReason("Muốn đổi size");
        request.setItems(List.of(itemReq));

        assertThatThrownBy(() -> service.createReturnRequest(99L, request))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("đã hoàn thành");
        verify(orderReturnRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void canRejectApprovedReturnWhenInspectedGoodsFailEligibility() {
        OrderReturn approvedReturn = OrderReturn.builder()
                .id(13L)
                .status(ReturnStatus.APPROVED)
                .items(new ArrayList<>())
                .build();
        when(orderReturnRepository.findById(13L)).thenReturn(Optional.of(approvedReturn));
        when(orderReturnRepository.save(approvedReturn)).thenReturn(approvedReturn);

        UpdateReturnStatusRequest missingReason = new UpdateReturnStatusRequest();
        missingReason.setStatus(ReturnStatus.REJECTED);
        assertThatThrownBy(() -> service.processReturn(13L, missingReason, "warehouse@peaksneaker.com"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("lý do từ chối");

        UpdateReturnStatusRequest validReject = new UpdateReturnStatusRequest();
        validReject.setStatus(ReturnStatus.REJECTED);
        validReject.setAdminNotes("Sản phẩm gửi về sai mẫu và đã qua sử dụng");

        service.processReturn(13L, validReject, "warehouse@peaksneaker.com");
        assertThat(approvedReturn.getStatus()).isEqualTo(ReturnStatus.REJECTED);
        assertThat(approvedReturn.getAdminNotes()).contains("sai mẫu");
        verify(orderReturnRepository).save(approvedReturn);
    }

    @Test
    void partialReceivedQuantityCompletesWithoutDeadlockAndCapsRefundToReceived() {
        Order order = Order.builder()
                .id(14L)
                .orderCode("PS-TEST-014")
                .subtotalAmount(new BigDecimal("4000000"))
                .discountAmount(BigDecimal.ZERO)
                .paymentMethod(PaymentMethod.VNPAY)
                .paymentStatus(PaymentStatus.PAID)
                .build();
        OrderItem orderItem = OrderItem.builder()
                .id(104L)
                .order(order)
                .productName("Air Jordan 1 Low")
                .quantity(2)
                .unitPrice(new BigDecimal("2000000"))
                .build();
        OrderReturnItem returnItem = OrderReturnItem.builder()
                .id(204L)
                .orderItem(orderItem)
                .requestedQuantity(2)
                .approvedQuantity(2)
                .receivedQuantity(1)
                .restockableQuantity(1)
                .build();
        OrderReturn orderReturn = OrderReturn.builder()
                .id(14L)
                .order(order)
                .returnType(ReturnType.RETURN_REFUND)
                .reasonCode(ReturnReasonCode.WRONG_SIZE)
                .reason("Đổi ý trả lại")
                .status(ReturnStatus.GOODS_RECEIVED)
                .refundAmount(BigDecimal.ZERO)
                .items(new ArrayList<>(List.of(returnItem)))
                .build();

        when(orderReturnRepository.findById(14L)).thenReturn(Optional.of(orderReturn));
        when(orderReturnRepository.save(orderReturn)).thenReturn(orderReturn);

        // Refunding for 2 items (4,000,000) must fail because only 1 item was received (cap = 2,000,000)
        UpdateReturnStatusRequest overRefund = new UpdateReturnStatusRequest();
        overRefund.setStatus(ReturnStatus.COMPLETED);
        overRefund.setRefundAmount(new BigDecimal("4000000"));
        assertThatThrownBy(() -> service.processReturn(14L, overRefund, "admin@peaksneaker.com"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("thực nhận hợp lệ");

        // Refunding for 1 received item (2,000,000) succeeds cleanly without deadlock
        UpdateReturnStatusRequest validRefund = new UpdateReturnStatusRequest();
        validRefund.setStatus(ReturnStatus.COMPLETED);
        validRefund.setRefundAmount(new BigDecimal("2000000"));
        service.processReturn(14L, validRefund, "admin@peaksneaker.com");

        assertThat(orderReturn.getStatus()).isEqualTo(ReturnStatus.COMPLETED);
        assertThat(orderReturn.getRefundAmount()).isEqualByComparingTo("2000000");
    }
}
