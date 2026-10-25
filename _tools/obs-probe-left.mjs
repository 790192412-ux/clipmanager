// 取 Obsidian 左栏真值（ribbon / nav-header / 文件树 / 库底栏 / 库菜单）
// 做法同「本地文档&表格工具搭建」项目：用调试端口启动 Obsidian，读 computed style + rect
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

// 本机 node 是 Electron 内置的，遇到 .asar 路径会被 asar 拦截层劫持 → 关掉
process.noAsar = true;

const ROOT = path.join(os.tmpdir(), 'obs-probe-left');
const profile = path.join(ROOT, 'profile');
const vault = path.join(ROOT, 'vault');
const OUT = 'E:/02.Areas/AI-Tools/ClipManager-dev/_obs-left.json';
const LOG = 'E:/02.Areas/AI-Tools/ClipManager-dev/_obs-probe.log';
const log = (m) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`); } catch { /* ignore */ } };
fs.writeFileSync(LOG, '');
process.on('uncaughtException', (e) => { log('UNCAUGHT ' + (e && e.stack ? e.stack : e)); process.exit(1); });
process.on('unhandledRejection', (e) => { log('UNHANDLED ' + (e && e.stack ? e.stack : e)); process.exit(1); });

// 造一个有小目录结构的 vault
fs.mkdirSync(path.join(vault, '素材'), { recursive: true });
fs.mkdirSync(path.join(vault, '素材', '2026-09'), { recursive: true });
for (const f of ['笔记A.md', '笔记B.md', path.join('素材', '素材1.md'), path.join('素材', '素材2.md'), path.join('素材', '2026-09', '深一层.md')]) {
  fs.writeFileSync(path.join(vault, f), '# x\n');
}
// 让它直接打开这个 vault（写 profile 的 obsidian.json，与开箱后的结构一致）
fs.mkdirSync(profile, { recursive: true });
const vaultId = Math.random().toString(16).slice(2, 18);
fs.writeFileSync(path.join(profile, 'obsidian.json'), JSON.stringify({
  vaults: { [vaultId]: { path: vault.replace(/\\/gu, '/'), ts: Date.now(), open: true } },
}), 'utf8');
const SRC = path.join(os.homedir(), 'AppData', 'Roaming', 'obsidian', 'obsidian-1.14.4.asar');
if (!fs.existsSync(path.join(profile, 'obsidian-1.14.4.asar')) && fs.existsSync(SRC)) fs.copyFileSync(SRC, path.join(profile, 'obsidian-1.14.4.asar'));

const PORT = 9261;
log('launch');
const child = spawn('D:\\Program Files\\Obsidian\\Obsidian.exe', [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, vault], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let page = null;
for (let i = 0; i < 90 && !page; i += 1) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    page = list.filter((t) => t.type === 'page' && (t.url || '').includes('obsidian.md'))[0];
  } catch { /* 还没起来 */ }
  if (!page) await sleep(500);
}
if (!page) { child.kill(); fs.writeFileSync(OUT, JSON.stringify({ error: 'CDP 连不上' }, null, 2)); log('CDP_FAIL'); process.exit(1); }
log('page ' + page.url);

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

const MEASURE = `(() => {
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.x.toFixed(1), y: +r.y.toFixed(1) }; };
  const S = (el, props) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const p of props) o[p] = cs.getPropertyValue(p); return o; };
  const BOX = ['display','padding','margin','gap','background-color','border-radius','border','border-right','border-top','border-bottom','color','font-size','font-weight','line-height','align-items','justify-content','flex-direction','opacity','height','width'];

  const ribbon = document.querySelector('.workspace-ribbon.mod-left');
  const ribbonBtn = document.querySelector('.workspace-ribbon .side-dock-actions .clickable-icon')
    || document.querySelector('.workspace-ribbon .clickable-icon');
  const ribbonSvg = ribbonBtn?.querySelector('svg');

  const navHeader = document.querySelector('.mod-left-split .nav-header');
  const navBtns = document.querySelector('.mod-left-split .nav-buttons-container');
  const navBtn = navBtns?.querySelector('.clickable-icon');
  const navBtnSvg = navBtn?.querySelector('svg');

  const files = document.querySelector('.nav-files-container');
  const fileTitle = document.querySelector('.nav-file-title');
  const folderTitle = document.querySelector('.nav-folder-title');
  const children = document.querySelector('.tree-item-children');
  const flair = document.querySelector('.tree-item-flair');

  const vp = document.querySelector('.workspace-sidedock-vault-profile');
  const sw = document.querySelector('.workspace-drawer-vault-switcher');
  const nm = document.querySelector('.workspace-drawer-vault-name');
  const swIcon = document.querySelector('.workspace-drawer-vault-switcher-icon');
  const swSvg = swIcon?.querySelector('svg');
  const actions = document.querySelector('.workspace-drawer-vault-actions');

  return {
    ribbon: R(ribbon), ribbonStyle: S(ribbon, BOX),
    ribbonBtn: R(ribbonBtn), ribbonBtnStyle: S(ribbonBtn, BOX),
    ribbonSvg: R(ribbonSvg), ribbonSvgStyle: S(ribbonSvg, ['width','height','stroke-width']),
    navHeader: R(navHeader), navHeaderStyle: S(navHeader, BOX),
    navBtns: R(navBtns), navBtnsStyle: S(navBtns, BOX),
    navBtn: R(navBtn), navBtnStyle: S(navBtn, BOX),
    navBtnSvg: R(navBtnSvg), navBtnSvgStyle: S(navBtnSvg, ['width','height','stroke-width']),
    files: R(files), filesStyle: S(files, BOX),
    fileTitle: R(fileTitle), fileTitleStyle: S(fileTitle, BOX),
    folderTitle: R(folderTitle), folderTitleStyle: S(folderTitle, BOX),
    children: R(children), childrenStyle: S(children, ['margin','padding','border-left','border-inline-start','border-left-width','border-left-color']),
    flair: S(flair, ['font-size','color']),
    vp: R(vp), vpStyle: S(vp, BOX),
    switcher: R(sw), switcherStyle: S(sw, BOX),
    name: S(nm, ['font-size','font-weight','color']),
    swIconSvg: R(swSvg), swIconSvgStyle: S(swSvg, ['width','height','stroke-width','color']),
    actions: R(actions), actionsStyle: S(actions, ['gap','display','padding'])
  };
})()`;

try {
  for (let i = 0; i < 90; i += 1) {
    if (await ev('!!(window.app && app.workspace && app.workspace.layoutReady)')) break;
    await sleep(500);
  }
  await sleep(1500);
  // 新 vault 可能弹「信任作者」确认框，点主按钮
  await ev(`(() => {
    const btn = [...document.querySelectorAll('.modal button, .modal-container button')].find((b) => /信任|Trust|打开|Open/i.test(b.textContent || ''));
    if (btn) { btn.click(); return 'trust-clicked'; }
    return 'no-dialog';
  })()`);
  await sleep(1200);

  const base = await ev(MEASURE);
  log('base measured ' + JSON.stringify(base && base.EX ? base : 'ok'));

  // 打开库菜单（点左下库行），再量菜单
  await ev(`(() => {
    const el = document.querySelector('.workspace-drawer-vault-switcher');
    if (!el) return 'no-switcher';
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: el.getBoundingClientRect().x + 5, clientY: el.getBoundingClientRect().y + 5 }));
    return 'clicked';
  })()`);
  await sleep(600);
  log('menu opening');

  const menu = await ev(`(() => {
    const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.x.toFixed(1), y: +r.y.toFixed(1) }; };
    const S = (el, props) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const p of props) o[p] = cs.getPropertyValue(p); return o; };
    const BOX = ['display','padding','margin','gap','background-color','border-radius','border','box-shadow','font-size','color','min-width','flex-direction','align-items','line-height'];
    const m = document.querySelector('.menu');
    if (!m) return { found: false };
    const scroll = m.querySelector('.menu-scroll');
    const items = [...m.querySelectorAll('.menu-item')].slice(0, 4);
    return {
      found: true,
      html: m.outerHTML.slice(0, 3000),
      menu: R(m), menuStyle: S(m, BOX),
      scroll: R(scroll), scrollStyle: S(scroll, BOX),
      item: R(items[0]), itemStyle: S(items[0], BOX),
      itemStyles: items.map((el) => ({ text: el.textContent, box: R(el), style: S(el, BOX) })),
      separator: S(m.querySelector('.menu-separator'), ['height','margin','border-bottom','border-top'])
    };
  })()`);

  fs.writeFileSync(OUT, JSON.stringify({ base, menu }, null, 2), 'utf8');
  log('written');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (shot.result?.data) fs.writeFileSync('E:/02.Areas/AI-Tools/ClipManager-dev/_obs-left.png', Buffer.from(shot.result.data, 'base64'));
} finally {
  try { ws.close(); } catch { /* ignore */ }
  child.kill();
}
