import type { ReactNode } from 'react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { CheckIcon, ChevronRightIcon } from './lucide-icons';

// P1.18：结构/尺寸照 Obsidian 实测重写（_obs-menu.json）：
//   .menu > .menu-grabber + .menu-scroll > (.menu-group > .menu-item)* + .menu-separator
//   .menu 实测：宽 = 内容宽（无 min-width）、圆角 8、1px 边框、bg #f6f6f6、padding 0
//   .menu-scroll padding 6；.menu-item 24.9 高 / padding 4 8 / gap 8 / 13px / 圆角 4
export interface LbMenuGroup {
  title?: string,
  // eslint-disable-next-line no-use-before-define
  items: LbMenuItem[],
}

export interface LbMenuItem {
  label: string,
  hint?: string,
  icon?: ReactNode,
  checked?: boolean,
  disabled?: boolean,
  tone?: 'normal' | 'warning',
  /** 无图标时不保留 16px 图标槽，让文字对齐到有图标项的图标左缘 */
  hideIconSlot?: boolean,
  /** 第 57 轮：二级菜单（只做一层） */
  submenu?: LbMenuGroup[],
  onSelect?: () => void,
}

interface OpenSubmenu {
  groups: LbMenuGroup[],
  left: number,
  top: number,
}

export default function LbMenu({ x, y, groups, onClose }: {
  x: number,
  y: number,
  groups: LbMenuGroup[],
  onClose: () => void,
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [openSubmenu, setOpenSubmenu] = useState<OpenSubmenu>();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    let left = x;
    let top = y;
    if (left + r.width > window.innerWidth - 4) left = Math.max(4, window.innerWidth - r.width - 4);
    if (top + r.height > window.innerHeight - 4) top = Math.max(4, y - r.height);
    setPos({ left, top });
  }, [x, y, groups]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onDown, true);
    };
  }, [onClose]);

  const renderGroups = (groupsToRender: LbMenuGroup[], isSubmenu = false) => {
    const visible = groupsToRender.filter((g) => g.items.length > 0);

    return visible.map((g, gi) => (
      <Fragment key={`${isSubmenu ? 'sub' : 'main'}-${g.title ?? gi}`}>
        {gi > 0 && <div className="menu-separator" />}
        <div className="menu-group">
          {g.title && <div className="menu-item is-label">{g.title}</div>}
          {g.items.map((it) => (
            // eslint-disable-next-line jsx-a11y/no-static-element-interactions
            <div
              key={`${g.title ?? 'group'}-${it.label}`}
              className={[
                'menu-item',
                it.checked ? 'mod-checked' : '',
                it.tone === 'warning' ? 'is-warning' : '',
                it.disabled ? 'is-disabled' : '',
              ].join(' ')}
              title={it.hint}
              onMouseEnter={(event) => {
                if (isSubmenu) return;
                if (it.submenu == null) {
                  setOpenSubmenu(undefined);
                  return;
                }
                const menuRect = ref.current?.getBoundingClientRect();
                if (menuRect == null) return;
                const itemRect = event.currentTarget.getBoundingClientRect();
                const estimatedWidth = 220;
                const left = menuRect.right + estimatedWidth > window.innerWidth - 4
                  ? -estimatedWidth + 4
                  : menuRect.width - 4;
                const top = itemRect.top - menuRect.top - 6;
                setOpenSubmenu({ groups: it.submenu, left, top });
              }}
              onClick={(event) => {
                if (it.disabled) return;
                if (it.submenu != null) {
                  const menuRect = ref.current?.getBoundingClientRect();
                  if (menuRect != null) {
                    const itemRect = event.currentTarget.getBoundingClientRect();
                    const estimatedWidth = 220;
                    const left = menuRect.right + estimatedWidth > window.innerWidth - 4
                      ? -estimatedWidth + 4
                      : menuRect.width - 4;
                    const top = itemRect.top - menuRect.top - 6;
                    setOpenSubmenu({ groups: it.submenu, left, top });
                  }
                  return;
                }
                it.onSelect?.();
                onClose();
              }}
            >
              {/* P1.22：Obsidian 的每个 .menu-item 都带一个 .menu-item-icon 槽（即使为空），
                  否则「有图标 / 没图标」两种行文字左右错位（实测 _obs-menu.json 里有空 div）。
                  库切换菜单例外：库名要对齐到「管理仓库」图标的左缘，用 hideIconSlot 去掉空槽。 */}
              {!it.hideIconSlot && <div className="menu-item-icon">{it.icon}</div>}
              <div className="menu-item-title">{it.label}</div>
              {it.checked && (
                <div className="menu-item-icon mod-checked">
                  <CheckIcon size={16} />
                </div>
              )}
              {it.submenu != null && (
                <div className="menu-item-submenu-arrow">
                  <ChevronRightIcon size={16} />
                </div>
              )}
            </div>
          ))}
        </div>
      </Fragment>
    ));
  };

  return createPortal(
    <div className="lb">
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        ref={ref}
        className={`menu${openSubmenu != null ? ' has-submenu' : ''}`}
        style={{ left: pos.left, top: pos.top }}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onMouseLeave={() => setOpenSubmenu(undefined)}
      >
        <div className="menu-grabber" />
        <div className="menu-scroll">
          {renderGroups(groups)}
        </div>

        {openSubmenu != null && (
          <div className="menu lb-submenu" style={{ left: openSubmenu.left, top: openSubmenu.top }}>
            <div className="menu-scroll">
              {renderGroups(openSubmenu.groups, true)}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
