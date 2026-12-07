package com.peaksneaker.controller.admin;

import com.peaksneaker.dto.request.SilhouetteRequest;
import com.peaksneaker.dto.response.ApiResponse;
import com.peaksneaker.dto.response.SilhouetteResponse;
import com.peaksneaker.service.SilhouetteService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/silhouettes")
@RequiredArgsConstructor
public class AdminSilhouetteController {

    private final SilhouetteService silhouetteService;

    @GetMapping("/brand/{brandId}")
    @PreAuthorize("hasAnyAuthority('PAGE_BRANDS', 'PAGE_PRODUCTS', 'PAGE_INVENTORY', 'PAGE_FORECAST', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<SilhouetteResponse>>> getSilhouettesByBrand(@PathVariable Long brandId) {
        List<SilhouetteResponse> silhouettes = silhouetteService.getSilhouettesByBrandId(brandId);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách dòng sản phẩm thành công", silhouettes));
    }

    @PostMapping(consumes = "multipart/form-data")
    @PreAuthorize("hasAnyAuthority('PAGE_BRANDS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<SilhouetteResponse>> createSilhouette(@Valid @ModelAttribute SilhouetteRequest request) {
        SilhouetteResponse silhouette = silhouetteService.createSilhouette(request);
        return ResponseEntity.ok(ApiResponse.success("Thêm mới dòng sản phẩm thành công", silhouette));
    }

    @PutMapping(value = "/{id}", consumes = "multipart/form-data")
    @PreAuthorize("hasAnyAuthority('PAGE_BRANDS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<SilhouetteResponse>> updateSilhouette(
            @PathVariable Long id,
            @Valid @ModelAttribute SilhouetteRequest request) {
        SilhouetteResponse silhouette = silhouetteService.updateSilhouette(id, request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật dòng sản phẩm thành công", silhouette));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('PAGE_BRANDS', 'ROLE_SUPER_ADMIN', 'SUPER_ADMIN', 'ROLE_ADMIN', 'ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteSilhouette(@PathVariable Long id) {
        silhouetteService.deleteSilhouette(id);
        return ResponseEntity.ok(ApiResponse.success("Xóa dòng sản phẩm thành công", null));
    }
}
