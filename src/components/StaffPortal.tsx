import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { LobbyBoardDTO, StaffWorkspaceDTO, UserDTO } from '../../shared/types';
import { ApiError, apiRequest } from '../lib/api';
import {
  counterStatusLabel,
  counterStatusTextClass,
  formatDuration,
  formatTime,
  priorityLabel,
  priorityTextClass,
  tokenStatusLabel,
  tokenStatusTextClass,
} from '../lib/format';
import type { SocketConnectionState } from '../lib/useQueueSocket';
import { ConfirmDialog, ModalFrame } from './ConfirmDialog';
import { LobbyBoardView } from './LobbyBoardView';

interface StaffPortalProps {
  user: UserDTO;
  workspace: StaffWorkspaceDTO | null;
  board: LobbyBoardDTO | null;
  loading: boolean;
  socketState: SocketConnectionState;
  onWorkspaceUpdated: (ws: StaffWorkspaceDTO) => void;
  onRefreshAll: () => Promise<void>;
  onSignOut: () => void;
  onToast: (message: string) => void;
}

export function StaffPortal({
  user,
  workspace,
  board,
  loading,
  socketState,
  onWorkspaceUpdated,
  onRefreshAll,
  onSignOut,
  onToast,
}: StaffPortalProps) {
  const [section, setSection] = useState<'desk' | 'board'>('desk');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [skipDialogOpen, setSkipDialogOpen] = useState(false);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [reassignMode, setReassignMode] = useState<'queue' | 'counter'>('queue');
  const [targetCounterId, setTargetCounterId] = useState<string>('');

  const counter = workspace?.counter ?? null;
  const hasActiveToken = Boolean(counter?.currentTokenId && counter?.currentTokenNumber);

  const runCounterAction = async (
    label: string,
    endpoint: string,
    method: 'POST' | 'PATCH' = 'POST',
    body?: unknown
  ) => {
    setBusyAction(label);
    setActionError(null);
    try {
      const res = await apiRequest<{ workspace: StaffWorkspaceDTO }>(endpoint, { method, body });
      onWorkspaceUpdated(res.workspace);
      await onRefreshAll();
      return true;
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Counter operation failed.');
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const handleCallNext = async () => {
    const ok = await runCounterAction('call', '/api/staff/counter/call-next');
    if (ok) onToast('Next customer called to your counter.');
  };

  const handleMarkServed = async () => {
    if (!counter?.currentTokenId) return;
    const tokenNum = counter.currentTokenNumber;
    const ok = await runCounterAction('serve', '/api/staff/counter/serve', 'POST', {
      tokenId: counter.currentTokenId,
    });
    if (ok) onToast(`Token ${tokenNum} marked as served.`);
  };

  const handleRecall = async () => {
    if (!counter?.currentTokenNumber) return;
    const tokenNum = counter.currentTokenNumber;
    const ok = await runCounterAction('recall', '/api/staff/counter/recall');
    if (ok) onToast(`Recall notification dispatched for ${tokenNum}.`);
  };

  const handleConfirmSkip = async () => {
    if (!counter?.currentTokenId) return;
    const tokenNum = counter.currentTokenNumber;
    const ok = await runCounterAction('skip', '/api/staff/counter/skip', 'POST', {
      tokenId: counter.currentTokenId,
      notes: 'Customer did not respond at counter',
    });
    if (ok) {
      setSkipDialogOpen(false);
      onToast(`Token ${tokenNum} skipped.`);
    }
  };

  const handleTogglePause = async () => {
    if (!counter) return;
    const nextStatus = counter.status === 'ONLINE' ? 'PAUSED' : 'ONLINE';
    const ok = await runCounterAction('status', '/api/staff/counter/status', 'PATCH', {
      status: nextStatus,
    });
    if (ok) {
      onToast(nextStatus === 'PAUSED' ? 'Counter paused.' : 'Counter resumed and online.');
    }
  };

  const handleOpenOffline = () => {
    if (!counter) return;
    setActionError(null);
    const firstAlt = workspace?.alternativeCounters[0];
    if (firstAlt) {
      setReassignMode('counter');
      setTargetCounterId(String(firstAlt.id));
    } else {
      setReassignMode('queue');
      setTargetCounterId('');
    }
    setOfflineModalOpen(true);
  };

  const handleConfirmOffline = async () => {
    if (!counter) return;
    const body = hasActiveToken
      ? reassignMode === 'counter' && targetCounterId
        ? { status: 'OFFLINE', reassignCounterId: Number(targetCounterId) }
        : { status: 'OFFLINE', returnTokenToQueue: true }
      : { status: 'OFFLINE' };
    const ok = await runCounterAction('offline', '/api/staff/counter/status', 'PATCH', body);
    if (ok) {
      setOfflineModalOpen(false);
      onToast(`Counter ${counter.code} taken offline.`);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-6">
          <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
            QueueLess
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Staff navigation" className="space-y-1 p-3">
          {(
            [
              { id: 'desk', label: 'Counter desk' },
              { id: 'board', label: 'Lobby display' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileNavOpen(false);
              }}
              className={`flex h-10 w-full items-center rounded-md px-3 text-left text-sm font-semibold ${
                section === item.id
                  ? 'bg-[#EEF5F7] text-[#0F4C5C]'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {counter && (
          <div className="mx-3 mt-4 border-t border-[#E2E8F0] px-3 pt-4 text-xs">
            <p className="text-[#64748B]">Assigned counter</p>
            <p className="mt-1 font-mono text-sm font-semibold text-[#0F172A]">{counter.code}</p>
            <p className="mt-0.5 text-[#334155]">{counter.name}</p>
            <p className="mt-0.5 text-[#64748B]">{counter.centreName}</p>
            <p className={`mt-2 ${counterStatusTextClass(counter.status)}`}>
              {counterStatusLabel(counter.status)}
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-[#E2E8F0] p-4">
        <p className="truncate text-sm font-semibold text-[#0F172A]">{user.fullName}</p>
        <p className="truncate text-xs text-[#64748B]">Counter staff · {user.email}</p>
        <button
          type="button"
          onClick={onSignOut}
          className="mt-3 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F8FA] text-[#0F172A]">
      <aside className="hidden w-64 shrink-0 border-r border-[#E2E8F0] bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside className="h-full w-64 bg-white" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-[#CBD5E1] text-[#0F172A] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <p className="truncate text-sm text-[#64748B]">
              <span>Staff</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span className="font-semibold text-[#0F172A]">
                {section === 'desk'
                  ? counter
                    ? `${counter.code} — ${counter.serviceName}`
                    : 'Counter desk'
                  : 'Lobby display'}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B] whitespace-nowrap">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketState === 'connected' ? 'bg-[#15803D]' : 'bg-[#B45309]'
                }`}
              />
              {socketState === 'connected' ? 'Live' : 'Reconnecting'}
            </span>
            {counter && section === 'desk' && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleTogglePause}
                className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {counter.status === 'ONLINE' ? 'Pause counter' : 'Resume counter'}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-6 py-8">
          <div className="mx-auto max-w-6xl space-y-8">
            {section === 'board' ? (
              <LobbyBoardView board={board} loading={loading} />
            ) : loading && !workspace ? (
              <div className="h-72 animate-pulse rounded-lg bg-[#E2E8F0]" />
            ) : !counter ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-12 text-center">
                <h1 className="text-xl font-bold text-[#0F172A]">No counter assigned yet</h1>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#64748B]">
                  Your staff login is active, but an administrator has not assigned a service counter to {user.email}. Once assigned, reload or wait for live sync.
                </p>
                <button
                  type="button"
                  onClick={() => void onRefreshAll()}
                  className="mt-5 h-10 rounded-md bg-[#0F4C5C] px-5 text-sm font-semibold text-white hover:bg-[#0B3A47]"
                >
                  Refresh assignment
                </button>
              </div>
            ) : (
              <>
                {actionError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
                  >
                    {actionError}
                  </div>
                )}

                <div className="grid grid-cols-2 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="px-6 py-4">
                    <p className="text-xs text-[#64748B]">Counter status</p>
                    <p className={`mt-1 text-lg ${counterStatusTextClass(counter.status)}`}>
                      {counterStatusLabel(counter.status)}
                    </p>
                  </div>
                  <div className="px-6 py-4">
                    <p className="text-xs text-[#64748B]">Waiting in queue</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                      {workspace?.waitingQueue.length ?? 0}
                    </p>
                  </div>
                  <div className="px-6 py-4">
                    <p className="text-xs text-[#64748B]">Served today (desk)</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                      {counter.servedToday}
                    </p>
                  </div>
                  <div className="px-6 py-4">
                    <p className="text-xs text-[#64748B]">Priority streak</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                      {counter.priorityStreak}/{workspace?.priorityRatio ?? 2}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                  <section className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white lg:col-span-5">
                    <div className="bg-[#0B1922] p-8 text-white">
                      <div className="flex items-baseline justify-between gap-2 text-xs text-[#94B8C4]">
                        <span>{counter.name}</span>
                        <span className="font-mono tabular-nums">{counter.code}</span>
                      </div>
                      <p className="mt-6 text-xs text-[#94B8C4]">Current serving token</p>
                      <p className="mt-1 font-mono text-6xl font-semibold tracking-tight text-white tabular-nums">
                        {counter.currentTokenNumber ?? '—'}
                      </p>

                      {hasActiveToken ? (
                        <div className="mt-5 space-y-1 text-sm text-[#E2E8F0]">
                          <p className="font-semibold">{counter.currentTokenCustomerName}</p>
                          <p className="text-xs text-[#94B8C4] tabular-nums">
                            {counter.currentTokenPriority
                              ? `${priorityLabel(counter.currentTokenPriority)} lane`
                              : 'Standard lane'}{' '}
                            · Called {formatTime(counter.currentTokenCalledAt)}
                            {counter.currentTokenRecallCount > 0
                              ? ` · Recalled ×${counter.currentTokenRecallCount}`
                              : ''}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-5 text-sm text-[#94B8C4]">
                          {counter.status === 'ONLINE'
                            ? 'Desk is idle. Call the next customer when ready.'
                            : `Desk is ${counter.status.toLowerCase()}. Resume counter to resume calling.`}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3 p-6">
                      {!hasActiveToken ? (
                        <button
                          type="button"
                          disabled={
                            busyAction !== null ||
                            counter.status !== 'ONLINE' ||
                            (workspace?.waitingQueue.length ?? 0) === 0
                          }
                          onClick={handleCallNext}
                          className="h-11 w-full rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] disabled:bg-[#94A3B8]"
                        >
                          {busyAction === 'call' ? 'Calling next...' : 'Call next customer'}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={handleMarkServed}
                            className="h-11 w-full rounded-md bg-[#15803D] px-4 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                          >
                            {busyAction === 'serve' ? 'Saving...' : 'Mark as served'}
                          </button>
                          <div className="grid grid-cols-2 gap-3">
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={handleRecall}
                              className="h-10 rounded-md border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
                            >
                              {busyAction === 'recall' ? 'Recalling...' : 'Recall token'}
                            </button>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => setSkipDialogOpen(true)}
                              className="h-10 rounded-md border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#B45309] hover:bg-[#FFFBEB] disabled:opacity-50"
                            >
                              Skip no-show
                            </button>
                          </div>
                        </>
                      )}

                      <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-4 text-xs">
                        <span className="text-[#64748B]">Counter downtime</span>
                        {counter.status === 'OFFLINE' ? (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={handleTogglePause}
                            className="font-semibold text-[#0F4C5C] hover:underline"
                          >
                            Bring counter online
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={handleOpenOffline}
                            className="font-semibold text-[#B91C1C] hover:underline"
                          >
                            Set offline / reassign
                          </button>
                        )}
                      </div>
                    </div>
                  </section>

                  <section className="rounded-lg border border-[#E2E8F0] bg-white lg:col-span-7">
                    <div className="flex items-baseline justify-between border-b border-[#E2E8F0] px-6 py-4">
                      <div>
                        <h2 className="text-base font-semibold text-[#0F172A]">Next waiting customers</h2>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          Ordered by dispatch priority with {workspace?.priorityRatio ?? 2}:1 anti-starvation balance.
                        </p>
                      </div>
                      <span className="font-mono text-xs text-[#64748B] tabular-nums">
                        {workspace?.waitingQueue.length ?? 0} total
                      </span>
                    </div>

                    {!workspace || workspace.waitingQueue.length === 0 ? (
                      <div className="p-10 text-center text-sm text-[#64748B]">
                        No customers are currently waiting for {counter.serviceName}.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                              <th className="px-5 py-3">Pos</th>
                              <th className="px-5 py-3">Token</th>
                              <th className="px-5 py-3">Customer</th>
                              <th className="px-5 py-3">Lane</th>
                              <th className="px-5 py-3 text-right">Joined</th>
                              <th className="px-5 py-3 text-right">Est. wait</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {workspace.waitingQueue.map((item) => (
                              <tr key={item.id} className="hover:bg-[#F8FAFC]">
                                <td className="px-5 py-3 font-mono text-xs text-[#64748B] tabular-nums">
                                  #{item.queuePosition}
                                </td>
                                <td className="px-5 py-3 font-mono font-semibold text-[#0F172A] tabular-nums">
                                  {item.tokenNumber}
                                </td>
                                <td className="px-5 py-3">
                                  <p className="text-[#0F172A]">{item.customerName}</p>
                                  {item.priorityReason && (
                                    <p className="text-xs text-[#64748B]">{item.priorityReason}</p>
                                  )}
                                </td>
                                <td className={`px-5 py-3 text-xs ${priorityTextClass(item.priorityLevel)}`}>
                                  {priorityLabel(item.priorityLevel)}
                                </td>
                                <td className="px-5 py-3 text-right font-mono text-xs text-[#64748B] tabular-nums">
                                  {formatTime(item.joinedAt)}
                                </td>
                                <td className="px-5 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                                  {formatDuration(item.estimatedWaitSeconds)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>

                <section className="rounded-lg border border-[#E2E8F0] bg-white">
                  <div className="border-b border-[#E2E8F0] px-6 py-4">
                    <h2 className="text-base font-semibold text-[#0F172A]">Handled today at {counter.code}</h2>
                  </div>
                  {!workspace || workspace.recentCompleted.length === 0 ? (
                    <p className="px-6 py-8 text-sm text-[#64748B]">
                      No tokens completed at this counter today.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                            <th className="px-5 py-3">Token</th>
                            <th className="px-5 py-3">Customer</th>
                            <th className="px-5 py-3">Outcome</th>
                            <th className="px-5 py-3 text-right">Wait</th>
                            <th className="px-5 py-3 text-right">Service</th>
                            <th className="px-5 py-3 text-right">Completed</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {workspace.recentCompleted.map((row) => (
                            <tr key={row.id} className="hover:bg-[#F8FAFC]">
                              <td className="px-5 py-2.5 font-mono font-semibold text-[#0F172A] tabular-nums">
                                {row.tokenNumber}
                              </td>
                              <td className="px-5 py-2.5 text-[#0F172A]">{row.customerName}</td>
                              <td className={`px-5 py-2.5 text-xs ${tokenStatusTextClass(row.finalStatus)}`}>
                                {tokenStatusLabel(row.finalStatus)}
                              </td>
                              <td className="px-5 py-2.5 text-right font-mono text-xs text-[#475569] tabular-nums">
                                {formatDuration(row.waitSeconds)}
                              </td>
                              <td className="px-5 py-2.5 text-right font-mono text-xs text-[#475569] tabular-nums">
                                {row.finalStatus === 'SERVED' ? formatDuration(row.serviceSeconds) : '—'}
                              </td>
                              <td className="px-5 py-2.5 text-right font-mono text-xs text-[#64748B] tabular-nums">
                                {formatTime(row.completedAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </main>
      </div>

      <ConfirmDialog
        open={skipDialogOpen}
        title={counter?.currentTokenNumber ? `Skip token ${counter.currentTokenNumber}?` : 'Skip token?'}
        message="The customer will be notified that no response was received and the token will be closed as skipped. This updates remaining queue positions immediately."
        confirmLabel="Skip token"
        busy={busyAction === 'skip'}
        error={actionError}
        onConfirm={handleConfirmSkip}
        onCancel={() => setSkipDialogOpen(false)}
      />

      <ModalFrame
        open={offlineModalOpen}
        title={counter ? `Take counter ${counter.code} offline` : 'Take counter offline'}
        description={
          hasActiveToken
            ? `Token ${counter?.currentTokenNumber} is currently assigned here. Choose how to hand it off safely.`
            : 'Offline counters are excluded from waiting-time divisors until brought back online.'
        }
        onClose={() => setOfflineModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          {hasActiveToken && (
            <div className="space-y-3">
              {workspace && workspace.alternativeCounters.length > 0 && (
                <label className="flex items-start gap-2.5 text-sm text-[#0F172A]">
                  <input
                    type="radio"
                    name="reassignMode"
                    checked={reassignMode === 'counter'}
                    onChange={() => setReassignMode('counter')}
                    className="mt-1 accent-[#0F4C5C]"
                  />
                  <span className="flex-1">
                    <span className="font-semibold">Transfer to an idle online counter</span>
                    <select
                      value={targetCounterId}
                      onChange={(e) => {
                        setReassignMode('counter');
                        setTargetCounterId(e.target.value);
                      }}
                      className="mt-2 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-sm"
                    >
                      {workspace.alternativeCounters.map((alt) => (
                        <option key={alt.id} value={alt.id}>
                          {alt.code} — {alt.name}
                          {alt.staffName ? ` (${alt.staffName})` : ''}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
              )}

              <label className="flex items-start gap-2.5 text-sm text-[#0F172A]">
                <input
                  type="radio"
                  name="reassignMode"
                  checked={reassignMode === 'queue'}
                  onChange={() => setReassignMode('queue')}
                  className="mt-1 accent-[#0F4C5C]"
                />
                <span>
                  <span className="font-semibold">Return token to front of queue</span>
                  <span className="block text-xs text-[#64748B]">
                    Preserves the customer’s original join timestamp and notifies them automatically.
                  </span>
                </span>
              </label>
            </div>
          )}

          {actionError && <p className="text-sm font-medium text-[#B91C1C]">{actionError}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setOfflineModalOpen(false)}
              className="h-10 rounded-md border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyAction === 'offline'}
              onClick={handleConfirmOffline}
              className="h-10 rounded-md bg-[#B91C1C] px-4 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50"
            >
              {busyAction === 'offline' ? 'Updating...' : 'Set offline'}
            </button>
          </div>
        </div>
      </ModalFrame>
    </div>
  );
}
