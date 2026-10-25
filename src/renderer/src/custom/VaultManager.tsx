/* eslint-disable react/jsx-props-no-spreading */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { DragEndEvent } from '@dnd-kit/core';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';

import { appVersion } from '../util';
import { appDisplayName } from '../../../common/brand';
import { basename } from '../util/path';
import iconUrl from '../icon.svg?url';
import LbMenu from './LbMenu';
import { MoreVerticalIcon, Trash2Icon, XIcon } from './lucide-icons';

// P1.21：库管理系统按 Obsidian「管理仓库」窗口（starter.html）的真实结构重做。
//   真值来源：_tools/obs-probe-vault.mjs / obs-probe-vault2.mjs（CDP 实测，见 _obs-vault*.json）
//   800×650 · 左 .recent-vaults 280 · 右 .splash（brand + open-vault-options）
//   列表行 padding 8 24 8 12 / 圆角 4 / 间距 4 / 名称 15 · 路径 12 · ⋯ 30×30
//   右侧设置行 padding 20 / gap 12 · 名称 13 · 描述 12 · 按钮 100×30（圆角 5）
// 与 Obsidian 的唯一偏差：列表当前项多一个「当前」小字（Obsidian 的库列表不标当前）。

/** Obsidian 的库列表只显示「文件夹名 + 上级目录」，不铺全路径 */
const parentOf = (p: string): string => {
  const s = p.replace(/[\\/]+$/u, '');
  const i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
  return i <= 0 ? s : s.slice(0, i);
};

/** 库列表的一行：整行可拖动排序；⋯ 按钮阻止拖动并单独开菜单 */
function SortableVaultRow({
  dir,
  current,
  onSelect,
  onToggleMenu,
}: {
  dir: string,
  current: boolean,
  onSelect: () => void,
  onToggleMenu: (anchor: HTMLElement) => void,
}) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: dir });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: isDragging ? 3 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`recent-vaults-list-item${isDragging ? ' is-dragging' : ''}`}
      title={dir}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onSelect();
      }}
    >
      <div className="recent-vaults-list-item-name">
        <span className="recent-vaults-list-item-name-text">{basename(dir) ?? dir}</span>
        {current && <span className="recent-vaults-list-item-current">{t('Current')}</span>}
      </div>
      <div className="recent-vaults-list-item-path">{parentOf(dir)}</div>

      <div
        className="recent-vaults-list-item-option-button"
        role="button"
        tabIndex={-1}
        title={t('More options')}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onToggleMenu(e.currentTarget);
        }}
      >
        <MoreVerticalIcon size={16} />
      </div>
    </div>
  );
}

export default function VaultManager({
  currentDir, dirs, onOpenExisting, onPickFolder, onAddOnly, onReorder, onRemove, onClose,
}: {
  currentDir?: string,
  dirs: string[],
  onOpenExisting: (dir: string) => void,
  onPickFolder: () => void,
  onAddOnly: () => void,
  onReorder: (nextDirs: string[]) => void,
  onRemove: (dir: string) => void,
  onClose: () => void,
}) {
  const { t } = useTranslation();
  // 行内 ⋯ 菜单（Obsidian .recent-vaults-list-item-option-button）
  const [menuAt, setMenuAt] = useState<{ x: number, y: number, dir: string } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // ⋯ 菜单自己处理 Esc（先关菜单，不关整个窗口）
      if (menuAt) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, menuAt]);

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = dirs.indexOf(active.id as string);
    const to = dirs.indexOf(over.id as string);
    if (from === -1 || to === -1) return;
    onReorder(arrayMove(dirs, from, to));
  };

  return createPortal(
    <div className="lb">
      <div className="modal-container">
        <div className="modal-bg" role="presentation" onClick={onClose} />

        <div className="vault-manager" role="dialog" aria-modal="true" aria-label={t('Manage vaults')}>
          {/* Obsidian starter.html：.starter-screen > .starter-screen-inner >（.recent-vaults + .splash） */}
          <div className="starter-screen-inner">
            <div className="recent-vaults">
              <div className="recent-vaults-list">
                {dirs.length === 0 && <div className="recent-vaults-list-empty">{t('No vaults yet')}</div>}

                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} modifiers={[restrictToVerticalAxis]}>
                  <SortableContext items={dirs} strategy={verticalListSortingStrategy}>
                    {dirs.map((dir) => (
                      <SortableVaultRow
                        key={dir}
                        dir={dir}
                        current={dir === currentDir}
                        onSelect={() => onOpenExisting(dir)}
                        onToggleMenu={(anchor) => {
                          const r = anchor.getBoundingClientRect();
                          setMenuAt({ x: r.left, y: r.bottom + 2, dir });
                        }}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
              </div>
            </div>

            <div className="splash">
              <div className="splash-brand">
                <div className="splash-brand-logo"><img src={iconUrl} alt="" /></div>
                <div className="splash-brand-logo-text">{appDisplayName}</div>
                <div className="splash-brand-version">{`Version ${appVersion}`}</div>
              </div>

              <div className="open-vault-options-container">
                <div className="open-vault-options">
                  <div className="setting-group">
                    <div className="setting-item">
                      <div className="setting-item-info">
                        <div className="setting-item-name">{t('Open folder as vault')}</div>
                        <div className="setting-item-description">{t('Opened vault shows in the bottom left')}</div>
                      </div>
                      <div className="setting-item-control">
                        <button type="button" className="mod-cta" onClick={onPickFolder}>{t('Open folder')}</button>
                      </div>
                    </div>

                    <div className="setting-item">
                      <div className="setting-item-info">
                        <div className="setting-item-name">{t('Add folder to list')}</div>
                        <div className="setting-item-description">{t('Only remember it, do not switch the current vault')}</div>
                      </div>
                      <div className="setting-item-control">
                        <button type="button" onClick={onAddOnly}>{t('Open')}</button>
                      </div>
                    </div>
                  </div>

                  <div className="vault-manager-foot">
                    <button type="button" className="mod-cta vault-manager-done" onClick={onClose}>{t('Finish')}</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <button type="button" className="clickable-icon vault-manager-close" title={t('Close')} onClick={onClose}>
            <XIcon size={16} />
          </button>
        </div>

        {menuAt && (
          <LbMenu
            x={menuAt.x}
            y={menuAt.y}
            groups={[{ items: [{ label: t('Remove from list'), icon: <Trash2Icon size={16} />, onSelect: () => onRemove(menuAt.dir) }] }]}
            onClose={() => setMenuAt(null)}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}
