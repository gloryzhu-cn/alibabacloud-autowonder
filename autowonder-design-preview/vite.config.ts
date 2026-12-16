import { existsSync, readFileSync } from 'node:fs';
import { join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin, type PluginOption } from 'vite';

const previewRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(previewRoot, '..');
const frontendRoot = join(repoRoot, 'frontend');
const frontendSrc = join(frontendRoot, 'src');

const DEDUPE = [
  'react',
  'react-dom',
  'react-router-dom',
  '@tanstack/react-query',
  'antd',
  '@ant-design/icons',
  'axios',
  'dayjs',
  'echarts',
  'i18next',
  'react-i18next',
  'zustand',
];

const PREBUNDLE = [
  '@ant-design/icons',
  '@antv/g6',
  '@antv/layout',
  '@tanstack/react-query',
  '@tiptap/core',
  '@tiptap/extension-link',
  '@tiptap/extension-placeholder',
  '@tiptap/extension-table',
  '@tiptap/extension-table-cell',
  '@tiptap/extension-table-header',
  '@tiptap/extension-table-row',
  '@tiptap/extension-task-item',
  '@tiptap/extension-task-list',
  '@tiptap/react',
  '@tiptap/starter-kit',
  'antd',
  'antd/es/form',
  'antd/es/input/TextArea',
  'antd/es/select',
  'antd/es/table',
  'antd/es/tree',
  'antd/es/upload/interface',
  'antd/locale/en_US',
  'antd/locale/zh_CN',
  'axios',
  'copy-to-clipboard',
  'dayjs',
  'echarts',
  'echarts/charts',
  'echarts/components',
  'echarts/core',
  'echarts/features',
  'echarts/renderers',
  'i18next',
  'jszip',
  'mermaid',
  'rc-upload/lib/interface',
  'react',
  'react-dom',
  'react-dom/client',
  'react-dom/server',
  'react-i18next',
  'react-markdown',
  'react-router-dom',
  'rehype-raw',
  'rehype-sanitize',
  'remark-gfm',
  'tiptap-markdown',
  'zustand',
  'zustand/middleware',
];

function isBareImport(source: string): boolean {
  if (!source || source.startsWith('\0')) return false;
  if (source.startsWith('.') || source.startsWith('/') || source.startsWith('@/')) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(source)) return false;
  return true;
}

/**
 * The original sources live outside this package and the original project has no node_modules,
 * so bare specifiers inside them must resolve against the dependencies installed here.
 */
function resolveOriginalDeps(): Plugin {
  const anchor = join(previewRoot, 'index.html');
  const prefix = frontendSrc + sep;
  return {
    name: 'autowonder-resolve-original-deps',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !isBareImport(source)) return null;
      const from = normalize(importer.split('?')[0]);
      if (!from.startsWith(prefix)) return null;
      return this.resolve(source, anchor, { ...options, skipSelf: true });
    },
  };
}

/** Temporary browser self-check harness; only active while AW_SELFCHECK_DIR points at it. */
function selfCheckHarness(dir: string, base: string): Plugin {
  const mount = `${base}__selfcheck/`;
  const serve = (res: any, file: string, type: string) => {
    const body = readFileSync(join(dir, file));
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', String(body.byteLength));
    res.end(res.req?.method === 'HEAD' ? undefined : body);
  };
  return {
    name: 'autowonder-selfcheck-harness',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        if (!url.startsWith(mount)) return next();
        const name = url.slice(mount.length);
        if (name === 'bridge-v1.js') return serve(res, 'bridge-v1.js', 'application/javascript');
        if (name === 'blank.html') return serve(res, 'blank.html', 'text/html; charset=utf-8');
        return next();
      });
    },
    transformIndexHtml() {
      return [{ tag: 'script', attrs: { src: `${mount}bridge-v1.js` }, injectTo: 'head-prepend' }];
    },
  };
}

export default defineConfig(async ({ mode, command }) => {
  const base = process.env.VITE_BASE || '/';
  const selfCheckDir = process.env.AW_SELFCHECK_DIR;

  const plugins: PluginOption[] = [resolveOriginalDeps(), react()];
  if (selfCheckDir && existsSync(join(selfCheckDir, 'bridge-v1.js'))) {
    plugins.push(selfCheckHarness(selfCheckDir, base));
  }
  if (mode === 'autowonder') {
    const pluginPath = process.env.AUTOWONDER_VITE_PLUGIN;
    if (pluginPath) {
      const { default: createPreviewPlugin } = await import(pathToFileURL(pluginPath).href);
      plugins.push(createPreviewPlugin());
    } else if (!selfCheckDir) {
      throw new Error('Missing AUTOWONDER_VITE_PLUGIN');
    }
  }

  // 工单 73941：路由改用派生的工单列表页（归属 Tab 顺序调整），源仓库保持只读
  const alias: { find: string; replacement: string }[] = [
    {
      find: '@/features/workitem/WorkitemListPage',
      replacement: join(previewRoot, 'src/derived/WorkitemListPage.tsx'),
    },
  ];
  if (command === 'build') {
    // 静态发布修复：构建产物中所有实时订阅（通知等）指向空实现，不向 /ws 发起
    // WebSocket 连接；必须放在通用 '@' 别名之前才能精确生效，serve（托管预览）不受影响。
    alias.push({
      find: '@/shared/realtime/useRealtime',
      replacement: join(previewRoot, 'src/mock/useRealtime.ts'),
    });
  }
  alias.push({ find: '@', replacement: frontendSrc });

  return {
    plugins,
    base,
    publicDir: join(frontendRoot, 'public'),
    resolve: {
      alias,
      dedupe: DEDUPE,
    },
    optimizeDeps: {
      include: PREBUNDLE,
    },
    server: {
      host: '127.0.0.1',
      port: Number(process.env.PORT) || 5173,
      strictPort: false,
      fs: { allow: [repoRoot] },
    },
    build: { outDir: 'dist' },
  };
});
