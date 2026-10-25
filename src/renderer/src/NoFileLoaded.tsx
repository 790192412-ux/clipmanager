import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SearchIcon } from './custom/lucide-icons';

// P1.6：中间空态只留一颗圆角按钮；第 34 轮：改成 Obsidian 空态药丸按钮，点空白不再打开文件
function NoFileLoaded({ onOpenPicker }: {
  onOpenPicker: () => void,
}) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className="no-user-select"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: dragging ? 'var(--background-modifier-hover)' : 'transparent',
        transition: 'background-color .15s ease',
      }}
      onDragOver={() => setDragging(true)}
      onDragLeave={() => setDragging(false)}
    >
      <button type="button" className="no-file-open-btn" onClick={onOpenPicker}>
        <SearchIcon size={18} />
        <span>{t('Drop or open a file')}</span>
      </button>
    </div>
  );
}

export default memo(NoFileLoaded);
