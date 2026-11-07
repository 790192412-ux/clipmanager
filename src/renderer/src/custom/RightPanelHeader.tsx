import type { MouseEvent } from 'react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import CaptureFormatButton from '../components/CaptureFormatButton';
import LbMenu from './LbMenu';
import type { LbMenuGroup } from './LbMenu';
import {
  CameraIcon, ClipboardIcon, FolderIcon, ImagesIcon, InfoIcon, ListIcon, MoreVerticalIcon, RefreshCwIcon, Trash2Icon,
} from './lucide-icons';

export type RightView = 'operations' | 'details';

// eslint-disable-next-line react/display-name
export const RightPanelTabs = memo(({ view, onViewChange, imageOnly }: {
  view: RightView,
  onViewChange: (nextView: RightView) => void,
  imageOnly: boolean,
}) => {
  const { t } = useTranslation();

  const views = useMemo(() => (imageOnly ? [
    { id: 'details' as const, title: t('Details'), icon: <InfoIcon size={16} /> },
  ] : [
    { id: 'operations' as const, title: t('Operations'), icon: <ListIcon size={16} /> },
    { id: 'details' as const, title: t('Details'), icon: <InfoIcon size={16} /> },
  ]), [imageOnly, t]);

  return (
    <>
      {views.map((v) => (
        <button
          key={v.id}
          type="button"
          className={`right-tab${view === v.id ? ' on' : ''}`}
          title={v.title}
          aria-label={v.title}
          aria-pressed={view === v.id}
          onClick={() => onViewChange(v.id)}
        >
          {v.icon}
        </button>
      ))}
    </>
  );
});

// eslint-disable-next-line react/display-name
const RightPanelSubBar = memo(({
  view,
  isImage,
  isFileOpened,
  selectedCount,
  onRemoveSelected,
  onSelectAll,
  onDeselectAll,
  onInvertSelected,
  onClearSegments,
  onUndoRemove,
  canUndoRemove,
  onCapture,
  onCaptureToClipboard,
  onCaptureAsCoverArt,
  onCopyPath,
  onShowInFolder,
  onReloadImage,
}: {
  view: RightView,
  isImage: boolean,
  isFileOpened: boolean,
  selectedCount: number,
  onRemoveSelected: () => void,
  onSelectAll: () => void,
  onDeselectAll: () => void,
  onInvertSelected: () => void,
  onClearSegments: () => void,
  onUndoRemove: () => void,
  canUndoRemove: boolean,
  onCapture: () => void,
  onCaptureToClipboard: () => void,
  onCaptureAsCoverArt: () => void,
  onCopyPath: () => void,
  onShowInFolder: () => void,
  onReloadImage: () => void,
}) => {
  const { t } = useTranslation();
  const [menuAt, setMenuAt] = useState<{ x: number, y: number } | null>(null);

  const openMenu = useCallback((e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setMenuAt({ x: r.left, y: r.bottom + 4 });
  }, []);

  const menuGroups = useMemo<LbMenuGroup[]>(() => [
    {
      items: [
        { label: t('Select all segments'), onSelect: onSelectAll },
        { label: t('Deselect all segments'), onSelect: onDeselectAll },
        { label: t('Invert selected segments'), onSelect: onInvertSelected },
      ],
    },
    {
      items: [
        { label: t('Undo removal'), disabled: !canUndoRemove, onSelect: onUndoRemove },
        { label: t('Clear all segments'), tone: 'warning', onSelect: onClearSegments },
      ],
    },
  ], [t, onSelectAll, onDeselectAll, onInvertSelected, onUndoRemove, canUndoRemove, onClearSegments]);

  if (view === 'details') {
    return (
      <div className="right-panel-subhead no-user-select">
        <button type="button" className="clickable-icon" title={t('Copy path')} aria-label={t('Copy path')} disabled={!isFileOpened} onClick={onCopyPath}>
          <ClipboardIcon size={16} />
        </button>
        <button type="button" className="clickable-icon" title={t('Show in system explorer')} aria-label={t('Show in system explorer')} disabled={!isFileOpened} onClick={onShowInFolder}>
          <FolderIcon size={16} />
        </button>
        {isImage && (
          <button type="button" className="clickable-icon" title={t('Reload')} aria-label={t('Reload')} onClick={onReloadImage}>
            <RefreshCwIcon size={16} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="right-panel-subhead no-user-select">
      <button
        type="button"
        className="clickable-icon is-danger"
        title={t('Remove selected segments')}
        aria-label={t('Remove selected segments')}
        disabled={selectedCount === 0}
        onClick={onRemoveSelected}
      >
        <Trash2Icon size={16} />
      </button>
      <button
        type="button"
        className="clickable-icon"
        title={t('Capture frame')}
        aria-label={t('Capture frame')}
        disabled={!isFileOpened}
        onClick={onCapture}
      >
        <CameraIcon size={16} />
      </button>
      <CaptureFormatButton style={{ height: 24, padding: '0 8px', fontSize: 12 }} />
      <button
        type="button"
        className="clickable-icon"
        title={t('Capture snapshot to clipboard')}
        aria-label={t('Capture snapshot to clipboard')}
        disabled={!isFileOpened}
        onClick={onCaptureToClipboard}
      >
        <ClipboardIcon size={16} />
      </button>
      <button
        type="button"
        className="clickable-icon"
        title={t('Set current frame as cover art')}
        aria-label={t('Set current frame as cover art')}
        disabled={!isFileOpened}
        onClick={onCaptureAsCoverArt}
      >
        <ImagesIcon size={16} />
      </button>
      <button
        type="button"
        className="clickable-icon"
        title={t('More settings')}
        aria-label={t('More settings')}
        onClick={openMenu}
      >
        <MoreVerticalIcon size={16} />
      </button>

      {menuAt && <LbMenu x={menuAt.x} y={menuAt.y} groups={menuGroups} onClose={() => setMenuAt(null)} />}
    </div>
  );
});

export default RightPanelSubBar;
