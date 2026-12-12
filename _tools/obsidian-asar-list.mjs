// 读 Obsidian 安装目录里的 asar，列出内部文件（只读，不改任何东西）
import fs from 'node:fs';

import { OBSIDIAN_ASAR } from './_paths.mjs';

const ASAR = process.argv[2] ?? OBSIDIAN_ASAR;

const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const headerSize = head.readUInt32LE(4);
const headerBuf = Buffer.alloc(headerSize);
fs.readSync(fd, headerBuf, 0, headerSize, 8);
const raw = headerBuf.toString('utf8').replace(/\0+$/u, '');
const index = JSON.parse(raw);
fs.closeSync(fd);

const out = [];
function walk(node, prefix) {
  for (const [name, v] of Object.entries(node.files ?? {})) {
    const p = `${prefix}${name}`;
    if (v.files) walk(v, `${p}/`);
    else out.push({ p, size: v.size, offset: Number(v.offset) });
  }
}
walk(index, '');

console.log(`files=${out.length} headerSize=${headerSize}`);
for (const f of out.filter((f) => /\.(css|json)$/iu.test(f.p)).slice(0, 40)) console.log(`${f.p}\t${f.size}`);
