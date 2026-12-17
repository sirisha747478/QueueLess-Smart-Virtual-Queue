export type RoleName = 'CUSTOMER' | 'STAFF' | 'ADMIN';

export type CounterStatus = 'ONLINE' | 'PAUSED' | 'OFFLINE';

export type PriorityLevel = 'NORMAL' | 'PRIORITY' | 'EMERGENCY';

export type TokenStatus =
  | 'WAITING'
  | 'CALLED'
  | 'SERVING'
  | 'SERVED'
  | 'SKIPPED'
  | 'CANCELLED';

export type NotificationType =
  | 'TOKEN_ISSUED'
  | 'TURN_APPROACHING'
  | 'TOKEN_CALLED'
  | 'TOKEN_RECALLED'
  | 'TOKEN_SKIPPED'
  | 'TOKEN_CANCELLED'
  | 'TOKEN_REASSIGNED';

export interface UserDTO {
  id: number;
  role: RoleName;
  fullName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  emailNotificationsEnabled: boolean;
  assignedCounterId: number | null;
  assignedCounterCode: string | null;
  assignedCounterName: string | null;
  assignedCentreName: string | null;
  createdAt: string;
}

export interface SystemStatusDTO {
  adminClaimed: boolean;
  adminManagedByEnv: boolean;
  operatingDate: string;
}

export interface ServiceSummaryDTO {
  id: number;
  centreId: number;
  code: string;
  name: string;
  description: string;
  prefix: string;
  avgServiceSeconds: number;
  observedServiceSeconds: number;
  maxDailyTokens: number;
  issuedToday: number;
  waitingCount: number;
  onlineCounters: number;
  totalCounters: number;
  currentServingToken: string | null;
  estimatedWaitSeconds: number;
  priorityEnabled: boolean;
  isActive: boolean;
}

export interface ServiceCentreDTO {
  id: number;
  code: string;
  name: string;
  category: string;
  address: string;
  city: string;
  openingTime: string;
  closingTime: string;
  priorityRatio: number;
  isActive: boolean;
  imageUrl: string | null;
  waitingTotal: number;
  onlineCounters: number;
  totalCounters: number;
  servedToday: number;
  services: ServiceSummaryDTO[];
}

export interface CounterDTO {
  id: number;
  centreId: number;
  centreName: string;
  serviceId: number;
  serviceName: string;
  servicePrefix: string;
  staffUserId: number | null;
  staffName: string | null;
  staffEmail: string | null;
  code: string;
  name: string;
  status: CounterStatus;
  priorityStreak: number;
  currentTokenId: number | null;
  currentTokenNumber: string | null;
  currentTokenStatus: TokenStatus | null;
  currentTokenPriority: PriorityLevel | null;
  currentTokenCustomerName: string | null;
  currentTokenRecallCount: number;
  currentTokenCalledAt: string | null;
  currentTokenJoinedAt: string | null;
  waitingCount: number;
  servedToday: number;
  updatedAt: string;
}

export interface QueueTokenDTO {
  id: number;
  centreId: number;
  centreName: string;
  centreAddress: string;
  serviceId: number;
  serviceName: string;
  servicePrefix: string;
  userId: number;
  customerName: string;
  customerEmail: string | null;
  counterId: number | null;
  counterCode: string | null;
  counterName: string | null;
  operatingDate: string;
  sequenceNumber: number;
  tokenNumber: string;
  priorityLevel: PriorityLevel;
  priorityReason: string | null;
  status: TokenStatus;
  recallCount: number;
  queuePosition: number | null;
  aheadCount: number | null;
  waitingInService: number;
  currentServingToken: string | null;
  onlineCounters: number;
  estimatedWaitSeconds: number;
  joinedAt: string;
  calledAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export interface ServiceHistoryDTO {
  id: number;
  tokenId: number;
  centreId: number;
  centreName: string;
  serviceId: number;
  serviceName: string;
  counterId: number | null;
  counterCode: string | null;
  customerName: string;
  staffName: string | null;
  operatingDate: string;
  tokenNumber: string;
  priorityLevel: PriorityLevel;
  finalStatus: 'SERVED' | 'SKIPPED' | 'CANCELLED';
  waitSeconds: number;
  serviceSeconds: number;
  completedAt: string;
}

export interface NotificationDTO {
  id: number;
  userId: number;
  tokenId: number | null;
  type: NotificationType;
  title: string;
  message: string;
  channel: string;
  isRead: boolean;
  createdAt: string;
}

export interface QueueEventDTO {
  id: number;
  tokenId: number | null;
  tokenNumber: string | null;
  counterId: number | null;
  counterCode: string | null;
  serviceName: string | null;
  centreName: string | null;
  actorUserId: number | null;
  actorName: string | null;
  actorRole: RoleName | null;
  eventType: string;
  previousStatus: string | null;
  newStatus: string | null;
  notes: string | null;
  createdAt: string;
}

export interface LobbyCounterCardDTO {
  counterId: number;
  counterCode: string;
  counterName: string;
  serviceId: number;
  serviceName: string;
  status: CounterStatus;
  currentTokenNumber: string | null;
  currentTokenPriority: PriorityLevel | null;
  recallCount: number;
  calledAt: string | null;
}

export interface LobbyServiceQueueDTO {
  serviceId: number;
  serviceName: string;
  prefix: string;
  waitingCount: number;
  onlineCounters: number;
  estimatedWaitSeconds: number;
  nextTokens: Array<{
    tokenNumber: string;
    priorityLevel: PriorityLevel;
    position: number;
  }>;
}

export interface LobbyBoardDTO {
  operatingDate: string;
  generatedAt: string;
  centres: Array<{
    id: number;
    name: string;
    category: string;
    city: string;
    counters: LobbyCounterCardDTO[];
    services: LobbyServiceQueueDTO[];
  }>;
}

export interface StaffWorkspaceDTO {
  counter: CounterDTO | null;
  priorityRatio: number;
  alternativeCounters: Array<{
    id: number;
    code: string;
    name: string;
    staffName: string | null;
  }>;
  waitingQueue: QueueTokenDTO[];
  recentCompleted: ServiceHistoryDTO[];
}

export interface AdminOverviewDTO {
  operatingDate: string;
  kpis: {
    servedToday: number;
    currentlyWaiting: number;
    activeCalls: number;
    onlineCounters: number;
    pausedCounters: number;
    totalCounters: number;
    avgWaitSeconds: number;
    avgServiceSeconds: number;
    skippedToday: number;
    cancelledToday: number;
  };
  hourlyVolume: Array<{
    hour: string;
    served: number;
    avgWaitMinutes: number;
  }>;
  weeklyTrend: Array<{
    date: string;
    label: string;
    served: number;
    skipped: number;
    cancelled: number;
    priorityServed: number;
    avgWaitMinutes: number;
    avgServiceMinutes: number;
  }>;
  serviceBreakdown: Array<{
    serviceId: number;
    centreName: string;
    serviceName: string;
    waiting: number;
    servedToday: number;
    onlineCounters: number;
    avgWaitMinutes: number;
    avgServiceMinutes: number;
  }>;
}

export interface ReportSummaryDTO {
  range: 'daily' | 'weekly';
  rows: Array<{
    period: string;
    centreName: string;
    serviceName: string;
    totalCompleted: number;
    served: number;
    skipped: number;
    cancelled: number;
    emergencyCount: number;
    priorityCount: number;
    avgWaitSeconds: number;
    avgServiceSeconds: number;
  }>;
}

export type RealtimeEventMessage =
  | { type: 'connected'; clientId: string; serverTime: string }
  | { type: 'authenticated'; userId: number; role: RoleName }
  | { type: 'auth_error'; message: string }
  | {
      type: 'queue:updated';
      eventType: string;
      centreId: number;
      serviceId: number;
      counterId?: number | null;
      tokenNumber?: string | null;
      timestamp: string;
    }
  | {
      type: 'counter:updated';
      centreId: number;
      serviceId: number;
      counterId: number;
      status: CounterStatus;
      timestamp: string;
    }
  | {
      type: 'notification:created';
      notification: NotificationDTO;
    };
