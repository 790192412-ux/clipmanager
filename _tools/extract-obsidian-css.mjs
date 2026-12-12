// 从 Obsidian 官方 app.css 里抽出与「侧栏头部 / 图标按钮」相关的规则（原文，不改值）
import fs from 'node:fs';

import { repoPath } from './_paths.mjs';

// 来源：Obsidian 安装目录里的官方 app.css，自行拷到下面这个位置（该文件不入库）
const SRC = repoPath('_tools', 'obsidian-app.css');
const OUT = repoPath('_tools', 'obsidian-sidebar-rules.css');

const KEYS = [
  '--icon-size', '--icon-color', '--icon-opacity',
  'nav-header', 'nav-buttons-container', 'clickable-icon',
  'workspace-tab-header-container', 'workspace-tab-header-inner', 'workspace-tab-header',
  'side-dock-ribbon', 'workspace-ribbon', 'sidebar-toggle-button',
  'nav-files-container', 'nav-item', 'tree-item',
];

const src = fs.readFileSync(SRC, 'utf8');
const blocks = [];
let i = 0;
let depth = 0;
let selStart = 0;
let header = '';
let bodyStart = -1;
while (i < src.length) {
  const c = src[i];
  if (c === '/' && src[i + 1] === '*') {
    const end = src.indexOf('*/', i + 2);
    i = end === -1 ? src.length : end + 2;
    if (depth === 0) selStart = i;
    continue;
  }
  if (c === '{') {
    if (depth === 0) {
      header = src.slice(selStart, i);
      bodyStart = i + 1;
      if (header.trim().startsWith('@')) {
        let d = 1;
        let j = bodyStart;
        while (j < src.length && d > 0) {
          if (src[j] === '{') d += 1;
          else if (src[j] === '}') d -= 1;
          j += 1;
        }
        i = j;
        selStart = i;
        continue;
      }
    }
    depth += 1;
    i += 1;
    continue;
  }
  if (c === '}') {
    depth -= 1;
    if (depth === 0) {
      blocks.push({ sel: header.trim(), body: src.slice(bodyStart, i) });
      i += 1;
      selStart = i;
      continue;
    }
    i += 1;
    continue;
  }
  i += 1;
}

const hit = blocks.filter((b) => KEYS.some((k) => b.sel.includes(k)));
const out = hit.map((b) => `${b.sel} {${b.body}}`).join('\n\n');
fs.writeFileSync(OUT, out, 'utf8');
fs.writeFileSync(`${OUT}.meta.txt`, `blocks=${blocks.length} hit=${hit.length} bytes=${out.length}`, 'utf8');
