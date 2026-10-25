import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderIcon, SearchIcon } from './lucide-icons';
import { SidebarToggleIcon } from './SidebarToggleIcon';
import { RightPanelTabs } from './RightPanelHeader';
import type { RightView } from './RightPanelHeader';
import TabStrip from './TabStrip';
import type { SessionTab } from './TabStrip';

// P1.10：顶栏直接照 LocalBase 的结构（DOM 与类名一一对应，样式来自 custom/lb.css 自动抽取）：
//   header.titlebar
//     ├─ button.sidebar-toggle.mod-left      （44×40，左栏折叠）
//     ├─ 左栏宽度空档                        （LocalBase 这里是 .side-switch 视图切换）
//     ├─ .tab-bar > .tab-strip > .tab        （标签，34 高贴底，选中白底连正文）
//     └─ .tb-right                           （右栏折叠 + 3×窗口按钮；右栏页签已下移到面板顶部）
const { getCurrentWindow } = window.require('@electron/remote');

function TitleBar({
  leftBarVisible, onToggleLeftBar,
  rightBarVisible, onToggleRightBar,
  rightView, onRightViewChange, imageActive,
  tabs, activePath, onSelectTab, onCloseTab,
}: {
  leftBarVisible: boolean,
  onToggleLeftBar: () => void,
  rightBarVisible: boolean,
  onToggleRightBar: () => void,
  rightView: RightView,
  onRightViewChange: (nextView: RightView) => void,
  imageActive: boolean,
  tabs: SessionTab[],
  activePath: string | undefined,
  onSelectTab: (path: string) => void,
  onCloseTab: (path: string) => void,
}) {
  const { t } = useTranslation();

  const onMinimize = useCallback(() => getCurrentWindow().minimize(), []);
  const onToggleMaximize = useCallback(() => {
    const win = getCurrentWindow();
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  }, []);
  const onClose = useCallback(() => getCurrentWindow().close(), []);

  return (
    <header className="titlebar">
      <button type="button" className="sidebar-toggle mod-left" title={t('Toggle file panel')} onClick={onToggleLeftBar}>
        <SidebarToggleIcon side="left" open={leftBarVisible} size={16} />
      </button>

      {/* Obsidian 原文结构：.workspace-tab-header-container（40 高 + 1px 底边）
          > .workspace-tab-header-container-inner（margin-top 6 / padding 1 0 7 / gap 3）
          > .workspace-tab-header(.is-active) > .workspace-tab-header-inner */}
      {leftBarVisible && (
        <div className="workspace-tab-header-container" style={{ width: 'var(--sidebar-width)', flexShrink: 0 }}>
          <div className="workspace-tab-header-container-inner">
            <div className="workspace-tab-header is-active" title={t('File list')}>
              <div className="workspace-tab-header-inner">
                <span className="workspace-tab-header-inner-icon"><FolderIcon size={16} /></span>
              </div>
            </div>
            <div
              className="workspace-tab-header"
              title={t('Search')}
              role="button"
              tabIndex={-1}
              onClick={() => window.dispatchEvent(new CustomEvent('lc:side-search-toggle'))}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                window.dispatchEvent(new CustomEvent('lc:side-search-toggle'));
              }}
            >
              <div className="workspace-tab-header-inner">
                <span className="workspace-tab-header-inner-icon"><SearchIcon size={16} /></span>
              </div>
            </div>
          </div>
        </div>
      )}

      <TabStrip
        tabs={tabs}
        activePath={activePath}
        onSelect={onSelectTab}
        onClose={onCloseTab}
      />

      <div className="tb-right">
        <button type="button" className="sidebar-toggle mod-right" title={t('Toggle segment panel')} onClick={onToggleRightBar}>
          <SidebarToggleIcon side="right" open={rightBarVisible} size={16} />
        </button>

        {/* 第 37 轮：右栏页签回到顶栏，和折叠按钮同排；收起右栏时页签一起消失 */}
        {rightBarVisible && (
          <div className="right-head">
            <RightPanelTabs view={rightView} onViewChange={onRightViewChange} imageOnly={imageActive} />
          </div>
        )}

        <button type="button" className="win-btn" title={t('Minimize')} onClick={onMinimize}>─</button>
        <button type="button" className="win-btn" title={t('Maximize')} onClick={onToggleMaximize}>□</button>
        <button type="button" className="win-btn close" title={t('Close')} onClick={onClose}>✕</button>
      </div>
    </header>
  );
}

export default memo(TitleBar);
