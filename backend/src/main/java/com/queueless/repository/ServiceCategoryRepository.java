package com.queueless.repository;

import com.queueless.domain.entity.ServiceCategory;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ServiceCategoryRepository extends JpaRepository<ServiceCategory, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM ServiceCategory s JOIN FETCH s.centre WHERE s.id = :id")
    Optional<ServiceCategory> findByIdForUpdate(@Param("id") Long id);

    @Query("SELECT s FROM ServiceCategory s JOIN FETCH s.centre WHERE s.id = :id")
    Optional<ServiceCategory> findByIdWithCentre(@Param("id") Long id);

    List<ServiceCategory> findByCentreIdOrderByNameAsc(Long centreId);

    List<ServiceCategory> findByCentreIdAndActiveTrueOrderByNameAsc(Long centreId);

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByCentreIdAndPrefixIgnoreCase(Long centreId, String prefix);

    boolean existsByCodeIgnoreCaseAndIdNot(String code, Long id);

    boolean existsByCentreIdAndPrefixIgnoreCaseAndIdNot(Long centreId, String prefix, Long id);
}
