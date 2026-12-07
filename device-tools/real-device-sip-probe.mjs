// Real-device SIP guide acceptance: production extension, navigation and highlighting only.
// No form values are read or changed; no Submit is clicked. Optional credentials come from
// an explicitly authorized local transcript and are sent only to the named local device.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const port = process.argv[2] || '9448';
const base = (process.argv[3] || 'http://192.168.90.246').replace(/\/$/, '');
let username = process.env.SKYLINE_DEVICE_USER || '';
let password = process.env.SKYLINE_DEVICE_PASS || '';
if ((!username || !password) && process.argv[4]) {
  const transcript = await readFile(process.argv[4], 'utf8');
  const matches = Array.from(transcript.matchAll(/192\.168\.90\.246.{0,300}?账号[：:]\s*([A-Za-z0-9_.-]+).{0,100}?密码[：:]\s*([A-Za-z0-9!@#$%^&*_.-]+)/g));
  const credential = matches.at(-1);
  if (credential) {
    username = credential[1];
    password = credential[2];
  }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Same native form exchange as the repository's proven read-device-page.ps1.
// The returned cookie jar stays in memory and is never logged or persisted.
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
  if (!nonce) throw new Error('Native device login nonce was not found.');
  const digest = createHash('md5').update(`${username}:${password}:${nonce}`, 'ascii').digest('hex');
  const response = await fetch(loginUrl, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'User-Agent': userAgent,
      Referer: loginUrl,
      ...(jar.size ? { Cookie: cookieHeader() } : {})
    },
    body: new URLSearchParams({ nonce: '', encoded: `${username}:${digest}`, loginStatus: '-1' })
  });
  const result = await response.text();
  collect(response);
  if (!/ID_LoginStatus[\s\S]{0,300}value="0"/.test(result)) {
    throw new Error(`Native device HTTP login was not confirmed (HTTP ${response.status}).`);
  }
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
async function waitFor(expression, description, attempts = 120) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try { if (await evaluate(expression)) return; } catch (_) {}
    await sleep(100);
  }
  throw new Error(`Timed out: ${description}`);
}
const shadow = `document.querySelector('#skyline-page-assistant-host').shadowRoot`;
const rightDocument = `document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument`;
let loginAttempt = null;

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await waitFor(`location.origin === ${JSON.stringify(base)} && document.readyState === 'complete'`, 'initial device page load');
  if ((username && password) || await evaluate(`Boolean(document.querySelector('#accountID'))`)) {
    if (!username || !password) throw new Error('Device login is required; no authorized credential source was supplied.');
    const jar = await loginNativeHttp(await evaluate('navigator.userAgent'));
    await call('Network.enable');
    for (const [name, value] of jar) {
      await call('Network.setCookie', { name, value, url: base });
    }
    loginAttempt = { nativeHttpLoginConfirmed: true, sessionCookieCount: jar.size };
    await call('Page.navigate', { url: `${base}/main_en.html` });
  }
  await waitFor(`document.querySelector('#skyline-page-assistant-host')?.shadowRoot?.querySelector('[data-module-id="sip-registration"]')`, 'SIP module in production panel', 300);
  await evaluate(`${shadow}.querySelector('[data-module-id="sip-registration"] .d-open').click()`);
  await waitFor(`(() => {
    const right = ${rightDocument};
    return right.location.pathname === '/protocol_config_en.html'
      && !${shadow}.getElementById('sip-workspace').hidden
      && ${shadow}.querySelectorAll('[data-sip-step]').length === 6;
  })()`, 'production SIP guide workspace');

  const attached = await evaluate(`(() => {
    const right = ${rightDocument};
    right.defaultView.__sipGuideSubmitClicks = { basic: 0, accounts: 0 };
    right.defaultView.__sipGuideModeBefore = right.getElementById('ID_sip_reg').value;
    right.querySelector('#SipOtherConfigBox input[type="submit"]').addEventListener('click', () => { right.defaultView.__sipGuideSubmitClicks.basic += 1; });
    right.querySelector('#SipAccountsBox input[type="submit"]').addEventListener('click', () => { right.defaultView.__sipGuideSubmitClicks.accounts += 1; });
    return {
      path: right.location.pathname,
      title: ${shadow}.getElementById('view-title').textContent,
      current: ${shadow}.getElementById('sip-current').textContent,
      steps: ${shadow}.querySelectorAll('[data-sip-step]').length,
      panelHasAccountInputs: Boolean(${shadow}.querySelector('#sip-workspace input, #sip-workspace select')),
      guideVersion: ${shadow}.getElementById('shell-subtitle').textContent
    };
  })()`);
  const targets = [];
  for (const step of [1, 2, 3, 4, 5, 6]) {
    await evaluate(`${shadow}.querySelector('[data-sip-step="${step}"]').click()`);
    targets.push(await evaluate(`(() => {
      const right = ${rightDocument};
      const el = right.querySelector('.skyline-page-assistant-highlight');
      return {
        tag: el?.tagName || null,
        id: el?.id || null,
        type: el?.type || null,
        rowId: el?.closest('tr')?.id || null,
        boxId: el?.closest('.infoBox')?.id || null,
        tableId: el?.closest('table')?.id || null,
        containsSharedServer: Boolean(el && (el.matches('[name="sip_domain"]') || el.querySelector('[name="sip_domain"]'))),
        badge: right.querySelector('.skyline-page-assistant-step-badge')?.textContent || null
      };
    })()`));
  }
  const unchanged = await evaluate(`(() => {
    const right = ${rightDocument};
    return {
      submitClicks: { ...right.defaultView.__sipGuideSubmitClicks },
      modeUnchanged: right.getElementById('ID_sip_reg').value === right.defaultView.__sipGuideModeBefore,
      currentPath: right.location.pathname
    };
  })()`);
  assert.equal(attached.path, '/protocol_config_en.html');
  assert.equal(attached.title, 'SIP Registration Guide');
  assert.match(attached.current, /Registration \/ 注册/);
  assert.equal(attached.steps, 6);
  assert.equal(attached.panelHasAccountInputs, false);
  assert.equal(targets[0].id, 'ID_SipOtherConfigBox_Body');
  assert.equal(targets[1].id, 'ID_sip_reg');
  assert.equal(targets[2].rowId, 'ID_RegAcct');
  assert.equal(targets[3].containsSharedServer, true);
  assert.equal(targets[4].type, 'submit');
  assert.equal(targets[4].boxId, 'SipOtherConfigBox');
  assert.equal(targets[5].tableId, 'ID_TabSipAccounts');
  assert.deepEqual(unchanged, {
    submitClicks: { basic: 0, accounts: 0 },
    modeUnchanged: true,
    currentPath: '/protocol_config_en.html'
  });
  // Status badges are bilingual without changing the real field values or navigation.
  await evaluate(`${shadow}.getElementById('lang-en').click()`);
  const english = await evaluate(`(() => ({
    title: ${shadow}.getElementById('view-title').textContent,
    step: ${shadow}.getElementById('sip-step-title').textContent,
    badge: ${rightDocument}.querySelector('.skyline-page-assistant-step-badge')?.textContent || null
  }))()`);
  assert.equal(english.title, 'SIP Registration Guide');
  assert.equal(english.step, 'Save, reboot & check status');
  assert.match(english.badge, /^Step 6 · Check registration status in SIP Accounts$/);
  const screenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(new URL('./real-device-sip-check.png', import.meta.url), Buffer.from(screenshot.data, 'base64'));
  console.log(JSON.stringify({ attached, targets, unchanged, english, events, screenshot: 'device-tools/real-device-sip-check.png' }, null, 2));
  console.log('PASS: real-device production SIP guide located all six steps without reading fields or clicking Submit.');
} catch (error) {
  let context = null;
  try {
    context = await evaluate(`({
      url: location.href,
      readyState: document.readyState,
      hasAccount: Boolean(document.querySelector('#accountID')),
      hasPassword: Boolean(document.querySelector('#passwordID')),
      hasLoginButton: Boolean(document.querySelector('#btnLoginID')),
      loginStatus: document.querySelector('#ID_LoginStatus')?.value || null,
      hasSubmitFunction: typeof submitData === 'function',
      hasFrame: Boolean(document.querySelector('iframe')),
      bodyText: document.body?.innerText?.replace(/\\s+/g, ' ').trim().slice(0, 300) || ''
    })`);
  } catch (_) {}
  console.error(JSON.stringify({ failure: error.message, loginAttempt, context }, null, 2));
  throw error;
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
}
