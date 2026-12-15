package com.peaksneaker.controller;

import com.peaksneaker.dto.request.ReplyReviewRequest;
import com.peaksneaker.dto.request.ReviewRequest;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.ReviewResponse;
import com.peaksneaker.dto.response.ReviewStatsResponse;
import com.peaksneaker.security.UserDetailsImpl;
import com.peaksneaker.service.ReviewService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/v1/reviews")
@RequiredArgsConstructor
public class ReviewController {

    private final ReviewService reviewService;

    @GetMapping("/product/{productId}")
    public ResponseEntity<ApiResponse<Page<ReviewResponse>>> getProductReviews(
            @PathVariable Long productId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        Page<ReviewResponse> reviews = reviewService.getProductReviews(productId, page, size);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách đánh giá thành công", reviews));
    }

    @GetMapping("/product/{productId}/stats")
    public ResponseEntity<ApiResponse<ReviewStatsResponse>> getProductReviewStats(@PathVariable Long productId) {
        ReviewStatsResponse stats = reviewService.getProductReviewStats(productId);
        return ResponseEntity.ok(ApiResponse.success("Lấy thống kê đánh giá thành công", stats));
    }

    // SD-10.21. POST /api/v1/reviews
    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<ReviewResponse>> addOrUpdateReview(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @Valid @RequestBody ReviewRequest request) {
        if (userDetails == null) {
            throw new IllegalArgumentException("Người dùng chưa được xác thực.");
        }
        // SD-10.22. addOrUpdateReview(userId, request)
        ReviewResponse response = reviewService.addOrUpdateReview(userDetails.getId(), request);
        // SD-10.26. 201 Created
        return ResponseEntity.ok(ApiResponse.success("Lưu đánh giá thành công", response));
    }

    // SD-10.13. POST /api/v1/reviews/images
    @PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<List<String>>> uploadReviewImages(
            @RequestPart("images") List<MultipartFile> images) {
        // SD-10.14. uploadReviewImages(files)
        List<String> urls = reviewService.uploadReviewImages(images);
        // SD-10.18. 200 OK
        return ResponseEntity.ok(ApiResponse.success("Tải ảnh đánh giá thành công", urls));
    }

    @GetMapping("/product/{productId}/me")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<ReviewResponse>> getMyReview(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long productId) {
        if (userDetails == null) {
            throw new IllegalArgumentException("Người dùng chưa được xác thực.");
        }
        ReviewResponse review = reviewService.getMyReview(userDetails.getId(), productId);
        return ResponseEntity.ok(ApiResponse.success("Lấy đánh giá cá nhân thành công", review));
    }

    // SD-10.2. GET /api/v1/reviews/product/{id}/can-review
    @GetMapping("/product/{productId}/can-review")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<Boolean>> checkCanReview(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long productId) {
        if (userDetails == null) {
            // SD-10.7. 200 OK (false)
            return ResponseEntity.ok(ApiResponse.success("Trạng thái", false));
        }
        // SD-10.3. checkCanReview(userId, productId)
        boolean canReview = reviewService.checkCanReview(userDetails.getId(), productId);
        // SD-10.7. 200 OK (false) / SD-10.10. 200 OK (true)
        return ResponseEntity.ok(ApiResponse.success("Lấy trạng thái thành công", canReview));
    }

    // Chỉ nhân sự đủ thẩm quyền quản lý Chăm sóc khách hàng (PAGE_CUSTOMERS) hoặc SuperAdmin/Admin mới được xem và phản hồi đánh giá
    // SD-18.2. GET /api/v1/reviews/admin
    @GetMapping("/admin")
    @PreAuthorize("hasAnyAuthority('PAGE_CUSTOMERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<Page<ReviewResponse>>> getAdminReviews(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        // SD-18.3. getAdminReviews(filters, pageable) / SD-18.7. 200 OK
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách đánh giá thành công",
                reviewService.getAdminReviews(status, page, size)));
    }

    // SD-18.10. PATCH /api/v1/reviews/admin/{id}/reply
    @PatchMapping("/admin/{id}/reply")
    @PreAuthorize("hasAnyAuthority('PAGE_CUSTOMERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<ReviewResponse>> replyToReview(
            @PathVariable Long id,
            @Valid @RequestBody ReplyReviewRequest request,
            @AuthenticationPrincipal UserDetailsImpl userDetails) {
        Long staffId = userDetails != null ? userDetails.getId() : null;
        // SD-18.11. replyToReview(id, reply) / SD-18.15. 200 ReviewResponse
        return ResponseEntity.ok(ApiResponse.success("Đã gửi phản hồi cho đánh giá của khách hàng",
                reviewService.replyToReview(id, request.getReply(), staffId)));
    }

    // CHỈ Super Admin / Dev mới có thẩm quyền ẩn hoặc khôi phục hiển thị đánh giá
    // SD-18.18. PATCH /api/v1/reviews/admin/{id}/status
    @PatchMapping("/admin/{id}/status")
    @PreAuthorize("hasAnyAuthority('ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<ReviewResponse>> updateReviewStatusAdmin(
            @PathVariable Long id,
            @RequestParam String status) {
        // SD-18.19. updateReviewStatusAdmin(id, visible) / SD-18.23. 200 ReviewResponse
        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái hiển thị đánh giá thành công",
                reviewService.updateReviewStatusAdmin(id, status)));
    }
}
