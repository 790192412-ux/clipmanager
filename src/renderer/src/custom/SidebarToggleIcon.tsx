/**
 * 侧栏折叠按钮图标 —— **逐字照搬 LocalBase/icons.tsx**（其来源是 Obsidian 的
 * .sidebar-toggle-button-icon：outer 描边矩形 + inner 实心矩形，宽度在 8.33% ↔ 24% 之间切换）。
 * 右侧整体 scale(-1,1) 镜像。
 */
export function SidebarToggleIcon({
  side,
  open,
  size = 16,
}: {
  side: 'left' | 'right',
  open: boolean,
  size?: number,
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={side === 'right' ? { transform: 'scale(-1, 1)' } : undefined}
      aria-hidden="true"
    >
      <rect x={1} y={2} width={22} height={20} rx={4} />
      <rect x={4} y={5} width={open ? '24%' : '8.33%'} height={14} rx={2} fill="currentColor" stroke="none" />
    </svg>
  );
}
