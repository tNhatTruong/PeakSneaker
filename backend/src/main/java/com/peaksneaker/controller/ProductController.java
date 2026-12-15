package com.peaksneaker.controller;

import com.peaksneaker.dto.request.CreateProductRequest;
import com.peaksneaker.dto.request.UpdateProductRequest;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.AdminProductFilterOptionResponse;
import com.peaksneaker.dto.response.PaginatedResponse;
import com.peaksneaker.dto.response.ProductDetailResponse;
import com.peaksneaker.dto.response.ProductResponse;
import com.peaksneaker.enums.AdminProductStatus;
import com.peaksneaker.enums.AdminProductStockStatus;
import com.peaksneaker.enums.Gender;
import com.peaksneaker.service.ProductService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/products")
@RequiredArgsConstructor
public class ProductController {

    private final ProductService productService;

    @GetMapping("/featured")
    public ResponseEntity<ApiResponse<List<ProductResponse>>> getFeaturedProducts(
            @RequestParam(defaultValue = "8") int limit) {
        return ResponseEntity.ok(ApiResponse.success("OK", productService.getFeaturedProducts(limit)));
    }

    @GetMapping("/new")
    public ResponseEntity<ApiResponse<List<ProductResponse>>> getNewArrivals(
            @RequestParam(defaultValue = "8") int limit) {
        return ResponseEntity.ok(ApiResponse.success("OK", productService.getNewArrivals(limit)));
    }

    @GetMapping("/sale")
    public ResponseEntity<ApiResponse<List<ProductResponse>>> getSaleProducts(
            @RequestParam(defaultValue = "12") int limit) {
        return ResponseEntity.ok(ApiResponse.success("OK", productService.getSaleProducts(limit)));
    }

    @GetMapping("/available-sizes")
    public ResponseEntity<ApiResponse<List<String>>> getAvailableSizes(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Long brandId,
            @RequestParam(required = false) Long silhouetteId) {
        return ResponseEntity.ok(ApiResponse.success("OK",
                productService.getAvailableSizes(categoryId, brandId, silhouetteId)));
    }

    @GetMapping("/filter-options")
    public ResponseEntity<ApiResponse<List<AdminProductFilterOptionResponse>>> getFilterOptions() {
        return ResponseEntity.ok(ApiResponse.success("OK", productService.getFilterOptions()));
    }

    // SD-04.10. GET /api/v1/products/{id}
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ProductDetailResponse>> getProductById(@PathVariable Long id) {
        // SD-04.11. getProductById(id) / SD-04.18. 200 ProductDetailResponse
        return ResponseEntity.ok(ApiResponse.success("OK", productService.getProductById(id)));
    }

    // SD-04.19. GET /api/v1/products/{id}/recommendations
    @GetMapping("/{id}/recommendations")
    public ResponseEntity<ApiResponse<List<ProductResponse>>> getRecommendedProducts(
            @PathVariable Long id,
            @RequestParam(defaultValue = "10") int limit) {
        // SD-04.20. getRecommendationsForProduct(id, limit) / SD-04.25. 200 List
        return ResponseEntity.ok(ApiResponse.success("OK", productService.getRecommendedProducts(id, limit)));
    }

    @GetMapping("/{id}/related")
    public ResponseEntity<ApiResponse<List<ProductResponse>>> getRelatedProducts(
            @PathVariable Long id,
            @RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(ApiResponse.success("OK", productService.getRecommendedProducts(id, limit)));
    }

    // SD-04.2. GET /api/v1/products
    @GetMapping
    public ResponseEntity<ApiResponse<PaginatedResponse<ProductResponse>>> filterProducts(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Long brandId,
            @RequestParam(required = false) Long silhouetteId,
            @RequestParam(required = false) Gender gender,
            @RequestParam(required = false) Boolean onSale,
            @RequestParam(required = false) Boolean inStockOnly,
            @RequestParam(required = false) String variantSize,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        // SD-04.3. filterProducts(params, pageable) / SD-04.7. 200 OK
        return ResponseEntity.ok(ApiResponse.success("OK",
                productService.filterProducts(categoryId, brandId, silhouetteId, gender, onSale, inStockOnly, variantSize, minPrice, maxPrice, search, page, size, sortBy, sortDirection)));
    }

    @GetMapping("/admin")
    @PreAuthorize("hasAnyAuthority('PAGE_PRODUCTS', 'PAGE_INVENTORY', 'PAGE_FORECAST', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<PaginatedResponse<ProductResponse>>> getAdminProducts(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) AdminProductStatus status,
            @RequestParam(required = false) Long brandId,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Long silhouetteId,
            @RequestParam(required = false) AdminProductStockStatus stockStatus,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDirection) {
        return ResponseEntity.ok(ApiResponse.success("OK",
                productService.filterProductsAdmin(
                        search, status, brandId, categoryId, silhouetteId, stockStatus,
                        minPrice, maxPrice, page, size, sortBy, sortDirection)));
    }

    // SD-13.2. POST /api/v1/products/admin
    @PostMapping(value = "/admin", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyAuthority('PAGE_PRODUCTS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<ProductDetailResponse>> createProduct(
            @Valid @RequestPart("data") CreateProductRequest request,
            @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        // SD-13.3. createProduct(request, images) / SD-13.11. 201 Created
        return ResponseEntity.ok(ApiResponse.success("Thêm sản phẩm thành công", productService.createProduct(request, images)));
    }

    // SD-13.14. PUT /api/v1/products/admin/{id}
    @PutMapping(value = "/admin/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyAuthority('PAGE_PRODUCTS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<ProductDetailResponse>> updateProduct(
            @PathVariable Long id,
            @Valid @RequestPart("data") UpdateProductRequest request,
            @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        // SD-13.15. updateProduct(id, request, images) / SD-13.23. 200 ProductDetailResponse
        return ResponseEntity.ok(ApiResponse.success("Cập nhật sản phẩm thành công", productService.updateProduct(id, request, images)));
    }

    // SD-13.26. PATCH /api/v1/products/admin/{id}/visibility
    @PatchMapping("/admin/{id}/visibility")
    @PreAuthorize("hasAnyAuthority('PAGE_PRODUCTS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<ProductDetailResponse>> updateProductVisibility(
            @PathVariable Long id,
            @RequestParam boolean isVisible) {
        // SD-13.27. updateProductVisibility(id, active) / SD-13.31. 200 ProductDetailResponse
        return ResponseEntity.ok(ApiResponse.success(
                isVisible ? "Đã hiển thị sản phẩm" : "Đã ẩn sản phẩm",
                productService.updateProductVisibility(id, isVisible)));
    }

    // SD-16.21. PATCH /api/v1/products/admin/{id}/discount
    @PatchMapping("/admin/{id}/discount")
    @PreAuthorize("hasAnyAuthority('PAGE_PRODUCTS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<ProductDetailResponse>> updateProductDiscount(
            @PathVariable Long id,
            @RequestParam BigDecimal discountPercent) {
        // SD-16.22. updateProductDiscount(id, percent) / SD-16.28. 200 OK
        return ResponseEntity.ok(ApiResponse.success(
                "Cập nhật giảm giá sản phẩm thành công",
                productService.updateProductDiscount(id, discountPercent)));
    }

    @GetMapping("/admin/filter-options")
    @PreAuthorize("hasAnyAuthority('PAGE_PRODUCTS', 'PAGE_INVENTORY', 'PAGE_FORECAST', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<AdminProductFilterOptionResponse>>> getAdminFilterOptions() {
        return ResponseEntity.ok(ApiResponse.success("OK", productService.getAdminFilterOptions()));
    }

    @DeleteMapping("/admin/{id}")
    @PreAuthorize("hasAnyAuthority('PAGE_PRODUCTS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<Void>> softDeleteProduct(@PathVariable Long id) {
        productService.softDeleteProduct(id);
        return ResponseEntity.ok(ApiResponse.success("Xóa sản phẩm thành công", null));
    }
}
