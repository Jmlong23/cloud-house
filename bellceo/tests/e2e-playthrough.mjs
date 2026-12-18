// 全流程自动试玩（手机横屏 844×390）：实际点击按钮完成收银找零、备餐、打烊、广告、研发与 3 天试玩。
// 运行：node tests/e2e-playthrough.mjs [url]
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const url = process.argv[2] || 'http://127.0.0.1:8767/index.html';
const outDir = 'test-results';
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-crash-reporter'],
});
const context = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push('[console] ' + m.text()); });
await page.goto(url, { waitUntil: 'load' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1300);
const log = (...a) => console.log(...a);
const state = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__CEO__.getState())));
const ui = () => page.evaluate(() => window.__CEO__.getUi());
const focus = () => page.evaluate(() => window.__CEO__.getFocus());

// 各工位的安全站位：与 domain 场景坐标一致，由测试计算朝向（真实玩家用摇杆走过去）。
const STANDS = {
  teaBar: [-6.85, -0.8, 'teaBar'],
  workbench: [-1.5, -4.9, 'workbench'],
  shelf: [-4.2, 2.72, 'shelf'],
  crates: [5.6, -4.92, 'crates'],
  counter: [4.7, 3.4, 'counter'],
  packing: [8.9, -2.6, 'packing'],
  puddle: [1.45, 5.32, 'puddle'],
};
await page.evaluate((stands) => {
  window.__go = (key) => {
    const c = window.__CEO__; const [x, z, spot] = stands[key]; const t = c.World.spots[spot];
    const dx = t.x - x, dz = t.z - z, horiz = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(t.y - c.World.cam.height, horiz);
    c.teleport(x, z, yaw, pitch);
    return c.getFocus();
  };
}, STANDS);
async function go(key) {
  await page.evaluate((k) => window.__go(k), key);
  await page.waitForTimeout(160);
  return focus();
}
async function waitFocus(id) {
  try {
    await page.waitForFunction((spot) => window.__CEO__.getUi() === 'playing' && window.__CEO__.getFocus().id === spot, id, { timeout: 4000 });
  } catch (e) {
    const info = await page.evaluate(() => ({ ui: window.__CEO__.getUi(), focus: window.__CEO__.getFocus(), workLabel: document.getElementById('workLabel').textContent, bar: document.getElementById('workBar').className, jobs: window.__CEO__.getState().jobs, elapsed: window.__CEO__.getState().dayElapsed, queue: window.__CEO__.getState().queue.map(o => ({ id: o.id, prepared: o.prepared, kind: o.kind, name: o.name })) }));
    console.log('waitFocus failed', id, JSON.stringify(info));
    await page.screenshot({ path: `${outDir}/e2e-fail.png` });
    throw e;
  }
}
async function clickAction(index = 0) {
  const btn = page.locator('#actions .action').nth(index);
  await btn.waitFor({ state: 'visible', timeout: 3000 });
  await btn.click();
}
async function doStation(key, steps, stepWait = 850) {
  await go(key);
  for (let i = 0; i < steps; i++) {
    await waitFocus(key);
    const label = await page.evaluate(() => window.__CEO__.getFocus().actions[0]?.label);
    console.log(`  [${key}] step ${i + 1}/${steps}: ${label}`);
    await clickAction(0);
    await page.waitForTimeout(stepWait);
    const nowUi = await ui();
    if (nowUi !== 'playing') throw new Error(`station ${key} step ${i} left playing unexpectedly: ${nowUi} (${label})`);
  }
  // 最后一步完成后工位不再有待做动作，准星会自动失去焦点；等工序进度条收尾即可。
  await page.waitForFunction(() => !document.getElementById('workBar').classList.contains('show'), null, { timeout: 4000 });
  await page.waitForTimeout(120);
}
async function jumpTo(t, wait = 280) {
  await page.evaluate((val) => window.__CEO__.debugSetTime(val), t);
  await page.waitForTimeout(wait);
}
async function openCounter() {
  await go('counter');
  await waitFocus('counter');
  await clickAction(0);
  await page.waitForFunction(() => window.__CEO__.getUi() === 'checkout', null, { timeout: 3000 });
}
async function flipAndScan() {
  // 当前测试中每张顾客订单均只有 1 件商品：点卡片翻面，再按扫码枪。
  await page.locator('.pos-item').first().click();
  await page.waitForTimeout(150);
  await page.locator('[data-ov="scanNext"]').click();
  await page.waitForTimeout(160);
}
async function finishPOS() {
  await page.locator('[data-ov="finishPOS"]').click();
  await page.waitForFunction(() => window.__CEO__.getUi() === 'playing', null, { timeout: 3000 });
  await page.waitForTimeout(120);
}
async function payCard() {
  await page.locator('[data-ov="payCard"]').click();
  await page.waitForSelector('[data-ov="finishPOS"]', { timeout: 3000 });
  await finishPOS();
}
async function payCash(coins) {
  // coins 为面额数组，例如 [20, 1]。
  for (const coin of coins) {
    const idx = [50, 20, 10, 5, 1].indexOf(coin);
    assert.ok(idx >= 0, 'unknown denomination ' + coin);
    await page.locator(`[data-ov="addMoney"][data-arg="${idx}"]`).click();
    await page.waitForTimeout(60);
  }
  await page.locator('[data-ov="confirmChange"]').click();
  await page.waitForTimeout(150);
  await page.waitForSelector('[data-ov="finishPOS"]', { timeout: 3000 });
  await finishPOS();
}
async function serveTea(item, coins, isCard = false, steps = 4) {
  const before = await state();
  const target = before.queue.find((o) => o.kind === 'tea');
  assert.ok(target, 'need tea order in queue');
  await doStation('teaBar', steps, 780);
  let s = await state();
  assert.equal(s.queue.find((o) => o.id === target.id)?.prepared, true, 'tea prepared');
  await openCounter(); await flipAndScan();
  if (isCard) await payCard(); else await payCash(coins);
}
async function servePrepared(key, kind, coins, isCard, steps, wait = 850) {
  const before = await state();
  const target = before.queue.find((o) => o.kind === kind && !o.prepared);
  assert.ok(target, `need ${kind} order in queue`);
  await doStation(key, steps, wait);
  const s = await state();
  assert.equal(s.queue.find((o) => o.id === target.id)?.prepared, true, `${kind} prepared`);
  await openCounter(); await flipAndScan();
  if (isCard) await payCard(); else await payCash(coins);
}
async function serveAccessory(coins, isCard = false) {
  const before = await state();
  const target = before.queue.find((o) => o.kind === 'accessory');
  assert.ok(target, 'need accessory order in queue');
  await openCounter(); await flipAndScan();
  if (isCard) await payCard(); else await payCash(coins);
}

/* ───────────── 0. 欢迎页 + 触控测试 ───────────── */
assert.equal(await ui(), 'title', 'first visit should open title');
await page.screenshot({ path: `${outDir}/e2e-01-welcome.png` });
await page.locator('[data-ov="start"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'playing', null, { timeout: 4000 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/e2e-02-shop.png` });

// 真实指针操作：拖摇杆应让相机移动；拖左半屏应改变朝向。
const posBefore = await page.evaluate(() => ({ x: window.__CEO__.World.cam.pos.x, z: window.__CEO__.World.cam.pos.z, yaw: window.__CEO__.World.cam.yaw }));
const joyBox = await page.locator('#joystick').boundingBox();
assert.ok(joyBox, 'joystick bounding box');
await page.mouse.move(joyBox.x + joyBox.width / 2, joyBox.y + joyBox.height / 2);
await page.mouse.down();
await page.mouse.move(joyBox.x + joyBox.width / 2, joyBox.y + joyBox.height / 2 - 36, { steps: 5 });
await page.waitForTimeout(700);
await page.mouse.up();
const posAfter = await page.evaluate(() => ({ x: window.__CEO__.World.cam.pos.x, z: window.__CEO__.World.cam.pos.z, yaw: window.__CEO__.World.cam.yaw }));
assert.ok(Math.hypot(posAfter.x - posBefore.x, posAfter.z - posBefore.z) > 0.25, 'joystick should move camera');
const yawBefore = await page.evaluate(() => window.__CEO__.World.cam.yaw);
await page.mouse.move(250, 190); await page.mouse.down(); await page.mouse.move(330, 205, { steps: 6 }); await page.mouse.up();
await page.waitForTimeout(150);
const yawAfter = await page.evaluate(() => window.__CEO__.World.cam.yaw);
assert.ok(Math.abs(yawAfter - yawBefore) > 0.05, 'drag on left half should rotate view');
log('✓ 横屏欢迎页、虚拟摇杆移动、左半屏拖动视角');

/* ───────────── 1. 第 1 天：教学日 ───────────── */
await page.evaluate(() => window.__CEO__.teleport(0.8, 5.8, 0.08, -0.05));
await jumpTo(6.5); // 第一位：林姨 · 热姜茶 12 元，现金 20 找 8
let s = await state();
assert.equal(s.queue.length, 1); assert.equal(s.queue[0].name, '林姨'); assert.equal(s.queue[0].kind, 'tea'); assert.equal(s.queue[0].paidWith, 20);
await go('teaBar'); await waitFocus('teaBar');
assert.equal((await focus()).actions[0].label, '开始制作：热姜茶');
await page.screenshot({ path: `${outDir}/e2e-03-teabar.png` });
await doStation('teaBar', 4, 780);
await openCounter();
await page.screenshot({ path: `${outDir}/e2e-04-pos-scan.png` });
await flipAndScan();
await page.screenshot({ path: `${outDir}/e2e-05-pos-cash.png` });
await payCash([5, 1, 1, 1]); // 8 元
s = await state(); assert.equal(s.cash, 512, 'cash after first sale'); assert.equal(s.queue.length, 0); assert.equal(s.daily.served, 1);
log('✓ 第 1 位：翻面扫码、现金 20 找 8、收款成功');

await jumpTo(31.6); // 小川：电池套装 8 元，现金 10 找 2；水滩已在 18.9s 触发
s = await state(); assert.equal(s.queue.length, 1); assert.equal(s.queue[0].name, '小川'); assert.equal(s.queue[0].kind, 'accessory');
await serveAccessory([1, 1]);
s = await state(); assert.equal(s.cash, 520); assert.equal(s.stock.accessory, 3); assert.equal(s.daily.served, 2);
// 拖地：完成 1 件店务
await go('puddle'); await waitFocus('puddle');
await clickAction(0); await page.waitForTimeout(1150);
s = await state(); assert.equal(s.puddle, false); assert.equal(s.daily.chores, 1);
log('✓ 第 2 位：配件结账、库存扣减、拖干雨水');

await jumpTo(80.0); // 79.8s：第三位 · 桂花热茶 13 元，刷卡；63s 时货架已乱
s = await state(); assert.equal(s.queue.length, 1); assert.equal(s.queue[0].kind, 'tea'); assert.equal(s.queue[0].method, 'card');
assert.equal(s.shelfMessy, true);
await serveTea(null, [], true, 4);
s = await state(); assert.equal(s.cash, 533); assert.equal(s.daily.served, 3);
assert.equal(s.daily.revenue, 33);
assert.equal(s.daily.chores, 1);
// 整理货架 → 第 2 件店务，达成全部 3 项目标
await go('shelf'); await waitFocus('shelf');
assert.equal((await focus()).actions[0].label, '整理陈列货架');
await clickAction(0); await page.waitForTimeout(1000);
s = await state(); assert.equal(s.shelfMessy, false); assert.equal(s.daily.chores, 2);
await page.screenshot({ path: `${outDir}/e2e-06-day1-playing.png` });
// 提前打烊：暂停 → 提前打烊 → 日结小票
await page.locator('#menuBtn').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'paused');
await page.locator('[data-ov="manualClose"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'settlement', null, { timeout: 3000 });
await page.waitForTimeout(250);
await page.screenshot({ path: `${outDir}/e2e-07-settlement.png` });
s = await state(); assert.equal(s.lastSettlement.goalCount, 3); assert.equal(s.lastSettlement.bonus, 20); assert.equal(s.cash, 553); assert.equal(s.lastSettlement.accuracy, 100);
await page.locator('[data-ov="toNotebook"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'notebook', null, { timeout: 3000 });
assert.equal(await page.locator('.ad-locked').count(), 1, 'day 1 must not show ad reward entry');
assert.equal(await page.locator('.ad-card').count(), 0);
await page.screenshot({ path: `${outDir}/e2e-08-notebook-day1.png` });
// 买研发立项 120 → 现金 433；快热饮炉 140 → 293
await page.locator('[data-ov="buy"][data-arg="blueprint"]').click();
await page.waitForTimeout(250);
s = await state(); assert.equal(s.blueprint, true); assert.equal(s.cash, 433);
await page.locator('[data-ov="buy"][data-arg="heater"]').click();
await page.waitForTimeout(250);
s = await state(); assert.equal(s.upgrades.heater, true); assert.equal(s.cash, 293);
assert.equal(await page.locator('[data-ov="buy"][data-arg="blueprint"]').isDisabled(), true, 'owned card should not offer buying again');
await page.screenshot({ path: `${outDir}/e2e-09-notebook-bought.png` });
await page.locator('[data-ov="next"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'playing', null, { timeout: 4000 });
await page.waitForTimeout(350);
s = await state(); assert.equal(s.day, 2); assert.equal(s.dayElapsed < 2, true); assert.equal(s.cash, 293);
log('✓ 第 1 天：3 项全达成、打烊小票、老板小本子研发/设备投资、进入第 2 天');

/* ───────────── 2. 第 2 天：自研 + 刷卡 + 补光灯解锁 ───────────── */
await jumpTo(6.5, 300); // 周伯：热美式 15 元，刷卡
s = await state(); assert.equal(s.queue[0].name, '周伯'); assert.equal(s.queue[0].kind, 'tea'); assert.equal(s.queue[0].method, 'card');
await serveTea(null, [], true, 4);
s = await state(); assert.equal(s.cash, 308); assert.equal(s.daily.served, 1);
await jumpTo(21.1, 320); // 林姨：旧收音机翻新 45 元，现金 50 找 5
s = await state(); assert.equal(s.queue[0].kind, 'refurb');
await page.screenshot({ path: `${outDir}/e2e-10-day2-queue.png` });
await servePrepared('workbench', 'refurb', [5], false, 4, 850);
s = await state(); assert.equal(s.cash, 353); assert.equal(s.daily.served, 2);
await jumpTo(50.5, 300); // 小川：短天线 15 元，现金 20 找 5
s = await state(); assert.equal(s.queue[0].kind, 'accessory');
await serveAccessory([5]);
s = await state(); assert.equal(s.cash, 368); assert.equal(s.stock.accessory, 2); assert.equal(s.daily.served, 3);
await jumpTo(88.3, 300); // 陈姐：晴空 01 定制机 168 元，刷卡
s = await state(); assert.equal(s.queue[0].kind, 'custom'); assert.equal(s.queue[0].price, 168);
await page.screenshot({ path: `${outDir}/e2e-11-day2-custom.png` });
await servePrepared('workbench', 'custom', [], true, 4, 850);
s = await state(); assert.equal(s.cash, 536); assert.equal(s.daily.served, 4); assert.equal(s.daily.revenue, 243);
// 店务：水滩 + 已触发的一次翻乱；再跳至 116s 触发第二次翻乱也可，但 2 件即可
await go('puddle'); await waitFocus('puddle'); await clickAction(0); await page.waitForTimeout(1100);
await go('shelf'); await waitFocus('shelf'); await clickAction(0); await page.waitForTimeout(1000);
s = await state(); assert.equal(s.daily.chores, 2);
await page.locator('#menuBtn').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'paused');
await page.locator('[data-ov="manualClose"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'settlement');
s = await state(); assert.equal(s.lastSettlement.goalCount, 3); assert.equal(s.lastSettlement.bonus, 30); assert.equal(s.cash, 566);
await page.locator('[data-ov="toNotebook"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'notebook');
await page.screenshot({ path: `${outDir}/e2e-12-notebook-day2-ad.png` });
assert.equal(await page.locator('.ad-card').count(), 1, 'day 2 must offer one rewarded ad card');
// 广告：本地点按完整观看（3 秒）→ 领取 +60
const beforeAd = s.cash;
await page.locator('[data-ov="ad"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'ad');
await page.waitForTimeout(3300);
await page.screenshot({ path: `${outDir}/e2e-13-ad-preview.png` });
await page.locator('[data-ov="claimAd"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'notebook');
s = await state(); assert.equal(s.lastAdDay, 2); assert.equal(s.cash, beforeAd + 60); assert.equal(s.totals.adBonus, 60);
assert.equal(await page.locator('.ad-card').count(), 0, 'ad entry disappears after claiming today');
assert.equal(await page.locator('.ad-claimed').count(), 1);
// 买直播补光灯 160
await page.locator('[data-ov="buy"][data-arg="light"]').click();
await page.waitForTimeout(250);
s = await state(); assert.equal(s.upgrades.light, true); assert.equal(s.cash, 466);
await page.locator('[data-ov="next"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'playing', null, { timeout: 4000 });
await page.waitForTimeout(300);
s = await state(); assert.equal(s.day, 3);
log('✓ 第 2 天：热美式、旧机翻新、自研定制机、全目标、激励视频 +60、购入补光灯');

/* ───────────── 3. 第 3 天：直播订单 + 全部目标 + 试玩完成 ───────────── */
await jumpTo(6.4, 320); // 林姨：自研定制机 168，刷卡
s = await state(); assert.equal(s.queue[0].kind, 'custom');
await page.screenshot({ path: `${outDir}/e2e-14-day3.png` });
await servePrepared('workbench', 'custom', [], true, 4, 850);
s = await state(); assert.equal(s.cash, 634); assert.equal(s.daily.served, 1);
await jumpTo(34.0, 320); // 试音耳机 29，现金 50 找 21
s = await state(); assert.equal(s.queue[0].kind, 'accessory');
await serveAccessory([20, 1]);
s = await state(); assert.equal(s.cash, 663); assert.equal(s.daily.served, 2); assert.equal(s.stock.accessory, 1);
await jumpTo(51.0, 350); // 50.4s：直播订单（补光灯）+129；无新客人
s = await state(); assert.ok(s.liveOrder, 'live order should be active'); assert.equal(s.liveOrder.price, 129);
await doStation('packing', 3, 900);
s = await state(); assert.equal(s.liveOrder, null); assert.equal(s.daily.liveOrders, 1); assert.equal(s.cash, 792); assert.equal(s.fans, 5);
await jumpTo(76.0, 320); // 周伯：热美式 15，刷卡；84s 的货架翻乱尚未触发
s = await state(); assert.equal(s.queue[0].kind, 'tea'); assert.equal(s.queue[0].method, 'card');
await serveTea(null, [], true, 4);
s = await state(); assert.equal(s.cash, 807); assert.equal(s.daily.served, 3);
await jumpTo(108.0, 320); // 84s：翻乱；107.1s：旧收音机翻新 45，现金50找5
s = await state(); assert.equal(s.queue[0].kind, 'refurb'); assert.equal(s.shelfMessy, true);
await servePrepared('workbench', 'refurb', [5], false, 4, 850);
s = await state(); assert.equal(s.cash, 852); assert.equal(s.daily.served, 4);
await jumpTo(152.0, 320); // 134.4s：再次翻乱；151.2s：桂花热茶 13，现金20找7
s = await state(); assert.equal(s.queue[0].kind, 'tea'); assert.equal(s.queue[0].method, 'cash');
await serveTea(null, [5, 1, 1], false, 4);
s = await state(); assert.equal(s.cash, 865); assert.equal(s.daily.served, 5);
assert.equal(s.daily.revenue, 399);
// 两件店务：拖干门口（14.7s 起就在）+ 整理货架（84s 后翻乱）
await go('puddle'); await waitFocus('puddle'); await clickAction(0); await page.waitForTimeout(1150);
await go('shelf'); await waitFocus('shelf'); await clickAction(0); await page.waitForTimeout(1000);
s = await state(); assert.equal(s.daily.chores, 2); assert.equal(s.puddle, false); assert.equal(s.shelfMessy, false);
await page.screenshot({ path: `${outDir}/e2e-15-day3-done.png` });
await page.locator('#menuBtn').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'paused');
await page.locator('[data-ov="manualClose"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'settlement');
s = await state(); assert.equal(s.lastSettlement.goalCount, 3, 'day3 all goals met'); assert.equal(s.lastSettlement.bonus, 40); assert.equal(s.cash, 905);
await page.locator('[data-ov="toNotebook"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'notebook');
await page.screenshot({ path: `${outDir}/e2e-16-notebook-day3.png` });
await page.locator('[data-ov="next"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'complete', null, { timeout: 3000 });
await page.screenshot({ path: `${outDir}/e2e-17-complete.png` });
assert.match(await page.locator('.complete-card').innerText(), /试玩章节/);
s = await state(); assert.equal(s.day, 3); assert.equal(s.campaignDone, false);
await page.locator('[data-ov="continue"]').click();
await page.waitForFunction(() => window.__CEO__.getUi() === 'playing', null, { timeout: 4000 });
await page.waitForTimeout(400);
s = await state(); assert.equal(s.day, 4); assert.equal(s.campaignDone, true); assert.equal(s.cash, 905); assert.equal(s.blueprint, true); assert.equal(s.upgrades.light, true);
log('✓ 第 3 天：直播打包 +129/粉丝 +5、5 位客人全服务、399 营业额、奖金 +40、试玩结算、继续自由营业');

/* ───────────── 4. 存档恢复 ───────────── */
await page.waitForTimeout(2500); // 等自动存档周期
const savedBefore = await state();
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1600);
assert.equal(await ui(), 'playing', 'reload should resume playing without welcome');
const restored = await state();
assert.equal(restored.day, 4); assert.equal(restored.cash, savedBefore.cash); assert.equal(restored.blueprint, true);
assert.equal(restored.upgrades.light, true); assert.equal(restored.upgrades.heater, true); assert.equal(restored.fans, 5);
assert.equal(restored.stock.accessory, savedBefore.stock.accessory);
assert.equal(await page.locator('.overlay:not(.hidden)').count(), 0, 'no overlay after resume');
await page.screenshot({ path: `${outDir}/e2e-18-reloaded-day4.png` });
log('✓ 刷新恢复：第 4 营业日、现金、图纸、设备、粉丝与库存全部保留');

assert.deepEqual(errors, [], 'there should be no page errors');
log('ALL E2E CHECKS PASSED');
await browser.close();
