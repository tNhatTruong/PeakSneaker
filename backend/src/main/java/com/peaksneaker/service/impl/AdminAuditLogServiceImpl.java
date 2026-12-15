package com.peaksneaker.service.impl;

import com.peaksneaker.dto.response.AdminAuditLogResponse;
import com.peaksneaker.dto.response.AdminAuditLogSummaryResponse;
import com.peaksneaker.dto.response.PaginatedResponse;
import com.peaksneaker.entity.AdminAuditLog;
import com.peaksneaker.entity.User;
import com.peaksneaker.repository.AdminAuditLogRepository;
import com.peaksneaker.repository.UserRepository;
import com.peaksneaker.service.AdminAuditLogService;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminAuditLogServiceImpl implements AdminAuditLogService {

    private final AdminAuditLogRepository adminAuditLogRepository;
    private final UserRepository userRepository;

    // SD-19.10. recordInNewTransaction(log)
    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordInNewTransaction(AdminAuditLog entry) {
        try {
            if (entry == null) return;
            if (entry.getActorId() != null && (entry.getActorName() == null || entry.getActorRole() == null)) {
                userRepository.findById(entry.getActorId()).ifPresent(user -> enrichActor(entry, user));
            } else if (entry.getActorEmail() != null && !entry.getActorEmail().isBlank()
                    && (entry.getActorName() == null || entry.getActorRole() == null)) {
                userRepository.findByEmail(entry.getActorEmail()).ifPresent(user -> enrichActor(entry, user));
            }
            // SD-19.11. save(adminAuditLog) / SD-19.12. savedLog / SD-19.13. void
            adminAuditLogRepository.save(entry);
        } catch (Exception ex) {
            log.warn("Không thể ghi nhật ký hoạt động quản trị: {}", ex.getMessage());
        }
    }

    private void enrichActor(AdminAuditLog entry, User user) {
        if (entry.getActorId() == null) {
            entry.setActorId(user.getId());
        }
        if (entry.getActorName() == null || entry.getActorName().isBlank()) {
            entry.setActorName(user.getFullname());
        }
        if (entry.getActorRole() == null || entry.getActorRole().isBlank()) {
            entry.setActorRole(user.getRole() != null ? user.getRole().name() : null);
        }
    }

    // SD-19.18. getLogs(filter, pageable)
    @Override
    @Transactional(readOnly = true)
    public PaginatedResponse<AdminAuditLogResponse> getLogs(
            String search,
            String module,
            String actorEmail,
            String status,
            Instant startDate,
            Instant endDate,
            int page,
            int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt", "id"));

        Specification<AdminAuditLog> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (module != null && !module.isBlank() && !"ALL".equalsIgnoreCase(module)) {
                predicates.add(cb.equal(cb.upper(root.get("module")), module.trim().toUpperCase(Locale.ROOT)));
            }
            if (actorEmail != null && !actorEmail.isBlank() && !"ALL".equalsIgnoreCase(actorEmail)) {
                predicates.add(cb.equal(cb.lower(root.get("actorEmail")), actorEmail.trim().toLowerCase(Locale.ROOT)));
            }
            if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
                predicates.add(cb.equal(cb.upper(root.get("status")), status.trim().toUpperCase(Locale.ROOT)));
            }
            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), startDate));
            }
            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), endDate));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("actionLabel")), pattern),
                        cb.like(cb.lower(root.get("targetLabel")), pattern),
                        cb.like(cb.lower(root.get("targetId")), pattern),
                        cb.like(cb.lower(root.get("summary")), pattern),
                        cb.like(cb.lower(root.get("actorEmail")), pattern),
                        cb.like(cb.lower(root.get("actorName")), pattern),
                        cb.like(cb.lower(root.get("requestPath")), pattern),
                        cb.like(cb.lower(root.get("ipAddress")), pattern),
                        cb.like(cb.lower(root.get("errorMessage")), pattern)
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        // SD-19.19. findAll(spec, pageable) / SD-19.20. Page
        Page<AdminAuditLogResponse> resultPage = adminAuditLogRepository.findAll(spec, pageable)
                .map(AdminAuditLogResponse::fromEntity);
        // SD-19.21. PaginatedResponse
        return PaginatedResponse.from(resultPage);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminAuditLogSummaryResponse getSummary() {
        long total = adminAuditLogRepository.count();
        long success = adminAuditLogRepository.countByStatus("SUCCESS");
        long failed = adminAuditLogRepository.countByStatus("FAILED");

        Map<String, Long> moduleCounts = new LinkedHashMap<>();
        for (Object[] row : adminAuditLogRepository.countGroupedByModule()) {
            if (row[0] instanceof String mod && row[1] instanceof Number cnt) {
                moduleCounts.put(mod, cnt.longValue());
            }
        }
        List<String> actors = adminAuditLogRepository.findDistinctActorEmails();

        return AdminAuditLogSummaryResponse.builder()
                .totalCount(total)
                .successCount(success)
                .failedCount(failed)
                .moduleCounts(moduleCounts)
                .actors(actors)
                .build();
    }
}
