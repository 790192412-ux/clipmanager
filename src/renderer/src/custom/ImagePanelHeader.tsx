import type { MouseEvent } from 'react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import LbMenu from './LbMenu';
import type { LbMenuGroup } from './LbMenu';
import { ClipboardIcon, FolderIcon, MoreVerticalIcon, RefreshCwIcon } from './lucide-icons';
import type { ImageInfo } from './ImageViewer';
import PathBreadcrumb from './PathBreadcrumb';

function formatBytes(size: number | undefined) {
  if (size == null) return undefined;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function ImagePanelHeader({ filePath, rootDir, info, size, onCopyPath, onShowInFolder, onReload }: {
  filePath: string,
  rootDir?: string | undefined,
  info: ImageInfo | undefined,
  size: number | undefined,
  onCopyPath: () => void,
  onShowInFolder: () => void,
  onReload: () => void,
}) {
  const { t } = useTranslation();
  const [menuAt, setMenuAt] = useState<{ x: number, y: number } | null>(null);

  const openMenu = useCallback((e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setMenuAt({ x: Math.max(4, r.right - 180), y: r.bottom + 4 });
  }, []);

  const menuGroups = useMemo<LbMenuGroup[]>(() => [{
    items: [
      { label: t('Copy path'), icon: <ClipboardIcon size={16} />, onSelect: onCopyPath },
      { label: t('Show in system explorer'), icon: <FolderIcon size={16} />, onSelect: onShowInFolder },
      { label: t('Reload'), icon: <RefreshCwIcon size={16} />, onSelect: onReload },
    ],
  }], [t, onCopyPath, onShowInFolder, onReload]);

  return (
    <div className="main-panel-header no-user-select">
      <PathBreadcrumb
        filePath={filePath}
        rootDir={rootDir}
        extra={(
          <>
            {info != null && <span className="lc-image-header-meta"> · {info.width} × {info.height}</span>}
            {size != null && <span className="lc-image-header-meta"> · {formatBytes(size)}</span>}
          </>
        )}
      />

      <div className="main-panel-tools">
        <button type="button" className="clickable-icon" title={t('More settings')} aria-label={t('More settings')} onClick={openMenu}>
          <MoreVerticalIcon size={16} />
        </button>
      </div>

      {menuAt && <LbMenu x={menuAt.x} y={menuAt.y} groups={menuGroups} onClose={() => setMenuAt(null)} />}
    </div>
  );
}

export default memo(ImagePanelHeader);
