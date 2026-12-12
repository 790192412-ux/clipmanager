// 取 Obsidian「管理仓库」窗口（starter screen）真值：尺寸 / 两栏宽度 / 行高 / 字号 / 按钮
// 做法同 obs-probe-left.mjs：隔离 profile + 调试端口 + Runtime.evaluate
//
// 用法：node _tools/obs-probe-vault.mjs
//   想自定义临时库名（每个只建成临时空 vault，不碰真实库）就设环境变量：
//     PowerShell: $env:OBS_PROBE_VAULTS='库A,库B'; node _tools/obs-probe-vault.mjs
//     bash:       OBS_PROBE_VAULTS='库A,库B' node _tools/obs-probe-vault.mjs
//   不设则用示例值 VaultA,VaultB。Obsidian 不在默认安装位置时用 OBSIDIAN_EXE 指过去。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

import { OBSIDIAN_EXE, probeVaultNames, repoPath } from './_paths.mjs';

process.noAsar = true;

const ROOT = path.join(os.tmpdir(), 'obs-probe-vault');
const profile = path.join(ROOT, 'profile');
const OUT = repoPath('_obs-vault.json');
const LOG = repoPath('_obs-probe-vault.log');
const log = (m) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`); } catch { /* ignore */ } };
fs.writeFileSync(LOG, '');
process.on('uncaughtException', (e) => { log('UNCAUGHT ' + (e && e.stack ? e.stack : e)); process.exit(1); });
process.on('unhandledRejection', (e) => { log('UNHANDLED ' + (e && e.stack ? e.stack : e)); process.exit(1); });

// 多个 vault，都不 open → 启动后停在 starter screen（=「管理仓库」窗口）
// 库名来自 OBS_PROBE_VAULTS（逗号分隔），缺省是示例值 VaultA,VaultB
const vaults = {};
probeVaultNames().forEach((name, i) => {
  const p = path.join(ROOT, 'vaults', name);
  fs.mkdirSync(p, { recursive: true });
  fs.writeFileSync(path.join(p, 'welcome.md'), '# x\n');
  vaults[(i + 1).toString(16).padStart(16, '0')] = { path: p.replace(/\\/gu, '/'), ts: Date.now() };
});
fs.mkdirSync(profile, { recursive: true });
fs.writeFileSync(path.join(profile, 'obsidian.json'), JSON.stringify({ vaults }), 'utf8');
const SRC = path.join(os.homedir(), 'AppData', 'Roaming', 'obsidian', 'obsidian-1.14.4.asar');
if (!fs.existsSync(path.join(profile, 'obsidian-1.14.4.asar')) && fs.existsSync(SRC)) fs.copyFileSync(SRC, path.join(profile, 'obsidian-1.14.4.asar'));

const PORT = 9263;
const child = spawn(OBSIDIAN_EXE, [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let targets = [];
for (let i = 0; i < 90; i += 1) {
  try {
    targets = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).filter((t) => t.type === 'page');
    if (targets.length) break;
  } catch { /* wait */ }
  await sleep(500);
}
if (!targets.length) { child.kill(); fs.writeFileSync(OUT, '{"error":"no cdp"}'); process.exit(1); }
log('targets ' + targets.map((t) => t.url).join(' | '));

const openWs = async (url) => {
  const ws = new WebSocket(url);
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
  return { ws, ev };
};

const dump = `(() => {
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.x.toFixed(1), y: +r.y.toFixed(1) }; };
  const S = (el, p) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const k of p) o[k] = cs.getPropertyValue(k); return o; };
  const BOX = ['display','flex-direction','flex','align-items','justify-content','text-align','padding','margin','gap','background-color','border-radius','border','box-shadow','font-size','font-weight','line-height','color','width','height','max-width','min-width','overflow','box-sizing'];
  const root = document.querySelector('.starter-screen') || document.querySelector('.vault-list') || document.body;
  const out = { found: !!document.querySelector('.starter-screen'), url: location.href, bodyClass: document.body.className, viewport: { w: innerWidth, h: innerHeight }, html: root.outerHTML.slice(0, 6000), nodes: [] };
  const walk = (el, d) => {
    if (d > 5) return;
    if (el.className && typeof el.className === 'string' && el.id !== 'titlebar') {
      out.nodes.push({ d, cls: el.className, tag: el.tagName.toLowerCase(), text: (el.childElementCount ? '' : (el.textContent || '').trim().slice(0, 40)), box: R(el), style: S(el, BOX) });
    }
    for (const c of el.children) walk(c, d + 1);
  };
  walk(root, 0);
  return out;
})()`;

try {
  let result = null;
  for (const t of targets) {
    const { ws, ev } = await openWs(t.webSocketDebuggerUrl);
    try {
      for (let i = 0; i < 60; i += 1) {
        const ready = await ev(`document.readyState === 'complete' && !!document.querySelector('.starter-screen, .vault-list')`);
        if (ready === true) break;
        await sleep(500);
      }
      await sleep(1500);
      const d = await ev(dump);
      if (d && d.found) { result = d; log('starter in ' + t.url); break; }
      log('not starter: ' + t.url + ' => ' + JSON.stringify(d && (d.bodyClass || d.EX || 'nil')).slice(0, 200));
    } finally {
      try { ws.close(); } catch { /* ignore */ }
    }
  }
  if (!result) throw new Error('starter screen not found');
  fs.writeFileSync(OUT, JSON.stringify(result, null, 2), 'utf8');
  log('ok nodes=' + result.nodes.length);
} catch (e) {
  log('ERR ' + (e && e.stack ? e.stack : e));
  fs.writeFileSync(OUT, JSON.stringify({ error: String(e) }, null, 2), 'utf8');
} finally {
  child.kill();
}
