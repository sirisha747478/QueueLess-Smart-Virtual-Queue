package com.queueless.config;

import com.queueless.domain.entity.Role;
import com.queueless.domain.entity.User;
import com.queueless.domain.enums.RoleName;
import com.queueless.repository.RoleRepository;
import com.queueless.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Component
public class AdminBootstrapRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapRunner.class);

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;

    public AdminBootstrapRunner(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.admin.email:}") String adminEmail,
            @Value("${app.admin.password:}") String adminPassword
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail == null ? "" : adminEmail.trim().toLowerCase(Locale.ROOT);
        this.adminPassword = adminPassword == null ? "" : adminPassword;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (adminEmail.isEmpty() || adminPassword.length() < 8) {
            return;
        }
        Role adminRole = roleRepository.findByName(RoleName.ADMIN).orElse(null);
        if (adminRole == null) {
            return;
        }

        User existing = userRepository.findByEmailIgnoreCase(adminEmail).orElse(null);
        String encoded = passwordEncoder.encode(adminPassword);
        if (existing == null) {
            User admin = new User();
            admin.setRole(adminRole);
            admin.setFullName("System Administrator");
            admin.setEmail(adminEmail);
            admin.setPasswordHash(encoded);
            admin.setCanLogin(true);
            admin.setActive(true);
            admin.setEmailNotificationsEnabled(true);
            userRepository.save(admin);
            log.info("Provisioned environment-managed administrator account for {}", adminEmail);
        } else {
            existing.setRole(adminRole);
            existing.setPasswordHash(encoded);
            existing.setCanLogin(true);
            existing.setActive(true);
            userRepository.save(existing);
            log.info("Synchronized environment-managed administrator credentials for {}", adminEmail);
        }
    }
}
