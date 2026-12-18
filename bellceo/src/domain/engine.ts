import {
  ACCESSORY_KEYS, DAY_DURATION, LOOKS, PRODUCTS, UPGRADES, getAdReward, getPlan, smallestBillAtLeast,
} from './content';
import type {
  ArrivalDef, DailyStats, DayEventDef, EventOutcome, GameData, GoalResult, Order, ScheduleOutcome, Settlement,
  TotalStats, UpgradeKey, UpgradeResult,
} from './types';

export function createInitialData(): GameData {
  const emptyDaily = (): DailyStats => ({ revenue: 0, served: 0, chores: 0, scanTotal: 0, scanErrors: 0, liveOrders: 0, restocks: 0 });
  const emptyTotals = (): TotalStats => ({ revenue: 0, served: 0, chores: 0, liveOrders: 0, days: 0, bonus: 0, adBonus: 0, spent: 0 });
  return {
    version: 1,
    seenIntro: false,
    uiState: 'title',
    day: 1,
    dayElapsed: 0,
    arrivalIndex: 0,
    eventIndex: 0,
    cash: 500,
    fans: 0,
    stock: { accessory: 4 },
    blueprint: false,
    upgrades: { heater: false, light: false, mat: false },
    queue: [],
    jobs: { teaBar: null, workbench: null, packing: null },
    carried: null,
    liveOrder: null,
    liveOrderDone: false,
    puddle: false,
    shelfMessy: false,
    daily: emptyDaily(),
    totals: emptyTotals(),
    lastSettlement: null,
    lastAdDay: 0,
    campaignDone: false,
    nextOrderId: 1,
    log: [],
    settings: { sensitivity: 1, sound: true },
    view: { x: 0.8, z: 5.8, yaw: 0.08, pitch: -0.05 },
  };
}

export function isOwned(data: GameData, key: UpgradeKey): boolean {
  return key === 'blueprint' ? data.blueprint : !!data.upgrades[key as keyof typeof data.upgrades];
}

export function isReady(order: Order): boolean {
  return order.kind === 'accessory' || !!order.prepared;
}

export function getOrderItems(order: Order): { label: string; price: number; kind: Order['kind'] }[] {
  return [{ label: order.label, price: order.price, kind: order.kind }];
}

export function getOrder(data: GameData, id: number): Order | undefined {
  return data.queue.find((o) => o.id === id);
}

export function dayClock(data: GameData): string {
  const mins = 540 + Math.min(1, Math.max(0, data.dayElapsed / DAY_DURATION)) * 540;
  const hh = Math.floor(mins / 60);
  const mm = Math.floor(mins % 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function addLog(data: GameData, label: string, amount: number): void {
  data.log.unshift({ day: data.day, label, amount });
  if (data.log.length > 24) data.log.length = 24;
}

export function calculateAccuracy(daily: DailyStats): number {
  if (!daily.scanTotal) return 100;
  return Math.max(0, Math.round((daily.scanTotal - daily.scanErrors) / daily.scanTotal * 100));
}

/** 处理一个到达定义的顾客：决定替代商品、库存扣减、支付面额，并进入队列。 */
export function triggerArrival(data: GameData, entry: ArrivalDef): Order {
  let key = entry.key;
  if (key === 'custom_radio' && !data.blueprint) key = 'tea_ginger';
  if (ACCESSORY_KEYS.has(key)) {
    if (data.stock.accessory > 0) data.stock.accessory -= 1;
    else key = 'tea_ginger';
  }
  const p = PRODUCTS[key];
  const method = entry.method ?? 'cash';
  const paidWith = method === 'cash' ? smallestBillAtLeast(p.price) : null;
  const look = LOOKS[entry.who] ?? LOOKS.passer1;
  const order: Order = {
    id: data.nextOrderId++,
    who: entry.who,
    name: look.name,
    productKey: key,
    kind: p.kind,
    label: p.label,
    price: p.price,
    method,
    paidWith,
    prepared: false,
    arrivedAt: data.dayElapsed,
  };
  data.queue.push(order);
  return order;
}

function applyEvent(data: GameData, ev: DayEventDef): EventOutcome {
  if (ev.type === 'puddle') {
    if (data.upgrades.mat || data.puddle) return { kind: 'none' };
    data.puddle = true;
    return { kind: 'puddle' };
  }
  if (ev.type === 'messy') {
    if (data.shelfMessy) return { kind: 'none' };
    data.shelfMessy = true;
    return { kind: 'messy' };
  }
  // liveOrder
  if (!data.blueprint || data.liveOrder || data.liveOrderDone) return { kind: 'none' };
  const price = data.upgrades.light ? 129 : 99;
  const viewers = 96 + data.day * 14 + (data.upgrades.light ? 58 : 0);
  data.liveOrder = { price, viewers, created: data.dayElapsed };
  data.jobs.packing = null;
  return { kind: 'liveOrder', price, viewers };
}

/** 推进当日日程：返回新到达的订单与触发的事件结果，由 UI/场景层负责表现。 */
export function advanceSchedule(data: GameData): ScheduleOutcome {
  const plan = getPlan(data.day);
  const arrivals: Order[] = [];
  const events: EventOutcome[] = [];
  while (data.eventIndex < plan.events.length && data.dayElapsed >= plan.events[data.eventIndex].at * DAY_DURATION) {
    events.push(applyEvent(data, plan.events[data.eventIndex]));
    data.eventIndex += 1;
  }
  while (data.arrivalIndex < plan.arrivals.length && data.dayElapsed >= plan.arrivals[data.arrivalIndex].at * DAY_DURATION) {
    arrivals.push(triggerArrival(data, plan.arrivals[data.arrivalIndex]));
    data.arrivalIndex += 1;
  }
  return { arrivals, events };
}

/** 完成收银：幂等。只改经营数据；顾客动画、POS 关闭由 App 处理。 */
export function applySale(data: GameData, orderId: number): Order | null {
  const order = getOrder(data, orderId);
  if (!order || order.settled) return null;
  order.settled = true;
  const total = order.price;
  data.cash += total;
  data.daily.revenue += total;
  data.daily.served += 1;
  data.totals.revenue += total;
  data.totals.served += 1;
  data.queue = data.queue.filter((o) => o.id !== orderId);
  for (const key of ['teaBar', 'workbench', 'packing'] as const) {
    const job = data.jobs[key];
    if (job && job.orderId === orderId) data.jobs[key] = null;
  }
  addLog(data, '门店收银 · ' + (order.kind === 'accessory' ? '售出配件' : order.label), total);
  return order;
}

export function countChore(data: GameData): void {
  data.daily.chores += 1;
  data.totals.chores += 1;
}

export function buyUpgrade(data: GameData, key: UpgradeKey): UpgradeResult {
  const u = UPGRADES[key];
  if (!u) return { ok: false, message: '没有这项投资。', key };
  if (isOwned(data, key)) return { ok: false, message: '这项已经买过了，明天开门就能用上。', key };
  if (key === 'light' && !data.blueprint) {
    return { ok: false, message: '直播补光灯需要先完成「晴空 01」自研立项，有了自己的产品再开播。', key };
  }
  if (data.cash < u.cost) {
    return { ok: false, message: `现金还差 ¥${u.cost - data.cash}，先别急；也可以等明天多接几单。`, key };
  }
  data.cash -= u.cost;
  if (key === 'blueprint') data.blueprint = true;
  else (data.upgrades as Record<string, boolean>)[key] = true;
  data.totals.spent = (data.totals.spent ?? 0) + u.cost;
  addLog(data, '购入 ' + u.name, -u.cost);
  const message = key === 'blueprint'
    ? '晴空 01 立项成功！明天装配台会有新图纸，货架也会摆上你自己的收音机。'
    : `已购入「${u.name}」，明天营业时立刻生效。`;
  return { ok: true, message, key };
}

/** 生成打烊结算并把奖金计入现金。返回本日小票数据。 */
export function finishDay(data: GameData, reason = 'time'): Settlement {
  const plan = getPlan(data.day);
  const d = data.daily;
  const goals: GoalResult[] = [
    { label: '接待客人', met: d.served >= plan.goals.served, text: `${d.served} / ${plan.goals.served} 位` },
    { label: '完成店务', met: d.chores >= plan.goals.chores, text: `${d.chores} / ${plan.goals.chores} 件` },
    { label: '今日营业额', met: d.revenue >= plan.goals.revenue, text: `¥${Math.round(d.revenue)} / ¥${plan.goals.revenue}` },
  ];
  const goalCount = goals.filter((g) => g.met).length;
  const bonus = Math.round(plan.bonus * goalCount / 3);
  if (bonus > 0) {
    data.cash += bonus;
    data.totals.bonus = (data.totals.bonus ?? 0) + bonus;
    addLog(data, '每日目标奖金', bonus);
  }
  data.totals.days = Math.max(data.totals.days ?? 0, data.day);
  const settlement: Settlement = {
    day: data.day,
    revenue: d.revenue,
    served: d.served,
    chores: d.chores,
    accuracy: calculateAccuracy(d),
    goals,
    goalCount,
    bonus,
    story: plan.story,
    liveOrders: d.liveOrders,
    reason,
    goalDef: plan.goals,
  };
  data.lastSettlement = settlement;
  return settlement;
}

/** 进入下一营业日，清空当日临时状态，保留经营资产、图纸、设备与累计统计。 */
export function prepareNextDay(data: GameData): void {
  data.day += 1;
  data.dayElapsed = 0;
  data.arrivalIndex = 0;
  data.eventIndex = 0;
  data.queue = [];
  data.jobs = { teaBar: null, workbench: null, packing: null };
  data.carried = null;
  data.liveOrder = null;
  data.liveOrderDone = false;
  data.puddle = false;
  data.shelfMessy = false;
  data.lastSettlement = null;
  data.daily = { revenue: 0, served: 0, chores: 0, scanTotal: 0, scanErrors: 0, liveOrders: 0, restocks: 0 };
}

/** 一次广告的经营加投：第 1 个营业日不可领，每个营业日最多一次。返回实际到账金额。 */
export function claimAdReward(data: GameData): number {
  if (data.day < 2 || data.lastAdDay === data.day) return 0;
  const amount = getAdReward(data.day);
  data.cash += amount;
  data.lastAdDay = data.day;
  data.totals.adBonus = (data.totals.adBonus ?? 0) + amount;
  addLog(data, '激励加投（广告）', amount);
  return amount;
}
