import { Download } from 'lucide-react';
import { apiDownloadText } from '../lib/api';

const STACK_LAYERS = [
  {
    layer: 'Frontend',
    technology: 'React 19 · TypeScript · Vite',
    detail: 'Proxies /api and /ws to the Spring Boot server via VITE_BACKEND_URL.',
  },
  {
    layer: 'Backend',
    technology: 'Java 21 · Spring Boot 3.4 · Spring Data JPA / Hibernate',
    detail: 'Layered REST controllers, transactional service engine, and DTO records.',
  },
  {
    layer: 'Security & Realtime',
    technology: 'Spring Security · HS256 JWT · Spring WebSocket (/ws)',
    detail: 'Stateless Bearer authentication, BCrypt hashing, RBAC, and post-commit WS broadcasts.',
  },
  {
    layer: 'Database',
    technology: 'PostgreSQL 17 · Database: queueless · Flyway',
    detail: '9 normalized tables managed by V1/V2 Flyway migrations with Hibernate ddl-auto=validate.',
  },
];

const TABLES = [
  {
    name: 'roles',
    keys: 'PK id · UNIQUE name · CHECK(CUSTOMER | STAFF | ADMIN)',
    relations: '1 → N users',
    purpose: 'Authoritative RBAC roles enforced by Spring Security and JWT claims.',
  },
  {
    name: 'users',
    keys: 'PK id · FK role_id · UNIQUE email',
    relations: 'N → 1 roles · 1 → 0..1 counters · 1 → N queue_tokens',
    purpose: 'Account credentials (BCrypt hash), login/active flags, and alert preferences.',
  },
  {
    name: 'service_centres',
    keys: 'PK id · UNIQUE code · CHECK(priority_ratio BETWEEN 1 AND 10)',
    relations: '1 → N services · 1 → N counters',
    purpose: 'Physical service locations, operating hours, and anti-starvation priority ratio.',
  },
  {
    name: 'services',
    keys: 'PK id · FK centre_id · UNIQUE code · UNIQUE(centre_id, prefix)',
    relations: 'N → 1 service_centres · 1 → N counters · 1 → N queue_tokens',
    purpose: 'Departmental queue lanes with token prefix, baseline service seconds, and daily token cap.',
  },
  {
    name: 'counters',
    keys: 'PK id · FK centre_id, service_id, current_token_id · UNIQUE staff_user_id · UNIQUE(centre_id, code)',
    relations: 'N → 1 service_centres, services · 0..1 → 1 users, queue_tokens',
    purpose: 'Service desks tracking ONLINE/PAUSED/OFFLINE state, active token, and priority streak.',
  },
  {
    name: 'queue_tokens',
    keys: 'PK id · UNIQUE(service_id, operating_date, sequence_number) · Partial UNIQUE active(user_id, service_id, operating_date)',
    relations: 'N → 1 service_centres, services, users · N → 0..1 counters',
    purpose: 'Transactional daily tokens with priority tier, recall count, and rolling ETA.',
  },
  {
    name: 'queue_events',
    keys: 'PK id · FK token_id, counter_id, actor_user_id',
    relations: 'N → 0..1 queue_tokens, counters, users',
    purpose: 'Immutable audit trail for token lifecycle transitions, priority overrides, and counter state changes.',
  },
  {
    name: 'notifications',
    keys: 'PK id · FK user_id, token_id',
    relations: 'N → 1 users · N → 0..1 queue_tokens',
    purpose: 'Persisted alerts generated on issue, approaching turn (position ≤ 2), call, recall, skip, cancel, and reassignment.',
  },
  {
    name: 'service_history',
    keys: 'PK id · UNIQUE FK token_id · FK centre_id, service_id, counter_id, user_id, staff_user_id',
    relations: '1 → 1 queue_tokens (SERVED, SKIPPED, CANCELLED)',
    purpose: 'Finalized wait and service durations feeding weighted ETA estimates and daily/weekly reports.',
  },
];

const ENDPOINTS = [
  { method: 'GET', path: '/api/status · /api/centres · /api/board', access: 'Public', summary: 'System operating date, active centres with live ETAs, and lobby board snapshot' },
  { method: 'GET', path: '/api/schema/postgresql', access: 'Public', summary: 'Download Flyway V1 PostgreSQL 17 DDL schema script' },
  { method: 'POST', path: '/api/auth/register · /api/auth/login', access: 'Public', summary: 'Customer registration (BCrypt) and credential login issuing HS256 JWT' },
  { method: 'POST', path: '/api/auth/bootstrap-admin', access: 'First-run', summary: 'One-time atomic administrator account initialization (locked once claimed)' },
  { method: 'GET / PATCH', path: '/api/auth/me · /api/auth/preferences', access: 'Authenticated', summary: 'Fetch current user profile and toggle email notification preferences' },
  { method: 'GET / POST', path: '/api/customer/tokens · /api/customer/tokens/join', access: 'CUSTOMER', summary: 'List active tokens; atomically issue daily token under PESSIMISTIC_WRITE lock' },
  { method: 'POST', path: '/api/customer/tokens/:id/cancel', access: 'CUSTOMER', summary: 'Cancel owned active token, release counter if called, and recalculate queue' },
  { method: 'GET / PATCH / POST', path: '/api/customer/history · /api/customer/notifications[/read-all]', access: 'CUSTOMER', summary: 'Visit history and in-app notification inbox management' },
  { method: 'GET', path: '/api/staff/workspace', access: 'STAFF', summary: 'Assigned counter readout, anti-starvation waiting queue, and daily log' },
  { method: 'POST', path: '/api/staff/counter/{call-next|serve|skip|recall}', access: 'STAFF', summary: 'Transactional counter progression, history capture, ETA recalc, and alerts' },
  { method: 'PATCH', path: '/api/staff/counter/status', access: 'STAFF', summary: 'Transition ONLINE/PAUSED/OFFLINE with active-token counter reassignment or queue return' },
  { method: 'GET / POST / PATCH', path: '/api/admin/{overview|centres|services|counters}', access: 'ADMIN', summary: 'KPIs, hourly/weekly charts, and centre, service, and counter administration' },
  { method: 'GET / PATCH / POST', path: '/api/admin/queues · /api/admin/tokens/:id/{priority|cancel}', access: 'ADMIN', summary: 'Live queue monitor, audited priority override (with mandatory reason), and admin cancel' },
  { method: 'GET / POST / PATCH', path: '/api/admin/users · /users/staff · /users/:id/status', access: 'ADMIN', summary: 'Provision staff accounts and activate or deactivate customer/staff logins' },
  { method: 'GET', path: '/api/admin/events · /api/admin/reports · /reports/export', access: 'ADMIN', summary: 'Immutable audit trail and daily/weekly CSV export (formula-injection sanitized)' },
  { method: 'WS', path: '/ws', access: 'Public / JWT auth frame', summary: 'Spring TextWebSocketHandler broadcasting queue:updated, counter:updated, and notification:created' },
];

const WS_EVENTS = [
  { direction: 'Inbound', type: 'subscribe', payload: '{ type: "subscribe", rooms: string[] }', purpose: 'Join public, centre, or service broadcast rooms (user:* rooms require JWT auth).' },
  { direction: 'Inbound', type: 'auth / logout', payload: '{ type: "auth", token } | { type: "logout" }', purpose: 'Validate JWT via JwtService and bind or clear private user:<id> notification room.' },
  { direction: 'Outbound', type: 'connected / authenticated / auth_error', payload: '{ type, clientId | userId | message }', purpose: 'Handshake confirmation and WebSocket JWT verification status.' },
  { direction: 'Outbound', type: 'queue:updated', payload: '{ eventType, centreId, serviceId, counterId, tokenNumber, timestamp }', purpose: 'Emitted after DB transaction commit on join, call, serve, skip, recall, cancel, or override.' },
  { direction: 'Outbound', type: 'counter:updated', payload: '{ centreId, serviceId, counterId, status, timestamp }', purpose: 'Emitted after DB commit when a counter changes between ONLINE, PAUSED, and OFFLINE.' },
  { direction: 'Outbound', type: 'notification:created', payload: '{ type: "notification:created", notification: NotificationDTO }', purpose: 'Targeted push to authenticated customer user:<id> room.' },
];

interface AdminArchitectureTabProps {
  onToast: (message: string) => void;
}

export function AdminArchitectureTab({ onToast }: AdminArchitectureTabProps) {
  const handleDownloadSql = async () => {
    try {
      await apiDownloadText('/api/schema/postgresql', 'queueless_postgresql_schema.sql');
      onToast('PostgreSQL schema DDL downloaded.');
    } catch {
      onToast('Could not download PostgreSQL DDL file.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Schema & system architecture
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Java 21 + Spring Boot 3.4 backend powered by Spring Data JPA / Hibernate, Spring Security JWT, Spring WebSocket, Flyway, and PostgreSQL 17.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadSql}
          className="inline-flex h-10 items-center gap-2 rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          <span>Download PostgreSQL SQL</span>
        </button>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STACK_LAYERS.map((item) => (
          <div key={item.layer} className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0F4C5C]">
              {item.layer}
            </p>
            <p className="mt-1.5 text-sm font-semibold text-[#0F172A]">{item.technology}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{item.detail}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
          <h2 className="text-sm font-semibold text-[#0F172A]">Concurrency & atomicity</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Queue joins, counter calls, serves, cancellations, and offline handoffs run inside Spring <span className="font-mono text-xs">@Transactional</span> boundaries with JPA <span className="font-mono text-xs">PESSIMISTIC_WRITE</span> locks paired with PostgreSQL unique daily sequence constraints and a partial unique index preventing duplicate active tokens.
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
          <h2 className="text-sm font-semibold text-[#0F172A]">Anti-starvation scheduling</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Emergency tokens always dispatch first in FIFO order. Between Priority and Normal lanes, counters track consecutive priority calls and promote the oldest Normal caller once the centre’s configured <span className="font-mono text-xs">priority_ratio</span> is reached.
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
          <h2 className="text-sm font-semibold text-[#0F172A]">Weighted ETA estimation</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Waiting times compute a linearly recency-weighted average across up to 20 recent <span className="font-mono text-xs">SERVED</span> visits in <span className="font-mono text-xs">service_history</span> (blended 65%/35% with service baseline under 5 samples), divided by online counters.
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
          <h2 className="text-sm font-semibold text-[#0F172A]">Auth & RBAC security</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Stateless Spring Security verifies HS256 JWTs on <span className="font-mono text-xs">Authorization: Bearer</span> headers, hashes passwords with BCrypt, enforces <span className="font-mono text-xs">CUSTOMER</span>/<span className="font-mono text-xs">STAFF</span>/<span className="font-mono text-xs">ADMIN</span> route guards, and rate-limits auth endpoints.
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Normalized PostgreSQL 17 tables (9) — Flyway V1 & V2
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="px-5 py-3">Table</th>
                <th className="px-5 py-3">Keys & constraints</th>
                <th className="px-5 py-3">Relationships</th>
                <th className="px-5 py-3">Role in system</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {TABLES.map((t) => (
                <tr key={t.name} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0F4C5C] whitespace-nowrap">
                    {t.name}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-[#334155]">{t.keys}</td>
                  <td className="px-5 py-3 text-xs text-[#475569]">{t.relations}</td>
                  <td className="px-5 py-3 text-xs text-[#475569]">{t.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Spring Boot REST API contract (Swagger: /swagger-ui.html)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="px-5 py-3">Method</th>
                <th className="px-5 py-3">Endpoint</th>
                <th className="px-5 py-3">Access</th>
                <th className="px-5 py-3">Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {ENDPOINTS.map((ep) => (
                <tr key={`${ep.method}-${ep.path}`} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-2.5 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                    {ep.method}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-[#0F4C5C]">{ep.path}</td>
                  <td className="px-5 py-2.5 text-xs text-[#475569] whitespace-nowrap">
                    {ep.access}
                  </td>
                  <td className="px-5 py-2.5 text-xs text-[#475569]">{ep.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Spring WebSocket (/ws) real-time event contract
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="px-5 py-3">Direction</th>
                <th className="px-5 py-3">Event type</th>
                <th className="px-5 py-3">JSON payload</th>
                <th className="px-5 py-3">Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {WS_EVENTS.map((ev) => (
                <tr key={`${ev.direction}-${ev.type}`} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-2.5 text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                    {ev.direction}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-[#0F4C5C] whitespace-nowrap">
                    {ev.type}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-[#334155]">{ev.payload}</td>
                  <td className="px-5 py-2.5 text-xs text-[#475569]">{ev.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
