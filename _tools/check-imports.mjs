// 静态一致性检查：本地默认导入是否真有 default 导出；具名导入是否真有该导出
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'E:/02.Areas/AI-Tools/ClipManager-dev/src/renderer/src';
const REPORT = 'E:/02.Areas/AI-Tools/ClipManager-dev/_imports-report.txt';

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/u.test(e.name)) out.push(p);
  }
  return out;
}

function resolveSpec(dir, spec) {
  const base = path.resolve(dir, spec);
  const cands = [`${base}.tsx`, `${base}.ts`, path.join(base, 'index.tsx'), path.join(base, 'index.ts')];
  for (const c of cands) if (fs.existsSync(c)) return c;
  return null;
}

// 这两个是「转发/纯类型」模块（export * from 'node:path'、export type …），静态扫描无法枚举，跳过
const SKIP_TARGET = /[\\/](path|types)\.ts$/u;

const files = walk(ROOT);
const exportsOf = new Map();

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/gu)) names.add(m[1]);
  for (const m of src.matchAll(/export\s+(?:const|let|var|class)\s+(\w+)/gu)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/gu)) {
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/u).pop().trim();
      if (n) names.add(n);
    }
  }
  exportsOf.set(path.resolve(f), { names, hasDefault: /export\s+default/u.test(src), open: /export\s+\*\s+from/u.test(src) });
}

const problems = [];

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const rel = path.relative(ROOT, f);

  // import X from './y'  /  import X, { a } from './y'
  for (const m of src.matchAll(/import\s+([\w$]+)\s*(?:,\s*\{([^}]*)\})?\s*from\s+'(\.[^']+)'/gu)) {
    const [, def, named, spec] = m;
    const target = resolveSpec(path.dirname(f), spec);
    if (!target || !exportsOf.has(target) || SKIP_TARGET.test(target)) continue;
    const ex = exportsOf.get(target);
    if (def && !ex.hasDefault) problems.push(`${rel}: default '${def}' from '${spec}' — no default export`);
    if (ex.open) continue;
    if (named) {
      for (const part of named.split(',')) {
        const n = part.trim().split(/\s+as\s+/u)[0].trim();
        if (n && !ex.names.has(n)) problems.push(`${rel}: named '${n}' from '${spec}' — missing`);
      }
    }
  }

  // import { a, b } from './y'
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s+'(\.[^']+)'/gu)) {
    const [, named, spec] = m;
    const target = resolveSpec(path.dirname(f), spec);
    if (!target || !exportsOf.has(target) || SKIP_TARGET.test(target)) continue;
    const ex = exportsOf.get(target);
    if (ex.open) continue;
    for (const part of named.split(',')) {
      const n = part.trim().split(/\s+as\s+/u)[0].trim().replace(/^type\s+/u, '');
      if (n && !ex.names.has(n)) problems.push(`${rel}: named '${n}' from '${spec}' — missing`);
    }
  }
}

fs.writeFileSync(REPORT, problems.length ? problems.join('\n') : 'IMPORT CHECK OK', 'utf8');
