import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const port = process.argv[2] || '9446';
const project = 'C:\\Users\\EDY\\Desktop\\sk基本操作\\skyline-page-assistant';
const artifacts = 'C:\\Users\\EDY\\Desktop\\sk基本操作\\device-tools';
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let nextId = 1;
const pending = new Map();
const exceptions = [];
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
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
async function metrics(width, height = 1000) {
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await new Promise((resolve) => setTimeout(resolve, 60));
}
async function screenshot(name) {
  const result = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const path = `${artifacts}\\${name}`;
  await writeFile(path, Buffer.from(result.data, 'base64'));
  return path;
}
const shadow = `document.querySelector('#skyline-page-assistant-host').shadowRoot`;

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await metrics(1600);
  for (const file of ['core/docs-data.js', 'core/docs.js', 'core/modules.js', 'content/panel.js']) {
    await evaluate(await readFile(`${project}\\${file}`, 'utf8'));
  }
  await evaluate(`
    globalThis.__layoutPrefs = null;
    globalThis.__layoutOpens = [];
    globalThis.chrome = { runtime: {
      lastError: null,
      getURL(path) { return 'chrome-extension://smoke/' + path; },
      sendMessage(message, callback) {
        if (message.type === 'skyline.ui.get') setTimeout(() => callback({ ok: true, value: globalThis.__layoutPrefs }), 0);
        else if (message.type === 'skyline.ui.set') {
          globalThis.__layoutPrefs = message.value;
          callback({ ok: true, value: message.value });
        } else if (message.type === 'skyline.reboot.get') callback({ ok: true, value: [] });
        else callback({ ok: true, value: null });
      }
    }};
    globalThis.createLayoutPanel = function () {
      const panel = new SkylinePanel({
        onModuleOpen(id) {
          globalThis.__layoutOpens.push(id);
          if (id === 'imei') panel.showImei();
          else if (id === 'etms-registration') panel.showEtms();
          else if (id === 'eims-settings') panel.showEims();
          else panel.showModules(id, SkylineModules.getModule(id));
        },
        onBackModules() { panel.showModules(panel.activeModuleId, SkylineModules.getModule(panel.activeModuleId)); }
      });
      globalThis.smokePanel = panel;
      panel.setModules(SkylineModules.listModules());
      panel.setProfileState('auto', 'voice', 'voice', 'smoke');
      panel.setShell(true);
      panel.setWsVisible(true);
      return panel;
    };
    createLayoutPanel();
  `);
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 20))`);

  const initial = await evaluate(`(() => ({
    layout: smokePanel.uiPrefs.layout,
    pinned: smokePanel.uiPrefs.navPinned,
    pinPressed: ${shadow}.getElementById('nav-pin').getAttribute('aria-pressed'),
    navVisible: !${shadow}.getElementById('navigation-panel').hidden,
    guideVisible: !${shadow}.getElementById('guide-panel').hidden,
    previewVisible: !${shadow}.getElementById('module-preview').hidden,
    rows: ${shadow}.querySelectorAll('[data-module-id]').length,
    maxRowHeight: Math.max(...[...${shadow}.querySelectorAll('.d-row')].map((row) => row.getBoundingClientRect().height)),
    duplicateIds: [...${shadow}.querySelectorAll('[id]')].map((node) => node.id).filter((id, index, ids) => ids.indexOf(id) !== index)
  }))()`);
  assert.deepEqual(initial, {
    layout: 'drawer', pinned: true, pinPressed: 'true', navVisible: true,
    guideVisible: false, previewVisible: true, rows: 10, maxRowHeight: 34, duplicateIds: []
  });

  await evaluate(`(() => {
    const input = ${shadow}.getElementById('module-search');
    input.value = '锁卡';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    ${shadow}.querySelector('[data-module-id="call-count"]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  })()`);
  const preview = await evaluate(`(() => ({
    visibleRows: [...${shadow}.querySelectorAll('[data-module-id]')].filter((row) => row.style.display !== 'none').length,
    panelTitle: ${shadow}.querySelector('#module-preview .ttl').textContent,
    name: ${shadow}.getElementById('preview-name').textContent,
    desc: ${shadow}.getElementById('preview-desc').textContent,
    rules: ${shadow}.querySelectorAll('#preview-help li').length,
    opens: globalThis.__layoutOpens.length
  }))()`);
  assert.deepEqual(preview, {
    visibleRows: 3,
    panelTitle: '功能说明',
    name: '呼叫次数限制',
    desc: '未接通也计数；达到限额会锁卡。',
    rules: 5,
    opens: 0
  });
  const drawerHomeShot = await screenshot('navigation-drawer-home.png');

  await evaluate(`(() => {
    const input = ${shadow}.getElementById('module-search');
    input.value = '注册';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    ${shadow}.querySelector('[data-module-id="eims-settings"] .d-open').click();
  })()`);
  const pinnedGuide = await evaluate(`(() => ({
    navVisible: !${shadow}.getElementById('navigation-panel').hidden,
    homeVisible: !${shadow}.getElementById('module-home').hidden,
    guideVisible: !${shadow}.getElementById('guide-panel').hidden,
    eimsVisible: !${shadow}.getElementById('eims-workspace').hidden,
    title: ${shadow}.getElementById('view-title').textContent,
    query: ${shadow}.getElementById('module-search').value,
    active: ${shadow}.querySelector('[data-module-id="eims-settings"]').classList.contains('active')
  }))()`);
  assert.deepEqual(pinnedGuide, {
    navVisible: true, homeVisible: true, guideVisible: true, eimsVisible: true,
    title: 'EIMS 注册指导', query: '注册', active: true
  });
  await evaluate(`${shadow}.querySelector('[data-module-id="etms-registration"]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
  assert.equal(await evaluate(`smokePanel.viewName`), 'eims-settings', '固定指导期间悬停不得覆盖当前指导');
  const pinnedGuideShot = await screenshot('navigation-pinned-guide.png');

  await evaluate(`${shadow}.querySelector('[data-module-id="etms-registration"] .d-open').click()`);
  const continuous = await evaluate(`(() => ({
    title: ${shadow}.getElementById('view-title').textContent,
    etmsVisible: !${shadow}.getElementById('etms-workspace').hidden,
    eimsHidden: ${shadow}.getElementById('eims-workspace').hidden,
    navVisible: !${shadow}.getElementById('navigation-panel').hidden,
    query: ${shadow}.getElementById('module-search').value
  }))()`);
  assert.deepEqual(continuous, {
    title: 'ETMS 注册指导', etmsVisible: true, eimsHidden: true,
    navVisible: true, query: '注册'
  });

  await evaluate(`${shadow}.querySelector('[data-layout-choice="inspector"]').click()`);
  const inspectorGuide = await evaluate(`(() => ({
    layout: smokePanel.uiPrefs.layout,
    saved: globalThis.__layoutPrefs.layout,
    navHidden: ${shadow}.getElementById('navigation-panel').hidden,
    guideVisible: !${shadow}.getElementById('guide-panel').hidden,
    query: ${shadow}.getElementById('module-search').value
  }))()`);
  assert.deepEqual(inspectorGuide, { layout: 'inspector', saved: 'inspector', navHidden: true, guideVisible: true, query: '注册' });

  await evaluate(`${shadow}.getElementById('etms-back-modules').click()`);
  const inspectorHome = await evaluate(`(() => {
    const nav = ${shadow}.getElementById('navigation-panel').getBoundingClientRect();
    const preview = ${shadow}.getElementById('module-preview').getBoundingClientRect();
    return {
      navVisible: !${shadow}.getElementById('navigation-panel').hidden,
      guideHidden: ${shadow}.getElementById('guide-panel').hidden,
      previewVisible: !${shadow}.getElementById('module-preview').hidden,
      rightList: nav.left > preview.left,
      query: ${shadow}.getElementById('module-search').value
    };
  })()`);
  assert.deepEqual(inspectorHome, { navVisible: true, guideHidden: true, previewVisible: true, rightList: true, query: '注册' });
  const inspectorHomeShot = await screenshot('navigation-inspector-home.png');

  await evaluate(`${shadow}.querySelector('[data-layout-choice="drawer"]').click()`);
  await evaluate(`${shadow}.getElementById('nav-pin').click()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="eims-settings"] .d-open').click()`);
  const unpinned = await evaluate(`(() => ({
    pinned: smokePanel.uiPrefs.navPinned,
    saved: globalThis.__layoutPrefs.navPinned,
    navHidden: ${shadow}.getElementById('navigation-panel').hidden,
    guideVisible: !${shadow}.getElementById('guide-panel').hidden,
    handleVisible: !${shadow}.getElementById('drawer-handle').hidden
  }))()`);
  assert.deepEqual(unpinned, { pinned: false, saved: false, navHidden: true, guideVisible: true, handleVisible: true });
  await evaluate(`${shadow}.getElementById('drawer-handle').click()`);
  assert.equal(await evaluate(`${shadow}.getElementById('navigation-panel').hidden`), false, '左侧把手应能临时重新展开导航');
  await evaluate(`${shadow}.getElementById('nav-pin').click()`);
  assert.equal(await evaluate(`smokePanel.uiPrefs.navPinned`), true);

  await metrics(850, 900);
  const narrow = await evaluate(`(() => ({
    navHidden: ${shadow}.getElementById('navigation-panel').hidden,
    guideVisible: !${shadow}.getElementById('guide-panel').hidden,
    pinDisabled: ${shadow}.getElementById('nav-pin').disabled,
    preference: smokePanel.uiPrefs.navPinned,
    overflow: document.documentElement.scrollWidth > innerWidth
  }))()`);
  assert.deepEqual(narrow, { navHidden: true, guideVisible: true, pinDisabled: true, preference: true, overflow: false });
  await metrics(1600);
  assert.equal(await evaluate(`${shadow}.getElementById('navigation-panel').hidden`), false, '恢复宽屏后固定导航应恢复');

  await evaluate(`(async () => {
    smokePanel.setLayoutPref('inspector');
    await new Promise((resolve) => setTimeout(resolve, 0));
    smokePanel.host.remove();
    createLayoutPanel();
    await new Promise((resolve) => setTimeout(resolve, 20));
  })()`);
  const restored = await evaluate(`(() => ({
    layout: smokePanel.uiPrefs.layout,
    pinned: smokePanel.uiPrefs.navPinned,
    hostLayout: document.querySelector('#skyline-page-assistant-host').dataset.layout,
    query: ${shadow}.getElementById('module-search').value
  }))()`);
  assert.deepEqual(restored, { layout: 'inspector', pinned: true, hostLayout: 'inspector', query: '' });
  assert.deepEqual(exceptions, []);
  console.log(JSON.stringify({
    initial, preview, pinnedGuide, continuous, inspectorGuide, inspectorHome,
    unpinned, narrow, restored, exceptions,
    screenshots: [drawerHomeShot, pinnedGuideShot, inspectorHomeShot]
  }, null, 2));
  console.log('PASS: 默认固定、紧凑单行、共享说明、连续切换、双布局、偏好恢复与窄屏降级均符合预期。');
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
}
