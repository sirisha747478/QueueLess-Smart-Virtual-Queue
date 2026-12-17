package com.queueless.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "services")
public class ServiceCategory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "centre_id", nullable = false)
    private ServiceCentre centre;

    @Column(name = "code", nullable = false, unique = true, length = 48)
    private String code;

    @Column(name = "name", nullable = false, length = 140)
    private String name;

    @Column(name = "description", nullable = false)
    private String description;

    @Column(name = "prefix", nullable = false, length = 8)
    private String prefix;

    @Column(name = "avg_service_seconds", nullable = false)
    private int avgServiceSeconds = 360;

    @Column(name = "max_daily_tokens", nullable = false)
    private int maxDailyTokens = 300;

    @Column(name = "priority_enabled", nullable = false)
    private boolean priorityEnabled = true;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public ServiceCentre getCentre() {
        return centre;
    }

    public void setCentre(ServiceCentre centre) {
        this.centre = centre;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getPrefix() {
        return prefix;
    }

    public void setPrefix(String prefix) {
        this.prefix = prefix;
    }

    public int getAvgServiceSeconds() {
        return avgServiceSeconds;
    }

    public void setAvgServiceSeconds(int avgServiceSeconds) {
        this.avgServiceSeconds = avgServiceSeconds;
    }

    public int getMaxDailyTokens() {
        return maxDailyTokens;
    }

    public void setMaxDailyTokens(int maxDailyTokens) {
        this.maxDailyTokens = maxDailyTokens;
    }

    public boolean isPriorityEnabled() {
        return priorityEnabled;
    }

    public void setPriorityEnabled(boolean priorityEnabled) {
        this.priorityEnabled = priorityEnabled;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
