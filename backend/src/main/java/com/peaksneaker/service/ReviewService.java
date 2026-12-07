package com.peaksneaker.service;

import com.peaksneaker.dto.request.ReviewRequest;
import com.peaksneaker.dto.response.ReviewResponse;
import com.peaksneaker.dto.response.ReviewStatsResponse;
import org.springframework.data.domain.Page;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

public interface ReviewService {
    ReviewResponse addOrUpdateReview(Long userId, ReviewRequest request);
    List<String> uploadReviewImages(List<MultipartFile> files);
    Page<ReviewResponse> getProductReviews(Long productId, int page, int size);
    ReviewStatsResponse getProductReviewStats(Long productId);
    boolean checkCanReview(Long userId, Long productId);
    ReviewResponse getMyReview(Long userId, Long productId);
    Page<ReviewResponse> getAdminReviews(String status, int page, int size);
    ReviewResponse replyToReview(Long reviewId, String replyContent, Long staffUserId);
    ReviewResponse updateReviewStatusAdmin(Long reviewId, String status);
}
