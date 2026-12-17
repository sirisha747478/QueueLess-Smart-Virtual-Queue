-- =============================================================================
-- QueueLess - Initial Roles, Centres, Services, Counters & Operational Seed (Flyway V2)
-- Note: Seeded walk-in/roster accounts have can_login = FALSE and password_hash = NULL.
-- Real login accounts are created via /api/auth/register, /api/auth/bootstrap-admin,
-- /api/admin/users/staff, or ADMIN_EMAIL / ADMIN_PASSWORD environment variables.
-- =============================================================================

INSERT INTO roles (name, description) VALUES
    ('CUSTOMER', 'Remote queue customer who joins queues and tracks digital tokens'),
    ('STAFF', 'Service counter staff managing live queue progression'),
    ('ADMIN', 'Administrator managing centres, services, counters, staff, and analytics');

-- 20 non-login walk-in customer profiles for live initial boards & historical telemetry
INSERT INTO users (role_id, full_name, email, phone, password_hash, can_login, is_active, email_notifications_enabled)
SELECT r.id, v.full_name, v.email, v.phone, NULL, FALSE, TRUE, TRUE
FROM roles r
CROSS JOIN (VALUES
    ('Aarav Mehta', 'walkin.aarav@queueless.local', '+1-555-0101'),
    ('Neha Kapoor', 'walkin.neha@queueless.local', '+1-555-0102'),
    ('Rohan Verma', 'walkin.rohan@queueless.local', '+1-555-0103'),
    ('Priya Nair', 'walkin.priya@queueless.local', '+1-555-0104'),
    ('Daniel Kim', 'walkin.daniel@queueless.local', '+1-555-0105'),
    ('Sophia Patel', 'walkin.sophia@queueless.local', '+1-555-0106'),
    ('Liam O''Connor', 'walkin.liam@queueless.local', '+1-555-0107'),
    ('Maya Lin', 'walkin.maya@queueless.local', '+1-555-0108'),
    ('Vikram Singh', 'walkin.vikram@queueless.local', '+1-555-0109'),
    ('Elena Rostova', 'walkin.elena@queueless.local', '+1-555-0110'),
    ('Samuel Boateng', 'walkin.samuel@queueless.local', '+1-555-0111'),
    ('Hannah Brooks', 'walkin.hannah@queueless.local', '+1-555-0112'),
    ('Arjun Rao', 'walkin.arjun@queueless.local', '+1-555-0113'),
    ('Claire Dubois', 'walkin.claire@queueless.local', '+1-555-0114'),
    ('Omar Hassan', 'walkin.omar@queueless.local', '+1-555-0115'),
    ('Grace Chen', 'walkin.grace@queueless.local', '+1-555-0116'),
    ('Lucas Silva', 'walkin.lucas@queueless.local', '+1-555-0117'),
    ('Ananya Iyer', 'walkin.ananya@queueless.local', '+1-555-0118'),
    ('Noah Bennett', 'walkin.noah@queueless.local', '+1-555-0119'),
    ('Zara Malik', 'walkin.zara@queueless.local', '+1-555-0120')
) AS v(full_name, email, phone)
WHERE r.name = 'CUSTOMER';

-- 8 non-login roster staff profiles bound to default counters
INSERT INTO users (role_id, full_name, email, phone, password_hash, can_login, is_active, email_notifications_enabled)
SELECT r.id, v.full_name, v.email, v.phone, NULL, FALSE, TRUE, TRUE
FROM roles r
CROSS JOIN (VALUES
    ('Dr. Maya Krishnan', 'roster.maya@queueless.local', '+1-555-0201'),
    ('Nurse Ethan Cole', 'roster.ethan@queueless.local', '+1-555-0202'),
    ('Tariq Al-Mansoor', 'roster.tariq@queueless.local', '+1-555-0203'),
    ('Rachel Alvarez', 'roster.rachel@queueless.local', '+1-555-0204'),
    ('Benjamin Hayes', 'roster.benjamin@queueless.local', '+1-555-0205'),
    ('Kavita Sharma', 'roster.kavita@queueless.local', '+1-555-0206'),
    ('Marcus Reed', 'roster.marcus@queueless.local', '+1-555-0207'),
    ('Sora Takahashi', 'roster.sora@queueless.local', '+1-555-0208')
) AS v(full_name, email, phone)
WHERE r.name = 'STAFF';

-- 4 Service Centres
INSERT INTO service_centres (code, name, category, address, city, opening_time, closing_time, priority_ratio, is_active, image_url) VALUES
    ('METRO-HOSP', 'Metro General Hospital', 'Healthcare', '420 Civic Medical Way', 'San Jose', '07:30', '20:00', 2, TRUE, '/src/assets/images/centre_metro_hospital_1797002450653.jpg'),
    ('NAT-BANK', 'National Commercial Bank — Downtown', 'Banking', '180 Market Plaza, Suite 100', 'San Jose', '09:00', '17:00', 2, TRUE, '/src/assets/images/centre_national_bank_1797002451904.jpg'),
    ('CIVIC-REG', 'Civic Registry & Permits Office', 'Government', '55 City Hall Concourse', 'San Jose', '08:30', '16:30', 3, TRUE, '/src/assets/images/centre_civic_registry_1797002451596.jpg'),
    ('UTIL-HUB', 'Metro Utility Service Hub', 'Utilities', '910 Grid Parkway', 'Santa Clara', '08:00', '17:30', 2, TRUE, '/src/assets/images/centre_utility_hub_1797002451149.jpg');

-- 10 Service Categories
INSERT INTO services (centre_id, code, name, description, prefix, avg_service_seconds, max_daily_tokens, priority_enabled, is_active)
SELECT sc.id, v.code, v.name, v.description, v.prefix, v.avg_sec, v.max_tok, v.prio, TRUE
FROM service_centres sc
JOIN (VALUES
    ('METRO-HOSP', 'HOSP-OPD', 'Outpatient Triage & Consultation', 'General outpatient physician triage, vital signs check, and urgent priority assessment.', 'H', 420, 350, TRUE),
    ('METRO-HOSP', 'HOSP-LAB', 'Diagnostic Lab & Phlebotomy', 'Blood sample collection, ECG intake, and rapid diagnostic specimen verification.', 'L', 300, 300, TRUE),
    ('METRO-HOSP', 'HOSP-PHARM', 'Outpatient Pharmacy Pickup', 'Prescription verification, pharmacist counselling, and medication dispensing.', 'RX', 240, 400, TRUE),
    ('NAT-BANK', 'BANK-TELLER', 'Cash & Teller Operations', 'Deposits, cashier checks, wire verification, and high-value counter transactions.', 'B', 300, 320, TRUE),
    ('NAT-BANK', 'BANK-ADVISOR', 'Loans & Account Advisory', 'Mortgage consultations, KYC updates, and business banking account onboarding.', 'A', 600, 150, TRUE),
    ('NAT-BANK', 'BANK-CARDS', 'Card Replacement & Disputes', 'Instant debit card re-issuance, PIN resets, and fraud dispute intake.', 'C', 360, 200, TRUE),
    ('CIVIC-REG', 'CIVIC-ID', 'Civil ID & Passport Renewal', 'Biometric verification, identity card renewals, and emergency travel document intake.', 'G', 480, 250, TRUE),
    ('CIVIC-REG', 'CIVIC-PERMIT', 'Business & Building Permits', 'Trade license submissions, zoning clearance, and municipal fee payment.', 'P', 540, 180, TRUE),
    ('UTIL-HUB', 'UTIL-CONN', 'New Meter & Connection Requests', 'Residential and commercial electricity/water activation and load inspection scheduling.', 'U', 420, 220, TRUE),
    ('UTIL-HUB', 'UTIL-BILL', 'Billing Resolution & Outage Desk', 'Tariff adjustments, payment plans, and urgent utility disconnection restoration.', 'W', 360, 260, TRUE)
) AS v(centre_code, code, name, description, prefix, avg_sec, max_tok, prio)
ON sc.code = v.centre_code;

-- 12 Service Counters
INSERT INTO counters (centre_id, service_id, staff_user_id, code, name, status, priority_streak)
SELECT
    s.centre_id,
    s.id,
    u.id,
    v.counter_code,
    v.counter_name,
    v.counter_status,
    v.streak
FROM (VALUES
    ('HOSP-OPD', 'roster.maya@queueless.local', 'H-01', 'Triage Desk 1', 'ONLINE', 1),
    ('HOSP-OPD', 'roster.ethan@queueless.local', 'H-02', 'Triage Desk 2', 'ONLINE', 0),
    ('HOSP-LAB', NULL, 'L-01', 'Lab Bay A', 'ONLINE', 0),
    ('HOSP-PHARM', NULL, 'RX-01', 'Pharmacy Window 1', 'ONLINE', 0),
    ('BANK-TELLER', 'roster.tariq@queueless.local', 'B-01', 'Teller Window 1', 'ONLINE', 1),
    ('BANK-TELLER', 'roster.rachel@queueless.local', 'B-02', 'Teller Window 2', 'PAUSED', 0),
    ('BANK-ADVISOR', NULL, 'A-01', 'Advisory Suite 1', 'ONLINE', 0),
    ('BANK-CARDS', NULL, 'C-01', 'Card Desk 1', 'ONLINE', 0),
    ('CIVIC-ID', 'roster.benjamin@queueless.local', 'G-01', 'Registry Booth 1', 'ONLINE', 0),
    ('CIVIC-PERMIT', 'roster.kavita@queueless.local', 'P-01', 'Permits Desk 1', 'ONLINE', 0),
    ('UTIL-CONN', 'roster.marcus@queueless.local', 'U-01', 'Connections Desk 1', 'ONLINE', 0),
    ('UTIL-BILL', 'roster.sora@queueless.local', 'W-01', 'Billing Desk 1', 'ONLINE', 0)
) AS v(service_code, staff_email, counter_code, counter_name, counter_status, streak)
JOIN services s ON s.code = v.service_code
LEFT JOIN users u ON u.email = v.staff_email;

-- Live Tokens for CURRENT_DATE (Serving + Waiting across services)
INSERT INTO queue_tokens (
    centre_id, service_id, user_id, counter_id, operating_date,
    sequence_number, token_number, priority_level, priority_reason,
    status, recall_count, estimated_wait_seconds, joined_at, called_at
)
SELECT
    s.centre_id,
    s.id,
    u.id,
    c.id,
    CURRENT_DATE,
    v.seq,
    s.prefix || '-' || LPAD(v.seq::TEXT, 3, '0'),
    v.prio,
    v.reason,
    v.tok_status,
    0,
    v.est_wait,
    NOW() - (v.joined_mins_ago || ' minutes')::INTERVAL,
    CASE WHEN v.called_mins_ago IS NOT NULL THEN NOW() - (v.called_mins_ago || ' minutes')::INTERVAL ELSE NULL END
FROM (VALUES
    -- HOSP-OPD
    ('HOSP-OPD', 'walkin.aarav@queueless.local', 'H-01', 101, 'PRIORITY', 'Senior citizen outpatient review', 'SERVING', 0, 24, 3),
    ('HOSP-OPD', 'walkin.neha@queueless.local', 'H-02', 102, 'NORMAL', NULL, 'CALLED', 0, 18, 1),
    ('HOSP-OPD', 'walkin.rohan@queueless.local', NULL, 103, 'EMERGENCY', 'Acute chest discomfort triage', 'WAITING', 0, 14, NULL),
    ('HOSP-OPD', 'walkin.priya@queueless.local', NULL, 104, 'PRIORITY', 'Post-operative follow-up', 'WAITING', 210, 11, NULL),
    ('HOSP-OPD', 'walkin.daniel@queueless.local', NULL, 105, 'NORMAL', NULL, 'WAITING', 420, 9, NULL),
    ('HOSP-OPD', 'walkin.sophia@queueless.local', NULL, 106, 'NORMAL', NULL, 'WAITING', 630, 5, NULL),
    -- HOSP-LAB
    ('HOSP-LAB', 'walkin.liam@queueless.local', 'L-01', 101, 'NORMAL', NULL, 'SERVING', 0, 15, 2),
    ('HOSP-LAB', 'walkin.maya@queueless.local', NULL, 102, 'PRIORITY', 'Fasting diagnostic panel', 'WAITING', 0, 8, NULL),
    ('HOSP-LAB', 'walkin.vikram@queueless.local', NULL, 103, 'NORMAL', NULL, 'WAITING', 300, 4, NULL),
    -- BANK-TELLER
    ('BANK-TELLER', 'walkin.elena@queueless.local', 'B-01', 101, 'NORMAL', NULL, 'SERVING', 0, 17, 2),
    ('BANK-TELLER', 'walkin.samuel@queueless.local', NULL, 102, 'PRIORITY', 'Commercial vault deposit', 'WAITING', 0, 10, NULL),
    ('BANK-TELLER', 'walkin.hannah@queueless.local', NULL, 103, 'NORMAL', NULL, 'WAITING', 300, 6, NULL),
    ('BANK-TELLER', 'walkin.arjun@queueless.local', NULL, 104, 'NORMAL', NULL, 'WAITING', 600, 2, NULL),
    -- BANK-ADVISOR
    ('BANK-ADVISOR', 'walkin.claire@queueless.local', NULL, 101, 'NORMAL', NULL, 'WAITING', 0, 7, NULL)
) AS v(service_code, user_email, counter_code, seq, prio, reason, tok_status, est_wait, joined_mins_ago, called_mins_ago)
JOIN services s ON s.code = v.service_code
JOIN users u ON u.email = v.user_email
LEFT JOIN counters c ON c.code = v.counter_code AND c.centre_id = s.centre_id;

-- Additional live tokens for CIVIC-ID, UTIL-CONN, UTIL-BILL
INSERT INTO queue_tokens (
    centre_id, service_id, user_id, counter_id, operating_date,
    sequence_number, token_number, priority_level, priority_reason,
    status, recall_count, estimated_wait_seconds, joined_at, called_at
)
SELECT
    s.centre_id,
    s.id,
    u.id,
    c.id,
    CURRENT_DATE,
    v.seq,
    s.prefix || '-' || LPAD(v.seq::TEXT, 3, '0'),
    v.prio,
    v.reason,
    v.tok_status,
    0,
    v.est_wait,
    NOW() - (v.joined_mins_ago || ' minutes')::INTERVAL,
    CASE WHEN v.called_mins_ago IS NOT NULL THEN NOW() - (v.called_mins_ago || ' minutes')::INTERVAL ELSE NULL END
FROM (VALUES
    ('CIVIC-ID', 'walkin.omar@queueless.local', 'G-01', 101, 'NORMAL', NULL, 'SERVING', 0, 19, 3),
    ('CIVIC-ID', 'walkin.grace@queueless.local', NULL, 102, 'PRIORITY', 'Accessibility support window', 'WAITING', 0, 12, NULL),
    ('CIVIC-ID', 'walkin.lucas@queueless.local', NULL, 103, 'NORMAL', NULL, 'WAITING', 480, 6, NULL),
    ('UTIL-CONN', 'walkin.ananya@queueless.local', 'U-01', 101, 'NORMAL', NULL, 'SERVING', 0, 16, 2),
    ('UTIL-CONN', 'walkin.noah@queueless.local', NULL, 102, 'NORMAL', NULL, 'WAITING', 0, 7, NULL),
    ('UTIL-BILL', 'walkin.zara@queueless.local', NULL, 101, 'EMERGENCY', 'Critical medical power restoration', 'WAITING', 0, 4, NULL)
) AS v(service_code, user_email, counter_code, seq, prio, reason, tok_status, est_wait, joined_mins_ago, called_mins_ago)
JOIN services s ON s.code = v.service_code
JOIN users u ON u.email = v.user_email
LEFT JOIN counters c ON c.code = v.counter_code AND c.centre_id = s.centre_id;

-- Wire counters.current_token_id to their active CALLED/SERVING token
UPDATE counters c
SET current_token_id = qt.id
FROM queue_tokens qt
WHERE qt.counter_id = c.id
  AND qt.operating_date = CURRENT_DATE
  AND qt.status IN ('CALLED', 'SERVING');

-- Historical completed tokens across the past 6 days + today for ETA calibration & analytics
WITH historical_samples AS (
    SELECT
        gs AS seq_idx,
        CASE
            WHEN gs <= 4 THEN CURRENT_DATE
            ELSE CURRENT_DATE - ((gs % 6) + 1)
        END AS op_date,
        CASE (gs % 6)
            WHEN 0 THEN 'HOSP-OPD'
            WHEN 1 THEN 'HOSP-LAB'
            WHEN 2 THEN 'BANK-TELLER'
            WHEN 3 THEN 'CIVIC-ID'
            WHEN 4 THEN 'UTIL-CONN'
            ELSE 'HOSP-PHARM'
        END AS svc_code,
        CASE
            WHEN gs % 11 = 0 THEN 'EMERGENCY'
            WHEN gs % 4 = 0 THEN 'PRIORITY'
            ELSE 'NORMAL'
        END AS prio,
        CASE
            WHEN gs % 9 = 0 THEN 'SKIPPED'
            WHEN gs % 13 = 0 THEN 'CANCELLED'
            ELSE 'SERVED'
        END AS final_stat,
        240 + (gs % 6) * 65 AS wait_sec,
        210 + (gs % 5) * 55 AS svc_sec,
        (9 + (gs % 8)) AS hour_of_day
    FROM generate_series(1, 36) AS gs
),
inserted_hist_tokens AS (
    INSERT INTO queue_tokens (
        centre_id, service_id, user_id, counter_id, operating_date,
        sequence_number, token_number, priority_level, status,
        recall_count, estimated_wait_seconds, joined_at, called_at, completed_at, cancelled_at
    )
    SELECT
        s.centre_id,
        s.id,
        (SELECT id FROM users WHERE email = 'walkin.aarav@queueless.local'),
        c.id,
        hs.op_date,
        500 + hs.seq_idx,
        s.prefix || '-' || (500 + hs.seq_idx),
        hs.prio,
        hs.final_stat,
        0,
        hs.wait_sec,
        (hs.op_date::TIMESTAMP + (hs.hour_of_day || ' hours')::INTERVAL) AT TIME ZONE 'UTC',
        CASE WHEN hs.final_stat <> 'CANCELLED'
             THEN ((hs.op_date::TIMESTAMP + (hs.hour_of_day || ' hours')::INTERVAL) + (hs.wait_sec || ' seconds')::INTERVAL) AT TIME ZONE 'UTC'
             ELSE NULL END,
        ((hs.op_date::TIMESTAMP + (hs.hour_of_day || ' hours')::INTERVAL) + ((hs.wait_sec + hs.svc_sec) || ' seconds')::INTERVAL) AT TIME ZONE 'UTC',
        CASE WHEN hs.final_stat = 'CANCELLED'
             THEN ((hs.op_date::TIMESTAMP + (hs.hour_of_day || ' hours')::INTERVAL) + (hs.wait_sec || ' seconds')::INTERVAL) AT TIME ZONE 'UTC'
             ELSE NULL END
    FROM historical_samples hs
    JOIN services s ON s.code = hs.svc_code
    LEFT JOIN LATERAL (
        SELECT id, staff_user_id FROM counters WHERE service_id = s.id ORDER BY id LIMIT 1
    ) c ON TRUE
    RETURNING id, centre_id, service_id, counter_id, user_id, operating_date, token_number, priority_level, status, joined_at, called_at, completed_at
)
INSERT INTO service_history (
    token_id, centre_id, service_id, counter_id, user_id, staff_user_id,
    operating_date, token_number, priority_level, final_status,
    wait_seconds, service_seconds, completed_at
)
SELECT
    t.id,
    t.centre_id,
    t.service_id,
    t.counter_id,
    t.user_id,
    c.staff_user_id,
    t.operating_date,
    t.token_number,
    t.priority_level,
    t.status,
    COALESCE(GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(t.called_at, t.completed_at) - t.joined_at))::INTEGER), 180),
    CASE WHEN t.status = 'SERVED'
         THEN COALESCE(GREATEST(30, EXTRACT(EPOCH FROM (t.completed_at - t.called_at))::INTEGER), 300)
         ELSE 0 END,
    COALESCE(t.completed_at, NOW())
FROM inserted_hist_tokens t
LEFT JOIN counters c ON c.id = t.counter_id;

-- Seed initial queue audit events for today's active tokens
INSERT INTO queue_events (token_id, counter_id, actor_user_id, event_type, previous_status, new_status, notes)
SELECT
    qt.id,
    qt.counter_id,
    qt.user_id,
    CASE
        WHEN qt.status = 'SERVING' THEN 'TOKEN_CALLED'
        WHEN qt.status = 'CALLED' THEN 'TOKEN_CALLED'
        ELSE 'TOKEN_ISSUED'
    END,
    CASE WHEN qt.status = 'WAITING' THEN NULL ELSE 'WAITING' END,
    qt.status,
    'Initial queue entry seeded for daily operations'
FROM queue_tokens qt
WHERE qt.operating_date = CURRENT_DATE
  AND qt.sequence_number < 500;
