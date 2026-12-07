package com.peaksneaker.service.impl;

import com.peaksneaker.dto.request.CategoryRequest;
import com.peaksneaker.dto.response.CategoryResponse;
import com.peaksneaker.entity.Category;
import com.peaksneaker.exception.BadRequestException;
import com.peaksneaker.exception.ResourceNotFoundException;
import com.peaksneaker.repository.CategoryRepository;
import com.peaksneaker.repository.ProductRepository;
import com.peaksneaker.service.CategoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CategoryServiceImpl implements CategoryService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;

    @Override
    @Transactional(readOnly = true)
    public List<CategoryResponse> getAllCategories() {
        List<Category> categories = categoryRepository.findAllByIsActiveTrue();
        java.util.Map<Long, Long> countsByCategoryId = getActiveProductCountsMap();
        return categories.stream()
                .map(c -> CategoryResponse.fromEntity(c, countsByCategoryId.getOrDefault(c.getId(), 0L)))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<CategoryResponse> getAllCategoriesForAdmin() {
        List<Category> categories = categoryRepository.findAll();
        java.util.Map<Long, Long> countsByCategoryId = getActiveProductCountsMap();
        return categories.stream()
                .map(c -> CategoryResponse.fromEntity(c, countsByCategoryId.getOrDefault(c.getId(), 0L)))
                .collect(Collectors.toList());
    }

    private java.util.Map<Long, Long> getActiveProductCountsMap() {
        java.util.Map<Long, Long> map = new java.util.HashMap<>();
        List<Object[]> rows = productRepository.countActiveProductsGroupByCategory();
        if (rows != null) {
            for (Object[] row : rows) {
                if (row != null && row.length >= 2 && row[0] instanceof Number id && row[1] instanceof Number cnt) {
                    map.put(id.longValue(), cnt.longValue());
                }
            }
        }
        return map;
    }

    @Override
    @Transactional
    public CategoryResponse createCategory(CategoryRequest request) {
        if (categoryRepository.existsByName(request.getName())) {
            throw new BadRequestException("Tên danh mục đã tồn tại");
        }

        Category category = new Category();
        category.setName(request.getName());
        category.setSlug(generateSlug(request.getName()));
        category.setDescription(request.getDescription());

        if (request.getParentId() != null) {
            Category parent = categoryRepository.findById(request.getParentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Danh mục cha", "id", request.getParentId()));
            category.setParent(parent);
        }

        return toResponse(categoryRepository.save(category));
    }

    @Override
    @Transactional
    public CategoryResponse updateVisibility(Long id, boolean isActive) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Danh mục", "id", id));
        category.setIsActive(isActive);
        return toResponse(categoryRepository.save(category));
    }

    @Override
    @Transactional
    public CategoryResponse updateCategory(Long id, CategoryRequest request) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Danh mục", "id", id));

        if (!category.getName().equals(request.getName()) && categoryRepository.existsByName(request.getName())) {
            throw new BadRequestException("Tên danh mục đã tồn tại");
        }

        category.setName(request.getName());
        category.setSlug(generateSlug(request.getName()));
        category.setDescription(request.getDescription());

        if (request.getParentId() != null) {
            if (request.getParentId().equals(id)) {
                throw new BadRequestException("Danh mục không thể chọn chính nó làm danh mục cha");
            }
            Category parent = categoryRepository.findById(request.getParentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Danh mục cha", "id", request.getParentId()));
            Category cursor = parent.getParent();
            while (cursor != null) {
                if (cursor.getId().equals(id)) {
                    throw new BadRequestException("Không thể chọn danh mục con làm danh mục cha (vòng lặp phân cấp)");
                }
                cursor = cursor.getParent();
            }
            category.changeParent(parent);
        } else {
            category.setParent(null);
        }

        return toResponse(categoryRepository.save(category));
    }

    @Override
    @Transactional
    public void deleteCategory(Long id) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Danh mục", "id", id));
        
        if (category.getChildren() != null && !category.getChildren().isEmpty()) {
            throw new BadRequestException("Không thể xóa danh mục đang có danh mục con");
        }
        long productCount = productRepository.countByCategoryId(id);
        if (productCount > 0) {
            throw new BadRequestException("Không thể xóa danh mục đang gắn với " + productCount + " sản phẩm. Vui lòng ẩn danh mục thay vì xóa.");
        }
        
        categoryRepository.delete(category);
    }

    private CategoryResponse toResponse(Category category) {
        long activeCount = category.getId() != null
                ? productRepository.countByCategoryIdAndIsDeletedFalse(category.getId())
                : 0L;
        return CategoryResponse.fromEntity(category, activeCount);
    }

    private String generateSlug(String name) {
        if (name == null) return "";
        String normalized = Normalizer.normalize(name, Normalizer.Form.NFD);
        String slug = Pattern.compile("\\p{InCombiningDiacriticalMarks}+").matcher(normalized).replaceAll("");
        return slug.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    }
}
