package com.queueless.repository;

import com.queueless.domain.entity.ServiceHistory;
import com.queueless.domain.enums.TokenStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface ServiceHistoryRepository extends JpaRepository<ServiceHistory, Long> {

    @Query("SELECT sh FROM ServiceHistory sh JOIN FETCH sh.centre JOIN FETCH sh.service LEFT JOIN FETCH sh.counter JOIN FETCH sh.user LEFT JOIN FETCH sh.staffUser " +
            "WHERE sh.user.id = :userId ORDER BY sh.completedAt DESC")
    List<ServiceHistory> findByUserIdWithDetails(@Param("userId") Long userId, Pageable pageable);

    @Query("SELECT sh FROM ServiceHistory sh JOIN FETCH sh.centre JOIN FETCH sh.service LEFT JOIN FETCH sh.counter JOIN FETCH sh.user LEFT JOIN FETCH sh.staffUser " +
            "WHERE sh.counter.id = :counterId AND sh.operatingDate = :operatingDate ORDER BY sh.completedAt DESC")
    List<ServiceHistory> findByCounterIdAndOperatingDateWithDetails(
            @Param("counterId") Long counterId, @Param("operatingDate") LocalDate operatingDate, Pageable pageable);

    @Query("SELECT sh.serviceSeconds FROM ServiceHistory sh WHERE sh.service.id = :serviceId AND sh.finalStatus = :status AND sh.serviceSeconds > 0 ORDER BY sh.completedAt DESC")
    List<Integer> findRecentServiceDurations(
            @Param("serviceId") Long serviceId, @Param("status") TokenStatus status, Pageable pageable);

    @Query("SELECT sh FROM ServiceHistory sh JOIN FETCH sh.centre JOIN FETCH sh.service LEFT JOIN FETCH sh.counter " +
            "WHERE sh.operatingDate >= :startDate AND sh.operatingDate <= :endDate ORDER BY sh.completedAt DESC")
    List<ServiceHistory> findByOperatingDateBetweenWithDetails(
            @Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    long countByCounterIdAndOperatingDateAndFinalStatus(Long counterId, LocalDate operatingDate, TokenStatus finalStatus);

    long countByCentreIdAndOperatingDateAndFinalStatus(Long centreId, LocalDate operatingDate, TokenStatus finalStatus);
}
