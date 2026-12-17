import type { CounterStatus, PriorityLevel, TokenStatus } from '../../shared/types';

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe === 0) return '< 1 min';
  if (safe < 60) return `${safe} sec`;
  const totalMinutes = Math.round(safe / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins === 0 ? `${hours} hr` : `${hours} hr ${mins} min`;
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(dateStr: string): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function tokenStatusLabel(status: TokenStatus): string {
  switch (status) {
    case 'WAITING':
      return 'Waiting';
    case 'CALLED':
      return 'Called to counter';
    case 'SERVING':
      return 'Serving';
    case 'SERVED':
      return 'Served';
    case 'SKIPPED':
      return 'Skipped';
    case 'CANCELLED':
      return 'Cancelled';
  }
}

export function tokenStatusTextClass(status: TokenStatus): string {
  switch (status) {
    case 'WAITING':
      return 'text-[#0F4C5C] font-semibold';
    case 'CALLED':
    case 'SERVING':
      return 'text-[#15803D] font-semibold';
    case 'SERVED':
      return 'text-[#475569]';
    case 'SKIPPED':
      return 'text-[#B45309] font-semibold';
    case 'CANCELLED':
      return 'text-[#B91C1C]';
  }
}

export function counterStatusLabel(status: CounterStatus): string {
  switch (status) {
    case 'ONLINE':
      return 'Online';
    case 'PAUSED':
      return 'Paused';
    case 'OFFLINE':
      return 'Offline';
  }
}

export function counterStatusTextClass(status: CounterStatus): string {
  switch (status) {
    case 'ONLINE':
      return 'text-[#15803D] font-semibold';
    case 'PAUSED':
      return 'text-[#B45309] font-semibold';
    case 'OFFLINE':
      return 'text-[#B91C1C] font-semibold';
  }
}

export function priorityLabel(level: PriorityLevel): string {
  switch (level) {
    case 'EMERGENCY':
      return 'Emergency';
    case 'PRIORITY':
      return 'Priority';
    case 'NORMAL':
      return 'Standard';
  }
}

export function priorityTextClass(level: PriorityLevel): string {
  switch (level) {
    case 'EMERGENCY':
      return 'text-[#B91C1C] font-semibold';
    case 'PRIORITY':
      return 'text-[#B45309] font-semibold';
    case 'NORMAL':
      return 'text-[#64748B]';
  }
}

export function eventTypeLabel(eventType: string): string {
  const map: Record<string, string> = {
    TOKEN_ISSUED: 'Token issued',
    TOKEN_CALLED: 'Token called',
    TOKEN_RECALLED: 'Token recalled',
    TOKEN_SERVED: 'Token served',
    TOKEN_SKIPPED: 'Token skipped',
    TOKEN_CANCELLED: 'Token cancelled',
    TOKEN_REASSIGNED: 'Token reassigned',
    PRIORITY_OVERRIDDEN: 'Priority overridden',
    COUNTER_PAUSED: 'Counter paused',
    COUNTER_RESUMED: 'Counter resumed',
    COUNTER_OFFLINE: 'Counter offline',
  };
  return map[eventType] ?? eventType.replace(/_/g, ' ').toLowerCase();
}
