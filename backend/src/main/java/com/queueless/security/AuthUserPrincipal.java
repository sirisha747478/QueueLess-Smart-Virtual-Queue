package com.queueless.security;

import com.queueless.domain.entity.User;
import com.queueless.domain.enums.RoleName;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

public class AuthUserPrincipal implements UserDetails {

    private final Long id;
    private final RoleName role;
    private final String fullName;
    private final String email;
    private final String passwordHash;
    private final boolean active;
    private final boolean canLogin;

    public AuthUserPrincipal(User user) {
        this.id = user.getId();
        this.role = user.getRole().getName();
        this.fullName = user.getFullName();
        this.email = user.getEmail();
        this.passwordHash = user.getPasswordHash() == null ? "" : user.getPasswordHash();
        this.active = user.isActive();
        this.canLogin = user.isCanLogin();
    }

    public Long getId() {
        return id;
    }

    public RoleName getRole() {
        return role;
    }

    public String getFullName() {
        return fullName;
    }

    public String getEmail() {
        return email;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public String getPassword() {
        return passwordHash;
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
        return canLogin;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return active && canLogin;
    }
}
