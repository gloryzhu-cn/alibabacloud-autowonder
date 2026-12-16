/**
 * 工单 73941 静态发布修复：源应用所有实时入口（通知、澄清、活动面板等）都经由
 * `@/shared/realtime/useRealtime` 订阅。vite.config.ts 仅在 `command === 'build'`
 * 时把该模块精确别名到本文件，使静态演示构建不向 /ws 发起 WebSocket 连接，
 * 托管预览（dev/serve）不受影响。导出与源模块同名、调用签名兼容的空实现。
 */
export function useRealtime(
  _channel: string | null,
  _options?: {
    onEvent?: (...args: never[]) => void;
    enabled?: boolean;
    onReconnect?: (...args: never[]) => void;
  },
): void {
  // 空订阅：静态演示没有实时后端，任何调用都不产生网络连接。
}
