// 模拟已发布静态服务（工单 73941）：在非根路径下提供 dist 构建产物，
// 下发受限 CSP（connect-src 仅允许当前入口路径 + data: + blob:），
// 收集违规报告与全部请求日志供测试断言。不放宽安全策略、不拦截违规上报。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = fileURLToPath(new URL('.', import.meta.url));
const distDir = resolve(scriptDir, '..', 'dist');
const basePath = (process.env.PUBLISHED_BASE_PATH || '/design-preview/published-17').replace(/\/+$/, '');
const host = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
};

const cspReports = [];
const requestLog = [];

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${host}`);
  const pathname = decodeURIComponent(url.pathname);
  requestLog.push({ method: req.method, path: pathname, at: Date.now() });

  if (pathname === '/__csp-report' && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    try { cspReports.push(JSON.parse(body)); } catch { cspReports.push({ raw: body.slice(0, 500) }); }
    res.writeHead(204).end();
    return;
  }
  if (pathname === '/__csp-reports') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(cspReports));
    return;
  }
  if (pathname === '/__requests') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(requestLog));
    return;
  }
  if (pathname === '/__test/blank.html') {
    // 同源空白页：测试用于放置/核对真实 localStorage 标记，不属于演示入口，不下发演示 CSP。
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
    res.end('<!doctype html><html><head><title>blank</title></head><body></body></html>');
    return;
  }

  if (!pathname.startsWith(basePath + '/') && pathname !== basePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('not found');
    return;
  }

  let rel = pathname.slice(basePath.length) || '/';
  if (rel.endsWith('/')) rel += 'index.html';
  const filePath = normalize(join(distDir, rel));
  if (!filePath.startsWith(distDir + sep) && filePath !== distDir) {
    res.writeHead(403).end('forbidden');
    return;
  }

  let body;
  try {
    body = await readFile(filePath);
  } catch {
    if (extname(rel) === '') {
      // SPA fallback：无扩展名路由回 index.html
      try {
        body = await readFile(join(distDir, 'index.html'));
      } catch {
        res.writeHead(404).end('not found');
        return;
      }
    } else {
      res.writeHead(404).end('not found');
      return;
    }
  }

  const servedPath = extname(rel) === '' && !rel.endsWith('.html') ? '/index.html' : rel;
  const type = MIME[extname(servedPath)] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Cache-Control': 'no-store' };
  if (type.startsWith('text/html')) {
    // 受限 CSP：connect-src 仅允许当前入口路径与 data: blob:；违规通过 report-uri 上报收集。
    headers['Content-Security-Policy'] = [
      `default-src 'self' data: blob:`,
      `script-src 'self'`,
      `style-src 'self' 'unsafe-inline'`,
      `img-src 'self' data: blob:`,
      `font-src 'self' data:`,
      `connect-src http://${host}:${server.address().port}${basePath}/ data: blob:`,
      `report-uri /__csp-report`,
    ].join('; ');
  }
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
});

server.listen(0, host, () => {
  const port = server.address().port;
  const publishedUrl = `http://${host}:${port}${basePath}/`;
  process.stdout.write(JSON.stringify({ ready: true, publishedUrl, basePath, dist: distDir }) + '\n');
});
