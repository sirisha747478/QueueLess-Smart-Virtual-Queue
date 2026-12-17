package com.queueless.repository;

import com.queueless.domain.entity.QueueEvent;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface QueueEventRepository extends JpaRepository<QueueEvent, Long> {

    @Query("SELECT qe FROM QueueEvent qe " +
            "LEFT JOIN FETCH qe.token t " +
            "LEFT JOIN FETCH t.service " +
            "LEFT JOIN FETCH t.centre " +
            "LEFT JOIN FETCH qe.counter c " +
            "LEFT JOIN FETCH c.service " +
            "LEFT JOIN FETCH c.centre " +
            "LEFT JOIN FETCH qe.actorUser au " +
            "LEFT JOIN FETCH au.role " +
            "WHERE (:eventType IS NULL OR qe.eventType = :eventType) " +
            "ORDER BY qe.createdAt DESC, qe.id DESC")
    List<QueueEvent> findRecentEvents(@Param("eventType") String eventType, Pageable pageable);
}
