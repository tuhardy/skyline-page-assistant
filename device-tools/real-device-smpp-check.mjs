// Production real-device SMPP guide acceptance. No configuration values are read or changed.
// No Submit/Add New/Delete/save/reboot action is performed. Credentials come only from temporary environment variables.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const port = process.argv[2] || '9450';
const base = (process.argv[3] || 'http://192.168.90.246').replace(/\/$/, '');
const username = process.env.SKYLINE_DEVICE_USER || '';
const password = process.env.SKYLINE_DEVICE_PASS || '';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loginNativeHttp(userAgent) {
  const jar = new Map();
  const collect = (response) => {
    const cookies = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : (response.headers.get('set-cookie') ? [response.headers.get('set-cookie')] : []);
    for (const cookie of cookies) {
      const pair = cookie.split(';', 1)[0];
      const at = pair.indexOf('=');
      if (at > 0) jar.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
    }
  };
  const cookieHeader = () => Array.from(jar, ([name, value]) => `${name}=${value}`).join('; ');
  const loginUrl = `${base}/login_en.html`;
  const initial = await fetch(loginUrl, { cache: 'no-store', headers: { 'User-Agent': userAgent } });
  const html = await initial.text();
  collect(initial);
  const nonce = /cookies_nonce\s*=\s*"([^"]+)"/.exec(html)?.[1];
  if (!nonce) throw new Error('Device login nonce was not found.');
  const digest = createHash('md5').update(`${username}:${password}:${nonce}`, 'ascii').digest('hex');
  const response = await fetch(loginUrl, {
    method: 'POST', cache: 'no-store',
    headers: { 'User-Agent': userAgent, Referer: loginUrl, ...(jar.size ? { Cookie: cookieHeader() } : {}) },
    body: new URLSearchParams({ nonce: '', encoded: `${username}:${digest}`, loginStatus: '-1' })
  });
  const result = await response.text();
  collect(response);
  if (!/ID_LoginStatus[\s\S]{0,300}value="0"/.test(result)) throw new Error(`Native device login was not confirmed (HTTP ${response.status}).`);
  return jar;
}

const target = await (await fetch(
  `http://127.0.0.1:${port}/json/new?${encodeURIComponent(`${base}/main_en.html`)}`,
  { method: 'PUT' }
)).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let nextId = 1;
const pending = new Map();
const events = [];
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params.exceptionDetails;
    events.push(details.exception?.description?.slice(0, 400) || details.text);
  }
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
async function waitFor(expression, description, attempts = 300) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try { if (await evaluate(expression)) return; } catch (_) {}
    await sleep(100);
  }
  throw new Error(`Timed out: ${description}`);
}
const shadow = `document.querySelector('#skyline-page-assistant-host').shadowRoot`;
const rightDocument = `document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument`;
const rightPath = `${rightDocument}.location.pathname`;

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await waitFor(`location.origin === ${JSON.stringify(base)} && document.readyState === 'complete'`, 'initial device page');
  if ((username && password) || await evaluate(`Boolean(document.querySelector('#accountID'))`)) {
    if (!username || !password) throw new Error('Device login is required; set SKYLINE_DEVICE_USER and SKYLINE_DEVICE_PASS.');
    const jar = await loginNativeHttp(await evaluate('navigator.userAgent'));
    await call('Network.enable');
    for (const [name, value] of jar) await call('Network.setCookie', { name, value, url: base });
    await call('Page.navigate', { url: `${base}/main_en.html` });
  }
  await waitFor(`document.querySelector('#skyline-page-assistant-host')?.shadowRoot?.querySelector('[data-module-id="smpp-settings"]')`, 'production SMPP entry');
  await evaluate(`${shadow}.querySelector('[data-module-id="smpp-settings"] .d-open').click()`);
  await waitFor(`(() => {
    const right = ${rightDocument};
    return right.location.pathname === '/smpp_config_en.html'
      && !${shadow}.getElementById('smpp-workspace').hidden
      && ${shadow}.querySelectorAll('[data-smpp-step]').length === 7;
  })()`, 'production SMPP guide');

  const attached = await evaluate(`(() => {
    const right = ${rightDocument};
    right.defaultView.__smppGuideEvents = { changes: 0, submits: 0, buttons: 0 };
    right.addEventListener('input', () => { right.defaultView.__smppGuideEvents.changes += 1; }, true);
    right.addEventListener('change', () => { right.defaultView.__smppGuideEvents.changes += 1; }, true);
    right.addEventListener('click', (event) => {
      if (event.target.matches('input[type="submit"]')) right.defaultView.__smppGuideEvents.submits += 1;
      if (event.target.matches('input[type="button"]')) right.defaultView.__smppGuideEvents.buttons += 1;
    }, true);
    return {
      path: right.location.pathname,
      title: ${shadow}.getElementById('view-title').textContent,
      current: ${shadow}.getElementById('smpp-current').textContent,
      steps: ${shadow}.querySelectorAll('[data-smpp-step]').length,
      hasOwnInputs: Boolean(${shadow}.querySelector('#smpp-workspace input, #smpp-workspace select, #smpp-workspace textarea')),
      notice: ${shadow}.getElementById('smpp-help').textContent
    };
  })()`);
  const targets = [];
  const guidance = [];
  for (const step of [1, 2, 3, 4, 5, 6, 7]) {
    await evaluate(`${shadow}.querySelector('[data-smpp-step="${step}"]').click()`);
    targets.push(await evaluate(`(() => {
      const right = ${rightDocument};
      const el = right.querySelector('.skyline-page-assistant-highlight');
      return {
        id: el?.id || null,
        type: el?.type || null,
        containsMode: Boolean(el && (el.matches('#ID_smpp_enable') || el.querySelector('#ID_smpp_enable'))),
        containsListenPort: Boolean(el && (el.matches('[name="smpp_port"]') || el.querySelector('[name="smpp_port"]'))),
        containsSubmitResponse: Boolean(el && (el.matches('#ID_smpp_submit_resp') || el.querySelector('#ID_smpp_submit_resp'))),
        isBasicSubmit: Boolean(el && el.type === 'submit' && el.closest('form') === right.getElementById('ID_smpp_enable').closest('form')),
        badge: right.querySelector('.skyline-page-assistant-step-badge')?.textContent || null
      };
    })()`));
    guidance.push(await evaluate(`${shadow}.getElementById('smpp-step-description').textContent`));
  }
  assert.equal(attached.path, '/smpp_config_en.html');
  assert.equal(attached.title, 'SMPP Settings Guide');
  assert.equal(attached.steps, 7);
  assert.equal(attached.hasOwnInputs, false);
  assert.match(attached.notice, /not a promise that we install a platform/);
  assert.equal(targets[0].containsMode, true);
  assert.equal(targets[1].containsListenPort, true);
  assert.equal(targets[2].id, 'ID_smppTableBox');
  assert.equal(targets[3].id, 'ID_smppTableBox');
  assert.equal(targets[4].containsSubmitResponse, true);
  assert.equal(targets[5].isBasicSubmit, true);
  assert.equal(targets[6].id, 'ID_smppTableBox');
  assert.match(guidance.join(' '), /create the account on the peer platform/);
  assert.match(guidance.join(' '), /create the account on SK/);
  assert.match(guidance.join(' '), /Idle does not mean connected/);

  await evaluate(`${shadow}.querySelector('#guide-panel [data-workspace-tab="details"]').click()`);
  const details = await evaluate(`({
    name: ${shadow}.getElementById('preview-name').textContent,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    path: ${rightPath}
  })`);
  assert.deepEqual(details, { name: 'SMPP Settings', previewHidden: false, guideHidden: true, path: '/smpp_config_en.html' });
  await evaluate(`${shadow}.getElementById('preview-open').click()`);
  const returned = await evaluate(`({
    step: ${shadow}.getElementById('smpp-step-count').textContent,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    path: ${rightPath}
  })`);
  assert.deepEqual(returned, { step: 'Step 7 of 7', guideHidden: false, path: '/smpp_config_en.html' });

  await evaluate(`${shadow}.getElementById('lang-zh').click()`);
  const chinese = await evaluate(`({
    title: ${shadow}.getElementById('view-title').textContent,
    badge: ${rightDocument}.querySelector('.skyline-page-assistant-step-badge')?.textContent || null
  })`);
  assert.equal(chinese.title, 'SMPP 设置指导');
  assert.equal(chinese.badge, '第 7 步 · 核对状态并测试短信');
  await evaluate(`${shadow}.getElementById('lang-en').click()`);
  const unchanged = await evaluate(`({ events: { ...${rightDocument}.defaultView.__smppGuideEvents }, path: ${rightPath} })`);
  assert.deepEqual(unchanged, { events: { changes: 0, submits: 0, buttons: 0 }, path: '/smpp_config_en.html' });
  assert.deepEqual(events, []);

  await sleep(500);
  const screenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(new URL('./real-device-smpp-check.png', import.meta.url), Buffer.from(screenshot.data, 'base64'));
  console.log(JSON.stringify({ attached, targets, details, returned, chinese, unchanged, events, screenshot: 'device-tools/real-device-smpp-check.png' }, null, 2));
  console.log('PASS: real SMPP structure and seven guide targets verified; no values read or changed and no operation buttons clicked.');
} catch (error) {
  let context = null;
  try {
    context = await evaluate(`({ url: location.href, readyState: document.readyState, hasLogin: Boolean(document.querySelector('#accountID')), hasFrame: Boolean(document.querySelector('iframe')) })`);
  } catch (_) {}
  console.error(JSON.stringify({ failure: error.message, context }, null, 2));
  throw error;
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
}
