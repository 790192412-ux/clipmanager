// CSS 冲突盘点：哪些 lb.css 规则已无人使用 / 与 obsidian-ui.css 重叠
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'E:/02.Areas/AI-Tools/ClipManager-dev/src/renderer/src';
const REPORT = 'E:/02.Areas/AI-Tools/ClipManager-dev/_css-conflicts.txt';

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx|ts)$/u.test(e.name)) files.push(p);
  }
}(ROOT));

const used = new Set();
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/gu)) {
    for (const tok of `${m[1] ?? ''} ${m[2] ?? ''}`.split(/[\s${}'"+?:()[\]]+/u)) {
      if (/^[a-z][\w-]*$/u.test(tok)) used.add(tok);
    }
  }
}

function parseBlocks(file) {
  const src = fs.readFileSync(file, 'utf8');
  const out = [];
  let i = 0; let depth = 0; let selStart = 0; let header = ''; let bodyStart = -1;
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e === -1 ? src.length : e + 2; if (depth === 0) selStart = i; continue; }
    if (c === '{') {
      if (depth === 0) { header = src.slice(selStart, i); bodyStart = i + 1; }
      depth += 1; i += 1; continue;
    }
    if (c === '}') {
      depth -= 1;
      if (depth === 0) { out.push({ sel: header.trim(), body: src.slice(bodyStart, i) }); i += 1; selStart = i; continue; }
      i += 1; continue;
    }
    i += 1;
  }
  return out;
}

const lb = parseBlocks(path.join(ROOT, 'custom/lb.css'));
const obs = parseBlocks(path.join(ROOT, 'custom/obsidian-ui.css'));

const classesOf = (sel) => [...sel.matchAll(/\.([A-Za-z0-9_-]+)/gu)].map((m) => m[1]);
const lastClass = (sel) => {
  const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.map((p) => classesOf(p).filter((c) => c !== 'lb').pop()).filter(Boolean);
};

const dead = [];
for (const b of lb) {
  const targets = lastClass(b.sel);
  if (targets.length === 0) continue;
  if (targets.every((c) => !used.has(c))) dead.push(b.sel.replace(/\s+/gu, ' '));
}

const obsSel = new Set(obs.map((b) => b.sel.replace(/\s+/gu, ' ')));
const overlap = lb.map((b) => b.sel.replace(/\s+/gu, ' ')).filter((s) => obsSel.has(s));

const lines = [];
lines.push(`LB 规则总数: ${lb.length}   OBSIDIAN-UI 规则总数: ${obs.length}`);
lines.push(`JSX 里实际用到的 class: ${used.size}`);
lines.push('');
lines.push(`=== A. lb.css 里「已无人使用」的规则（${dead.length}）===`);
for (const s of [...new Set(dead)]) lines.push(`  ${s}`);
lines.push('');
lines.push(`=== B. 两边同选择器直接覆盖（${overlap.length}）===`);
for (const s of [...new Set(overlap)]) lines.push(`  ${s}`);
lines.push('');
lines.push('=== C. 仍在用的 LocalBase 类（保留）===');
const keep = [...new Set(lb.flatMap((b) => lastClass(b.sel)).filter((c) => used.has(c)))].sort();
lines.push(`  ${keep.join(' ')}`);

fs.writeFileSync(REPORT, lines.join('\n'), 'utf8');
