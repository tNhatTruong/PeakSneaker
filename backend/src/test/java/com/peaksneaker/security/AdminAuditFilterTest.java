package com.peaksneaker.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.peaksneaker.entity.AdminAuditLog;
import com.peaksneaker.service.AdminAuditLogService;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class AdminAuditFilterTest {

    private AdminAuditLogService adminAuditLogService;
    private AdminAuditFilter filter;

    @BeforeEach
    void setUp() {
        adminAuditLogService = mock(AdminAuditLogService.class);
        filter = new AdminAuditFilter(adminAuditLogService, new ObjectMapper());

        UserDetailsImpl principal = new UserDetailsImpl(
                1L,
                "admin@peaksneaker.com",
                "hashed",
                List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN")),
                true
        );
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void recordsSuccessfulStaffCreationAndRedactsPassword() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/admin/staff");
        request.setContentType("application/json");
        request.setContent("{\"fullName\":\"Nguyễn Văn A\",\"email\":\"a@peaksneaker.com\",\"password\":\"Secret123!@#\",\"role\":\"ROLE_SALES\"}"
                .getBytes(StandardCharsets.UTF_8));
        request.addHeader("User-Agent", "JUnit-Test-Browser");
        request.setRemoteAddr("127.0.0.1");

        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> {
            req.getInputStream().readAllBytes();
            res.setContentType("application/json;charset=UTF-8");
            ((jakarta.servlet.http.HttpServletResponse) res).setStatus(201);
            res.getWriter().write("{\"status\":\"success\",\"message\":\"Đã tạo nhân viên\",\"data\":{\"id\":99,\"email\":\"a@peaksneaker.com\",\"role\":\"ROLE_SALES\"}}");
        };

        filter.doFilter(request, response, chain);

        ArgumentCaptor<AdminAuditLog> captor = ArgumentCaptor.forClass(AdminAuditLog.class);
        verify(adminAuditLogService).recordInNewTransaction(captor.capture());

        AdminAuditLog saved = captor.getValue();
        assertThat(saved.getActorId()).isEqualTo(1L);
        assertThat(saved.getActorEmail()).isEqualTo("admin@peaksneaker.com");
        assertThat(saved.getModule()).isEqualTo("STAFF");
        assertThat(saved.getAction()).isEqualTo("CREATE");
        assertThat(saved.getStatus()).isEqualTo("SUCCESS");
        assertThat(saved.getHttpStatus()).isEqualTo(201);
        assertThat(saved.getDetails()).contains("\"password\":\"***\"");
        assertThat(saved.getDetails()).doesNotContain("Secret123!@#");
        assertThat(saved.getIpAddress()).isEqualTo("127.0.0.1");
    }

    @Test
    void recordsFailedAdminMutationWithErrorMessage() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("PATCH", "/api/v1/admin/orders/404/status");
        request.setContentType("application/json");
        request.setContent("{\"status\":\"CANCELLED\",\"note\":\"Hủy đơn lỗi\"}".getBytes(StandardCharsets.UTF_8));

        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> {
            req.getInputStream().readAllBytes();
            ((jakarta.servlet.http.HttpServletResponse) res).setStatus(400);
            res.setContentType("application/json;charset=UTF-8");
            res.getWriter().write("{\"status\":\"error\",\"message\":\"Không thể chuyển trạng thái đơn hàng đã hoàn tất\",\"data\":null}");
        };

        filter.doFilter(request, response, chain);

        ArgumentCaptor<AdminAuditLog> captor = ArgumentCaptor.forClass(AdminAuditLog.class);
        verify(adminAuditLogService).recordInNewTransaction(captor.capture());

        AdminAuditLog saved = captor.getValue();
        assertThat(saved.getModule()).isEqualTo("ORDER");
        assertThat(saved.getStatus()).isEqualTo("FAILED");
        assertThat(saved.getHttpStatus()).isEqualTo(400);
        assertThat(saved.getErrorMessage()).isEqualTo("Không thể chuyển trạng thái đơn hàng đã hoàn tất");
    }

    @Test
    void skipsGetRequestsAndPublicVoucherCheck() throws Exception {
        MockHttpServletRequest getReq = new MockHttpServletRequest("GET", "/api/v1/admin/orders");
        MockHttpServletRequest checkVoucherReq = new MockHttpServletRequest("POST", "/api/v1/vouchers/check");
        MockHttpServletRequest searchVoucherReq = new MockHttpServletRequest("POST", "/api/v1/vouchers");

        filter.doFilter(getReq, new MockHttpServletResponse(), (req, res) -> {});
        filter.doFilter(checkVoucherReq, new MockHttpServletResponse(), (req, res) -> {});
        filter.doFilter(searchVoucherReq, new MockHttpServletResponse(), (req, res) -> {});

        verify(adminAuditLogService, never()).recordInNewTransaction(any());
    }
}
