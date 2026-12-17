import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Download, Menu, Plus, Search, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AdminOverviewDTO,
  CounterDTO,
  CounterStatus,
  LobbyBoardDTO,
  PriorityLevel,
  QueueEventDTO,
  QueueTokenDTO,
  ReportSummaryDTO,
  ServiceCentreDTO,
  ServiceSummaryDTO,
  UserDTO,
} from '../../shared/types';
import { apiDownloadText, ApiError, apiRequest } from '../lib/api';
import {
  counterStatusLabel,
  counterStatusTextClass,
  eventTypeLabel,
  formatDateTime,
  formatDuration,
  formatShortDate,
  formatTime,
  priorityLabel,
  priorityTextClass,
  tokenStatusLabel,
  tokenStatusTextClass,
} from '../lib/format';
import type { SocketConnectionState } from '../lib/useQueueSocket';
import { AdminArchitectureTab } from './AdminArchitectureTab';
import { ConfirmDialog, ModalFrame } from './ConfirmDialog';
import { LobbyBoardView } from './LobbyBoardView';

type AdminSection =
  | 'overview'
  | 'queues'
  | 'centres'
  | 'services'
  | 'counters'
  | 'accounts'
  | 'audit'
  | 'reports'
  | 'board'
  | 'architecture';

interface AdminPortalProps {
  user: UserDTO;
  board: LobbyBoardDTO | null;
  socketState: SocketConnectionState;
  refreshTick: number;
  onRefreshPublic: () => Promise<void>;
  onSignOut: () => void;
  onToast: (message: string) => void;
}

const NAV_ITEMS: Array<{ id: AdminSection; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'queues', label: 'Live queues' },
  { id: 'centres', label: 'Service centres' },
  { id: 'services', label: 'Services' },
  { id: 'counters', label: 'Counters' },
  { id: 'accounts', label: 'Accounts & staff' },
  { id: 'audit', label: 'Audit log' },
  { id: 'reports', label: 'Reports' },
  { id: 'board', label: 'Lobby display' },
  { id: 'architecture', label: 'Schema & API' },
];

export function AdminPortal({
  user,
  board,
  socketState,
  refreshTick,
  onRefreshPublic,
  onSignOut,
  onToast,
}: AdminPortalProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null);
  const [centres, setCentres] = useState<ServiceCentreDTO[]>([]);
  const [counters, setCounters] = useState<CounterDTO[]>([]);
  const [queues, setQueues] = useState<QueueTokenDTO[]>([]);
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [events, setEvents] = useState<QueueEventDTO[]>([]);
  const [report, setReport] = useState<ReportSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [queueStatusFilter, setQueueStatusFilter] = useState<string>('ACTIVE');
  const [queueCentreFilter, setQueueCentreFilter] = useState<string>('');
  const [queueSearch, setQueueSearch] = useState('');
  const [accountRoleFilter, setAccountRoleFilter] = useState<string>('ALL');
  const [accountSearch, setAccountSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState<string>('ALL');
  const [reportRange, setReportRange] = useState<'daily' | 'weekly'>('daily');

  const [centreModal, setCentreModal] = useState<{ open: boolean; editing: ServiceCentreDTO | null }>({
    open: false,
    editing: null,
  });
  const [centreForm, setCentreForm] = useState({
    code: '',
    name: '',
    category: 'Healthcare',
    address: '',
    city: '',
    openingTime: '08:00',
    closingTime: '17:00',
    priorityRatio: '2',
  });

  const [serviceModal, setServiceModal] = useState<{
    open: boolean;
    editing: (ServiceSummaryDTO & { centreName: string }) | null;
  }>({ open: false, editing: null });
  const [serviceForm, setServiceForm] = useState({
    centreId: '',
    code: '',
    name: '',
    description: '',
    prefix: '',
    avgServiceMinutes: '6',
    maxDailyTokens: '250',
    priorityEnabled: true,
  });

  const [counterModal, setCounterModal] = useState<{ open: boolean; editing: CounterDTO | null }>({
    open: false,
    editing: null,
  });
  const [counterForm, setCounterForm] = useState({
    centreId: '',
    serviceId: '',
    staffUserId: '',
    code: '',
    name: '',
  });

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    counterId: '',
  });

  const [priorityTarget, setPriorityTarget] = useState<QueueTokenDTO | null>(null);
  const [priorityNext, setPriorityNext] = useState<PriorityLevel>('PRIORITY');
  const [priorityReason, setPriorityReason] = useState('');

  const [cancelTarget, setCancelTarget] = useState<QueueTokenDTO | null>(null);
  const [offlineCounter, setOfflineCounter] = useState<CounterDTO | null>(null);
  const [offlineMode, setOfflineMode] = useState<'queue' | 'counter'>('queue');
  const [offlineTargetId, setOfflineTargetId] = useState('');
  const [toggleUserTarget, setToggleUserTarget] = useState<UserDTO | null>(null);

  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchAdminData = useCallback(async () => {
    try {
      setLoadError(null);
      const qParams = new URLSearchParams({ status: queueStatusFilter });
      if (queueCentreFilter) qParams.set('centreId', queueCentreFilter);

      const eParams = new URLSearchParams();
      if (auditFilter !== 'ALL') eParams.set('eventType', auditFilter);

      const [ov, ct, cn, qs, us, ev, rp] = await Promise.all([
        apiRequest<AdminOverviewDTO>('/api/admin/overview'),
        apiRequest<{ centres: ServiceCentreDTO[] }>('/api/admin/centres'),
        apiRequest<{ counters: CounterDTO[] }>('/api/admin/counters'),
        apiRequest<{ tokens: QueueTokenDTO[] }>(`/api/admin/queues?${qParams.toString()}`),
        apiRequest<{ users: UserDTO[] }>('/api/admin/users'),
        apiRequest<{ events: QueueEventDTO[] }>(`/api/admin/events?${eParams.toString()}`),
        apiRequest<ReportSummaryDTO>(`/api/admin/reports?range=${reportRange}`),
      ]);
      setOverview(ov);
      setCentres(ct.centres);
      setCounters(cn.counters);
      setQueues(qs.tokens);
      setUsers(us.users);
      setEvents(ev.events);
      setReport(rp);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [queueStatusFilter, queueCentreFilter, auditFilter, reportRange]);

  useEffect(() => {
    void fetchAdminData();
  }, [fetchAdminData, refreshTick]);

  const allServices = useMemo(
    () =>
      centres.flatMap((c) =>
        c.services.map((s) => ({
          ...s,
          centreName: c.name,
        }))
      ),
    [centres]
  );

  const staffUsers = useMemo(
    () => users.filter((u) => u.role === 'STAFF' && u.isActive),
    [users]
  );

  const filteredQueues = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    if (!q) return queues;
    return queues.filter(
      (t) =>
        t.tokenNumber.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.serviceName.toLowerCase().includes(q) ||
        t.centreName.toLowerCase().includes(q)
    );
  }, [queues, queueSearch]);

  const filteredUsers = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return users
      .filter((u) => accountRoleFilter === 'ALL' || u.role === accountRoleFilter)
      .filter((u) => {
        if (!q) return true;
        return u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      });
  }, [users, accountRoleFilter, accountSearch]);

  const refreshEverything = async () => {
    await Promise.all([fetchAdminData(), onRefreshPublic()]);
  };

  const openCreateCentre = () => {
    setFormError(null);
    setCentreForm({
      code: '',
      name: '',
      category: 'Healthcare',
      address: '',
      city: '',
      openingTime: '08:00',
      closingTime: '17:00',
      priorityRatio: '2',
    });
    setCentreModal({ open: true, editing: null });
  };

  const openEditCentre = (centre: ServiceCentreDTO) => {
    setFormError(null);
    setCentreForm({
      code: centre.code,
      name: centre.name,
      category: centre.category,
      address: centre.address,
      city: centre.city,
      openingTime: centre.openingTime,
      closingTime: centre.closingTime,
      priorityRatio: String(centre.priorityRatio),
    });
    setCentreModal({ open: true, editing: centre });
  };

  const handleSaveCentre = async (e: FormEvent) => {
    e.preventDefault();
    setFormBusy(true);
    setFormError(null);
    const payload = {
      code: centreForm.code.trim(),
      name: centreForm.name.trim(),
      category: centreForm.category,
      address: centreForm.address.trim(),
      city: centreForm.city.trim(),
      openingTime: centreForm.openingTime,
      closingTime: centreForm.closingTime,
      priorityRatio: Number(centreForm.priorityRatio),
    };
    try {
      if (centreModal.editing) {
        await apiRequest(`/api/admin/centres/${centreModal.editing.id}`, {
          method: 'PATCH',
          body: payload,
        });
        onToast(`Updated ${payload.name}.`);
      } else {
        await apiRequest('/api/admin/centres', { method: 'POST', body: payload });
        onToast(`Created service centre ${payload.name}.`);
      }
      setCentreModal({ open: false, editing: null });
      await refreshEverything();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save centre.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleToggleCentreActive = async (centre: ServiceCentreDTO) => {
    try {
      await apiRequest(`/api/admin/centres/${centre.id}`, {
        method: 'PATCH',
        body: { isActive: !centre.isActive },
      });
      await refreshEverything();
      onToast(`${centre.name} ${centre.isActive ? 'archived' : 're-activated'}.`);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Failed to update centre status.');
    }
  };

  const openCreateService = () => {
    setFormError(null);
    setServiceForm({
      centreId: centres[0] ? String(centres[0].id) : '',
      code: '',
      name: '',
      description: '',
      prefix: '',
      avgServiceMinutes: '6',
      maxDailyTokens: '250',
      priorityEnabled: true,
    });
    setServiceModal({ open: true, editing: null });
  };

  const openEditService = (svc: ServiceSummaryDTO & { centreName: string }) => {
    setFormError(null);
    setServiceForm({
      centreId: String(svc.centreId),
      code: svc.code,
      name: svc.name,
      description: svc.description,
      prefix: svc.prefix,
      avgServiceMinutes: String(Math.max(1, Math.round(svc.avgServiceSeconds / 60))),
      maxDailyTokens: String(svc.maxDailyTokens),
      priorityEnabled: svc.priorityEnabled,
    });
    setServiceModal({ open: true, editing: svc });
  };

  const handleSaveService = async (e: FormEvent) => {
    e.preventDefault();
    setFormBusy(true);
    setFormError(null);
    const avgSec = Math.max(60, Math.round(Number(serviceForm.avgServiceMinutes) * 60));
    try {
      if (serviceModal.editing) {
        await apiRequest(`/api/admin/services/${serviceModal.editing.id}`, {
          method: 'PATCH',
          body: {
            code: serviceForm.code.trim(),
            name: serviceForm.name.trim(),
            description: serviceForm.description.trim(),
            prefix: serviceForm.prefix.trim(),
            avgServiceSeconds: avgSec,
            maxDailyTokens: Number(serviceForm.maxDailyTokens),
            priorityEnabled: serviceForm.priorityEnabled,
          },
        });
        onToast(`Updated service ${serviceForm.name.trim()}.`);
      } else {
        await apiRequest('/api/admin/services', {
          method: 'POST',
          body: {
            centreId: Number(serviceForm.centreId),
            code: serviceForm.code.trim(),
            name: serviceForm.name.trim(),
            description: serviceForm.description.trim(),
            prefix: serviceForm.prefix.trim(),
            avgServiceSeconds: avgSec,
            maxDailyTokens: Number(serviceForm.maxDailyTokens),
            priorityEnabled: serviceForm.priorityEnabled,
          },
        });
        onToast(`Created service ${serviceForm.name.trim()}.`);
      }
      setServiceModal({ open: false, editing: null });
      await refreshEverything();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save service.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleToggleServiceActive = async (svc: ServiceSummaryDTO) => {
    try {
      await apiRequest(`/api/admin/services/${svc.id}`, {
        method: 'PATCH',
        body: { isActive: !svc.isActive },
      });
      await refreshEverything();
      onToast(`${svc.name} ${svc.isActive ? 'paused from joining' : 're-enabled'}.`);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Failed to update service.');
    }
  };

  const openCreateCounter = () => {
    setFormError(null);
    const firstCentre = centres[0];
    const firstService = firstCentre?.services[0];
    setCounterForm({
      centreId: firstCentre ? String(firstCentre.id) : '',
      serviceId: firstService ? String(firstService.id) : '',
      staffUserId: '',
      code: '',
      name: '',
    });
    setCounterModal({ open: true, editing: null });
  };

  const openEditCounter = (counter: CounterDTO) => {
    setFormError(null);
    setCounterForm({
      centreId: String(counter.centreId),
      serviceId: String(counter.serviceId),
      staffUserId: counter.staffEmail && counter.staffUserId ? String(counter.staffUserId) : '',
      code: counter.code,
      name: counter.name,
    });
    setCounterModal({ open: true, editing: counter });
  };

  const servicesForCounterCentre = useMemo(() => {
    const cid = Number(counterForm.centreId);
    return centres.find((c) => c.id === cid)?.services ?? [];
  }, [centres, counterForm.centreId]);

  const handleSaveCounter = async (e: FormEvent) => {
    e.preventDefault();
    setFormBusy(true);
    setFormError(null);
    try {
      if (counterModal.editing) {
        await apiRequest(`/api/admin/counters/${counterModal.editing.id}`, {
          method: 'PATCH',
          body: {
            serviceId: Number(counterForm.serviceId),
            staffUserId: counterForm.staffUserId ? Number(counterForm.staffUserId) : null,
            name: counterForm.name.trim(),
          },
        });
        onToast(`Updated counter ${counterModal.editing.code}.`);
      } else {
        await apiRequest('/api/admin/counters', {
          method: 'POST',
          body: {
            centreId: Number(counterForm.centreId),
            serviceId: Number(counterForm.serviceId),
            staffUserId: counterForm.staffUserId ? Number(counterForm.staffUserId) : null,
            code: counterForm.code.trim(),
            name: counterForm.name.trim(),
          },
        });
        onToast(`Created counter ${counterForm.code.trim().toUpperCase()}.`);
      }
      setCounterModal({ open: false, editing: null });
      await refreshEverything();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save counter.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleSetCounterStatus = async (counter: CounterDTO, nextStatus: CounterStatus) => {
    if (nextStatus === 'OFFLINE' && counter.currentTokenId !== null) {
      setFormError(null);
      const alts = counters.filter(
        (c) =>
          c.serviceId === counter.serviceId &&
          c.id !== counter.id &&
          c.status === 'ONLINE' &&
          c.currentTokenId === null
      );
      setOfflineMode(alts.length > 0 ? 'counter' : 'queue');
      setOfflineTargetId(alts[0] ? String(alts[0].id) : '');
      setOfflineCounter(counter);
      return;
    }
    try {
      await apiRequest(`/api/admin/counters/${counter.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      await refreshEverything();
      onToast(`Counter ${counter.code} set to ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Failed to change counter status.');
    }
  };

  const handleConfirmOfflineCounter = async () => {
    if (!offlineCounter) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await apiRequest(`/api/admin/counters/${offlineCounter.id}/status`, {
        method: 'PATCH',
        body:
          offlineMode === 'counter' && offlineTargetId
            ? { status: 'OFFLINE', reassignCounterId: Number(offlineTargetId) }
            : { status: 'OFFLINE', returnTokenToQueue: true },
      });
      const code = offlineCounter.code;
      setOfflineCounter(null);
      await refreshEverything();
      onToast(`Counter ${code} taken offline and active token handed off.`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to take counter offline.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    setFormBusy(true);
    setFormError(null);
    try {
      await apiRequest('/api/admin/users/staff', {
        method: 'POST',
        body: {
          fullName: staffForm.fullName.trim(),
          email: staffForm.email.trim(),
          phone: staffForm.phone.trim() || null,
          password: staffForm.password,
          counterId: staffForm.counterId ? Number(staffForm.counterId) : null,
        },
      });
      setStaffModalOpen(false);
      setStaffForm({ fullName: '', email: '', phone: '', password: '', counterId: '' });
      await refreshEverything();
      onToast('Counter staff account created.');
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create staff account.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleConfirmToggleUser = async () => {
    if (!toggleUserTarget) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await apiRequest(`/api/admin/users/${toggleUserTarget.id}/status`, {
        method: 'PATCH',
        body: { isActive: !toggleUserTarget.isActive },
      });
      const name = toggleUserTarget.fullName;
      const wasActive = toggleUserTarget.isActive;
      setToggleUserTarget(null);
      await fetchAdminData();
      onToast(`${name} ${wasActive ? 'deactivated' : 're-activated'}.`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to update account.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleSavePriorityOverride = async (e: FormEvent) => {
    e.preventDefault();
    if (!priorityTarget) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await apiRequest(`/api/admin/tokens/${priorityTarget.id}/priority`, {
        method: 'PATCH',
        body: { priorityLevel: priorityNext, reason: priorityReason.trim() },
      });
      const num = priorityTarget.tokenNumber;
      setPriorityTarget(null);
      setPriorityReason('');
      await refreshEverything();
      onToast(`Priority for ${num} updated and logged.`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to override priority.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleConfirmAdminCancel = async () => {
    if (!cancelTarget) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await apiRequest(`/api/admin/tokens/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by administrator from live queue console' },
      });
      const num = cancelTarget.tokenNumber;
      setCancelTarget(null);
      await refreshEverything();
      onToast(`Token ${num} cancelled.`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to cancel token.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      await apiDownloadText(
        `/api/admin/reports/export?range=${reportRange}`,
        `queueless-${reportRange}-report.csv`
      );
      onToast(`Exported ${reportRange} report CSV.`);
    } catch {
      onToast('Could not export report CSV.');
    }
  };

  const activeNavLabel = NAV_ITEMS.find((i) => i.id === section)?.label ?? 'Overview';

  const offlineAlternatives = useMemo(() => {
    if (!offlineCounter) return [];
    return counters.filter(
      (c) =>
        c.serviceId === offlineCounter.serviceId &&
        c.id !== offlineCounter.id &&
        c.status === 'ONLINE' &&
        c.currentTokenId === null
    );
  }, [offlineCounter, counters]);

  const sidebar = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-6">
          <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
            QueueLess
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Administrator navigation" className="space-y-0.5 p-3">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setMobileNavOpen(false);
              }}
              className={`flex h-9 w-full items-center rounded-md px-3 text-left text-sm font-semibold whitespace-nowrap ${
                section === item.id
                  ? 'bg-[#EEF5F7] text-[#0F4C5C]'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="border-t border-[#E2E8F0] p-4">
        <p className="truncate text-sm font-semibold text-[#0F172A]">{user.fullName}</p>
        <p className="truncate text-xs text-[#64748B]">Administrator · {user.email}</p>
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
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebar}</div>
      </aside>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside className="h-full w-64 bg-white" onClick={(e) => e.stopPropagation()}>
            {sidebar}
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
              <span>Admin</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span className="font-semibold text-[#0F172A]">{activeNavLabel}</span>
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
            {section === 'centres' && (
              <button
                type="button"
                onClick={openCreateCentre}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F4C5C] px-3.5 text-xs font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add centre</span>
              </button>
            )}
            {section === 'services' && (
              <button
                type="button"
                onClick={openCreateService}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F4C5C] px-3.5 text-xs font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add service</span>
              </button>
            )}
            {section === 'counters' && (
              <button
                type="button"
                onClick={openCreateCounter}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F4C5C] px-3.5 text-xs font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add counter</span>
              </button>
            )}
            {section === 'accounts' && (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setStaffModalOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F4C5C] px-3.5 text-xs font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New staff login</span>
              </button>
            )}
            {section === 'reports' && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F4C5C] px-3.5 text-xs font-semibold text-white hover:bg-[#0B3A47] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-6 py-8">
          <div className="mx-auto max-w-6xl space-y-8">
            {loadError && (
              <div
                role="alert"
                className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
              >
                {loadError}
              </div>
            )}

            {section === 'overview' && (
              <div className="space-y-8">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    Operations overview
                  </h1>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Live performance across all service centres ·{' '}
                    {overview ? formatShortDate(overview.operatingDate) : 'Today'}
                  </p>
                </div>

                {loading && !overview ? (
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div key={n} className="h-24 animate-pulse rounded-lg bg-[#E2E8F0]" />
                    ))}
                  </div>
                ) : (
                  overview && (
                    <>
                      <section className="grid grid-cols-2 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white lg:grid-cols-5 lg:divide-x lg:divide-y-0">
                        <div className="px-5 py-4">
                          <p className="text-xs text-[#64748B]">Served today</p>
                          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                            {overview.kpis.servedToday}
                          </p>
                          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                            {overview.kpis.skippedToday} skipped · {overview.kpis.cancelledToday} cancelled
                          </p>
                        </div>
                        <div className="px-5 py-4">
                          <p className="text-xs text-[#64748B]">Waiting now</p>
                          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                            {overview.kpis.currentlyWaiting}
                          </p>
                          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                            {overview.kpis.activeCalls} at counters now
                          </p>
                        </div>
                        <div className="px-5 py-4">
                          <p className="text-xs text-[#64748B]">Active counters</p>
                          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                            {overview.kpis.onlineCounters}/{overview.kpis.totalCounters}
                          </p>
                          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                            {overview.kpis.pausedCounters} paused
                          </p>
                        </div>
                        <div className="px-5 py-4">
                          <p className="text-xs text-[#64748B]">Avg wait time</p>
                          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                            {formatDuration(overview.kpis.avgWaitSeconds)}
                          </p>
                          <p className="mt-1 text-xs text-[#64748B]">Served today</p>
                        </div>
                        <div className="px-5 py-4">
                          <p className="text-xs text-[#64748B]">Avg service time</p>
                          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                            {formatDuration(overview.kpis.avgServiceSeconds)}
                          </p>
                          <p className="mt-1 text-xs text-[#64748B]">Observed counter duration</p>
                        </div>
                      </section>

                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <section className="rounded-lg border border-[#E2E8F0] bg-white p-6">
                          <div className="mb-4">
                            <h2 className="text-base font-semibold text-[#0F172A]">
                              7-day throughput
                            </h2>
                            <p className="text-xs text-[#64748B]">
                              Completed visits vs. skipped and cancelled tokens
                            </p>
                          </div>
                          <div className="h-64 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={overview.weeklyTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                                <Tooltip
                                  contentStyle={{
                                    borderRadius: '6px',
                                    border: '1px solid #E2E8F0',
                                    fontSize: '12px',
                                  }}
                                />
                                <Bar dataKey="served" name="Served" fill="#0F4C5C" radius={[3, 3, 0, 0]} />
                                <Bar dataKey="skipped" name="Skipped" fill="#D97706" radius={[3, 3, 0, 0]} />
                                <Bar dataKey="cancelled" name="Cancelled" fill="#CBD5E1" radius={[3, 3, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </section>

                        <section className="rounded-lg border border-[#E2E8F0] bg-white p-6">
                          <div className="mb-4">
                            <h2 className="text-base font-semibold text-[#0F172A]">
                              Today’s hourly volume & avg wait
                            </h2>
                            <p className="text-xs text-[#64748B]">
                              Served count (bars) against mean wait duration in minutes (line)
                            </p>
                          </div>
                          <div className="h-64 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <ComposedChart data={overview.hourlyVolume} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                                <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                                <Tooltip
                                  contentStyle={{
                                    borderRadius: '6px',
                                    border: '1px solid #E2E8F0',
                                    fontSize: '12px',
                                  }}
                                />
                                <Bar yAxisId="left" dataKey="served" name="Served" fill="#3B7A8C" radius={[3, 3, 0, 0]} />
                                <Line yAxisId="right" type="monotone" dataKey="avgWaitMinutes" name="Avg wait (min)" stroke="#0F172A" strokeWidth={2} dot={{ r: 3 }} />
                              </ComposedChart>
                            </ResponsiveContainer>
                          </div>
                        </section>
                      </div>

                      <section className="rounded-lg border border-[#E2E8F0] bg-white">
                        <div className="border-b border-[#E2E8F0] px-6 py-4">
                          <h2 className="text-base font-semibold text-[#0F172A]">Queue load by service</h2>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                                <th className="px-5 py-3">Service</th>
                                <th className="px-5 py-3">Centre</th>
                                <th className="px-5 py-3 text-right">Waiting</th>
                                <th className="px-5 py-3 text-right">Served today</th>
                                <th className="px-5 py-3 text-right">Online counters</th>
                                <th className="px-5 py-3 text-right">Avg wait</th>
                                <th className="px-5 py-3 text-right">Rolling service time</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0]">
                              {overview.serviceBreakdown.map((row) => (
                                <tr key={row.serviceId} className="hover:bg-[#F8FAFC]">
                                  <td className="px-5 py-3 font-semibold text-[#0F172A]">{row.serviceName}</td>
                                  <td className="px-5 py-3 text-[#475569]">{row.centreName}</td>
                                  <td className="px-5 py-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                                    {row.waiting}
                                  </td>
                                  <td className="px-5 py-3 text-right font-mono text-[#334155] tabular-nums">
                                    {row.servedToday}
                                  </td>
                                  <td className="px-5 py-3 text-right font-mono text-[#334155] tabular-nums">
                                    {row.onlineCounters}
                                  </td>
                                  <td className="px-5 py-3 text-right font-mono text-xs text-[#475569] tabular-nums">
                                    {row.avgWaitMinutes} min
                                  </td>
                                  <td className="px-5 py-3 text-right font-mono text-xs text-[#475569] tabular-nums">
                                    {row.avgServiceMinutes} min
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    </>
                  )
                )}
              </div>
            )}

            {section === 'queues' && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Live queue monitor</h1>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Inspect today’s tokens, record audited priority overrides, or cancel stalled tickets.
                  </p>
                </div>

                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-1 overflow-x-auto rounded-md bg-[#E9EEF2] p-1">
                    {(['ACTIVE', 'WAITING', 'CALLED', 'SERVED', 'SKIPPED', 'CANCELLED'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setQueueStatusFilter(st)}
                        className={`rounded px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                          queueStatusFilter === st
                            ? 'bg-white text-[#0F172A] shadow-xs'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {st === 'ACTIVE' ? 'All active' : st.charAt(0) + st.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={queueCentreFilter}
                      onChange={(e) => setQueueCentreFilter(e.target.value)}
                      aria-label="Filter by centre"
                      className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A]"
                    >
                      <option value="">All centres</option>
                      {centres.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                      <input
                        type="search"
                        value={queueSearch}
                        onChange={(e) => setQueueSearch(e.target.value)}
                        placeholder="Search token or name"
                        className="h-9 w-52 rounded-md border border-[#CBD5E1] bg-white pl-8 pr-3 text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                  {filteredQueues.length === 0 ? (
                    <p className="p-10 text-center text-sm text-[#64748B]">
                      No tokens match the current filter.
                    </p>
                  ) : (
                    <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                          <th className="px-4 py-3">Token</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Centre / Service</th>
                          <th className="px-4 py-3">Lane</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Pos / Counter</th>
                          <th className="px-4 py-3 text-right">ETA</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {filteredQueues.map((tok) => {
                          const canOverride = tok.status === 'WAITING';
                          const canCancel =
                            tok.status === 'WAITING' ||
                            tok.status === 'CALLED' ||
                            tok.status === 'SERVING';
                          return (
                            <tr key={tok.id} className="hover:bg-[#F8FAFC]">
                              <td className="px-4 py-3 font-mono font-semibold text-[#0F172A] tabular-nums">
                                {tok.tokenNumber}
                              </td>
                              <td className="px-4 py-3">
                                <p className="text-[#0F172A]">{tok.customerName}</p>
                                <p className="text-xs text-[#64748B] font-mono tabular-nums">
                                  Joined {formatTime(tok.joinedAt)}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <p className="text-[#0F172A]">{tok.serviceName}</p>
                                <p className="text-xs text-[#64748B]">{tok.centreName}</p>
                              </td>
                              <td className="px-4 py-3">
                                <p className={`text-xs ${priorityTextClass(tok.priorityLevel)}`}>
                                  {priorityLabel(tok.priorityLevel)}
                                </p>
                                {tok.priorityReason && (
                                  <p className="max-w-[180px] truncate text-xs text-[#64748B]" title={tok.priorityReason}>
                                    {tok.priorityReason}
                                  </p>
                                )}
                              </td>
                              <td className={`px-4 py-3 text-xs ${tokenStatusTextClass(tok.status)}`}>
                                {tokenStatusLabel(tok.status)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                                {tok.status === 'WAITING'
                                  ? `#${tok.queuePosition ?? '—'}`
                                  : tok.counterCode ?? '—'}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                                {tok.status === 'WAITING' ? formatDuration(tok.estimatedWaitSeconds) : '—'}
                              </td>
                              <td className="px-4 py-3 text-right text-xs whitespace-nowrap">
                                <div className="inline-flex items-center gap-3">
                                  {canOverride && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFormError(null);
                                        setPriorityTarget(tok);
                                        setPriorityNext(tok.priorityLevel);
                                        setPriorityReason('');
                                      }}
                                      className="font-semibold text-[#0F4C5C] hover:underline"
                                    >
                                      Priority
                                    </button>
                                  )}
                                  {canCancel && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFormError(null);
                                        setCancelTarget(tok);
                                      }}
                                      className="font-semibold text-[#B91C1C] hover:underline"
                                    >
                                      Cancel
                                    </button>
                                  )}
                                  {!canOverride && !canCancel && <span className="text-[#94A3B8]">—</span>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {section === 'centres' && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Service centres</h1>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Configure branch locations, operating windows, and anti-starvation priority ratios.
                  </p>
                </div>
                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                  <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                        <th className="px-5 py-3">Code</th>
                        <th className="px-5 py-3">Centre</th>
                        <th className="px-5 py-3">Category</th>
                        <th className="px-5 py-3">Hours</th>
                        <th className="px-5 py-3 text-right">Priority ratio</th>
                        <th className="px-5 py-3 text-right">Services</th>
                        <th className="px-5 py-3">State</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {centres.map((c) => (
                        <tr key={c.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0F172A]">
                            {c.code}
                          </td>
                          <td className="px-5 py-3">
                            <p className="font-semibold text-[#0F172A]">{c.name}</p>
                            <p className="text-xs text-[#64748B]">{c.address}, {c.city}</p>
                          </td>
                          <td className="px-5 py-3 text-xs text-[#475569]">{c.category}</td>
                          <td className="px-5 py-3 font-mono text-xs text-[#475569] tabular-nums">
                            {c.openingTime}–{c.closingTime}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-[#0F172A] tabular-nums">
                            {c.priorityRatio}:1
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                            {c.services.length}
                          </td>
                          <td className={`px-5 py-3 text-xs font-semibold ${c.isActive ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
                            {c.isActive ? 'Active' : 'Inactive'}
                          </td>
                          <td className="px-5 py-3 text-right text-xs whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => openEditCentre(c)}
                                className="font-semibold text-[#0F4C5C] hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleCentreActive(c)}
                                className="font-semibold text-[#475569] hover:text-[#0F172A] hover:underline"
                              >
                                {c.isActive ? 'Disable' : 'Enable'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {section === 'services' && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Service categories</h1>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Each service maintains an isolated daily token sequence, baseline service time, and daily cap.
                  </p>
                </div>
                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                  <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                        <th className="px-4 py-3">Prefix</th>
                        <th className="px-4 py-3">Service</th>
                        <th className="px-4 py-3">Centre</th>
                        <th className="px-4 py-3 text-right">Baseline</th>
                        <th className="px-4 py-3 text-right">Observed</th>
                        <th className="px-4 py-3 text-right">Issued / Cap</th>
                        <th className="px-4 py-3">Priority lane</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {allServices.map((s) => (
                        <tr key={s.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3 font-mono font-semibold text-[#0F4C5C]">
                            {s.prefix}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#0F172A]">{s.name}</p>
                            <p className="text-xs text-[#64748B] font-mono">{s.code}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#475569]">{s.centreName}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#475569] tabular-nums">
                            {formatDuration(s.avgServiceSeconds)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#0F172A] tabular-nums">
                            {formatDuration(s.observedServiceSeconds)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                            {s.issuedToday}/{s.maxDailyTokens}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#475569]">
                            {s.priorityEnabled ? 'Enabled' : 'Standard only'}
                          </td>
                          <td className="px-4 py-3 text-right text-xs whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => openEditService(s)}
                                className="font-semibold text-[#0F4C5C] hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleServiceActive(s)}
                                className="font-semibold text-[#475569] hover:text-[#0F172A] hover:underline"
                              >
                                {s.isActive ? 'Disable' : 'Enable'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {section === 'counters' && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Service counters</h1>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Assign staff logins to physical counters and manage downtime with automatic token handoff.
                  </p>
                </div>
                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                  <table className="w-full min-w-[840px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                        <th className="px-4 py-3">Counter</th>
                        <th className="px-4 py-3">Centre / Service</th>
                        <th className="px-4 py-3">Assigned operator</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Serving</th>
                        <th className="px-4 py-3 text-right">Served today</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {counters.map((c) => (
                        <tr key={c.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3">
                            <p className="font-mono font-semibold text-[#0F172A]">{c.code}</p>
                            <p className="text-xs text-[#64748B]">{c.name}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-[#0F172A]">{c.serviceName}</p>
                            <p className="text-xs text-[#64748B]">{c.centreName}</p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {c.staffName ? (
                              <>
                                <p className="font-semibold text-[#0F172A]">{c.staffName}</p>
                                <p className="text-[#64748B]">{c.staffEmail ?? 'Display roster'}</p>
                              </>
                            ) : (
                              <span className="text-[#94A3B8]">Unassigned</span>
                            )}
                          </td>
                          <td className={`px-4 py-3 text-xs ${counterStatusTextClass(c.status)}`}>
                            {counterStatusLabel(c.status)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                            {c.currentTokenNumber ?? '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#334155] tabular-nums">
                            {c.servedToday}
                          </td>
                          <td className="px-4 py-3 text-right text-xs whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => openEditCounter(c)}
                                className="font-semibold text-[#0F4C5C] hover:underline"
                              >
                                Assign
                              </button>
                              {c.status !== 'ONLINE' && (
                                <button
                                  type="button"
                                  onClick={() => void handleSetCounterStatus(c, 'ONLINE')}
                                  className="font-semibold text-[#15803D] hover:underline"
                                >
                                  Online
                                </button>
                              )}
                              {c.status === 'ONLINE' && (
                                <button
                                  type="button"
                                  onClick={() => void handleSetCounterStatus(c, 'PAUSED')}
                                  className="font-semibold text-[#B45309] hover:underline"
                                >
                                  Pause
                                </button>
                              )}
                              {c.status !== 'OFFLINE' && (
                                <button
                                  type="button"
                                  onClick={() => void handleSetCounterStatus(c, 'OFFLINE')}
                                  className="font-semibold text-[#B91C1C] hover:underline"
                                >
                                  Offline
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {section === 'accounts' && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Accounts & staff</h1>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Provision login credentials for counter staff and manage registered customer accounts.
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-1 rounded-md bg-[#E9EEF2] p-1">
                    {(['ALL', 'ADMIN', 'STAFF', 'CUSTOMER'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setAccountRoleFilter(r)}
                        className={`rounded px-3 py-1.5 text-xs font-semibold ${
                          accountRoleFilter === r
                            ? 'bg-white text-[#0F172A] shadow-xs'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {r === 'ALL' ? 'All roles' : r.charAt(0) + r.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                  <input
                    type="search"
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                    placeholder="Search by name or email"
                    className="h-9 w-60 rounded-md border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A]"
                  />
                </div>

                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                  <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                        <th className="px-5 py-3">User</th>
                        <th className="px-5 py-3">Role</th>
                        <th className="px-5 py-3">Assigned counter</th>
                        <th className="px-5 py-3">Account state</th>
                        <th className="px-5 py-3 text-right">Created</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-5 py-3">
                            <p className="font-semibold text-[#0F172A]">{u.fullName}</p>
                            <p className="text-xs text-[#64748B]">{u.email}</p>
                          </td>
                          <td className="px-5 py-3 text-xs font-semibold text-[#334155]">
                            {u.role === 'ADMIN'
                              ? 'Administrator'
                              : u.role === 'STAFF'
                                ? 'Counter staff'
                                : 'Customer'}
                          </td>
                          <td className="px-5 py-3 text-xs text-[#475569]">
                            {u.assignedCounterCode
                              ? `${u.assignedCounterCode} · ${u.assignedCounterName}`
                              : '—'}
                          </td>
                          <td className={`px-5 py-3 text-xs font-semibold ${u.isActive ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                            {u.isActive ? 'Active' : 'Suspended'}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-[#64748B] tabular-nums">
                            {formatDateTime(u.createdAt)}
                          </td>
                          <td className="px-5 py-3 text-right text-xs">
                            {u.id === user.id ? (
                              <span className="text-[#94A3B8]">Current session</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setFormError(null);
                                  setToggleUserTarget(u);
                                }}
                                className={`font-semibold hover:underline ${
                                  u.isActive ? 'text-[#B91C1C]' : 'text-[#15803D]'
                                }`}
                              >
                                {u.isActive ? 'Suspend' : 'Restore'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {section === 'audit' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Queue audit log</h1>
                    <p className="mt-1 text-sm text-[#64748B]">
                      Immutable record of token transitions, priority overrides, and counter downtime actions.
                    </p>
                  </div>
                  <select
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value)}
                    aria-label="Filter event type"
                    className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A]"
                  >
                    <option value="ALL">All events</option>
                    <option value="TOKEN_ISSUED">Token issued</option>
                    <option value="TOKEN_CALLED">Token called</option>
                    <option value="TOKEN_RECALLED">Token recalled</option>
                    <option value="TOKEN_SERVED">Token served</option>
                    <option value="TOKEN_SKIPPED">Token skipped</option>
                    <option value="TOKEN_CANCELLED">Token cancelled</option>
                    <option value="PRIORITY_OVERRIDDEN">Priority overridden</option>
                    <option value="TOKEN_REASSIGNED">Token reassigned</option>
                    <option value="COUNTER_PAUSED">Counter paused</option>
                    <option value="COUNTER_RESUMED">Counter resumed</option>
                    <option value="COUNTER_OFFLINE">Counter offline</option>
                  </select>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                  <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">Event</th>
                        <th className="px-4 py-3">Token / Counter</th>
                        <th className="px-4 py-3">Transition</th>
                        <th className="px-4 py-3">Actor</th>
                        <th className="px-4 py-3">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {events.map((ev) => (
                        <tr key={ev.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-2.5 font-mono text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                            {formatDateTime(ev.createdAt)}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                            {eventTypeLabel(ev.eventType)}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-[#0F4C5C] whitespace-nowrap">
                            {[ev.tokenNumber, ev.counterCode].filter(Boolean).join(' · ') || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-[#475569] whitespace-nowrap">
                            {ev.previousStatus ? `${ev.previousStatus} → ${ev.newStatus ?? ''}` : ev.newStatus ?? '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#334155] whitespace-nowrap">
                            {ev.actorName ?? 'System'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#475569]">{ev.notes ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {section === 'reports' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                      Service reports
                    </h1>
                    <p className="mt-1 text-sm text-[#64748B]">
                      Aggregated throughput, priority share, and observed turnaround times.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-md bg-[#E9EEF2] p-1">
                    <button
                      type="button"
                      onClick={() => setReportRange('daily')}
                      className={`rounded px-3 py-1.5 text-xs font-semibold ${
                        reportRange === 'daily'
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      Daily (today)
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportRange('weekly')}
                      className={`rounded px-3 py-1.5 text-xs font-semibold ${
                        reportRange === 'weekly'
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      Weekly (7 days)
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                  {!report || report.rows.length === 0 ? (
                    <p className="p-10 text-center text-sm text-[#64748B]">
                      No finalized service records exist for this period yet.
                    </p>
                  ) : (
                    <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Centre</th>
                          <th className="px-4 py-3">Service</th>
                          <th className="px-4 py-3 text-right">Served</th>
                          <th className="px-4 py-3 text-right">Skipped</th>
                          <th className="px-4 py-3 text-right">Cancelled</th>
                          <th className="px-4 py-3 text-right">Priority / Emerg.</th>
                          <th className="px-4 py-3 text-right">Avg wait</th>
                          <th className="px-4 py-3 text-right">Avg service</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {report.rows.map((r) => (
                          <tr key={`${r.period}-${r.centreName}-${r.serviceName}`} className="hover:bg-[#F8FAFC]">
                            <td className="px-4 py-2.5 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                              {r.period}
                            </td>
                            <td className="px-4 py-2.5 text-[#0F172A]">{r.centreName}</td>
                            <td className="px-4 py-2.5 text-[#475569]">{r.serviceName}</td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#15803D] tabular-nums">
                              {r.served}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs text-[#B45309] tabular-nums">
                              {r.skipped}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs text-[#64748B] tabular-nums">
                              {r.cancelled}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs text-[#334155] tabular-nums">
                              {r.priorityCount} / {r.emergencyCount}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs text-[#334155] tabular-nums">
                              {formatDuration(r.avgWaitSeconds)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs text-[#334155] tabular-nums">
                              {formatDuration(r.avgServiceSeconds)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {section === 'board' && <LobbyBoardView board={board} loading={loading} />}
            {section === 'architecture' && <AdminArchitectureTab onToast={onToast} />}
          </div>
        </main>
      </div>

      <ModalFrame
        open={centreModal.open}
        title={centreModal.editing ? 'Edit service centre' : 'Add service centre'}
        onClose={() => setCentreModal({ open: false, editing: null })}
      >
        <form onSubmit={handleSaveCentre} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Code</label>
              <input
                required
                value={centreForm.code}
                onChange={(e) => setCentreForm({ ...centreForm, code: e.target.value })}
                placeholder="MED-02"
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Category</label>
              <select
                value={centreForm.category}
                onChange={(e) => setCentreForm({ ...centreForm, category: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm"
              >
                <option value="Healthcare">Healthcare</option>
                <option value="Banking">Banking</option>
                <option value="Government">Government</option>
                <option value="Utilities">Utilities</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Centre name</label>
            <input
              required
              value={centreForm.name}
              onChange={(e) => setCentreForm({ ...centreForm, name: e.target.value })}
              placeholder="Westside Outpatient Clinic"
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#0F172A]">Street address</label>
              <input
                required
                value={centreForm.address}
                onChange={(e) => setCentreForm({ ...centreForm, address: e.target.value })}
                placeholder="500 Harbor Road"
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">City / District</label>
              <input
                required
                value={centreForm.city}
                onChange={(e) => setCentreForm({ ...centreForm, city: e.target.value })}
                placeholder="Westside"
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Opens</label>
              <input
                type="time"
                required
                value={centreForm.openingTime}
                onChange={(e) => setCentreForm({ ...centreForm, openingTime: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Closes</label>
              <input
                type="time"
                required
                value={centreForm.closingTime}
                onChange={(e) => setCentreForm({ ...centreForm, closingTime: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Priority ratio</label>
              <input
                type="number"
                min={1}
                max={10}
                required
                value={centreForm.priorityRatio}
                onChange={(e) => setCentreForm({ ...centreForm, priorityRatio: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono"
              />
            </div>
          </div>
          {formError && <p className="text-sm text-[#B91C1C]">{formError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCentreModal({ open: false, editing: null })}
              className="h-9 rounded-md border border-[#CBD5E1] px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="h-9 rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] disabled:opacity-50"
            >
              {formBusy ? 'Saving...' : 'Save centre'}
            </button>
          </div>
        </form>
      </ModalFrame>

      <ModalFrame
        open={serviceModal.open}
        title={serviceModal.editing ? 'Edit service' : 'Add service'}
        onClose={() => setServiceModal({ open: false, editing: null })}
      >
        <form onSubmit={handleSaveService} className="space-y-4">
          {!serviceModal.editing && (
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Service centre</label>
              <select
                required
                value={serviceForm.centreId}
                onChange={(e) => setServiceForm({ ...serviceForm, centreId: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm"
              >
                {centres.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-[#0F172A]">Service code</label>
              <input
                required
                value={serviceForm.code}
                onChange={(e) => setServiceForm({ ...serviceForm, code: e.target.value })}
                placeholder="MED-IMM"
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Token prefix</label>
              <input
                required
                maxLength={3}
                value={serviceForm.prefix}
                onChange={(e) => setServiceForm({ ...serviceForm, prefix: e.target.value })}
                placeholder="M"
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono uppercase"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Name</label>
            <input
              required
              value={serviceForm.name}
              onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
              placeholder="Immunization & Travel Clinic"
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Description</label>
            <input
              required
              value={serviceForm.description}
              onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
              placeholder="Seasonal vaccines and travel documentation"
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Baseline service (min)</label>
              <input
                type="number"
                min={1}
                max={120}
                required
                value={serviceForm.avgServiceMinutes}
                onChange={(e) => setServiceForm({ ...serviceForm, avgServiceMinutes: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A]">Daily token limit</label>
              <input
                type="number"
                min={1}
                max={5000}
                required
                value={serviceForm.maxDailyTokens}
                onChange={(e) => setServiceForm({ ...serviceForm, maxDailyTokens: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-[#0F172A]">
            <input
              type="checkbox"
              checked={serviceForm.priorityEnabled}
              onChange={(e) => setServiceForm({ ...serviceForm, priorityEnabled: e.target.checked })}
              className="accent-[#0F4C5C]"
            />
            <span>Allow priority and emergency lane requests</span>
          </label>
          {formError && <p className="text-sm text-[#B91C1C]">{formError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setServiceModal({ open: false, editing: null })}
              className="h-9 rounded-md border border-[#CBD5E1] px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="h-9 rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] disabled:opacity-50"
            >
              {formBusy ? 'Saving...' : 'Save service'}
            </button>
          </div>
        </form>
      </ModalFrame>

      <ModalFrame
        open={counterModal.open}
        title={counterModal.editing ? `Configure counter ${counterModal.editing.code}` : 'Add service counter'}
        onClose={() => setCounterModal({ open: false, editing: null })}
      >
        <form onSubmit={handleSaveCounter} className="space-y-4">
          {!counterModal.editing && (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-[#0F172A]">Service centre</label>
                <select
                  required
                  value={counterForm.centreId}
                  onChange={(e) => {
                    const nextCid = e.target.value;
                    const nextSvc = centres.find((c) => String(c.id) === nextCid)?.services[0];
                    setCounterForm({
                      ...counterForm,
                      centreId: nextCid,
                      serviceId: nextSvc ? String(nextSvc.id) : '',
                    });
                  }}
                  className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm"
                >
                  {centres.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A]">Code</label>
                <input
                  required
                  value={counterForm.code}
                  onChange={(e) => setCounterForm({ ...counterForm, code: e.target.value })}
                  placeholder="H-05"
                  className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm font-mono uppercase"
                />
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Display name</label>
            <input
              required
              value={counterForm.name}
              onChange={(e) => setCounterForm({ ...counterForm, name: e.target.value })}
              placeholder="Clinic Desk 5"
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Assigned service lane</label>
            <select
              required
              value={counterForm.serviceId}
              onChange={(e) => setCounterForm({ ...counterForm, serviceId: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm"
            >
              {servicesForCounterCentre.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.prefix})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Assigned staff login</label>
            <select
              value={counterForm.staffUserId}
              onChange={(e) => setCounterForm({ ...counterForm, staffUserId: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm"
            >
              <option value="">Unassigned</option>
              {staffUsers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.email})
                  {s.assignedCounterCode ? ` — currently ${s.assignedCounterCode}` : ''}
                </option>
              ))}
            </select>
            {staffUsers.length === 0 && (
              <p className="mt-1 text-xs text-[#64748B]">
                Create a staff login under Accounts & staff to bind an operator account to this desk.
              </p>
            )}
          </div>
          {formError && <p className="text-sm text-[#B91C1C]">{formError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCounterModal({ open: false, editing: null })}
              className="h-9 rounded-md border border-[#CBD5E1] px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="h-9 rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] disabled:opacity-50"
            >
              {formBusy ? 'Saving...' : 'Save counter'}
            </button>
          </div>
        </form>
      </ModalFrame>

      <ModalFrame
        open={staffModalOpen}
        title="Create counter staff login"
        description="Provision credentials for a counter operator and optionally assign their desk right away."
        onClose={() => setStaffModalOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Full name</label>
            <input
              required
              value={staffForm.fullName}
              onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
              placeholder="Maya Krishnan"
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Email</label>
            <input
              type="email"
              required
              value={staffForm.email}
              onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
              placeholder="maya.k@queueless.org"
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Temporary password</label>
            <input
              type="password"
              required
              minLength={8}
              value={staffForm.password}
              onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
              placeholder="Minimum 8 characters"
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Assign counter</label>
            <select
              value={staffForm.counterId}
              onChange={(e) => setStaffForm({ ...staffForm, counterId: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm"
            >
              <option value="">Assign later</option>
              {counters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name} ({c.centreName})
                </option>
              ))}
            </select>
          </div>
          {formError && <p className="text-sm text-[#B91C1C]">{formError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStaffModalOpen(false)}
              className="h-9 rounded-md border border-[#CBD5E1] px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="h-9 rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] disabled:opacity-50"
            >
              {formBusy ? 'Creating...' : 'Create staff login'}
            </button>
          </div>
        </form>
      </ModalFrame>

      <ModalFrame
        open={Boolean(priorityTarget)}
        title={priorityTarget ? `Override priority · ${priorityTarget.tokenNumber}` : 'Override priority'}
        description="Every manual priority change is written to the immutable audit log and recalculates queue positions."
        onClose={() => setPriorityTarget(null)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSavePriorityOverride} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(['NORMAL', 'PRIORITY', 'EMERGENCY'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setPriorityNext(tier)}
                className={`h-9 rounded-md border text-xs font-semibold ${
                  priorityNext === tier
                    ? 'border-[#0F4C5C] bg-[#EEF5F7] text-[#0F4C5C]'
                    : 'border-[#CBD5E1] bg-white text-[#475569]'
                }`}
              >
                {priorityLabel(tier)}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A]">Audit reason (required)</label>
            <input
              required
              minLength={4}
              value={priorityReason}
              onChange={(e) => setPriorityReason(e.target.value)}
              placeholder="e.g. Triage nurse escalated patient priority"
              className="mt-1 h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          {formError && <p className="text-sm text-[#B91C1C]">{formError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPriorityTarget(null)}
              className="h-9 rounded-md border border-[#CBD5E1] px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="h-9 rounded-md bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47] disabled:opacity-50"
            >
              {formBusy ? 'Updating...' : 'Save override'}
            </button>
          </div>
        </form>
      </ModalFrame>

      <ModalFrame
        open={Boolean(offlineCounter)}
        title={offlineCounter ? `Take counter ${offlineCounter.code} offline` : 'Take counter offline'}
        description={
          offlineCounter
            ? `Token ${offlineCounter.currentTokenNumber} is active at this desk. Select how to reassign it before going offline.`
            : undefined
        }
        onClose={() => setOfflineCounter(null)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          {offlineAlternatives.length > 0 && (
            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="radio"
                checked={offlineMode === 'counter'}
                onChange={() => setOfflineMode('counter')}
                className="mt-1 accent-[#0F4C5C]"
              />
              <span className="flex-1">
                <span className="font-semibold">Transfer to idle counter</span>
                <select
                  value={offlineTargetId}
                  onChange={(e) => {
                    setOfflineMode('counter');
                    setOfflineTargetId(e.target.value);
                  }}
                  className="mt-2 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-sm"
                >
                  {offlineAlternatives.map((alt) => (
                    <option key={alt.id} value={alt.id}>
                      {alt.code} — {alt.name}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          )}
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="radio"
              checked={offlineMode === 'queue'}
              onChange={() => setOfflineMode('queue')}
              className="mt-1 accent-[#0F4C5C]"
            />
            <span>
              <span className="font-semibold">Return token to front of queue</span>
              <span className="block text-xs text-[#64748B]">
                Keeps original join timestamp so the customer is next called.
              </span>
            </span>
          </label>
          {formError && <p className="text-sm text-[#B91C1C]">{formError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setOfflineCounter(null)}
              className="h-9 rounded-md border border-[#CBD5E1] px-4 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={formBusy}
              onClick={() => void handleConfirmOfflineCounter()}
              className="h-9 rounded-md bg-[#B91C1C] px-4 text-sm font-semibold text-white hover:bg-[#991B1B]"
            >
              {formBusy ? 'Updating...' : 'Set offline'}
            </button>
          </div>
        </div>
      </ModalFrame>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={cancelTarget ? `Cancel token ${cancelTarget.tokenNumber}?` : 'Cancel token?'}
        message="This removes the token from the active queue permanently and notifies the customer."
        confirmLabel="Cancel token"
        destructive
        busy={formBusy}
        error={formError}
        onConfirm={() => void handleConfirmAdminCancel()}
        onCancel={() => setCancelTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(toggleUserTarget)}
        title={
          toggleUserTarget
            ? `${toggleUserTarget.isActive ? 'Suspend' : 'Restore'} ${toggleUserTarget.fullName}?`
            : 'Update account?'
        }
        message={
          toggleUserTarget?.isActive
            ? 'Suspended accounts are immediately blocked from signing in or calling protected endpoints.'
            : 'Restoring this account allows the user to sign in again.'
        }
        confirmLabel={toggleUserTarget?.isActive ? 'Suspend account' : 'Restore account'}
        destructive={Boolean(toggleUserTarget?.isActive)}
        busy={formBusy}
        error={formError}
        onConfirm={() => void handleConfirmToggleUser()}
        onCancel={() => setToggleUserTarget(null)}
      />
    </div>
  );
}
