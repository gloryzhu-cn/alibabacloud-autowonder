/**
 * 工单 73941 静态发布修复：平台已发布入口与平台同源，静态页面没有托管预览的
 * 存储桥接。演示页在写入模拟登录（aw-auth）之前调用本模块，把 localStorage
 * 隔离为仅存在于演示页自身 window 的内存实现：
 * - 只在 window 实例上用 defineProperty 覆盖访问器，不修改 Storage.prototype
 *   或 Window.prototype，不影响同源的其他页面/宿主页；
 * - 刷新后内存存储重新初始化，模拟数据由 main.ts 重新写入；
 * - 托管预览（hosted）不安装本模块，仍走平台桥接的存储代理。
 */
export function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value));
    },
  } as Storage;
}

export function installIsolatedStorage(): Storage {
  const memory = createMemoryStorage();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    enumerable: true,
    get: () => memory,
  });
  return memory;
}
