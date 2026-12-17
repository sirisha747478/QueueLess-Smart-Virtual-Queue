import { useMemo, useState, type FormEvent } from 'react';
import { Bell, Search } from 'lucide-react';
import type {
  LobbyBoardDTO,
  NotificationDTO,
  PriorityLevel,
  QueueTokenDTO,
  ServiceCentreDTO,
  ServiceHistoryDTO,
  ServiceSummaryDTO,
  SystemStatusDTO,
  UserDTO,
} from '../../shared/types';
import { ApiError, apiRequest } from '../lib/api';
import {
  formatDateTime,
  formatDuration,
  formatTime,
  priorityLabel,
  priorityTextClass,
  tokenStatusLabel,
  tokenStatusTextClass,
} from '../lib/format';
import type { SocketConnectionState } from '../lib/useQueueSocket';
import type { AuthModalTab } from './AuthModal';
import queueHeroImage from '../assets/queue-hero.svg';
import emptyQueueImage from '../assets/empty-queue.svg';
import { CentreImage } from './CentreImage';
import { ConfirmDialog, ModalFrame } from './ConfirmDialog';
import { LobbyBoardView } from './LobbyBoardView';

export type CustomerTab = 'centres' | 'my-queue' | 'history' | 'board';

interface CustomerPortalProps {
  user: UserDTO | null;
  systemStatus: SystemStatusDTO | null;
  centres: ServiceCentreDTO[];
  board: LobbyBoardDTO | null;
  activeTokens: QueueTokenDTO[];
  history: ServiceHistoryDTO[];
  notifications: NotificationDTO[];
  loadingPublic: boolean;
  loadingCustomer: boolean;
  socketState: SocketConnectionState;
  activeTab: CustomerTab;
  onChangeTab: (tab: CustomerTab) => void;
  pendingJoinServiceId: number | null;
  onClearPendingJoin: () => void;
  onRequestAuth: (tab: AuthModalTab, hint?: string, pendingServiceId?: number) => void;
  onSignOut: () => void;
  onRefreshAll: () => Promise<void>;
  onUserUpdated: (user: UserDTO) => void;
  onToast: (message: string) => void;
}

const CATEGORIES = ['All', 'Healthcare', 'Banking', 'Government', 'Utilities'] as const;

export function CustomerPortal({
  user,
  systemStatus,
  centres,
  board,
  activeTokens,
  history,
  notifications,
  loadingPublic,
  loadingCustomer,
  socketState,
  activeTab,
  onChangeTab,
  pendingJoinServiceId,
  onClearPendingJoin,
  onRequestAuth,
  onSignOut,
  onRefreshAll,
  onUserUpdated,
  onToast,
}: CustomerPortalProps) {
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  const [joinTarget, setJoinTarget] = useState<{
    centre: ServiceCentreDTO;
    service: ServiceSummaryDTO;
  } | null>(null);
  const [priorityLevel, setPriorityLevel] = useState<PriorityLevel>('NORMAL');
  const [priorityReason, setPriorityReason] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<QueueTokenDTO | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const resolvedPendingTarget = useMemo(() => {
    if (!user || user.role !== 'CUSTOMER' || !pendingJoinServiceId) return null;
    for (const c of centres) {
      const s = c.services.find((svc) => svc.id === pendingJoinServiceId);
      if (s) return { centre: c, service: s };
    }
    return null;
  }, [user, pendingJoinServiceId, centres]);

  const effectiveJoinTarget = joinTarget ?? resolvedPendingTarget;

  const filteredCentres = useMemo(() => {
    const query = search.trim().toLowerCase();
    return centres
      .filter((c) => category === 'All' || c.category === category)
      .filter((c) => {
        if (!query) return true;
        return (
          c.name.toLowerCase().includes(query) ||
          c.city.toLowerCase().includes(query) ||
          c.category.toLowerCase().includes(query) ||
          c.services.some((s) => s.name.toLowerCase().includes(query))
        );
      });
  }, [centres, category, search]);

  const totals = useMemo(() => {
    const waiting = centres.reduce((sum, c) => sum + c.waitingTotal, 0);
    const online = centres.reduce((sum, c) => sum + c.onlineCounters, 0);
    const totalCounters = centres.reduce((sum, c) => sum + c.totalCounters, 0);
    const served = centres.reduce((sum, c) => sum + c.servedToday, 0);
    return { waiting, online, totalCounters, served };
  }, [centres]);

  const featuredCalls = useMemo(() => {
    if (!board) return [];
    const calls: Array<{
      centreName: string;
      counterCode: string;
      serviceName: string;
      tokenNumber: string;
    }> = [];
    for (const centre of board.centres) {
      const live = centre.counters.find((c) => c.currentTokenNumber !== null);
      if (live && live.currentTokenNumber) {
        calls.push({
          centreName: centre.name,
          counterCode: live.counterCode,
          serviceName: live.serviceName,
          tokenNumber: live.currentTokenNumber,
        });
      }
    }
    return calls.slice(0, 4);
  }, [board]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const openJoinModal = (centre: ServiceCentreDTO, service: ServiceSummaryDTO) => {
    if (!user) {
      onRequestAuth(
        'register',
        `Create a customer account or sign in to join ${service.name} at ${centre.name}.`,
        service.id
      );
      return;
    }
    setPriorityLevel('NORMAL');
    setPriorityReason('');
    setJoinError(null);
    setJoinTarget({ centre, service });
  };

  const closeJoinModal = () => {
    setJoinTarget(null);
    setJoinError(null);
    setPriorityLevel('NORMAL');
    setPriorityReason('');
    if (pendingJoinServiceId) onClearPendingJoin();
  };

  const handleConfirmJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!effectiveJoinTarget) return;
    setJoinError(null);
    if (priorityLevel === 'EMERGENCY' && priorityReason.trim().length < 4) {
      setJoinError('Enter a short reason explaining the emergency request.');
      return;
    }
    setJoinBusy(true);
    try {
      const res = await apiRequest<{ token: QueueTokenDTO }>('/api/customer/tokens/join', {
        method: 'POST',
        body: {
          serviceId: effectiveJoinTarget.service.id,
          priorityLevel,
          priorityReason: priorityLevel === 'NORMAL' ? null : priorityReason.trim() || null,
        },
      });
      closeJoinModal();
      await onRefreshAll();
      onChangeTab('my-queue');
      onToast(`Digital token ${res.token.tokenNumber} issued.`);
    } catch (err) {
      setJoinError(err instanceof ApiError ? err.message : 'Could not join queue.');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await apiRequest(`/api/customer/tokens/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by customer' },
      });
      const num = cancelTarget.tokenNumber;
      setCancelTarget(null);
      await onRefreshAll();
      onToast(`Token ${num} cancelled.`);
    } catch (err) {
      setCancelError(err instanceof ApiError ? err.message : 'Failed to cancel token.');
    } finally {
      setCancelBusy(false);
    }
  };

  const handleMarkNotificationRead = async (id: number) => {
    try {
      await apiRequest(`/api/customer/notifications/${id}/read`, { method: 'PATCH' });
      await onRefreshAll();
    } catch {
      // silent retry
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/customer/notifications/read-all', { method: 'POST' });
      await onRefreshAll();
    } catch {
      // ignore
    }
  };

  const handleToggleEmailPref = async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ user: UserDTO }>('/api/auth/preferences', {
        method: 'PATCH',
        body: { emailNotificationsEnabled: !user.emailNotificationsEnabled },
      });
      onUserUpdated(res.user);
      onToast(
        res.user.emailNotificationsEnabled
          ? 'Email alert preference enabled.'
          : 'Email alert preference turned off.'
      );
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Unable to update preference.');
    }
  };

  const activeTokenByService = useMemo(() => {
    const map = new Map<number, QueueTokenDTO>();
    for (const t of activeTokens) {
      map.set(t.serviceId, t);
    }
    return map;
  }, [activeTokens]);

  const showAdminSetupBanner =
    !user && systemStatus && !systemStatus.adminClaimed && !systemStatus.adminManagedByEnv;

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6">
          <a
            href="#centres"
            onClick={(e) => {
              e.preventDefault();
              onChangeTab('centres');
            }}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            QueueLess
          </a>

          <nav aria-label="Primary navigation" className="flex items-center gap-6 overflow-x-auto text-sm font-semibold">
            {(
              [
                { id: 'centres', label: 'Centres' },
                { id: 'my-queue', label: activeTokens.length > 0 ? `My Queue (${activeTokens.length})` : 'My Queue' },
                { id: 'history', label: 'History' },
                { id: 'board', label: 'Lobby Board' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  className={`border-b-2 py-5 whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#0F4C5C] text-[#0F172A]'
                      : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onRequestAuth('login')}
                className="h-9 rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {user && (
          <div className="relative mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0F172A]">
                Welcome back, {user.fullName}
              </p>
              <p className="mt-0.5 flex items-center gap-2 text-xs text-[#64748B]">
                <span>{user.email}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      socketState === 'connected' ? 'bg-[#15803D]' : 'bg-[#B45309]'
                    }`}
                  />
                  {socketState === 'connected' ? 'Live updates connected' : 'Reconnecting updates'}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                <Bell className="h-4 w-4 text-[#475569]" />
                <span>Notifications</span>
                {unreadCount > 0 && (
                  <span className="font-mono text-xs font-semibold text-[#0F4C5C] tabular-nums">
                    ({unreadCount})
                  </span>
                )}
              </button>
            </div>

            {notifOpen && (
              <div className="absolute right-0 top-14 z-40 w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white shadow-lg">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Notifications</h3>
                  <div className="flex items-center gap-3">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-semibold text-[#0F4C5C] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#64748B] hover:text-[#0F172A]"
                    >
                      Close
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs">
                  <span className="text-[#475569]">Queue email notification alerts</span>
                  <button
                    type="button"
                    onClick={handleToggleEmailPref}
                    className={`font-semibold ${
                      user.emailNotificationsEnabled ? 'text-[#15803D]' : 'text-[#64748B]'
                    }`}
                  >
                    {user.emailNotificationsEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
                <div className="max-h-80 divide-y divide-[#E2E8F0] overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-[#64748B]">
                      No notifications yet. Alerts appear when your token is issued, approaching, called, or cancelled.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`px-4 py-3 ${n.isRead ? 'bg-white' : 'bg-[#EEF5F7]/65'}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-[#0F172A]">{n.title}</p>
                          <span className="shrink-0 font-mono text-xs text-[#64748B] tabular-nums">
                            {formatTime(n.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#475569]">{n.message}</p>
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => handleMarkNotificationRead(n.id)}
                            className="mt-1.5 text-xs font-semibold text-[#0F4C5C] hover:underline"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'centres' && (
          <div className="space-y-8">
            <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
              <div className="relative flex flex-col justify-between overflow-hidden rounded-lg border border-[#E2E8F0] bg-white p-8 lg:col-span-7">
                <img
                  src={queueHeroImage}
                  alt="Illustration of a customer checking a digital queue ticket"
                  className="pointer-events-none absolute bottom-5 right-5 hidden h-44 w-44 object-contain lg:block"
                />
                <div className="relative z-10 max-w-[72%]">
                  <p className="text-sm text-[#64748B]">
                    Smart virtual queue management
                  </p>
                  <h1 className="mt-3 max-w-lg text-balance text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                    Skip the lobby line with live digital tokens.
                  </h1>
                  <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#475569]">
                    Join queues at hospitals, banks, civic offices, and utility hubs remotely. Track your exact position and rolling wait estimate as counters advance in real time.
                  </p>
                </div>

                <div className="relative z-10 mt-8 flex flex-wrap items-center gap-4">
                  {user ? (
                    <a
                      href="#directory"
                      className="inline-flex h-10 items-center rounded-md bg-[#0F4C5C] px-5 text-sm font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
                    >
                      Select a service
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRequestAuth('register')}
                      className="h-10 rounded-md bg-[#0F4C5C] px-5 text-sm font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
                    >
                      Get started as customer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onChangeTab('board')}
                    className="h-10 rounded-md border border-[#CBD5E1] bg-white px-5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
                  >
                    View lobby display
                  </button>
                  {activeTokens.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangeTab('my-queue')}
                      className="text-sm font-semibold text-[#0F4C5C] hover:underline whitespace-nowrap shrink-0"
                    >
                      Open active token ({activeTokens[0].tokenNumber})
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-lg bg-[#0B1922] p-7 text-white lg:col-span-5">
                <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
                  <h2 className="text-sm font-semibold tracking-wide text-white">
                    Now serving across centres
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#CBD5E1]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        socketState === 'connected' ? 'bg-[#4ADE80]' : 'bg-[#FBBF24]'
                      }`}
                    />
                    {socketState === 'connected' ? 'Live' : 'Syncing'}
                  </span>
                </div>

                <div className="my-4 divide-y divide-white/10">
                  {featuredCalls.length === 0 ? (
                    <p className="py-8 text-sm text-[#94A3B8]">
                      Counters are open and ready to call the next waiting token.
                    </p>
                  ) : (
                    featuredCalls.map((call) => (
                      <div
                        key={`${call.counterCode}-${call.tokenNumber}`}
                        className="flex items-center justify-between gap-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {call.centreName}
                          </p>
                          <p className="truncate text-xs text-[#94B8C4]">
                            {call.serviceName} · Counter {call.counterCode}
                          </p>
                        </div>
                        <span className="font-mono text-2xl font-semibold tracking-tight text-white tabular-nums shrink-0">
                          {call.tokenNumber}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <p className="border-t border-white/15 pt-3 text-xs text-[#94B8C4] font-mono tabular-nums">
                  {totals.waiting} waiting · {totals.online} counters actively calling
                </p>
              </div>
            </section>

            <section
              aria-label="Queue summary metrics"
              className="grid grid-cols-2 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0"
            >
              <div className="px-6 py-4">
                <p className="text-xs text-[#64748B]">Open service centres</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                  {centres.length}
                </p>
              </div>
              <div className="px-6 py-4">
                <p className="text-xs text-[#64748B]">Currently waiting</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                  {totals.waiting}
                </p>
              </div>
              <div className="px-6 py-4">
                <p className="text-xs text-[#64748B]">Active counters</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                  {totals.online}/{totals.totalCounters}
                </p>
              </div>
              <div className="px-6 py-4">
                <p className="text-xs text-[#64748B]">Customers served today</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                  {totals.served}
                </p>
              </div>
            </section>

            {showAdminSetupBanner && (
              <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-[#CBD5E1] bg-white px-6 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Administrator access has not been configured yet
                  </p>
                  <p className="mt-0.5 text-sm text-[#475569]">
                    Set up the primary administrator credentials once to manage centres, provision counter staff logins, and access operational analytics.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestAuth('admin-setup')}
                  className="h-9 rounded-md border border-[#0F4C5C] bg-white px-4 text-sm font-semibold text-[#0F4C5C] hover:bg-[#EEF5F7] whitespace-nowrap shrink-0"
                >
                  Set up administrator
                </button>
              </div>
            )}

            <section id="directory" className="space-y-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    Available service centres
                  </h2>
                  <p className="mt-0.5 text-sm text-[#64748B]">
                    Choose a department below to generate your unique daily token.
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search centres or services"
                      aria-label="Search centres or services"
                      className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C5C] focus:outline-none sm:w-64"
                    />
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto rounded-md bg-[#E9EEF2] p-1">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`rounded px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                          category === cat
                            ? 'bg-white text-[#0F172A] shadow-xs'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {loadingPublic && centres.length === 0 ? (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-96 animate-pulse rounded-lg bg-[#E2E8F0]" />
                  ))}
                </div>
              ) : filteredCentres.length === 0 ? (
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-12 text-center">
                  <p className="text-base font-semibold text-[#0F172A]">No matching service centres</p>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Adjust your search term or category filter to see open queues.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('All');
                      setSearch('');
                    }}
                    className="mt-4 h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {filteredCentres.map((centre) => (
                    <article
                      key={centre.id}
                      className="flex flex-col overflow-hidden rounded-lg border border-[#E2E8F0] bg-white"
                    >
                      <div className="aspect-[16/9] w-full overflow-hidden bg-[#E6EEF0]">
                        <CentreImage
                          src={centre.imageUrl}
                          alt={`${centre.name} interior lobby`}
                          category={centre.category}
                          className="h-full w-full"
                        />
                      </div>

                      <div className="border-b border-[#E2E8F0] px-6 py-5">
                        <h3 className="text-lg font-bold text-[#0F172A]">{centre.name}</h3>
                        <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                          {centre.category} · {centre.address}, {centre.city} · {centre.openingTime}–
                          {centre.closingTime}
                        </p>
                        <p className="mt-2 text-xs text-[#334155] font-mono tabular-nums">
                          {centre.waitingTotal} waiting · {centre.onlineCounters}/{centre.totalCounters}{' '}
                          counters online · {centre.servedToday} served today
                        </p>
                      </div>

                      <div className="divide-y divide-[#E2E8F0] px-6">
                        {centre.services.map((svc) => {
                          const existing = activeTokenByService.get(svc.id);
                          const isFull = svc.issuedToday >= svc.maxDailyTokens;
                          return (
                            <div
                              key={svc.id}
                              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#0F172A]">{svc.name}</p>
                                <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                                  Serving{' '}
                                  <span className="font-mono font-semibold text-[#0F172A]">
                                    {svc.currentServingToken ?? '—'}
                                  </span>{' '}
                                  ·{' '}
                                  <span className="font-mono">{svc.waitingCount}</span> waiting · Est.{' '}
                                  <span className="font-mono font-semibold text-[#0F172A]">
                                    {svc.onlineCounters === 0
                                      ? 'Paused'
                                      : formatDuration(svc.estimatedWaitSeconds)}
                                  </span>
                                </p>
                              </div>

                              <div className="shrink-0">
                                {existing ? (
                                  <button
                                    type="button"
                                    onClick={() => onChangeTab('my-queue')}
                                    className="h-9 rounded-md border border-[#0F4C5C] bg-[#EEF5F7] px-3.5 font-mono text-xs font-semibold text-[#0F4C5C] hover:bg-[#E1EEF2] whitespace-nowrap shrink-0"
                                  >
                                    Ticket {existing.tokenNumber}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isFull}
                                    onClick={() => openJoinModal(centre, svc)}
                                    className="h-9 rounded-md bg-[#0F4C5C] px-4 text-xs font-semibold text-white hover:bg-[#0B3A47] disabled:bg-[#94A3B8] whitespace-nowrap shrink-0"
                                  >
                                    {isFull ? 'Queue full' : 'Join queue'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'my-queue' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">My active queue</h1>
                <p className="mt-1 text-sm text-[#64748B]">
                  Positions and waiting-time estimates update automatically via WebSocket.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeTab('centres')}
                className="h-10 rounded-md border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                Browse service centres
              </button>
            </div>

            {!user ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-12 text-center">
                <h2 className="text-lg font-semibold text-[#0F172A]">Sign in to track your digital tokens</h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-[#64748B]">
                  Once signed in as a customer, your issued tokens, live counter assignment, and approaching-turn notifications appear here.
                </p>
                <div className="mt-5 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onRequestAuth('login')}
                    className="h-10 rounded-md bg-[#0F4C5C] px-5 text-sm font-semibold text-white hover:bg-[#0B3A47]"
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestAuth('register')}
                    className="h-10 rounded-md border border-[#CBD5E1] bg-white px-5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    Create account
                  </button>
                </div>
              </div>
            ) : loadingCustomer && activeTokens.length === 0 ? (
              <div className="h-64 animate-pulse rounded-lg bg-[#E2E8F0]" />
            ) : activeTokens.length === 0 ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-white px-6 py-10 text-center sm:px-12">
                <img
                  src={emptyQueueImage}
                  alt="An unused digital queue ticket"
                  className="mx-auto mb-4 h-32 w-40 object-contain"
                />
                <h2 className="text-lg font-semibold text-[#0F172A]">No active tokens right now</h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Pick any open service centre to join a virtual line and hold your spot remotely.
                </p>
                <button
                  type="button"
                  onClick={() => onChangeTab('centres')}
                  className="mt-5 h-10 rounded-md bg-[#0F4C5C] px-5 text-sm font-semibold text-white hover:bg-[#0B3A47]"
                >
                  Join a queue
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {activeTokens.map((token) => {
                  const isCalled = token.status === 'CALLED' || token.status === 'SERVING';
                  const progressPct = isCalled
                    ? 100
                    : token.waitingInService > 0 && token.queuePosition !== null
                      ? Math.max(
                          12,
                          Math.round(
                            ((token.waitingInService - token.queuePosition + 1) /
                              token.waitingInService) *
                              92
                          )
                        )
                      : 50;

                  return (
                    <article
                      key={token.id}
                      className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white"
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-12">
                        <div
                          className={`flex flex-col justify-between p-8 text-white lg:col-span-4 ${
                            isCalled ? 'bg-[#0F4C5C]' : 'bg-[#0B1922]'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2 text-xs text-[#CBD5E1]">
                            <span>Digital token</span>
                            <span className="font-mono tabular-nums">{token.operatingDate}</span>
                          </div>
                          <div className="my-6">
                            <p className="font-mono text-5xl font-semibold tracking-tight text-white tabular-nums">
                              {token.tokenNumber}
                            </p>
                            <p className="mt-2 text-sm text-[#E2E8F0]">
                              {isCalled
                                ? `Proceed to ${token.counterName} (${token.counterCode})`
                                : token.queuePosition === 1
                                  ? 'You are next in line'
                                  : `Position #${token.queuePosition ?? '—'} in queue`}
                            </p>
                            {token.recallCount > 0 && isCalled && (
                              <p className="mt-1 text-xs font-semibold text-[#FDE68A]">
                                Recalled {token.recallCount} {token.recallCount === 1 ? 'time' : 'times'} — please report promptly
                              </p>
                            )}
                          </div>
                          <p className="text-xs text-[#CBD5E1]">
                            {priorityLabel(token.priorityLevel)} lane · Issued {formatTime(token.joinedAt)}
                          </p>
                        </div>

                        <div className="flex flex-col justify-between p-8 lg:col-span-8">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <h2 className="text-xl font-bold text-[#0F172A]">
                                {token.serviceName}
                              </h2>
                              <p className="mt-1 text-sm text-[#64748B]">
                                {token.centreName} · {token.centreAddress}
                              </p>
                            </div>
                            <span className={`text-sm ${tokenStatusTextClass(token.status)}`}>
                              {tokenStatusLabel(token.status)}
                            </span>
                          </div>

                          <div className="my-7 grid grid-cols-2 gap-6 border-y border-[#E2E8F0] py-5 sm:grid-cols-4">
                            <div>
                              <p className="text-xs text-[#64748B]">Now serving</p>
                              <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                                {isCalled ? token.tokenNumber : token.currentServingToken ?? '—'}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-[#64748B]">Queue position</p>
                              <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                                {isCalled ? 'Now' : `#${token.queuePosition ?? '—'}`}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-[#64748B]">Ahead of you</p>
                              <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                                {isCalled ? 0 : token.aheadCount ?? 0}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-[#64748B]">Estimated wait</p>
                              <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                                {isCalled
                                  ? '0 min'
                                  : token.onlineCounters === 0
                                    ? 'Paused'
                                    : formatDuration(token.estimatedWaitSeconds)}
                              </p>
                            </div>
                          </div>

                          <div className="space-y-4">
                            <div>
                              <div className="mb-1.5 flex items-center justify-between text-xs text-[#64748B]">
                                <span>Queue progress</span>
                                <span className="font-mono tabular-nums">
                                  {token.waitingInService} waiting · {token.onlineCounters} online{' '}
                                  {token.onlineCounters === 1 ? 'counter' : 'counters'}
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                                <div
                                  className="h-full rounded-full bg-[#0F4C5C] transition-[width] duration-300"
                                  style={{ width: `${progressPct}%` }}
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                              <p className="text-xs text-[#64748B]">
                                {token.priorityReason
                                  ? `Note: ${token.priorityReason}`
                                  : token.onlineCounters === 0
                                    ? 'All counters for this service are temporarily paused. Your spot is held.'
                                    : 'You will receive an in-app alert when your turn is next.'}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelError(null);
                                  setCancelTarget(token);
                                }}
                                className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#B91C1C] hover:border-[#FCA5A5] hover:bg-[#FEF2F2] whitespace-nowrap shrink-0"
                              >
                                Cancel token
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'history' && (
          <section className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Queue history</h1>
              <p className="mt-1 text-sm text-[#64748B]">
                Completed, skipped, and cancelled tokens recorded on your account.
              </p>
            </div>

            {!user ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-12 text-center">
                <p className="text-base font-semibold text-[#0F172A]">Sign in to review past visits</p>
                <p className="mt-1 text-sm text-[#64748B]">
                  Your previous tokens along with wait and service durations are saved per visit.
                </p>
                <button
                  type="button"
                  onClick={() => onRequestAuth('login')}
                  className="mt-4 h-10 rounded-md bg-[#0F4C5C] px-5 text-sm font-semibold text-white hover:bg-[#0B3A47]"
                >
                  Sign in
                </button>
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-12 text-center">
                <p className="text-base font-semibold text-[#0F172A]">No completed visits yet</p>
                <p className="mt-1 text-sm text-[#64748B]">
                  Once a token is served, skipped, or cancelled it appears in this log.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                      <th className="px-5 py-3">Token</th>
                      <th className="px-5 py-3">Service centre</th>
                      <th className="px-5 py-3">Service</th>
                      <th className="px-5 py-3">Lane</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Wait time</th>
                      <th className="px-5 py-3 text-right">Service time</th>
                      <th className="px-5 py-3 text-right">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {history.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-5 py-3 font-mono font-semibold text-[#0F172A] tabular-nums">
                          {item.tokenNumber}
                        </td>
                        <td className="px-5 py-3 text-[#0F172A]">{item.centreName}</td>
                        <td className="px-5 py-3 text-[#475569]">{item.serviceName}</td>
                        <td className={`px-5 py-3 text-xs ${priorityTextClass(item.priorityLevel)}`}>
                          {priorityLabel(item.priorityLevel)}
                        </td>
                        <td className={`px-5 py-3 text-xs ${tokenStatusTextClass(item.finalStatus)}`}>
                          {tokenStatusLabel(item.finalStatus)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                          {formatDuration(item.waitSeconds)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                          {item.finalStatus === 'SERVED' ? formatDuration(item.serviceSeconds) : '—'}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-[#64748B] tabular-nums">
                          {formatDateTime(item.completedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'board' && <LobbyBoardView board={board} loading={loadingPublic} />}
      </main>

      <footer className="mt-16 border-t border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-[#64748B]">
          <span>QueueLess Virtual Queue Management</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onChangeTab('board')}
              className="hover:text-[#0F172A]"
            >
              Lobby board
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => onRequestAuth('login')}
                className="hover:text-[#0F172A]"
              >
                Staff & admin sign in
              </button>
            )}
          </div>
        </div>
      </footer>

      <ModalFrame
        open={Boolean(effectiveJoinTarget)}
        title={effectiveJoinTarget ? `Join ${effectiveJoinTarget.service.name}` : 'Join queue'}
        description={
          effectiveJoinTarget
            ? `${effectiveJoinTarget.centre.name} · ${effectiveJoinTarget.service.description}`
            : undefined
        }
        onClose={closeJoinModal}
      >
        {effectiveJoinTarget && (
          <form onSubmit={handleConfirmJoin} className="space-y-5">
            <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] border-y border-[#E2E8F0] py-3.5 text-center">
              <div>
                <p className="text-xs text-[#64748B]">Now serving</p>
                <p className="mt-0.5 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                  {effectiveJoinTarget.service.currentServingToken ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B]">Waiting</p>
                <p className="mt-0.5 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                  {effectiveJoinTarget.service.waitingCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B]">Est. wait</p>
                <p className="mt-0.5 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                  {effectiveJoinTarget.service.onlineCounters === 0
                    ? 'Paused'
                    : formatDuration(effectiveJoinTarget.service.estimatedWaitSeconds)}
                </p>
              </div>
            </div>

            {effectiveJoinTarget.service.priorityEnabled && (
              <fieldset className="space-y-2.5">
                <legend className="text-sm font-semibold text-[#0F172A]">Queue lane</legend>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'NORMAL', label: 'Standard' },
                      { value: 'PRIORITY', label: 'Priority' },
                      { value: 'EMERGENCY', label: 'Emergency' },
                    ] as const
                  ).map((option) => {
                    const selected = priorityLevel === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          setPriorityLevel(option.value);
                          setJoinError(null);
                        }}
                        className={`h-10 rounded-md border text-sm font-semibold ${
                          selected
                            ? 'border-[#0F4C5C] bg-[#EEF5F7] text-[#0F4C5C]'
                            : 'border-[#CBD5E1] bg-white text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#64748B]">
                  Priority serves senior citizens, expectant mothers, and accessibility accommodations (balanced against standard callers using a {effectiveJoinTarget.centre.priorityRatio}:1 fairness limit).
                </p>
              </fieldset>
            )}

            {priorityLevel !== 'NORMAL' && (
              <div>
                <label htmlFor="join-reason" className="block text-sm font-semibold text-[#0F172A]">
                  Reason {priorityLevel === 'EMERGENCY' ? '(required)' : '(optional)'}
                </label>
                <input
                  id="join-reason"
                  type="text"
                  maxLength={240}
                  value={priorityReason}
                  onChange={(e) => setPriorityReason(e.target.value)}
                  placeholder={
                    priorityLevel === 'EMERGENCY'
                      ? 'Briefly describe the urgent circumstance'
                      : 'e.g. Mobility assistance or senior lane'
                  }
                  className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F4C5C] focus:outline-none"
                />
              </div>
            )}

            {joinError && (
              <p className="text-sm font-medium text-[#B91C1C]" role="alert">
                {joinError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={closeJoinModal}
                disabled={joinBusy}
                className="h-10 rounded-md border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={joinBusy}
                className="h-10 rounded-md bg-[#0F4C5C] px-5 text-sm font-semibold text-white hover:bg-[#0B3A47] disabled:opacity-50"
              >
                {joinBusy ? 'Issuing token...' : 'Confirm & get token'}
              </button>
            </div>
          </form>
        )}
      </ModalFrame>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={cancelTarget ? `Cancel token ${cancelTarget.tokenNumber}?` : 'Cancel token?'}
        message="Cancelled tokens cannot automatically re-enter the active queue. You would need to take a new token at the end of the line."
        confirmLabel="Yes, cancel token"
        destructive
        busy={cancelBusy}
        error={cancelError}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
