// 从 LocalBase 的 lucide-react 里抽取图标节点，生成 src/renderer/src/custom/lucide-icons.tsx
// 默认尺寸/描边取自 Obsidian 实测：16px + stroke-width 2（ribbon / nav / 树 / 菜单图标一致）
import fs from 'node:fs';
import path from 'node:path';

import { REPO, repoPath } from './_paths.mjs';

// lucide-react 图标源：默认用本仓库 node_modules，可用 LUCIDE_ICONS_DIR 指到别处
const SRC_DIR = process.env.LUCIDE_ICONS_DIR ?? path.join(REPO, 'node_modules', 'lucide-react', 'dist', 'esm', 'icons');
const OUT = repoPath('src', 'renderer', 'src', 'custom', 'lucide-icons.tsx');

const NAMES = [
  'folder', 'folder-open', 'folder-plus', 'search', 'combine', 'refresh-cw',
  'arrow-up-narrow-wide', 'chevrons-down-up', 'chevrons-up-down',
  'chevron-right', 'chevron-down', 'chevron-up',
  'trash-2', 'moon', 'sun', 'file-video', 'file-output', 'maximize', 'minimize',
  'settings', 'circle-help', 'camera', 'list', 'x', 'gallery-vertical', 'check', 'app-window',
  'more-vertical', 'plus', 'minus', 'tag', 'scissors', 'arrow-up-down', 'circle-check',
  'play', 'pause', 'step-back', 'step-forward', 'skip-back', 'skip-forward',
  'gauge', 'rotate-ccw', 'audio-waveform', 'images', 'key-round',
  'file-plus', 'files', 'folder-tree', 'clipboard', 'arrow-up-right', 'edit-3',
  // 第 45 轮：替换 react-icons 用到的补充图标
  'arrow-right', 'ban', 'zap', 'book-open', 'brush-cleaning', 'chevron-left',
  'circle', 'circle-check-big', 'circle-dot', 'circle-alert', 'circle-x',
  'copy', 'copy-plus', 'clipboard-list', 'clock', 'code', 'cog', 'triangle-alert',
  'eye', 'file', 'file-input', 'filter', 'globe', 'grip-horizontal', 'menu',
  'hammer', 'hash', 'image', 'info', 'keyboard', 'languages', 'link', 'map',
  'map-pin', 'mouse', 'paperclip', 'save', 'sort-asc', 'sort-desc', 'loader-circle',
  'trash', 'undo-2', 'video', 'video-off', 'volume-x', 'volume-2',
  'flip-horizontal', 'binary', 'subtitles',
];

const camel = (s) => s.replace(/-([a-z])/gu, (_, c) => c.toUpperCase());
const pascal = (s) => s.split('-').map((p) => p[0].toUpperCase() + p.slice(1)).join('');

function attr(name, value) {
  const k = camel(name);
  if (typeof value === 'number') return `${k}={${value}}`;
  return `${k}=${JSON.stringify(String(value))}`;
}

const parts = [];
const exports = [];

for (const name of NAMES) {
  const file = `${SRC_DIR}/${name}.mjs`;
  let mod = await import(`file:///${file}`);
  if (!mod.__iconData) {
    const txt = fs.readFileSync(file, 'utf8');
    const m = txt.match(/from '\.\/([\w-]+)\.mjs'/u);
    if (!m) throw new Error(`cannot resolve ${name}`);
    mod = await import(`file:///${SRC_DIR}/${m[1]}.mjs`);
  }
  const data = mod.__iconData;
  const children = data.node
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .filter(([k]) => k !== 'key')
        .map(([k, v]) => attr(k, v))
        .join(' ');
      return `      <${tag} ${a} />`;
    })
    .join('\n');
  const comp = `${pascal(name)}Icon`;
  parts.push(`/** lucide: ${name} */\nexport function ${comp}({ size = 16, strokeWidth = 2, ...rest }: IconProps) {\n  return (\n    <svg\n      xmlns="http://www.w3.org/2000/svg"\n      width={size}\n      height={size}\n      viewBox="0 0 24 24"\n      fill="none"\n      stroke="currentColor"\n      strokeWidth={strokeWidth}\n      strokeLinecap="round"\n      strokeLinejoin="round"\n      aria-hidden="true"\n      {...rest}\n    >\n${children}\n    </svg>\n  );\n}`);
  exports.push(comp);
}

const header = `/* eslint-disable react/jsx-props-no-spreading, unicorn/filename-case */
import type { SVGProps } from 'react';

// 自动生成 —— 不要手改。重生成：node _tools/gen-lucide-icons.mjs
// 来源：lucide-react（isc）v1.57，LocalBase/node_modules 里那份。
// 默认 16px / stroke 2 —— 与 Obsidian 1.14.4 实测一致（ribbon 28×24 里的 16×16、stroke 2）。
export type IconProps = { size?: number | string, strokeWidth?: number } & SVGProps<SVGSVGElement>;

`;

fs.writeFileSync(OUT, `${header}${parts.join('\n\n')}\n`, 'utf8');
console.log(`generated ${exports.length} icons (16px/stroke2) -> ${OUT}`);
