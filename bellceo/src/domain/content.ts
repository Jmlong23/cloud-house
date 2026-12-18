import type { DayPlan, LiveStepDef, LookDef, LookKey, ProductDef, ProductKey, UpgradeDef, UpgradeKey } from './types';

/** 一个营业日 210 秒，时钟映射 09:00 → 18:00。 */
export const DAY_DURATION = 210;
export const DENOMS = [50, 20, 10, 5, 1] as const;
export const SAVE_KEY = 'bellceo.prototype.save.v1';

export const PRODUCTS: Record<ProductKey, ProductDef> = {
  tea_ginger: { kind: 'tea', label: '热姜茶', price: 12, steps: ['取杯', '放姜片', '注入热水', '盖好杯盖'], stepTime: 0.5 },
  tea_osmanthus: { kind: 'tea', label: '桂花热茶', price: 13, steps: ['取杯', '放桂花', '注入热水', '盖好杯盖'], stepTime: 0.5 },
  tea_americano: { kind: 'tea', label: '热美式', price: 15, steps: ['取杯', '研磨咖啡', '萃取', '盖好杯盖'], stepTime: 0.56 },
  acc_battery: { kind: 'accessory', label: '电池套装', price: 8 },
  acc_antenna: { kind: 'accessory', label: '短天线', price: 15 },
  acc_earphone: { kind: 'accessory', label: '试音耳机', price: 29 },
  refurb_radio: { kind: 'refurb', label: '旧收音机翻新', price: 45, steps: ['拆下后盖', '清洁氧化触点', '更换旋钮', '通电复检'], stepTime: 0.58 },
  custom_radio: { kind: 'custom', label: '晴空 01 定制机', price: 168, steps: ['取机壳装电池', '装旋钮与天线', '预设 93.7 MHz', '通电测试'], stepTime: 0.62 },
};

export const ACCESSORY_KEYS = new Set<ProductKey>(['acc_battery', 'acc_antenna', 'acc_earphone']);

export const LOOKS: Record<LookKey, LookDef> = {
  lin: { name: '林姨', coat: '#b45a4c', pants: '#4c4756', hair: '#e3b35e', skin: '#f0c198', style: 'bob', scarf: '#e9c58b', bag: '#8e5d40' },
  zhou: { name: '周伯', coat: '#6d705a', pants: '#47423d', hair: '#d8d3c5', skin: '#e7b38a', style: 'cap', cap: '#8e6c4b', glasses: true, scarf: '#9aa790' },
  chuan: { name: '小川', coat: '#3d8c8e', pants: '#30384b', hair: '#27293c', skin: '#efbd93', style: 'short', scarf: '#d6d1ae', scale: 0.94 },
  chen: { name: '陈姐', coat: '#d3a04c', pants: '#493e4c', hair: '#5b3c39', skin: '#e9b68f', style: 'long', scarf: '#a75d4f', bag: '#5d3e34' },
  passer1: { name: '客人', coat: '#7c688e', pants: '#353c4e', hair: '#3a2d33', skin: '#edb991', style: 'bob', scarf: '#d9b78c' },
  passer2: { name: '客人', coat: '#49818a', pants: '#3d3f4c', hair: '#342e30', skin: '#ecc098', style: 'short', scarf: '#e6d29f' },
  passer3: { name: '客人', coat: '#b06a53', pants: '#3c3d4c', hair: '#48352e', skin: '#e8b38a', style: 'cap', cap: '#596462' },
};

export const UPGRADES: Record<UpgradeKey, UpgradeDef> = {
  blueprint: { name: '晴空 01 · 自研立项', tag: '研发', cost: 120, badge: '研', desc: '做出第一台自己的设备。解锁「晴空 01」陈列、定制装配单与直播订单。' },
  heater: { name: '快热饮炉', tag: '设备', cost: 140, badge: '器', desc: '热饮制作每一步耗时减少 35%，下雨天的出杯更快。' },
  light: { name: '直播补光灯', tag: '直播', cost: 160, badge: '播', desc: '点亮直播角环形灯。直播订单收益 +¥30，每单多涨 2 个粉丝。' },
  mat: { name: '门口防滑地垫', tag: '店铺', cost: 50, badge: '店', desc: '雨天门口不再出现积水，省下一件总让你分心的店务。' },
};

export const UPGRADE_ORDER: UpgradeKey[] = ['blueprint', 'heater', 'light', 'mat'];

export const LIVE_STEPS: LiveStepDef[] = [
  { label: '取货装盒', duration: 0.78 },
  { label: '贴快递面单', duration: 0.56 },
  { label: '放入待发筐', duration: 0.52 },
];

export const SANDBOX_STORY = '又是雨天。旧铺照常开门，明天的钟声还远，但今天的小票要先收好。';
export const SANDBOX_START = '自由营业日。雨停了又下，旧铺照常开门。';

export const BASE_PLANS: Record<number, DayPlan> = {
  1: {
    start: '雨刚下起来。门口的风铃响了，第一位客人收起了伞。',
    arrivals: [
      { at: 0.03, key: 'tea_ginger', who: 'lin', method: 'cash' },
      { at: 0.15, key: 'acc_battery', who: 'chuan', method: 'cash' },
      { at: 0.38, key: 'tea_osmanthus', who: 'passer1', method: 'card' },
      { at: 0.63, key: 'tea_ginger', who: 'chen', method: 'cash' },
    ],
    events: [{ at: 0.09, type: 'puddle' }, { at: 0.30, type: 'messy' }, { at: 0.58, type: 'messy' }],
    goals: { served: 3, chores: 2, revenue: 30 }, bonus: 20,
    story: '卷帘门外，雨声轻了些。你今天第一次靠自己，把这间旧铺撑到了打烊。',
  },
  2: {
    start: '雨还在下。小川发来消息：今天想来看看你能不能自己做一台收音机。',
    arrivals: [
      { at: 0.03, key: 'tea_americano', who: 'zhou', method: 'card' },
      { at: 0.10, key: 'refurb_radio', who: 'lin', method: 'cash' },
      { at: 0.24, key: 'acc_antenna', who: 'chuan', method: 'cash' },
      { at: 0.42, key: 'custom_radio', who: 'chen', method: 'card' },
      { at: 0.67, key: 'tea_osmanthus', who: 'passer2', method: 'cash' },
    ],
    events: [{ at: 0.08, type: 'puddle' }, { at: 0.25, type: 'messy' }, { at: 0.55, type: 'messy' }],
    goals: { served: 4, chores: 2, revenue: 70 }, bonus: 30,
    story: '小川抱着那台调好 93.7 的收音机回头说：“老板，你这店有点东西。”你把这句话记在了小本子上。',
  },
  3: {
    start: '第三天。手机架好了，环形灯还没有——但直播间已经亮起了“待机中”。',
    arrivals: [
      { at: 0.03, key: 'custom_radio', who: 'lin', method: 'card' },
      { at: 0.16, key: 'acc_earphone', who: 'passer2', method: 'cash' },
      { at: 0.36, key: 'tea_americano', who: 'zhou', method: 'card' },
      { at: 0.51, key: 'refurb_radio', who: 'passer1', method: 'cash' },
      { at: 0.72, key: 'tea_osmanthus', who: 'chen', method: 'cash' },
    ],
    events: [{ at: 0.07, type: 'puddle' }, { at: 0.24, type: 'liveOrder' }, { at: 0.40, type: 'messy' }, { at: 0.64, type: 'messy' }],
    goals: { served: 5, chores: 2, revenue: 150 }, bonus: 40,
    story: '最后一位客人走后，打印机还热着。你第一次觉得，这间旧铺也许真的能走到很远的地方。',
  },
};

export function getPlan(day: number): DayPlan {
  if (day <= 3) return BASE_PLANS[day];
  return { ...BASE_PLANS[3], start: SANDBOX_START, story: SANDBOX_STORY, bonus: 30 + Math.min(50, day * 2) };
}

/** 首次是 60；随着公司成长，到后面才变多。第 1 营业日不出广告。 */
export function getAdReward(day: number): number {
  return day <= 3 ? 60 : day <= 8 ? 120 : 200;
}

export function smallestBillAtLeast(total: number): number {
  return [10, 20, 50, 100, 200].find((v) => v >= total) ?? 200;
}
