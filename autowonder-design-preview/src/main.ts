/**
 * Preview session seed.
 * - 托管预览：平台桥接的存储代理已生效，直接写入预览命名空间。
 * - 静态演示（工单 73941 发布修复）：已发布入口与平台同源且没有存储桥接，
 *   必须先在演示页自身 window 上安装内存 localStorage 隔离，再写入模拟登录，
 *   确保不读写原平台的 localStorage；刷新时内存存储重新初始化并重新写入。
 */
const encode = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const accessToken = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
  sub: '7001',
  userId: 7001,
  workspaceId: 8001,
  exp: 4102444800,
})}.preview-signature`;

const seedPreviewAuth = () => {
  localStorage.setItem(
    'aw-auth',
    JSON.stringify({
      state: {
        accessToken,
        refreshToken: 'preview-mock-refresh-token',
        user: {
          id: 7001,
          username: 'preview.pm',
          nickname: '预览用户',
          email: 'preview@example.local',
          isAdmin: false,
          phone: null,
        },
        currentWorkspace: {
          id: 8001,
          name: '预览项目空间',
          description: '用于设计预览的示例空间',
          background: null,
          memberCount: 2,
          workitemCount: 6,
          version: 1,
          accessLevel: 'READ_WRITE',
          isOwner: false,
          canManage: false,
        },
        accessLevel: 'READ_WRITE',
        readOnlyDomains: [],
      },
      version: 3,
    }),
  );
};

// 托管预览由平台桥接接管请求；独立 dev:mock / 静态构建自行安装浏览器 Mock。
const dataModeSignal = (globalThis as Record<symbol, unknown>)[Symbol.for('autowonder:preview-data-mode')];
const hosted = dataModeSignal !== undefined || import.meta.env.MODE === 'autowonder';

const boot = hosted
  ? Promise.resolve().then(seedPreviewAuth)
  : import('./mock/isolatedStorage')
      .then(({ installIsolatedStorage }) => installIsolatedStorage())
      .then(seedPreviewAuth)
      .then(() => import('./mock/install'))
      .then(({ installBrowserMock }) => installBrowserMock());

boot.then(() => import('./bootstrap'));
