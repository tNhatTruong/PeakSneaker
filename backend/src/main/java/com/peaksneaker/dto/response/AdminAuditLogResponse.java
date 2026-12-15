package com.peaksneaker.dto.response;

import com.peaksneaker.entity.AdminAuditLog;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminAuditLogResponse {

    private static final DateTimeFormatter VI_DATE_TIME =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    private Long id;
    private Long actorId;
    private String actorEmail;
    private String actorName;
    private String actorRole;
    private String module;
    private String action;
    private String actionLabel;
    private String targetType;
    private String targetId;
    private String targetLabel;
    private String status;
    private Integer httpStatus;
    private String summary;
    private String details;
    private String errorMessage;
    private String httpMethod;
    private String requestPath;
    private String ipAddress;
    private String userAgent;
    private Integer durationMs;
    private Instant createdAt;
    private String formattedCreatedAt;

    public static AdminAuditLogResponse fromEntity(AdminAuditLog entity) {
        return AdminAuditLogResponse.builder()
                .id(entity.getId())
                .actorId(entity.getActorId())
                .actorEmail(entity.getActorEmail())
                .actorName(entity.getActorName())
                .actorRole(entity.getActorRole())
                .module(entity.getModule())
                .action(entity.getAction())
                .actionLabel(entity.getActionLabel())
                .targetType(entity.getTargetType())
                .targetId(entity.getTargetId())
                .targetLabel(entity.getTargetLabel())
                .status(entity.getStatus())
                .httpStatus(entity.getHttpStatus())
                .summary(entity.getSummary())
                .details(entity.getDetails())
                .errorMessage(entity.getErrorMessage())
                .httpMethod(entity.getHttpMethod())
                .requestPath(entity.getRequestPath())
                .ipAddress(entity.getIpAddress())
                .userAgent(entity.getUserAgent())
                .durationMs(entity.getDurationMs())
                .createdAt(entity.getCreatedAt())
                .formattedCreatedAt(entity.getCreatedAt() != null ? VI_DATE_TIME.format(entity.getCreatedAt()) : null)
                .build();
    }
}
