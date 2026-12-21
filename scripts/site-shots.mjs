// 官网截图巡检：桌面 1440 宽 + 手机 390 宽
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BASE = process.env.SITE_URL || 'http://127.0.0.1:4180/';
const OUT = '.tmp/site-shots';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const errors = [];

async function newPage(ctxOpts) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('CONSOLE: ' + m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  return { ctx, page };
}

// ---------- desktop ----------
{
  const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN' });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);

  const shot = async (name) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    console.log('shot', name);
  };

  await shot('d01-hero');

  // scroll through so reveal animations fire, then full-page shot
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 600) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/d02-full.png`, fullPage: true });
  console.log('shot d02-full');

  const section = async (sel, name) => {
    const el = page.locator(sel).first();
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    await el.screenshot({ path: `${OUT}/${name}.png` });
    console.log('shot', name);
  };
  await section('#features', 'd03-features');
  await section('#preview', 'd04-preview');
  await section('.mobile-showcase', 'd05-mobile');
  await section('#platforms', 'd06-platforms');
  await section('#download', 'd07-download');
  await section('#faq', 'd08-faq');
  await section('.site-footer', 'd09-footer');

  // gallery switching
  await page.locator('.gallery-tab', { hasText: '统计' }).click();
  await page.waitForTimeout(600);
  await page.locator('#preview').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.locator('.gallery').screenshot({ path: `${OUT}/d10-gallery-stats.png` });
  console.log('shot d10-gallery-stats');
  const caption = await page.locator('#gallery-caption').innerText();
  const imgSrc = await page.locator('#gallery-image').getAttribute('src');
  console.log('gallery after click:', imgSrc, '|', caption);

  // nav scrolled state
  const scrolled = await page.evaluate(() => document.querySelector('.site-header')?.classList.contains('scrolled'));
  console.log('header scrolled class:', scrolled);
  const year = await page.locator('#year').innerText();
  console.log('year:', year);
  await ctx.close();
}

// ---------- mobile ----------
{
  const { ctx, page } = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/m01-hero.png` });
  console.log('shot m01-hero');

  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const bad = [];
    document.querySelectorAll('body *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > doc.clientWidth + 2 || r.left < -2)) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.position === 'absolute') return;
        bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').join('.')} [${Math.round(r.left)},${Math.round(r.right)}]`);
      }
    });
    return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, bad: bad.slice(0, 10) };
  });
  console.log('mobile overflow check:', JSON.stringify(overflow));

  await page.locator('#nav-toggle').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/m02-menu.png` });
  console.log('shot m02-menu');
  await page.locator('#site-nav a', { hasText: '功能特性' }).click();
  await page.waitForTimeout(900);
  const menuOpen = await page.evaluate(() => document.getElementById('site-nav')?.classList.contains('open'));
  console.log('menu open after link click:', menuOpen);
  await page.screenshot({ path: `${OUT}/m03-features.png` });
  console.log('shot m03-features');

  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/m04-full.png`, fullPage: true });
  console.log('shot m04-full');
  await ctx.close();
}

console.log('ERRORS:', errors.length ? errors.slice(0, 12).join('\n') : 'none');
await browser.close();
