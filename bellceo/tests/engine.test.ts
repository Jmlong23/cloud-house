import { describe, expect, it } from 'vitest';
import { getAdReward, getPlan, DAY_DURATION } from '../src/domain/content';
import {
  advanceSchedule, applySale, buyUpgrade, claimAdReward, createInitialData, finishDay, prepareNextDay, triggerArrival,
} from '../src/domain/engine';

describe('经营领域模型', () => {
  it('新公司：500 现金、4 件配件库存、第 1 营业日', () => {
    const d = createInitialData();
    expect(d.cash).toBe(500);
    expect(d.stock.accessory).toBe(4);
    expect(d.day).toBe(1);
    expect(d.queue).toHaveLength(0);
    expect(d.blueprint).toBe(false);
  });

  it('第 1 天第一批客人：现金顾客自动换算应找面额，配件订单占用库存', () => {
    const d = createInitialData();
    const tea = triggerArrival(d, getPlan(1).arrivals[0]);
    expect(tea.label).toBe('热姜茶');
    expect(tea.method).toBe('cash');
    expect(tea.paidWith).toBe(20);
    const battery = triggerArrival(d, getPlan(1).arrivals[1]);
    expect(battery.kind).toBe('accessory');
    expect(d.stock.accessory).toBe(3);
    expect(d.queue).toHaveLength(2);
  });

  it('没有自研图纸时，定制机订单会回退为热饮；配件售罄时也会回退', () => {
    const d = createInitialData();
    const custom = triggerArrival(d, { at: 0, key: 'custom_radio', who: 'chen', method: 'card' });
    expect(custom.productKey).toBe('tea_ginger');
    d.stock.accessory = 0;
    const acc = triggerArrival(d, { at: 0, key: 'acc_battery', who: 'chuan', method: 'cash' });
    expect(acc.productKey).toBe('tea_ginger');
    expect(d.stock.accessory).toBe(0);
  });

  it('有图纸时定制单保留自研产品，刷卡单无找零面额', () => {
    const d = createInitialData();
    d.blueprint = true;
    const custom = triggerArrival(d, { at: 0, key: 'custom_radio', who: 'chen', method: 'card' });
    expect(custom.label).toBe('晴空 01 定制机');
    expect(custom.paidWith).toBeNull();
    expect(custom.price).toBe(168);
  });

  it('收银幂等：只能成功一次，现金和接待数不重复增加', () => {
    const d = createInitialData();
    const order = triggerArrival(d, getPlan(1).arrivals[0]);
    const first = applySale(d, order.id);
    expect(first?.id).toBe(order.id);
    const cash = d.cash;
    const again = applySale(d, order.id);
    expect(again).toBeNull();
    expect(d.cash).toBe(cash);
    expect(d.cash).toBe(512);
    expect(d.daily.served).toBe(1);
    expect(d.queue).toHaveLength(0);
  });

  it('研发立项扣 120 并解锁定制；补光灯必须先有图纸', () => {
    const d = createInitialData();
    const blocked = buyUpgrade(d, 'light');
    expect(blocked.ok).toBe(false);
    expect(blocked.message).toContain('自研立项');
    const ok = buyUpgrade(d, 'blueprint');
    expect(ok.ok).toBe(true);
    expect(d.blueprint).toBe(true);
    expect(d.cash).toBe(380);
    expect(d.totals.spent).toBe(120);
    const again = buyUpgrade(d, 'blueprint');
    expect(again.ok).toBe(false);
    const light = buyUpgrade(d, 'light');
    expect(light.ok).toBe(true);
    expect(d.upgrades.light).toBe(true);
    expect(d.cash).toBe(220);
  });

  it('现金不足时不会变成负数，也不会得到设备', () => {
    const d = createInitialData();
    d.cash = 10;
    const res = buyUpgrade(d, 'mat');
    expect(res.ok).toBe(false);
    expect(d.cash).toBe(10);
    expect(d.upgrades.mat).toBe(false);
  });

  it('打烊结算按三项达成比例发奖金，并计入现金；不会重复结算', () => {
    const d = createInitialData();
    d.daily.served = 3;
    d.daily.chores = 2;
    d.daily.revenue = 45;
    d.daily.scanTotal = 4;
    d.daily.scanErrors = 1;
    const s = finishDay(d, 'test');
    expect(s.goalCount).toBe(3);
    expect(s.bonus).toBe(20);
    expect(s.accuracy).toBe(75);
    expect(d.cash).toBe(520);
    expect(d.lastSettlement?.day).toBe(1);
    // 再把 daily 清零也不会影响已经生成的 settlement；下一天重置 daily。
    prepareNextDay(d);
    expect(d.day).toBe(2);
    expect(d.daily.revenue).toBe(0);
    expect(d.cash).toBe(520);
    expect(d.lastSettlement).toBeNull();
  });

  it('达到部分目标只发对应比例的奖金', () => {
    const d = createInitialData();
    d.daily.served = 3;
    d.daily.chores = 0;
    d.daily.revenue = 12;
    const s = finishDay(d);
    expect(s.goals.map((g) => g.met)).toEqual([true, false, false]);
    expect(s.bonus).toBe(Math.round(20 / 3));
    expect(d.cash).toBe(500 + Math.round(20 / 3));
  });

  it('广告加投：第 1 天不可领；第 2 天起每个营业日最多一次', () => {
    const d = createInitialData();
    expect(claimAdReward(d)).toBe(0);
    prepareNextDay(d);
    expect(d.day).toBe(2);
    const before = d.cash;
    expect(claimAdReward(d)).toBe(60);
    expect(d.cash).toBe(before + 60);
    expect(claimAdReward(d)).toBe(0);
    expect(d.lastAdDay).toBe(2);
    expect(d.totals.adBonus).toBe(60);
    expect(getAdReward(7)).toBe(120);
    expect(getAdReward(12)).toBe(200);
  });

  it('防滑地垫生效后，积水事件被跳过但仍能由整理货架完成店务', () => {
    const d = createInitialData();
    d.upgrades.mat = true;
    d.dayElapsed = DAY_DURATION * 0.1;
    const out = advanceSchedule(d);
    expect(out.events.some((e) => e.kind === 'puddle')).toBe(false);
    expect(d.puddle).toBe(false);
    d.dayElapsed = DAY_DURATION * 0.31;
    const out2 = advanceSchedule(d);
    expect(out2.events.some((e) => e.kind === 'messy')).toBe(true);
    expect(d.shelfMessy).toBe(true);
  });

  it('第 3 天日程包含直播订单，只触发一次', () => {
    const d = createInitialData();
    d.day = 3;
    d.blueprint = true;
    d.arrivalIndex = 999; // 只验证事件推进
    d.dayElapsed = DAY_DURATION * 0.9;
    const out = advanceSchedule(d);
    expect(out.events.filter((e) => e.kind === 'liveOrder')).toHaveLength(1);
    expect(d.liveOrder?.price).toBe(99);
    expect(d.liveOrder?.viewers).toBeGreaterThan(100);
  });
});
