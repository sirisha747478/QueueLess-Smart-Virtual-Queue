import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LobbyBoardDTO,
  NotificationDTO,
  QueueTokenDTO,
  ServiceCentreDTO,
  ServiceHistoryDTO,
  StaffWorkspaceDTO,
  SystemStatusDTO,
  UserDTO,
} from '../shared/types';
import { AdminPortal } from './components/AdminPortal';
import { AuthModal, type AuthModalTab } from './components/AuthModal';
import { CustomerPortal, type CustomerTab } from './components/CustomerPortal';
import { StaffPortal } from './components/StaffPortal';
import { ApiError, apiRequest, setApiTokenProvider } from './lib/api';
import { useQueueSocket } from './lib/useQueueSocket';

export default function App() {
  // JWT stays strictly in React memory (never written to localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = authToken;
  setApiTokenProvider(() => tokenRef.current);

  const [user, setUser] = useState<UserDTO | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatusDTO | null>(null);
  const [centres, setCentres] = useState<ServiceCentreDTO[]>([]);
  const [board, setBoard] = useState<LobbyBoardDTO | null>(null);
  const [loadingPublic, setLoadingPublic] = useState(true);

  const [activeTokens, setActiveTokens] = useState<QueueTokenDTO[]>([]);
  const [history, setHistory] = useState<ServiceHistoryDTO[]>([]);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [loadingCustomer, setLoadingCustomer] = useState(false);

  const [staffWorkspace, setStaffWorkspace] = useState<StaffWorkspaceDTO | null>(null);
  const [loadingStaff, setLoadingStaff] = useState(false);

  const [customerTab, setCustomerTab] = useState<CustomerTab>('centres');
  const [pendingJoinServiceId, setPendingJoinServiceId] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('login');
  const [authHint, setAuthHint] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const handleSignOut = useCallback(() => {
    tokenRef.current = null;
    setAuthToken(null);
    setUser(null);
    setActiveTokens([]);
    setHistory([]);
    setNotifications([]);
    setStaffWorkspace(null);
    setPendingJoinServiceId(null);
    setCustomerTab('centres');
  }, []);

  const fetchPublic = useCallback(async () => {
    try {
      const [statusRes, centresRes, boardRes] = await Promise.all([
        apiRequest<SystemStatusDTO>('/api/status'),
        apiRequest<{ centres: ServiceCentreDTO[] }>('/api/centres'),
        apiRequest<LobbyBoardDTO>('/api/board'),
      ]);
      setSystemStatus(statusRes);
      setCentres(centresRes.centres);
      setBoard(boardRes);
    } catch {
      // keep last known snapshot; WebSocket reconnect or manual refresh will retry
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  const fetchCustomer = useCallback(async () => {
    if (!tokenRef.current) return;
    setLoadingCustomer(true);
    try {
      const [tokRes, histRes, notifRes] = await Promise.all([
        apiRequest<{ tokens: QueueTokenDTO[] }>('/api/customer/tokens'),
        apiRequest<{ history: ServiceHistoryDTO[] }>('/api/customer/history'),
        apiRequest<{ notifications: NotificationDTO[] }>('/api/customer/notifications'),
      ]);
      setActiveTokens(tokRes.tokens);
      setHistory(histRes.history);
      setNotifications(notifRes.notifications);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleSignOut();
        showToast('Your session expired. Please sign in again.');
      }
    } finally {
      setLoadingCustomer(false);
    }
  }, [handleSignOut, showToast]);

  const fetchStaff = useCallback(async () => {
    if (!tokenRef.current) return;
    setLoadingStaff(true);
    try {
      const wsRes = await apiRequest<StaffWorkspaceDTO>('/api/staff/workspace');
      setStaffWorkspace(wsRes);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleSignOut();
        showToast('Your session expired. Please sign in again.');
      }
    } finally {
      setLoadingStaff(false);
    }
  }, [handleSignOut, showToast]);

  const refreshAll = useCallback(async () => {
    await fetchPublic();
    if (user?.role === 'CUSTOMER') {
      await fetchCustomer();
    } else if (user?.role === 'STAFF') {
      await fetchStaff();
    } else if (user?.role === 'ADMIN') {
      setRefreshTick((t) => t + 1);
    }
  }, [fetchPublic, fetchCustomer, fetchStaff, user]);

  useEffect(() => {
    void fetchPublic();
  }, [fetchPublic]);

  useEffect(() => {
    if (!authToken || !user) return;
    if (user.role === 'CUSTOMER') {
      void fetchCustomer();
    } else if (user.role === 'STAFF') {
      void fetchStaff();
    }
  }, [authToken, user, fetchCustomer, fetchStaff]);

  // Coalesce rapid WebSocket queue broadcasts cleanly
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleQueueChange = useCallback(() => {
    if (debounceTimerRef.current) return;
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void refreshAll();
    }, 180);
  }, [refreshAll]);

  const handleIncomingNotification = useCallback(
    (notification: NotificationDTO) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === notification.id)) return prev;
        return [notification, ...prev];
      });
      showToast(notification.title);
    },
    [showToast]
  );

  const socketState = useQueueSocket({
    authToken,
    onQueueChange: handleQueueChange,
    onNotification: handleIncomingNotification,
  });

  const handleRequestAuth = (tab: AuthModalTab, hint?: string, pendingServiceId?: number) => {
    setAuthModalTab(tab);
    setAuthHint(hint ?? null);
    if (pendingServiceId !== undefined) {
      setPendingJoinServiceId(pendingServiceId);
    }
    setAuthModalOpen(true);
  };

  const handleAuthenticated = (token: string, authenticatedUser: UserDTO) => {
    tokenRef.current = token;
    setAuthToken(token);
    setUser(authenticatedUser);
    setAuthHint(null);
    if (authenticatedUser.role !== 'CUSTOMER') {
      setPendingJoinServiceId(null);
    }
    void fetchPublic();
    showToast(`Signed in as ${authenticatedUser.fullName}.`);
  };

  return (
    <>
      {user?.role === 'ADMIN' ? (
        <AdminPortal
          user={user}
          board={board}
          socketState={socketState}
          refreshTick={refreshTick}
          onRefreshPublic={fetchPublic}
          onSignOut={handleSignOut}
          onToast={showToast}
        />
      ) : user?.role === 'STAFF' ? (
        <StaffPortal
          user={user}
          workspace={staffWorkspace}
          board={board}
          loading={loadingStaff}
          socketState={socketState}
          onWorkspaceUpdated={setStaffWorkspace}
          onRefreshAll={refreshAll}
          onSignOut={handleSignOut}
          onToast={showToast}
        />
      ) : (
        <CustomerPortal
          user={user}
          systemStatus={systemStatus}
          centres={centres}
          board={board}
          activeTokens={activeTokens}
          history={history}
          notifications={notifications}
          loadingPublic={loadingPublic}
          loadingCustomer={loadingCustomer}
          socketState={socketState}
          activeTab={customerTab}
          onChangeTab={setCustomerTab}
          pendingJoinServiceId={pendingJoinServiceId}
          onClearPendingJoin={() => setPendingJoinServiceId(null)}
          onRequestAuth={handleRequestAuth}
          onSignOut={handleSignOut}
          onRefreshAll={refreshAll}
          onUserUpdated={setUser}
          onToast={showToast}
        />
      )}

      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        adminClaimed={systemStatus?.adminClaimed ?? true}
        adminManagedByEnv={systemStatus?.adminManagedByEnv ?? false}
        contextHint={authHint}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthHint(null);
        }}
        onAuthenticated={handleAuthenticated}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-md bg-[#0B1922] px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs text-[#94B8C4] hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}
    </>
  );
}
