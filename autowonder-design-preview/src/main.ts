/**
 * Preview session seed. The storage proxy installed by the platform bridge is already active
 * when this module runs, so the values stay inside the preview-only storage namespace.
 */
const encode = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const accessToken = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
  sub: '7001',
  userId: 7001,
  workspaceId: 8001,
  exp: 4102444800,
})}.preview-signature`;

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

// 托管预览由平台桥接接管请求；独立 dev:mock / 静态构建自行安装浏览器 Mock。
const dataModeSignal = (globalThis as Record<symbol, unknown>)[Symbol.for('autowonder:preview-data-mode')];
const hosted = dataModeSignal !== undefined || import.meta.env.MODE === 'autowonder';
const boot = hosted
  ? Promise.resolve()
  : import('./mock/install').then(({ installBrowserMock }) => installBrowserMock());

boot.then(() => import('./bootstrap'));
