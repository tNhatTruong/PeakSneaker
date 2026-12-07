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

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<ReviewResponse>> addOrUpdateReview(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @Valid @RequestBody ReviewRequest request) {
        if (userDetails == null) {
            throw new IllegalArgumentException("Người dùng chưa được xác thực.");
        }
        ReviewResponse response = reviewService.addOrUpdateReview(userDetails.getId(), request);
        return ResponseEntity.ok(ApiResponse.success("Lưu đánh giá thành công", response));
    }

    @PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<List<String>>> uploadReviewImages(
            @RequestPart("images") List<MultipartFile> images) {
        List<String> urls = reviewService.uploadReviewImages(images);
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

    @GetMapping("/product/{productId}/can-review")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<Boolean>> checkCanReview(
            @AuthenticationPrincipal UserDetailsImpl userDetails,
            @PathVariable Long productId) {
        if (userDetails == null) {
            return ResponseEntity.ok(ApiResponse.success("Trạng thái", false));
        }
        boolean canReview = reviewService.checkCanReview(userDetails.getId(), productId);
        return ResponseEntity.ok(ApiResponse.success("Lấy trạng thái thành công", canReview));
    }

    // Chỉ nhân sự đủ thẩm quyền quản lý Chăm sóc khách hàng (PAGE_CUSTOMERS) hoặc SuperAdmin/Admin mới được xem và phản hồi đánh giá
    @GetMapping("/admin")
    @PreAuthorize("hasAnyAuthority('PAGE_CUSTOMERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<Page<ReviewResponse>>> getAdminReviews(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách đánh giá thành công",
                reviewService.getAdminReviews(status, page, size)));
    }

    @PatchMapping("/admin/{id}/reply")
    @PreAuthorize("hasAnyAuthority('PAGE_CUSTOMERS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<ReviewResponse>> replyToReview(
            @PathVariable Long id,
            @Valid @RequestBody ReplyReviewRequest request,
            @AuthenticationPrincipal UserDetailsImpl userDetails) {
        Long staffId = userDetails != null ? userDetails.getId() : null;
        return ResponseEntity.ok(ApiResponse.success("Đã gửi phản hồi cho đánh giá của khách hàng",
                reviewService.replyToReview(id, request.getReply(), staffId)));
    }

    // CHỈ Super Admin / Dev mới có thẩm quyền ẩn hoặc khôi phục hiển thị đánh giá
    @PatchMapping("/admin/{id}/status")
    @PreAuthorize("hasAnyAuthority('ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<ReviewResponse>> updateReviewStatusAdmin(
            @PathVariable Long id,
            @RequestParam String status) {
        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái hiển thị đánh giá thành công",
                reviewService.updateReviewStatusAdmin(id, status)));
    }
}
