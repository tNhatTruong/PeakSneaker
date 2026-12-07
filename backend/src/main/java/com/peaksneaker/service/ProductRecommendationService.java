package com.peaksneaker.service;

import com.peaksneaker.dto.response.ProductResponse;
import com.peaksneaker.entity.Product;

import java.util.List;

/**
 * Service cung cấp giải thuật gợi ý sản phẩm dựa trên nội dung (Content-Based Recommendation)
 * sử dụng Không gian Vector (Vector Space Model) và Độ đo Tương đồng Cosine (Cosine Similarity).
 */
public interface ProductRecommendationService {

    /**
     * Lấy danh sách sản phẩm gợi ý "Có thể bạn thích" cho một sản phẩm cụ thể.
     *
     * @param productId ID sản phẩm mục tiêu (Target Product)
     * @param limit     Số lượng sản phẩm gợi ý tối đa
     * @return Danh sách ProductResponse được sắp xếp theo điểm Cosine Similarity giảm dần
     */
    List<ProductResponse> getRecommendationsForProduct(Long productId, int limit);

    /**
     * Tính toán độ đo tương đồng Cosine trực tiếp giữa hai sản phẩm (0.0 đến 1.0).
     *
     * @param productA Sản phẩm A
     * @param productB Sản phẩm B
     * @return Điểm tương đồng Cosine Similarity trong khoảng [0.0, 1.0]
     */
    double calculateCosineSimilarity(Product productA, Product productB);
}
