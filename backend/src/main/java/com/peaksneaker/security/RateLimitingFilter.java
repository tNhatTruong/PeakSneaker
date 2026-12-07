package com.peaksneaker.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class RateLimitingFilter extends OncePerRequestFilter {

    private static final long WINDOW_SECONDS = 60L;
    private static final int MAX_BUCKETS = 20_000;

    @Value("${app.rate-limit.enabled:true}")
    private boolean enabled;

    @Value("${app.rate-limit.auth-login-per-minute:10}")
    private int authLoginLimit;

    @Value("${app.rate-limit.auth-sensitive-per-minute:15}")
    private int authSensitiveLimit;

    @Value("${app.rate-limit.contact-per-minute:10}")
    private int contactLimit;

    private final Map<String, WindowBucket> buckets = new ConcurrentHashMap<>();

    private static final class WindowBucket {
        final long windowStartEpochSecond;
        final AtomicInteger counter = new AtomicInteger(0);

        WindowBucket(long windowStartEpochSecond) {
            this.windowStartEpochSecond = windowStartEpochSecond;
        }
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!enabled || !HttpMethod.POST.matches(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String uri = request.getRequestURI();
        int limit = resolveLimit(uri);
        if (limit <= 0) {
            filterChain.doFilter(request, response);
            return;
        }

        long nowSec = Instant.now().getEpochSecond();
        if (buckets.size() >= MAX_BUCKETS) {
            buckets.entrySet().removeIf(entry -> nowSec - entry.getValue().windowStartEpochSecond >= WINDOW_SECONDS);
            if (buckets.size() >= MAX_BUCKETS) {
                buckets.clear();
            }
        }

        String clientIp = extractClientIp(request);
        String bucketKey = clientIp + "|" + uri;
        WindowBucket bucket = buckets.compute(bucketKey, (key, existing) -> {
            if (existing == null || nowSec - existing.windowStartEpochSecond >= WINDOW_SECONDS) {
                return new WindowBucket(nowSec);
            }
            return existing;
        });

        int currentCount = bucket.counter.incrementAndGet();
        response.setHeader("X-RateLimit-Limit", String.valueOf(limit));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(Math.max(0, limit - currentCount)));
        if (currentCount > limit) {
            long retryAfter = Math.max(1L, WINDOW_SECONDS - (nowSec - bucket.windowStartEpochSecond));
            response.setStatus(429);
            response.setHeader("Retry-After", String.valueOf(retryAfter));
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write(
                    "{\"status\":\"error\",\"message\":\"Bạn đã gửi quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau "
                            + retryAfter + " giây.\",\"data\":null}"
            );
            return;
        }

        filterChain.doFilter(request, response);
    }

    private int resolveLimit(String uri) {
        if (uri == null) {
            return -1;
        }
        if (uri.endsWith("/api/v1/auth/login") || uri.endsWith("/api/v1/auth/google")) {
            return authLoginLimit;
        }
        if (uri.endsWith("/api/v1/auth/register")
                || uri.endsWith("/api/v1/auth/resend-otp")
                || uri.endsWith("/api/v1/auth/forgot-password")
                || uri.endsWith("/api/v1/auth/reset-password")) {
            return authSensitiveLimit;
        }
        if (uri.endsWith("/api/v1/contacts")) {
            return contactLimit;
        }
        return -1;
    }

    private String extractClientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        String remoteAddr = request.getRemoteAddr();
        return remoteAddr != null && !remoteAddr.isBlank() ? remoteAddr : "unknown";
    }
}
