// 发布态 Mock 自检（工单 73941）：
// - 仅通过执行器环境可用的 agent-browser 驱动独立测试浏览器，不写死任何本机绝对路径；
//   优先使用 npm 依赖 node_modules/.bin/agent-browser，其次 PATH，不使用原生 Chrome，不用 CDP 直连。
// - 沿用外部提供的 AGENT_BROWSER_SOCKET_DIR / AUTOWONDER_PUBLISHED_URL；清除代理环境变量，
//   新会话显式传 --args '--no-proxy-server'。
// - 未提供 AUTOWONDER_PUBLISHED_URL 时，启动 scripts/serve-published.mjs 模拟发布静态服务
//   （非根路径 /design-preview/published-17/，connect-src 仅允许当前入口路径 + data: + blob:）。
// 断言：页面渲染、页签顺序、我关注的筛选、刷新保持、草图页、无控制台/页面错误、
//       CSP 违规报告为 0、动态网络请求为 0、演示页 localStorage 与真实同源存储隔离。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = fileURLToPath(new URL('.', import.meta.url));
const projectRoot = join(scriptDir, '..');

const localBin = join(projectRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'agent-browser.cmd' : 'agent-browser');
const BIN = existsSync(localBin) ? localBin : 'agent-browser';

const SESSION = `wi73941-pub-${process.pid}`;
const childEnv = { ...process.env, AGENT_BROWSER_SESSION: SESSION };
// 清除代理环境变量，直连 agent-browser；AGENT_BROWSER_SOCKET_DIR 原样沿用（执行器指定的套接字目录）。
for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'AGENT_BROWSER_PROXY']) {
  delete childEnv[key];
}

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + String(detail).slice(0, 300) : ''}`);
  if (!ok) failures.push(name);
};

function ab(args, { timeout = 60_000 } = {}) {
  const res = spawnSync(BIN, [...args, '--session', SESSION], { env: childEnv, encoding: 'utf8', timeout });
  if (res.error) throw new Error(`agent-browser ${args[0]} failed: ${res.error.message}`);
  if (res.status !== 0) throw new Error(`agent-browser ${args.join(' ')} exit ${res.status}: ${(res.stderr || res.stdout || '').slice(0, 400)}`);
  return res.stdout;
}

function abJson(args) {
  const out = ab([...args, '--json']);
  const line = out.split('\n').filter(Boolean).pop();
  const parsed = JSON.parse(line);
  if (parsed.error) throw new Error(`agent-browser ${args[0]} error: ${JSON.stringify(parsed.error).slice(0, 300)}`);
  return parsed.data;
}

// evalJs：在页面执行 JS，表达式结果必须可 JSON 序列化
function evalJs(expression) {
  const data = abJson(['eval', `JSON.stringify(${expression})`]);
  return JSON.parse(data.result);
}

const EXPECTED_ORDER = ['全部', '待我决策', '我创建的', '指派给我的', '我参与的', '我关注的'];

const ORDER_JS = `[...document.querySelectorAll('.ant-segmented')]
  .find(x => x.getAttribute('aria-label') === '归属筛选')
  ? [...[...document.querySelectorAll('.ant-segmented')].find(x => x.getAttribute('aria-label') === '归属筛选').querySelectorAll('.ant-segmented-item-label')].map(e => e.textContent.trim())
  : null`;
const SELECTED_JS = `(() => {
  const g = [...document.querySelectorAll('.ant-segmented')].find(x => x.getAttribute('aria-label') === '归属筛选');
  return g && g.querySelector('.ant-segmented-item-selected') ? g.querySelector('.ant-segmented-item-selected').textContent.trim() : null;
})()`;

// ---------- 准备发布 URL ----------
const envUrl = process.env.AUTOWONDER_PUBLISHED_URL;
let server = null;
let serverInfo = null;
let BASE_URL = envUrl;

if (!BASE_URL) {
  const distIndex = join(projectRoot, 'dist', 'index.html');
  if (!existsSync(distIndex)) {
    console.error('dist/index.html 不存在。先运行: VITE_BASE=/design-preview/published-17/ npm run build');
    process.exit(1);
  }
  server = spawn(process.execPath, [join(scriptDir, 'serve-published.mjs')], { env: process.env, stdio: ['ignore', 'pipe', 'inherit'] });
  const readyLine = await new Promise((res, rej) => {
    let buf = '';
    server.stdout.on('data', (d) => {
      buf += d;
      const i = buf.indexOf('\n');
      if (i >= 0) res(buf.slice(0, i));
    });
    server.on('exit', (code) => rej(new Error(`serve-published exited early code=${code}`)));
    setTimeout(() => rej(new Error('serve-published not ready in 15s')), 15_000);
  });
  serverInfo = JSON.parse(readyLine);
  BASE_URL = serverInfo.publishedUrl;
}
const origin = new URL(BASE_URL).origin;
const basePath = BASE_URL.slice(origin.length).replace(/\/$/, '');
console.log(`published base: ${BASE_URL}`);

// ---------- 启动隔离测试浏览器会话 ----------
const tempDir = mkdtempSync(join(tmpdir(), 'aw73941-pub-'));
const initPath = join(tempDir, 'init.mjs');
writeFileSync(initPath, `window.__cspViolations = [];
document.addEventListener('securitypolicyviolation', (e) => {
  window.__cspViolations.push({ directive: e.violatedDirective, blocked: e.blockedURI, source: location.pathname });
});
`);

const browserRequests = new Set();
const collectRequests = () => {
  try {
    for (const r of abJson(['network', 'requests']).requests ?? []) {
      if (r && r.url) browserRequests.add(r.url);
    }
  } catch { /* network 列表不可用时以服务端日志与违规事件为准 */ }
};

let exitCode = 0;
try {
  const blankUrl = serverInfo ? `${origin}/__test/blank.html` : null;
  ab(['open', blankUrl ?? `${BASE_URL}workitems?scope=ALL`, '--args', '--no-proxy-server', '--init-script', initPath], { timeout: 120_000 });
  ab(['set', 'viewport', '1440', '900']);

  // 同源空白页放置假标记：演示打开与刷新后，真实 localStorage 原值必须不变
  if (blankUrl) {
    evalJs(`(localStorage.setItem('aw-auth', 'SENTINEL-ORIGINAL'), localStorage.setItem('__ext_marker', 'keep-me'), 'seeded')`);
  }

  // ---------- 工单列表页 ----------
  ab(['open', `${BASE_URL}workitems?scope=ALL`], { timeout: 120_000 });
  ab(['wait', '.ant-segmented-item'], { timeout: 90_000 });
  ab(['wait', '1500']);
  collectRequests();

  const order1 = evalJs(ORDER_JS);
  check('tab-order', JSON.stringify(order1) === JSON.stringify(EXPECTED_ORDER), JSON.stringify(order1));
  check('csp-violations-list', (evalJs('window.__cspViolations || []')).length === 0);

  evalJs(`(() => {
    const g = [...document.querySelectorAll('.ant-segmented')].find(x => x.getAttribute('aria-label') === '归属筛选');
    [...g.querySelectorAll('.ant-segmented-item-label')].find(e => e.textContent.trim() === '我关注的').click();
    return 'clicked';
  })()`);
  ab(['wait', '1500']);
  collectRequests();
  const watchedUrl = ab(['get', 'url']).trim();
  const mainText = evalJs(`document.querySelector('main') ? document.querySelector('main').innerText : ''`);
  check(
    'watched-filter',
    watchedUrl.includes('scope=WATCHED') && mainText.includes('9001') && mainText.includes('9003') && !mainText.includes('9002'),
    watchedUrl.slice(origin.length),
  );

  ab(['reload']);
  ab(['wait', '.ant-segmented-item-selected'], { timeout: 90_000 });
  ab(['wait', '1500']);
  collectRequests();
  const selected = evalJs(SELECTED_JS);
  const order2 = evalJs(ORDER_JS);
  check('refresh-persists', selected === '我关注的' && JSON.stringify(order2) === JSON.stringify(EXPECTED_ORDER), String(selected));
  check('csp-violations-refresh', (evalJs('window.__cspViolations || []')).length === 0);

  // 演示页 localStorage 隔离：写入的键刷新后不保留（内存实现），模拟登录重新初始化
  evalJs(`(localStorage.setItem('__demo_probe', 'x'), 'set')`);
  ab(['reload']);
  ab(['wait', '.ant-segmented-item-selected'], { timeout: 90_000 });
  ab(['wait', '1200']);
  const probe = evalJs(`({ probe: localStorage.getItem('__demo_probe'), auth: !!localStorage.getItem('aw-auth') })`);
  check('isolated-storage-reseed', probe.probe === null && probe.auth === true, JSON.stringify(probe));

  // ---------- 草图页 ----------
  ab(['open', `${BASE_URL}design/font-sketch`], { timeout: 120_000 });
  ab(['wait', '[data-sketch-page]'], { timeout: 90_000 });
  collectRequests();
  check('sketch-page', true);
  check('csp-violations-sketch', (evalJs('window.__cspViolations || []')).length === 0);

  // ---------- 真实 localStorage 原值不变 ----------
  if (blankUrl) {
    ab(['open', blankUrl]);
    ab(['wait', '300']);
    const real = evalJs(`({ auth: localStorage.getItem('aw-auth'), marker: localStorage.getItem('__ext_marker') })`);
    check('real-localstorage-untouched', real.auth === 'SENTINEL-ORIGINAL' && real.marker === 'keep-me', JSON.stringify(real));
  }

  // ---------- 控制台 / 页面错误 ----------
  const consoleErrors = (abJson(['console']).messages ?? []).filter((m) => (m.type || m.level) === 'error');
  check('no-console-errors', consoleErrors.length === 0, JSON.stringify(consoleErrors.slice(0, 3)));
  const pageErrors = abJson(['errors']).errors ?? [];
  check('no-page-errors', pageErrors.length === 0, JSON.stringify(pageErrors.slice(0, 3)));

  // ---------- 动态网络请求 / CSP 上报 ----------
  const suspicious = [...browserRequests].filter(
    (u) =>
      !u.startsWith('data:') &&
      !u.startsWith('blob:') &&
      (/^wss?:\/\//i.test(u) || /\/\/[^/]*\/api\//.test(u) || u.includes('/ws') || !u.startsWith(origin)),
  );
  check('no-dynamic-requests', suspicious.length === 0, suspicious.join(' | '));

  if (serverInfo) {
    const reports = await (await fetch(`${origin}/__csp-reports`)).json();
    check('csp-report-uri-zero', reports.length === 0, JSON.stringify(reports).slice(0, 300));
    const logged = await (await fetch(`${origin}/__requests`)).json();
    const backendHits = logged.filter((r) => r.path.startsWith('/api') || r.path.startsWith('/ws'));
    check('server-log-no-backend', backendHits.length === 0, JSON.stringify(backendHits.slice(0, 3)));
  }
} catch (err) {
  console.error('RUNNER ERROR:', err.message);
  exitCode = 1;
} finally {
  try { ab(['close']); } catch { /* 会话可能未启动 */ }
  if (server) server.kill();
  rmSync(tempDir, { recursive: true, force: true });
}

if (failures.length || exitCode) {
  console.error('FAILED: ' + (failures.join(', ') || 'runner error'));
  process.exit(1);
}
console.log('published mock check OK, base=' + (basePath || '/'));
