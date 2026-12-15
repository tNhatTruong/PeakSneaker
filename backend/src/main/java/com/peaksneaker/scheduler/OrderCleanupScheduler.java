package com.peaksneaker.scheduler;

import com.peaksneaker.service.OrderService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tien trinh dinh ky quet don hang VNPay chua thanh toan qua han 15 phut de tu dong huy va hoan ton kho,
 * va tu dong hoan thanh don hang da giao (DELIVERED) qua 7 ngay khong co yeu cau doi tra dang mo.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class OrderCleanupScheduler {

    private final OrderService orderService;

    @Scheduled(fixedRate = 60000) // Chay moi 60 giay
    public void cleanupExpiredOrders() {
        try {
            int cancelled = orderService.cancelExpiredPendingOrders();
            if (cancelled > 0) {
                log.info("OrderCleanupScheduler: Da tu dong huy {} don hang VNPay qua han va hoan tra ton kho.", cancelled);
            }
        } catch (Exception ex) {
            log.error("OrderCleanupScheduler: Gap loi khi quet don qua han: {}", ex.getMessage());
        }
    }

    // SD-08.29. autoCompleteDeliveredOrders()
    @Scheduled(fixedRate = 3600000) // Chay moi 60 phut
    public void autoCompleteDeliveredOrders() {
        try {
            // SD-08.29. autoCompleteDeliveredOrders() / SD-08.34. int updatedCount
            int completed = orderService.autoCompleteDeliveredOrders();
            if (completed > 0) {
                log.info("OrderCleanupScheduler: Da tu dong hoan thanh {} don hang da giao qua 7 ngay.", completed);
            }
        } catch (Exception ex) {
            log.error("OrderCleanupScheduler: Gap loi khi tu dong hoan thanh don hang qua 7 ngay: {}", ex.getMessage());
        }
    }
}

