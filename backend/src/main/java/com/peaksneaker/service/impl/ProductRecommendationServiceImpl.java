package com.peaksneaker.service.impl;

import com.peaksneaker.dto.response.BrandResponse;
import com.peaksneaker.dto.response.ProductResponse;
import com.peaksneaker.entity.Brand;
import com.peaksneaker.entity.Image;
import com.peaksneaker.entity.Product;
import com.peaksneaker.enums.Gender;
import com.peaksneaker.exception.ResourceNotFoundException;
import com.peaksneaker.repository.OrderItemRepository;
import com.peaksneaker.repository.ProductRepository;
import com.peaksneaker.service.cloudservice.CloudinaryService;
import com.peaksneaker.service.ProductRecommendationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ProductRecommendationServiceImpl implements ProductRecommendationService {

    private final ProductRepository productRepository;
    private final CloudinaryService cloudinaryService;
    private final OrderItemRepository orderItemRepository;

    // Trọng số không gian vector đặc trưng (Vector Space Weights - tổng = 1.00)
    // Thứ tự ưu tiên: Danh mục > Dòng giày > Thương hiệu > Giới tính > Giá > Từ khóa > Loại sản phẩm
    private static final double WEIGHT_CATEGORY = 0.30;    // 1. Danh mục sản phẩm (ưu tiên cao nhất)
    private static final double WEIGHT_SILHOUETTE = 0.25;  // 2. Dòng giày tiêu biểu
    private static final double WEIGHT_BRAND = 0.18;       // 3. Thương hiệu
    private static final double WEIGHT_GENDER = 0.10;      // 4. Tương thích giới tính
    private static final double WEIGHT_PRICE = 0.08;       // 5. Khoảng giá tương đồng
    private static final double WEIGHT_TOKEN = 0.05;       // 6. Từ khóa đặc trưng từ tên
    private static final double WEIGHT_PRODUCT_TYPE = 0.04;// 7. Loại sản phẩm (bổ trợ phân tách)

    // Các mốc neo phân khúc giá (Price Anchors - VNĐ) phục vụ nội suy mờ liên tục
    private static final double[] PRICE_ANCHORS = {
            500_000.0,    // Mốc 0: Phụ kiện / Giá rẻ
            1_500_000.0,  // Mốc 1: Sneaker phổ thông
            3_000_000.0,  // Mốc 2: Sneaker tầm trung
            5_000_000.0,  // Mốc 3: Sneaker cận cao cấp
            8_000_000.0   // Mốc 4: Hype / Giới hạn / Cao cấp
    };

    private static final Pattern WORD_SPLIT_PATTERN = Pattern.compile("[^a-zA-Z0-9à-ỹÀ-Ỹ]+");
    private static final Set<String> STOP_WORDS = Set.of(
            "giay", "giày", "cho", "nam", "nu", "nữ", "và", "va", "cua", "của", "the", "and", "sneaker", "chinh", "hang"
    );

    // SD-04.20. getRecommendationsForProduct(id, limit)
    @Override
    @Transactional(readOnly = true)
    public List<ProductResponse> getRecommendationsForProduct(Long productId, int limit) {
        if (productId == null || limit <= 0) {
            return Collections.emptyList();
        }

        // 1. Tải toàn bộ danh mục sản phẩm đang hoạt động
        // SD-04.21. findByIsDeletedFalseOrderByCreatedAtDesc()
        List<Product> activeProducts = productRepository.findAllActiveForRecommendation();
        Product targetProduct = activeProducts.stream()
                .filter(p -> Objects.equals(p.getId(), productId))
                .findFirst()
                .orElseGet(() -> productRepository.findById(productId)
                        .orElseThrow(() -> new ResourceNotFoundException("Sản phẩm", "id", productId)));

        // 2. Vector hóa sản phẩm mục tiêu (Target Product Feature Vector)
        ProductFeatureVector targetVector = buildFeatureVector(targetProduct);

        // 3. Tính toán Cosine Similarity cho từng sản phẩm ứng viên
        List<ScoredProduct> candidates = new ArrayList<>();
        for (Product candidate : activeProducts) {
            // Không gợi ý chính nó và không gợi ý sản phẩm đã bị xóa
            if (Objects.equals(candidate.getId(), targetProduct.getId()) || Boolean.TRUE.equals(candidate.getIsDeleted())) {
                continue;
            }

            ProductFeatureVector candidateVector = buildFeatureVector(candidate);
            // SD-04.23. calculateCosineSimilarity()
            double similarity = targetVector.cosineSimilarity(candidateVector);

            int totalStock = candidate.getVariants().stream()
                    .mapToInt(v -> v.getStockQuantity() != null ? v.getStockQuantity() : 0).sum();
            int totalSold = candidate.getTotalSold() != null ? candidate.getTotalSold() : 0;

            candidates.add(new ScoredProduct(candidate, similarity, totalStock, totalSold));
        }

        // 4. Sắp xếp đa tiêu chí (Multi-objective Ranking):
        //    - Ưu tiên chính: Điểm tương đồng Cosine Similarity cao nhất
        //    - Ưu tiên phụ: Tồn kho (còn hàng > hết hàng khi điểm số chênh lệch không đáng kể <= 0.02)
        //    - Tie-breaker: Tổng số lượng đã bán (totalSold)
        candidates.sort((a, b) -> {
            // Hiệu chỉnh nhẹ điểm số nếu sản phẩm còn hàng để tăng trải nghiệm mua sắm thực tế
            double effectiveScoreA = a.score + (a.totalStock > 0 ? 0.015 : 0.0);
            double effectiveScoreB = b.score + (b.totalStock > 0 ? 0.015 : 0.0);

            int scoreCompare = Double.compare(effectiveScoreB, effectiveScoreA);
            if (scoreCompare != 0) {
                return scoreCompare;
            }
            int stockCompare = Integer.compare(b.totalStock > 0 ? 1 : 0, a.totalStock > 0 ? 1 : 0);
            if (stockCompare != 0) {
                return stockCompare;
            }
            int soldCompare = Integer.compare(b.totalSold, a.totalSold);
            if (soldCompare != 0) {
                return soldCompare;
            }
            return Long.compare(a.product.getId(), b.product.getId());
        });

        // 5. Chọn top K sản phẩm và ánh xạ sang DTO kèm điểm tương đồng
        // SD-04.24. List
        return candidates.stream()
                .limit(limit)
                .map(sp -> mapToResponse(sp.product, sp.score))
                .collect(Collectors.toList());
    }

    // SD-04.23. calculateCosineSimilarity()
    @Override
    public double calculateCosineSimilarity(Product productA, Product productB) {
        if (productA == null || productB == null) {
            return 0.0;
        }
        ProductFeatureVector vectorA = buildFeatureVector(productA);
        ProductFeatureVector vectorB = buildFeatureVector(productB);
        return vectorA.cosineSimilarity(vectorB);
    }

    // =========================================================================
    // XÂY DỰNG KHÔNG GIAN VECTOR ĐẶC TRƯNG (FEATURE VECTOR REPRESENTATION)
    // =========================================================================
    private ProductFeatureVector buildFeatureVector(Product product) {
        ProductFeatureVector vector = new ProductFeatureVector();

        // 1. Phân đoạn Silhouette (Dòng giày tiêu biểu)
        if (product.getSilhouette() != null && product.getSilhouette().getId() != null) {
            vector.add("sil:" + product.getSilhouette().getId(), WEIGHT_SILHOUETTE);
        }

        // 2. Phân đoạn Brand (Thương hiệu)
        Long brandId = null;
        if (product.getBrand() != null && product.getBrand().getId() != null) {
            brandId = product.getBrand().getId();
        } else if (product.getSilhouette() != null && product.getSilhouette().getBrand() != null) {
            brandId = product.getSilhouette().getBrand().getId();
        }
        if (brandId != null) {
            vector.add("brand:" + brandId, WEIGHT_BRAND);
        }

        // 3. Phân đoạn Category (Danh mục sản phẩm)
        if (product.getCategory() != null && product.getCategory().getId() != null) {
            vector.add("cat:" + product.getCategory().getId(), WEIGHT_CATEGORY);
        }

        // 4. Phân đoạn Giới tính (Gender Affinity)
        Gender gender = product.getGender() != null ? product.getGender() : Gender.UNISEX;
        switch (gender) {
            case MEN -> vector.add("gender:MEN", WEIGHT_GENDER);
            case WOMEN -> vector.add("gender:WOMEN", WEIGHT_GENDER);
            case KIDS -> vector.add("gender:KIDS", WEIGHT_GENDER);
            case UNISEX -> {
                // Unisex chiếu đều vào Men và Women với trọng số phân rã 1/sqrt(2) để bảo toàn độ dài vector
                double unisexSubWeight = WEIGHT_GENDER / Math.sqrt(2.0);
                vector.add("gender:MEN", unisexSubWeight);
                vector.add("gender:WOMEN", unisexSubWeight);
            }
        }

        // 5. Phân đoạn Loại sản phẩm (Product Type)
        if (product.getProductType() != null) {
            vector.add("type:" + product.getProductType().name(), WEIGHT_PRODUCT_TYPE);
        }

        // 6. Phân đoạn Khoảng giá (Price Proximity)
        BigDecimal effectivePrice = calculateEffectivePrice(product);
        if (effectivePrice != null && effectivePrice.compareTo(BigDecimal.ZERO) > 0) {
            double priceVal = effectivePrice.doubleValue();
            encodePriceSubvector(vector, priceVal);
        }

        // 7. Phân đoạn Từ khóa (Name/Keywords Tokenization)
        encodeTokenSubvector(vector, product.getName());

        // Chuẩn hóa Vector đơn vị (Unit Vector L2-normalization)
        vector.normalize();
        return vector;
    }

    private BigDecimal calculateEffectivePrice(Product product) {
        if (product.getBasePrice() == null) {
            return BigDecimal.ZERO;
        }
        BigDecimal discount = product.getDiscountPercent() != null ? product.getDiscountPercent() : BigDecimal.ZERO;
        if (discount.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal factor = BigDecimal.ONE.subtract(discount.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP));
            return product.getBasePrice().multiply(factor).setScale(2, RoundingMode.HALF_UP);
        }
        return product.getBasePrice();
    }

    private void encodePriceSubvector(ProductFeatureVector vector, double price) {
        int n = PRICE_ANCHORS.length;
        if (price <= PRICE_ANCHORS[0]) {
            vector.add("price:0", WEIGHT_PRICE);
        } else if (price >= PRICE_ANCHORS[n - 1]) {
            vector.add("price:" + (n - 1), WEIGHT_PRICE);
        } else {
            for (int i = 0; i < n - 1; i++) {
                if (price >= PRICE_ANCHORS[i] && price <= PRICE_ANCHORS[i + 1]) {
                    double span = PRICE_ANCHORS[i + 1] - PRICE_ANCHORS[i];
                    double alpha = (price - PRICE_ANCHORS[i]) / span;
                    double w0 = 1.0 - alpha;
                    double w1 = alpha;
                    double subNorm = Math.sqrt(w0 * w0 + w1 * w1);
                    vector.add("price:" + i, WEIGHT_PRICE * (w0 / subNorm));
                    vector.add("price:" + (i + 1), WEIGHT_PRICE * (w1 / subNorm));
                    break;
                }
            }
        }
    }

    private void encodeTokenSubvector(ProductFeatureVector vector, String text) {
        if (text == null || text.isBlank()) {
            return;
        }
        String[] words = WORD_SPLIT_PATTERN.split(text.toLowerCase(Locale.ROOT));
        Set<String> validTokens = new LinkedHashSet<>();
        for (String w : words) {
            if (w.length() >= 3 && !STOP_WORDS.contains(w)) {
                validTokens.add(w);
            }
        }
        if (!validTokens.isEmpty()) {
            double tokenWeight = WEIGHT_TOKEN / Math.sqrt(validTokens.size());
            for (String t : validTokens) {
                vector.add("tok:" + t, tokenWeight);
            }
        }
    }

    // =========================================================================
    // LỚP HỖ TRỢ TOÁN HỌC KHÔNG GIAN VECTOR (SPARSE UNIT VECTOR)
    // =========================================================================
    private static class ProductFeatureVector {
        private final Map<String, Double> dimensions = new HashMap<>();

        void add(String dimension, double value) {
            if (Math.abs(value) > 1e-9) {
                dimensions.merge(dimension, value, Double::sum);
            }
        }

        void normalize() {
            double sumSquares = 0.0;
            for (double v : dimensions.values()) {
                sumSquares += v * v;
            }
            double norm = Math.sqrt(sumSquares);
            if (norm > 1e-9) {
                for (Map.Entry<String, Double> entry : dimensions.entrySet()) {
                    entry.setValue(entry.getValue() / norm);
                }
            }
        }

        double cosineSimilarity(ProductFeatureVector other) {
            if (other == null || this.dimensions.isEmpty() || other.dimensions.isEmpty()) {
                return 0.0;
            }
            // Tối ưu hóa tính tích vô hướng (Dot Product) bằng cách duyệt Map nhỏ hơn
            Map<String, Double> small = this.dimensions.size() <= other.dimensions.size() ? this.dimensions : other.dimensions;
            Map<String, Double> large = this.dimensions.size() <= other.dimensions.size() ? other.dimensions : this.dimensions;

            double dot = 0.0;
            for (Map.Entry<String, Double> entry : small.entrySet()) {
                Double otherVal = large.get(entry.getKey());
                if (otherVal != null) {
                    dot += entry.getValue() * otherVal;
                }
            }
            // Đảm bảo kết quả nằm chính xác trong khoảng [0.0, 1.0] do sai số dấu phẩy động
            return Math.max(0.0, Math.min(1.0, Math.round(dot * 10000.0) / 10000.0));
        }
    }

    private record ScoredProduct(Product product, double score, int totalStock, int totalSold) {}

    // =========================================================================
    // DTO MAPPING
    // =========================================================================
    private ProductResponse mapToResponse(Product product, double similarityScore) {
        String imageUrl = product.getImages().stream()
                .filter(img -> Boolean.TRUE.equals(img.getIsPrimary()))
                .map(this::resolveImageUrl).findFirst()
                .orElse(product.getImages().isEmpty() ? null : resolveImageUrl(product.getImages().get(0)));

        BrandResponse brandResponse = null;
        if (product.getSilhouette() != null && product.getSilhouette().getBrand() != null) {
            Brand brand = product.getSilhouette().getBrand();
            brandResponse = BrandResponse.builder()
                    .id(brand.getId()).name(brand.getName())
                    .slug(brand.getSlug())
                    .logoUrl(brand.getLogoUrl()).description(brand.getDescription()).build();
        } else if (product.getBrand() != null) {
            Brand brand = product.getBrand();
            brandResponse = BrandResponse.builder()
                    .id(brand.getId()).name(brand.getName())
                    .slug(brand.getSlug())
                    .logoUrl(brand.getLogoUrl()).description(brand.getDescription()).build();
        }

        int totalStock = product.getVariants().stream()
                .mapToInt(v -> v.getStockQuantity() != null ? v.getStockQuantity() : 0).sum();

        boolean isNew = product.getCreatedAt().isAfter(Instant.now().minus(7, ChronoUnit.DAYS));
        Integer totalSold = product.getTotalSold() != null ? product.getTotalSold()
                : (orderItemRepository != null ? orderItemRepository.countTotalSoldByProductId(product.getId()) : 0);

        return ProductResponse.builder()
                .id(product.getId())
                .name(product.getName())
                .brand(brandResponse)
                .basePrice(product.getBasePrice())
                .discountPercent(product.getDiscountPercent())
                .price(calculateEffectivePrice(product))
                .defaultImageUrl(imageUrl)
                .gender(product.getGender() != null ? product.getGender().name() : null)
                .isFeatured(product.getIsFeatured())
                .isNew(isNew)
                .isDeleted(product.getIsDeleted())
                .totalStock(totalStock)
                .totalSold(totalSold != null ? totalSold : 0)
                .similarityScore(similarityScore)
                .build();
    }

    private String resolveImageUrl(Image image) {
        String storedUrl = image.getImageUrl();
        return cloudinaryService.creteImageUrl(
                storedUrl != null && !storedUrl.isBlank() ? storedUrl : image.getImageName());
    }
}
