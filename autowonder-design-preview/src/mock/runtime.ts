import type { Workitem, Participant } from '@/shared/types/workitem';
import {
  AGENTS,
  BRANDING,
  CURRENT_USER,
  MEMBERS,
  NOTIFICATIONS,
  RUNNING_WORKITEMS,
  SQUADS,
  STATUS_TEMPLATE,
  TIMELINE_BY_WORKITEM,
  WORKITEMS,
  WORKSPACES,
} from './samples';

type RouteHandler = (context: {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
}) => unknown;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handle: RouteHandler;
}

const route = (method: string, path: string, handle: RouteHandler): Route => {
  const keys: string[] = [];
  const pattern = path.replace(/:([A-Za-z0-9_]+)/g, (_match, key: string) => {
    keys.push(key);
    return '([^/]+)';
  });
  return { method, pattern: new RegExp(`^${pattern}$`), keys, handle };
};

const CURRENT_MEMBER = MEMBERS.find((member) => member.userId === CURRENT_USER.id) ?? MEMBERS[0];

function filterWorkitems(query: URLSearchParams): Workitem[] {
  let items = [...WORKITEMS];

  const workType = query.get('workType');
  if (workType) items = items.filter((item) => item.workType === workType);

  const statusCategory = query.get('statusCategory');
  if (statusCategory) items = items.filter((item) => item.statusCategory === statusCategory);

  const statusCategories = query.get('statusCategories');
  if (statusCategories) {
    const allowed = statusCategories.split(',').map((value) => value.trim()).filter(Boolean);
    items = items.filter((item) => allowed.includes(String(item.statusCategory ?? 'NEW')));
  }

  const statusNodeId = query.get('statusNodeId');
  if (statusNodeId) items = items.filter((item) => String(item.statusNodeId) === statusNodeId);

  const assigneeType = query.get('assigneeType');
  if (assigneeType) items = items.filter((item) => item.assigneeType === assigneeType);

  const assigneeRef = query.get('assigneeRef');
  if (assigneeRef) items = items.filter((item) => String(item.assigneeRef) === assigneeRef);

  const pendingDecisionOnly = query.get('pendingDecisionOnly');
  if (pendingDecisionOnly === 'true') items = items.filter((item) => item.pendingDecision === true);

  const mineScopes = query.get('mineScopes') ?? query.get('mineScope');
  if (mineScopes) {
    const scopes = mineScopes.split(',').map((value) => value.trim()).filter(Boolean);
    items = items.filter((item) => scopes.some((scope) => {
      if (scope === 'CREATED') return item.creatorId === CURRENT_USER.id;
      if (scope === 'ASSIGNED') return item.assigneeType === 'HUMAN' && item.assigneeRef === CURRENT_USER.id;
      if (scope === 'WATCHED') return item.watched === true;
      if (scope === 'COMMENTED') return item.myLastCommentAt != null;
      return false;
    }));
  }

  const keyword = query.get('keyword');
  if (keyword) items = items.filter((item) => item.title.includes(keyword));

  const tag = query.get('tag');
  if (tag) items = items.filter((item) => (item.tags ?? []).includes(tag));

  if (query.get('sortBy') === 'UPDATED') {
    items.sort((a, b) => b.gmtModified.localeCompare(a.gmtModified) || b.id - a.id);
  } else {
    items.sort((a, b) => b.id - a.id);
  }
  return items;
}

function paginate(items: Workitem[], query: URLSearchParams) {
  const page = Number(query.get('page') ?? '1') || 1;
  const size = Number(query.get('size') ?? '20') || 20;
  const start = (page - 1) * size;
  return { list: items.slice(start, start + size), total: items.length, pageNum: page, pageSize: size };
}

const PARTICIPANTS: Participant[] = [
  {
    userId: 7001,
    targetType: 'HUMAN',
    name: '预览用户',
    displayId: 'preview.pm',
    role: 'CREATOR',
    roleName: '创建人',
    isAgent: false,
    online: true,
    status: null,
    executorStatus: null,
    squadName: null,
    currentSquad: false,
  },
  {
    userId: 6001,
    targetType: 'AGENT',
    name: '前端设计数字人',
    displayId: null,
    role: 'ASSIGNEE',
    roleName: '产品经理',
    isAgent: true,
    online: true,
    status: 'ONLINE',
    executorStatus: 'ONLINE',
    squadName: '设计小队',
    currentSquad: true,
  },
];

const WORKSPACE_GUIDE = {
  eligible: false,
  status: null,
  stage: null,
  substep: null,
  conversationId: null,
  clientMessageId: null,
  version: null,
  globallyDisabled: true,
  capabilityReady: false,
};

const ROUTES: Route[] = [
  route('GET', '/api/platform/branding/public', () => BRANDING),
  route('GET', '/api/platform/branding', () => BRANDING),
  route('GET', '/api/users/me/settings', () => []),
  route('GET', '/api/users/me/settings/:key', ({ params }) => ({
    key: params.key,
    valueJson: params.key === 'ui.locale' ? '"zh-CN"' : null,
  })),
  route('POST', '/api/auth/refresh', () => ({ accessToken: 'preview-mock-refreshed-token' })),
  route('GET', '/api/workspaces/mine', () => WORKSPACES),
  route('GET', '/api/workspaces/current/membership', () => CURRENT_MEMBER),
  route('GET', '/api/workspaces/current/members', () => MEMBERS),
  route('GET', '/api/workspace-guide', () => WORKSPACE_GUIDE),
  route('GET', '/api/notifications/unread-count', () => NOTIFICATIONS.filter((n) => n.status === 'UNREAD').length),
  route('GET', '/api/notifications', ({ query }) => {
    const page = Number(query.get('page') ?? '1') || 1;
    const size = Number(query.get('size') ?? '20') || 20;
    return { items: NOTIFICATIONS.slice((page - 1) * size, (page - 1) * size + size), total: NOTIFICATIONS.length };
  }),
  route('GET', '/api/agents/reviews/count', () => 0),
  route('GET', '/api/agents', ({ query }) => {
    const status = query.get('status');
    return status ? AGENTS.filter((agent) => agent.status === status) : AGENTS;
  }),
  route('GET', '/api/capabilities/scheduled-task', () => ({
    available: false,
    mode: 'DISABLED',
    clusterReady: false,
    reason: null,
  })),
  route('GET', '/api/scheduled-tasks/summary', () => ({
    running: 0,
    today: 0,
    success30d: 0,
    completed30d: 0,
    attention: 0,
  })),
  route('GET', '/api/dashboard/running', () => RUNNING_WORKITEMS),
  route('GET', '/api/status-templates', () => [{ ...STATUS_TEMPLATE, nodes: undefined, transitions: undefined }]),
  route('GET', '/api/status-templates/:id', () => STATUS_TEMPLATE),
  route('GET', '/api/squads', ({ query }) => {
    const page = Number(query.get('page') ?? '1') || 1;
    const size = Number(query.get('size') ?? '20') || 20;
    return { list: SQUADS.slice((page - 1) * size, page * size), total: SQUADS.length, pageNum: page, pageSize: size };
  }),
  route('GET', '/api/workitems/tag-options', () => ['前端', '设计', '交付', '文档']),
  route('GET', '/api/workitems', ({ query }) => paginate(filterWorkitems(query), query)),
  route('GET', '/api/workitems/:id', ({ params }) => {
    const item = WORKITEMS.find((candidate) => String(candidate.id) === params.id);
    if (!item) return { __missing: true };
    const { myLastCommentAt: _ignored, ...detail } = item;
    return detail;
  }),
  route('GET', '/api/workitems/:id/unified-timeline/window', ({ params }) => TIMELINE_BY_WORKITEM[Number(params.id)] ?? []),
  route('GET', '/api/workitems/:id/participants', () => PARTICIPANTS),
  route('GET', '/api/workitems/:id/mention-candidates', () => PARTICIPANTS),
  route('GET', '/api/workitems/:id/watchers', () => PARTICIPANTS),
  route('GET', '/api/debug-logs', () => []),
  route('GET', '/api/workitems/:id/delivery-progress', () => ({ steps: [], closed: false })),
  route('GET', '/api/workitems/:id/clarification', () => null),
  route('GET', '/api/workitems/:id/prd/summary', () => null),
  route('GET', '/api/workitems/:id/artifacts', () => []),
  route('GET', '/api/workitems/:id/requirement-documents', () => []),
  route('GET', '/api/workitems/:id/recovery', () => ({ closed: false, executions: [] })),
  route('GET', '/api/workitems/:id/dispatch-requests', () => []),
];

function notConfigured(): Response {
  return new Response(JSON.stringify({ code: 'MOCK_NOT_CONFIGURED' }), {
    status: 501,
    headers: { 'content-type': 'application/json', 'x-autowonder-mock': 'missing' },
  });
}

function json(data: unknown): Response {
  return new Response(JSON.stringify({ success: true, code: '0', message: 'ok', data, traceId: null }), {
    status: 200,
    headers: { 'content-type': 'application/json', 'x-autowonder-mock': 'project' },
  });
}

export function createMockRouter(
  _overrides: unknown[],
  _samples: unknown[],
  _origin: string,
  basePath: string,
) {
  const prefix = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;
  return (method: string, url: URL) => (_headers: Headers, body?: string) => {
    let pathname = url.pathname;
    if (prefix && pathname.startsWith(`${prefix}/`)) pathname = pathname.slice(prefix.length);

    let parsedBody: unknown = null;
    if (body) {
      try {
        parsedBody = JSON.parse(body);
      } catch {
        parsedBody = body;
      }
    }

    for (const entry of ROUTES) {
      if (entry.method !== method.toUpperCase()) continue;
      const matched = entry.pattern.exec(pathname);
      if (!matched) continue;
      const params: Record<string, string> = {};
      entry.keys.forEach((key, index) => { params[key] = decodeURIComponent(matched[index + 1]); });
      const data = entry.handle({ params, query: url.searchParams, body: parsedBody });
      if (data && typeof data === 'object' && (data as { __missing?: boolean }).__missing) break;
      return { response: json(data) };
    }
    return { response: notConfigured() };
  };
}
