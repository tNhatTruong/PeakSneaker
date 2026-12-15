package com.peaksneaker.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.peaksneaker.entity.AdminAuditLog;
import com.peaksneaker.service.AdminAuditLogService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;
import org.springframework.web.util.ContentCachingResponseWrapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Bộ lọc tự động ghi nhận toàn bộ thao tác thay đổi dữ liệu (POST/PUT/PATCH/DELETE)
 * của Quản trị viên và Nhân viên trên tất cả các phân hệ quản trị vào bảng admin_audit_logs.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AdminAuditFilter extends OncePerRequestFilter {

    private static final Set<String> MUTATING_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");
    private static final Pattern SENSITIVE_KEY_PATTERN =
            Pattern.compile("(?i).*(password|secret|token|apikey|authorization|credential).*");
    private static final Pattern NUMERIC_SEGMENT = Pattern.compile("/(\\d+)(?=/|$)");

    private final AdminAuditLogService adminAuditLogService;
    private final ObjectMapper objectMapper;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String method = request.getMethod();
        if (method == null || !MUTATING_METHODS.contains(method.toUpperCase(Locale.ROOT))) {
            return true;
        }
        String path = normalizePath(request.getRequestURI());
        if (path.equals("/api/v1/vouchers/check") || (path.equals("/api/v1/vouchers") && "POST".equalsIgnoreCase(method))) {
            return true;
        }
        return !(path.startsWith("/api/v1/admin/")
                || path.startsWith("/api/v1/products/admin")
                || path.startsWith("/api/v1/reviews/admin")
                || path.startsWith("/api/v1/vouchers/"));
    }

    // SD-19.3. doFilterInternal(request, response)
    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        long startNanos = System.nanoTime();
        boolean isMultipart = request.getContentType() != null
                && request.getContentType().toLowerCase(Locale.ROOT).startsWith("multipart/");

        HttpServletRequest requestToUse = isMultipart ? request : new ContentCachingRequestWrapper(request, 64 * 1024);
        ContentCachingResponseWrapper responseWrapper = new ContentCachingResponseWrapper(response);

        // Chụp thông tin xác thực trước khi xử lý
        ActorSnapshot actorBefore = resolveActor();
        Throwable uncaught = null;

        try {
            filterChain.doFilter(requestToUse, responseWrapper);
        } catch (Throwable ex) {
            uncaught = ex;
            throw ex;
        } finally {
            int durationMs = (int) Math.min(Integer.MAX_VALUE, (System.nanoTime() - startNanos) / 1_000_000L);
            ActorSnapshot actor = actorBefore != null ? actorBefore : resolveActor();
            int httpStatus = uncaught != null ? HttpServletResponse.SC_INTERNAL_SERVER_ERROR : responseWrapper.getStatus();

            byte[] responseBytes = responseWrapper.getContentAsByteArray();
            // SD-19.14. 200 StaffResponse
            responseWrapper.copyBodyToResponse();

            try {
                persistAuditEntry(requestToUse, isMultipart, actor, httpStatus, responseBytes, uncaught, durationMs);
            } catch (Exception auditEx) {
                log.warn("Lỗi ghi nhận nhật ký hoạt động quản trị cho {} {}: {}",
                        request.getMethod(), request.getRequestURI(), auditEx.getMessage());
            }
        }
    }

    private void persistAuditEntry(
            HttpServletRequest request,
            boolean isMultipart,
            ActorSnapshot actor,
            int httpStatus,
            byte[] responseBytes,
            Throwable uncaught,
            int durationMs
    ) {
        String method = request.getMethod().toUpperCase(Locale.ROOT);
        String path = normalizePath(request.getRequestURI());
        RouteDescriptor descriptor = describeRoute(method, path);

        JsonNode requestJson = extractRequestJson(request, isMultipart);
        JsonNode responseJson = parseJsonSafely(responseBytes);

        boolean success = uncaught == null && httpStatus >= 200 && httpStatus < 400;
        String status = success ? "SUCCESS" : "FAILED";

        String apiMessage = extractText(responseJson, "message");
        String errorMessage = null;
        if (!success) {
            if (apiMessage != null && !apiMessage.isBlank()) {
                errorMessage = apiMessage;
            } else if (uncaught != null && uncaught.getMessage() != null) {
                errorMessage = uncaught.getMessage();
            } else {
                errorMessage = "Yêu cầu thất bại (HTTP " + httpStatus + ")";
            }
        }

        JsonNode responseData = responseJson != null ? responseJson.get("data") : null;
        String targetId = resolveTargetId(path, requestJson, responseData);
        String targetLabel = resolveTargetLabel(descriptor, targetId, requestJson, responseData);
        String actionLabel = refineActionLabel(descriptor, requestJson, request.getParameterMap());

        String summary = buildSummary(actionLabel, targetLabel, apiMessage, success, errorMessage);
        String detailsJson = buildDetailsJson(request, requestJson, responseData);

        String actorEmail = actor != null && actor.email != null ? actor.email : "Chưa xác thực";
        Long actorId = actor != null ? actor.id : null;

        String ipAddress = resolveClientIp(request);
        String userAgent = truncate(request.getHeader("User-Agent"), 300);

        AdminAuditLog entry = AdminAuditLog.builder()
                .actorId(actorId)
                .actorEmail(actorEmail)
                .module(descriptor.module)
                .action(descriptor.action)
                .actionLabel(truncate(actionLabel, 200))
                .targetType(descriptor.targetType)
                .targetId(truncate(targetId, 100))
                .targetLabel(truncate(targetLabel, 255))
                .status(status)
                .httpStatus(httpStatus)
                .summary(summary)
                .details(detailsJson)
                .errorMessage(errorMessage)
                .httpMethod(method)
                .requestPath(truncate(buildFullPath(path, request.getQueryString()), 300))
                .ipAddress(truncate(ipAddress, 64))
                .userAgent(userAgent)
                .durationMs(durationMs)
                .createdAt(Instant.now())
                .build();

        // SD-19.10. recordInNewTransaction(log)
        adminAuditLogService.recordInNewTransaction(entry);
    }

    private JsonNode extractRequestJson(HttpServletRequest request, boolean isMultipart) {
        if (!isMultipart && request instanceof ContentCachingRequestWrapper wrapper) {
            byte[] body = wrapper.getContentAsByteArray();
            if (body.length > 0) {
                JsonNode parsed = parseJsonSafely(body);
                if (parsed != null) {
                    return sanitizeJson(parsed);
                }
            }
        }
        Map<String, String[]> params = request.getParameterMap();
        if (params != null && !params.isEmpty()) {
            ObjectNode obj = objectMapper.createObjectNode();
            for (Map.Entry<String, String[]> entry : params.entrySet()) {
                String key = entry.getKey();
                if (SENSITIVE_KEY_PATTERN.matcher(key).matches()) {
                    obj.put(key, "***");
                } else {
                    String[] vals = entry.getValue();
                    if (vals != null && vals.length == 1) {
                        obj.put(key, truncate(vals[0], 500));
                    } else if (vals != null && vals.length > 1) {
                        ArrayNode arr = obj.putArray(key);
                        for (String v : vals) {
                            arr.add(truncate(v, 300));
                        }
                    }
                }
            }
            return obj;
        }
        return null;
    }

    private String buildDetailsJson(HttpServletRequest request, JsonNode requestJson, JsonNode responseData) {
        try {
            ObjectNode root = objectMapper.createObjectNode();

            Map<String, String[]> params = request.getParameterMap();
            if (params != null && !params.isEmpty()) {
                ObjectNode queryNode = objectMapper.createObjectNode();
                for (Map.Entry<String, String[]> entry : params.entrySet()) {
                    String key = entry.getKey();
                    if (SENSITIVE_KEY_PATTERN.matcher(key).matches()) {
                        queryNode.put(key, "***");
                    } else if (entry.getValue() != null && entry.getValue().length > 0) {
                        queryNode.put(key, truncate(String.join(", ", entry.getValue()), 400));
                    }
                }
                if (!queryNode.isEmpty()) {
                    root.set("params", queryNode);
                }
            }

            if (requestJson != null && !requestJson.isEmpty()) {
                root.set("request", requestJson);
            }

            if (responseData != null && responseData.isObject()) {
                ObjectNode snapshot = extractResponseSnapshot(responseData);
                if (!snapshot.isEmpty()) {
                    root.set("result", snapshot);
                }
            }

            if (root.isEmpty()) {
                return null;
            }
            return objectMapper.writeValueAsString(root);
        } catch (Exception ex) {
            return null;
        }
    }

    private ObjectNode extractResponseSnapshot(JsonNode data) {
        ObjectNode out = objectMapper.createObjectNode();
        String[] interestingKeys = {
                "id", "code", "orderCode", "batchCode", "sku", "name", "fullName", "email",
                "role", "status", "paymentStatus", "isActive", "isDeleted", "isQuarantined",
                "stock", "quantity", "quantityImported", "quantityRemaining", "safetyStockThreshold",
                "discountType", "discountValue", "discountPercent", "poNumber", "invoiceNumber",
                "supplierName", "ghnOrderCode", "refundAmount", "adminReply"
        };
        for (String key : interestingKeys) {
            if (data.has(key) && !data.get(key).isNull()) {
                JsonNode val = data.get(key);
                if (val.isValueNode()) {
                    out.set(key, val);
                }
            }
        }
        return out;
    }

    // SD-19.9. maskSensitiveFields()
    private JsonNode sanitizeJson(JsonNode node) {
        if (node == null) return null;
        if (node.isObject()) {
            ObjectNode copy = objectMapper.createObjectNode();
            Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
            while (fields.hasNext()) {
                Map.Entry<String, JsonNode> field = fields.next();
                if (SENSITIVE_KEY_PATTERN.matcher(field.getKey()).matches()) {
                    copy.put(field.getKey(), "***");
                } else {
                    copy.set(field.getKey(), sanitizeJson(field.getValue()));
                }
            }
            return copy;
        }
        if (node.isArray()) {
            ArrayNode copy = objectMapper.createArrayNode();
            int limit = Math.min(node.size(), 25);
            for (int i = 0; i < limit; i++) {
                copy.add(sanitizeJson(node.get(i)));
            }
            return copy;
        }
        if (node.isTextual() && node.asText().length() > 600) {
            return objectMapper.getNodeFactory().textNode(node.asText().substring(0, 600) + "...");
        }
        return node;
    }

    private JsonNode parseJsonSafely(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return null;
        try {
            String raw = new String(bytes, StandardCharsets.UTF_8).trim();
            if (!raw.startsWith("{") && !raw.startsWith("[")) return null;
            return objectMapper.readTree(raw);
        } catch (Exception ignored) {
            return null;
        }
    }

    private String resolveTargetId(String path, JsonNode requestJson, JsonNode responseData) {
        String idFromRes = extractText(responseData, "orderCode");
        if (idFromRes == null) idFromRes = extractText(responseData, "batchCode");
        if (idFromRes == null) idFromRes = extractText(responseData, "code");
        if (idFromRes == null) idFromRes = extractText(responseData, "sku");
        if (idFromRes == null) idFromRes = extractText(responseData, "id");
        if (idFromRes != null && !idFromRes.isBlank()) return idFromRes;

        Matcher matcher = NUMERIC_SEGMENT.matcher(path);
        String lastNumber = null;
        while (matcher.find()) {
            lastNumber = matcher.group(1);
        }
        if (lastNumber != null) return lastNumber;

        String idFromReq = extractText(requestJson, "batchCode");
        if (idFromReq == null) idFromReq = extractText(requestJson, "code");
        if (idFromReq == null) idFromReq = extractText(requestJson, "sku");
        if (idFromReq == null) idFromReq = extractText(requestJson, "variantId");
        return idFromReq;
    }

    private String resolveTargetLabel(RouteDescriptor desc, String targetId, JsonNode requestJson, JsonNode responseData) {
        String label = firstNonBlank(
                extractText(responseData, "orderCode"),
                extractText(responseData, "batchCode"),
                extractText(responseData, "sku"),
                extractText(responseData, "code"),
                extractText(responseData, "fullName"),
                extractText(responseData, "email"),
                extractText(responseData, "name"),
                extractText(requestJson, "batchCode"),
                extractText(requestJson, "code"),
                extractText(requestJson, "sku"),
                extractText(requestJson, "fullName"),
                extractText(requestJson, "email"),
                extractText(requestJson, "name")
        );

        if (label != null) {
            String secondary = firstNonBlank(
                    extractText(responseData, "productName"),
                    extractText(responseData, "name"),
                    extractText(responseData, "email")
            );
            if (secondary != null && !secondary.equalsIgnoreCase(label)) {
                return label + " — " + secondary;
            }
            return label;
        }
        if (targetId != null && !targetId.isBlank()) {
            return desc.targetTypeVi + " #" + targetId;
        }
        return desc.targetTypeVi;
    }

    private String refineActionLabel(RouteDescriptor desc, JsonNode requestJson, Map<String, String[]> params) {
        if ("INVENTORY".equals(desc.module) && "TRANSACTION".equals(desc.action)) {
            String type = extractText(requestJson, "type");
            if ("IMPORT".equalsIgnoreCase(type)) return "Nhập lô hàng vào kho";
            if ("EXPORT".equalsIgnoreCase(type)) return "Xuất hủy / Điều chỉnh giảm tồn kho";
        }
        if ("BATCH".equals(desc.module) && "QUARANTINE".equals(desc.action)) {
            String q = getParam(params, "quarantine");
            if ("false".equalsIgnoreCase(q)) return "Giải phóng phong tỏa lô hàng";
            if ("true".equalsIgnoreCase(q)) return "Phong tỏa lô hàng";
        }
        if ("CUSTOMER".equals(desc.module) && "UPDATE_STATUS".equals(desc.action)) {
            String active = firstNonBlank(getParam(params, "isActive"), extractText(requestJson, "isActive"));
            if ("false".equalsIgnoreCase(active)) return "Khóa tài khoản khách hàng";
            if ("true".equalsIgnoreCase(active)) return "Mở khóa tài khoản khách hàng";
        }
        if ("STAFF".equals(desc.module) && "UPDATE_STATUS".equals(desc.action)) {
            String st = firstNonBlank(extractText(requestJson, "status"), getParam(params, "status"));
            if ("SUSPENDED".equalsIgnoreCase(st)) return "Tạm khóa tài khoản nhân viên";
            if ("TERMINATED".equalsIgnoreCase(st)) return "Đánh dấu nhân viên đã nghỉ";
            if ("ACTIVE".equalsIgnoreCase(st)) return "Kích hoạt lại tài khoản nhân viên";
        }
        if ("SUPPORT".equals(desc.module) && "CONTACT_STATUS".equals(desc.action)) {
            String st = firstNonBlank(extractText(requestJson, "status"), getParam(params, "status"));
            if ("CLOSED".equalsIgnoreCase(st)) return "Đánh dấu liên hệ là Spam";
            if ("PENDING".equalsIgnoreCase(st)) return "Khôi phục liên hệ về Chờ phản hồi";
        }
        return desc.defaultLabel;
    }

    private String buildSummary(String actionLabel, String targetLabel, String apiMessage, boolean success, String errorMessage) {
        if (!success) {
            return actionLabel + (targetLabel != null ? " (" + targetLabel + ")" : "") + " thất bại: " + errorMessage;
        }
        if (apiMessage != null && !apiMessage.isBlank() && !"OK".equalsIgnoreCase(apiMessage) && !"Success".equalsIgnoreCase(apiMessage)) {
            return apiMessage;
        }
        return actionLabel + (targetLabel != null ? ": " + targetLabel : "");
    }

    private RouteDescriptor describeRoute(String method, String path) {
        // 1. Đơn hàng
        if (path.startsWith("/api/v1/admin/orders")) {
            if (path.endsWith("/status")) {
                return new RouteDescriptor("ORDER", "UPDATE_STATUS", "Cập nhật trạng thái đơn hàng", "ORDER", "Đơn hàng");
            }
            if (path.endsWith("/shipment")) {
                return new RouteDescriptor("ORDER", "CREATE_SHIPMENT", "Tạo vận đơn Giao Hàng Nhanh", "ORDER", "Đơn hàng");
            }
            if ("POST".equals(method)) {
                return new RouteDescriptor("ORDER", "CREATE", "Tạo đơn hàng tại quầy", "ORDER", "Đơn hàng");
            }
            return new RouteDescriptor("ORDER", method, "Cập nhật đơn hàng", "ORDER", "Đơn hàng");
        }

        // 2. Đổi trả hàng
        if (path.startsWith("/api/v1/admin/returns")) {
            return new RouteDescriptor("RETURN", "UPDATE_STATUS", "Xử lý yêu cầu đổi trả hàng", "RETURN", "Yêu cầu đổi trả");
        }

        // 3. Sản phẩm & Biến thể
        if (path.startsWith("/api/v1/products/admin")) {
            if (path.endsWith("/visibility")) {
                return new RouteDescriptor("PRODUCT", "TOGGLE_VISIBILITY", "Đổi trạng thái hiển thị sản phẩm", "PRODUCT", "Sản phẩm");
            }
            if (path.endsWith("/discount")) {
                return new RouteDescriptor("PRODUCT", "UPDATE_DISCOUNT", "Cập nhật mức giảm giá sản phẩm", "PRODUCT", "Sản phẩm");
            }
            if ("POST".equals(method)) {
                return new RouteDescriptor("PRODUCT", "CREATE", "Tạo sản phẩm mới", "PRODUCT", "Sản phẩm");
            }
            if ("PUT".equals(method)) {
                return new RouteDescriptor("PRODUCT", "UPDATE", "Cập nhật thông tin sản phẩm", "PRODUCT", "Sản phẩm");
            }
            if ("DELETE".equals(method)) {
                return new RouteDescriptor("PRODUCT", "DELETE", "Ẩn / Xóa sản phẩm", "PRODUCT", "Sản phẩm");
            }
        }
        if (path.startsWith("/api/v1/admin/products/") && path.endsWith("/variants")) {
            return new RouteDescriptor("PRODUCT", "CREATE_VARIANT", "Thêm biến thể sản phẩm", "VARIANT", "Biến thể");
        }

        // 4. Tồn kho
        if (path.startsWith("/api/v1/admin/inventory")) {
            if (path.endsWith("/threshold")) {
                return new RouteDescriptor("INVENTORY", "UPDATE_THRESHOLD", "Cập nhật định mức cảnh báo tồn kho", "VARIANT", "Biến thể");
            }
            if (path.endsWith("/transactions")) {
                return new RouteDescriptor("INVENTORY", "TRANSACTION", "Thực hiện giao dịch kho", "VARIANT", "Biến thể");
            }
            return new RouteDescriptor("INVENTORY", method, "Thao tác tồn kho", "VARIANT", "Biến thể");
        }

        // 5. Lô hàng
        if (path.startsWith("/api/v1/admin/batches")) {
            if (path.endsWith("/quarantine")) {
                return new RouteDescriptor("BATCH", "QUARANTINE", "Thay đổi trạng thái phong tỏa lô hàng", "BATCH", "Lô hàng");
            }
            if (path.endsWith("/forecast/sync")) {
                return new RouteDescriptor("BATCH", "SYNC_FORECAST", "Đồng bộ dữ liệu dự báo tồn kho", "FORECAST", "Dự báo tồn kho");
            }
            if ("POST".equals(method)) {
                return new RouteDescriptor("BATCH", "CREATE", "Tạo lô hàng nhập mới", "BATCH", "Lô hàng");
            }
            if ("PATCH".equals(method) || "PUT".equals(method)) {
                return new RouteDescriptor("BATCH", "UPDATE_DOCUMENT", "Cập nhật chứng từ lô hàng", "BATCH", "Lô hàng");
            }
        }

        // 6. Danh mục, Thương hiệu & Dòng sản phẩm
        if (path.startsWith("/api/v1/admin/categories")) {
            if (path.endsWith("/visibility")) return new RouteDescriptor("CATALOG", "TOGGLE_CATEGORY", "Ẩn / Hiển thị danh mục", "CATEGORY", "Danh mục");
            if ("POST".equals(method)) return new RouteDescriptor("CATALOG", "CREATE_CATEGORY", "Thêm danh mục mới", "CATEGORY", "Danh mục");
            if ("PUT".equals(method)) return new RouteDescriptor("CATALOG", "UPDATE_CATEGORY", "Cập nhật danh mục", "CATEGORY", "Danh mục");
            if ("DELETE".equals(method)) return new RouteDescriptor("CATALOG", "DELETE_CATEGORY", "Xóa danh mục", "CATEGORY", "Danh mục");
        }
        if (path.startsWith("/api/v1/admin/brands")) {
            if (path.endsWith("/visibility")) return new RouteDescriptor("CATALOG", "TOGGLE_BRAND", "Ẩn / Hiển thị thương hiệu", "BRAND", "Thương hiệu");
            if ("POST".equals(method)) return new RouteDescriptor("CATALOG", "CREATE_BRAND", "Thêm thương hiệu mới", "BRAND", "Thương hiệu");
            if ("PUT".equals(method)) return new RouteDescriptor("CATALOG", "UPDATE_BRAND", "Cập nhật thương hiệu", "BRAND", "Thương hiệu");
            if ("DELETE".equals(method)) return new RouteDescriptor("CATALOG", "DELETE_BRAND", "Xóa thương hiệu", "BRAND", "Thương hiệu");
        }
        if (path.startsWith("/api/v1/admin/silhouettes")) {
            if ("POST".equals(method)) return new RouteDescriptor("CATALOG", "CREATE_SILHOUETTE", "Thêm dòng sản phẩm mới", "SILHOUETTE", "Dòng sản phẩm");
            if ("PUT".equals(method)) return new RouteDescriptor("CATALOG", "UPDATE_SILHOUETTE", "Cập nhật dòng sản phẩm", "SILHOUETTE", "Dòng sản phẩm");
            if ("DELETE".equals(method)) return new RouteDescriptor("CATALOG", "DELETE_SILHOUETTE", "Xóa dòng sản phẩm", "SILHOUETTE", "Dòng sản phẩm");
        }

        // 7. Khuyến mãi
        if (path.startsWith("/api/v1/vouchers/")) {
            if ("POST".equals(method)) return new RouteDescriptor("VOUCHER", "CREATE", "Tạo chương trình khuyến mãi", "VOUCHER", "Khuyến mãi");
            if ("PUT".equals(method)) return new RouteDescriptor("VOUCHER", "UPDATE", "Cập nhật chương trình khuyến mãi", "VOUCHER", "Khuyến mãi");
            if ("DELETE".equals(method)) return new RouteDescriptor("VOUCHER", "DELETE", "Xóa chương trình khuyến mãi", "VOUCHER", "Khuyến mãi");
        }

        // 8. Khách hàng
        if (path.startsWith("/api/v1/admin/users")) {
            if (path.endsWith("/status")) return new RouteDescriptor("CUSTOMER", "UPDATE_STATUS", "Thay đổi trạng thái tài khoản khách hàng", "CUSTOMER", "Khách hàng");
            if (path.endsWith("/role")) return new RouteDescriptor("CUSTOMER", "UPDATE_ROLE", "Cập nhật vai trò người dùng", "CUSTOMER", "Tài khoản");
            return new RouteDescriptor("CUSTOMER", "UPDATE", "Cập nhật thông tin khách hàng", "CUSTOMER", "Khách hàng");
        }

        // 9. CSKH (Liên hệ & Đánh giá)
        if (path.startsWith("/api/v1/admin/contacts")) {
            if (path.endsWith("/reply")) return new RouteDescriptor("SUPPORT", "CONTACT_REPLY", "Gửi phản hồi liên hệ hỗ trợ", "CONTACT", "Liên hệ hỗ trợ");
            if (path.endsWith("/status")) return new RouteDescriptor("SUPPORT", "CONTACT_STATUS", "Cập nhật trạng thái liên hệ hỗ trợ", "CONTACT", "Liên hệ hỗ trợ");
        }
        if (path.startsWith("/api/v1/reviews/admin")) {
            if (path.endsWith("/reply")) return new RouteDescriptor("SUPPORT", "REVIEW_REPLY", "Phản hồi đánh giá khách hàng", "REVIEW", "Đánh giá");
            if (path.endsWith("/status")) return new RouteDescriptor("SUPPORT", "REVIEW_STATUS", "Ẩn / Hiển thị đánh giá khách hàng", "REVIEW", "Đánh giá");
        }

        // 10. Nhân sự & Phân quyền
        if (path.startsWith("/api/v1/admin/staff")) {
            if (path.endsWith("/role")) return new RouteDescriptor("STAFF", "UPDATE_ROLE", "Thay đổi vai trò nhân viên", "STAFF", "Nhân viên");
            if (path.endsWith("/permissions")) return new RouteDescriptor("STAFF", "UPDATE_PERMISSIONS", "Cập nhật quyền truy cập trang nhân viên", "STAFF", "Nhân viên");
            if (path.endsWith("/status")) return new RouteDescriptor("STAFF", "UPDATE_STATUS", "Thay đổi trạng thái tài khoản nhân viên", "STAFF", "Nhân viên");
            if ("POST".equals(method)) return new RouteDescriptor("STAFF", "CREATE", "Tạo tài khoản nhân viên mới", "STAFF", "Nhân viên");
            if ("PUT".equals(method)) return new RouteDescriptor("STAFF", "UPDATE", "Cập nhật hồ sơ nhân viên", "STAFF", "Nhân viên");
        }

        return new RouteDescriptor("SYSTEM", method, "Thao tác quản trị (" + method + ")", "SYSTEM", "Hệ thống");
    }

    private ActorSnapshot resolveActor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) return null;
        Object principal = auth.getPrincipal();
        if (principal instanceof UserDetailsImpl userDetails) {
            return new ActorSnapshot(userDetails.getId(), userDetails.getEmail());
        }
        String name = auth.getName();
        if (name != null && !"anonymousUser".equalsIgnoreCase(name)) {
            return new ActorSnapshot(null, name);
        }
        return null;
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String ip = request.getRemoteAddr();
        if ("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip)) {
            return "127.0.0.1";
        }
        return ip;
    }

    private String normalizePath(String uri) {
        if (uri == null) return "";
        if (uri.length() > 1 && uri.endsWith("/")) {
            return uri.substring(0, uri.length() - 1);
        }
        return uri;
    }

    private String buildFullPath(String path, String queryString) {
        if (queryString == null || queryString.isBlank()) return path;
        return path + "?" + queryString;
    }

    private String extractText(JsonNode node, String field) {
        if (node == null || !node.isObject() || !node.has(field)) return null;
        JsonNode val = node.get(field);
        if (val == null || val.isNull() || !val.isValueNode()) return null;
        String text = val.asText();
        return text != null && !text.isBlank() ? text : null;
    }

    private String getParam(Map<String, String[]> params, String key) {
        if (params == null || !params.containsKey(key)) return null;
        String[] values = params.get(key);
        return values != null && values.length > 0 ? values[0] : null;
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) return v;
        }
        return null;
    }

    private String truncate(String value, int maxLen) {
        if (value == null) return null;
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }

    private record ActorSnapshot(Long id, String email) {}

    private record RouteDescriptor(
            String module,
            String action,
            String defaultLabel,
            String targetType,
            String targetTypeVi
    ) {}
}
