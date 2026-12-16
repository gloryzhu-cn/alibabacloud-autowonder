// 发布态 Mock 自检：打开 AUTOWONDER_PUBLISHED_URL 指向的静态入口，走查本轮关键操作。
import { chromium } from '/Users/caihui/.real/users/user-3625194e1d7f401f49a63109ba7bc69b/workspace/.npm-cache/_npx/83ac8c40388a8211/node_modules/playwright/index.mjs';

const BASE_URL = process.env.AUTOWONDER_PUBLISHED_URL;
if (!BASE_URL) {
  console.error('AUTOWONDER_PUBLISHED_URL is required');
  process.exit(1);
}
const origin = new URL(BASE_URL).origin;
const basePath = BASE_URL.slice(origin.length).replace(/\/$/, '');

const EXPECTED_ORDER = ['全部', '待我决策', '我创建的', '指派给我的', '我参与的', '我关注的'];
const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
  if (!ok) failures.push(name);
};

const browser = await chromium.launch({
  executablePath: '/Users/caihui/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell',
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const bad = [];
page.on('response', (r) => { if (r.status() >= 500) bad.push(`${r.status()} ${r.url()}`); });
page.on('pageerror', (e) => bad.push('pageerror ' + String(e).slice(0, 200)));

const order = () => page.evaluate((label) => {
  const g = [...document.querySelectorAll('.ant-segmented')].find((x) => x.getAttribute('aria-label') === label);
  return g ? [...g.querySelectorAll('.ant-segmented-item-label')].map((e) => e.textContent.trim()) : null;
}, '归属筛选');

await page.goto(BASE_URL + 'workitems?scope=ALL', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.ant-segmented-item', { timeout: 30000 });
await page.waitForTimeout(1200);
check('tab-order', JSON.stringify(await order()) === JSON.stringify(EXPECTED_ORDER), JSON.stringify(await order()));

await page.getByRole('radiogroup', { name: '归属筛选' }).locator('.ant-segmented-item-label', { hasText: '我关注的' }).click();
await page.waitForTimeout(1200);
const watchedUrl = page.url();
const watchedText = await page.evaluate(() => document.querySelector('main')?.innerText ?? '');
check('watched-filter', watchedUrl.includes('scope=WATCHED') && watchedText.includes('9001') && watchedText.includes('9003') && !watchedText.includes('9002'), watchedUrl.slice(origin.length));

const selectedScope = () => page.evaluate(() => {
  const g = [...document.querySelectorAll('.ant-segmented')].find((x) => x.getAttribute('aria-label') === '归属筛选');
  return g?.querySelector('.ant-segmented-item-selected')?.textContent.trim() ?? null;
});

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.ant-segmented-item-selected', { timeout: 30000 });
await page.waitForTimeout(1200);
check('refresh-persists', (await selectedScope()) === '我关注的' && JSON.stringify(await order()) === JSON.stringify(EXPECTED_ORDER), String(await selectedScope()));

await page.goto(BASE_URL + 'design/font-sketch', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-sketch-page]', { timeout: 30000 });
check('sketch-page', true);

check('no-5xx', bad.length === 0, bad.join(' | ').slice(0, 300));
await browser.close();
if (failures.length) {
  console.error('FAILED: ' + failures.join(', '));
  process.exit(1);
}
console.log('published mock check OK, base=' + (basePath || '/'));
