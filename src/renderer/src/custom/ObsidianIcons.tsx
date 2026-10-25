/* eslint-disable import/prefer-default-export, react/jsx-props-no-spreading */
import type { IconProps } from './lucide-icons';

// Obsidian 自有图标（不是 Lucide）。
// 真值来源：本机 Obsidian 1.14.4 的 obsidian.asar → app.js 图标表，键 `"open-vault"`。
// 用途：左下角库菜单里的「管理仓库…」（Obsidian 源码 setIcon("open-vault")）。
// 形状：viewBox 24 / fill none / stroke currentColor / stroke-width 2 / 圆头圆角。
export function OpenVaultIcon({ size = 16, strokeWidth = 2, ...rest }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      <path d="M10 21L4.5 21C3.39543 21 3 20.5255 3 19.2L3 4.80001C3 3.47452 3.39543 3.00001 4.5 3.00001L10 3" />
      <path d="M21 7L22.5 7" />
      <path d="M21 16L22.5 16" />
      <path d="M21 18.9104L21 5.09381C21 5.09381 21 3.94236 19.5 3.36674L11.5 1.06397C11.5 1.06397 10 0.488257 10 2.79104L10 21.0928C10 23.5159 11.5 22.9403 11.5 22.9403L19.5 20.6375C21 20.0618 21 18.9104 21 18.9104Z" />
      <ellipse cx="16" cy="11" rx="1.5" ry="3" />
      <path d="M16 14L16 17" />
    </svg>
  );
}
