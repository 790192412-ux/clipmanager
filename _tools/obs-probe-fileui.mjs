// 取 Obsidian 文件管理 UI 真值：文件/文件夹/空白区右键菜单、新建文件夹弹窗、快速切换器
// 用法：node _tools/obs-probe-fileui.mjs（Obsidian 1.14.4，端口 9261，隔离 profile）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

process.noAsar = true;

const ROOT = path.join(os.tmpdir(), 'obs-probe-left');
const profile = path.join(ROOT, 'profile');
const vault = path.join(ROOT, 'vault');
const OUT = 'E:/02.Areas/AI-Tools/LosslessCut-dev/_obs-fileui.json';
const LOG = 'E:/02.Areas/AI-Tools/LosslessCut-dev/_obs-fileui.log';
const shotDir = 'E:/02.Areas/AI-Tools/LosslessCut-dev/_obs-fileui';
const log = (m) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`); } catch { /* ignore */ } };
fs.writeFileSync(LOG, '');
fs.mkdirSync(shotDir, { recursive: true });
process.on('uncaughtException', (e) => { log('UNCAUGHT ' + (e && e.stack ? e.stack : e)); process.exit(1); });
process.on('unhandledRejection', (e) => { log('UNHANDLED ' + (e && e.stack ? e.stack : e)); process.exit(1); });

fs.mkdirSync(path.join(vault, '素材'), { recursive: true });
fs.mkdirSync(path.join(vault, '素材', '2026-09'), { recursive: true });
for (const f of ['笔记A.md', '笔记B.md', path.join('素材', '素材1.md'), path.join('素材', '素材2.md'), path.join('素材', '2026-09', '深一层.md')]) {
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
const screenshot = async (name) => {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (shot.result?.data) fs.writeFileSync(path.join(shotDir, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
};

const R = `const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.x.toFixed(1), y: +r.y.toFixed(1) }; };`;
const S = `const S = (el, props) => { if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const p of props) o[p] = cs.getPropertyValue(p); return o; };`;
const BOX = `const BOX = ['display','position','padding','margin','gap','background-color','border-radius','border','box-shadow','color','font-size','font-weight','line-height','align-items','justify-content','flex-direction','overflow','overflow-y','min-width','max-width','width','height','text-align','cursor','z-index','inset'];`;

const MENU = `(() => {
  ${R}${S}${BOX}
  const m = document.querySelector('.menu');
  if (!m) return { found: false };
  const scroll = m.querySelector('.menu-scroll');
  const items = [...m.querySelectorAll('.menu-item')];
  return {
    found: true,
    rect: R(m), style: S(m, BOX),
    scrollRect: R(scroll), scrollStyle: S(scroll, BOX),
    itemRects: items.slice(0, 6).map((el) => R(el)),
    itemStyles: items.slice(0, 6).map((el) => S(el, BOX)),
    items: items.map((el) => ({ text: el.textContent.trim(), cls: el.className, html: el.outerHTML.slice(0, 500) })),
    html: m.outerHTML.slice(0, 6000),
  };
})()`;

const PROMPT = `(() => {
  ${R}${S}${BOX}
  const modal = document.querySelector('.modal-container .modal') || document.querySelector('.prompt');
  if (!modal) return { found: false, html: document.body.innerHTML.slice(0, 500) };
  const input = modal.querySelector('input, textarea');
  const buttons = [...modal.querySelectorAll('button')];
  const title = modal.querySelector('.modal-title, .prompt-input, h2');
  return {
    found: true,
    rect: R(modal), style: S(modal, BOX),
    cls: modal.className,
    title: title?.textContent?.trim(),
    titleStyle: S(title, BOX),
    inputRect: R(input), inputStyle: S(input, BOX),
    buttonStyles: buttons.map((b) => ({ text: b.textContent.trim(), cls: b.className, rect: R(b), style: S(b, BOX) })),
    html: modal.outerHTML.slice(0, 5000),
  };
})()`;

const QUICK = `(() => {
  ${R}${S}${BOX}
  const prompt = document.querySelector('.prompt');
  if (!prompt) return { found: false };
  const input = prompt.querySelector('input');
  const results = prompt.querySelector('.prompt-results, .suggestion-container');
  const items = [...prompt.querySelectorAll('.suggestion-item')];
  const instructions = prompt.querySelector('.prompt-instructions');
  const instructionItems = [...prompt.querySelectorAll('.prompt-instruction')];
  return {
    found: true,
    rect: R(prompt), style: S(prompt, BOX),
    inputRect: R(input), inputStyle: S(input, BOX),
    resultsRect: R(results), resultsStyle: S(results, BOX),
    instructionsRect: R(instructions), instructionsStyle: S(instructions, BOX),
    instructionItemStyles: instructionItems.slice(0, 5).map((el) => S(el, BOX)),
    itemRects: items.slice(0, 5).map((el) => R(el)),
    itemStyles: items.slice(0, 5).map((el) => S(el, BOX)),
    items: items.slice(0, 8).map((el) => el.textContent.trim()),
    html: prompt.outerHTML.slice(0, 5000),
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

  const data = {};

  data.fileMenu = await ev(`(async () => {
    const el = document.querySelector('.nav-file-title');
    if (!el) return { found: false, reason: 'no file row' };
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + 20, clientY: r.top + 8 }));
    await new Promise((res) => setTimeout(res, 500));
    return ${MENU};
  })()`);
  await screenshot('file-menu');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await sleep(300);

  data.folderMenu = await ev(`(async () => {
    const el = document.querySelector('.nav-folder-title');
    if (!el) return { found: false, reason: 'no folder row' };
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + 20, clientY: r.top + 8 }));
    await new Promise((res) => setTimeout(res, 500));
    return ${MENU};
  })()`);
  await screenshot('folder-menu');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await sleep(300);

  data.rootMenu = await ev(`(async () => {
    const el = document.querySelector('.nav-files-container');
    if (!el) return { found: false, reason: 'no files container' };
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + 30, clientY: r.bottom - 30 }));
    await new Promise((res) => setTimeout(res, 500));
    return ${MENU};
  })()`);
  await screenshot('root-menu');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await sleep(300);

  data.newFolder = await ev(`(async () => {
    const ok = app.commands.executeCommandById('file-explorer:new-folder');
    await new Promise((res) => setTimeout(res, 700));
    return { ok, ...(${PROMPT}) };
  })()`);
  await screenshot('new-folder');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await sleep(400);

  data.emptyAction = await ev(`(() => {
    ${R}${S}${BOX}
    const el = [...document.querySelectorAll('button, .empty-state-action, .clickable-icon')].find((b) => /Go to file|New note/i.test(b.textContent || ''));
    if (!el) return { found: false };
    return { found: true, tag: el.tagName, cls: el.className, text: el.textContent.trim().slice(0, 40), rect: R(el), style: S(el, BOX), html: el.outerHTML.slice(0, 1200) };
  })()`);

  data.quickSwitcher = await ev(`(async () => {
    const ok = app.commands.executeCommandById('switcher:open');
    await new Promise((res) => setTimeout(res, 700));
    const input = document.querySelector('.prompt input');
    if (input) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '笔记');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((res) => setTimeout(res, 500));
    }
    return { ok, ...(${QUICK}) };
  })()`);
  await screenshot('quick-switcher');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);

  fs.writeFileSync(OUT, JSON.stringify(data, null, 2), 'utf8');
  log('written');
} finally {
  try { ws.close(); } catch { /* ignore */ }
  child.kill();
}
