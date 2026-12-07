package com.peaksneaker.service;

import com.peaksneaker.dto.response.ProductResponse;
import com.peaksneaker.entity.Brand;
import com.peaksneaker.entity.Category;
import com.peaksneaker.entity.Product;
import com.peaksneaker.entity.Silhouette;
import com.peaksneaker.enums.Gender;
import com.peaksneaker.enums.ProductType;
import com.peaksneaker.repository.OrderItemRepository;
import com.peaksneaker.repository.ProductRepository;
import com.peaksneaker.service.cloudservice.CloudinaryService;
import com.peaksneaker.service.impl.ProductRecommendationServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductRecommendationServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private CloudinaryService cloudinaryService;

    @Mock
    private OrderItemRepository orderItemRepository;

    private ProductRecommendationServiceImpl recommendationService;

    private Brand nike;
    private Brand adidas;
    private Category sneakerCategory;
    private Category careCategory;
    private Silhouette jordan1;
    private Silhouette dunkLow;
    private Silhouette samba;

    @BeforeEach
    void setUp() {
        recommendationService = new ProductRecommendationServiceImpl(
                productRepository, cloudinaryService, orderItemRepository
        );

        nike = Brand.builder().id(1L).name("Nike").slug("nike").build();
        adidas = Brand.builder().id(2L).name("Adidas").slug("adidas").build();

        sneakerCategory = Category.builder().id(10L).name("Giày Sneaker").slug("giay-sneaker").build();
        careCategory = Category.builder().id(20L).name("Chăm Sóc & Vệ Sinh").slug("ve-sinh").build();

        jordan1 = Silhouette.builder().id(100L).name("Air Jordan 1").slug("air-jordan-1").brand(nike).build();
        dunkLow = Silhouette.builder().id(101L).name("Dunk Low").slug("dunk-low").brand(nike).build();
        samba = Silhouette.builder().id(200L).name("Samba").slug("samba").brand(adidas).build();
    }

    @Test
    @DisplayName("Độ đo Cosine giữa hai sản phẩm cùng Silhouette, Brand, Category, Giới tính và Phân khúc giá phải rất cao (>= 0.90)")
    void testCosineSimilarity_IdenticalProfile_ReturnsVeryHighSimilarity() {
        Product p1 = Product.builder()
                .id(1L)
                .name("Nike Air Jordan 1 Low Panda")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(jordan1)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_200_000))
                .isDeleted(false)
                .build();

        Product p2 = Product.builder()
                .id(2L)
                .name("Nike Air Jordan 1 Low Chicago")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(jordan1)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_400_000))
                .isDeleted(false)
                .build();

        double similarity = recommendationService.calculateCosineSimilarity(p1, p2);

        assertThat(similarity).isGreaterThanOrEqualTo(0.90);
        assertThat(similarity).isLessThanOrEqualTo(1.0);
    }

    @Test
    @DisplayName("Sản phẩm cùng Brand & Category nhưng khác Silhouette có Cosine Similarity cao hơn sản phẩm khác Brand")
    void testCosineSimilarity_SameBrandDifferentSilhouette_BeatsDifferentBrand() {
        Product target = Product.builder()
                .id(1L)
                .name("Nike Air Jordan 1 Low Panda")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(jordan1)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_200_000))
                .isDeleted(false)
                .build();

        Product sameBrandDiffSil = Product.builder()
                .id(2L)
                .name("Nike Dunk Low Retro Grey")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(dunkLow)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_000_000))
                .isDeleted(false)
                .build();

        Product diffBrand = Product.builder()
                .id(3L)
                .name("Adidas Samba Classic Black White")
                .brand(adidas)
                .category(sneakerCategory)
                .silhouette(samba)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(2_800_000))
                .isDeleted(false)
                .build();

        double simNike = recommendationService.calculateCosineSimilarity(target, sameBrandDiffSil);
        double simAdidas = recommendationService.calculateCosineSimilarity(target, diffBrand);

        assertThat(simNike).isGreaterThan(simAdidas);
        assertThat(simNike).isGreaterThan(0.50);
    }

    @Test
    @DisplayName("Sản phẩm Sneaker so với Chai xịt vệ sinh (khác danh mục, khác thương hiệu, khác loại) phải có Cosine Similarity rất thấp (< 0.20)")
    void testCosineSimilarity_SneakerVsShoeCleaner_VeryLowSimilarity() {
        Product targetSneaker = Product.builder()
                .id(1L)
                .name("Nike Air Jordan 1 Low Panda")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(jordan1)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_200_000))
                .isDeleted(false)
                .build();

        Product shoeCleaner = Product.builder()
                .id(99L)
                .name("Chai Xịt Bọt Vệ Sinh Giày Sneaker Jason Markk")
                .brand(null)
                .category(careCategory)
                .silhouette(null)
                .productType(ProductType.SHOE_CARE)
                .gender(Gender.UNISEX)
                .basePrice(BigDecimal.valueOf(350_000))
                .isDeleted(false)
                .build();

        double similarity = recommendationService.calculateCosineSimilarity(targetSneaker, shoeCleaner);

        assertThat(similarity).isLessThan(0.20);
    }

    @Test
    @DisplayName("getRecommendationsForProduct loại trừ chính sản phẩm mục tiêu và sản phẩm đã xóa, sắp xếp theo Cosine giảm dần")
    void testGetRecommendationsForProduct_RankingAndExclusions() {
        Product target = Product.builder()
                .id(1L)
                .name("Nike Air Jordan 1 Low Panda")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(jordan1)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_200_000))
                .isDeleted(false)
                .variants(new ArrayList<>())
                .images(new ArrayList<>())
                .build();

        Product candidateSameSil = Product.builder()
                .id(2L)
                .name("Nike Air Jordan 1 Low Triple White")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(jordan1)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_300_000))
                .isDeleted(false)
                .variants(new ArrayList<>())
                .images(new ArrayList<>())
                .build();

        Product candidateSameBrand = Product.builder()
                .id(3L)
                .name("Nike Dunk Low Retro White Black")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(dunkLow)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(2_900_000))
                .isDeleted(false)
                .variants(new ArrayList<>())
                .images(new ArrayList<>())
                .build();

        Product deletedProduct = Product.builder()
                .id(4L)
                .name("Nike Air Jordan 1 Low Red (Deleted)")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(jordan1)
                .isDeleted(true)
                .variants(new ArrayList<>())
                .images(new ArrayList<>())
                .build();

        when(productRepository.findAllActiveForRecommendation())
                .thenReturn(List.of(target, candidateSameSil, candidateSameBrand, deletedProduct));

        List<ProductResponse> recommendations = recommendationService.getRecommendationsForProduct(1L, 2);

        assertThat(recommendations).hasSize(2);
        // Không chứa chính target (id = 1) và không chứa sản phẩm bị xóa (id = 4)
        assertThat(recommendations).noneMatch(r -> r.getId().equals(1L) || r.getId().equals(4L));

        // Top 1 phải là candidateSameSil (id = 2) vì cùng silhouette
        assertThat(recommendations.get(0).getId()).isEqualTo(2L);
        assertThat(recommendations.get(0).getSimilarityScore()).isNotNull();

        // Top 2 phải là candidateSameBrand (id = 3)
        assertThat(recommendations.get(1).getId()).isEqualTo(3L);

        // Điểm của Top 1 phải lớn hơn hoặc bằng Top 2
        assertThat(recommendations.get(0).getSimilarityScore())
                .isGreaterThanOrEqualTo(recommendations.get(1).getSimilarityScore());
    }

    @Test
    @DisplayName("Thứ tự ưu tiên trọng số: Danh mục > Dòng giày > Thương hiệu > Giới tính > Giá > Từ khóa")
    void testCosineSimilarity_PriorityOrder_CategoryOverBrandAndGenderOverPrice() {
        Product target = Product.builder()
                .id(1L)
                .name("Nike Air Jordan 1 Low")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(jordan1)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_000_000))
                .isDeleted(false)
                .build();

        // Cùng Danh mục (Sneaker) nhưng khác Thương hiệu (Adidas)
        Product sameCategoryDiffBrand = Product.builder()
                .id(2L)
                .name("Adidas Samba")
                .brand(adidas)
                .category(sneakerCategory)
                .silhouette(samba)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_000_000))
                .isDeleted(false)
                .build();

        // Cùng Thương hiệu (Nike) nhưng khác Danh mục (Chăm sóc giày)
        Product sameBrandDiffCategory = Product.builder()
                .id(3L)
                .name("Nike Shoe Care Kit")
                .brand(nike)
                .category(careCategory)
                .silhouette(null)
                .productType(ProductType.SHOE_CARE)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(3_000_000))
                .isDeleted(false)
                .build();

        double simSameCategory = recommendationService.calculateCosineSimilarity(target, sameCategoryDiffBrand);
        double simSameBrandDiffCat = recommendationService.calculateCosineSimilarity(target, sameBrandDiffCategory);
        assertThat(simSameCategory).isGreaterThan(simSameBrandDiffCat);

        // Cùng Danh mục + Thương hiệu + Giới tính (giá xa hơn) vs Khác Giới tính (giá trùng khít)
        Product sameGenderDiffPrice = Product.builder()
                .id(4L)
                .name("Nike Dunk Low Blue")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(dunkLow)
                .productType(ProductType.SNEAKER)
                .gender(Gender.MEN)
                .basePrice(BigDecimal.valueOf(7_500_000))
                .isDeleted(false)
                .build();

        Product diffGenderSamePrice = Product.builder()
                .id(5L)
                .name("Nike Dunk Low Pink")
                .brand(nike)
                .category(sneakerCategory)
                .silhouette(dunkLow)
                .productType(ProductType.SNEAKER)
                .gender(Gender.WOMEN)
                .basePrice(BigDecimal.valueOf(3_000_000))
                .isDeleted(false)
                .build();

        double simSameGender = recommendationService.calculateCosineSimilarity(target, sameGenderDiffPrice);
        double simSamePrice = recommendationService.calculateCosineSimilarity(target, diffGenderSamePrice);
        assertThat(simSameGender).isGreaterThan(simSamePrice);
    }
}
