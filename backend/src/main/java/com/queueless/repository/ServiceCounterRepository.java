package com.queueless.repository;

import com.queueless.domain.entity.ServiceCounter;
import com.queueless.domain.enums.CounterStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ServiceCounterRepository extends JpaRepository<ServiceCounter, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM ServiceCounter c WHERE c.id = :id")
    Optional<ServiceCounter> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM ServiceCounter c WHERE c.staffUser.id = :staffUserId")
    Optional<ServiceCounter> findByStaffUserIdForUpdate(@Param("staffUserId") Long staffUserId);

    @Query("SELECT c FROM ServiceCounter c LEFT JOIN FETCH c.centre LEFT JOIN FETCH c.service LEFT JOIN FETCH c.staffUser LEFT JOIN FETCH c.currentToken WHERE c.staffUser.id = :staffUserId")
    Optional<ServiceCounter> findByStaffUserIdWithDetails(@Param("staffUserId") Long staffUserId);

    Optional<ServiceCounter> findByStaffUserId(Long staffUserId);

    @Query("SELECT c FROM ServiceCounter c JOIN FETCH c.centre JOIN FETCH c.service LEFT JOIN FETCH c.staffUser LEFT JOIN FETCH c.currentToken ORDER BY c.centre.name ASC, c.code ASC")
    List<ServiceCounter> findAllWithDetailsOrderByCentreAndCode();

    List<ServiceCounter> findByServiceIdOrderByCodeAsc(Long serviceId);

    List<ServiceCounter> findByCentreIdOrderByCodeAsc(Long centreId);

    long countByServiceIdAndStatus(Long serviceId, CounterStatus status);

    boolean existsByCentreIdAndCodeIgnoreCase(Long centreId, String code);

    List<ServiceCounter> findByServiceIdAndIdNotAndStatusAndCurrentTokenIsNullOrderByCodeAsc(
            Long serviceId, Long id, CounterStatus status);
}
