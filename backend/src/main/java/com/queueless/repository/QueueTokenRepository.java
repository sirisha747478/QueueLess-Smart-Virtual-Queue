package com.queueless.repository;

import com.queueless.domain.entity.QueueToken;
import com.queueless.domain.enums.TokenStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface QueueTokenRepository extends JpaRepository<QueueToken, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT qt FROM QueueToken qt WHERE qt.id = :id")
    Optional<QueueToken> findByIdForUpdate(@Param("id") Long id);

    @Query("SELECT qt FROM QueueToken qt JOIN FETCH qt.centre JOIN FETCH qt.service JOIN FETCH qt.user LEFT JOIN FETCH qt.counter WHERE qt.id = :id")
    Optional<QueueToken> findByIdWithDetails(@Param("id") Long id);

    Optional<QueueToken> findFirstByUserIdAndServiceIdAndOperatingDateAndStatusIn(
            Long userId, Long serviceId, LocalDate operatingDate, Collection<TokenStatus> statuses);

    long countByServiceIdAndOperatingDate(Long serviceId, LocalDate operatingDate);

    long countByServiceIdAndOperatingDateAndStatus(Long serviceId, LocalDate operatingDate, TokenStatus status);

    @Query("SELECT COALESCE(MAX(qt.sequenceNumber), 0) FROM QueueToken qt WHERE qt.service.id = :serviceId AND qt.operatingDate = :operatingDate")
    int findMaxSequenceNumber(@Param("serviceId") Long serviceId, @Param("operatingDate") LocalDate operatingDate);

    @Query("SELECT qt FROM QueueToken qt JOIN FETCH qt.user JOIN FETCH qt.service JOIN FETCH qt.centre LEFT JOIN FETCH qt.counter " +
            "WHERE qt.service.id = :serviceId AND qt.operatingDate = :operatingDate AND qt.status = :status " +
            "ORDER BY qt.joinedAt ASC, qt.sequenceNumber ASC")
    List<QueueToken> findWaitingByServiceAndDate(
            @Param("serviceId") Long serviceId,
            @Param("operatingDate") LocalDate operatingDate,
            @Param("status") TokenStatus status);

    @Query("SELECT qt FROM QueueToken qt JOIN FETCH qt.centre JOIN FETCH qt.service JOIN FETCH qt.user LEFT JOIN FETCH qt.counter " +
            "WHERE qt.user.id = :userId AND qt.status IN :statuses ORDER BY qt.joinedAt DESC")
    List<QueueToken> findByUserIdAndStatusInWithDetails(
            @Param("userId") Long userId, @Param("statuses") Collection<TokenStatus> statuses);

    @Query("SELECT qt FROM QueueToken qt JOIN FETCH qt.centre JOIN FETCH qt.service JOIN FETCH qt.user LEFT JOIN FETCH qt.counter " +
            "WHERE qt.operatingDate = :operatingDate AND qt.status IN :statuses")
    List<QueueToken> findByOperatingDateAndStatusInWithDetails(
            @Param("operatingDate") LocalDate operatingDate, @Param("statuses") Collection<TokenStatus> statuses);

    @Query("SELECT qt FROM QueueToken qt JOIN FETCH qt.centre JOIN FETCH qt.service JOIN FETCH qt.user LEFT JOIN FETCH qt.counter " +
            "ORDER BY qt.joinedAt DESC")
    List<QueueToken> findRecentWithDetails(Pageable pageable);

    Optional<QueueToken> findFirstByServiceIdAndOperatingDateAndStatusInOrderByCalledAtDesc(
            Long serviceId, LocalDate operatingDate, Collection<TokenStatus> statuses);
}
