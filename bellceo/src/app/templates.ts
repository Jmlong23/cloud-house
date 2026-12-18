import { DENOMS, UPGRADES, UPGRADE_ORDER, getAdReward } from '../domain/content';
import { getOrderItems, isOwned } from '../domain/engine';
import type { GameAction, GameData, GoalResult, PosState, Settlement } from '../domain/types';

export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string));
export const fmt = (v: unknown): string => Math.round(Number(v) || 0).toLocaleString('zh-CN');

const ICONS: Record<string, string> = {
  cup: '<svg viewBox="0 0 24 24"><path d="M5 8h12v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z"/><path d="M17 10h1a3 3 0 0 1 0 6h-1"/><path d="M8 3v2M12 3v2M16 3v2"/></svg>',
  screw: '<svg viewBox="0 0 24 24"><path d="m14 6 4-4 4 4-4 4z"/><path d="m14 9-9 9"/><path d="m6 14 4 4"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="m3 8 9-5 9 5v9l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v9"/><path d="m8 5.5 9 5"/></svg>',
  cloth: '<svg viewBox="0 0 24 24"><path d="M4 16 9 5l11 5-4 10Z"/><path d="m8 12 8 4M6 17l9 3"/><path d="M12 3v2M19 8l1-1M4 9 3 8"/></svg>',
  mop: '<svg viewBox="0 0 24 24"><path d="m16 3-8 11"/><path d="M6 12c3 1 4 3 4 7-2 1-5 1-8 0 0-3 1-5 4-7Z"/><path d="m10 12 6-1"/></svg>',
  bill: '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8Z"/></svg>',
  scan: '<svg viewBox="0 0 24 24"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3"/><path d="M7 12h10M7 9v6M11 9v6M15 9v6M18 9v6"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9 8l3 4 3-4M12 12v5M9 14h6"/></svg>',
  live: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/></svg>',
};
export function svgIcon(name: string): string { return ICONS[name] || ICONS.clock; }

export function actionButtonHtml(a: GameAction, i: number): string {
  return `<button type="button" class="action ${a.primary ? 'primary' : 'secondary'} ${a.tone || ''}" data-act-index="${i}" aria-label="${esc(a.label)}">
    <span class="keycap">${['E', 'F', 'Q'][i] || ''}</span>
    <span class="action-icon">${svgIcon(a.icon)}</span>
    <span class="action-text"><b>${esc(a.label)}</b>${a.sub ? `<small>${esc(a.sub)}</small>` : ''}</span>
  </button>`;
}

export function welcomeHtml(): string {
  return `<div class="overlay-card welcome-card">
    <div class="welcome-left">
      <span class="welcome-kicker">FOUNDER STORY · DAY SHIFT</span>
      <h1 class="welcome-logo"><span>敲钟吧！</span><b>CEO</b></h1>
      <p class="welcome-tag">从雨天旧铺，到上市钟声</p>
      <div class="welcome-sign">“店别关。雨天进门的人，心里都装着事。”</div>
    </div>
    <div class="welcome-right">
      <p class="welcome-lead">爷爷把半间<strong>旧物时光铺</strong>留给了你。每天 <b>09:00 开门，18:00 打烊</b>：你既是老板，也是店里唯一的店员。一杯热茶、一张小票、一台亲手装好的收音机，都是将来敲钟的底气。</p>
      <div class="welcome-chips"><span>第一人称 3D</span><span>无等级 · 靠经营</span><span>三个营业日试玩</span></div>
      <div class="welcome-controls"><div><i>◉</i><span>左下摇杆走路</span></div><div><i>↔</i><span>左屏滑动看店</span></div><div><i>○</i><span>看标识，点右侧动作</span></div></div>
      <button type="button" class="btn btn-gold btn-xl welcome-start" data-ov="start">拉开卷帘门 · 开始营业</button>
      <p class="welcome-foot">手机横屏体验最佳 · 进度自动保存在本机 · 第 1 个营业日不展示广告</p>
    </div>
  </div>`;
}

export function posSuccessHtml(data: GameData, pos: PosState): string {
  const si = pos.successInfo!;
  return `<div class="overlay-card pos-success">
    <div class="success-burst">✓</div>
    <span class="kicker">收款成功 · 已打印小票</span>
    <h2>${esc(si.name)} 的订单已结清</h2>
    <div class="success-amount">+¥${si.total}</div>
    <p>${esc(si.label)}　·　${si.method === 'cash' ? `现金找零 ¥${si.change}` : '刷卡支付'}</p>
    <p class="pos-success-sub">今日已接待 ${data.daily.served} 位客人，营业额 ¥${Math.round(data.daily.revenue)}。</p>
    <button type="button" class="btn btn-gold btn-wide" data-ov="finishPOS">交付商品 · 送客 →</button>
  </div>`;
}

export function posHtml(data: GameData, pos: PosState): string {
  if (pos.success) return posSuccessHtml(data, pos);
  const o = data.queue.find((x) => x.id === pos.orderId);
  if (!o) return '';
  const items = getOrderItems(o);
  const total = o.price;
  const scannedCount = pos.scanned.size;
  const itemCards = items.map((it, i) => {
    const flipped = pos.flipped.has(i);
    const scanned = pos.scanned.has(i);
    return `<button type="button" class="pos-item ${flipped ? 'flipped' : ''} ${scanned ? 'scanned' : ''}" data-ov="flipItem" data-arg="${i}" ${scanned ? 'disabled' : ''} aria-label="${esc(it.label)}，点一下翻面查看条码">
      <span class="pos-item-inner">
        <span class="pos-face pos-front"><span class="pos-kind">${it.kind === 'tea' ? '现制热饮' : it.kind === 'custom' ? '自研定制' : it.kind === 'refurb' ? '返修服务' : '店售配件'}</span><b>${esc(it.label)}</b><small>¥${it.price}　·　点一下翻面</small></span>
        <span class="pos-face pos-back"><span class="barcode">${'<i></i>'.repeat(34)}</span><small>${scanned ? '已扫描 ✓' : '条码面 · 等扫码枪'}</small></span>
      </span>${scanned ? '<span class="pos-done">✓</span>' : ''}
    </button>`;
  }).join('');
  const stepsHTML = `<div class="pos-checklist">
    <div class="${scannedCount ? 'done' : 'active'}"><i>${scannedCount ? '✓' : '1'}</i><span>点商品卡片翻面，露出条码</span></div>
    <div class="${pos.scannedAll ? 'done' : (scannedCount ? 'active' : '')}"><i>${pos.scannedAll ? '✓' : '2'}</i><span>用扫码枪扫下条码 <b>${scannedCount}/${items.length}</b></span></div>
    <div class="${pos.scannedAll ? 'active' : ''}"><i>3</i><span>${o.method === 'cash' ? '收现金，在托盘里凑出找零' : '刷卡支付'}</span></div>
  </div>`;
  let right = '';
  if (!pos.scannedAll) {
    right = `<div class="pos-section-label">结账步骤</div>${stepsHTML}
      <button type="button" class="btn btn-gold btn-wide btn-scan" data-ov="scanNext"><span class="scan-ico">▥</span>扫码枪 · 扫下一件</button>
      <p class="pos-sub">先点左边卡片翻到条码面，再按扫码。漏扫不用怕，补扫就行。</p>`;
  } else if (o.method === 'card') {
    right = `<div class="pos-section-label">支付</div><div class="pos-total"><span>合计</span><strong>¥${total}</strong></div><div class="method-banner">顾客选择：刷卡支付</div><button type="button" class="btn btn-gold btn-wide btn-scan" data-ov="payCard">刷卡支付 ¥${total}</button><p class="pos-sub">扫码完成。正在等待顾客输入密码…（点一下即模拟完成）</p>`;
  } else {
    const due = (o.paidWith ?? total) - total;
    const inserted = pos.change.reduce((sum, n, i) => sum + n * DENOMS[i], 0);
    const denomHTML = DENOMS.map((d, i) => `<button type="button" class="denom ${pos.change[i] ? 'used' : ''}" data-ov="addMoney" data-arg="${i}" aria-label="放入 ${d} 元">¥${d}<small>${pos.change[i] ? '×' + pos.change[i] : '放入'}</small></button>`).join('');
    right = `<div class="pos-section-label">现金支付</div>
      <div class="pos-total"><span>合计</span><strong>¥${total}</strong></div>
      <div class="cash-bill">顾客递来 <b>¥${o.paidWith}</b><span>应找 <strong>¥${due}</strong></span></div>
      <div class="change-tray"><span>托盘已放</span><strong>¥${inserted}</strong><small>应找 ¥${due}</small></div>
      <div class="denoms">${denomHTML}</div>
      <div class="pos-row"><button type="button" class="btn btn-soft btn-small" data-ov="clearChange">清空托盘</button><button type="button" class="btn btn-gold" data-ov="confirmChange">确认找零</button></div>
      <p class="pos-msg">${esc(pos.message || (due === 0 ? '刚好，不用找零。按确认找零即可。' : '从钱箱挑出正确的纸币和硬币，凑够应找金额。'))}</p>`;
  }
  return `<div class="overlay-card pos-card">
    <div class="pos-head">
      <div><span class="kicker">收银台 · 正在接待</span><h2>${esc(o.name)} 的订单</h2></div>
      <div class="pos-head-right"><span class="method-pill ${o.method}">${o.method === 'cash' ? '现金支付' : '刷卡支付'}</span><button type="button" class="ov-close" data-ov="closePOS" aria-label="离开收银台">×</button></div>
    </div>
    <div class="pos-grid">
      <section class="pos-left"><div class="pos-section-label">商品小票 · 共 ${items.length} 件</div><div class="pos-items">${itemCards}</div><div class="pos-tip">手边就是扫码枪和钱箱。翻面、扫码、找零，都是这间小店每天的真实动作。</div></section>
      <section class="pos-right">${right}</section>
    </div>
  </div>`;
}

export function settlementHtml(s: Settlement): string {
  const rows = s.goals.map((g: GoalResult) => `<li class="${g.met ? 'met' : 'miss'}"><i>${g.met ? '✓' : '·'}</i><span>${g.label}</span><b>${g.text}</b></li>`).join('');
  return `<div class="overlay-card receipt-card">
    <div class="receipt-paper">
      <div class="receipt-top"><span class="receipt-shop">旧物时光铺 · 日结</span><span class="receipt-day">第 ${s.day} 营业日　09:00—18:00</span></div>
      <div class="receipt-total"><span>今日营业额</span><strong>¥${fmt(s.revenue)}</strong></div>
      <div class="receipt-mini"><div><small>接待客人</small><b>${s.served}</b></div><div><small>完成店务</small><b>${s.chores}</b></div><div><small>收银准确率</small><b>${s.accuracy}%</b></div><div><small>直播订单</small><b>${s.liveOrders || 0}</b></div></div>
      <div class="receipt-dash"></div>
      <ul class="receipt-goals">${rows}</ul>
      <div class="receipt-bonus"><span>目标奖金 · ${s.goalCount}/3 项达成</span><b>+¥${s.bonus}</b></div>
      <div class="receipt-barcode" aria-hidden="true">${'<i></i>'.repeat(38)}</div>
    </div>
    <div class="receipt-side">
      <span class="kicker">第 ${s.day} 天 · 打烊手记</span>
      <blockquote>${esc(s.story)}</blockquote>
      <p class="receipt-next-hint">天黑了，卷帘门拉下来。现在轮到你决定：明天用什么，把这间店再往前推一点？</p>
      <button type="button" class="btn btn-gold btn-wide btn-next" data-ov="toNotebook">翻开老板的小本子 →</button>
    </div>
  </div>`;
}

export function notebookHtml(data: GameData, nbMessage: string): string {
  const cards = UPGRADE_ORDER.map((key) => {
    const u = UPGRADES[key];
    const owned = isOwned(data, key);
    const locked = key === 'light' && !data.blueprint;
    const can = !owned && !locked && data.cash >= u.cost;
    const btnText = owned ? '已购入' : locked ? '需先立项' : data.cash >= u.cost ? '购入' : '金币不足';
    return `<article class="upgrade-card ${owned ? 'owned' : ''} ${locked ? 'locked' : ''}">
      <div class="up-top"><span class="up-badge">${u.badge}</span><span class="up-tag">${u.tag}</span>${owned ? '<span class="owned-pill">已购入</span>' : ''}</div>
      <h4>${u.name}</h4><p>${u.desc}</p>
      <div class="up-foot"><span class="up-cost">${owned ? '已计入公司资产' : '¥' + u.cost}</span><button type="button" class="btn btn-small ${can ? 'btn-gold' : 'btn-soft'}" data-ov="buy" data-arg="${key}" ${can ? '' : 'disabled'}>${btnText}</button></div>
    </article>`;
  }).join('');
  let adHTML = '';
  if (data.day < 2) adHTML = `<div class="ad-locked">第 1 个营业日不展示广告。明天打烊后，这里会出现自愿观看的「经营加投」激励视频。</div>`;
  else if (data.lastAdDay === data.day) adHTML = `<div class="ad-claimed"><b>今日经营加投已领取</b><span>明天打烊后还可以再来。</span></div>`;
  else {
    const amt = getAdReward(data.day);
    adHTML = `<div class="ad-card"><div class="ad-ribbon">广告 · 自愿观看</div><div class="ad-copy"><h4>今日经营加投</h4><p>完整观看一段赞助视频，经营资金立刻 <b>+¥${amt}</b>。到账后可自由投入研发、生产、备货或设备升级。</p></div><button type="button" class="btn btn-teal" data-ov="ad">观看完整视频 · +¥${amt}</button></div>`;
  }
  const nextText = data.day === 3 && !data.campaignDone ? '收下这三个营业日 →' : `开始第 ${data.day + 1} 营业日 →`;
  return `<div class="overlay-card notebook-card">
    <header class="nb-head"><div><span class="kicker">每天打烊后的决策时间</span><h2>老板的小本子</h2></div><div class="nb-wallet"><small>可用现金</small><strong>¥${fmt(data.cash)}</strong></div></header>
    <div class="nb-body">
      <div class="nb-story"><span>今日手记</span><p>${esc(data.lastSettlement ? data.lastSettlement.story : '')}</p></div>
      <div class="nb-section-title"><span>投什么，明天就长成什么</span><small>所有成长都用金币购买 · 没有等级墙</small></div>
      <div class="upgrade-grid">${cards}</div>
      ${adHTML}
      <div class="nb-notice ${nbMessage ? 'show' : ''}" role="status">${esc(nbMessage)}</div>
    </div>
    <footer class="nb-foot"><span class="nb-foot-hint">买入立即生效，明天开门就能用上。</span><button type="button" class="btn btn-gold btn-next" data-ov="next">${nextText}</button></footer>
  </div>`;
}

export function pauseHtml(data: GameData): string {
  return `<div class="overlay-card pause-card">
    <header class="pause-head"><div><span class="kicker">暂停 · 第 ${data.day} 营业日</span><h2>先歇一口气。</h2></div><button type="button" class="btn btn-gold" data-ov="resume">继续营业</button></header>
    <div class="pause-grid">
      <section><h4>怎么玩</h4><ul class="help-list">
        <li><b>走</b>　左下虚拟摇杆（电脑 WASD）</li>
        <li><b>看</b>　左半屏空白处滑动（电脑鼠标拖动 / 方向键）</li>
        <li><b>做</b>　准星对准发光标识，点右侧情境按钮（E / F / Q）</li>
        <li><b>收银</b>　看小票 → 点商品翻面 → 扫码 → 刷卡或现金找零</li>
        <li><b>经营</b>　18:00 打烊结算，再用金币买研发和设备</li>
      </ul></section>
      <section><h4>手感设置</h4>
        <label class="range-label"><span>视角灵敏度 <b id="sensOut">${Math.round(data.settings.sensitivity * 100)}%</b></span><input id="sensRange" type="range" min="60" max="180" step="5" value="${Math.round(data.settings.sensitivity * 100)}"></label>
        <button type="button" class="btn btn-soft btn-wide" data-ov="sound">声音：${data.settings.sound ? '开启' : '关闭'}</button>
        <p class="pause-note">左侧摇杆和右侧动作按钮始终留在拇指够得到的地方。</p>
      </section>
    </div>
    <footer class="pause-foot"><button type="button" class="btn btn-soft" data-ov="manualClose">提前打烊 · 今日结算</button><button type="button" class="btn btn-soft" data-ov="restartAsk">重新开始试玩</button><span>进度自动保存 · 关掉页面也不怕</span></footer>
  </div>`;
}

export function confirmHtml(): string {
  return `<div class="overlay-card confirm-card"><span class="kicker">再确认一下</span><h2>要从头开始试玩吗？</h2><p>这会清空当前这 3 天的营业进度、图纸、设备和广告领取记录，回到第 1 天 09:00。</p><div class="confirm-actions"><button type="button" class="btn btn-soft" data-ov="restartNo">保留进度</button><button type="button" class="btn btn-danger" data-ov="restartYes">清空并重新开始</button></div></div>`;
}

export function completeHtml(data: GameData): string {
  const t = data.totals;
  return `<div class="overlay-card complete-card">
    <span class="kicker">试玩章节 · 三个营业日</span>
    <h2>雨还在下，<br>但已经有人听见了钟声的前奏。</h2>
    <p class="complete-lead">三天前，你只有爷爷留下的半间旧铺、五百块钱和一只坏收音机。<br>现在，这间店开始有了自己的产品、客人和故事。</p>
    <div class="complete-stats"><div><small>累计营业额</small><b>¥${fmt(t.revenue)}</b></div><div><small>服务客人</small><b>${t.served} 位</b></div><div><small>粉丝</small><b>${fmt(data.fans)}</b></div><div><small>自研立项</small><b>${data.blueprint ? '已立项' : '未立项'}</b></div></div>
    <p class="complete-note">${data.blueprint ? '「晴空 01」已经在货架上。接下来还有直播间的大场、自家工厂的第一箱货，以及海风剧场重新亮灯的那个下午。' : '你还没有立项自己的产品。不过没关系，第四天的小本子还在，随时可以把晴空 01 写进图纸里。'}</p>
    <div class="complete-actions"><button type="button" class="btn btn-gold btn-wide" data-ov="continue">继续自由营业 →</button><button type="button" class="btn btn-soft" data-ov="restartAsk">重新开始试玩</button></div>
    <p class="complete-foot">更多营业日、完整 14 天上市线、员工与工厂正在后续版本等着你。</p>
  </div>`;
}

export function mockAdHtml(remaining: number, amount: number): string {
  const canClaim = remaining <= 0;
  return `<div class="overlay-card ad-mock-card">
    <span class="ad-preview-flag">本地预览 · 演示广告</span>
    <div class="ad-mock-screen"><div class="ad-mock-logo">CEO</div><h2>把今天，投进明天。</h2><p>这里将在 TapTap 正式包中由激励视频广告承载。<br>本地预览使用 3 秒占位动画，不会连接真实广告。</p></div>
    <div class="ad-mock-progress"><i style="width:${Math.round((3 - remaining) / 3 * 100)}%"></i></div>
    <div class="ad-mock-actions"><button type="button" class="btn btn-soft" data-ov="cancelAd">提前关闭（不获得奖励）</button><button type="button" class="btn btn-gold" data-ov="claimAd" ${canClaim ? '' : 'disabled'}>${canClaim ? '领取经营加投 +¥' + amount : `请完整观看 ${remaining} 秒…`}</button></div>
    <p class="ad-mock-foot">正式环境：仅完整观看并触发 isEnded 才发奖；无填充/失败不会卡住经营。</p>
  </div>`;
}
export function adLoadingHtml(): string {
  return `<div class="overlay-card ad-mock-card"><span class="ad-preview-flag">TapTap 激励视频</span><div class="ad-mock-screen"><div class="ad-mock-logo">CEO</div><h2>正在加载视频…</h2><p>完整观看后，经营加投会立刻进入你的公司现金。</p></div><p class="ad-mock-foot">如遇无填充或网络问题，会直接返回小本子，不影响经营。</p></div>`;
}
