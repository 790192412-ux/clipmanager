// 通用 CDP 求值：node _tools/lc-cdp.mjs "<js expression>"
// 需要开发版带 REMOTE_DEBUGGING_PORT=9222 启动（见 07 协作规则）
import process from 'node:process';

const PORT = process.env.CDP_PORT ?? 9222;
const expression = process.argv.slice(2).join(' ');
if (expression === '') {
  console.error('usage: node _tools/lc-cdp.mjs "<js expression>"');
  process.exit(1);
}

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((target) => target.type === 'page' && /LosslessCut|ClipManager|localhost:3001|127\.0\.0\.1:3001/u.test(`${target.title} ${target.url}`));
if (!page) {
  console.error('CDP page not found');
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => { ws.onopen = resolve; });
let id = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id != null && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
};
const send = (method, params) => {
  const currentId = ++id;
  ws.send(JSON.stringify({ id: currentId, method, params }));
  return new Promise((resolve) => pending.set(currentId, resolve));
};

const response = await send('Runtime.evaluate', {
  expression,
  returnByValue: true,
  awaitPromise: true,
  timeout: 30_000,
});
ws.close();

if (response.result?.exceptionDetails) {
  console.error(JSON.stringify(response.result.exceptionDetails, null, 2));
  process.exit(1);
}
const value = response.result?.result?.value;
console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
