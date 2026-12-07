package com.peaksneaker.repository;

import com.peaksneaker.entity.ProductReview;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductReviewRepository extends JpaRepository<ProductReview, Long> {
    @EntityGraph(attributePaths = {"user", "images", "product"})
    List<ProductReview> findByProductIdAndStatusOrderByCreatedAtDesc(Long productId, String status);

    @EntityGraph(attributePaths = {"user", "images", "product"})
    Page<ProductReview> findByProductIdAndStatusOrderByCreatedAtDesc(Long productId, String status, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "images", "product"})
    Page<ProductReview> findByStatusOrderByCreatedAtDesc(String status, Pageable pageable);

    @Override
    @EntityGraph(attributePaths = {"user", "images", "product"})
    Page<ProductReview> findAll(Pageable pageable);

    boolean existsByUserIdAndProductId(Long userId, Long productId);

    @EntityGraph(attributePaths = {"user", "images", "product"})
    Optional<ProductReview> findFirstByUserIdAndProductId(Long userId, Long productId);

    @Query("SELECT AVG(r.rating) FROM ProductReview r WHERE r.product.id = :productId AND r.status = 'APPROVED'")
    Double getAverageRatingByProductId(@Param("productId") Long productId);

    @Query("SELECT AVG(r.rating) FROM ProductReview r WHERE r.user.id = :userId")
    Double getAverageRatingByUserId(@Param("userId") Long userId);

    long countByProductIdAndStatus(Long productId, String status);
}
