package com.peaksneaker.service;

import com.peaksneaker.dto.response.ReviewResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class DatabaseSeedIntegrityIntegrationTest {

    @Autowired
    private List<JpaRepository<?, ?>> allRepositories;

    @Autowired
    private ContactService contactService;

    @Autowired
    private ReviewService reviewService;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void everyJpaRepositoryHydratesAllSeedRowsWithoutEnumOrJsonDeserializationError() {
        assertFalse(allRepositories.isEmpty());
        for (JpaRepository<?, ?> repository : allRepositories) {
            List<?> rows = repository.findAll();
            assertNotNull(rows, "Repository returned null: " + repository.getClass().getName());
        }
    }

    @Test
    void adminContactsAndAdminReviewsEndpointsLoadAllPagesCleanly() {
        var contactsPage = contactService.getAllContacts(PageRequest.of(0, 50, Sort.by(Sort.Direction.DESC, "createdAt")));
        assertNotNull(contactsPage);
        assertFalse(contactsPage.getContent().isEmpty());

        var reviewsPage = reviewService.getAdminReviews(null, 0, 50);
        assertNotNull(reviewsPage);
        assertFalse(reviewsPage.getContent().isEmpty());
    }

    @Test
    void supportStaffCanReplyToReviewButOnlySuperAdminCanHideOrRestoreReview() {
        var reviewsPage = reviewService.getAdminReviews(null, 0, 5);
        Long targetReviewId = reviewsPage.getContent().get(0).getId();

        // 1. Nhân viên CSKH (có PAGE_CUSTOMERS) được phép trả lời đánh giá nhưng bị chặn khi cố ẩn đánh giá
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "support@peaksneaker.com",
                        null,
                        List.of(
                                new SimpleGrantedAuthority("ROLE_SUPPORT"),
                                new SimpleGrantedAuthority("SUPPORT"),
                                new SimpleGrantedAuthority("PAGE_CUSTOMERS")
                        )
                )
        );

        ReviewResponse replied = reviewService.replyToReview(
                targetReviewId,
                "PeakSneaker cảm ơn quý khách đã chia sẻ cảm nhận!",
                null
        );
        assertEquals("PeakSneaker cảm ơn quý khách đã chia sẻ cảm nhận!", replied.getAdminReply());
        assertNotNull(replied.getRepliedAt());

        assertThrows(
                AccessDeniedException.class,
                () -> reviewService.updateReviewStatusAdmin(targetReviewId, "HIDDEN"),
                "Regular staff must NOT be allowed to hide customer reviews"
        );

        // 2. Super Admin / Dev được phép ẩn và khôi phục hiển thị đánh giá
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "admin@peaksneaker.com",
                        null,
                        List.of(
                                new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"),
                                new SimpleGrantedAuthority("SUPER_ADMIN")
                        )
                )
        );

        ReviewResponse hidden = reviewService.updateReviewStatusAdmin(targetReviewId, "HIDDEN");
        assertEquals("HIDDEN", hidden.getStatus());

        ReviewResponse restored = reviewService.updateReviewStatusAdmin(targetReviewId, "APPROVED");
        assertEquals("APPROVED", restored.getStatus());
    }
}
