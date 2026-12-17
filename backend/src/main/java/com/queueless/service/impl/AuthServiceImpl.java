package com.queueless.service.impl;

import com.queueless.domain.entity.Role;
import com.queueless.domain.entity.ServiceCounter;
import com.queueless.domain.entity.User;
import com.queueless.domain.enums.RoleName;
import com.queueless.dto.request.BootstrapAdminRequest;
import com.queueless.dto.request.LoginRequest;
import com.queueless.dto.request.RegisterRequest;
import com.queueless.dto.request.UpdatePreferencesRequest;
import com.queueless.dto.response.AuthResponse;
import com.queueless.dto.response.SystemStatusDTO;
import com.queueless.dto.response.UserDTO;
import com.queueless.exception.ApiException;
import com.queueless.repository.RoleRepository;
import com.queueless.repository.ServiceCounterRepository;
import com.queueless.repository.UserRepository;
import com.queueless.security.JwtService;
import com.queueless.service.AuthService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Locale;

@Service
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final ServiceCounterRepository counterRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final boolean adminManagedByEnv;

    public AuthServiceImpl(
            UserRepository userRepository,
            RoleRepository roleRepository,
            ServiceCounterRepository counterRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            @Value("${app.admin.email:}") String adminEmail,
            @Value("${app.admin.password:}") String adminPassword
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.counterRepository = counterRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.adminManagedByEnv = adminEmail != null && !adminEmail.isBlank()
                && adminPassword != null && adminPassword.length() >= 8;
    }

    @Override
    @Transactional(readOnly = true)
    public SystemStatusDTO getSystemStatus() {
        long adminCount = userRepository.countByRoleNameAndCanLoginTrueAndActiveTrue(RoleName.ADMIN);
        return new SystemStatusDTO(
                adminCount > 0,
                adminManagedByEnv,
                LocalDate.now(ZoneOffset.UTC).toString()
        );
    }

    @Override
    @Transactional
    public synchronized AuthResponse bootstrapAdmin(BootstrapAdminRequest request) {
        if (adminManagedByEnv) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "ADMIN_ENV_MANAGED",
                    "Administrator account is managed via environment configuration."
            );
        }
        long existingAdmins = userRepository.countByRoleNameAndCanLoginTrueAndActiveTrue(RoleName.ADMIN);
        if (existingAdmins > 0) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "ADMIN_ALREADY_CLAIMED",
                    "An administrator account has already been initialized."
            );
        }

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_TAKEN", "An account with that email already exists.");
        }

        Role adminRole = roleRepository.findByName(RoleName.ADMIN)
                .orElseThrow(() -> new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "ROLE_MISSING", "ADMIN role not configured."));

        User admin = new User();
        admin.setRole(adminRole);
        admin.setFullName(request.fullName().trim());
        admin.setEmail(normalizedEmail);
        admin.setPasswordHash(passwordEncoder.encode(request.password()));
        admin.setCanLogin(true);
        admin.setActive(true);
        admin.setEmailNotificationsEnabled(true);
        admin = userRepository.save(admin);

        return new AuthResponse(jwtService.issueToken(admin), toUserDto(admin));
    }

    @Override
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "EMAIL_TAKEN",
                    "An account with that email address already exists."
            );
        }

        Role customerRole = roleRepository.findByName(RoleName.CUSTOMER)
                .orElseThrow(() -> new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "ROLE_MISSING", "CUSTOMER role not configured."));

        User user = new User();
        user.setRole(customerRole);
        user.setFullName(request.fullName().trim());
        user.setEmail(normalizedEmail);
        user.setPhone(request.phone() != null && !request.phone().isBlank() ? request.phone().trim() : null);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setCanLogin(true);
        user.setActive(true);
        user.setEmailNotificationsEnabled(true);
        user = userRepository.save(user);

        return new AuthResponse(jwtService.issueToken(user), toUserDto(user));
    }

    @Override
    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.UNAUTHORIZED,
                        "INVALID_CREDENTIALS",
                        "Invalid email address or password."
                ));

        if (!user.isCanLogin() || user.getPasswordHash() == null) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_CREDENTIALS",
                    "Invalid email address or password."
            );
        }
        if (!user.isActive()) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "ACCOUNT_DISABLED",
                    "Your account has been deactivated. Contact an administrator."
            );
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_CREDENTIALS",
                    "Invalid email address or password."
            );
        }

        return new AuthResponse(jwtService.issueToken(user), toUserDto(user));
    }

    @Override
    @Transactional(readOnly = true)
    public UserDTO getMe(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User account not found."));
        return toUserDto(user);
    }

    @Override
    @Transactional
    public UserDTO updatePreferences(Long userId, UpdatePreferencesRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User account not found."));
        user.setEmailNotificationsEnabled(Boolean.TRUE.equals(request.emailNotificationsEnabled()));
        user = userRepository.save(user);
        return toUserDto(user);
    }

    @Override
    @Transactional(readOnly = true)
    public UserDTO toUserDto(User user) {
        Long counterId = null;
        String counterCode = null;
        String counterName = null;
        String centreName = null;

        if (user.getRole().getName() == RoleName.STAFF) {
            ServiceCounter assigned = counterRepository.findByStaffUserIdWithDetails(user.getId()).orElse(null);
            if (assigned != null) {
                counterId = assigned.getId();
                counterCode = assigned.getCode();
                counterName = assigned.getName();
                centreName = assigned.getCentre().getName();
            }
        }

        return new UserDTO(
                user.getId(),
                user.getRole().getName(),
                user.getFullName(),
                user.getEmail(),
                user.getPhone(),
                user.isActive(),
                user.isEmailNotificationsEnabled(),
                counterId,
                counterCode,
                counterName,
                centreName,
                user.getCreatedAt()
        );
    }
}
