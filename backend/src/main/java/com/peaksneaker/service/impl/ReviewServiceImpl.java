package com.peaksneaker.service.impl;

import com.peaksneaker.dto.request.ReviewRequest;
import com.peaksneaker.dto.response.ReviewResponse;
import com.peaksneaker.dto.response.ReviewStatsResponse;
import com.peaksneaker.entity.Product;
import com.peaksneaker.entity.ProductReview;
import com.peaksneaker.entity.ReviewImage;
import com.peaksneaker.entity.User;
import com.peaksneaker.exception.BadRequestException;
import com.peaksneaker.exception.ResourceNotFoundException;
import com.peaksneaker.repository.OrderRepository;
import com.peaksneaker.repository.ProductRepository;
import com.peaksneaker.repository.ProductReviewRepository;
import com.peaksneaker.repository.UserRepository;
import com.peaksneaker.service.ReviewService;
import com.peaksneaker.service.cloudservice.CloudinaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ReviewServiceImpl implements ReviewService {

    private static final String APPROVED_STATUS = "APPROVED";
    private static final Set<String> ALLOWED_REVIEW_STATUSES = Set.of("APPROVED", "HIDDEN", "REJECTED");
    private static final Set<String> SUPER_ADMIN_AUTHORITIES = Set.of(
            "ROLE_SUPER_ADMIN", "SUPER_ADMIN", "ROLE_ADMIN", "ADMIN"
    );

    private final ProductReviewRepository reviewRepository;
    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final CloudinaryService cloudinaryService;

    // SD-10.22. addOrUpdateReview(userId, request)
    @Override
    @Transactional
    public ReviewResponse addOrUpdateReview(Long userId, ReviewRequest request) {
        Product product = productRepository.findById(request.getProductId())
                .orElseThrow(() -> new ResourceNotFoundException("Sản phẩm", "id", request.getProductId()));

        boolean hasPurchased = orderRepository.existsByUserIdAndProductIdAndStatusCompleted(
                userId, request.getProductId());
        if (!hasPurchased) {
            throw new BadRequestException(
                    "Bạn chỉ có thể đánh giá sản phẩm sau khi đơn hàng đã hoàn thành.");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Người dùng", "id", userId));

        Optional<ProductReview> existingReview = reviewRepository.findFirstByUserIdAndProductId(
                userId, request.getProductId());
        ProductReview review = existingReview.orElseGet(() -> ProductReview.builder()
                .user(user)
                .product(product)
                .isVerifiedPurchase(true)
                .status(APPROVED_STATUS)
                .images(new ArrayList<>())
                .build());

        review.setRating(request.getRating());
        review.setComment(request.getComment());
        review.setIsVerifiedPurchase(true);
        if (review.getStatus() == null || review.getStatus().isBlank()) {
            review.setStatus(APPROVED_STATUS);
        }

        if (request.getImageUrls() != null) {
            if (review.getImages() == null) {
                review.setImages(new ArrayList<>());
            } else {
                review.getImages().clear();
            }
            for (String rawUrl : request.getImageUrls()) {
                if (rawUrl != null && !rawUrl.isBlank()) {
                    review.getImages().add(ReviewImage.builder()
                            .review(review)
                            .imageName(rawUrl.trim())
                            .build());
                }
            }
        }

        // SD-10.23. save(productReview) / SD-10.24. savedReview / SD-10.25. ReviewResponse
        return mapToResponse(reviewRepository.save(review));
    }

    // SD-10.14. uploadReviewImages(files)
    @Override
    public List<String> uploadReviewImages(List<MultipartFile> files) {
        if (files == null || files.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn ít nhất 1 ảnh đánh giá.");
        }
        if (files.size() > 5) {
            throw new BadRequestException("Chỉ được tải lên tối đa 5 ảnh cho mỗi đánh giá.");
        }
        List<String> urls = new ArrayList<>();
        for (MultipartFile file : files) {
            if (file == null || file.isEmpty()) {
                continue;
            }
            try {
                // SD-10.15. upload(file)
                String uploaded = cloudinaryService.upload(file);
                // SD-10.16. imageUrl
                urls.add(cloudinaryService.creteImageUrl(uploaded));
            } catch (Exception e) {
                throw new BadRequestException("Lỗi tải ảnh đánh giá: " + e.getMessage());
            }
        }
        // SD-10.17. List
        return urls;
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ReviewResponse> getProductReviews(Long productId, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        return reviewRepository.findByProductIdAndStatusOrderByCreatedAtDesc(
                        productId, APPROVED_STATUS, pageable)
                .map(this::mapToResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public ReviewStatsResponse getProductReviewStats(Long productId) {
        Double average = reviewRepository.getAverageRatingByProductId(productId);
        long total = reviewRepository.countByProductIdAndStatus(productId, APPROVED_STATUS);
        return ReviewStatsResponse.builder()
                .averageRating(average != null ? Math.round(average * 10.0) / 10.0 : 0.0)
                .totalReviews(total)
                .build();
    }

    // SD-10.3. checkCanReview(userId, productId)
    @Override
    @Transactional(readOnly = true)
    public boolean checkCanReview(Long userId, Long productId) {
        // SD-10.4. existsByUserIdAndProductIdAndStatusCompleted() / SD-10.5. boolean / SD-10.6. false / SD-10.9. true
        return userId != null
                && orderRepository.existsByUserIdAndProductIdAndStatusCompleted(userId, productId);
    }

    @Override
    @Transactional(readOnly = true)
    public ReviewResponse getMyReview(Long userId, Long productId) {
        if (userId == null) {
            return null;
        }
        return reviewRepository.findFirstByUserIdAndProductId(userId, productId)
                .map(this::mapToResponse)
                .orElse(null);
    }

    // SD-18.3. getAdminReviews(filters, pageable)
    @Override
    @Transactional(readOnly = true)
    public Page<ReviewResponse> getAdminReviews(String status, int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(size, 1), 50), Sort.by(Sort.Direction.DESC, "createdAt"));
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status.trim())) {
            // SD-18.4. findAll(spec, pageable) / SD-18.5. Page / SD-18.6. Page
            return reviewRepository.findByStatusOrderByCreatedAtDesc(status.trim().toUpperCase(Locale.ROOT), pageable)
                    .map(this::mapToResponse);
        }
        // SD-18.4. findAll(spec, pageable) / SD-18.5. Page / SD-18.6. Page
        return reviewRepository.findAll(pageable).map(this::mapToResponse);
    }

    // SD-18.11. replyToReview(id, reply)
    @Override
    @Transactional
    public ReviewResponse replyToReview(Long reviewId, String replyContent, Long staffUserId) {
        if (replyContent == null || replyContent.trim().isEmpty()) {
            throw new BadRequestException("Nội dung phản hồi không được để trống.");
        }
        ProductReview review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Đánh giá", "id", reviewId));

        String responderLabel = "CSKH PeakSneaker";
        if (staffUserId != null) {
            User staff = userRepository.findById(staffUserId).orElse(null);
            if (staff != null && staff.getFullname() != null && !staff.getFullname().isBlank()) {
                responderLabel = staff.getFullname().trim() + " (PeakSneaker)";
            }
        }

        review.setAdminReply(replyContent.trim());
        review.setRepliedBy(responderLabel);
        review.setRepliedAt(Instant.now());
        // SD-18.12. save(review) / SD-18.13. savedReview / SD-18.14. ReviewResponse
        return mapToResponse(reviewRepository.save(review));
    }

    // SD-18.19. updateReviewStatusAdmin(id, visible)
    @Override
    @Transactional
    public ReviewResponse updateReviewStatusAdmin(Long reviewId, String status) {
        ensureSuperAdminOrDevForModeration();

        if (status == null || status.isBlank()) {
            throw new BadRequestException("Trạng thái kiểm duyệt không được để trống.");
        }
        String normalized = status.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_REVIEW_STATUSES.contains(normalized)) {
            throw new BadRequestException("Trạng thái đánh giá chỉ chấp nhận APPROVED, HIDDEN hoặc REJECTED.");
        }
        ProductReview review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Đánh giá", "id", reviewId));
        review.setStatus(normalized);
        // SD-18.20. save(review) / SD-18.21. savedReview / SD-18.22. ReviewResponse
        return mapToResponse(reviewRepository.save(review));
    }

    private void ensureSuperAdminOrDevForModeration() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            throw new AccessDeniedException("Chỉ Quản trị viên tối cao (Super Admin / Dev) mới có quyền ẩn hoặc khôi phục đánh giá.");
        }
        boolean allowed = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(SUPER_ADMIN_AUTHORITIES::contains);
        if (!allowed) {
            throw new AccessDeniedException("Nhân viên chỉ được phép phản hồi đánh giá. Quyền ẩn/hiện đánh giá chỉ dành cho Super Admin / Dev.");
        }
    }

    private ReviewResponse mapToResponse(ProductReview review) {
        List<String> imageUrls = review.getImages() == null
                ? List.of()
                : review.getImages().stream()
                .map(ReviewImage::getImageName)
                .filter(name -> name != null && !name.isBlank())
                .map(name -> name.startsWith("http") ? name : cloudinaryService.creteImageUrl(name))
                .toList();

        return ReviewResponse.builder()
                .id(review.getId())
                .userId(review.getUser() != null ? review.getUser().getId() : null)
                .userName(review.getUser() != null ? review.getUser().getFullname() : "Khách hàng")
                .productId(review.getProduct() != null ? review.getProduct().getId() : null)
                .productName(review.getProduct() != null ? review.getProduct().getName() : null)
                .rating(review.getRating())
                .comment(review.getComment())
                .isVerifiedPurchase(review.getIsVerifiedPurchase())
                .status(review.getStatus())
                .imageUrls(imageUrls)
                .adminReply(review.getAdminReply())
                .repliedBy(review.getRepliedBy())
                .repliedAt(review.getRepliedAt())
                .createdAt(review.getCreatedAt())
                .build();
    }
}
