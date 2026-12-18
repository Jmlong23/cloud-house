import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import { appMachine } from '../src/domain/machine';

function actor() {
  const a = createActor(appMachine).start();
  return a;
}
function stateOf(a: ReturnType<typeof actor>): string {
  return String(a.getSnapshot().value);
}

describe('XState 顶层流程', () => {
  it('启动标题页后可以开始营业并暂停/继续', () => {
    const a = actor();
    expect(stateOf(a)).toBe('loading');
    a.send({ type: 'HYDRATE', mode: 'title' });
    expect(stateOf(a)).toBe('title');
    a.send({ type: 'START' });
    expect(stateOf(a)).toBe('playing');
    a.send({ type: 'PAUSE' });
    expect(stateOf(a)).toBe('paused');
    a.send({ type: 'RESUME' });
    expect(stateOf(a)).toBe('playing');
  });

  it('完整日流程：收银 → 打烊 → 小本子 → 广告 → 下一天', () => {
    const a = actor();
    a.send({ type: 'HYDRATE', mode: 'title' });
    a.send({ type: 'START' });
    a.send({ type: 'OPEN_CHECKOUT' });
    expect(stateOf(a)).toBe('checkout');
    a.send({ type: 'CHECKOUT_DONE' });
    expect(stateOf(a)).toBe('playing');
    a.send({ type: 'PAUSE' });
    a.send({ type: 'DAY_ENDED' });
    expect(stateOf(a)).toBe('settlement');
    a.send({ type: 'OPEN_NOTEBOOK' });
    expect(stateOf(a)).toBe('notebook');
    a.send({ type: 'REQUEST_AD' });
    expect(stateOf(a)).toBe('ad');
    a.send({ type: 'AD_FINISHED' });
    expect(stateOf(a)).toBe('notebook');
    a.send({ type: 'NEXT_DAY' });
    expect(stateOf(a)).toBe('playing');
  });

  it('失败/取消的广告不能离开 ad，只能由 AD_FINISHED 返回小本子', () => {
    const a = actor();
    a.send({ type: 'HYDRATE', mode: 'notebook' });
    a.send({ type: 'REQUEST_AD' });
    expect(stateOf(a)).toBe('ad');
    a.send({ type: 'CLOSE_CHECKOUT' });
    expect(stateOf(a)).toBe('ad');
    a.send({ type: 'AD_FINISHED' });
    expect(stateOf(a)).toBe('notebook');
  });

  it('收银中不能直接打烊；必须回到 playing 才允许 DAY_ENDED', () => {
    const a = actor();
    a.send({ type: 'HYDRATE', mode: 'playing' });
    a.send({ type: 'OPEN_CHECKOUT' });
    a.send({ type: 'DAY_ENDED' });
    expect(stateOf(a)).toBe('checkout');
    a.send({ type: 'CLOSE_CHECKOUT' });
    a.send({ type: 'DAY_ENDED' });
    expect(stateOf(a)).toBe('settlement');
  });

  it('完成试玩、重开确认与取消会回到进入前的状态', () => {
    const a = actor();
    a.send({ type: 'HYDRATE', mode: 'notebook' });
    a.send({ type: 'SHOW_COMPLETE' });
    expect(stateOf(a)).toBe('complete');
    a.send({ type: 'ASK_RESTART', from: 'complete' });
    expect(stateOf(a)).toBe('confirm');
    a.send({ type: 'CANCEL_RESTART' });
    expect(stateOf(a)).toBe('complete');
    a.send({ type: 'ASK_RESTART', from: 'complete' });
    a.send({ type: 'CONFIRM_RESTART' });
    expect(stateOf(a)).toBe('title');
  });

  it('从暂停重开确认取消后回到暂停；确认后回到标题', () => {
    const a = actor();
    a.send({ type: 'HYDRATE', mode: 'playing' });
    a.send({ type: 'PAUSE' });
    a.send({ type: 'ASK_RESTART', from: 'paused' });
    expect(stateOf(a)).toBe('confirm');
    a.send({ type: 'CANCEL_RESTART' });
    expect(stateOf(a)).toBe('paused');
    a.send({ type: 'ASK_RESTART', from: 'paused' });
    a.send({ type: 'CONFIRM_RESTART' });
    expect(stateOf(a)).toBe('title');
  });

  it('读档可直接恢复到结算、小本子或完成页', () => {
    for (const mode of ['settlement', 'notebook', 'complete'] as const) {
      const a = actor(); a.send({ type: 'HYDRATE', mode });
      expect(stateOf(a)).toBe(mode);
    }
  });
});
