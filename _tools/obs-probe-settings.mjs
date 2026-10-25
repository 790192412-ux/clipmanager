// 取 Obsidian 设置页真值（.modal.mod-settings / 左侧导航 / .setting-group / .setting-item / 控件）
// 做法同 obs-probe-left.mjs：调试端口启动 Obsidian，读 computed style + rect
// 注意：Obsidian 1.14.4 的设置默认开在独立窗口（popout），因此要连第二个 CDP target
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

process.noAsar = true;

const ROOT = path.join(os.tmpdir(), 'obs-probe-left');
const profile = path.join(ROOT, 'profile');
const vault = path.join(ROOT, 'vault');
const OUT = 'E:/02.Areas/AI-Tools/ClipManager-dev/_obs-settings.json';
const SHOT = 'E:/02.Areas/AI-Tools/ClipManager-dev/_obs-settings.png';
const LOG = 'E:/02.Areas/AI-Tools/ClipManager-dev/_obs-settings.log';
const log = (m) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`); } catch { /* ignore */ } };
fs.writeFileSync(LOG, '');
process.on('uncaughtException', (e) => { log('UNCAUGHT ' + (e && e.stack ? e.stack : e)); process.exit(1); });
process.on('unhandledRejection', (e) => { log('UNHANDLED ' + (e && e.stack ? e.stack : e)); process.exit(1); });

fs.mkdirSync(path.join(vault, '素材'), { recursive: true });
for (const f of ['笔记A.md', '笔记B.md', path.join('素材', '素材1.md')]) {
  fs.writeFileSync(path.join(vault, f), '# x\n');
}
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

const connect = async (wsUrl) => {
  const ws = new WebSocket(wsUrl);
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
  return { ws, send, ev };
};

const { ws, send, ev } = await connect(page.webSocketDebuggerUrl);

const MEASURE = `(() => {
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.x.toFixed(1), y: +r.y.toFixed(1) }; };
  const S = (el, props) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const p of props) o[p] = cs.getPropertyValue(p); return o; };
  const BOX = ['display','position','padding','margin','gap','background-color','border-radius','border','border-bottom','border-top','border-left','border-right','box-shadow','color','font-size','font-weight','line-height','align-items','justify-content','flex-direction','flex-grow','opacity','height','width','max-width','min-width','overflow','overflow-y','text-align','cursor','top','right','bottom','left','z-index','inset'];
  const q = (s) => document.querySelector(s);
  const qa = (s) => [...document.querySelectorAll(s)];

  const modal = q('.modal.mod-settings') || q('.modal-container .modal');
  const contentContainer = q('.vertical-tab-content-container') || q('.vertical-tab-content');
  const content = q('.vertical-tab-content');
  const header = q('.vertical-tab-header');
  const headerGroup = q('.vertical-tab-header-group');
  const groupTitle = q('.vertical-tab-header-group-title');
  const navItems = qa('.vertical-tab-nav-item');
  const navSelected = q('.vertical-tab-nav-item.is-active');
  const settings = qa('.vertical-tab-content .setting-item');
  const plain = settings.filter((el) => !el.classList.contains('setting-item-heading'));
  const heading = settings.find((el) => el.classList.contains('setting-item-heading'));
  const item = plain[0] || settings[0];
  const item2 = plain[1];
  const info = item?.querySelector('.setting-item-info');
  const name = item?.querySelector('.setting-item-name');
  const headingName = heading?.querySelector('.setting-item-name');
  const desc = item?.querySelector('.setting-item-description');
  const control = item?.querySelector('.setting-item-control');
  const checkbox = q('.vertical-tab-content .checkbox-container');
  const dropdown = q('.vertical-tab-content select.dropdown');
  const range = q('.vertical-tab-content input[type=range]');
  const group = q('.vertical-tab-content .setting-group');
  const settingItems = q('.vertical-tab-content .setting-items');
  const settingButton = q('.vertical-tab-content .setting-item-control button');
  const headerGroupItems = q('.vertical-tab-header-group-items');
  const searchContainer = q('.setting-search-container');
  const searchInputContainer = q('.setting-search-container .search-input-container');
  const searchInput = q('.setting-search-container input');
  const navIcon = navItems[0]?.querySelector('.vertical-tab-nav-item-icon svg');
  const item2Before = item2 ? getComputedStyle(item2, '::before') : null;
  const headingBefore = heading ? getComputedStyle(heading, '::before') : null;

  return {
    rects: {
      modal: R(modal), header: R(header), headerGroup: R(headerGroup), headerGroupItems: R(headerGroupItems),
      groupTitle: R(groupTitle), navItem: R(navItems[0]), navSelected: R(navSelected), navIcon: R(navIcon),
      contentContainer: R(contentContainer), content: R(content), group: R(group), settingItems: R(settingItems), settingButton: R(settingButton),
      item: R(item), item2: R(item2), heading: R(heading), info: R(info), control: R(control),
      checkbox: R(checkbox), dropdown: R(dropdown), range: R(range),
      searchContainer: R(searchContainer), searchInput: R(searchInput),
    },
    styles: {
      modal: S(modal, BOX), header: S(header, BOX), headerGroup: S(headerGroup, BOX), headerGroupItems: S(headerGroupItems, BOX),
      groupTitle: S(groupTitle, BOX), navItem: S(navItems[0], BOX), navSelected: S(navSelected, BOX),
      navIcon: S(navIcon, ['width','height','stroke-width','color','opacity']),
      contentContainer: S(contentContainer, BOX), content: S(content, BOX), group: S(group, BOX), settingItems: S(settingItems, BOX), settingButton: S(settingButton, BOX),
      item: S(item, BOX), item2: S(item2, BOX), heading: S(heading, BOX), info: S(info, BOX), name: S(name, BOX),
      headingName: S(headingName, BOX), desc: S(desc, BOX), control: S(control, BOX),
      checkbox: S(checkbox, BOX), dropdown: S(dropdown, BOX), range: S(range, BOX),
      searchContainer: S(searchContainer, BOX), searchInputContainer: S(searchInputContainer, BOX), searchInput: S(searchInput, BOX),
      item2Before: item2Before ? { content: item2Before.content, position: item2Before.position, top: item2Before.top, bottom: item2Before.bottom, left: item2Before.left, right: item2Before.right, height: item2Before.height, 'border-top': item2Before.borderTop } : null,
      headingBefore: headingBefore ? { content: headingBefore.content, display: headingBefore.display } : null,
    },
    text: {
      navTabs: navItems.map((el) => el.textContent.trim()).slice(0, 30),
      itemNames: settings.map((el) => (el.querySelector('.setting-item-name')?.textContent || el.textContent).trim().slice(0, 80)).slice(0, 30),
    },
    counts: { settings: settings.length, groups: qa('.vertical-tab-content .setting-group').length, navItems: navItems.length },
    html: {
      modal: modal?.outerHTML.slice(0, 3500),
      group: group?.outerHTML.slice(0, 2000),
      item: item?.outerHTML.slice(0, 1500),
      heading: heading?.outerHTML.slice(0, 1000),
    },
  };
})()`;

try {
  for (let i = 0; i < 90; i += 1) {
    if (await ev('!!(window.app && app.workspace && app.workspace.layoutReady)')) break;
    await sleep(500);
  }
  await sleep(1500);
  await ev(`(() => {
    const btn = [...document.querySelectorAll('.modal button, .modal-container button')].find((b) => /信任|Trust|打开|Open/i.test(b.textContent || ''));
    if (btn) { btn.click(); return 'trust-clicked'; }
    return 'no-dialog';
  })()`);
  await sleep(1200);

  const opened = await ev(`(async () => {
    if (!window.app || !app.setting) return 'no-app-setting';
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    app.setting.open();
    await sleep(1000);
    return { modalCount: document.querySelectorAll('.modal-container').length, isOpen: !!app.setting.isOpen };
  })()`);
  log('open ' + JSON.stringify(opened));
  await sleep(800);

  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  log('targets ' + JSON.stringify(list.map((t) => ({ type: t.type, title: t.title, url: t.url }))));
  const settingsTarget = list.find((t) => t.type === 'page' && /^Settings/.test(t.title || ''));
  if (!settingsTarget) throw new Error('找不到 Settings 窗口 target');

  const sw = await connect(settingsTarget.webSocketDebuggerUrl);
  await sleep(600);
  const data = await sw.ev(MEASURE);
  data.window = await sw.ev('({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, body: document.body.className })');
  log('measured ' + JSON.stringify(data && data.EX ? data : 'ok'));
  fs.writeFileSync(OUT, JSON.stringify(data, null, 2), 'utf8');
  log('written');

  const shot = await sw.send('Page.captureScreenshot', { format: 'png' });
  if (shot.result?.data) fs.writeFileSync(SHOT, Buffer.from(shot.result.data, 'base64'));
  try { sw.ws.close(); } catch { /* ignore */ }
} finally {
  try { ws.close(); } catch { /* ignore */ }
  child.kill();
}
