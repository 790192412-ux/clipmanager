import type { CSSProperties, MouseEvent, MouseEventHandler } from 'react';
import { memo, useMemo, useCallback } from 'react';
import { useDraggable } from '@dnd-kit/core';

import InlineRename from '../custom/InlineRename';

// P1.14：行样式改用 Obsidian 原文类名（见 custom/obsidian-ui.css 第 4 节）
//   .tree-item-self.nav-file-title.is-clickable  → 25 高 / 圆角 4 / 字 13 / padding 4 8 4 24
//   .tree-item-inner.nav-file-title-content      → 文本省略
// 缩进：Obsidian 每层 +16（子容器 margin 12 + padding 4），首层内容起点 24。
function BatchFile({ path, isOpen, isSelected, name, onSelect, onOpen, onContextMenu, isEditing, onSubmitRename, onCancelRename, dragging }: {
  path: string,
  isOpen?: boolean,
  isSelected?: boolean,
  name: string,
  onSelect?: (targetPath: string, event: MouseEvent<HTMLDivElement>) => void,
  onOpen?: (a: string, newTab: boolean) => void,
  onContextMenu?: (event: MouseEvent<HTMLDivElement>, targetPath: string) => void,
  isEditing?: boolean,
  onSubmitRename?: (value: string) => Promise<boolean> | boolean,
  onCancelRename?: () => void,
  dragging?: boolean,
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: path,
    data: { type: 'file', path },
  });

  const style = useMemo<CSSProperties>(() => ({
    visibility: isDragging ? 'hidden' : undefined,
    opacity: dragging ? 0.6 : 1,
    cursor: dragging ? 'grabbing' : undefined,
  }), [isDragging, dragging]);

  const handleClick = useCallback<MouseEventHandler<HTMLDivElement>>((e) => {
    if (isEditing) return;
    onSelect?.(path, e);
    e.currentTarget.blur();
  }, [isEditing, onSelect, path]);

  const handleDoubleClick = useCallback<MouseEventHandler<HTMLDivElement>>((e) => {
    if (isEditing) return;
    onOpen?.(path, e.ctrlKey || e.metaKey);
  }, [isEditing, onOpen, path]);

  const handleAuxClick = useCallback<MouseEventHandler<HTMLDivElement>>((e) => {
    if (isEditing || e.button !== 1) return;
    e.preventDefault();
    onOpen?.(path, true);
  }, [isEditing, onOpen, path]);

  const className = [
    'tree-item-self nav-file-title is-clickable',
    isOpen ? 'is-active' : '',
    isSelected && !isOpen ? 'is-selected' : '',
    isEditing ? 'is-being-renamed' : '',
  ].join(' ');

  return (
    <div
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...(!isEditing ? attributes : {})}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...(!isEditing ? listeners : {})}
      ref={setNodeRef}
      role="button"
      tabIndex={-1}
      className={className}
      data-tree-path={path}
      data-tree-kind="file"
      style={style}
      title={path}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onAuxClick={handleAuxClick}
      onContextMenu={(event) => onContextMenu?.(event, path)}
    >
      {isEditing ? (
        <InlineRename initialValue={name} preserveExtension onSubmit={onSubmitRename ?? (() => true)} onCancel={onCancelRename ?? (() => undefined)} />
      ) : (
        <span className="tree-item-inner nav-file-title-content">{name}</span>
      )}
    </div>
  );
}

export default memo(BatchFile);
