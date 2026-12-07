package com.peaksneaker.repository;

import com.peaksneaker.entity.Category;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findByParentIsNull();

    List<Category> findByParent(Category parent);

    @EntityGraph(attributePaths = "parent")
    List<Category> findAllByIsActiveTrue();

    @Override
    @EntityGraph(attributePaths = "parent")
    List<Category> findAll();

    Optional<Category> findBySlug(String slug);

    boolean existsBySlug(String slug);

    boolean existsByName(String name);
}
