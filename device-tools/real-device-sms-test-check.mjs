// Production real-device SMS guide acceptance. No recipients, content or counters are read.
// No Send/Clear action is performed. Credentials come only from temporary environment variables.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const port = process.argv[2] || '9449';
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
  await waitFor(`document.querySelector('#skyline-page-assistant-host')?.shadowRoot?.querySelector('[data-module-id="sms-test"]')`, 'production SMS entry');
  await evaluate(`${shadow}.querySelector('[data-module-id="sms-test"] .d-open').click()`);
  await waitFor(`(() => {
    const right = ${rightDocument};
    return right.location.pathname === '/goip_sms_en.html'
      && !${shadow}.getElementById('sms-test-workspace').hidden
      && ${shadow}.querySelectorAll('[data-sms-test-step]').length === 5;
  })()`, 'production SMS guide');

  await waitFor(`(() => {
    const right = ${rightDocument};
    const row = right.querySelector('#GoipSendSmsBox input[type="checkbox"]')?.closest('tr');
    if (!row) return false;
    const rect = row.getBoundingClientRect();
    return right.defaultView.scrollY > 0 && rect.top < right.defaultView.innerHeight && rect.bottom > 0;
  })()`, 'initial form scrolled into view');
  const initialForm = await evaluate(`(() => {
    const right = ${rightDocument};
    const row = right.querySelector('#GoipSendSmsBox input[type="checkbox"]').closest('tr');
    const rect = row.getBoundingClientRect();
    return { scrollY: right.defaultView.scrollY, visible: rect.top < right.defaultView.innerHeight && rect.bottom > 0 };
  })()`);

  const attached = await evaluate(`(() => {
    const right = ${rightDocument};
    right.defaultView.__smsGuideClicks = { send: 0, clear: 0 };
    right.getElementById('ID_BtnSend').addEventListener('click', () => { right.defaultView.__smsGuideClicks.send += 1; });
    right.querySelectorAll('#GoipSendSmsBox input[type="submit"]:not(#ID_BtnSend)').forEach((button) => {
      button.addEventListener('click', () => { right.defaultView.__smsGuideClicks.clear += 1; });
    });
    return {
      path: right.location.pathname,
      title: ${shadow}.getElementById('view-title').textContent,
      current: ${shadow}.getElementById('sms-test-current').textContent,
      steps: ${shadow}.querySelectorAll('[data-sms-test-step]').length,
      hasOwnInputs: Boolean(${shadow}.querySelector('#sms-test-workspace input, #sms-test-workspace select, #sms-test-workspace textarea')),
      subtitle: ${shadow}.getElementById('shell-subtitle').textContent
    };
  })()`);
  const targets = [];
  for (const step of [1, 2, 3, 4]) {
    await evaluate(`${shadow}.querySelector('[data-sms-test-step="${step}"]').click()`);
    targets.push(await evaluate(`(() => {
      const right = ${rightDocument};
      const el = right.querySelector('.skyline-page-assistant-highlight');
      return {
        id: el?.id || null,
        rowId: el?.closest('tr')?.id || null,
        type: el?.type || null,
        boxId: el?.closest('.infoBox')?.id || null,
        containsPorts: Boolean(el && (el.matches('input[type="checkbox"]') || el.querySelector('input[type="checkbox"]'))),
        containsRecipients: Boolean(el && (el.matches('#goip_sms_dst') || el.querySelector('#goip_sms_dst'))),
        containsContent: Boolean(el && (el.matches('#goip_sms_send') || el.querySelector('#goip_sms_send'))),
        containsSuccess: Boolean(el && (el.matches('[name="goip_sms_sent"]') || el.querySelector('[name="goip_sms_sent"]'))),
        badge: right.querySelector('.skyline-page-assistant-step-badge')?.textContent || null
      };
    })()`));
  }
  const unchanged = await evaluate(`(() => {
    const right = ${rightDocument};
    return { clicks: { ...right.defaultView.__smsGuideClicks }, path: right.location.pathname };
  })()`);
  assert.equal(attached.path, '/goip_sms_en.html');
  assert.equal(attached.title, 'Test SMS Guide');
  assert.match(attached.current, /never reads those values/);
  assert.equal(attached.steps, 5);
  assert.equal(attached.hasOwnInputs, false);
  assert.equal(targets[0].containsPorts, true);
  assert.equal(targets[1].containsRecipients, true);
  assert.equal(targets[2].containsContent, true);
  assert.equal(targets[3].id, 'ID_BtnSend');
  assert.equal(targets[3].type, 'submit');
  assert.equal(targets[3].boxId, 'GoipSendSmsBox');
  assert.ok(initialForm.scrollY > 0 && initialForm.visible, 'first entry must scroll the real form into view');
  assert.deepEqual(unchanged, { clicks: { send: 0, clear: 0 }, path: '/goip_sms_en.html' });

  await evaluate(`${shadow}.querySelector('[data-sms-test-step="5"]').click()`);
  await waitFor(`${rightPath} === '/goip_sms_stat_en.html' && ${shadow}.querySelectorAll('[data-sms-test-step]').length === 2`, 'statistics guide');
  await evaluate(`(() => {
    const right = ${rightDocument};
    right.defaultView.__smsStatsClearClicks = 0;
    right.querySelectorAll('input[name="goip_sms_stat_clr"]').forEach((button) => {
      button.addEventListener('click', () => { right.defaultView.__smsStatsClearClicks += 1; });
    });
  })()`);
  const statsAttached = await evaluate(`({
    path: ${rightPath},
    current: ${shadow}.getElementById('sms-test-current').textContent,
    steps: ${shadow}.querySelectorAll('[data-sms-test-step]').length
  })`);
  const statsTargets = [];
  for (const step of [1, 2]) {
    await evaluate(`${shadow}.querySelector('[data-sms-test-step="${step}"]').click()`);
    statsTargets.push(await evaluate(`(() => {
      const right = ${rightDocument};
      const el = right.querySelector('.skyline-page-assistant-highlight');
      return {
        containsRange: Boolean(el && (el.matches('#ID_SmsStatisticsBox_Select') || el.querySelector('#ID_SmsStatisticsBox_Select'))),
        inStatsTable: Boolean(el && (el.matches('#ID_TabSmsStat') || el.closest('#ID_TabSmsStat'))),
        badge: right.querySelector('.skyline-page-assistant-step-badge')?.textContent || null
      };
    })()`));
  }
  const statsUnchanged = await evaluate(`({
    clearClicks: ${rightDocument}.defaultView.__smsStatsClearClicks || 0,
    path: ${rightPath}
  })`);
  assert.deepEqual(statsAttached, { path: '/goip_sms_stat_en.html', current: 'The real SMS statistics table is recognized. Check the range, Total and per-port values on the device page; the assistant never reads those values.', steps: 2 });
  assert.equal(statsTargets[0].containsRange, true);
  assert.equal(statsTargets[1].inStatsTable, true);
  assert.deepEqual(statsUnchanged, { clearClicks: 0, path: '/goip_sms_stat_en.html' });

  const english = await evaluate(`(() => ({
    title: ${shadow}.getElementById('view-title').textContent,
    step: ${shadow}.getElementById('sms-test-step-title').textContent,
    badge: ${rightDocument}.querySelector('.skyline-page-assistant-step-badge')?.textContent || null
  }))()`);
  assert.equal(english.title, 'Test SMS Guide');
  assert.equal(english.step, 'Verify port statistics');
  assert.equal(english.badge, 'Step 2 · Verify port statistics');
  await sleep(500);
  const screenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(new URL('./real-device-sms-test-check.png', import.meta.url), Buffer.from(screenshot.data, 'base64'));
  console.log(JSON.stringify({ initialForm, attached, targets, unchanged, statsAttached, statsTargets, statsUnchanged, english, events, screenshot: 'device-tools/real-device-sms-test-check.png' }, null, 2));
  console.log('PASS: initial SMS form is visible, statistics range and Total are located, and Send/Clear/ClearData remain untouched.');
} catch (error) {
  let context = null;
  try {
    context = await evaluate(`({ url: location.href, readyState: document.readyState, hasLogin: Boolean(document.querySelector('#accountID')), hasFrame: Boolean(document.querySelector('iframe')), bodyText: document.body?.innerText?.replace(/\\s+/g, ' ').trim().slice(0, 250) || '' })`);
  } catch (_) {}
  console.error(JSON.stringify({ failure: error.message, context }, null, 2));
  throw error;
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
}
