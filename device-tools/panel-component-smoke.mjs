import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const port = process.argv[2] || '9334';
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
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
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
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await evaluate(await readFile(`${project}\\content\\panel.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\imei.js`, 'utf8'));
  const languageIndependentButtons = await evaluate(`
    (() => {
      const fixture = document.createElement('div');
      fixture.innerHTML = '<span id="ID_SpanCopyImei">' +
        '<input type="button" value="复制" onclick="return copyImei()">' +
        '<input type="button" value="清空" onclick="return clearImei()">' +
        '<input type="button" value="自动补全" onclick="return completeImeis()">' +
        '</span>';
      return {
        copy: SkylineImei.findBatchButton(fixture, 'Copy')?.value,
        clear: SkylineImei.findBatchButton(fixture, 'Clear')?.value,
        autoComplete: SkylineImei.findBatchButton(fixture, 'AutoComplete')?.value
      };
    })()
  `);
  const controls = [
    { port: 1, slot: 1, slotLabel: '01', name: 'goip_imei(1.01)', value: '', disabled: false },
    { port: 1, slot: 2, slotLabel: '02', name: 'goip_imei(1.02)', value: '867383058252281', disabled: false }
  ];
  await evaluate(`
    globalThis.smokeEvents = [];
    globalThis.smokePanel = new globalThis.SkylinePanel({
      onBatchCancel(plan) { globalThis.smokeEvents.push({ type: 'cancel', kind: plan.kind }); }
    });
    smokePanel.setPage(0, ${JSON.stringify(controls)});
    smokePanel.setWorkflow('batch');
    smokePanel.batchSlotCount.value = '1';
    smokePanel.updateBatchTargetSummary();
    smokePanel.setBatchPreview({
      prefix: '86738305',
      scope: 'empty',
      startPort: 1,
      endPort: 1,
      slotCount: 1,
      targetCount: 1,
      beforeSnapshot: [{ name: 'goip_imei(1.01)', value: '' }],
      afterSnapshot: [{ name: 'goip_imei(1.01)', value: '867383051234567' }],
      changes: [{ inputName: 'goip_imei(1.01)', port: 1, slot: 1, slotLabel: '01', previousValue: '', finalValue: '867383051234567' }]
    });
    smokePanel.setStep(5);
    smokePanel.toggle(true);
  `);
  const initial = await evaluate(`
    (() => {
      const shadow = smokePanel.shadow;
      const rect = smokePanel.host.getBoundingClientRect();
      return {
        hosts: document.querySelectorAll('#skyline-page-assistant-host').length,
        previewVisible: !shadow.getElementById('preview').hidden,
        batchVisible: !shadow.getElementById('batch-preview').hidden,
        executeEnabled: !shadow.getElementById('execute-button').disabled,
        prefixLocked: shadow.getElementById('batch-prefix').disabled,
        scopeLocked: shadow.getElementById('batch-scope').disabled,
        rangeLocked: shadow.getElementById('batch-start-port').disabled && shadow.getElementById('batch-end-port').disabled && shadow.getElementById('batch-slot-count').disabled,
        rangeSummary: shadow.getElementById('batch-target').textContent,
        step: shadow.getElementById('step-count').textContent,
        count: shadow.getElementById('batch-count').textContent,
        rows: shadow.querySelectorAll('.batch-row').length,
        panelRight: Math.round(rect.right),
        viewportWidth: innerWidth
      };
    })()
  `);
  const screenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const screenshotPath = `${artifacts}panel-batch-smoke.png`;
  await writeFile(screenshotPath, Buffer.from(screenshot.data, 'base64'));
  const cancellation = await evaluate(`
    (() => {
      const cancel = smokePanel.shadow.getElementById('cancel-preview');
      cancel.click();
      const normalCallbacks = smokeEvents.length;
      smokePanel.markAttempted();
      cancel.click();
      return {
        normalCallbacks,
        callbacksAfterAttemptedCancel: smokeEvents.length,
        attemptedWarning: smokePanel.shadow.getElementById('result').textContent,
        attempted: smokePanel.plan.attempted
      };
    })()
  `);
  const reminderRestore = await evaluate(`
    (async () => {
      globalThis.__componentRebootReminders = ['imei', 'eims-settings'];
      globalThis.chrome = { runtime: {
        lastError: null,
        sendMessage(message, callback) {
          if (message.type === 'skyline.reboot.get') {
            setTimeout(() => callback({ ok: true, value: [...globalThis.__componentRebootReminders] }), 0);
          } else if (message.type === 'skyline.reboot.clear') {
            globalThis.__componentRebootReminders = [];
            callback({ ok: true, value: [] });
          } else callback({ ok: true, value: null });
        }
      }};
      smokePanel.host.remove();
      const restored = new globalThis.SkylinePanel();
      globalThis.restoredPanel = restored;
      restored.setShell(true);
      restored.setWsVisible(true);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const home = {
        centerVisible: !restored.shadow.getElementById('reboot-center').hidden,
        title: restored.shadow.getElementById('reboot-center-title').textContent,
        names: restored.shadow.getElementById('reboot-center-names').textContent,
        mark: restored.shadow.getElementById('reboot-mark').textContent,
        saved: [...globalThis.__componentRebootReminders]
      };
      restored.showEims();
      const card = {
        visible: !restored.shadow.getElementById('reboot-card').hidden,
        text: restored.shadow.getElementById('reboot-card-text').textContent,
        eimsVisible: !restored.shadow.getElementById('reboot-card-eims').hidden
      };
      restored.shadow.getElementById('reboot-card-done').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      return {
        home,
        card,
        cleared: restored.shadow.getElementById('reboot-center').hidden
          && restored.shadow.getElementById('reboot-card').hidden
          && !restored.shadow.getElementById('fab-zone').classList.contains('has-reboot')
          && globalThis.__componentRebootReminders.length === 0
      };
    })()
  `);
  assert.deepEqual(reminderRestore.home, {
    centerVisible: true,
    title: '待保存重启 · 2 项',
    names: 'IMEI 修改、EIMS 注册',
    mark: '2',
    saved: ['imei', 'eims-settings']
  }, '重新创建顶层面板后应从 session 代理恢复提醒中心和启动器标记');
  assert.equal(reminderRestore.card.visible, true);
  assert.match(reminderRestore.card.text, /EIMS 注册/);
  assert.equal(reminderRestore.card.eimsVisible, true);
  assert.equal(reminderRestore.cleared, true, '重建后的面板仍应只在明确手动确认后清除提醒');
  console.log(JSON.stringify({ languageIndependentButtons, initial, cancellation, reminderRestore, screenshot: screenshotPath }, null, 2));
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);
}
