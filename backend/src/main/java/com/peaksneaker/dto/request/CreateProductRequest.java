package com.peaksneaker.dto.request;

import com.peaksneaker.enums.Gender;
import com.peaksneaker.enums.ProductType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;

/**
 * DTO nhan du lieu tao san pham moi tu client.
 */
@Data
public class CreateProductRequest {

    @NotBlank(message = "Tên sản phẩm không được để trống")
    private String name;

    private String description;

    private String attributes;

    @NotNull(message = "Giá sản phẩm không được để trống")
    @DecimalMin(value = "0", inclusive = false, message = "Giá sản phẩm phải lớn hơn 0")
    private BigDecimal basePrice;

    private BigDecimal discountPercent;

    private Long silhouetteId;

    private Long categoryId;

    private Gender gender;

    private ProductType productType;

    private Boolean isFeatured;
}
