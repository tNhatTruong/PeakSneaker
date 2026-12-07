package com.peaksneaker.service.impl;

import com.peaksneaker.dto.request.UpdateUserRequest;
import com.peaksneaker.dto.response.*;
import com.peaksneaker.entity.Address;
import com.peaksneaker.entity.Order;
import com.peaksneaker.entity.User;
import com.peaksneaker.entity.Voucher;
import com.peaksneaker.enums.DiscountType;
import com.peaksneaker.enums.OrderStatus;
import com.peaksneaker.enums.PaymentStatus;
import com.peaksneaker.enums.Role;
import com.peaksneaker.enums.VoucherStatus;
import com.peaksneaker.exception.BadRequestException;
import com.peaksneaker.exception.ResourceNotFoundException;
import com.peaksneaker.repository.AddressRepository;
import com.peaksneaker.repository.OrderRepository;
import com.peaksneaker.repository.ProductReviewRepository;
import com.peaksneaker.repository.UserRepository;
import com.peaksneaker.repository.VoucherRepository;
import com.peaksneaker.repository.WishlistRepository;
import com.peaksneaker.repository.specification.UserSpecification;
import com.peaksneaker.service.AdminUserService;
import com.peaksneaker.service.EmailService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminUserServiceImpl implements AdminUserService {

    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final AddressRepository addressRepository;
    private final WishlistRepository wishlistRepository;
    private final ProductReviewRepository productReviewRepository;
    private final VoucherRepository voucherRepository;
    private final EmailService emailService;

    @Override
    public PaginatedResponse<UserResponse> getUsers(
            String query, Boolean isActive, Role role, Instant startDate, Instant endDate, int page, int size
    ) {
        return getUsers(query, isActive, role, startDate, endDate, null, null, null, page, size);
    }

    @Override
    public PaginatedResponse<UserResponse> getUsers(
            String query,
            Boolean isActive,
            Role role,
            Instant startDate,
            Instant endDate,
            String location,
            String customerTier,
            Boolean hasPurchased,
            int page,
            int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Sort sort = Sort.by(Sort.Direction.DESC, "createdAt");
        Specification<User> spec = UserSpecification.filterUsers(query, isActive, role, startDate, endDate);

        String cleanLocation = location != null && !location.isBlank() && !"ALL".equalsIgnoreCase(location.trim())
                ? location.trim().toLowerCase(Locale.ROOT)
                : null;
        String cleanTier = customerTier != null && !customerTier.isBlank() && !"ALL".equalsIgnoreCase(customerTier.trim())
                ? customerTier.trim().toUpperCase(Locale.ROOT)
                : null;

        if (cleanLocation == null && cleanTier == null && hasPurchased == null) {
            Pageable pageable = PageRequest.of(safePage, safeSize, sort);
            Page<User> userPage = userRepository.findAll(spec, pageable);
            List<UserResponse> mapped = mapUsersBatch(userPage.getContent());
            Page<UserResponse> responsePage = new PageImpl<>(mapped, pageable, userPage.getTotalElements());
            return PaginatedResponse.from(responsePage);
        }

        List<User> allMatchingUsers = userRepository.findAll(spec, sort);
        List<UserResponse> allMapped = mapUsersBatch(allMatchingUsers);
        List<UserResponse> filtered = allMapped.stream()
                .filter(u -> {
                    if (cleanLocation != null) {
                        if ("UNSET".equalsIgnoreCase(cleanLocation) || "chưa cập nhật".equalsIgnoreCase(cleanLocation)) {
                            if (u.getLocation() != null && !u.getLocation().isBlank()) {
                                return false;
                            }
                        } else if (u.getLocation() == null || !u.getLocation().toLowerCase(Locale.ROOT).contains(cleanLocation)) {
                            return false;
                        }
                    }
                    if (cleanTier != null && !cleanTier.equalsIgnoreCase(u.getCustomerTier())) {
                        return false;
                    }
                    if (hasPurchased != null) {
                        int count = u.getOrderCount() != null ? u.getOrderCount() : 0;
                        if (hasPurchased && count == 0) return false;
                        if (!hasPurchased && count > 0) return false;
                    }
                    return true;
                })
                .toList();

        int fromIdx = Math.min(safePage * safeSize, filtered.size());
        int toIdx = Math.min(fromIdx + safeSize, filtered.size());
        Page<UserResponse> filteredPage = new PageImpl<>(
                filtered.subList(fromIdx, toIdx),
                PageRequest.of(safePage, safeSize, sort),
                filtered.size()
        );
        return PaginatedResponse.from(filteredPage);
    }

    @Override
    public CustomerDetailResponse getCustomerDetail(Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Khách hàng", "id", id));

        List<Order> orders = orderRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        List<Address> addresses = addressRepository.findByUserId(user.getId());
        int wishlistCount = wishlistRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).size();

        int orderCount = orders.size();
        BigDecimal totalSpent = orders.stream()
                .filter(o -> o.getStatus() == OrderStatus.COMPLETED && o.getPaymentStatus() != PaymentStatus.REFUNDED)
                .map(Order::getFinalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        String tier = resolveTier(totalSpent, orderCount);
        String location = addresses.stream()
                .filter(a -> Boolean.TRUE.equals(a.getIsDefault()))
                .findFirst()
                .or(() -> addresses.stream().findFirst())
                .map(Address::getProvinceName)
                .or(() -> orders.stream()
                        .map(Order::getShippingProvince)
                        .filter(p -> p != null && !p.isBlank())
                        .findFirst())
                .orElse("Chưa cập nhật");

        Double rawAvgRating = productReviewRepository.getAverageRatingByUserId(user.getId());
        double averageRating = rawAvgRating != null ? Math.round(rawAvgRating * 10.0) / 10.0 : 0.0;

        List<AddressResponse> addressResponses = addresses.stream()
                .map(AddressResponse::from)
                .collect(Collectors.toList());

        List<OrderResponse> orderResponses = orders.stream()
                .map(o -> OrderResponse.builder()
                        .id(o.getId())
                        .orderCode(o.getOrderCode())
                        .discountAmount(o.getDiscountAmount())
                        .shippingFee(o.getShippingFee())
                        .finalAmount(o.getFinalAmount())
                        .status(o.getStatus())
                        .paymentMethod(o.getPaymentMethod())
                        .paymentStatus(o.getPaymentStatus())
                        .createdAt(o.getCreatedAt())
                        .build())
                .collect(Collectors.toList());

        return CustomerDetailResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .firstName(user.getFirstName())
                .lastName(user.getLastName())
                .fullName(user.getFullname())
                .phone(user.getPhone())
                .avatarUrl(user.getAvatarUrl())
                .isVerified(user.getIsVerified())
                .isActive(user.getIsActive())
                .createdAt(user.getCreatedAt())
                .orderCount(orderCount)
                .totalSpent(totalSpent)
                .averageRating(averageRating)
                .wishlistCount(wishlistCount)
                .customerTier(tier)
                .location(location)
                .addresses(addressResponses)
                .recentOrders(orderResponses)
                .build();
    }

    @Override
    @Transactional
    public UserResponse updateUserStatus(Long id, Boolean isActive) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "id", id));

        if (Boolean.FALSE.equals(isActive) && (user.getRole() == Role.ROLE_SUPER_ADMIN || user.getRole() == Role.SUPER_ADMIN)) {
            throw new BadRequestException("Không thể khóa tài khoản của Quản trị viên tối cao (SUPER_ADMIN).");
        }

        if (isActive) {
            user.activate();
        } else {
            user.block();
        }

        User savedUser = userRepository.save(user);
        return mapToResponse(savedUser);
    }

    @Override
    @Transactional
    public UserResponse updateUserRole(Long id, Role role) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "id", id));

        if ((user.getRole() == Role.ROLE_SUPER_ADMIN || user.getRole() == Role.SUPER_ADMIN)
                && role != Role.ROLE_SUPER_ADMIN && role != Role.SUPER_ADMIN) {
            throw new BadRequestException("Không thể hạ quyền Quản trị viên tối cao (SUPER_ADMIN).");
        }

        user.setRole(role);
        User savedUser = userRepository.save(user);
        return mapToResponse(savedUser);
    }

    @Override
    @Transactional
    public UserResponse updateUserInfo(Long id, UpdateUserRequest request) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "id", id));

        user.updateProfile(request.getFirstName(), request.getLastName(), request.getPhone());
        User savedUser = userRepository.save(user);
        return mapToResponse(savedUser);
    }

    @Override
    public VoucherResponse sendPromotionalVoucher(Long userId, boolean vipPriority) {
        return sendPromotionalVoucher(userId, vipPriority, null);
    }

    @Override
    public VoucherResponse sendPromotionalVoucher(Long userId, boolean vipPriority, String voucherCode) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Khách hàng", "id", userId));

        if (Boolean.FALSE.equals(user.getIsActive())) {
            throw new BadRequestException("Không thể gửi ưu đãi cho tài khoản đang bị khóa.");
        }

        List<Voucher> activeVouchers = voucherRepository.findAll().stream()
                .filter(v -> v.getStatus() == VoucherStatus.ACTIVE)
                .sorted(Comparator.comparing(
                        (Voucher v) -> v.getDiscountType() == DiscountType.PERCENTAGE
                                ? v.getDiscountValue().multiply(BigDecimal.valueOf(100_000))
                                : v.getDiscountValue()
                ).reversed())
                .toList();

        if (activeVouchers.isEmpty()) {
            throw new BadRequestException("Hiện không có mã khuyến mãi nào đang hoạt động để gửi tặng khách hàng.");
        }

        Voucher chosen;
        if (voucherCode != null && !voucherCode.isBlank()) {
            String normalizedCode = voucherCode.trim();
            chosen = activeVouchers.stream()
                    .filter(v -> v.getCode() != null && v.getCode().equalsIgnoreCase(normalizedCode))
                    .findFirst()
                    .orElseThrow(() -> new BadRequestException("Mã khuyến mãi \"" + normalizedCode + "\" không tồn tại hoặc không còn hoạt động."));
        } else {
            chosen = vipPriority ? activeVouchers.get(0) : activeVouchers.get(activeVouchers.size() - 1);
        }
        NumberFormat currency = NumberFormat.getCurrencyInstance(Locale.of("vi", "VN"));
        String discountSummary = chosen.getDiscountType() == DiscountType.PERCENTAGE
                ? ("Giảm " + chosen.getDiscountValue().stripTrailingZeros().toPlainString() + "%"
                + (chosen.getMaxDiscountAmount() != null ? " (tối đa " + currency.format(chosen.getMaxDiscountAmount()) + ")" : ""))
                : ("Giảm " + currency.format(chosen.getDiscountValue()));
        String expirySummary = chosen.getExpireAt() != null
                ? DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZoneId.of("Asia/Ho_Chi_Minh")).format(chosen.getExpireAt())
                : "Theo chương trình";

        emailService.sendPromotionalVoucherEmail(
                user.getEmail(),
                user.getFullname(),
                chosen.getCode(),
                chosen.getName(),
                discountSummary,
                expirySummary
        );

        return VoucherResponse.builder()
                .id(chosen.getId())
                .code(chosen.getCode())
                .name(chosen.getName())
                .description(chosen.getDescription())
                .discountType(chosen.getDiscountType())
                .discountValue(chosen.getDiscountValue())
                .minOrderAmount(chosen.getMinOrderAmount())
                .maxDiscountAmount(chosen.getMaxDiscountAmount())
                .usageLimit(chosen.getUsageLimit())
                .perUserLimit(chosen.getPerUserLimit())
                .usedCount(chosen.getUsedCount())
                .startAt(chosen.getStartAt())
                .expireAt(chosen.getExpireAt())
                .isActive(chosen.getIsActive())
                .applicationScope(chosen.getApplicationScope())
                .applicationChannel(chosen.getApplicationChannel())
                .isCombinable(chosen.getIsCombinable())
                .status(chosen.getStatus())
                .createdAt(chosen.getCreatedAt())
                .updatedAt(chosen.getUpdatedAt())
                .build();
    }

    private List<UserResponse> mapUsersBatch(List<User> users) {
        if (users == null || users.isEmpty()) {
            return List.of();
        }
        List<Long> userIds = users.stream().map(User::getId).toList();
        Map<Long, List<Order>> ordersByUserId = orderRepository.findByUserIdInOrderByCreatedAtDesc(userIds)
                .stream()
                .filter(o -> o.getUser() != null && o.getUser().getId() != null)
                .collect(Collectors.groupingBy(o -> o.getUser().getId()));
        Map<Long, List<Address>> addressesByUserId = addressRepository.findByUserIdIn(userIds)
                .stream()
                .filter(a -> a.getUser() != null && a.getUser().getId() != null)
                .collect(Collectors.groupingBy(a -> a.getUser().getId()));

        return users.stream()
                .map(user -> mapToResponse(
                        user,
                        ordersByUserId.getOrDefault(user.getId(), Collections.emptyList()),
                        addressesByUserId.getOrDefault(user.getId(), Collections.emptyList())
                ))
                .collect(Collectors.toList());
    }

    private UserResponse mapToResponse(User user) {
        List<Order> orders = orderRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        List<Address> addresses = addressRepository.findByUserId(user.getId());
        return mapToResponse(user, orders, addresses);
    }

    private UserResponse mapToResponse(User user, List<Order> orders, List<Address> addresses) {
        int orderCount = orders.size();
        BigDecimal totalSpent = orders.stream()
                .filter(o -> o.getStatus() == OrderStatus.COMPLETED && o.getPaymentStatus() != PaymentStatus.REFUNDED)
                .map(Order::getFinalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        String tier = resolveTier(totalSpent, orderCount);
        String location = addresses.stream()
                .filter(a -> Boolean.TRUE.equals(a.getIsDefault()))
                .findFirst()
                .or(() -> addresses.stream().findFirst())
                .map(Address::getProvinceName)
                .or(() -> orders.stream()
                        .map(Order::getShippingProvince)
                        .filter(p -> p != null && !p.isBlank())
                        .findFirst())
                .orElse(null);

        Instant lastOrderDate = orders.isEmpty() ? null : orders.get(0).getCreatedAt();

        return UserResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .firstName(user.getFirstName())
                .lastName(user.getLastName())
                .fullName(user.getFullname())
                .phone(user.getPhone())
                .role(user.getRole())
                .isVerified(user.getIsVerified())
                .isActive(user.getIsActive())
                .hasPassword(user.getHasPassword())
                .createdAt(user.getCreatedAt())
                .orderCount(orderCount)
                .totalSpent(totalSpent)
                .customerTier(tier)
                .location(location)
                .lastOrderDate(lastOrderDate)
                .build();
    }

    private String resolveTier(BigDecimal totalSpent, int orderCount) {
        if (totalSpent.compareTo(BigDecimal.valueOf(20_000_000)) >= 0 || orderCount >= 10) {
            return "VIP";
        }
        if (totalSpent.compareTo(BigDecimal.valueOf(5_000_000)) >= 0 || orderCount >= 3) {
            return "LOYAL";
        }
        return "REGULAR";
    }
}
