// 统计 renderer 内联样式里的字号 / 间距取值分布（用于评估 P2 令牌工作量）
import { readdir, readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const root = 'src/renderer/src';
async function walk(dir, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (['.tsx', '.ts', '.css'].includes(extname(e.name))) out.push(p);
  }
  return out;
}

const files = await walk(root);
const fonts = new Map();
const gaps = new Map();
const radius = new Map();

for (const f of files) {
  const s = await readFile(f, 'utf8');
  for (const m of s.matchAll(/fontSize:\s*['"]([^'"]+)['"]/g)) fonts.set(m[1], (fonts.get(m[1]) ?? 0) + 1);
  for (const m of s.matchAll(/(?:margin|padding|gap)[A-Za-z]*:\s*['"]?(-?[\d.]+em)/g)) gaps.set(m[1], (gaps.get(m[1]) ?? 0) + 1);
  for (const m of s.matchAll(/borderRadius:\s*['"]?([\d.]+(?:em|px))/g)) radius.set(m[1], (radius.get(m[1]) ?? 0) + 1);
}

const top = (map, n = 12) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k}×${v}`).join('  ');

console.log(`扫描文件 ${files.length} 个`);
console.log(`字号取值 ${fonts.size} 种: ${top(fonts)}`);
console.log(`间距(em) ${gaps.size} 种: ${top(gaps)}`);
console.log(`圆角 ${radius.size} 种: ${top(radius)}`);
