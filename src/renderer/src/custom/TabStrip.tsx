import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { XIcon } from './lucide-icons';

export type SessionTab = { path: string, name: string };

// P1.10：标签用 LocalBase 的 DOM/类名（.tab-bar > .tab-strip > .tab / .tab.is-active）。
// 尺寸与观感全部来自 custom/lb.css（从 LocalBase styles.css 原样抽取）：
//   34 高 · 圆角 10 10 0 0 · 贴底 · 选中用正文底色 + 1px 描边 · 非选中之间有 1px 竖线 · × 仅 hover/选中显示。
// 说明：LosslessCut 是单文件架构，这里是「本次会话打开过哪些文件」的页签：
// 点别的页签 = 切过去（batchOpenSingleFile 会自动保存/关闭当前文件），× = 从页签里移除。
function TabStrip({ tabs, activePath, onSelect, onClose }: {
  tabs: SessionTab[],
  activePath: string | undefined,
  onSelect: (path: string) => void,
  onClose: (path: string) => void,
}) {
  const { t } = useTranslation();

  return (
    <div className="tab-bar">
      <div className="tab-strip">
        {tabs.map((tab) => {
          const active = tab.path === activePath;
          return (
            <div
              key={tab.path}
              className={`tab${active ? ' is-active' : ''}`}
              title={tab.path}
              onClick={() => onSelect(tab.path)}
            >
              <span className="tab-title">{tab.name}</span>
              <span
                className="tab-close"
                role="button"
                tabIndex={-1}
                title={t('Close')}
                aria-label={t('Close')}
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(tab.path);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  e.stopPropagation();
                  onClose(tab.path);
                }}
              >
                <XIcon size={14} />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(TabStrip);
