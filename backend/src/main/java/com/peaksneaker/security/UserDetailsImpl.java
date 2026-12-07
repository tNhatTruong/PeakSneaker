package com.peaksneaker.security;

import com.peaksneaker.entity.User;
import com.peaksneaker.enums.Role;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Getter
@AllArgsConstructor
public class UserDetailsImpl implements UserDetails {

    private Long id;
    private String email;
    private String password;
    private Collection<? extends GrantedAuthority> authorities;
    private boolean isActive;

    public static final List<String> ALL_PAGE_PERMISSIONS = List.of(
            "PAGE_DASHBOARD",
            "PAGE_FORECAST",
            "PAGE_ORDERS",
            "PAGE_RETURNS",
            "PAGE_PRODUCTS",
            "PAGE_INVENTORY",
            "PAGE_BATCHES",
            "PAGE_CATEGORIES",
            "PAGE_BRANDS",
            "PAGE_CUSTOMERS",
            "PAGE_STAFF",
            "PAGE_VOUCHERS",
            "PAGE_AUDIT_LOGS"
    );

    public static UserDetailsImpl build(User user) {
        return build(user, List.of(), List.of());
    }

    public static UserDetailsImpl build(
            User user,
            Collection<String> grantedPermissions,
            Collection<String> revokedPermissions
    ) {
        String authorityName = user.getRole() != null ? user.getRole().getAuthorityName() : "ROLE_USER";
        Set<String> authNames = new LinkedHashSet<>();
        authNames.add(authorityName);
        if (authorityName.startsWith("ROLE_")) {
            authNames.add(authorityName.substring(5));
        }

        Role role = user.getRole();
        if (role == Role.ROLE_SUPER_ADMIN || role == Role.SUPER_ADMIN || role == Role.ROLE_ADMIN || role == Role.ADMIN) {
            if (role == Role.ROLE_SUPER_ADMIN || role == Role.SUPER_ADMIN) {
                authNames.addAll(List.of("ROLE_SUPER_ADMIN", "SUPER_ADMIN"));
            }
            authNames.addAll(List.of(
                    "ROLE_ADMIN", "ADMIN",
                    "ROLE_STAFF_MANAGER", "STAFF_MANAGER",
                    "ROLE_WAREHOUSE", "WAREHOUSE",
                    "ROLE_SALES", "SALES",
                    "ROLE_SUPPORT", "SUPPORT",
                    "ROLE_MARKETING", "MARKETING",
                    "ROLE_USER", "USER"
            ));
            authNames.addAll(ALL_PAGE_PERMISSIONS);
        } else if (role == Role.ROLE_STAFF_MANAGER || role == Role.STAFF_MANAGER) {
            authNames.addAll(List.of(
                    "ROLE_STAFF_MANAGER", "STAFF_MANAGER",
                    "ROLE_USER", "USER",
                    "PAGE_DASHBOARD", "PAGE_CUSTOMERS", "PAGE_STAFF", "PAGE_AUDIT_LOGS"
            ));
        } else if (role == Role.ROLE_WAREHOUSE || role == Role.WAREHOUSE) {
            authNames.addAll(List.of(
                    "ROLE_WAREHOUSE", "WAREHOUSE",
                    "ROLE_USER", "USER",
                    "PAGE_DASHBOARD", "PAGE_FORECAST", "PAGE_RETURNS",
                    "PAGE_PRODUCTS", "PAGE_INVENTORY", "PAGE_BATCHES"
            ));
        } else if (role == Role.ROLE_SALES || role == Role.SALES) {
            authNames.addAll(List.of(
                    "ROLE_SALES", "SALES",
                    "ROLE_USER", "USER",
                    "PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS",
                    "PAGE_PRODUCTS", "PAGE_CUSTOMERS", "PAGE_VOUCHERS"
            ));
        } else if (role == Role.ROLE_SUPPORT || role == Role.SUPPORT) {
            authNames.addAll(List.of(
                    "ROLE_SUPPORT", "SUPPORT",
                    "ROLE_USER", "USER",
                    "PAGE_DASHBOARD", "PAGE_ORDERS", "PAGE_RETURNS",
                    "PAGE_PRODUCTS", "PAGE_CUSTOMERS"
            ));
        } else if (role == Role.ROLE_MARKETING || role == Role.MARKETING) {
            authNames.addAll(List.of(
                    "ROLE_MARKETING", "MARKETING",
                    "ROLE_USER", "USER",
                    "PAGE_DASHBOARD", "PAGE_PRODUCTS", "PAGE_CATEGORIES",
                    "PAGE_BRANDS", "PAGE_VOUCHERS"
            ));
        }

        if (role != Role.ROLE_SUPER_ADMIN && role != Role.SUPER_ADMIN && role != Role.ROLE_ADMIN && role != Role.ADMIN) {
            if (grantedPermissions != null) {
                authNames.addAll(grantedPermissions);
            }
            if (revokedPermissions != null) {
                authNames.removeAll(revokedPermissions);
            }
        }

        List<GrantedAuthority> authorities = authNames.stream()
                .map(SimpleGrantedAuthority::new)
                .collect(Collectors.toList());

        return new UserDetailsImpl(
                user.getId(),
                user.getEmail(),
                user.getPasswordHash(),
                authorities,
                user.getIsActive()
        );
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return isActive;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return isActive;
    }
}
