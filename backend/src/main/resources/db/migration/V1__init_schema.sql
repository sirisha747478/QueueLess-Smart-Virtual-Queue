-- =============================================================================
-- QueueLess - Smart Virtual Queue Management System
-- PostgreSQL 15+ Production Schema (Flyway V1)
-- =============================================================================

CREATE TABLE roles (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(20) NOT NULL UNIQUE CHECK (name IN ('CUSTOMER', 'STAFF', 'ADMIN')),
    description VARCHAR(255) NOT NULL
);

CREATE TABLE users (
    id                          BIGSERIAL PRIMARY KEY,
    role_id                     BIGINT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    full_name                   VARCHAR(120) NOT NULL,
    email                       VARCHAR(180) NOT NULL UNIQUE,
    phone                       VARCHAR(32),
    password_hash               TEXT,
    can_login                   BOOLEAN NOT NULL DEFAULT TRUE,
    is_active                   BOOLEAN NOT NULL DEFAULT TRUE,
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE service_centres (
    id             BIGSERIAL PRIMARY KEY,
    code           VARCHAR(32) NOT NULL UNIQUE,
    name           VARCHAR(160) NOT NULL,
    category       VARCHAR(80) NOT NULL,
    address        VARCHAR(255) NOT NULL,
    city           VARCHAR(100) NOT NULL,
    opening_time   VARCHAR(10) NOT NULL,
    closing_time   VARCHAR(10) NOT NULL,
    priority_ratio INTEGER NOT NULL DEFAULT 2 CHECK (priority_ratio BETWEEN 1 AND 10),
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    image_url      TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE services (
    id                 BIGSERIAL PRIMARY KEY,
    centre_id          BIGINT NOT NULL REFERENCES service_centres(id) ON DELETE CASCADE,
    code               VARCHAR(48) NOT NULL UNIQUE,
    name               VARCHAR(140) NOT NULL,
    description        TEXT NOT NULL,
    prefix             VARCHAR(8) NOT NULL,
    avg_service_seconds INTEGER NOT NULL DEFAULT 360 CHECK (avg_service_seconds BETWEEN 60 AND 7200),
    max_daily_tokens   INTEGER NOT NULL DEFAULT 300 CHECK (max_daily_tokens BETWEEN 1 AND 5000),
    priority_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (centre_id, prefix)
);

CREATE TABLE counters (
    id               BIGSERIAL PRIMARY KEY,
    centre_id        BIGINT NOT NULL REFERENCES service_centres(id) ON DELETE CASCADE,
    service_id       BIGINT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    staff_user_id    BIGINT UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    code             VARCHAR(32) NOT NULL,
    name             VARCHAR(120) NOT NULL,
    status           VARCHAR(20) NOT NULL DEFAULT 'ONLINE' CHECK (status IN ('ONLINE', 'PAUSED', 'OFFLINE')),
    priority_streak  INTEGER NOT NULL DEFAULT 0 CHECK (priority_streak >= 0),
    current_token_id BIGINT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (centre_id, code)
);

CREATE TABLE queue_tokens (
    id                     BIGSERIAL PRIMARY KEY,
    centre_id              BIGINT NOT NULL REFERENCES service_centres(id) ON DELETE CASCADE,
    service_id             BIGINT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    user_id                BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    counter_id             BIGINT REFERENCES counters(id) ON DELETE SET NULL,
    operating_date         DATE NOT NULL,
    sequence_number        INTEGER NOT NULL CHECK (sequence_number >= 1),
    token_number           VARCHAR(24) NOT NULL,
    priority_level         VARCHAR(20) NOT NULL DEFAULT 'NORMAL' CHECK (priority_level IN ('NORMAL', 'PRIORITY', 'EMERGENCY')),
    priority_reason        TEXT,
    status                 VARCHAR(20) NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'CALLED', 'SERVING', 'SERVED', 'SKIPPED', 'CANCELLED')),
    recall_count           INTEGER NOT NULL DEFAULT 0 CHECK (recall_count >= 0),
    estimated_wait_seconds INTEGER NOT NULL DEFAULT 0 CHECK (estimated_wait_seconds >= 0),
    joined_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    called_at              TIMESTAMPTZ,
    completed_at           TIMESTAMPTZ,
    cancelled_at           TIMESTAMPTZ,
    UNIQUE (service_id, operating_date, sequence_number)
);

ALTER TABLE counters
    ADD CONSTRAINT fk_counters_current_token
    FOREIGN KEY (current_token_id) REFERENCES queue_tokens(id) ON DELETE SET NULL;

-- Partial unique index: a customer can hold only one active token per service per operating day
CREATE UNIQUE INDEX idx_unique_active_user_service
    ON queue_tokens (user_id, service_id, operating_date)
    WHERE status IN ('WAITING', 'CALLED', 'SERVING');

CREATE TABLE queue_events (
    id              BIGSERIAL PRIMARY KEY,
    token_id        BIGINT REFERENCES queue_tokens(id) ON DELETE CASCADE,
    counter_id      BIGINT REFERENCES counters(id) ON DELETE SET NULL,
    actor_user_id   BIGINT REFERENCES users(id) ON DELETE SET NULL,
    event_type      VARCHAR(48) NOT NULL,
    previous_status VARCHAR(24),
    new_status      VARCHAR(24),
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
    id         BIGSERIAL PRIMARY KEY,
    user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_id   BIGINT REFERENCES queue_tokens(id) ON DELETE CASCADE,
    type       VARCHAR(32) NOT NULL CHECK (type IN (
        'TOKEN_ISSUED',
        'TURN_APPROACHING',
        'TOKEN_CALLED',
        'TOKEN_RECALLED',
        'TOKEN_SKIPPED',
        'TOKEN_CANCELLED',
        'TOKEN_REASSIGNED'
    )),
    title      VARCHAR(160) NOT NULL,
    message    TEXT NOT NULL,
    channel    VARCHAR(20) NOT NULL DEFAULT 'IN_APP',
    is_read    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE service_history (
    id              BIGSERIAL PRIMARY KEY,
    token_id        BIGINT NOT NULL UNIQUE REFERENCES queue_tokens(id) ON DELETE CASCADE,
    centre_id       BIGINT NOT NULL REFERENCES service_centres(id) ON DELETE CASCADE,
    service_id      BIGINT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    counter_id      BIGINT REFERENCES counters(id) ON DELETE SET NULL,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    staff_user_id   BIGINT REFERENCES users(id) ON DELETE SET NULL,
    operating_date  DATE NOT NULL,
    token_number    VARCHAR(24) NOT NULL,
    priority_level  VARCHAR(20) NOT NULL CHECK (priority_level IN ('NORMAL', 'PRIORITY', 'EMERGENCY')),
    final_status    VARCHAR(20) NOT NULL CHECK (final_status IN ('SERVED', 'SKIPPED', 'CANCELLED')),
    wait_seconds    INTEGER NOT NULL DEFAULT 0 CHECK (wait_seconds >= 0),
    service_seconds INTEGER NOT NULL DEFAULT 0 CHECK (service_seconds >= 0),
    completed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX idx_tokens_service_date_status ON queue_tokens (service_id, operating_date, status);
CREATE INDEX idx_tokens_user_status ON queue_tokens (user_id, status);
CREATE INDEX idx_events_token_created ON queue_events (token_id, created_at DESC);
CREATE INDEX idx_notifications_user_read ON notifications (user_id, is_read, created_at DESC);
CREATE INDEX idx_history_date_service ON service_history (operating_date, service_id);
CREATE INDEX idx_history_centre_date ON service_history (centre_id, operating_date);
