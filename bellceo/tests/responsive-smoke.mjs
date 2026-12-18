// 响应式快速检查：横屏为主，同时验证竖屏预览可用。运行：node tests/responsive-smoke.mjs [url]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const url = process.argv[2] || 'http://127.0.0.1:8767/index.html';
const outDir = 'test-results'; fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const viewports = [[640, 820, 'portrait-preview'], [390, 844, 'portrait-phone'], [667, 375, 'landscape-small'], [896, 414, 'landscape-large']];
let failed = false;
for (const [width, height, name] of viewports) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(url); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(1000);
  await page.screenshot({ path: `${outDir}/resp-${name}-welcome.png` });
  const rects = await page.evaluate(() => {
    const c = document.querySelector('.overlay-card')?.getBoundingClientRect();
    const b = document.querySelector('[data-ov="start"]')?.getBoundingClientRect();
    return { card: c && { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.width), h: Math.round(c.height) }, startBtn: b && { y: Math.round(b.y), bottom: Math.round(b.bottom) }, vh: innerHeight, vw: innerWidth, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
  });
  console.log(name, JSON.stringify(rects));
  const start = page.locator('[data-ov="start"]');
  if (await start.isVisible()) {
    await start.click();
    await page.waitForFunction(() => window.__CEO__?.getUi() === 'playing', null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${outDir}/resp-${name}-shop.png` });
    const play = await page.evaluate(() => {
      const ids = ['hud', 'goalCard', 'ticketHud', 'joystick', 'actions', 'workBar'];
      const out = {};
      for (const id of ids) { const el = document.getElementById(id); const r = el.getBoundingClientRect(); out[id] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: getComputedStyle(el).display }; }
      return { ui: window.__CEO__.getUi(), out, vw: innerWidth, vh: innerHeight };
    });
    // 关键区域不出屏
    const j = play.out.joystick, a = play.out.actions;
    const ok = j.x >= 0 && j.y >= 0 && j.x + j.w <= width + 1 && j.y + j.h <= height + 1 && a.x >= 0 && a.y >= 0 && a.x + a.w <= width + 1 && a.y + a.h <= height + 1;
    console.log(' ', play.ui, 'controls in view:', ok, 'joystick', JSON.stringify(j), 'actions', JSON.stringify(a));
    if (!ok || play.ui !== 'playing') failed = true;
  } else { console.log(' ', 'start button not visible; might require scrolling'); failed = true; }
  if (errs.length) { console.log('  errors:', errs); failed = true; }
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
