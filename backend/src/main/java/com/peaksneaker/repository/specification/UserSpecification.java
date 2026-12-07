package com.peaksneaker.repository.specification;

import com.peaksneaker.entity.User;
import com.peaksneaker.enums.Role;
import org.springframework.data.jpa.domain.Specification;

import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

public class UserSpecification {

    public static Specification<User> filterUsers(String query, Boolean isActive, Role role, Instant startDate, Instant endDate) {
        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (query != null && !query.trim().isEmpty()) {
                String searchStr = "%" + query.trim().toLowerCase() + "%";
                Predicate nameMatch = cb.like(cb.lower(cb.concat(cb.concat(root.get("firstName"), " "), root.get("lastName"))), searchStr);
                Predicate emailMatch = cb.like(cb.lower(root.get("email")), searchStr);
                Predicate phoneMatch = cb.like(root.get("phone"), searchStr);
                predicates.add(cb.or(nameMatch, emailMatch, phoneMatch));
            }

            if (isActive != null) {
                predicates.add(cb.equal(root.get("isActive"), isActive));
            }

            if (role != null) {
                switch (role) {
                    case USER, ROLE_CUSTOMER -> predicates.add(root.get("role").in(Role.USER, Role.ROLE_CUSTOMER));
                    case SUPER_ADMIN, ROLE_SUPER_ADMIN -> predicates.add(root.get("role").in(Role.SUPER_ADMIN, Role.ROLE_SUPER_ADMIN));
                    case STAFF_MANAGER, ROLE_STAFF_MANAGER -> predicates.add(root.get("role").in(Role.STAFF_MANAGER, Role.ROLE_STAFF_MANAGER));
                    case WAREHOUSE, ROLE_WAREHOUSE -> predicates.add(root.get("role").in(Role.WAREHOUSE, Role.ROLE_WAREHOUSE));
                    case SALES, ROLE_SALES -> predicates.add(root.get("role").in(Role.SALES, Role.ROLE_SALES));
                    case SUPPORT, ROLE_SUPPORT -> predicates.add(root.get("role").in(Role.SUPPORT, Role.ROLE_SUPPORT));
                    case MARKETING, ROLE_MARKETING -> predicates.add(root.get("role").in(Role.MARKETING, Role.ROLE_MARKETING));
                    case ADMIN, ROLE_ADMIN -> predicates.add(root.get("role").in(Role.ADMIN, Role.ROLE_ADMIN));
                }
            }

            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), startDate));
            }

            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), endDate));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
