import { createActor } from 'xstate';
import {
  DAY_DURATION, DENOMS, LIVE_STEPS, LOOKS, PRODUCTS, UPGRADES, getAdReward, getPlan,
} from '../domain/content';
import {
  addLog, advanceSchedule, applySale, buyUpgrade as buyUpgradeData, claimAdReward, countChore, createInitialData,
  dayClock, finishDay as finishDayData, getOrder as findOrder, getOrderItems, isOwned, isReady, prepareNextDay,
} from '../domain/engine';
import { appMachine, type AppEvent } from '../domain/machine';
import { clearGameData, loadGameData, saveGameData } from '../domain/persistence';
import type {
  AppUiState, GameAction, GameData, Job, LiveOrder, Order, PersistedUiState, PosState, Settlement, StationKey,
} from '../domain/types';
import { hasTapRewardedAd, showTapRewardedAd } from '../services/ads';
import { createSoundService, type SoundService } from '../services/audio';
import { World } from '../world/World';
import * as Tpl from './templates';
import { esc, fmt, actionButtonHtml, svgIcon } from './templates';

interface WorkTask {
  elapsed: number;
  duration: number;
  label: string;
  tool: string;
  kind: 'station' | 'task';
  station?: StationKey;
  onComplete?: () => void;
}

interface VisualCustomer {
  cust: any;
  label: any;
  leaving: boolean;
}

type OverlayAction = (arg?: string, el?: HTMLElement) => void;

export class App {
  private data: GameData;
  private actor: any;
  private uiState: AppUiState = 'loading';
  private overlayActions: Record<string, OverlayAction> = {};
  private sound: SoundService;
  private world = World;

  private visualCustomers = new Map<number, VisualCustomer>();
  private keys: Record<string, boolean> = {};
  private joy = { pointer: null as number | null, x: 0, y: 0 };
  private lookPointer: any = null;
  private lookHintDismissed = false;
  private work: WorkTask | null = null;
  private posState: PosState | null = null;
  private nbMessage = '';
  private adTimer: number | null = null;
  private adRemaining = 0;
  private adMode: 'mock' | 'tap' | null = null;

  private currentFocus: string | null = null;
  private currentActions: GameAction[] = [];
  private lastActionsSig = '';
  private lastClockText = '';
  private lastTime = 0;
  private saveAccum = 0;
  private clockAccum = 0;
  private toastTimer: number | null = null;
  private storyTimer: number | null = null;
  private storyVisibleUntil = 0;

  constructor() {
    this.data = loadGameData() || createInitialData();
    this.sound = createSoundService(() => this.data.settings.sound);
  }

  /* ───────────────────────── 启动与状态机订阅 ───────────────────────── */

  boot(): void {
    try {
      World.init(this.el('stage') as HTMLCanvasElement);
    } catch (err: any) {
      const fatal = this.el('fatal');
      fatal.classList.remove('hidden');
      fatal.innerHTML = '<h2>3D 场景启动失败</h2><p>请使用支持 WebGL 的现代手机浏览器或 TapTap 客户端打开。</p><small>' + esc(err?.message || err) + '</small>';
      return;
    }
    const initialMode: PersistedUiState = (!this.data.seenIntro || this.data.uiState === 'title') ? 'title' : this.data.uiState;
    this.actor = createActor(appMachine);
    this.actor.subscribe((snap: any) => {
      const next = snap.value as AppUiState;
      const prev = this.uiState;
      if (next === prev) return;
      this.uiState = next;
      this.data.uiState = this.toPersisted(next);
      if (next !== 'loading') this.handleEnter(prev, next, snap.context);
    });
    this.bindUI();
    this.bindJoystick();
    this.bindLook();
    this.bindKeyboard();
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => window.setTimeout(() => this.onResize(), 80));
    this.actor.start();
    this.send({ type: 'HYDRATE', mode: initialMode });
    (window as any).__CEO__ = {
      getState: () => this.data, getUi: () => this.uiState, getFocus: () => ({ id: this.currentFocus, actions: this.currentActions.map((a) => ({ id: a.id, label: a.label })) }),
      teleport: (x: number, z: number, yaw: number, pitch: number) => { World.teleport(x, z, yaw, pitch); this.updateFocus(); },
      triggerAction: (i: number) => this.triggerAction(i), sync: () => this.syncAll(true), World,
      debugSetTime: (t: number) => { if (this.uiState === 'playing') { this.data.dayElapsed = Math.min(DAY_DURATION - 0.01, t); this.syncClock(true); } },
      debugEndDay: () => this.finishDay('debug'), debugOpenNotebook: () => this.send({ type: 'OPEN_NOTEBOOK' }),
      debugNextDay: () => this.nextFromNotebook(), debugAd: () => this.send({ type: 'REQUEST_AD' }), debugPause: () => this.send({ type: 'PAUSE' }),
      debugReset: () => this.debugResetToTitle(), getActor: () => this.actor, getPos: () => this.posState,
    };
    window.requestAnimationFrame((ts) => this.loop(ts));
  }

  private el(id: string): HTMLElement { return document.getElementById(id) as HTMLElement; }
  private send(ev: AppEvent): void { this.actor?.send(ev); }

  private toPersisted(state: AppUiState): PersistedUiState {
    if (!this.data.seenIntro) return 'title';
    switch (state) {
      case 'title': return 'title';
      case 'settlement': return 'settlement';
      case 'notebook': case 'ad': return 'notebook';
      case 'complete': return 'complete';
      case 'loading': return 'title';
      default: return 'playing';
    }
  }

  private saveNow(): void {
    if (!this.data || !this.world) return;
    this.data.uiState = this.toPersisted(this.uiState);
    try {
      this.data.view = {
        x: +World.cam.pos.x.toFixed(3), z: +World.cam.pos.z.toFixed(3),
        yaw: +World.cam.yaw.toFixed(3), pitch: +World.cam.pitch.toFixed(3),
      };
    } catch { /* World not ready */ }
    saveGameData(this.data);
    this.saveAccum = 0;
  }

  /* ───────────────────────── 状态进入：唯一的界面切换入口 ───────────────────────── */

  private handleEnter(prev: AppUiState, next: AppUiState, context: { returnTo: string }): void {
    switch (next) {
      case 'title': this.enterTitle(); break;
      case 'playing': this.enterPlaying(prev); break;
      case 'paused': this.enterPaused(); break;
      case 'checkout': this.enterCheckout(); break;
      case 'settlement': this.enterSettlement(); break;
      case 'notebook': this.enterNotebook(prev); break;
      case 'ad': this.enterAd(); break;
      case 'complete': this.enterComplete(); break;
      case 'confirm': this.enterConfirm(context.returnTo as any); break;
      default: break;
    }
  }

  private enterTitle(): void {
    this.resetInputs();
    World.teleport(0.8, 5.8, 0.08, -0.05);
    World.updateVisuals({ messy: false, stock: 4, blueprint: false, puddle: false, light: false, live: 'off', registerText: '等待客人…', pickup: [] });
    this.clearVisualCustomers();
    this.work = null; this.posState = null; this.nbMessage = '';
    this.hideWorkBarNow(); this.hideOverlayDOM();
    this.syncAll(true);
    this.overlayActions = { start: () => this.startFromTitle() };
    this.setOverlayHTML(Tpl.welcomeHtml());
    this.setFocusResult(null, []);
    this.sound.resume();
  }

  private enterPlaying(prev: AppUiState): void {
    this.hideOverlayDOM();
    this.resetInputs();
    this.posState = null;
    this.lastActionsSig = '';
    if (prev === 'title' || prev === 'loading') {
      World.teleport(this.data.view.x, this.data.view.z, this.data.view.yaw, this.data.view.pitch);
      this.restoreCustomers();
      if (prev === 'title') {
        this.sound.init(); this.sound.applyMute(this.data.settings.sound); this.sound.sfx('bell'); this.sound.sfx('open');
        this.showStoryBanner(getPlan(this.data.day).start);
        this.el('goalCard').classList.remove('collapsed');
        if (window.innerWidth < window.innerHeight) this.el('goalCard').classList.add('collapsed');
      }
      this.lastClockText = ''; this.syncAll(true); this.saveNow();
    } else if (prev === 'paused' || prev === 'checkout') {
      this.refreshAfterOverlay();
    } else if (prev === 'notebook' || prev === 'complete') {
      // 已在事件触发前用 prepareNextDay 填好下一天的数据
      this.restoreCustomers(); this.lastClockText = '';
      this.syncAll(true); this.saveNow();
      const plan = getPlan(this.data.day);
      this.showStoryBanner(plan.start);
      this.sound.sfx('open');
    }
  }

  private enterPaused(): void {
    this.resetInputs(); this.clearCurrentActions();
    this.overlayActions = {
      resume: () => this.send({ type: 'RESUME' }),
      sound: () => { this.toggleSound(); this.enterPaused(); },
      manualClose: () => this.finishDay('manual'),
      restartAsk: () => this.send({ type: 'ASK_RESTART', from: 'paused' }),
    };
    this.setOverlayHTML(Tpl.pauseHtml(this.data));
    this.updateFocus();
  }

  private enterCheckout(): void {
    this.bindPosActions();
    this.showPOS(); this.updateFocus();
  }

  private enterSettlement(): void {
    this.resetInputs(); this.hideWorkBarNow();
    const s = this.data.lastSettlement;
    if (!s) { this.send({ type: 'DAY_ENDED' }); return; }
    this.overlayActions = { toNotebook: () => { this.nbMessage = ''; this.send({ type: 'OPEN_NOTEBOOK' }); } };
    this.setOverlayHTML(Tpl.settlementHtml(s));
    this.clearCurrentActions(); this.updateFocus();
  }

  private enterNotebook(prev: AppUiState): void {
    this.resetInputs(); this.clearCurrentActions();
    this.overlayActions = {
      buy: (key) => this.buyUpgrade(key as any),
      ad: () => this.send({ type: 'REQUEST_AD' }),
      next: () => this.nextFromNotebook(),
      continue: () => this.continueCampaign(),
      restartAsk: () => this.send({ type: 'ASK_RESTART', from: 'notebook' }),
    };
    this.setOverlayHTML(Tpl.notebookHtml(this.data, this.nbMessage));
    this.updateFocus(); this.saveNow();
  }

  private enterAd(): void {
    this.clearCurrentActions();
    const amount = getAdReward(this.data.day);
    if (hasTapRewardedAd()) {
      this.adMode = 'tap'; this.overlayActions = {};
      this.setOverlayHTML(Tpl.adLoadingHtml());
      showTapRewardedAd().then((res) => {
        if (res.ended) { this.claimAndAnnounceAd(); }
        else { this.nbMessage = res.error === 'cancelled' ? '本次没有完整观看，未发放奖励，也不扣今天的次数。' : '当前暂无可用视频，稍后再试。本次不扣次数。'; this.sound.sfx('error'); }
        this.send({ type: 'AD_FINISHED' });
      });
      return;
    }
    this.adMode = 'mock'; this.adRemaining = 3;
    this.overlayActions = {
      cancelAd: () => this.endMockAd(false),
      claimAd: () => { if (this.adRemaining <= 0) this.endMockAd(true); },
    };
    this.renderMockAd();
    if (this.adTimer) window.clearInterval(this.adTimer);
    this.adTimer = window.setInterval(() => {
      this.adRemaining -= 1;
      if (this.adRemaining <= 0) { this.adRemaining = 0; if (this.adTimer) { window.clearInterval(this.adTimer); this.adTimer = null; } }
      this.renderMockAd();
    }, 1000);
  }

  private renderMockAd(): void { this.setOverlayHTML(Tpl.mockAdHtml(this.adRemaining, getAdReward(this.data.day))); }

  private endMockAd(ended: boolean): void {
    if (this.adTimer) { window.clearInterval(this.adTimer); this.adTimer = null; }
    if (ended) this.claimAndAnnounceAd();
    else { this.nbMessage = '本次没有完整观看，未发放奖励，也不扣次数。'; this.sound.sfx('error'); }
    this.send({ type: 'AD_FINISHED' });
  }

  private claimAndAnnounceAd(): void {
    const amount = claimAdReward(this.data);
    if (amount > 0) {
      this.nbMessage = `经营加投 +¥${amount} 已到账！可以立刻投进研发、生产备货或设备升级。`;
      this.sound.sfx('ad'); // 账目已在领域层记录
    } else {
      this.nbMessage = '今天的经营加投已经领取过了，明天打烊后还可以再来。';
    }
    this.saveNow();
  }

  private enterComplete(): void {
    this.resetInputs(); this.clearCurrentActions();
    this.overlayActions = {
      continue: () => this.continueCampaign(),
      restartAsk: () => this.send({ type: 'ASK_RESTART', from: 'complete' }),
    };
    this.setOverlayHTML(Tpl.completeHtml(this.data)); this.updateFocus(); this.saveNow();
  }

  private enterConfirm(_returnTo: any): void {
    this.resetInputs(); this.clearCurrentActions();
    this.overlayActions = {
      restartYes: () => this.confirmRestart(),
      restartNo: () => this.send({ type: 'CANCEL_RESTART' }),
    };
    this.setOverlayHTML(Tpl.confirmHtml()); this.updateFocus();
  }

  private startFromTitle(): void {
    this.sound.init(); this.sound.resume(); this.sound.applyMute(this.data.settings.sound);
    this.data.seenIntro = true;
    this.nbMessage = '';
    this.send({ type: 'START' });
  }

  private confirmRestart(): void {
    this.clearVisualCustomers();
    if (this.adTimer) { window.clearInterval(this.adTimer); this.adTimer = null; }
    clearGameData();
    this.data = createInitialData();
    this.work = null; this.posState = null; this.nbMessage = ''; this.keys = {}; this.resetJoy();
    World.teleport(0.8, 5.8, 0.08, -0.05);
    World.updateVisuals({ messy: false, stock: 4, blueprint: false, puddle: false, light: false, live: 'off', registerText: '等待客人…', pickup: [] });
    this.sound.applyMute(true);
    this.send({ type: 'CONFIRM_RESTART' });
  }

  private debugResetToTitle(): void {
    this.clearVisualCustomers(); clearGameData(); this.data = createInitialData(); this.work = null; this.posState = null;
    World.teleport(0.8, 5.8, 0.08, -0.05);
    // 调试用：重载页面，由启动逻辑恢复到 title。
    window.location.reload();
  }

  private nextFromNotebook(): void {
    if (this.data.day === 3 && !this.data.campaignDone) { this.send({ type: 'SHOW_COMPLETE' }); return; }
    this.prepareNextDayAndGo(false);
  }

  private continueCampaign(): void {
    this.data.campaignDone = true;
    this.prepareNextDayAndGo(true);
  }

  private prepareNextDayAndGo(_fromComplete: boolean): void {
    this.clearVisualCustomers(); this.resetInputs();
    prepareNextDay(this.data);
    this.nbMessage = ''; this.posState = null;
    this.saveNow();
    this.send({ type: 'NEXT_DAY' });
  }

  /* ───────────────────────── HUD 与场景同步 ───────────────────────── */

  private syncHud(): void {
    this.el('dayLabel').textContent = '第 ' + this.data.day + ' 营业日';
    this.el('cashLabel').textContent = fmt(this.data.cash);
    this.el('fansLabel').textContent = fmt(this.data.fans);
    const sb = this.el('soundBtn'); sb.classList.toggle('muted', !this.data.settings.sound);
    sb.setAttribute('aria-label', this.data.settings.sound ? '关闭声音' : '开启声音');
  }
  private syncClock(force = false): void {
    const text = dayClock(this.data);
    if (force || text !== this.lastClockText) { this.lastClockText = text; this.el('clockLabel').textContent = text; }
  }
  private syncGoals(): void {
    const plan = getPlan(this.data.day), g = plan.goals, d = this.data.daily;
    const rows = [
      { label: '接待客人', have: d.served, need: g.served, unit: ' 位', met: d.served >= g.served },
      { label: '完成店务', have: d.chores, need: g.chores, unit: ' 件', met: d.chores >= g.chores },
      { label: '今日营业额', have: Math.round(d.revenue), need: g.revenue, unit: '', prefix: '¥', met: d.revenue >= g.revenue },
    ];
    this.el('goalRows').innerHTML = rows.map((r) => `<div class="goal-row ${r.met ? 'met' : ''}"><i>${r.met ? '✓' : ''}</i><span>${r.label}</span><b>${r.prefix || ''}${r.have}${r.unit}<small> / ${r.prefix || ''}${r.need}${r.unit}</small></b></div>`).join('');
    const met = rows.filter((r) => r.met).length;
    this.el('goalCount').textContent = met + ' / 3';
    this.el('goalBonus').textContent = met >= 3 ? `目标达成 · 打烊奖金 ¥${plan.bonus}` : `三项达成，打烊可得 ¥${plan.bonus} 奖金`;
    this.el('goalCard').classList.toggle('all-met', met >= 3);
  }
  private syncTicket(): void {
    const el = this.el('ticketHud');
    if (this.uiState !== 'playing') { el.classList.remove('show'); return; }
    el.classList.add('show');
    let text: string;
    if (this.data.queue.length) {
      const o = this.data.queue[0];
      const jobTea = this.data.jobs.teaBar && this.data.jobs.teaBar.orderId === o.id;
      const jobWork = this.data.jobs.workbench && this.data.jobs.workbench.orderId === o.id;
      const makingNow = this.work && this.work.kind === 'station' && (jobTea || jobWork) && (this.work.station === 'teaBar' || this.work.station === 'workbench');
      const status = isReady(o) ? '待收银' : (makingNow ? '制作中' : '待制作');
      text = `下一位 · ${o.name}｜${o.label} ¥${o.price}｜${status}`;
      if (this.data.queue.length > 1) text += `　+${this.data.queue.length - 1} 人排队`;
    } else if (this.data.liveOrder) {
      text = `直播订单待打包 · 已付 ¥${this.data.liveOrder.price} · 去直播打包角`;
    } else {
      text = this.data.dayElapsed < 4 ? '门铃轻响，第一位客人正推门进来…' : '等待下一位客人…';
    }
    if (this.data.liveOrder && this.data.queue.length) text += '　· 直播单 1';
    el.textContent = text; el.classList.toggle('has-live', !!this.data.liveOrder);
  }
  private syncMarkers(): void {
    const d = this.data;
    World.setMarker('counter', d.queue.length ? `收银台 · ${d.queue.length} 人` : '收银台', true);
    World.setMarker('teaBar', '热饮吧台', true);
    World.setMarker('workbench', '返修 / 装配台', true);
    World.setMarker('shelf', `陈列货架 · 配件×${d.stock.accessory}`, true);
    World.setMarker('crates', '后仓备货 · 配件箱', true);
    World.setMarker('packing', d.liveOrder ? '直播打包角 · 有订单！' : '直播打包角', true);
    World.setMarker('puddle', '门口积水 · 拖把在这儿', !!d.puddle);
  }
  private syncVisuals(): void {
    const d = this.data;
    const prepared = d.queue.filter((o) => o.prepared && o.kind !== 'accessory').slice(0, 4).map((o) => ({ kind: o.kind }));
    let registerText: string;
    if (d.queue.length) registerText = `排队 ${d.queue.length} 位 · 下一位 ${d.queue[0].name}`;
    else if (d.liveOrder) registerText = '直播订单 · 打包发货中';
    else registerText = '等待客人…';
    World.updateVisuals({
      messy: d.shelfMessy, stock: d.stock.accessory, blueprint: d.blueprint, puddle: d.puddle,
      light: d.upgrades.light, live: d.liveOrder ? { viewers: d.liveOrder.viewers, orders: 1 } : 'off',
      registerText, pickup: prepared,
    });
  }
  private syncHand(): void {
    if (this.work) World.setHand(this.work.tool || 'idle', true, false);
    else if (this.data.carried) World.setHand('idle', false, true);
    else World.setHand('idle', false, false);
  }
  private syncWorkBar(): void {
    const bar = this.el('workBar');
    if (!this.work) { bar.classList.remove('show'); this.el('workFill').style.width = '0%'; return; }
    bar.classList.add('show'); this.el('workLabel').textContent = this.work.label;
    const pct = Math.min(100, this.work.elapsed / this.work.duration * 100);
    this.el('workFill').style.width = pct + '%'; this.el('workPct').textContent = Math.round(pct) + '%';
  }
  private hideWorkBarNow(): void { this.el('workBar')?.classList.remove('show'); }
  private syncAll(forceFocus = true): void {
    this.syncHud(); this.syncClock(true); this.syncGoals(); this.syncTicket(); this.syncVisuals(); this.syncMarkers(); this.syncHand();
    if (forceFocus) this.updateFocus();
  }
  private refreshAfterOverlay(): void {
    this.clearCurrentActions(); this.syncAll(true);
  }

  /* ───────────────────────── 准星、目标与右侧情境动作 ───────────────────────── */

  private updateFocus(): void {
    if (this.uiState !== 'playing' || this.work) { this.setFocusResult(null, []); return; }
    const pos = World.getCameraPosition(), dir = World.getCameraDir();
    const defs = [
      { id: 'teaBar', p: World.spots.teaBar, max: 3.25, cone: 0.64 },
      { id: 'workbench', p: World.spots.workbench, max: 3.7, cone: 0.62 },
      { id: 'shelf', p: World.spots.shelf, max: 3.85, cone: 0.62 },
      { id: 'crates', p: World.spots.crates, max: 3.6, cone: 0.62 },
      { id: 'counter', p: World.spots.counter, max: 4.0, cone: 0.55 },
      { id: 'packing', p: World.spots.packing, max: 3.7, cone: 0.6 },
      { id: 'puddle', p: World.spots.puddle, max: 3.4, cone: 0.48 },
    ];
    let best: { id: string; acts: GameAction[]; score: number } | null = null;
    for (const d of defs) {
      const dx = d.p.x - pos.x, dy = d.p.y - pos.y, dz = d.p.z - pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > d.max || dist < 0.01) continue;
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / dist;
      if (dot < d.cone) continue;
      const acts = this.getActionsFor(d.id);
      if (!acts.length) continue;
      const score = dot - dist * 0.025;
      if (!best || score > best.score) best = { id: d.id, acts, score };
    }
    this.setFocusResult(best ? best.id : null, best ? best.acts : []);
  }
  private clearCurrentActions(): void { this.setFocusResult(null, []); }
  private setFocusResult(id: string | null, acts: GameAction[]): void {
    this.currentFocus = id; this.currentActions = acts;
    World.setFocused(id);
    const ret = this.el('reticle'), label = this.el('focusLabel');
    ret.classList.toggle('has-focus', !!id);
    label.textContent = id ? this.stationLabel(id) : '';
    const sig = (id || '') + '|' + acts.map((a) => a.id + ':' + a.label + ':' + (a.sub || '') + ':' + (a.primary ? 'p' : 's')).join('||');
    if (sig === this.lastActionsSig) return;
    this.lastActionsSig = sig;
    const holder = this.el('actions');
    if (!acts.length) {
      holder.innerHTML = (this.uiState === 'playing' && !this.work) ? '<div class="action-placeholder">看向店内的发光标识<br><small>右侧会出现能做的事</small></div>' : '';
      return;
    }
    holder.innerHTML = acts.map((a, i) => actionButtonHtml(a, i)).join('');
  }
  private stationLabel(id: string): string {
    return ({ teaBar: '热饮吧台', workbench: '返修 / 装配台', shelf: '陈列货架', crates: '后仓备货', counter: '收银台', packing: '直播打包角', puddle: '门口积水' } as Record<string, string>)[id] || '';
  }
  private getActionsFor(id: string): GameAction[] {
    if (this.uiState !== 'playing' || this.work) return [];
    const d = this.data;
    if (id === 'teaBar') {
      const job = d.jobs.teaBar;
      if (job) {
        const o = findOrder(d, job.orderId as number); const p = o && PRODUCTS[o.productKey];
        if (!o || !p) { d.jobs.teaBar = null; }
        else return [{ id: 'station:teaBar', label: '继续：' + (p.steps?.[job.step] ?? ''), sub: `${o.name} · ${o.label}　第 ${job.step + 1}/${p.steps?.length ?? 0} 步`, primary: true, icon: 'cup' }];
      }
      const o = d.queue.find((x) => x.kind === 'tea' && !x.prepared);
      if (!o) return [];
      const p = PRODUCTS[o.productKey];
      return [{ id: 'station:teaBar', label: '开始制作：' + o.label, sub: `${o.name} · 共 ${p.steps?.length ?? 0} 步 · 第 1 步：${p.steps?.[0] ?? ''}`, primary: true, icon: 'cup' }];
    }
    if (id === 'workbench') {
      const job = d.jobs.workbench;
      if (job) {
        const o = findOrder(d, job.orderId as number); const p = o && PRODUCTS[o.productKey];
        if (!o || !p) { d.jobs.workbench = null; }
        else return [{ id: 'station:workbench', label: '继续：' + (p.steps?.[job.step] ?? ''), sub: `${o.name} · ${o.label}　第 ${job.step + 1}/${p.steps?.length ?? 0} 步`, primary: true, icon: 'screw' }];
      }
      const o = d.queue.find((x) => (x.kind === 'refurb' || x.kind === 'custom') && !x.prepared);
      if (!o) return [];
      const p = PRODUCTS[o.productKey];
      return [{ id: 'station:workbench', label: (o.kind === 'custom' ? '开始装配：' : '开始翻新：') + o.label, sub: `${o.name} · 共 ${p.steps?.length ?? 0} 步 · 第 1 步：${p.steps?.[0] ?? ''}`, primary: true, icon: 'screw' }];
    }
    if (id === 'packing') {
      if (!d.liveOrder) return [];
      if (d.jobs.packing) {
        const step = LIVE_STEPS[d.jobs.packing.step] || LIVE_STEPS[0];
        return [{ id: 'station:packing', label: '继续：' + step.label, sub: `直播订单 · 第 ${d.jobs.packing.step + 1}/${LIVE_STEPS.length} 步`, primary: true, icon: 'box' }];
      }
      return [{ id: 'station:packing', label: '开始打包直播订单', sub: `线上已付 ¥${d.liveOrder.price} · 共 ${LIVE_STEPS.length} 步`, primary: true, icon: 'box' }];
    }
    if (id === 'shelf') {
      if (d.carried === 'accessoryBox') return [{ id: 'restock_shelf', label: '拆箱上架 +6 件配件', sub: `当前货架：${d.stock.accessory} 件 · 完成 1 件店务`, primary: true, icon: 'box' }];
      if (d.shelfMessy) return [{ id: 'tidy_shelf', label: '整理陈列货架', sub: '把翻乱的配件摆正 · 完成 1 件店务', primary: true, icon: 'cloth' }];
      if (d.stock.accessory <= 2) return [{ id: 'shelf_hint', label: `配件只剩 ${d.stock.accessory} 件`, sub: '去后仓搬一箱来补货', primary: false, icon: 'box' }];
      return [];
    }
    if (id === 'crates') {
      if (d.carried) return [];
      if (d.stock.accessory >= 10) return [{ id: 'crates_hint', label: '货架还摆得下', sub: `当前配件 ${d.stock.accessory} 件`, primary: false, icon: 'box' }];
      return [{ id: 'carry_box', label: '搬起一箱配件', sub: '送到陈列货架，拆箱上架 +6 件', primary: true, icon: 'box' }];
    }
    if (id === 'counter') {
      if (!d.queue.length) return [];
      const o = d.queue[0];
      if (!isReady(o)) return [{ id: 'counter_not_ready', label: '还不能结账', sub: `还差：${o.label} · ${this.closestStationHint(o.kind)}`, primary: false, icon: 'clock', tone: 'warn' }];
      return [{ id: 'open_pos', label: `收银 · ${o.name}`, sub: `${o.label} ¥${o.price} · ${o.method === 'cash' ? '现金' : '刷卡'}`, primary: true, icon: 'bill' }];
    }
    if (id === 'puddle') {
      if (!d.puddle) return [];
      return [{ id: 'mop', label: '拖干门口雨水', sub: '拿拖把处理 · 完成 1 件店务', primary: true, icon: 'mop' }];
    }
    return [];
  }
  private closestStationHint(kind: Order['kind']): string {
    if (kind === 'tea') return '去左侧「热饮吧台」按步骤制作';
    if (kind === 'refurb') return '去后方「返修 / 装配台」按步骤翻新';
    if (kind === 'custom') return '去后方「返修 / 装配台」按步骤装配';
    return '';
  }

  /* ───────────────────────── 工作与工位 ───────────────────────── */

  private startWork(opts: { duration: number; label: string; tool?: string; kind?: 'station' | 'task'; station?: StationKey; onComplete?: () => void }): void {
    if (this.work || this.uiState !== 'playing') return;
    this.work = {
      elapsed: 0, duration: opts.duration, label: opts.label, tool: opts.tool || 'idle',
      kind: opts.kind || 'task', station: opts.station, onComplete: opts.onComplete,
    };
    this.syncHand(); this.syncWorkBar(); this.syncTicket(); this.updateFocus(); this.sound.sfx('open');
  }
  private finishWorkUI(): void {
    this.work = null; this.syncWorkBar(); this.syncHand();
  }
  private updateWork(dt: number): void {
    if (!this.work) return;
    this.work.elapsed += dt; this.syncWorkBar();
    if (this.work.elapsed >= this.work.duration) {
      const cb = this.work.onComplete;
      this.finishWorkUI();
      if (cb) cb();
      this.syncAll(false); this.updateFocus(); this.saveAccum = Math.max(this.saveAccum, 0.01);
    }
  }
  private getStationSteps(station: StationKey, job: Job): { label: string; duration: number }[] {
    if (station === 'packing') return LIVE_STEPS.map((x) => ({ ...x }));
    const o = findOrder(this.data, job.orderId as number);
    if (!o) return [];
    const p = PRODUCTS[o.productKey];
    const factor = station === 'teaBar' && this.data.upgrades.heater ? 0.65 : 1;
    return (p.steps ?? []).map((label) => ({ label, duration: (p.stepTime ?? 0.5) * factor }));
  }
  private beginStation(station: StationKey): void {
    if (this.work || this.uiState !== 'playing') return;
    const d = this.data;
    let job = d.jobs[station];
    if (!job) {
      let order: Order | null = null;
      if (station === 'teaBar') order = d.queue.find((o) => o.kind === 'tea' && !o.prepared) || null;
      else if (station === 'workbench') order = d.queue.find((o) => (o.kind === 'refurb' || o.kind === 'custom') && !o.prepared) || null;
      else if (station === 'packing' && d.liveOrder) order = { id: -1 } as Order;
      if (!order) { this.showToast('现在没有这类订单。', 'info'); return; }
      job = { orderId: station === 'packing' ? 'live' : order.id, step: 0 };
      d.jobs[station] = job;
    }
    const steps = this.getStationSteps(station, job);
    const step = steps[job.step];
    if (!step) { d.jobs[station] = null; this.updateFocus(); return; }
    this.startWork({
      kind: 'station', station, duration: step.duration, label: step.label,
      tool: station === 'teaBar' ? 'cup' : station === 'workbench' ? 'screw' : 'tape',
      onComplete: () => {
        job!.step += 1;
        if (job!.step >= steps.length) this.completeStation(station, job!);
        else { this.showToast('这一步完成，继续下一步：' + steps[job!.step].label, 'good', 1700); this.sound.sfx('click'); }
        this.saveAccum = Math.max(this.saveAccum, 0.01);
      },
    });
  }
  private completeStation(station: StationKey, job: Job): void {
    this.data.jobs[station] = null;
    if (station === 'packing') { this.completeLiveOrder(); return; }
    const o = findOrder(this.data, job.orderId as number); if (!o) return;
    o.prepared = true;
    this.sound.sfx('success');
    this.feed('已做好：' + o.label, 'good');
    this.showToast(`${o.name}的「${o.label}」做好了，已经放到待取架。`, 'good', 2600);
    this.syncHand(); this.syncVisuals(); this.syncTicket(); this.syncMarkers(); this.syncMarkers();
  }
  private completeLiveOrder(): void {
    const lo = this.data.liveOrder; if (!lo) return;
    const price = lo.price;
    this.data.liveOrder = null; this.data.liveOrderDone = true;
    this.data.cash += price; this.data.daily.revenue += price; this.data.daily.liveOrders += 1;
    this.data.totals.revenue += price; this.data.totals.liveOrders += 1;
    this.data.fans += this.data.upgrades.light ? 5 : 3;
    addLog(this.data, '直播订单成交', price);
    this.sound.sfx('live'); this.sound.sfx('coin');
    this.feed('直播订单成交 +¥' + price, 'gold');
    this.showToast('包裹已放进待发筐，线上货款 ¥' + price + ' 已到账！', 'good', 3200);
    this.syncHud(); this.syncGoals(); this.syncTicket(); this.syncVisuals(); this.syncMarkers();
  }
  private completeChore(): void { countChore(this.data); this.syncGoals(); }

  /* ───────────────────────── 情境动作执行 ───────────────────────── */

  private triggerAction(index: number): void {
    if (this.uiState !== 'playing' || this.work) return;
    const a = this.currentActions[index]; if (!a) return;
    this.performAction(a.id);
  }
  private performAction(id: string): void {
    if (!id || this.uiState !== 'playing') return;
    this.sound.resume(); this.sound.sfx('click');
    if (id.startsWith('station:')) { this.beginStation(id.split(':')[1] as StationKey); return; }
    if (id === 'tidy_shelf') {
      this.startWork({ kind: 'task', duration: 0.8, label: '整理陈列货架', tool: 'idle', onComplete: () => {
        this.data.shelfMessy = false; this.completeChore(); this.sound.sfx('success');
        this.showToast('陈列架整整齐齐，顺眼多了。', 'good'); this.syncVisuals(); this.syncMarkers();
      } }); return;
    }
    if (id === 'restock_shelf') {
      this.startWork({ kind: 'task', duration: 0.72, label: '拆箱上架 +6 件配件', tool: 'idle', onComplete: () => {
        this.data.carried = null; this.data.stock.accessory = Math.min(12, this.data.stock.accessory + 6);
        this.data.daily.restocks += 1; this.completeChore(); this.sound.sfx('success');
        this.feed('配件上架 +6 件', 'good'); this.showToast('一箱配件整整齐齐摆上了货架。', 'good');
        this.syncHand(); this.syncVisuals(); this.syncMarkers();
      } }); return;
    }
    if (id === 'carry_box') {
      if (this.data.carried) return;
      this.data.carried = 'accessoryBox'; this.syncHand(); this.sound.sfx('open');
      this.showToast('搬起一箱配件。送到左边「陈列货架」拆箱上架。', 'info', 3000);
      this.saveAccum = Math.max(this.saveAccum, 0.01); this.updateFocus(); return;
    }
    if (id === 'mop') {
      if (!this.data.puddle) return;
      this.startWork({ kind: 'task', duration: 0.95, label: '拖干门口雨水', tool: 'mop', onComplete: () => {
        this.data.puddle = false; this.completeChore(); this.sound.sfx('success');
        this.showToast('门口拖得干干净净，雨还在下。', 'good'); this.syncVisuals(); this.syncMarkers();
      } }); return;
    }
    if (id === 'open_pos') { const o = this.data.queue[0]; if (o) this.openPOS(o); return; }
    if (id === 'counter_not_ready') {
      const o = this.data.queue[0]; if (o) this.showToast(`还差「${o.label}」：${this.closestStationHint(o.kind)}。`, 'info', 3200);
      this.sound.sfx('error'); return;
    }
    if (id === 'shelf_hint') { this.showToast('配件快卖完了。去右后方「后仓备货」搬一箱配件，再回货架拆箱上架。', 'info', 3600); return; }
    if (id === 'crates_hint') { this.showToast('货架暂时还摆得下，先把今天的单子做好。', 'info'); return; }
  }

  /* ───────────────────────── 顾客、日程与主循环 ───────────────────────── */

  private queueSpot(index: number): { x: number; z: number } {
    if (index < World.queueSpots.length) return World.queueSpots[index];
    const last = World.queueSpots[World.queueSpots.length - 1];
    return { x: last.x - 1.15 * (index - World.queueSpots.length + 1), z: last.z };
  }
  private spawnVisual(order: Order, restore = false): VisualCustomer {
    const look = LOOKS[order.who] || LOOKS.passer1;
    const cust = World.createCustomer(look);
    const label = World.createCustomerLabel(`${order.name} · ${isReady(order) ? '待收银' : '待制作'}`);
    cust.group.add(label.sprite);
    let x: number, z: number;
    if (restore) { const p = this.queueSpot(this.data.queue.findIndex((o) => o.id === order.id)); x = p.x; z = p.z; }
    else { x = 0.15 + ((order.id % 3) - 1) * 0.26; z = 7.35; }
    cust.group.position.set(x, 0, z); cust.group.rotation.y = Math.PI;
    World.getScene().add(cust.group);
    const vc: VisualCustomer = { cust, label, leaving: false };
    this.visualCustomers.set(order.id, vc);
    return vc;
  }
  private clearVisualCustomers(): void {
    for (const vc of this.visualCustomers.values()) { if (vc.cust?.group?.parent) vc.cust.group.parent.remove(vc.cust.group); }
    this.visualCustomers.clear();
  }
  private restoreCustomers(): void {
    this.clearVisualCustomers();
    for (const o of this.data.queue) this.spawnVisual(o, true);
    this.syncVisuals(); this.syncTicket(); this.syncMarkers();
  }
  private processSchedule(): void {
    const outcome = advanceSchedule(this.data);
    for (const order of outcome.arrivals) {
      this.spawnVisual(order);
      this.sound.sfx('bell');
      this.showToast(`${order.name}进店了：${order.label}（¥${order.price}）`, 'info', 2400);
    }
    for (const ev of outcome.events) {
      if (ev.kind === 'puddle') { this.showToast('门口积了一滩雨水。拖把就在门边，抽空拖一拖。', 'info', 3300); this.sound.sfx('bell'); }
      else if (ev.kind === 'messy') { this.showToast('客人翻乱了陈列架，有空去整理一下。', 'info', 3000); }
      else if (ev.kind === 'liveOrder') {
        this.sound.sfx('live'); this.sound.sfx('open');
        this.feed('直播新订单 +¥' + ev.price, 'live');
        this.showToast('直播角来单了！去右侧「直播打包角」：装盒、贴单、放进待发筐。', 'gold', 4000);
      }
    }
    if (outcome.arrivals.length || outcome.events.length) { this.syncAll(false); this.saveAccum = Math.max(this.saveAccum, 0.01); }
  }
  private updateCustomers(dt: number): void {
    for (const [id, vc] of Array.from(this.visualCustomers.entries())) {
      const idx = this.data.queue.findIndex((o) => o.id === id);
      let tx: number, tz: number;
      if (idx >= 0) { const p = this.queueSpot(idx); tx = p.x; tz = p.z; vc.leaving = false; }
      else { tx = 0.1; tz = 7.75; vc.leaving = true; }
      const g = vc.cust.group as any; const dx = tx - g.position.x, dz = tz - g.position.z; const dist = Math.hypot(dx, dz);
      const moving = dist > 0.025;
      if (moving) { const step = Math.min(dist, dt * 1.55); g.position.x += dx / dist * step; g.position.z += dz / dist * step; }
      const face = moving ? { x: tx, z: tz } : { x: 4.7, z: 1.8 };
      World.animateCustomer(vc.cust, moving, dt, face);
      const o = this.data.queue.find((x) => x.id === id);
      const txt = o ? `${o.name} · ${isReady(o) ? '待收银' : '待制作'}` : '谢谢惠顾！';
      World.setCustomerLabel(vc.label, txt);
      if (idx < 0 && dist < 0.15) { if (g.parent) g.parent.remove(g); this.visualCustomers.delete(id); }
    }
  }
  private updatePlaying(dt: number): void {
    this.data.dayElapsed += dt;
    if (this.data.dayElapsed >= DAY_DURATION) { this.finishDay('time'); return; }
    this.processSchedule();
    if (!this.work) {
      let ix = this.joy.x, iy = this.joy.y;
      if (this.keys.KeyA) ix -= 1;
      if (this.keys.KeyD) ix += 1;
      if (this.keys.KeyW) iy += 1;
      if (this.keys.KeyS) iy -= 1;
      // 低帧率设备上也按真实经过时间推进：把一帧拆成多个 ≤33ms 的移动子步，避免穿墙并保持营业时钟准确。
      let remaining = dt;
      while (remaining > 0.0001) { const sub = Math.min(0.033, remaining); World.move(sub, ix, iy); remaining -= sub; }
    } else World.move(dt, 0, 0);
    const lr = (this.keys.ArrowRight ? 1 : 0) - (this.keys.ArrowLeft ? 1 : 0);
    const ud = (this.keys.ArrowUp ? 1 : 0) - (this.keys.ArrowDown ? 1 : 0);
    if (lr || ud) World.lookBy(-lr * dt * 1.7 * this.data.settings.sensitivity, ud * dt * 1.35 * this.data.settings.sensitivity);
    this.updateWork(dt);
    this.updateCustomers(dt);
    this.updateFocus();
    this.clockAccum += dt;
    if (this.clockAccum > 0.1) { this.clockAccum = 0; this.syncClock(false); }
    this.saveAccum += dt;
    if (this.saveAccum > 2.2) this.saveNow();
  }
  private loop(ts: number): void {
    window.requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.25, this.lastTime ? (ts - this.lastTime) / 1000 : 0.016);
    this.lastTime = ts;
    if (this.data && this.uiState === 'playing') this.updatePlaying(dt);
    if (this.saveAccum > 2.2 && this.uiState === 'playing') this.saveNow();
    World.update(dt); World.render();
  }

  /* ───────────────────────── 收银 POS ───────────────────────── */

  private openPOS(order: Order): void {
    if (this.uiState !== 'playing' || this.work) return;
    if (!order || this.data.queue[0] !== order || !isReady(order)) return;
    this.posState = { orderId: order.id, flipped: new Set(), scanned: new Set(), scannedAll: false, change: [0, 0, 0, 0, 0], message: '', success: false, successInfo: null };
    this.sound.sfx('open'); this.saveAccum = Math.max(this.saveAccum, 0.01);
    this.send({ type: 'OPEN_CHECKOUT' });
  }
  private bindPosActions(): void {
    this.overlayActions = {
      closePOS: () => this.closePOS(),
      flipItem: (neg) => {
        if (!this.posState) return;
        const i = Number(neg); if (this.posState.scanned.has(i)) return;
        if (this.posState.flipped.has(i)) this.posState.flipped.delete(i); else this.posState.flipped.add(i);
        this.posState.message = ''; this.sound.sfx('flip'); this.showPOS();
      },
      scanNext: () => {
        if (!this.posState) return;
        const o = findOrder(this.data, this.posState.orderId); if (!o) return;
        const items = getOrderItems(o); let found = -1;
        for (let i = 0; i < items.length; i++) if (this.posState.flipped.has(i) && !this.posState.scanned.has(i)) { found = i; break; }
        this.data.daily.scanTotal += 1;
        if (found < 0) {
          this.data.daily.scanErrors += 1; this.posState.message = '还没露出条码。先点一下左边商品卡片，把它翻到有条码的那面。';
          this.sound.sfx('error'); this.showPOS(); this.saveAccum = Math.max(this.saveAccum, 0.01); return;
        }
        this.posState.scanned.add(found); this.posState.message = ''; this.sound.sfx('scan');
        if (this.posState.scanned.size >= items.length) this.posState.scannedAll = true;
        this.showPOS(); this.saveAccum = Math.max(this.saveAccum, 0.01);
      },
      payCard: () => { if (!this.posState) return; const o = findOrder(this.data, this.posState.orderId); if (o) this.completeSale(o); },
      addMoney: (neg) => { if (!this.posState) return; const i = Number(neg); this.posState.change[i] += 1; this.posState.message = ''; this.sound.sfx('coin'); this.showPOS(); },
      clearChange: () => { if (!this.posState) return; this.posState.change = [0, 0, 0, 0, 0]; this.posState.message = ''; this.showPOS(); },
      confirmChange: () => {
        if (!this.posState) return;
        const o = findOrder(this.data, this.posState.orderId); if (!o) return;
        const due = (o.paidWith ?? o.price) - o.price, inserted = this.changeInserted();
        if (inserted === due) this.completeSale(o);
        else {
          this.posState.message = inserted < due ? `还差 ¥${due - inserted}，再数一数。` : `多放了 ¥${inserted - due}，点“清空托盘”重新来。`;
          this.sound.sfx('error'); this.showPOS();
        }
      },
      finishPOS: () => this.finishPOS(),
    };
  }
  private changeInserted(): number { return this.posState ? this.posState.change.reduce((sum, n, i) => sum + n * DENOMS[i], 0) : 0; }
  private showPOS(): void { if (this.uiState !== 'checkout' || !this.posState) return; this.setOverlayHTML(Tpl.posHtml(this.data, this.posState)); }
  private closePOS(): void { if (this.uiState === 'checkout') { this.posState = null; this.send({ type: 'CLOSE_CHECKOUT' }); } }
  private finishPOS(): void { if (this.uiState === 'checkout') { this.posState = null; this.send({ type: 'CHECKOUT_DONE' }); } }

  private completeSale(order: Order): void {
    if (!this.posState || order.settled) return;
    if (order.id !== this.posState.orderId) return;
    const paidWith = order.paidWith ?? order.price;
    const sold = applySale(this.data, order.id);
    if (!sold) return;
    const change = order.method === 'cash' ? paidWith - sold.price : 0;
    const vc = this.visualCustomers.get(sold.id); if (vc) vc.leaving = true;
    this.posState.success = true;
    this.posState.successInfo = { name: sold.name, label: sold.label, total: sold.price, change, method: sold.method };
    this.sound.sfx('coin'); if (sold.kind === 'custom' || sold.kind === 'refurb') this.sound.sfx('success');
    this.feed('门店收银 +¥' + sold.price, 'gold');
    this.syncHud(); this.syncGoals(); this.syncTicket(); this.syncVisuals(); this.syncMarkers();
    this.saveAccum = Math.max(this.saveAccum, 0.01);
    this.showPOS();
  }

  /* ───────────────────────── 打烊 / 小本子 / 广告 ───────────────────────── */

  private finishDay(reason: string): void {
    if (this.uiState !== 'playing' && this.uiState !== 'paused') return;
    this.work = null; this.hideWorkBarNow(); this.sound.sfx('dayend'); this.resetInputs();
    finishDayData(this.data, reason);
    this.saveNow();
    this.send({ type: 'DAY_ENDED' });
  }
  private buyUpgrade(key: keyof typeof UPGRADES): void {
    const result = buyUpgradeData(this.data, key);
    this.nbMessage = result.message;
    if (result.ok) { this.sound.sfx('upgrade'); this.saveNow(); } else this.sound.sfx('error');
    if (this.uiState === 'notebook') this.setOverlayHTML(Tpl.notebookHtml(this.data, this.nbMessage));
  }
  private requestAdFromNotebook(): void { if (this.uiState === 'notebook' && this.data.day >= 2 && this.data.lastAdDay !== this.data.day) this.send({ type: 'REQUEST_AD' }); }

  /* ───────────────────────── 输入绑定 ───────────────────────── */

  private bindUI(): void {
    this.el('overlay').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-ov]') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      const fn = this.overlayActions[b.dataset.ov || '']; if (!fn) return;
      e.preventDefault(); this.sound.resume(); this.sound.sfx('click'); fn(b.dataset.arg || '', b);
    });
    this.el('actions').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-act-index]') as HTMLElement | null; if (!b) return;
      this.triggerAction(Number(b.dataset.actIndex));
    });
    this.el('menuBtn').addEventListener('click', () => { if (this.uiState === 'playing') this.send({ type: 'PAUSE' }); });
    this.el('soundBtn').addEventListener('click', () => this.toggleSound());
    this.el('goalHead').addEventListener('click', () => {
      const c = this.el('goalCard'), collapsed = c.classList.toggle('collapsed');
      this.el('goalHead').setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });
    this.el('lookHint').addEventListener('click', () => this.hideLookHint());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys = {}; this.resetJoy();
        if (this.uiState === 'playing') { this.saveNow(); this.send({ type: 'PAUSE' }); }
      } else { World.resize(); }
    });
    document.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      if (target && target.id === 'sensRange') {
        this.data.settings.sensitivity = Number(target.value) / 100;
        const out = this.el('sensOut'); if (out) out.textContent = target.value + '%';
        this.saveAccum = Math.max(this.saveAccum, 0.01);
      }
    });
    window.addEventListener('beforeunload', () => { try { if (this.data) this.saveNow(); } catch { /* ignore */ } });
  }
  private toggleSound(): void {
    this.data.settings.sound = !this.data.settings.sound; this.sound.init(); this.sound.applyMute(this.data.settings.sound);
    this.syncHud(); this.saveNow();
    if (this.data.settings.sound) this.sound.sfx('click');
  }
  private resetJoy(): void {
    const k = this.el('joyKnob'); if (k) k.style.transform = 'translate(-50%, -50%)';
    this.joy.x = 0; this.joy.y = 0; this.joy.pointer = null;
  }
  private resetInputs(): void { this.keys = {}; this.resetJoy(); this.lookPointer = null; this.el('stage')?.classList.remove('dragging'); }
  private bindJoystick(): void {
    const el = this.el('joystick'), knob = this.el('joyKnob'); const maxR = 38;
    const update = (e: PointerEvent) => {
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.joy.x = dx / maxR; this.joy.y = -dy / maxR;
    };
    el.addEventListener('pointerdown', (e) => {
      if (this.uiState !== 'playing') return;
      e.preventDefault(); e.stopPropagation(); this.joy.pointer = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      update(e); this.sound.resume();
    });
    el.addEventListener('pointermove', (e) => { if (this.joy.pointer !== e.pointerId) return; e.preventDefault(); update(e); });
    const end = (e: PointerEvent) => {
      if (this.joy.pointer !== e.pointerId) return;
      this.joy.pointer = null; knob.style.transform = 'translate(-50%, -50%)'; this.joy.x = 0; this.joy.y = 0;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', () => { if (this.joy.pointer !== null) this.resetJoy(); });
  }
  private hideLookHint(): void {
    if (this.lookHintDismissed) return;
    this.lookHintDismissed = true; this.el('lookHint')?.classList.add('hide');
  }
  private bindLook(): void {
    const stage = this.el('stage');
    stage.addEventListener('pointerdown', (e) => {
      if (this.uiState !== 'playing' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      this.lookPointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { stage.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      stage.classList.add('dragging'); this.hideLookHint(); e.preventDefault();
    });
    stage.addEventListener('pointermove', (e) => {
      if (!this.lookPointer || this.lookPointer.id !== e.pointerId) return;
      const dx = e.clientX - this.lookPointer.x, dy = e.clientY - this.lookPointer.y;
      this.lookPointer.x = e.clientX; this.lookPointer.y = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) World.look(dx, dy, this.data.settings.sensitivity);
    });
    const end = (e: PointerEvent) => { if (!this.lookPointer || this.lookPointer.id !== e.pointerId) return; this.lookPointer = null; stage.classList.remove('dragging'); };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end); stage.addEventListener('lostpointercapture', end);
    this.el('lookHint').addEventListener('click', () => this.hideLookHint());
  }
  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement | null;
      if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.code === 'Escape') {
        if (this.uiState === 'checkout') { e.preventDefault(); this.closePOS(); }
        else if (this.uiState === 'paused') { e.preventDefault(); this.send({ type: 'RESUME' }); }
        else if (this.uiState === 'confirm') { e.preventDefault(); this.send({ type: 'CANCEL_RESTART' }); }
        else if (this.uiState === 'playing') { e.preventDefault(); this.send({ type: 'PAUSE' }); }
        return;
      }
      if (this.uiState !== 'playing') return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        this.keys[e.code] = true; if (e.code.startsWith('Arrow')) e.preventDefault(); return;
      }
      if (e.repeat) return;
      if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); this.triggerAction(0); }
      else if (e.code === 'KeyF') this.triggerAction(1);
      else if (e.code === 'KeyQ') this.triggerAction(2);
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.resetJoy(); });
  }
  private onResize(): void {
    World.resize();
    if (window.innerWidth < window.innerHeight && this.data && this.uiState === 'playing' && this.data.dayElapsed < 3) this.el('goalCard').classList.add('collapsed');
  }

  /* ───────────────────────── DOM 浮层与提示 ───────────────────────── */

  private setOverlayHTML(html: string): void {
    const ov = this.el('overlay');
    ov.innerHTML = html; ov.classList.remove('hidden');
    const card = ov.querySelector('.overlay-card'); if (card) card.scrollTop = 0;
  }
  private hideOverlayDOM(): void {
    const ov = this.el('overlay'); ov.classList.add('hidden'); ov.innerHTML = '';
  }
  private showToast(msg: string, type = '', ms = 2600): void {
    // 开场的大手记横幅显示期间不再叠一条 toast，避免手机小屏顶部文字互相遮挡。
    if (typeof performance !== 'undefined' && performance.now() < this.storyVisibleUntil) return;
    const el = this.el('toast');
    el.textContent = msg; el.className = 'toast show' + (type ? ' ' + type : '');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { el.className = 'toast'; }, ms);
  }
  private feed(text: string, tone = 'gold'): void {
    const parent = this.el('tradeFeed'); const el = document.createElement('div');
    el.className = 'feed-item ' + tone; el.textContent = text; parent.appendChild(el);
    window.setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 3300);
  }
  private showStoryBanner(text: string): void {
    this.storyVisibleUntil = performance.now() + 4250;
    let el = document.getElementById('storyBanner');
    if (!el) { el = document.createElement('div'); el.id = 'storyBanner'; this.el('game').appendChild(el); }
    el.innerHTML = '<span>今日手记</span>' + esc(text);
    el.classList.remove('show'); void (el as HTMLElement).offsetWidth; el.classList.add('show');
    if (this.storyTimer) window.clearTimeout(this.storyTimer);
    this.storyTimer = window.setTimeout(() => el!.classList.remove('show'), 4300);
  }
}
