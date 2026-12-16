import { createMockRouter } from './runtime';
import { mockOverrides } from './rules';
import { mockSamples } from './samples';

export function installBrowserMock() {
  let routerPromise: Promise<ReturnType<typeof createMockRouter>> | null = null;
  const getRouter = () =>
    (routerPromise ??= Promise.resolve(
      createMockRouter(mockOverrides, mockSamples, location.origin, import.meta.env.BASE_URL),
    ));
  const isApi = (u: URL) => u.pathname.startsWith('/api/');
  const handle = async (method: string, href: string, headers?: HeadersInit, body?: string) => {
    const router = await getRouter();
    const handler = router(method, new URL(href));
    const { response } = await handler(new Headers(headers || {}), body);
    return response;
  };

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const parsed = new URL(url, location.origin);
    if (!isApi(parsed)) return origFetch(input, init);
    const method = (init.method || (typeof input === 'object' && 'method' in input && input.method) || 'GET').toUpperCase();
    return handle(method, parsed.href, init.headers, typeof init.body === 'string' ? init.body : undefined);
  };

  const OrigXHR = window.XMLHttpRequest;
  class MockXHR {
    _h: Record<string, string> = {};
    _real: XMLHttpRequest | null = null;
    _listeners: Record<string, (e: unknown) => void> = {};
    readyState = 0;
    status = 0;
    statusText = '';
    responseText = '';
    response = '';
    onreadystatechange: (() => void) | null = null;
    onload: (() => void) | null = null;
    onloadend: (() => void) | null = null;
    open(method: string, url: string, ...rest: unknown[]) {
      const parsed = new URL(url, location.origin);
      if (!isApi(parsed)) {
        this._real = new OrigXHR();
        (this._real as XMLHttpRequest).open(method, url, ...(rest as [boolean?]));
        return;
      }
      this._method = method;
      this._url = parsed;
      this.readyState = 1;
    }
    _method = 'GET';
    _url: URL | null = null;
    setRequestHeader(k: string, v: string) {
      if (this._real) this._real.setRequestHeader(k, v);
      else this._h[k] = v;
    }
    getAllResponseHeaders() {
      return this._real ? this._real.getAllResponseHeaders() : 'content-type: application/json';
    }
    getResponseHeader(k: string) {
      if (this._real) return this._real.getResponseHeader(k);
      return k.toLowerCase() === 'content-type' ? 'application/json' : null;
    }
    addEventListener(type: string, fn: (e: unknown) => void) {
      this._listeners[type] = fn;
    }
    _fire() {
      for (const type of ['readystatechange', 'load', 'loadend']) {
        if (typeof this['on' + type] === 'function') (this['on' + type] as () => void)();
        this._listeners[type]?.({ target: this });
      }
    }
    send(body?: string) {
      if (this._real) {
        const self = this;
        this._real.onreadystatechange = () => {
          self.readyState = self._real!.readyState;
          self.status = self._real!.status;
          self.statusText = self._real!.statusText;
          self.responseText = self._real!.responseText;
          self.response = self._real!.response;
          self._fire();
        };
        this._real.send(body);
        return;
      }
      handle(this._method, this._url!.href, this._h, body).then((r) => r.text()).then((text) => {
        this.readyState = 4;
        this.status = 200;
        this.statusText = 'OK';
        this.responseText = text;
        this.response = text;
        this._fire();
      });
    }
    abort() {
      this._real?.abort();
    }
  }
  window.XMLHttpRequest = MockXHR as unknown as typeof XMLHttpRequest;
}
