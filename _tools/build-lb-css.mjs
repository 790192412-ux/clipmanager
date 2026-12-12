// 从 LocalBase 的 styles.css 里按选择器白名单原样抽取界面规则（保留文件顺序 = 保留层叠结果），
// 每条选择器前缀加 `.lb ` 作用域，输出 src/renderer/src/custom/lb.css
import fs from 'node:fs';

import { repoPath } from './_paths.mjs';

// 来源样式表不在本仓库里：用 LB_STYLES_SRC 指向那个项目的 styles.css
const SRC = process.env.LB_STYLES_SRC;
if (!SRC) {
  console.error('用法: LB_STYLES_SRC=<styles.css 的绝对路径> node _tools/build-lb-css.mjs');
  process.exit(1);
}
const OUT = repoPath('src', 'renderer', 'src', 'custom', 'lb.css');

// 允许出现的 class 名 —— P1.17 收紧：只留「本项目仍在使用、且 Obsidian 原文里没有对应物」的那批。
// 已剔除：ribbon*（换 .workspace-ribbon）、side-switch/view-switch-btn（换 .workspace-tab-header*）、
//        side-toolbar/tool-btn（换 .nav-buttons-container/.clickable-icon）、side-foot/foot-*（换 vault-profile）、
//        tree-row（换 .tree-item）、menu*（换 obsidian-ui §6）、clickable-icon（同左）、
//        app-body/main-area/work-row/main-col/status-bar（本项目用内联 flex，不靠这些类）。
const ALLOWED = new Set([
  // 顶栏与标签（Obsidian 根页签那套还没迁，暂时用 LocalBase 的实现）
  'titlebar', 'win-btn', 'close', 'sidebar-toggle', 'mod-left', 'mod-right',
  'tb-right', 'right-head', 'right-tab', 'on',
  'tab-bar', 'tab-strip', 'tab', 'tab-title', 'tab-close', 'is-active', 'is-dragging',
  // 侧栏壳与空态
  'sidebar', 'side-empty',
  // 拖宽手柄（Obsidian .workspace-leaf-resize-handle 的等价物）
  'rs-handle', 'left', 'right', 'dragging',
  // 占位态
  'is-placeholder',
]);

const src = fs.readFileSync(SRC, 'utf8');

// 极简 CSS 扫描：只取顶层 block（跳过 @media/@keyframes 等 at-rule）
const blocks = [];
let i = 0;
let depth = 0;
let selStart = 0;
let bodyStart = -1;
let header = '';
while (i < src.length) {
  const c = src[i];
  if (c === '/' && src[i + 1] === '*') {
    const end = src.indexOf('*/', i + 2);
    i = end === -1 ? src.length : end + 2;
    if (depth === 0 && bodyStart === -1) selStart = i;
    continue;
  }
  if (c === '{') {
    if (depth === 0) {
      header = src.slice(selStart, i);
      bodyStart = i + 1;
      if (header.trim().startsWith('@')) {
        // 跳过整个 at-rule（配平大括号）
        let d = 1;
        let j = bodyStart;
        while (j < src.length && d > 0) {
          if (src[j] === '{') d += 1;
          else if (src[j] === '}') d -= 1;
          j += 1;
        }
        i = j;
        selStart = i;
        bodyStart = -1;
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
      blocks.push({ sel: header, body: src.slice(bodyStart, i) });
      i += 1;
      selStart = i;
      bodyStart = -1;
      continue;
    }
    i += 1;
    continue;
  }
  i += 1;
}

function classTokens(selPart) {
  return [...selPart.matchAll(/\.([A-Za-z0-9_-]+)/gu)].map((m) => m[1]);
}

function keep(sel) {
  const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((p) => {
    const toks = classTokens(p);
    if (toks.length === 0) return false; // 纯标签/伪类选择器（body 等）不要
    return toks.every((t) => ALLOWED.has(t));
  });
}

function scope(sel) {
  return sel
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => `.lb ${s}`)
    .join(',\n');
}

let out = `/* 由 build-lb-css.mjs 自动生成 —— 来源：LocalBase/src/renderer/src/styles.css（原样抽取，仅加 .lb 作用域）
   用途：让 LosslessCut 的顶栏 / 标签 / 侧栏 / 菜单与 LocalBase（Obsidian 1.14.4 实测）完全一致。
   重生成：node _tools/build-lb-css.mjs
   注意：不要手改本文件；改规则请改源，或在 custom/lb-overrides.css 里覆盖。 */

`;
let count = 0;
for (const b of blocks) {
  if (!keep(b.sel)) continue;
  out += `${scope(b.sel)} {${b.body}}\n\n`;
  count += 1;
}
fs.writeFileSync(OUT, out, 'utf8');
console.log(`blocks=${blocks.length} kept=${count} bytes=${out.length}`);
