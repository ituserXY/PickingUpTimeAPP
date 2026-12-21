// 移动端视口截图巡检（390 x 844，DPR 2）
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = '.mshots';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('CONSOLE: ' + m.text());
});

const shot = async (name) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
};

await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.waitForSelector('.m-tabbar', { timeout: 15000 });
await shot('m01-today');

// full page scroll shot of today
await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 700));
await shot('m02-today-scroll');
await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 0));

const tab = (label) => page.locator('.m-tab', { hasText: label }).first();

await tab('待办').click();
await page.waitForSelector('.task-row', { timeout: 8000 });
await shot('m03-tasks');

await tab('日历').click();
await page.waitForTimeout(600);
await shot('m04-calendar-month');
await page.locator('.cal-view-seg button', { hasText: '日' }).click();
await shot('m05-calendar-day');
await page.locator('.cal-view-seg button', { hasText: '周' }).click();
await shot('m06-calendar-week');
await page.locator('.cal-view-seg button', { hasText: '月' }).click();

await tab('目标').click();
await shot('m07-goals');
await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 760));
await shot('m08-goals-scroll');
await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 0));

await tab('专注').click();
await shot('m09-focus');

// more sheet
await page.locator('.m-avatar').click();
await page.waitForSelector('.m-sheet', { timeout: 5000 });
await shot('m10-sheet');
await page.locator('.m-sheet-tile', { hasText: '数据统计' }).click();
await page.waitForTimeout(700);
await shot('m11-stats');
await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 800));
await shot('m12-stats-scroll');
await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 0));

await page.locator('.m-avatar').click();
await page.waitForSelector('.m-sheet', { timeout: 5000 });
await page.locator('.m-sheet-tile', { hasText: '设置' }).click();
await page.waitForTimeout(600);
await shot('m13-settings');
await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 900));
await shot('m14-settings-scroll');
await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 0));

// quick add modal
await page.locator('.m-icon-primary').click();
await page.waitForSelector('.quick-modal', { timeout: 5000 });
await page.locator('.quick-modal input.input, .quick-modal input').first().fill('明天下午3点 和设计团队评审新版首页 #工作 @设计 !高');
await shot('m15-quickadd');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// task modal
await tab('待办').click();
await page.waitForSelector('.task-row', { timeout: 8000 });
await page.locator('.page-head .btn-primary').first().click();
await page.waitForSelector('.modal', { timeout: 5000 });
await shot('m16-task-modal');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// task detail drawer
await page.locator('.task-row:not(.completed)').first().click();
await page.waitForSelector('.drawer', { timeout: 5000 });
await shot('m17-task-detail');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// search palette
await page.locator('.m-topbar .m-icon-btn').first().click();
await page.waitForSelector('.palette', { timeout: 5000 });
await shot('m18-palette');
await page.keyboard.press('Escape');

// dark mode via sheet
await page.locator('.m-avatar').click();
await page.waitForSelector('.m-sheet', { timeout: 5000 });
await page.locator('.m-sheet-tile', { hasText: '深色模式' }).click();
await page.waitForTimeout(400);
await page.keyboard.press('Escape').catch(() => {});
await page.locator('.m-sheet-overlay').click({ position: { x: 10, y: 10 } }).catch(() => {});
await page.waitForTimeout(400);
await tab('今日').click();
await shot('m19-today-dark');
await tab('日历').click();
await shot('m20-calendar-dark');

console.log('ERRORS:', errors.length ? errors.slice(0, 8).join('\n') : 'none');
await browser.close();
