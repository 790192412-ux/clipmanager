// 第二轮取真值：视图切换图标 / 目录导轨 / 库菜单
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

process.noAsar = true;

const ROOT = path.join(os.tmpdir(), 'obs-probe-left');
const profile = path.join(ROOT, 'profile');
const vault = path.join(ROOT, 'vault');
const OUT = 'E:/02.Areas/AI-Tools/LosslessCut-dev/_obs-menu.json';
const LOG = 'E:/02.Areas/AI-Tools/LosslessCut-dev/_obs-probe2.log';
const log = (m) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`); } catch { /* ignore */ } };
fs.writeFileSync(LOG, '');

const PORT = 9262;
const child = spawn('D:\\Program Files\\Obsidian\\Obsidian.exe', [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let page = null;
for (let i = 0; i < 90 && !page; i += 1) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    page = list.filter((t) => t.type === 'page' && (t.url || '').includes('obsidian.md'))[0];
  } catch { /* wait */ }
  if (!page) await sleep(500);
}
if (!page) { child.kill(); fs.writeFileSync(OUT, '{"error":"no cdp"}'); process.exit(1); }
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

try {
  for (let i = 0; i < 90; i += 1) {
    if (await ev('!!(window.app && app.workspace && app.workspace.layoutReady)')) break;
    await sleep(500);
  }
  await sleep(2000);

  // 1) 视图切换（左侧顶栏那三颗）图标
  const tabs = await ev(`(() => {
    const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
    const S = (el, p) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const k of p) o[k] = cs.getPropertyValue(k); return o; };
    const hdr = document.querySelector('.mod-left-split .workspace-tab-header');
    const inner = hdr?.querySelector('.workspace-tab-header-inner');
    const svg = hdr?.querySelector('svg');
    return { hdr: R(hdr), hdrStyle: S(hdr, ['padding','margin','height','border-radius']),
             inner: R(inner), innerStyle: S(inner, ['padding','gap','border-radius','height']),
             svg: R(svg), svgStyle: S(svg, ['width','height','stroke-width']),
             cls: hdr ? hdr.className : null };
  })()`);
  log('tabs ' + JSON.stringify(tabs));

  // 2) 展开第一个文件夹 → 量导轨
  const tree = await ev(`(async () => {
    const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.x.toFixed(1) }; };
    const S = (el, p) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const k of p) o[k] = cs.getPropertyValue(k); return o; };
    const folder = document.querySelector('.nav-folder-title');
    if (folder && folder.classList.contains('is-collapsed')) folder.click();
    await new Promise((r) => setTimeout(r, 500));
    const children = document.querySelector('.tree-item-children');
    const innerFolder = document.querySelector('.tree-item-children .nav-folder-title, .tree-item-children .nav-file-title');
    return {
      children: R(children),
      childrenStyle: S(children, ['margin','padding','border-left','border-inline-start','border-left-width','border-left-color']),
      inner: R(innerFolder),
      innerStyle: S(innerFolder, ['padding','border-radius']),
      innerText: innerFolder?.textContent
    };
  })()`);
  log('tree ' + JSON.stringify(tree));

  // 3) 打开库菜单
  const clickRes = await ev(`(async () => {
    const el = document.querySelector('.workspace-drawer-vault-switcher');
    if (!el) return 'no-switcher';
    const r = el.getBoundingClientRect();
    const opts = { bubbles: true, cancelable: true, clientX: r.x + 10, clientY: r.y + 10, view: window };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.dispatchEvent(new MouseEvent('click', opts));
    await new Promise((r2) => setTimeout(r2, 700));
    return document.querySelector('.menu') ? 'menu-ok' : 'no-menu';
  })()`);
  log('click ' + JSON.stringify(clickRes));

  const menu = await ev(`(() => {
    const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.x.toFixed(1), y: +r.y.toFixed(1) }; };
    const S = (el, p) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const k of p) o[k] = cs.getPropertyValue(k); return o; };
    const BOX = ['display','padding','margin','gap','background-color','border-radius','border','box-shadow','font-size','color','min-width','max-width','flex-direction','align-items','line-height'];
    const menus = [...document.querySelectorAll('.menu')];
    const m = menus.find((x) => x.getBoundingClientRect().height > 40);
    if (!m) return { found: false, count: menus.length };
    const scroll = m.querySelector('.menu-scroll') || m;
    const items = [...m.querySelectorAll('.menu-item')];
    return {
      found: true,
      html: m.outerHTML.slice(0, 4000),
      menu: R(m), menuStyle: S(m, BOX),
      scroll: R(scroll), scrollStyle: S(scroll, BOX),
      items: items.slice(0, 5).map((el) => ({ text: (el.textContent || '').slice(0, 24), box: R(el), style: S(el, BOX) })),
      sep: S(m.querySelector('.menu-separator'), ['height','margin','border-bottom'])
    };
  })()`);
  log('menu ' + (menu && menu.found ? 'found' : 'none'));

  fs.writeFileSync(OUT, JSON.stringify({ tabs, tree, menu }, null, 2), 'utf8');
} catch (e) {
  log('ERR ' + (e && e.stack ? e.stack : e));
  fs.writeFileSync(OUT, JSON.stringify({ error: String(e) }, null, 2), 'utf8');
} finally {
  try { ws.close(); } catch { /* ignore */ }
  child.kill();
}
