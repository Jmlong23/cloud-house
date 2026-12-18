// 快速可视冒烟：手机横屏 844x390，打开欢迎页、进入营业，输出截图与控制台错误。
// 运行：node tests/visual-smoke.mjs [url]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const url = process.argv[2] || 'http://127.0.0.1:8767/index.html';
const outDir = process.argv[3] || 'test-results';
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-crash-reporter'],
});
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${outDir}/01-welcome.png` });
const fatal = await page.locator('#fatal:not(.hidden)').count();
console.log('fatal:', fatal);
if (fatal) console.log(await page.locator('#fatal').innerText());
else {
  await page.locator('[data-ov="start"]').click();
  await page.waitForTimeout(1700);
  await page.screenshot({ path: `${outDir}/02-shop.png` });
  console.log('ui:', await page.evaluate(() => window.__CEO__?.getUi()));
  console.log('state:', await page.evaluate(() => ({ cash: window.__CEO__?.getState().cash, day: window.__CEO__?.getState().day, focus: window.__CEO__?.getFocus() })));
}
console.log(logs.join('\n') || 'no console errors');
await browser.close();
