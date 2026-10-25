import type { ReactNode } from 'react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { CombineIcon, FileOutputIcon, FileVideoIcon, FolderOpenIcon, MoonIcon, SunIcon } from './lucide-icons';

// P1.13：结构/样式照 Obsidian 原文（见 custom/obsidian-ui.css 第 1 节）
//   .workspace-ribbon  44 宽（border-box）· padding 8 4 12 · gap 4 · border-right 1px
//     └ .side-dock-actions  竖向 · 居中 · 节距 6
//         └ .clickable-icon.side-dock-ribbon-action  padding 4 6 → 28×24，图标 16
function RibbonButton({ title, onClick, disabled, children }: {
  title: string,
  onClick: () => void,
  disabled?: boolean,
  children: ReactNode,
}) {
  return (
    <button
      type="button"
      className="clickable-icon side-dock-ribbon-action"
      title={title}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        onClick();
      }}
    >
      {children}
    </button>
  );
}

function Ribbon({
  isFileOpened,
  canMerge,
  onOpenFile,
  onOpenFolder,
  onMergeFiles,
  onExport,
  onToggleDarkMode,
  darkMode,
}: {
  isFileOpened: boolean,
  canMerge: boolean,
  onOpenFile: () => void,
  onOpenFolder: () => void,
  onMergeFiles: () => void,
  onExport: () => void,
  onToggleDarkMode: () => void,
  darkMode: boolean,
}) {
  const { t } = useTranslation();

  return (
    <div className="workspace-ribbon mod-left no-user-select">
      <div className="side-dock-actions">
        <RibbonButton title={t('Toggle dark mode')} onClick={onToggleDarkMode}>
          {darkMode ? <SunIcon size={16} /> : <MoonIcon size={16} />}
        </RibbonButton>

        <RibbonButton title={t('Open file')} onClick={onOpenFile}>
          <FileVideoIcon size={16} />
        </RibbonButton>

        <RibbonButton title={t('Open folder')} onClick={onOpenFolder}>
          <FolderOpenIcon size={16} />
        </RibbonButton>

        {/* 第 37 轮：合并/连接从左侧目录树工具条搬到这里；转换搬到左侧工具条 */}
        <RibbonButton title={`${t('Merge/concatenate files')}…`} onClick={onMergeFiles} disabled={!canMerge}>
          <CombineIcon size={16} />
        </RibbonButton>

        <RibbonButton title={t('Export')} onClick={onExport} disabled={!isFileOpened}>
          <FileOutputIcon size={16} />
        </RibbonButton>
      </div>
    </div>
  );
}

export default memo(Ribbon);
