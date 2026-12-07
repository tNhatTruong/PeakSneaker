package com.peaksneaker.dto.response;

import com.peaksneaker.enums.Role;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LoginResponse {
    private String token;
    private Long userId;
    private String fullName;
    private String avatarUrl;
    private Role role;
    private Boolean hasPassword;
    private java.util.List<String> permissions;
}
