// 补采：starter（管理仓库）右侧 .setting-group 里每一项的真值
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

process.noAsar = true;
const ROOT = path.join(os.tmpdir(), 'obs-probe-vault');
const profile = path.join(ROOT, 'profile');
const OUT = 'E:/02.Areas/AI-Tools/ClipManager-dev/_obs-vault2.json';
const LOG = 'E:/02.Areas/AI-Tools/ClipManager-dev/_obs-probe-vault2.log';
const log = (m) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`); } catch { /* ignore */ } };
fs.writeFileSync(LOG, '');

const PORT = 9264;
const child = spawn('D:\\Program Files\\Obsidian\\Obsidian.exe', [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let page = null;
for (let i = 0; i < 90 && !page; i += 1) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    page = list.filter((t) => t.type === 'page' && (t.url || '').includes('starter'))[0];
  } catch { /* wait */ }
  if (!page) await sleep(500);
}
if (!page) { child.kill(); fs.writeFileSync(OUT, '{"error":"no cdp"}'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const pend = new Map();
ws.onmessage = (d) => { const m = JSON.parse(d.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise((r) => pend.set(mid, r)); };
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, timeout: 30000, awaitPromise: true });
  if (r.result?.exceptionDetails) return { EX: r.result.exceptionDetails.exception?.description };
  return r.result?.result?.value;
};

const dump = `(() => {
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.x.toFixed(1), y: +r.y.toFixed(1) }; };
  const S = (el, p) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const k of p) o[k] = cs.getPropertyValue(k); return o; };
  const T = ['display','flex-direction','align-items','justify-content','padding','margin','gap','background-color','border-radius','border','border-top','font-size','font-weight','line-height','color','width','height','max-width','box-shadow','border-bottom'];
  const g = document.querySelector('.setting-group');
  const items = [...document.querySelectorAll('.setting-item')];
  return {
    groupHtml: g ? g.outerHTML : null,
    items: items.map((el) => ({
      cls: el.className,
      text: (el.textContent || '').trim().slice(0, 60),
      box: R(el),
      style: S(el, T),
      name: el.querySelector('.setting-item-name') ? { text: el.querySelector('.setting-item-name').textContent, box: R(el.querySelector('.setting-item-name')), style: S(el.querySelector('.setting-item-name'), T) } : null,
      desc: el.querySelector('.setting-item-description') ? { text: el.querySelector('.setting-item-description').textContent, box: R(el.querySelector('.setting-item-description')), style: S(el.querySelector('.setting-item-description'), T) } : null,
      btns: [...el.querySelectorAll('button')].map((b) => ({ cls: b.className, text: b.textContent.trim(), box: R(b), style: S(b, T) })),
    })),
  };
})()`;

try {
  for (let i = 0; i < 60; i += 1) {
    if (await ev(`!!document.querySelector('.setting-group')`) === true) break;
    await sleep(500);
  }
  await sleep(1200);
  const d = await ev(dump);
  fs.writeFileSync(OUT, JSON.stringify(d, null, 2), 'utf8');
  log('ok items=' + (d.items ? d.items.length : 0));
} catch (e) {
  log('ERR ' + (e && e.stack ? e.stack : e));
} finally {
  try { ws.close(); } catch { /* ignore */ }
  child.kill();
}
