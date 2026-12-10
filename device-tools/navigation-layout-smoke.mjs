import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const port = process.argv[2] || '9446';
const project = fileURLToPath(new URL('../skyline-page-assistant', import.meta.url));
const artifacts = fileURLToPath(new URL('.', import.meta.url));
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
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 220))`);
}
async function mouseMove(x, y, buttons = 0) {
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: buttons ? 'left' : 'none', buttons, pointerType: 'mouse' });
}
async function hover(selector) {
  const point = await evaluate(`(() => {
    const rect = ${selector}.getBoundingClientRect();
    return { x: rect.left + Math.min(30, rect.width / 2), y: rect.top + rect.height / 2 };
  })()`);
  await mouseMove(point.x, point.y);
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 50))`);
}
async function drag(panelId, dx, dy) {
  const point = await evaluate(`(() => {
    const rect = ${shadow}.querySelector('[data-drag-handle="${panelId}"]').getBoundingClientRect();
    return { x: rect.left + 30, y: rect.top + 13 };
  })()`);
  await mouseMove(point.x, point.y);
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' });
  await mouseMove(point.x + dx, point.y + dy, 1);
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x + dx, y: point.y + dy, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' });
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 50))`);
}
async function rect(panelId) {
  return evaluate(`(() => {
    const r = ${shadow}.querySelector('[data-drag-handle="${panelId}"]').getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width };
  })()`);
}
function assertNear(actual, expected, message, tolerance = 2) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: expected ${expected} ±${tolerance}, got ${actual}`);
}
async function screenshot(name) {
  const result = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const path = `${artifacts}${name}`;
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
        onBackModules() {
          panel.leaveDocs();
          panel.showModules(panel.activeModuleId, SkylineModules.getModule(panel.activeModuleId));
        }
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
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 30))`);

  const initial = await evaluate(`(() => ({
    layout: smokePanel.uiPrefs.layout,
    positions: smokePanel.uiPrefs.panelPositions,
    moveMode: smokePanel.moveMode,
    moveLabel: ${shadow}.getElementById('nav-move').textContent,
    navVisible: !${shadow}.getElementById('navigation-panel').hidden,
    guideVisible: !${shadow}.getElementById('guide-panel').hidden,
    previewVisible: !${shadow}.getElementById('module-preview').hidden,
    rows: ${shadow}.querySelectorAll('[data-module-id]').length,
    maxRowHeight: Math.max(...[...${shadow}.querySelectorAll('.d-row')].map((row) => row.getBoundingClientRect().height)),
    duplicateIds: [...${shadow}.querySelectorAll('[id]')].map((node) => node.id).filter((id, index, ids) => ids.indexOf(id) !== index)
  }))()`);
  assert.deepEqual(initial, {
    layout: 'drawer', positions: {}, moveMode: false, moveLabel: '移动', navVisible: true,
    guideVisible: false, previewVisible: false, rows: 13, maxRowHeight: 34, duplicateIds: []
  });

  await evaluate(`(() => {
    const input = ${shadow}.getElementById('module-search');
    input.value = '锁卡';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await hover(`${shadow}.querySelector('[data-module-id="call-count"]')`);
  const preview = await evaluate(`(() => ({
    visibleRows: [...${shadow}.querySelectorAll('[data-module-id]')].filter((row) => row.style.display !== 'none').length,
    name: ${shadow}.getElementById('preview-name').textContent,
    rules: ${shadow}.querySelectorAll('#preview-help li').length,
    opens: globalThis.__layoutOpens.length
  }))()`);
  assert.deepEqual(preview, { visibleRows: 3, name: '呼叫次数限制', rules: 5, opens: 0 });
  const previewShot = await screenshot('navigation-preview-before-drag.png');
  await hover(`${shadow}.getElementById('module-preview')`);
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 300))`);
  const previewCardState = await evaluate(`(() => ({
    hidden: ${shadow}.getElementById('module-preview').hidden,
    module: smokePanel.previewModuleId
  }))()`);
  assert.deepEqual(previewCardState, { hidden: false, module: 'call-count' }, '鼠标进入说明卡后应保留内容并可点击');
  await mouseMove(800, 550);
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 320))`);
  assert.equal(await evaluate(`${shadow}.getElementById('module-preview').hidden`), true, '离开列表和说明卡后应关闭');

  await evaluate(`(() => {
    const input = ${shadow}.getElementById('module-search');
    input.value = '注册';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await hover(`${shadow}.querySelector('[data-module-id="eims-settings"]')`);
  await evaluate(`${shadow}.querySelector('[data-module-id="eims-settings"] .d-open').click()`);
  const guidePriority = await evaluate(`(() => ({
    navVisible: !${shadow}.getElementById('navigation-panel').hidden,
    guideVisible: !${shadow}.getElementById('guide-panel').hidden,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    title: ${shadow}.getElementById('view-title').textContent,
    query: ${shadow}.getElementById('module-search').value
  }))()`);
  assert.deepEqual(guidePriority, {
    navVisible: true, guideVisible: true, previewHidden: true,
    title: 'EIMS 注册指导', query: '注册'
  });
  await hover(`${shadow}.querySelector('[data-module-id="etms-registration"]')`);
  assert.equal(await evaluate(`${shadow}.getElementById('module-preview').hidden`), true, '指导打开时悬停不得再显示预览');
  assert.equal(await evaluate(`smokePanel.viewName`), 'eims-settings');

  await evaluate(`${shadow}.getElementById('nav-move').click()`);
  const moveMode = await evaluate(`(() => ({
    active: smokePanel.moveMode,
    resetVisible: !${shadow}.getElementById('reset-positions').hidden,
    guideDoneVisible: !${shadow}.getElementById('guide-move').hidden,
    handles: [...${shadow}.querySelectorAll('[data-drag-handle]')].map((handle) => handle.tabIndex)
  }))()`);
  assert.deepEqual(moveMode, { active: true, resetVisible: true, guideDoneVisible: true, handles: [0, 0, 0] });

  const navBefore = await rect('navigation');
  const guideBefore = await rect('guide');
  await drag('navigation', 90, 45);
  const navAfter = await rect('navigation');
  const guideAfterNavDrag = await rect('guide');
  assertNear(navAfter.left, navBefore.left + 90, '导航拖拽 X');
  assertNear(navAfter.top, navBefore.top + 45, '导航拖拽 Y');
  assertNear(guideAfterNavDrag.left, guideBefore.left, '导航拖拽不得改变指导 X', 0);
  assertNear(guideAfterNavDrag.top, guideBefore.top, '导航拖拽不得改变指导 Y', 0);

  await drag('guide', -120, 60);
  const guideAfter = await rect('guide');
  const navAfterGuideDrag = await rect('navigation');
  assertNear(guideAfter.left, guideBefore.left - 120, '指导拖拽 X');
  assertNear(guideAfter.top, guideBefore.top + 60, '指导拖拽 Y');
  assertNear(navAfterGuideDrag.left, navAfter.left, '指导拖拽不得改变导航 X', 0);
  assertNear(navAfterGuideDrag.top, navAfter.top, '指导拖拽不得改变导航 Y', 0);
  const zOrder = await evaluate(`(() => ({
    nav: Number(${shadow}.getElementById('navigation-panel').style.zIndex || 0),
    guide: Number(${shadow}.getElementById('guide-panel').style.zIndex || 0)
  }))()`);
  assert.ok(zOrder.guide > zOrder.nav, '最后拖拽的面板应置顶');

  await evaluate(`${shadow}.querySelector('[data-drag-handle="guide"]').focus()`);
  await call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  const guideAfterKeyboard = await rect('guide');
  assertNear(guideAfterKeyboard.left, guideAfter.left + 5, '方向键移动指导');
  await evaluate(`${shadow}.getElementById('guide-move').click()`);
  assert.equal(await evaluate(`smokePanel.moveMode`), false, '指导上的完成按钮应能退出移动模式');
  assert.equal(await evaluate(`${shadow}.getElementById('guide-move').hidden`), true);
  const draggedGuideShot = await screenshot('navigation-dragged-guide.png');
  const savedPositions = await evaluate(`JSON.parse(JSON.stringify(globalThis.__layoutPrefs.panelPositions))`);
  assert.deepEqual(Object.keys(savedPositions).sort(), ['guide', 'navigation']);

  await evaluate(`(async () => {
    smokePanel.host.remove();
    createLayoutPanel();
    await new Promise((resolve) => setTimeout(resolve, 30));
    smokePanel.showEtms();
  })()`);
  const restored = await evaluate(`(() => ({
    layout: smokePanel.uiPrefs.layout,
    positions: smokePanel.uiPrefs.panelPositions,
    navLeft: ${shadow}.getElementById('navigation-panel').getBoundingClientRect().left,
    navTop: ${shadow}.getElementById('navigation-panel').getBoundingClientRect().top,
    guideLeft: ${shadow}.getElementById('guide-panel').getBoundingClientRect().left,
    guideTop: ${shadow}.getElementById('guide-panel').getBoundingClientRect().top
  }))()`);
  assert.equal(restored.layout, 'drawer');
  assert.deepEqual(restored.positions, savedPositions);
  assertNear(restored.navLeft, savedPositions.navigation.x, '刷新恢复导航 X');
  assertNear(restored.navTop, savedPositions.navigation.y, '刷新恢复导航 Y');
  assertNear(restored.guideLeft, savedPositions.guide.x, '刷新恢复指导 X');
  assertNear(restored.guideTop, savedPositions.guide.y, '刷新恢复指导 Y');

  await evaluate(`${shadow}.getElementById('etms-back-modules').click()`);
  await hover(`${shadow}.querySelector('[data-module-id="etms-registration"]')`);
  assert.equal(await evaluate(`${shadow}.getElementById('module-preview').hidden`), false);
  await evaluate(`${shadow}.getElementById('nav-move').click()`);
  await drag('preview', -80, 50);
  const previewSaved = await evaluate(`smokePanel.uiPrefs.panelPositions.guide`);
  assert.ok(previewSaved && Number.isFinite(previewSaved.x) && Number.isFinite(previewSaved.y), '说明与指导应共享同一面板坐标');
  assert.equal(await evaluate(`smokePanel.uiPrefs.panelPositions.preview`), undefined, '旧独立说明坐标不再写入');
  await evaluate(`${shadow}.getElementById('nav-move').click()`);
  const draggedPreviewShot = await screenshot('navigation-dragged-preview.png');

  const beforeModeSwitch = await evaluate(`JSON.parse(JSON.stringify(smokePanel.uiPrefs.panelPositions))`);
  await evaluate(`${shadow}.querySelector('[data-layout-choice="inspector"]').click()`);
  assert.deepEqual(await evaluate(`smokePanel.uiPrefs.panelPositions`), beforeModeSwitch, 'A/B 切换不得清空坐标');
  await evaluate(`${shadow}.querySelector('[data-module-id="eims-settings"] .d-open').click()`);
  assert.equal(await evaluate(`${shadow}.getElementById('navigation-panel').hidden`), false, '宽屏右侧列表进入指导后应保留功能表');
  assert.equal(await evaluate(`${shadow}.getElementById('module-preview').hidden`), true, '指导打开时预览不得出现');
  const inspectorGuideLeft = await evaluate(`${shadow}.getElementById('guide-panel').getBoundingClientRect().left`);
  assertNear(inspectorGuideLeft, beforeModeSwitch.guide.x, '紧凑列表沿用指导坐标');
  await evaluate(`${shadow}.querySelector('[data-module-id="etms-registration"] .d-open').click()`);
  assert.equal(await evaluate(`${shadow}.getElementById('navigation-panel').hidden`), false, '宽屏右侧列表进入 ETMS 指导后应保留功能表');
  await evaluate(`${shadow}.querySelector('[data-module-id="docs-center"] .d-open').click()`);
  assert.equal(await evaluate(`${shadow}.getElementById('navigation-panel').hidden`), false, '宽屏右侧列表打开文档中心后应保留功能表');
  await evaluate(`${shadow}.getElementById('docs-back-modules').click()`);
  await evaluate(`${shadow}.querySelector('[data-layout-choice="drawer"]').click()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="eims-settings"] .d-open').click()`);

  await metrics(850, 900);
  const narrow = await evaluate(`(() => ({
    navHidden: ${shadow}.getElementById('navigation-panel').hidden,
    guideVisible: !${shadow}.getElementById('guide-panel').hidden,
    guideLeft: ${shadow}.getElementById('guide-panel').getBoundingClientRect().left,
    moveDisabled: ${shadow}.getElementById('nav-move').disabled,
    moveMode: smokePanel.moveMode,
    positions: smokePanel.uiPrefs.panelPositions,
    overflow: document.documentElement.scrollWidth > innerWidth
  }))()`);
  assert.equal(narrow.navHidden, true);
  assert.equal(narrow.guideVisible, true);
  assertNear(narrow.guideLeft, 8, '窄屏恢复自适应指导位置');
  assert.equal(narrow.moveDisabled, true);
  assert.equal(narrow.moveMode, false);
  assert.deepEqual(narrow.positions, beforeModeSwitch, '窄屏不得删除桌面坐标');
  assert.equal(narrow.overflow, false);
  await metrics(1600);
  assertNear(await evaluate(`${shadow}.getElementById('guide-panel').getBoundingClientRect().left`), beforeModeSwitch.guide.x, '宽屏恢复指导坐标');
  await metrics(1000);
  const clampedOnResize = await evaluate(`(() => ({
    left: ${shadow}.getElementById('guide-panel').getBoundingClientRect().left,
    savedX: smokePanel.uiPrefs.panelPositions.guide.x
  }))()`);
  assertNear(clampedOnResize.left, 652, '窗口缩小应把指导收回可见范围');
  assert.equal(clampedOnResize.savedX, 652, '收回后的坐标应保存');
  await metrics(1600);
  assertNear(await evaluate(`${shadow}.getElementById('guide-panel').getBoundingClientRect().left`), 652, '扩大窗口后保留已收回的可见坐标');

  const otherPrefs = await evaluate(`({ lang: smokePanel.uiPrefs.lang, pinned: [...smokePanel.uiPrefs.pinned] })`);
  await evaluate(`${shadow}.getElementById('eims-back-modules').click()`);
  await evaluate(`${shadow}.getElementById('nav-move').click()`);
  await evaluate(`${shadow}.getElementById('reset-positions').click()`);
  const reset = await evaluate(`(() => ({
    positions: smokePanel.uiPrefs.panelPositions,
    navLeft: ${shadow}.getElementById('navigation-panel').getBoundingClientRect().left,
    lang: smokePanel.uiPrefs.lang,
    pinned: [...smokePanel.uiPrefs.pinned],
    moveMode: smokePanel.moveMode
  }))()`);
  assert.deepEqual(reset.positions, {});
  assertNear(reset.navLeft, 16, '重置恢复抽屉默认位置');
  assert.equal(reset.lang, otherPrefs.lang);
  assert.deepEqual(reset.pinned, otherPrefs.pinned);
  assert.equal(reset.moveMode, true, '重置后仍可继续移动');
  await drag('navigation', -500, -500);
  const clampedMinimum = await evaluate(`smokePanel.uiPrefs.panelPositions.navigation`);
  assert.deepEqual(clampedMinimum, { x: 8, y: 8 }, '拖出左上角时标题栏应留在视口内');
  await drag('navigation', 2000, 2000);
  const clampedMaximum = await evaluate(`smokePanel.uiPrefs.panelPositions.navigation`);
  assert.deepEqual(clampedMaximum, { x: 1328, y: 952 }, '拖出右下时仍应保留可拖标题栏');
  await evaluate(`${shadow}.getElementById('reset-positions').click()`);
  await evaluate(`${shadow}.getElementById('nav-move').click()`);
  await evaluate(`(() => {
    const input = ${shadow}.getElementById('module-search');
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    globalThis.__layoutOpens = [];
  })()`);
  await mouseMove(800, 550);
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 320))`);

  // 方案三专项：最后一次点击固定；悬停只临时覆盖，进入/离开说明卡后恢复。
  await evaluate(`${shadow}.querySelector('[data-module-id="call-count"] .d-open').click()`);
  const fixedNavigation = await evaluate(`({
    fixed: smokePanel.fixedModuleId,
    module: smokePanel.previewModuleId,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    opens: globalThis.__layoutOpens.length
  })`);
  await hover(`${shadow}.querySelector('[data-module-id="call-duration"]')`);
  await evaluate(`smokePanel.showModules('call-count', SkylineModules.getModule('call-count'))`);
  const temporaryNavigation = await evaluate(`({
    fixed: smokePanel.fixedModuleId,
    module: smokePanel.previewModuleId,
    temporary: smokePanel.previewTemporary,
    previewHidden: ${shadow}.getElementById('module-preview').hidden
  })`);
  await hover(`${shadow}.getElementById('module-preview')`);
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 300))`);
  const temporaryOnCard = await evaluate(`({
    module: smokePanel.previewModuleId,
    fixed: smokePanel.fixedModuleId,
    temporary: smokePanel.previewTemporary,
    hidden: ${shadow}.getElementById('module-preview').hidden
  })`);
  await mouseMove(800, 550);
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 320))`);
  const restoredNavigation = await evaluate(`({
    module: smokePanel.previewModuleId,
    fixed: smokePanel.fixedModuleId,
    temporary: smokePanel.previewTemporary,
    hidden: ${shadow}.getElementById('module-preview').hidden
  })`);
  assert.deepEqual(fixedNavigation, { fixed: 'call-count', module: 'call-count', previewHidden: false, guideHidden: true, opens: 1 });
  assert.deepEqual(temporaryNavigation, { fixed: 'call-count', module: 'call-duration', temporary: true, previewHidden: false });
  assert.deepEqual(temporaryOnCard, { module: 'call-duration', fixed: 'call-count', temporary: true, hidden: false }, '移入说明卡时不得恢复成固定对象');
  assert.deepEqual(restoredNavigation, { module: 'call-count', fixed: 'call-count', temporary: false, hidden: false }, '移走后恢复最后点击的固定说明');
  await evaluate(`(() => {
    globalThis.__fixedManualOpens = [];
    window.open = (url, target) => { globalThis.__fixedManualOpens.push({ url, target }); return null; };
    ${shadow}.querySelector('#preview-help .link-button').click();
  })()`);
  const fixedManualClick = await evaluate(`({
    opened: globalThis.__fixedManualOpens,
    fixed: smokePanel.fixedModuleId,
    module: smokePanel.previewModuleId,
    hidden: ${shadow}.getElementById('module-preview').hidden,
    moduleOpens: globalThis.__layoutOpens.length
  })`);
  assert.equal(fixedManualClick.opened.length, 1);
  assert.match(fixedManualClick.opened[0].url, /^chrome-extension:\/\/smoke\/manuals\/.+#page=\d+$/);
  assert.equal(fixedManualClick.opened[0].target, 'skyline-manual');
  assert.deepEqual({ fixed: fixedManualClick.fixed, module: fixedManualClick.module, hidden: fixedManualClick.hidden, moduleOpens: fixedManualClick.moduleOpens }, { fixed: 'call-count', module: 'call-count', hidden: false, moduleOpens: 1 }, '手册跳转不得关闭或替换固定说明');

  // 指导/说明标签复用当前模块；切换不重新导航，步骤与业务状态保持。
  await evaluate(`${shadow}.querySelector('[data-module-id="eims-settings"] .d-open').click()`);
  await evaluate(`smokePanel.setEimsStep(4)`);
  const beforeWorkspaceTabs = await evaluate(`({
    fixed: smokePanel.fixedModuleId,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    step: smokePanel.eimsStep,
    opens: globalThis.__layoutOpens.length
  })`);
  await evaluate(`${shadow}.querySelector('#guide-panel [data-workspace-tab="details"]').click()`);
  const unifiedDetails = await evaluate(`({
    module: smokePanel.previewModuleId,
    fixed: smokePanel.fixedModuleId,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    step: smokePanel.eimsStep,
    openLabel: ${shadow}.getElementById('preview-open').textContent,
    manualLink: Boolean(${shadow}.querySelector('#preview-help .link-button')),
    opens: globalThis.__layoutOpens.length
  })`);
  const unifiedDetailsShot = await screenshot('unified-details.png');
  await evaluate(`${shadow}.getElementById('preview-open').click()`);
  const unifiedGuide = await evaluate(`({
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    step: smokePanel.eimsStep,
    opens: globalThis.__layoutOpens.length
  })`);
  assert.deepEqual(beforeWorkspaceTabs, { fixed: 'eims-settings', guideHidden: false, previewHidden: true, step: 4, opens: 2 });
  assert.deepEqual(unifiedDetails, {
    module: 'eims-settings', fixed: 'eims-settings', guideHidden: true, previewHidden: false,
    step: 4, openLabel: '进入操作指导', manualLink: true, opens: 2
  });
  assert.deepEqual(unifiedGuide, { guideHidden: false, previewHidden: true, step: 4, opens: 2 }, '标签往返不得重导航或丢步骤');
  const unifiedGuideShot = await screenshot('unified-guide.png');
  assert.deepEqual(exceptions, []);

  console.log(JSON.stringify({
    initial, preview, guidePriority, moveMode, navBefore, navAfter, guideBefore,
    guideAfter, zOrder, savedPositions, restored, narrow, clampedOnResize,
    reset, clampedMinimum, clampedMaximum, otherPrefs, fixedNavigation, temporaryNavigation,
    temporaryOnCard, restoredNavigation, fixedManualClick, beforeWorkspaceTabs, unifiedDetails, unifiedGuide, exceptions,
    screenshots: [previewShot, draggedGuideShot, draggedPreviewShot, unifiedDetailsShot, unifiedGuideShot]
  }, null, 2));
  console.log('PASS: 指导优先、固定说明、悬停临时覆盖与恢复、说明/指导标签无重导航切换、共享坐标、键盘移动、位置恢复、A/B 保留、窄屏降级与重置均符合预期。');
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
}
