package com.queueless.repository;

import com.queueless.domain.entity.User;
import com.queueless.domain.enums.RoleName;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    long countByRoleNameAndCanLoginTrueAndActiveTrue(RoleName roleName);

    @Query("SELECT u FROM User u JOIN FETCH u.role WHERE u.canLogin = true ORDER BY u.createdAt DESC")
    List<User> findAllLoginUsersOrderByCreatedAtDesc();
}
