package com.queueless.repository;

import com.queueless.domain.entity.ServiceCentre;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ServiceCentreRepository extends JpaRepository<ServiceCentre, Long> {

    Optional<ServiceCentre> findByCodeIgnoreCase(String code);

    List<ServiceCentre> findByActiveTrueOrderByNameAsc();

    List<ServiceCentre> findAllByOrderByNameAsc();
}
