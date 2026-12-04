import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const port = process.argv[2] || '9445';
const root = 'C:\\Users\\EDY\\Desktop\\sk基本操作\\device-tools\\navigation-concepts';
const urlFor = (name) => pathToFileURL(`${root}\\${name}`).href;
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let nextId = 1;
const pending = new Map();
const errors = [];
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) reject(new Error(message.error.message));
  else resolve(message.result);
});
function call(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
async function waitFor(expression, attempts = 100) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try { if (await evaluate(expression)) return; } catch (_) {}
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(`Timed out: ${expression}`);
}
async function navigate(name, ready) {
  await call('Page.navigate', { url: urlFor(name) });
  await waitFor(`document.readyState === 'complete' && (${ready})`);
}
async function metrics(width, height) {
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
}
const results = [];
try {
  await call('Page.enable');
  await call('Runtime.enable');
  await metrics(1440, 1000);
  await navigate('drawer.html', `document.querySelectorAll('.module-row').length === 10`);
  results.push(['drawer rows', await evaluate(`document.querySelectorAll('.module-row').length`)]);
  const screenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(`${root}\\concepts-preview.png`, Buffer.from(screenshot.data, 'base64'));
  await evaluate(`document.querySelector('[data-open-id="eims-settings"]').click()`);
  assert.equal(await evaluate(`document.querySelector('.drawer-panel').hidden`), false);
  assert.equal(await evaluate(`document.querySelector('.guide-current h3').textContent`), '确认 EIMS 区块');
  await evaluate(`[...document.querySelectorAll('.guide-actions button')].at(-1).click()`);
  assert.equal(await evaluate(`document.querySelector('.guide-current h3').textContent`), '选择 EIMS');
  await evaluate(`document.querySelector('.back-link').click()`);
  await evaluate(`(() => { const q = document.querySelector('#module-search-drawer'); q.value = '锁卡'; q.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  assert.equal(await evaluate(`document.querySelectorAll('.module-row').length`), 2);
  assert.equal(await evaluate(`document.querySelector('[data-nav-pin]').getAttribute('aria-pressed')`), 'true');
  await evaluate(`document.querySelector('[data-nav-pin]').click()`);
  assert.equal(await evaluate(`document.querySelector('[data-nav-pin]').getAttribute('aria-pressed')`), 'false');
  await evaluate(`document.querySelector('[data-nav-pin]').click()`);
  assert.equal(await evaluate(`document.querySelector('[data-nav-pin]').getAttribute('aria-pressed')`), 'true');
  assert.equal(await evaluate(`localStorage.getItem('skyline.prototype.navigation-pinned')`), 'true');
  await evaluate(`document.querySelector('[data-open-id="call-count"]').click()`);
  assert.equal(await evaluate(`document.querySelector('.drawer-panel').hidden`), false);
  assert.equal(await evaluate(`document.querySelector('.search-box input').value`), '锁卡');
  await evaluate(`document.querySelector('[data-open-id="talk-numbers"]').click()`);
  assert.equal(await evaluate(`document.querySelector('.guide-summary h2').textContent`), '通话次数限制指导');
  assert.equal(await evaluate(`document.querySelector('.drawer-panel').hidden`), false);
  await evaluate(`document.querySelector('[data-nav-pin]').click()`);
  assert.equal(await evaluate(`document.querySelector('.drawer-panel').hidden`), true);
  results.push(['pinned drawer continuous switching', 'passed']);
  results.push(['drawer interactions', 'passed']);

  await navigate('inspector.html', `document.querySelectorAll('.module-row').length === 10 && document.querySelector('.shared-preview')`);
  await evaluate(`document.querySelector('[data-row-id="sms-control"]').dispatchEvent(new MouseEvent('mouseenter'))`);
  assert.equal(await evaluate(`document.querySelector('.shared-preview h2').textContent`), 'SMS 控制');
  await evaluate(`document.querySelector('[data-open-id="eims-settings"]').click()`);
  assert.equal(await evaluate(`document.querySelector('.inspector-panel').hidden`), true);
  assert.equal(await evaluate(`document.querySelector('.context-panel .guide-current h3').textContent`), '确认 EIMS 区块');
  await evaluate(`document.querySelector('.back-link').click()`);
  await evaluate(`document.querySelector('[data-open-id="docs-center"]').click()`);
  assert.equal(await evaluate(`document.querySelector('.shared-preview .doc-paper h3').textContent`), '设备文档中心');
  results.push(['inspector interactions', 'passed']);

  await navigate('dual.html', `document.querySelectorAll('.module-row').length === 10 && document.querySelector('[data-ui-mode]')`);
  await evaluate(`(() => { const q = document.querySelector('.search-box input'); q.value = '注册'; q.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await evaluate(`document.querySelector('[data-open-id="eims-settings"]').click()`);
  await evaluate(`[...document.querySelectorAll('.guide-actions button')].at(-1).click()`);
  const initialDualMode = await evaluate(`document.querySelector('.demo-stage').dataset.concept`);
  const nextDualMode = initialDualMode === 'drawer' ? 'inspector' : 'drawer';
  await evaluate(`document.querySelector('[data-ui-mode="${nextDualMode}"]').click()`);
  assert.equal(await evaluate(`document.querySelector('.demo-stage').dataset.concept`), nextDualMode);
  assert.equal(await evaluate(`document.querySelector('.guide-current h3').textContent`), '选择 EIMS');
  assert.equal(await evaluate(`document.querySelector('.search-box input').value`), '注册');
  assert.equal(await evaluate(`document.querySelector('[data-ui-mode="${nextDualMode}"]').getAttribute('aria-pressed')`), 'true');
  await call('Page.reload', { ignoreCache: true });
  await waitFor(`document.readyState === 'complete' && document.querySelectorAll('.module-row').length === 10`);
  assert.equal(await evaluate(`document.querySelector('.demo-stage').dataset.concept`), nextDualMode);
  results.push(['dual layout switch, state and persistence', 'passed']);

  await navigate('native-menu.html', `document.querySelectorAll('.native-mark').length === 9 && document.querySelector('.native-context')`);
  assert.equal(await evaluate(`document.querySelectorAll('.module-row').length`), 0);
  await evaluate(`document.querySelector('[data-mark-id="call-count"]').dispatchEvent(new MouseEvent('mouseenter'))`);
  assert.equal(await evaluate(`document.querySelector('.native-context h2').textContent`), '呼叫次数限制');
  await evaluate(`document.querySelector('[data-menu-id="eims-settings"]').click()`);
  assert.equal(await evaluate(`document.querySelector('.native-context .guide-current h3').textContent`), '确认 EIMS 区块');
  await evaluate(`document.querySelector('.fab-demo').click()`);
  assert.equal(await evaluate(`document.querySelector('.quick-menu').hidden`), false);
  results.push(['native interactions', 'passed']);

  for (const name of ['index.html', 'dual.html', 'drawer.html', 'inspector.html', 'native-menu.html']) {
    await metrics(400, 844);
    await navigate(name, name === 'index.html' ? `document.querySelectorAll('.concept-entry').length === 3` : `document.querySelector('.demo-stage')`);
    const overflow = await evaluate(`document.documentElement.scrollWidth > window.innerWidth`);
    assert.equal(overflow, false, `${name} has horizontal overflow`);
  }
  results.push(['400px layouts', 'passed']);
  assert.deepEqual(errors, []);
  results.push(['browser exceptions', 'none']);
  console.log(JSON.stringify(results, null, 2));
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
}
