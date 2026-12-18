/** 领域类型：纯数据，可存档、可测试，不依赖 DOM / Three.js / XState。 */

export type ProductKind = 'tea' | 'accessory' | 'refurb' | 'custom';
export type PaymentMethod = 'cash' | 'card';
export type LookKey = 'lin' | 'zhou' | 'chuan' | 'chen' | 'passer1' | 'passer2' | 'passer3';
export type ProductKey =
  | 'tea_ginger' | 'tea_osmanthus' | 'tea_americano'
  | 'acc_battery' | 'acc_antenna' | 'acc_earphone'
  | 'refurb_radio' | 'custom_radio';
export type UpgradeKey = 'blueprint' | 'heater' | 'light' | 'mat';
export type EventType = 'puddle' | 'messy' | 'liveOrder';
export type StationKey = 'teaBar' | 'workbench' | 'packing';
export type PersistedUiState = 'title' | 'playing' | 'settlement' | 'notebook' | 'complete';
export type AppUiState = PersistedUiState | 'loading' | 'paused' | 'checkout' | 'ad' | 'confirm';
export type ConfirmReturn = 'paused' | 'notebook' | 'complete';

export interface ProductDef {
  kind: ProductKind;
  label: string;
  price: number;
  stepTime?: number;
  steps?: string[];
}

export interface LookDef {
  name: string;
  coat: string;
  pants: string;
  hair: string;
  skin: string;
  style: 'bob' | 'long' | 'short' | 'cap';
  scarf?: string;
  cap?: string;
  bag?: string;
  scale?: number;
  glasses?: boolean;
}

export interface UpgradeDef {
  name: string;
  tag: string;
  cost: number;
  badge: string;
  desc: string;
}

export interface GoalDef {
  served: number;
  chores: number;
  revenue: number;
}

export interface ArrivalDef {
  at: number; // 0..1：占当日时长的比例
  key: ProductKey;
  who: LookKey;
  method: PaymentMethod;
}

export interface DayEventDef {
  at: number;
  type: EventType;
}

export interface DayPlan {
  start: string;
  arrivals: ArrivalDef[];
  events: DayEventDef[];
  goals: GoalDef;
  bonus: number;
  story: string;
}

export interface Order {
  id: number;
  who: LookKey;
  name: string;
  productKey: ProductKey;
  kind: ProductKind;
  label: string;
  price: number;
  method: PaymentMethod;
  paidWith: number | null;
  prepared: boolean;
  arrivedAt: number;
  settled?: boolean;
}

export interface Job {
  orderId: number | 'live';
  step: number;
}

export interface StationJobs {
  teaBar: Job | null;
  workbench: Job | null;
  packing: Job | null;
}

export interface LiveOrder {
  price: number;
  viewers: number;
  created: number;
}

export interface LiveStepDef {
  label: string;
  duration: number;
}

export interface DailyStats {
  revenue: number;
  served: number;
  chores: number;
  scanTotal: number;
  scanErrors: number;
  liveOrders: number;
  restocks: number;
}

export interface TotalStats {
  revenue: number;
  served: number;
  chores: number;
  liveOrders: number;
  days: number;
  bonus: number;
  adBonus: number;
  spent: number;
}

export interface LogEntry {
  day: number;
  label: string;
  amount: number;
}

export interface GameSettings {
  sensitivity: number;
  sound: boolean;
}

export interface ViewInfo {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface GoalResult {
  label: string;
  met: boolean;
  text: string;
}

export interface Settlement {
  day: number;
  revenue: number;
  served: number;
  chores: number;
  accuracy: number;
  goals: GoalResult[];
  goalCount: number;
  bonus: number;
  story: string;
  liveOrders: number;
  reason: string;
  goalDef: GoalDef;
}

/** 可持久化的全部经营数据。界面状态由 XState 单独管理，只保存可恢复的 uiState。 */
export interface GameData {
  version: 1;
  seenIntro: boolean;
  uiState: PersistedUiState;
  day: number;
  dayElapsed: number;
  arrivalIndex: number;
  eventIndex: number;
  cash: number;
  fans: number;
  stock: { accessory: number };
  blueprint: boolean;
  upgrades: { heater: boolean; light: boolean; mat: boolean };
  queue: Order[];
  jobs: StationJobs;
  carried: 'accessoryBox' | null;
  liveOrder: LiveOrder | null;
  liveOrderDone: boolean;
  puddle: boolean;
  shelfMessy: boolean;
  daily: DailyStats;
  totals: TotalStats;
  lastSettlement: Settlement | null;
  lastAdDay: number;
  campaignDone: boolean;
  nextOrderId: number;
  log: LogEntry[];
  settings: GameSettings;
  view: ViewInfo;
}

export interface PosState {
  orderId: number;
  flipped: Set<number>;
  scanned: Set<number>;
  scannedAll: boolean;
  change: [number, number, number, number, number];
  message: string;
  success: boolean;
  successInfo: {
    name: string;
    label: string;
    total: number;
    change: number;
    method: PaymentMethod;
  } | null;
}

export type StationActionIcon = 'cup' | 'screw' | 'box' | 'cloth' | 'mop' | 'bill' | 'clock' | 'play' | 'scan' | 'coin' | 'live';

export interface GameAction {
  id: string;
  label: string;
  sub?: string;
  primary: boolean;
  icon: StationActionIcon;
  tone?: string;
}

export interface ScheduleOutcome {
  arrivals: Order[];
  events: EventOutcome[];
}

export type EventOutcome =
  | { kind: 'none' }
  | { kind: 'puddle' }
  | { kind: 'messy' }
  | { kind: 'liveOrder'; price: number; viewers: number };

export interface UpgradeResult {
  ok: boolean;
  message: string;
  key: UpgradeKey;
}
