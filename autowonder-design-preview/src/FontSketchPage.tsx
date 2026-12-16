import type { CSSProperties } from 'react';
import currentWorkbench from './assets/current-workbench.png';
import fontSketch from './assets/font-sketch-workbench.png';

const panel: CSSProperties = {
  background: '#fff',
  border: '1px solid #e5e5e5',
  borderRadius: 8,
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
};

const img: CSSProperties = {
  width: '100%',
  border: '1px solid #e5e5e5',
  borderRadius: 6,
  display: 'block',
};

export function FontSketchPage() {
  return (
    <div data-sketch-page="" style={{ minHeight: '100vh', background: '#f6f6f6', padding: 24, color: '#333', fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif' }}>
      <div style={{ maxWidth: 1560, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <header>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>工单 73941 · 页面字体调大 —— 首版草图（待确认）</h1>
          <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.7, color: '#555' }}>
            需求：把页面字体调大一些。草图方向：全局字阶整体上调一档（正文 13px→14px，辅助 12px→13px，小字 11px→12px，标题同步 +1~2px），
            布局、组件、颜色与操作路径保持现状不变。左为当前线上外观截图，右为字体调大后的草图（生图工具产出，仅示意字号观感）。
          </p>
        </header>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
          <section style={panel}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>现状 · 工作台（正文 13px）</h2>
            <img
              style={img}
              src={currentWorkbench}
              alt="当前工作台页面截图：左侧为空间切换与导航（工作台、工单、执行记录、回收站、数据洞察），主区为“需要你处理”队列卡片与“我在跟进”表格，右栏为运行中的交付和最近动态；全站正文 13px、表格与标签 11-12px，整体偏小。"
            />
          </section>
          <section style={panel}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>草图 · 字体调大后（正文 14px，各档 +1）</h2>
            <img
              style={img}
              src={fontSketch}
              alt="字体调大草图：同一工作台布局，左侧导航、主区“需要你处理”队列与“我在跟进”表格、右栏交付与动态卡片位置不变；所有中文正文、表格、标签与导航文字明显放大一档，行距同步放宽，橙色品牌色与浅色主题保持现状。"
            />
          </section>
        </div>
        <section style={panel}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>草图要点</h2>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.9 }}>
            <li>只调字号与行高，不改布局、组件结构、颜色与交互路径；桌面 Web 端。</li>
            <li>字阶方案：正文 13→14px；表格/标签/辅助 12→13px；小字 11→12px；页面标题 16→17px、大标题 24→26px（同比微调）。</li>
            <li>覆盖范围：顶栏、侧导、看板、列表、详情、表单、弹层等全站文本（含 antd 组件字号 token）。</li>
            <li>待确认：+1px 一档是否满足“调大一些”的预期，是否需要更大的档位或用户可切换字号设置。</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
