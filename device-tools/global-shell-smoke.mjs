import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const port = process.argv[2] || '9334';
const project = fileURLToPath(new URL('../skyline-page-assistant', import.meta.url));
const artifacts = fileURLToPath(new URL('.', import.meta.url));
let topModelText = 'MP 664 eSIM V8.5';
let softwareVersion = '';
const menuPages = [
  'goip_imei', 'user_management', 'eims_settings', 'goip_sms', 'goip_sms_stat', 'goip_sms_ctl', 'smpp_config', 'protocol_config', 'phone_book', 'call_dur_ctl',
  'goip_calls_ctl', 'goip_talks_ctl', 'call_ctrl_setting', 'save_reboot'
];
const sections = ['Settings', 'SMS', 'System'].map((name) => `
  <div class="leftMenu">
    <div class="menuHdr" onclick="const sub=this.nextElementSibling;sub.style.display=sub.style.display==='none'?'block':'none'">${name}</div>
    <div class="menuSub" style="display:none">
      ${menuPages.filter((page) => {
        const section = page === 'save_reboot' ? 'System' : ((/^(?:goip_imei|protocol_config|phone_book|call_dur_ctl|goip_calls_ctl|goip_talks_ctl|call_ctrl_setting)$/.test(page)) ? 'Settings' : 'SMS');
        return section === name;
      }).map((page) => `<li><a href="${page}_cn.html" target="right" onclick="return true">${page}</a></li>`).join('')}
    </div>
  </div>`).join('');
const leftPage = `<!doctype html><html><head><meta charset="utf-8"><style>
body{font:12px sans-serif;background:#2b579a;color:white}.leftMenu{margin:10px}.menuHdr{cursor:pointer;font-weight:bold}.menuSub{margin:6px}.menuSub a{display:block;color:white;padding:5px}
.skyline-page-assistant-step-badge{position:fixed}</style></head><body>${sections}</body></html>`;
const imeiPage = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<form id="imeiTypeFormID" name="form1">
<input id="imeiDisplayType0_ID" type="radio" name="imeiDisplayType" value="0" checked>
<table id="ID_TabImeiList"><tbody>
<tr><td><input name="goip_imei(1.01)" value=""></td></tr>
<tr><td><input name="goip_imei(1.02)" value="867383058252281"></td></tr>
</tbody></table>
<span id="ID_SpanCopyImei">
<input type="button" value="复制" onclick="return false"><input type="button" value="清空" onclick="return false"><input type="button" value="自动补全" onclick="return false">
</span><input type="submit" value="提交" onclick="return false"></form></body></html>`;
const etmsPage = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div class="infoBox" id="EjoinRemMgmtBox"><form><div class="infoBoxBody" id="ID_EjoinRemMgmtBox_Body">
<label><input type="radio" value="0" name="ermc_enable" id="ID_ermc_enable0">NONE</label>
<label><input type="radio" value="1" name="ermc_enable" id="ID_ermc_enable1">ERMS</label>
<label><input type="radio" value="2" name="ermc_enable" id="ID_ermc_enable2" checked>ETMS</label>
<input id="ID_erms_ip" name="erms_ip" value="remote.tyhtsf.com">
<input id="ID_erms_port" name="erms_port" value="50000">
<input id="ID_ermc_username" name="ermc_username" value="testeSIM">
<input id="ID_ermc_password" name="ermc_password" type="password" value="">
<div id="ID_TdErmStatus"></div>
<div class="infoBoxBodyBtns"><input type="submit" value="确定" onclick="document.getElementById('ID_TdErmStatus').textContent='OK'; return false;"></div>
</div></form></div></body></html>`;
// 与真实页面一致：form 包裹 #ESN_Box，下拉有 id，服务器/用户名/密码输入框只有 name；
// Submit 后页面不重载、注册状态保持为空（必须保存重启后设备才会渲染状态）。
const eimsPage = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<form action="" method="post" name="form1"><div class="infoBox" id="ESN_Box"><div class="infoBoxBody" id="ID_ESN_Box_Body">
<table class="inputBox"><tbody>
<tr><td>服务器类型:</td><td><select name="esn_server_type" id="ID_esn_server_type">
<option value="0" selected>NONE</option><option value="1">EIMS</option><option value="2">EMDA</option></select></td></tr>
<tr><td>服务器地址:</td><td><input class="textValue" type="text" name="esn_server" value="" maxlength="64"/></td></tr>
<tr id="esn_ucp_tcp_tr_id"><td>UDP/TCP:</td><td><select name="esn_ucp_tcp" id="ID_esn_ucp_tcp">
<option value="0">UDP</option><option value="1" selected>TCP</option></select></td></tr>
<tr><td>用户名:</td><td><input class="textValue" type="text" name="esn_username" value="" maxlength="64"/></td></tr>
<tr><td>密码:</td><td><input class="textValue" type="password" name="esn_password" value="" maxlength="64"/></td></tr>
<tr><td>注册状态:</td><td id="ID_TdEsnStatus" class="inputValue2"></td></tr>
</tbody></table>
<div class="infoBoxBodyBtns"><input type="submit" value="确定" onclick="return false;"/><input type="reset" value="重置"/></div>
</div></div></form></body></html>`;
const sipPage = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<form name="form1"><div class="infoBox" id="SipOtherConfigBox"><div class="infoBoxBody" id="ID_SipOtherConfigBox_Body">
<table><tbody>
<tr><td>协议模式</td><td><select name="sip_reg" id="ID_sip_reg"><option value="0">Point-to-Point</option><option value="1" selected>Registration</option><option value="2">Multiple Port Support</option></select></td></tr>
<tr id="shared-encryption-row"><td>加密方式</td><td><select name="crypt_method"><option value="0" selected>NONE</option><option value="8">Security</option></select></td></tr>
<tr id="ID_RegTel"><td>号码</td><td><input name="sip_name(1)" value="1001"></td></tr>
<tr id="ID_RegAcct"><td>账号</td><td><input name="sip_id(1)" value="sip-user-must-stay"></td></tr>
<tr id="ID_RegPwd"><td>密码</td><td><input type="password" name="sip_pwd(1)" value="sip-secret-must-not-leak"></td></tr>
<tr id="shared-server-row"><td>SIP 服务器</td><td><input name="sip_domain" value="sip.example.com"></td></tr>
<tr><td>服务器端口</td><td><input name="sip_svrport" value="5060"></td></tr>
</tbody></table><div class="infoBoxBodyBtns"><input id="sip-basic-submit" type="submit" value="确定" onclick="window.__sipBasicSubmits=(window.__sipBasicSubmits||0)+1;return false;"></div>
</div></div></form>
<form name="form2"><div class="infoBox" id="SipAccountsBox"><div class="infoBoxBody" id="ID_SipAccountsBox_Body">
<table id="ID_TabSipAccounts"><thead><tr><th>端口</th><th>状态</th></tr></thead><tbody>
<tr id="sip-account-row"><td>1</td><td><input name="sip_port_svr(1)" value="per-port.example.com"></td><td title="Ready">Ready</td></tr>
<tr class="lastTr"><td>copy</td></tr>
</tbody></table><div class="infoBoxBodyBtns"><input id="sip-account-submit" type="submit" value="确定" onclick="window.__sipAccountSubmits=(window.__sipAccountSubmits||0)+1;return false;"></div>
</div></div></form></body></html>`;
const smsTestPage = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div style="height:1200px">SMS Inbox and automatic settings</div>
<div class="infoBox" id="GoipSendSmsBox"><form name="form3"><div class="infoBoxBody" id="ID_GoipSendSmsBox_Body">
<table><tbody>
<tr id="sms-test-port-row"><td>请选择端口</td><td><input type="checkbox" checked></td></tr>
<tr id="sms-test-recipient-row"><td>收件人列表</td><td><textarea id="goip_sms_dst" name="goip_sms_dst">recipient-must-not-leak</textarea></td></tr>
<tr id="sms-test-content-row"><td>发送的短信内容</td><td><textarea id="goip_sms_send" name="goip_sms_send">content-must-not-leak</textarea></td><td><input id="ID_BtnSend" type="submit" value="发送" onclick="window.__smsTestSendClicks=(window.__smsTestSendClicks||0)+1;return false;"></td></tr>
<tr id="sms-test-success-row"><td>发送成功的短信数</td><td><input name="goip_sms_sent" value="2"><input type="submit" value="清空" onclick="window.__smsTestClearClicks=(window.__smsTestClearClicks||0)+1;return false;"></td></tr>
<tr id="sms-test-failure-row"><td>发送失败的短信数</td><td><input name="goip_sms_sendfail" value="23"></td></tr>
</tbody></table></div></form></div></body></html>`;
const smsStatsPage = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div class="infoBox" id="SmsStatBox"><form name="form2"><div class="infoBoxBody" id="ID_SmsStatBox_Body">
<table class="listHead"><tr id="sms-stats-range-row"><td>Data List</td><td><input type="submit" value="ShowCur"><input type="submit" value="ShowAll"><input id="sms-stats-clear" type="submit" value="ClearData" onclick="window.__smsStatsClearClicks=(window.__smsStatsClearClicks||0)+1;return false;"><select id="ID_SmsStatisticsBox_Select"><option value="0">Last hour</option><option value="3">total</option></select></td></tr></table>
<table id="ID_TabSmsStat"><tbody><tr id="sms-stats-total-row"><td>Total</td><td>0</td><td>0</td><td>0</td><td>0</td></tr></tbody></table>
</div></form></div></body></html>`;
const smppPage = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<form name="smppBasic"><table><tbody>
<tr id="smpp-mode-row"><td>SMPP</td><td><select id="ID_smpp_enable" name="smpp_enable"><option value="0">NONE</option><option value="1">CLIENT</option><option value="2">SERVER</option></select></td></tr>
<tr id="smpp-listen-port-row"><td>Port</td><td><input name="smpp_port" value="2775"></td></tr>
</tbody></table>
<table id="ID_smppTableBox"><thead><tr><th>SMPP Account</th><th>Password</th><th>IP</th><th>Port</th><th>Status</th></tr></thead><tbody>
<tr><td><input value="smpp-account-must-not-leak"></td><td><input type="password" value="smpp-secret-must-not-leak"></td><td><input value="192.0.2.10"></td><td><input value="2775"></td><td>Idle</td></tr>
</tbody></table>
<input id="smpp-basic-submit" type="submit" value="Submit" onclick="window.__smppBasicSubmits=(window.__smppBasicSubmits||0)+1;return false;">
<input id="smpp-add" type="button" value="Add New" onclick="window.__smppAddClicks=(window.__smppAddClicks||0)+1;return false;">
<input id="smpp-delete" type="button" value="Delete" onclick="window.__smppDeleteClicks=(window.__smppDeleteClicks||0)+1;return false;">
</form>
<form name="smppAdvanced"><table><tbody><tr id="smpp-submit-response-row"><td>Submit Response</td><td><select id="ID_smpp_submit_resp" name="smpp_submit_resp"><option>Submitted</option><option>Sent</option></select></td></tr></tbody></table>
<input id="smpp-advanced-submit" type="submit" value="Submit" onclick="window.__smppAdvancedSubmits=(window.__smppAdvancedSubmits||0)+1;return false;"></form>
</body></html>`;
const pages = {
  '/main_cn.html': '<!doctype html><html><head><meta charset="utf-8"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0}</style></head><body><iframe src="mainindex_cn.html"></iframe></body></html>',
  '/mainindex_cn.html': `<!doctype html><html><frameset cols="*,1050,*"><frame name="top" src="main_top_cn.html"><frameset rows="96,*"><frame src="about:blank"><frameset cols="190,*"><frame name="left" src="main_left_cn.html"><frame name="right" src="initial_config_cn.html"></frameset></frameset><frame src="about:blank"></frameset></html>`,
  '/main_left_cn.html': leftPage,
  '/initial_config_cn.html': '<!doctype html><html><body>Initial configuration</body></html>',
  '/goip_imei_cn.html': imeiPage
};
menuPages.filter((page) => page !== 'goip_imei').forEach((page) => {
  pages[`/${page}_cn.html`] = `<!doctype html><html><body>${page}</body></html>`;
});
pages['/user_management_cn.html'] = etmsPage;
pages['/eims_settings_cn.html'] = eimsPage;
pages['/protocol_config_cn.html'] = sipPage;
pages['/goip_sms_cn.html'] = smsTestPage;
pages['/goip_sms_stat_cn.html'] = smsStatsPage;
pages['/smpp_config_cn.html'] = smppPage;

const server = http.createServer((request, response) => {
  if (request.url === '/main_top_cn.html') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(`<!doctype html><html><body><div class="top_info_link">${topModelText}</div></body></html>`);
    return;
  }
  if (request.url === '/get_parameter.html') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ dev_info: { sw_ver: softwareVersion } }));
    return;
  }
  const body = pages[request.url];
  if (!body) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(body);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/main_cn.html`;
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })).json();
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
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
async function waitFor(expression, attempts = 80) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      if (await evaluate(expression)) return;
    } catch (_) {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out: ${expression}`);
}
const shadow = `document.querySelector('#skyline-page-assistant-host').shadowRoot`;
const rightPath = `document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentWindow.location.pathname`;
const rightBody = `document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.body`;
const rightDocument = `document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument`;

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await waitFor(`document.readyState === 'complete' && document.querySelector('iframe')?.contentDocument?.querySelector('frame[name="right"]')?.contentDocument?.readyState === 'complete'`);
  await evaluate(await readFile(`${project}\\core\\imei.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\etms.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\eims.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\sip.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\sms-test.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\smpp.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\modules.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\device-profile.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\docs-data.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\core\\docs.js`, 'utf8'));
  await evaluate(await readFile(`${project}\\content\\panel.js`, 'utf8'));
  await evaluate(`
    globalThis.__profilePreference = 'auto';
    globalThis.__pending = {};
    globalThis.__uiPrefs = null;
    globalThis.__rebootReminders = [];
    globalThis.__rebootAddCalls = 0;
    globalThis.chrome = { runtime: {
      lastError: null,
      getURL(path) { return 'chrome-extension://smoke/' + path; },
      sendMessage(message, callback) {
        if (message.type === 'skyline.profile.get') callback({ ok: true, value: globalThis.__profilePreference });
        else if (message.type === 'skyline.profile.set') {
          globalThis.__profilePreference = message.value;
          callback({ ok: true, value: message.value });
        } else if (message.type === 'skyline.pending.get') callback({ ok: true, value: globalThis.__pending[message.key] });
        else if (message.type === 'skyline.pending.set') {
          globalThis.__pending[message.key] = message.value;
          callback({ ok: true, value: message.value });
        } else if (message.type === 'skyline.pending.remove') {
          delete globalThis.__pending[message.key];
          callback({ ok: true, value: null });
        } else if (message.type === 'skyline.ui.get') callback({ ok: true, value: globalThis.__uiPrefs });
        else if (message.type === 'skyline.ui.set') {
          globalThis.__uiPrefs = message.value;
          callback({ ok: true, value: message.value });
        } else if (message.type === 'skyline.reboot.get') callback({ ok: true, value: [...globalThis.__rebootReminders] });
        else if (message.type === 'skyline.reboot.add') {
          globalThis.__rebootAddCalls += 1;
          if (!['imei', 'etms-registration', 'eims-settings'].includes(message.value)) callback({ ok: false, error: 'invalid module' });
          else {
            if (!globalThis.__rebootReminders.includes(message.value)) globalThis.__rebootReminders.push(message.value);
            callback({ ok: true, value: [...globalThis.__rebootReminders] });
          }
        } else if (message.type === 'skyline.reboot.clear') {
          globalThis.__rebootReminders = [];
          callback({ ok: true, value: [] });
        } else callback({ ok: true, value: null });
      },
      onMessage: { addListener() {} }
    }};
    document.querySelectorAll('#skyline-page-assistant-host').forEach((host) => host.remove());
  `);
  await evaluate(await readFile(`${project}\\content\\controller.js`, 'utf8'));
  await waitFor(`${shadow}.querySelectorAll('[data-module-id]').length === 8 && ${shadow}.getElementById('profile-status').textContent === '自动：短信设备（MP）'`);
  const initial = await evaluate(`(() => ({
    hosts: document.querySelectorAll('#skyline-page-assistant-host').length,
    homeVisible: !${shadow}.getElementById('module-home').hidden,
    imeiHidden: ${shadow}.getElementById('imei-workspace').hidden,
    modules: ${shadow}.querySelectorAll('[data-module-id]').length,
    profile: ${shadow}.getElementById('profile-status').textContent,
    preference: ${shadow}.getElementById('profile-preference').value,
    panelRight: Math.round(document.querySelector('#skyline-page-assistant-host').getBoundingClientRect().right),
    viewportWidth: innerWidth
  }))()`);
  const screenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const screenshotPath = `${artifacts}global-shell-home.png`;
  await writeFile(screenshotPath, Buffer.from(screenshot.data, 'base64'));

  await evaluate(`(() => {
    const top = document.querySelector('iframe').contentDocument.querySelector('frame[name="top"]').contentDocument;
    top.querySelector('.top_info_link').textContent = 'sk GoIP16/512 Version: 6.9x';
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    left.querySelectorAll('a[target="right"]').forEach((link) => {
      if (['eims_settings_cn.html', 'goip_sms_ctl_cn.html'].includes(link.getAttribute('href'))) link.closest('li').classList.add('MenuOff');
    });
  })()`);
  await waitFor(`${shadow}.querySelectorAll('[data-module-id]').length === 13 && ${shadow}.getElementById('profile-status').textContent === '自动：语音设备（GoIP）'`);
  const automaticVoice = await evaluate(`(() => ({
    modules: ${shadow}.querySelectorAll('[data-module-id]').length,
    smsEntries: ${shadow}.querySelectorAll('[data-module-id="etms-registration"], [data-module-id="eims-settings"], [data-module-id="sms-test"], [data-module-id="sms-control"], [data-module-id="smpp-settings"]').length,
    voiceEntries: ${shadow}.querySelectorAll('[data-module-id="sip-registration"], [data-module-id="call-duration"], [data-module-id="call-count"], [data-module-id="talk-numbers"], [data-module-id="call-control"]').length,
    voiceNames: Array.from(${shadow}.querySelectorAll('[data-module-id="sip-registration"], [data-module-id="call-duration"], [data-module-id="call-count"], [data-module-id="talk-numbers"], [data-module-id="call-control"]'), (row) => row.querySelector('strong').textContent),
    status: ${shadow}.getElementById('profile-status').textContent
  }))()`);

  // 呼叫/通话次数：功能行保持 34px，短句与完整手册规则移到共享说明卡；悬停不得触发真实导航。
  await evaluate(`${shadow}.getElementById('fab').click()`);
  await evaluate(`${shadow}.querySelector('.fan-item.utility').click()`);
  await waitFor(`${shadow}.getElementById('ws').hidden === false && ${shadow}.getElementById('module-home').hidden === false`);
  const voiceHelpCollapsed = await evaluate(`(() => {
    const call = ${shadow}.querySelector('[data-module-id="call-count"]');
    const talk = ${shadow}.querySelector('[data-module-id="talk-numbers"]');
    return {
      callHeight: call.getBoundingClientRect().height,
      talkHeight: talk.getBoundingClientRect().height,
      inlineHelp: Boolean(call.querySelector('.module-help') || talk.querySelector('.module-help')),
      path: ${rightPath}
    };
  })()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="call-count"]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
  const callHelpExpanded = await evaluate(`(() => ({
    name: ${shadow}.getElementById('preview-name').textContent,
    desc: ${shadow}.getElementById('preview-desc').textContent,
    rules: ${shadow}.querySelectorAll('#preview-help li').length,
    text: ${shadow}.getElementById('preview-help').textContent,
    path: ${rightPath}
  }))()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="talk-numbers"]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
  const talkHelpExpanded = await evaluate(`(() => ({
    name: ${shadow}.getElementById('preview-name').textContent,
    desc: ${shadow}.getElementById('preview-desc').textContent,
    rules: ${shadow}.querySelectorAll('#preview-help li').length,
    text: ${shadow}.getElementById('preview-help').textContent,
    path: ${rightPath}
  }))()`);
  const voiceHelpScreenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const voiceHelpScreenshotPath = `${artifacts}voice-limit-help.png`;
  await writeFile(voiceHelpScreenshotPath, Buffer.from(voiceHelpScreenshot.data, 'base64'));
  await evaluate(`${shadow}.getElementById('lang-en').click()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="call-count"]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
  const callEnglish = await evaluate(`(() => ({
    desc: ${shadow}.getElementById('preview-desc').textContent,
    text: ${shadow}.getElementById('preview-help').textContent
  }))()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="talk-numbers"]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
  const talkEnglish = await evaluate(`(() => ({
    desc: ${shadow}.getElementById('preview-desc').textContent,
    text: ${shadow}.getElementById('preview-help').textContent
  }))()`);
  const voiceHelpEnglish = {
    callDesc: callEnglish.desc,
    talkDesc: talkEnglish.desc,
    callText: callEnglish.text,
    talkText: talkEnglish.text
  };
  await evaluate(`${shadow}.getElementById('lang-zh').click()`);

  await evaluate(`${shadow}.querySelector('[data-module-id="talk-numbers"]').click()`);
  await waitFor(`${rightPath} === '/goip_talks_ctl_cn.html' && ${rightBody}`);
  const talkNumberNavigation = await evaluate(`(() => ({
    path: ${rightPath},
    body: document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.body.textContent,
    result: ${shadow}.getElementById('result').textContent
  }))()`);
  const fixedAfterNavigation = await evaluate(`(() => ({
    fixed: ${shadow}.querySelector('.d-row.previewing')?.dataset.moduleId || null,
    name: ${shadow}.getElementById('preview-name').textContent,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    manualLink: Boolean(${shadow}.querySelector('#preview-help .link-button')),
    path: ${rightPath}
  }))()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="call-count"]').click()`);
  await waitFor(`${rightPath} === '/goip_calls_ctl_cn.html' && ${rightBody}`);
  const callCountNavigation = await evaluate(`(() => ({
    path: ${rightPath},
    body: document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.body.textContent,
    result: ${shadow}.getElementById('result').textContent
  }))()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="call-duration"]').click()`);
  await waitFor(`${rightPath} === '/call_dur_ctl_cn.html' && ${rightBody}`);
  const callDurationNavigation = await evaluate(`(() => ({
    path: ${rightPath},
    body: document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.body.textContent,
    result: ${shadow}.getElementById('result').textContent
  }))()`);
  await evaluate(`${shadow}.querySelector('[data-module-id="call-control"]').click()`);
  await waitFor(`${rightPath} === '/call_ctrl_setting_cn.html' && ${rightBody}`);
  const callControlNavigation = await evaluate(`(() => ({
    path: ${rightPath},
    body: document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.body.textContent,
    result: ${shadow}.getElementById('result').textContent
  }))()`);
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentWindow.location.href = 'initial_config_cn.html'`);
  await waitFor(`${rightPath} === '/initial_config_cn.html'`);

  // SIP 三种模式各自成流程；只定位真实字段/菜单，绝不代填、代提交或代删电话本。
  await evaluate(`${shadow}.querySelector('[data-module-id="sip-registration"]').click()`);
  await waitFor(`${rightPath} === '/protocol_config_cn.html' && !${shadow}.getElementById('sip-workspace').hidden`);
  const sipAttached = await evaluate(`(() => ({
    title: ${shadow}.getElementById('view-title').textContent,
    current: ${shadow}.getElementById('sip-current').textContent,
    steps: ${shadow}.querySelectorAll('[data-sip-step]').length,
    firstStep: ${shadow}.getElementById('sip-step-title').textContent,
    panelHasAccountInputs: Boolean(${shadow}.querySelector('#sip-workspace input, #sip-workspace select')),
    panelText: ${shadow}.getElementById('sip-workspace').textContent
  }))()`);
  async function sipTarget(step) {
    await evaluate(`${shadow}.querySelector('[data-sip-step="${step}"]').click()`);
    return evaluate(`(() => {
      const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
      const el = right.querySelector('.skyline-page-assistant-highlight');
      return el?.id || el?.closest('tr')?.id || el?.closest('table')?.id || null;
    })()`);
  }
  async function setSipMode(mode, modeText, stepCount) {
    await evaluate(`(() => {
      const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
      right.getElementById('ID_sip_reg').value = '${mode}';
    })()`);
    await waitFor(`${shadow}.getElementById('sip-current').textContent.includes('${modeText}')
      && ${shadow}.querySelectorAll('[data-sip-step]').length === ${stepCount}
      && ${shadow}.querySelector('[data-sip-step="1"]').getAttribute('aria-current') === 'step'`);
    return evaluate(`({
      current: ${shadow}.getElementById('sip-current').textContent,
      steps: ${shadow}.querySelectorAll('[data-sip-step]').length,
      firstStep: ${shadow}.getElementById('sip-step-title').textContent,
      text: ${shadow}.getElementById('sip-workspace').textContent
    })`);
  }
  const sipSharedTargets = [];
  for (const step of [1, 2, 3, 4, 5, 7]) sipSharedTargets.push(await sipTarget(step));

  const sipP2pState = await setSipMode(0, '点对点', 7);
  const sipP2pTargets = [];
  for (const step of [1, 2, 3, 5, 7]) sipP2pTargets.push(await sipTarget(step));
  await evaluate(`(() => {
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    globalThis.__sipPhoneBookClicks = 0;
    globalThis.__sipSaveRebootClicks = 0;
    left.querySelector('a[href="phone_book_cn.html"]').addEventListener('click', () => { globalThis.__sipPhoneBookClicks += 1; });
    left.querySelector('a[href="save_reboot_cn.html"]').addEventListener('click', () => { globalThis.__sipSaveRebootClicks += 1; });
  })()`);
  await evaluate(`${shadow}.querySelector('[data-sip-step="4"]').click()`);
  const sipPhoneBookGuide = await evaluate(`(() => {
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    return {
      badge: left.querySelector('.skyline-page-assistant-step-badge')?.textContent || null,
      result: ${shadow}.getElementById('result').textContent,
      phoneBookClicks: globalThis.__sipPhoneBookClicks,
      path: ${rightPath}
    };
  })()`);
  await evaluate(`${shadow}.querySelector('[data-sip-step="6"]').click()`);
  const sipP2pRebootGuide = await evaluate(`(() => {
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    return {
      badge: left.querySelector('.skyline-page-assistant-step-badge')?.textContent || null,
      result: ${shadow}.getElementById('result').textContent,
      saveRebootClicks: globalThis.__sipSaveRebootClicks
    };
  })()`);

  const sipPerPortState = await setSipMode(2, '多端口注册', 6);
  const sipPerPortTargets = [];
  const sipPerPortGuidance = [];
  for (const step of [1, 2, 3, 4, 6]) {
    sipPerPortTargets.push(await sipTarget(step));
    sipPerPortGuidance.push(await evaluate(`${shadow}.getElementById('sip-step-description').textContent`));
  }

  await setSipMode(1, 'Registration', 7);
  await evaluate(`${shadow}.getElementById('reboot-guide').click()`);
  const sipRebootGuide = await evaluate(`(() => {
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    return {
      badge: left.querySelector('.skyline-page-assistant-step-badge')?.textContent || null,
      result: ${shadow}.getElementById('result').textContent,
      saveRebootClicks: globalThis.__sipSaveRebootClicks,
      path: ${rightPath}
    };
  })()`);
  const sipUnchanged = await evaluate(`(() => {
    const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
    return {
      basicSubmitClicks: right.defaultView.__sipBasicSubmits || 0,
      accountSubmitClicks: right.defaultView.__sipAccountSubmits || 0,
      account: right.querySelector('[name="sip_id(1)"]').value,
      password: right.querySelector('[name="sip_pwd(1)"]').value,
      server: right.querySelector('[name="sip_domain"]').value,
      reminderCount: globalThis.__rebootReminders.length,
      phoneBookClicks: globalThis.__sipPhoneBookClicks,
      saveRebootClicks: globalThis.__sipSaveRebootClicks
    };
  })()`);
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentWindow.location.href = 'initial_config_cn.html'`);
  await waitFor(`${rightPath} === '/initial_config_cn.html'`);

  softwareVersion = '516-609-924-941-100-000';
  await evaluate(`(() => {
    const top = document.querySelector('iframe').contentDocument.querySelector('frame[name="top"]').contentDocument;
    top.querySelector('.top_info_link').textContent = 'TOP 192.168.90.242';
  })()`);
  await waitFor(`${shadow}.querySelectorAll('[data-module-id]').length === 13 && ${shadow}.getElementById('profile-status').textContent === '自动：语音设备（516）'`);
  const softwareFallback = await evaluate(`(() => ({
    modules: ${shadow}.querySelectorAll('[data-module-id]').length,
    status: ${shadow}.getElementById('profile-status').textContent
  }))()`);

  await evaluate(`(() => {
    const select = ${shadow}.getElementById('profile-preference');
    select.value = 'voice';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitFor(`${shadow}.querySelectorAll('[data-module-id]').length === 13 && globalThis.__profilePreference === 'voice'`);
  const manualVoice = await evaluate(`(() => ({
    modules: ${shadow}.querySelectorAll('[data-module-id]').length,
    status: ${shadow}.getElementById('profile-status').textContent,
    saved: globalThis.__profilePreference
  }))()`);

  await evaluate(`(() => {
    const select = ${shadow}.getElementById('profile-preference');
    select.value = 'sms';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitFor(`${shadow}.querySelectorAll('[data-module-id]').length === 8 && globalThis.__profilePreference === 'sms'`);
  const manualSms = await evaluate(`(() => ({
    modules: ${shadow}.querySelectorAll('[data-module-id]').length,
    status: ${shadow}.getElementById('profile-status').textContent,
    saved: globalThis.__profilePreference
  }))()`);

  await evaluate(`(() => {
    const top = document.querySelector('iframe').contentDocument.querySelector('frame[name="top"]').contentDocument;
    top.querySelector('.top_info_link').textContent = 'MP 664 eSIM V8.5';
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    left.querySelectorAll('a[target="right"]').forEach((link) => link.closest('li').classList.remove('MenuOff'));
    const select = ${shadow}.getElementById('profile-preference');
    select.value = 'auto';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitFor(`${shadow}.querySelectorAll('[data-module-id]').length === 8 && ${shadow}.getElementById('profile-status').textContent === '自动：短信设备（MP）' && globalThis.__profilePreference === 'auto'`);
  const restoredAuto = await evaluate(`(() => ({
    modules: ${shadow}.querySelectorAll('[data-module-id]').length,
    status: ${shadow}.getElementById('profile-status').textContent,
    saved: globalThis.__profilePreference
  }))()`);

  // 测试短信：5 步只读定位；说明/指导切换不重导航，Send/Clear 均不得被调用。
  await evaluate(`${shadow}.querySelector('[data-module-id="sms-test"] .d-open').click()`);
  await waitFor(`${rightPath} === '/goip_sms_cn.html' && !${shadow}.getElementById('sms-test-workspace').hidden`);
  await waitFor(`(() => {
    const right = ${rightDocument};
    const rect = right.getElementById('sms-test-port-row').getBoundingClientRect();
    return right.defaultView.scrollY > 0 && rect.top < right.defaultView.innerHeight && rect.bottom > 0;
  })()`);
  const smsTestInitialForm = await evaluate(`(() => {
    const right = ${rightDocument};
    const rect = right.getElementById('sms-test-port-row').getBoundingClientRect();
    return { scrollY: right.defaultView.scrollY, visible: rect.top < right.defaultView.innerHeight && rect.bottom > 0 };
  })()`);
  const smsTestAttached = await evaluate(`({
    title: ${shadow}.getElementById('view-title').textContent,
    current: ${shadow}.getElementById('sms-test-current').textContent,
    steps: ${shadow}.querySelectorAll('[data-sms-test-step]').length,
    hasOwnInputs: Boolean(${shadow}.querySelector('#sms-test-workspace input, #sms-test-workspace select, #sms-test-workspace textarea')),
    panelText: ${shadow}.getElementById('sms-test-workspace').textContent
  })`);
  const smsTestTargets = [];
  for (const step of [1, 2, 3, 4]) {
    await evaluate(`${shadow}.querySelector('[data-sms-test-step="${step}"]').click()`);
    smsTestTargets.push(await evaluate(`(() => {
      const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
      const el = right.querySelector('.skyline-page-assistant-highlight');
      return el?.id || el?.closest('tr')?.id || null;
    })()`));
  }
  const smsTestUnchanged = await evaluate(`(() => {
    const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
    const stage = right.getElementById('skyline-page-assistant-spotlight');
    const stageStyle = stage && right.defaultView.getComputedStyle(stage);
    return {
      sendClicks: right.defaultView.__smsTestSendClicks || 0,
      clearClicks: right.defaultView.__smsTestClearClicks || 0,
      recipient: right.getElementById('goip_sms_dst').value,
      content: right.getElementById('goip_sms_send').value,
      sent: right.querySelector('[name="goip_sms_sent"]').value,
      failed: right.querySelector('[name="goip_sms_sendfail"]').value,
      reminderCount: globalThis.__rebootReminders.length,
      spotlight: Boolean(stage),
      cutout: Boolean(stage && stage.querySelector('.skyline-page-assistant-spotlight-cutout')),
      dangerRings: stage ? stage.querySelectorAll('.skyline-page-assistant-danger-ring').length : 0,
      pointerEvents: stageStyle ? stageStyle.pointerEvents : null
    };
  })()`);
  const cancelGuideVisible = await evaluate(`${shadow}.getElementById('cancel-guide').hidden === false`);
  await evaluate(`${shadow}.querySelector('#guide-panel [data-workspace-tab="details"]').click()`);
  const smsTestDetails = await evaluate(`({
    name: ${shadow}.getElementById('preview-name').textContent,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden
  })`);
  await evaluate(`${shadow}.getElementById('preview-open').click()`);
  const smsTestReturned = await evaluate(`({
    step: ${shadow}.getElementById('sms-test-step-count').textContent,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    path: ${rightPath}
  })`);
  await evaluate(`${shadow}.querySelector('[data-sms-test-step="5"]').click()`);
  await waitFor(`${rightPath} === '/goip_sms_stat_cn.html' && ${shadow}.getElementById('result').textContent.includes('已打开短信统计页面')`);
  const smsStatsSimple = await evaluate(`({
    path: ${rightPath},
    workspaceHidden: ${shadow}.getElementById('sms-test-workspace').hidden,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    result: ${shadow}.getElementById('result').textContent
  })`);
  const smsStatsUnchanged = await evaluate(`(() => {
    const right = ${rightDocument};
    return { clearClicks: right.defaultView.__smsStatsClearClicks || 0, path: right.location.pathname };
  })()`);
  await evaluate(`${shadow}.getElementById('lang-en').click()`);
  const smsTestEnglish = await evaluate(`({
    workspaceHidden: ${shadow}.getElementById('sms-test-workspace').hidden,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    previewHidden: ${shadow}.getElementById('module-preview').hidden
  })`);
  await evaluate(`${shadow}.getElementById('lang-zh').click()`);

  // SMPP：7 步只读定位；Client/Server 说明不生成自己的配置表单，所有真实操作按钮保持零点击。
  await evaluate(`${shadow}.querySelector('[data-module-id="smpp-settings"] .d-open').click()`);
  await waitFor(`${rightPath} === '/smpp_config_cn.html' && !${shadow}.getElementById('smpp-workspace').hidden`);
  const smppAttached = await evaluate(`({
    title: ${shadow}.getElementById('view-title').textContent,
    current: ${shadow}.getElementById('smpp-current').textContent,
    steps: ${shadow}.querySelectorAll('[data-smpp-step]').length,
    hasOwnInputs: Boolean(${shadow}.querySelector('#smpp-workspace input, #smpp-workspace select, #smpp-workspace textarea')),
    panelText: ${shadow}.getElementById('smpp-workspace').textContent
  })`);
  const smppTargets = [];
  const smppGuidance = [];
  for (const step of [1, 2, 3, 4, 5, 6, 7]) {
    await evaluate(`${shadow}.querySelector('[data-smpp-step="${step}"]').click()`);
    smppTargets.push(await evaluate(`${rightDocument}.querySelector('.skyline-page-assistant-highlight')?.id || null`));
    smppGuidance.push(await evaluate(`${shadow}.getElementById('smpp-step-description').textContent`));
  }
  await evaluate(`${shadow}.querySelector('#guide-panel [data-workspace-tab="details"]').click()`);
  const smppDetails = await evaluate(`({
    name: ${shadow}.getElementById('preview-name').textContent,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    path: ${rightPath}
  })`);
  await evaluate(`${shadow}.getElementById('preview-open').click()`);
  const smppReturned = await evaluate(`({
    step: ${shadow}.getElementById('smpp-step-count').textContent,
    guideHidden: ${shadow}.getElementById('guide-panel').hidden,
    path: ${rightPath}
  })`);
  await evaluate(`${shadow}.getElementById('lang-en').click()`);
  const smppEnglish = await evaluate(`({
    steps: ${shadow}.querySelectorAll('[data-smpp-step]').length,
    badge: ${rightDocument}.querySelector('.skyline-page-assistant-step-badge')?.textContent || '',
    value: ${shadow}.getElementById('smpp-current-value').textContent
  })`);
  await evaluate(`${shadow}.getElementById('lang-zh').click()`);
  const smppUnchanged = await evaluate(`(() => {
    const right = ${rightDocument};
    return {
      basicSubmits: right.defaultView.__smppBasicSubmits || 0,
      advancedSubmits: right.defaultView.__smppAdvancedSubmits || 0,
      addClicks: right.defaultView.__smppAddClicks || 0,
      deleteClicks: right.defaultView.__smppDeleteClicks || 0,
      account: right.querySelector('#ID_smppTableBox input').value,
      password: right.querySelector('#ID_smppTableBox input[type="password"]').value,
      reminderCount: globalThis.__rebootReminders.length
    };
  })()`);
  await evaluate(`${shadow}.getElementById('spotlight-toggle').click()`);
  await waitFor(`globalThis.__uiPrefs && globalThis.__uiPrefs.spotlight === false`);
  await evaluate(`${rightDocument}.defaultView.scrollBy(0, 1)`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const spotlightOff = await evaluate(`(() => {
    const right = ${rightDocument};
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    return {
      saved: globalThis.__uiPrefs.spotlight,
      highlight: Boolean(right.querySelector('.skyline-page-assistant-highlight')),
      badge: Boolean(right.querySelector('.skyline-page-assistant-step-badge')),
      spotlight: Boolean(right.getElementById('skyline-page-assistant-spotlight') || left.getElementById('skyline-page-assistant-spotlight'))
    };
  })()`);
  await evaluate(`${shadow}.getElementById('spotlight-toggle').click()`);
  await waitFor(`globalThis.__uiPrefs && globalThis.__uiPrefs.spotlight === true && ${rightDocument}.getElementById('skyline-page-assistant-spotlight')`);
  const diagnosticsReport = await evaluate(`(async () => {
    const original = URL.createObjectURL;
    let captured = null;
    URL.createObjectURL = (blob) => { captured = blob; return original(blob); };
    ${shadow}.getElementById('guide-diagnostics-export').click();
    const text = captured ? await captured.text() : '';
    URL.createObjectURL = original;
    return { text, result: ${shadow}.getElementById('result').textContent };
  })()`);
  await evaluate(`${shadow}.getElementById('cancel-guide').click()`);
  const guideCancelled = await evaluate(`(() => {
    const right = ${rightDocument};
    return {
      wsHidden: ${shadow}.getElementById('ws').hidden,
      guideHidden: ${shadow}.getElementById('guide-panel').hidden,
      highlight: Boolean(right.querySelector('.skyline-page-assistant-highlight')),
      badge: Boolean(right.querySelector('.skyline-page-assistant-step-badge')),
      spotlight: Boolean(right.getElementById('skyline-page-assistant-spotlight')),
      submits: (right.defaultView.__smppBasicSubmits || 0) + (right.defaultView.__smppAdvancedSubmits || 0)
    };
  })()`);
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentWindow.location.href = 'initial_config_cn.html'`);
  await waitFor(`${rightPath} === '/initial_config_cn.html'`);

  softwareVersion = '';
  await evaluate(`(() => {
    const top = document.querySelector('iframe').contentDocument.querySelector('frame[name="top"]').contentDocument;
    top.querySelector('.top_info_link').textContent = 'TOP 192.168.90.242';
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    left.querySelectorAll('a[target="right"]').forEach((link) => link.closest('li').classList.add('MenuOff'));
    const select = ${shadow}.getElementById('profile-preference');
    select.value = 'voice';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    select.value = 'auto';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitFor(`${shadow}.querySelectorAll('[data-module-id]').length === 13 && ${shadow}.getElementById('profile-status').textContent === '自动：未识别' && globalThis.__profilePreference === 'auto'`);
  const unknownFallback = await evaluate(`(() => ({
    ids: Array.from(${shadow}.querySelectorAll('[data-module-id]'), (button) => button.dataset.moduleId),
    status: ${shadow}.getElementById('profile-status').textContent
  }))()`);

  await evaluate(`(() => {
    const top = document.querySelector('iframe').contentDocument.querySelector('frame[name="top"]').contentDocument;
    top.querySelector('.top_info_link').textContent = 'MP 664 eSIM V8.5';
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    left.querySelectorAll('a[target="right"]').forEach((link) => link.closest('li').classList.remove('MenuOff'));
  })()`);
  await waitFor(`${shadow}.querySelectorAll('[data-module-id]').length === 8 && ${shadow}.getElementById('profile-status').textContent === '自动：短信设备（MP）'`);

  await evaluate(`${shadow}.querySelector('[data-module-id="imei"]').click()`);
  await waitFor(`${rightPath} === '/goip_imei_cn.html' && !${shadow}.getElementById('imei-workspace').hidden`);
  const imeiAttached = await evaluate(`(() => ({
    path: ${rightPath},
    ports: ${shadow}.getElementById('port-select').options.length,
    homeHidden: ${shadow}.getElementById('module-home').hidden
  }))()`);

  await evaluate(`
    ${shadow}.getElementById('imei-input').value = '86738305825352';
    ${shadow}.getElementById('change-form').requestSubmit();
    ${shadow}.getElementById('back-modules').click();
  `);
  const guarded = await evaluate(`(() => ({
    workspaceVisible: !${shadow}.getElementById('imei-workspace').hidden,
    previewVisible: !${shadow}.getElementById('preview').hidden,
    message: ${shadow}.getElementById('result').textContent,
    reminderCount: globalThis.__rebootReminders.length
  }))()`);
  await evaluate(`${shadow}.getElementById('cancel-preview').click()`);
  await evaluate(`
    ${shadow}.getElementById('change-form').requestSubmit();
    ${shadow}.getElementById('execute-button').click();
  `);
  await waitFor(`${shadow}.getElementById('result').textContent.includes('正在点击真实 Submit')`);
  await waitFor(`globalThis.__rebootReminders.includes('imei') && !${shadow}.getElementById('reboot-card').hidden`);
  const imeiRebootCard = await evaluate(`(() => ({
    title: ${shadow}.getElementById('reboot-card-title')?.textContent || ${shadow}.querySelector('#reboot-card .reboot-title').textContent,
    text: ${shadow}.getElementById('reboot-card-text').textContent,
    result: ${shadow}.getElementById('result').textContent,
    saved: [...globalThis.__rebootReminders],
    mark: ${shadow}.getElementById('reboot-mark').textContent
  }))()`);
  await evaluate(`${shadow}.getElementById('reboot-card-later').click()`);
  const imeiRebootLater = await evaluate(`(() => ({
    cardHidden: ${shadow}.getElementById('reboot-card').hidden,
    result: ${shadow}.getElementById('result').textContent,
    saved: [...globalThis.__rebootReminders],
    markVisible: ${shadow}.getElementById('fab-zone').classList.contains('has-reboot'),
    mark: ${shadow}.getElementById('reboot-mark').textContent
  }))()`);
  await evaluate(`${shadow}.getElementById('back-modules').click()`);
  await waitFor(`!${shadow}.getElementById('module-home').hidden`);
  const attemptedNavigation = await evaluate(`(() => ({
    path: ${rightPath},
    homeVisible: !${shadow}.getElementById('module-home').hidden,
    previewHidden: ${shadow}.getElementById('module-preview').hidden,
    previewName: ${shadow}.getElementById('preview-name').textContent,
    manualLink: Boolean(${shadow}.querySelector('#preview-help .link-button'))
  }))()`);
  const imeiReminderCenter = await evaluate(`(() => ({
    visible: !${shadow}.getElementById('reboot-center').hidden,
    title: ${shadow}.getElementById('reboot-center-title').textContent,
    names: ${shadow}.getElementById('reboot-center-names').textContent,
    cardHidden: ${shadow}.getElementById('reboot-card').hidden
  }))()`);

  await evaluate(`${shadow}.querySelector('[data-module-id="etms-registration"]').click()`);
  await waitFor(`${rightPath} === '/user_management_cn.html'`);
  const etmsNavigation = await evaluate(`(() => ({
    path: ${rightPath},
    active: ${shadow}.querySelector('[data-module-id="etms-registration"]').classList.contains('active'),
    moduleName: ${shadow}.querySelector('[data-module-id="etms-registration"] strong').textContent
  }))()`);
  await waitFor(`${shadow}.getElementById('etms-workspace').hidden === false && ${shadow}.getElementById('etms-current').textContent.includes('remote.tyhtsf.com:50000')`);
  const etmsAttached = await evaluate(`(() => ({
    workspaceVisible: !${shadow}.getElementById('etms-workspace').hidden,
    current: ${shadow}.getElementById('etms-current').textContent,
    panelFormRemoved: !${shadow}.getElementById('etms-server') && !${shadow}.getElementById('etms-port')
      && !${shadow}.getElementById('etms-account') && !${shadow}.getElementById('etms-password')
  }))()`);
  // 长说明默认只占一行；点击后展开完整说明，并随面板语言切换
  const etmsHelpCollapsed = await evaluate(`(() => {
    const help = ${shadow}.getElementById('etms-help');
    const summary = help.querySelector('summary');
    return { open: help.open, summary: summary.textContent, compact: help.getBoundingClientRect().height <= summary.getBoundingClientRect().height + 2 };
  })()`);
  await evaluate(`${shadow}.querySelector('#etms-help summary').click()`);
  const etmsHelpExpanded = await evaluate(`(() => {
    const help = ${shadow}.getElementById('etms-help');
    return { open: help.open, expanded: help.getBoundingClientRect().height > help.querySelector('summary').getBoundingClientRect().height + 20, text: help.querySelector('.notice').textContent };
  })()`);
  await evaluate(`${shadow}.getElementById('lang-en').click()`);
  const etmsHelpEnglish = await evaluate(`(() => {
    const help = ${shadow}.getElementById('etms-help');
    return { summary: help.querySelector('summary').textContent, text: help.querySelector('.notice').textContent };
  })()`);
  await evaluate(`${shadow}.getElementById('lang-zh').click()`);
  await evaluate(`${shadow}.querySelector('#etms-help summary').click()`);
  const etmsHelpReclosed = await evaluate(`${shadow}.getElementById('etms-help').open`);
  // 设备页面异步刷新 ETMS 状态（readErmStatus），工作区应自动同步显示，无需重新附加
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.getElementById('ID_TdErmStatus').textContent = 'OK'`);
  await waitFor(`${shadow}.getElementById('etms-current').textContent.includes('状态 OK')`);
  const etmsAsyncStatus = await evaluate(`${shadow}.getElementById('etms-current').textContent`);
  // 真实密码框为空时，预览必须失败且不显示预览；密码只能在真实表单填写
  await evaluate(`${shadow}.getElementById('etms-preview-button').click()`);
  await waitFor(`${shadow}.getElementById('result').textContent.includes('请先在真实表单中填写 ETMS 密码')`);
  const etmsEmptyPassword = await evaluate(`(() => ({
    result: ${shadow}.getElementById('result').textContent,
    previewHidden: ${shadow}.getElementById('etms-preview').hidden
  }))()`);
  // 用户直接在设备真实表单填写密码，扩展只检查非空、不读取内容
  await evaluate(`(() => {
    const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
    right.getElementById('ID_ermc_password').value = 'secret';
  })()`);
  await evaluate(`${shadow}.getElementById('etms-preview-button').click()`);
  await waitFor(`${shadow}.getElementById('etms-preview').hidden === false`);
  const etmsPreview = await evaluate(`(() => ({
    text: ${shadow}.getElementById('etms-preview').textContent,
    passwordLabel: ${shadow}.getElementById('etms-preview-password').textContent
  }))()`);
  await evaluate(`${shadow}.getElementById('etms-execute-button').click()`);
  await waitFor(`${shadow}.getElementById('result').textContent.includes('ETMS 注册状态已回读为 OK')`);
  const etmsResult = await evaluate(`(() => {
    const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
    return {
      result: ${shadow}.getElementById('result').textContent,
      pending: globalThis.__pending['skyline.etms.pending'] || null,
      realPasswordKept: right.getElementById('ID_ermc_password').value,
      status: right.getElementById('ID_TdErmStatus').textContent,
      reminders: [...globalThis.__rebootReminders],
      rebootCardVisible: !${shadow}.getElementById('reboot-card').hidden
    };
  })()`);
  await evaluate(`${shadow}.getElementById('etms-preview-button').click()`);
  await waitFor(`${shadow}.getElementById('etms-preview').hidden === false`);
  await evaluate(`${shadow}.getElementById('etms-execute-button').click()`);
  await waitFor(`globalThis.__rebootAddCalls === 3 && globalThis.__rebootReminders.length === 2`);
  const etmsReminderDedup = await evaluate(`(() => ({
    saved: [...globalThis.__rebootReminders],
    addCalls: globalThis.__rebootAddCalls,
    cardVisible: !${shadow}.getElementById('reboot-card').hidden
  }))()`);

  // —— EIMS 注册指导：真实表单直填，提交后必须保存重启才能看到注册状态 ——
  await evaluate(`${shadow}.querySelector('[data-module-id="eims-settings"]').click()`);
  await waitFor(`${rightPath} === '/eims_settings_cn.html'`);
  const eimsNavigation = await evaluate(`(() => ({
    path: ${rightPath},
    active: ${shadow}.querySelector('[data-module-id="eims-settings"]').classList.contains('active'),
    moduleName: ${shadow}.querySelector('[data-module-id="eims-settings"] strong').textContent
  }))()`);
  await waitFor(`${shadow}.getElementById('eims-workspace').hidden === false && ${shadow}.getElementById('eims-current').textContent.includes('EIMS')`);
  const eimsAttached = await evaluate(`(() => {
    const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
    return {
      workspaceVisible: !${shadow}.getElementById('eims-workspace').hidden,
      current: ${shadow}.getElementById('eims-current').textContent,
      realType: right.getElementById('ID_esn_server_type').value,
      serverUnchanged: right.querySelector('[name="esn_server"]').value === '',
      usernameUnchanged: right.querySelector('[name="esn_username"]').value === '',
      passwordUnchanged: right.querySelector('[name="esn_password"]').value === '',
      panelFormRemoved: !${shadow}.getElementById('eims-server') && !${shadow}.getElementById('eims-password'),
      helpOpen: ${shadow}.getElementById('eims-help').open,
      helpCompact: ${shadow}.getElementById('eims-help').getBoundingClientRect().height <= ${shadow}.querySelector('#eims-help summary').getBoundingClientRect().height + 2
    };
  })()`);
  // 若客户把类型改回 NONE，预览仍必须失败
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.getElementById('ID_esn_server_type').value = '0'`);
  await evaluate(`${shadow}.getElementById('eims-preview-button').click()`);
  await waitFor(`${shadow}.getElementById('result').textContent.includes('EIMS') && ${shadow}.getElementById('result').textContent.includes('类型')`);
  const eimsWrongType = await evaluate(`(() => ({
    result: ${shadow}.getElementById('result').textContent,
    previewHidden: ${shadow}.getElementById('eims-preview').hidden
  }))()`);
  // 用户直接在设备真实表单填写；密码框为空时预览必须失败
  await evaluate(`(() => {
    const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
    right.getElementById('ID_esn_server_type').value = '1';
    right.querySelector('[name="esn_server"]').value = 'eims.example.com';
    right.querySelector('[name="esn_username"]').value = 'eimsUser';
  })()`);
  await evaluate(`${shadow}.getElementById('eims-preview-button').click()`);
  await waitFor(`${shadow}.getElementById('result').textContent.includes('请先在真实表单中填写 EIMS 密码')`);
  const eimsEmptyPassword = await evaluate(`(() => ({
    result: ${shadow}.getElementById('result').textContent,
    previewHidden: ${shadow}.getElementById('eims-preview').hidden
  }))()`);
  await evaluate(`(() => {
    const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
    right.querySelector('[name="esn_password"]').value = 'secret';
  })()`);
  await evaluate(`${shadow}.getElementById('eims-preview-button').click()`);
  await waitFor(`${shadow}.getElementById('eims-preview').hidden === false`);
  const eimsPreview = await evaluate(`(() => ({
    text: ${shadow}.getElementById('eims-preview').textContent,
    protocol: ${shadow}.getElementById('eims-preview-protocol').textContent,
    passwordLabel: ${shadow}.getElementById('eims-preview-password').textContent
  }))()`);
  await evaluate(`${shadow}.getElementById('eims-execute-button').click()`);
  // 提交后注册状态仍为空：首次回读必须进入"等待保存重启"，待回读记录必须保留并计划低频重读
  await waitFor(`${shadow}.getElementById('result').textContent.includes('表单已提交保存。EIMS 注册状态必须保存并重启设备后才会显示')`);
  const eimsAwaitingReboot = await evaluate(`(() => ({
    result: ${shadow}.getElementById('result').textContent,
    pending: globalThis.__pending['skyline.eims.pending'] || null,
    step: ${shadow}.getElementById('eims-step-title').textContent,
    cardVisible: !${shadow}.getElementById('reboot-card').hidden,
    cardEims: ${shadow}.getElementById('reboot-card-eims').textContent,
    reminders: [...globalThis.__rebootReminders]
  }))()`);
  // 模拟设备完成保存重启：状态行出现 OK，低频重读应确认成功并清除记录
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.getElementById('ID_TdEsnStatus').textContent = 'OK'`);
  // 新完成卡的定位入口复用 EIMS 第 5 步，只定位真实保存重启菜单，不自动重启
  await evaluate(`${shadow}.getElementById('reboot-card-locate').click()`);
  const eimsRebootGuide = await evaluate(`(() => {
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    const link = left.querySelector('a[href="save_reboot_cn.html"]');
    return {
      submenuVisible: getComputedStyle(link.closest('.menuSub')).display !== 'none',
      message: ${shadow}.getElementById('result').textContent
    };
  })()`);
  await waitFor(`${shadow}.getElementById('result').textContent.includes('EIMS 注册状态已回读为 OK')`, 200);
  const eimsResult = await evaluate(`(() => {
    const right = document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument;
    return {
      result: ${shadow}.getElementById('result').textContent,
      pending: globalThis.__pending['skyline.eims.pending'] || null,
      realPasswordKept: right.querySelector('[name="esn_password"]').value,
      status: right.getElementById('ID_TdEsnStatus').textContent,
      reminders: [...globalThis.__rebootReminders],
      cardVisible: !${shadow}.getElementById('reboot-card').hidden
    };
  })()`);

  // 回到功能列表：三个模块跨页面累计，中英文同步；只有明确确认才清除。
  await evaluate(`${shadow}.getElementById('eims-back-modules').click()`);
  await waitFor(`!${shadow}.getElementById('module-home').hidden && !${shadow}.getElementById('reboot-center').hidden`);
  const rebootCenterZh = await evaluate(`(() => ({
    title: ${shadow}.getElementById('reboot-center-title').textContent,
    names: ${shadow}.getElementById('reboot-center-names').textContent,
    mark: ${shadow}.getElementById('reboot-mark').textContent,
    saved: [...globalThis.__rebootReminders]
  }))()`);
  await evaluate(`${shadow}.getElementById('lang-en').click()`);
  const rebootCenterEn = await evaluate(`(() => ({
    title: ${shadow}.getElementById('reboot-center-title').textContent,
    names: ${shadow}.getElementById('reboot-center-names').textContent,
    fabAria: ${shadow}.getElementById('fab').getAttribute('aria-label')
  }))()`);
  await evaluate(`${shadow}.getElementById('lang-zh').click()`);
  await evaluate(`(() => {
    globalThis.__saveRebootClicks = 0;
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    left.querySelector('a[href="save_reboot_cn.html"]').addEventListener('click', () => { globalThis.__saveRebootClicks += 1; });
    ${shadow}.getElementById('reboot-center-done').click();
  })()`);
  await waitFor(`globalThis.__rebootReminders.length === 0 && ${shadow}.getElementById('reboot-center').hidden`);
  const rebootCleared = await evaluate(`(() => ({
    centerHidden: ${shadow}.getElementById('reboot-center').hidden,
    cardHidden: ${shadow}.getElementById('reboot-card').hidden,
    markVisible: ${shadow}.getElementById('fab-zone').classList.contains('has-reboot'),
    path: ${rightPath},
    saveRebootClicks: globalThis.__saveRebootClicks
  }))()`);

  await evaluate(`${shadow}.querySelector('[data-module-id="save-reboot"]').click()`);
  const reboot = await evaluate(`(() => {
    const left = document.querySelector('iframe').contentDocument.querySelector('frame[name="left"]').contentDocument;
    const link = left.querySelector('a[href="save_reboot_cn.html"]');
    return {
      path: ${rightPath},
      submenuVisible: getComputedStyle(link.closest('.menuSub')).display !== 'none',
      badge: left.querySelector('.skyline-page-assistant-step-badge')?.textContent || '',
      message: ${shadow}.getElementById('result').textContent
    };
  })()`);

  // —— 自动弹出指导开关：关闭后被动进入功能页不展开工作区（内容照常就绪），扇形主动打开不受影响 ——
  await evaluate(`${shadow}.getElementById('minimize').click()`);
  await evaluate(`${shadow}.getElementById('auto-guide').click()`);
  await waitFor(`globalThis.__uiPrefs && globalThis.__uiPrefs.autoGuide === false`);
  // 先到中性页证明已离开 EIMS 工作区视图，再模拟用户直接点设备菜单被动进入 ETMS 页
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentWindow.location.href = 'initial_config_cn.html'`);
  await waitFor(`${shadow}.getElementById('module-home').hidden === false`);
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentWindow.location.href = 'user_management_cn.html'`);
  // 视图已切换到 ETMS 工作区（说明附加完成）但外层工作区必须保持收起
  await waitFor(`${shadow}.getElementById('etms-workspace').hidden === false`);
  const autoGuideOff = await evaluate(`(() => ({
    wsHidden: ${shadow}.getElementById('ws').hidden,
    hostVisible: !document.querySelector('#skyline-page-assistant-host').hidden,
    etmsReady: ${shadow}.getElementById('etms-current').textContent.includes('remote.tyhtsf.com:50000'),
    pageBadge: Boolean(document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.querySelector('.skyline-page-assistant-step-badge')),
    saved: globalThis.__uiPrefs.autoGuide
  }))()`);
  // 扇形固定项主动打开：必须绕过开关直接展开，页面步骤徽标也随之恢复
  await evaluate(`${shadow}.getElementById('fab').click()`);
  await evaluate(`${shadow}.querySelectorAll('.fan-item')[1].click()`);
  await waitFor(`${shadow}.getElementById('ws').hidden === false && ${shadow}.getElementById('etms-workspace').hidden === false`);
  const explicitOpen = await evaluate(`(() => ({
    wsVisible: !${shadow}.getElementById('ws').hidden,
    etmsVisible: !${shadow}.getElementById('etms-workspace').hidden,
    pageBadge: Boolean(document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.querySelector('.skyline-page-assistant-step-badge'))
  }))()`);
  // 重新开启后，被动进入 IMEI 页应恢复自动展开
  await evaluate(`${shadow}.getElementById('auto-guide').click()`);
  await waitFor(`globalThis.__uiPrefs && globalThis.__uiPrefs.autoGuide === true`);
  await evaluate(`${shadow}.getElementById('minimize').click()`);
  // 清掉早先 IMEI 提交留下的待回读记录，避免重读计时器在语言切换断言期间改写徽标
  await evaluate(`delete globalThis.__pending['skyline.imei.pending']`);
  await evaluate(`document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentWindow.location.href = 'goip_imei_cn.html'`);
  await waitFor(`${shadow}.getElementById('ws').hidden === false && ${shadow}.getElementById('imei-workspace').hidden === false`);
  const autoGuideRestored = await evaluate(`(() => ({
    wsVisible: !${shadow}.getElementById('ws').hidden,
    imeiVisible: !${shadow}.getElementById('imei-workspace').hidden,
    saved: globalThis.__uiPrefs.autoGuide,
    rebootCardHidden: ${shadow}.getElementById('reboot-card').hidden,
    reminderCount: globalThis.__rebootReminders.length
  }))()`);

  // —— 真实页面步骤徽标跟随面板语言，切换语言时当前徽标立即重绘 ——
  const rightBadge = `document.querySelector('iframe').contentDocument.querySelector('frame[name="right"]').contentDocument.querySelector('.skyline-page-assistant-step-badge')`;
  await waitFor(`${rightBadge} && ${rightBadge}.textContent.startsWith('第 1 步')`);
  await evaluate(`${shadow}.getElementById('lang-en').click()`);
  await waitFor(`${rightBadge} && ${rightBadge}.textContent === 'Step 1 · Confirm "Specified IMEI prefix" mode'`);
  const enBadge = await evaluate(`${rightBadge}.textContent`);
  await evaluate(`${shadow}.getElementById('lang-zh').click()`);
  await waitFor(`${rightBadge} && ${rightBadge}.textContent.startsWith('第 1 步')`);
  const zhBadge = await evaluate(`${rightBadge}.textContent`);

  assert.equal(initial.hosts, 1);
  assert.equal(initial.homeVisible, true);
  assert.equal(initial.imeiHidden, true);
  assert.equal(initial.modules, 8);
  assert.equal(initial.profile, '自动：短信设备（MP）', '右上角 MP 型号应优先识别为短信设备');
  assert.equal(initial.preference, 'auto');
  assert.deepEqual(automaticVoice, { modules: 13, smsEntries: 5, voiceEntries: 5, voiceNames: ['SIP 注册', '呼叫时长限制', '呼叫次数限制', '通话次数限制', '呼叫流量限制'], status: '自动：语音设备（GoIP）' });
  assert.deepEqual(voiceHelpCollapsed, {
    callHeight: 34,
    talkHeight: 34,
    inlineHelp: false,
    path: '/initial_config_cn.html'
  }, '功能行应保持 34px，详细说明不再平铺在行内');
  assert.equal(callHelpExpanded.name, '呼叫次数限制');
  assert.equal(callHelpExpanded.desc, '未接通也计数；达到限额会锁卡。');
  assert.equal(talkHelpExpanded.name, '通话次数限制');
  assert.equal(talkHelpExpanded.desc, '仅接通后计数；达到限额会锁卡。');
  assert.equal(callHelpExpanded.rules, 5);
  assert.equal(talkHelpExpanded.rules, 5);
  assert.equal(callHelpExpanded.path, voiceHelpCollapsed.path, '预览呼叫次数说明不得触发真实菜单');
  assert.equal(talkHelpExpanded.path, voiceHelpCollapsed.path, '预览通话次数说明不得触发真实菜单');
  for (const help of [callHelpExpanded, talkHelpExpanded]) {
    assert.match(help.text, /按每张 SIM 卡分别统计/);
    assert.match(help.text, /累计：达到限额锁卡，需手动复位/);
    assert.match(help.text, /当日：达到限额锁卡，次日清零/);
    assert.match(help.text, /当月：达到限额锁卡，次月清零；“计时开始日”即月度清零日/);
    assert.match(help.text, /拨出 5 次、接通 2 次，呼叫计 5 次，通话计 2 次/);
  }
  assert.equal(voiceHelpEnglish.callDesc, 'Unanswered calls also count; reaching a limit locks the SIM.');
  assert.equal(voiceHelpEnglish.talkDesc, 'Only connected calls count; reaching a limit locks the SIM.');
  for (const text of [voiceHelpEnglish.callText, voiceHelpEnglish.talkText]) {
    assert.match(text, /Counted separately for each SIM/);
    assert.match(text, /reset manually/);
    assert.match(text, /resets the next day/);
    assert.match(text, /resets the next month/);
    assert.match(text, /5 dials, 2 connected → Call \+5, Talk \+2/);
  }
  assert.deepEqual(talkNumberNavigation, { path: '/goip_talks_ctl_cn.html', body: 'goip_talks_ctl', result: '已点击真实“通话次数限制”菜单，等待功能页面返回。' }, '通话次数限制必须使用真实 Talk Number Settings 页面映射');
  assert.deepEqual(fixedAfterNavigation, { fixed: 'talk-numbers', name: '通话次数限制', previewHidden: false, manualLink: true, path: '/goip_talks_ctl_cn.html' }, '仅导航功能完成真实导航后，固定说明和手册入口必须保留');
  assert.deepEqual(callCountNavigation, { path: '/goip_calls_ctl_cn.html', body: 'goip_calls_ctl', result: '已点击真实“呼叫次数限制”菜单，等待功能页面返回。' }, '呼叫次数限制必须打开 Call Num Control');
  assert.deepEqual(callDurationNavigation, { path: '/call_dur_ctl_cn.html', body: 'call_dur_ctl', result: '已点击真实“呼叫时长限制”菜单，等待功能页面返回。' }, '呼叫时长限制必须保持 Call Duration Limit 页面映射');
  assert.deepEqual(callControlNavigation, { path: '/call_ctrl_setting_cn.html', body: 'call_ctrl_setting', result: '已点击真实“呼叫流量限制”菜单，等待功能页面返回。' }, '呼叫流量限制必须保持 Call Ctrl Settings 页面映射');
  assert.equal(sipAttached.title, 'SIP 注册指导');
  assert.match(sipAttached.current, /Registration \/ 注册/);
  assert.match(sipAttached.current, /Ready/);
  assert.equal(sipAttached.steps, 7);
  assert.equal(sipAttached.firstStep, '选择注册模式');
  assert.equal(sipAttached.panelHasAccountInputs, false, 'SIP 指导面板不得生成自己的账号表单');
  assert.doesNotMatch(sipAttached.panelText, /sip-user-must-stay|sip-secret-must-not-leak|sip\.example\.com/, '面板不得读取并显示真实 SIP 账号、密码或服务器');
  assert.deepEqual(sipSharedTargets, ['ID_sip_reg', 'ID_RegAcct', 'shared-server-row', 'shared-encryption-row', 'sip-basic-submit', 'sip-account-row']);
  assert.equal(sipP2pState.steps, 7);
  assert.equal(sipP2pState.firstStep, '选择点对点模式');
  assert.match(sipP2pState.text, /双方均有可直接互通的公网 IP/);
  assert.match(sipP2pState.text, /点对点不显示 Ready/);
  assert.deepEqual(sipP2pTargets, ['ID_sip_reg', 'ID_SipOtherConfigBox_Body', 'shared-server-row', 'sip-basic-submit', 'ID_SipOtherConfigBox_Body']);
  assert.match(sipPhoneBookGuide.badge, /^第 4 步 · Phone Book：手动 Add New \/ Submit/);
  assert.match(sipPhoneBookGuide.result, /Remote Gateway ID、Gateway IP、Gateway Port/);
  assert.equal(sipPhoneBookGuide.phoneBookClicks, 0, '电话本只能定位，不得点击真实链接');
  assert.equal(sipPhoneBookGuide.path, '/protocol_config_cn.html');
  assert.match(sipP2pRebootGuide.badge, /^第 6 步 · 点击 Save and Reboot/);
  assert.match(sipP2pRebootGuide.result, /点对点不显示 Ready/);
  assert.match(sipP2pRebootGuide.result, /实际双向呼叫/);
  assert.equal(sipP2pRebootGuide.saveRebootClicks, 0);
  assert.equal(sipPerPortState.steps, 6);
  assert.equal(sipPerPortState.firstStep, '选择多端口模式');
  assert.match(sipPerPortGuidance.join(' '), /相同账号、密码和服务器构成一个群组/);
  assert.match(sipPerPortGuidance.join(' '), /所有目标端口均为 Ready/);
  assert.deepEqual(sipPerPortTargets, ['ID_sip_reg', 'ID_TabSipAccounts', 'sip-account-row', 'sip-account-submit', 'ID_TabSipAccounts']);
  assert.deepEqual(sipUnchanged, {
    basicSubmitClicks: 0,
    accountSubmitClicks: 0,
    account: 'sip-user-must-stay',
    password: 'sip-secret-must-not-leak',
    server: 'sip.example.com',
    reminderCount: 0,
    phoneBookClicks: 0,
    saveRebootClicks: 0
  }, 'SIP 指导不得改值、代点 Submit/电话本/重启或生成保存重启提醒');
  assert.match(sipRebootGuide.badge, /^第 6 步 · 点击 Save and Reboot/);
  assert.match(sipRebootGuide.result, /目标端口均为 Ready/);
  assert.equal(sipRebootGuide.saveRebootClicks, 0, 'SIP 保存重启只能定位菜单，不能点击真实链接');
  assert.equal(sipRebootGuide.path, '/protocol_config_cn.html');
  assert.deepEqual(softwareFallback, { modules: 13, status: '自动：语音设备（516）' });
  assert.deepEqual(unknownFallback, {
    // 功能表按设备真实菜单位置分组（移动/短信/语音/系统设置），DOM 顺序为分组后的顺序
    ids: ['imei', 'eims-settings', 'sms-test', 'sms-control', 'smpp-settings', 'sip-registration', 'call-duration', 'call-count', 'talk-numbers', 'call-control', 'etms-registration', 'save-reboot', 'docs-center'],
    status: '自动：未识别'
  });
  assert.deepEqual(manualVoice, { modules: 13, status: '手动：语音设备', saved: 'voice' });
  assert.deepEqual(manualSms, { modules: 8, status: '手动：短信设备', saved: 'sms' });
  assert.deepEqual(restoredAuto, { modules: 8, status: '自动：短信设备（MP）', saved: 'auto' });
  assert.equal(smsTestAttached.title, '测试短信指导');
  assert.ok(smsTestInitialForm.scrollY > 0 && smsTestInitialForm.visible, '首次进入测试短信就必须滚动到真实端口/表单区域');
  assert.match(smsTestAttached.current, /不读取这些值/);
  assert.equal(smsTestAttached.steps, 5);
  assert.equal(smsTestAttached.hasOwnInputs, false, '短信指导不得生成自己的号码或内容输入框');
  assert.doesNotMatch(smsTestAttached.panelText, /recipient-must-not-leak|content-must-not-leak/);
  assert.deepEqual(smsTestTargets, ['sms-test-port-row', 'sms-test-recipient-row', 'sms-test-content-row', 'ID_BtnSend']);
  assert.deepEqual(smsTestUnchanged, {
    sendClicks: 0, clearClicks: 0,
    recipient: 'recipient-must-not-leak', content: 'content-must-not-leak',
    sent: '2', failed: '23', reminderCount: 0,
    spotlight: true, cutout: true, dangerRings: 1, pointerEvents: 'none'
  }, '短信指导不得代发、清空计数、修改内容或生成重启提醒；打光不得拦截点击');
  assert.deepEqual(smsTestDetails, { name: '测试短信', previewHidden: false, guideHidden: true });
  assert.deepEqual(smsStatsSimple, {
    path: '/goip_sms_stat_cn.html', workspaceHidden: true, guideHidden: true, previewHidden: true,
    result: '已打开短信统计页面。请选择时间范围，核对各端口发送成功、失败及成功率；ClearData 请手动操作。'
  }, '统计页只保留真实表格和一句提示，不再展开第二套指导表单');
  assert.deepEqual(smsStatsUnchanged, { clearClicks: 0, path: '/goip_sms_stat_cn.html' }, '短信统计只能定位和核对，不得自动 ClearData');
  assert.deepEqual(smsTestReturned, { step: '第 4 步，共 5 步', guideHidden: false, path: '/goip_sms_cn.html' });
  assert.deepEqual(smsTestEnglish, { workspaceHidden: true, guideHidden: true, previewHidden: true }, '语言切换不得重新展开统计步骤面板');
  assert.equal(smppAttached.title, 'SMPP 设置指导');
  assert.match(smppAttached.current, /Client\/Server/);
  assert.equal(smppAttached.steps, 7);
  assert.equal(smppAttached.hasOwnInputs, false, 'SMPP 指导面板不得生成自己的配置输入框');
  assert.doesNotMatch(smppAttached.panelText, /smpp-account-must-not-leak|smpp-secret-must-not-leak|192\.0\.2\.10/);
  assert.deepEqual(smppTargets, ['smpp-mode-row', 'smpp-listen-port-row', 'ID_smppTableBox', 'ID_smppTableBox', 'smpp-submit-response-row', 'smpp-basic-submit', 'ID_smppTableBox']);
  assert.match(smppGuidance.join(' '), /Client 的账号由对端平台创建/);
  assert.match(smppGuidance.join(' '), /Server 的账号在设备上创建/);
  assert.match(smppGuidance.join(' '), /Idle 不等于已连接/);
  assert.match(smppAttached.panelText, /不是“租用后由我方安装”的产品承诺/);
  assert.deepEqual(smppDetails, { name: 'SMPP 设置', previewHidden: false, guideHidden: true, path: '/smpp_config_cn.html' });
  assert.deepEqual(smppReturned, { step: '第 7 步，共 7 步', guideHidden: false, path: '/smpp_config_cn.html' });
  assert.deepEqual(smppEnglish, { steps: 7, badge: 'Step 7 · Check status and test SMS', value: 'Guide only · Never auto-configure' });
  assert.deepEqual(smppUnchanged, {
    basicSubmits: 0, advancedSubmits: 0, addClicks: 0, deleteClicks: 0,
    account: 'smpp-account-must-not-leak', password: 'smpp-secret-must-not-leak', reminderCount: 0
  }, 'SMPP 指导不得读取到面板、改值、代点提交/新增/删除或生成保存重启提醒');
  assert.equal(cancelGuideVisible, true, '指导打开时应显示取消指导');
  assert.deepEqual(spotlightOff, { saved: false, highlight: true, badge: true, spotlight: false }, '关闭剧场打光后应只保留高亮框和步骤徽标');
  assert.deepEqual(guideCancelled, {
    wsHidden: true, guideHidden: true, highlight: false, badge: false, spotlight: false, submits: 0
  }, '取消指导应收起工作区并清除页面打光，不得点击 Submit');
  assert.match(diagnosticsReport.text, /controller-started/);
  assert.match(diagnosticsReport.text, /diagnostics-exported/);
  assert.doesNotMatch(diagnosticsReport.text, /smpp-account-must-not-leak|smpp-secret-must-not-leak|192\.168\.90\.246/);
  assert.match(diagnosticsReport.result, /不包含账号、密码、配置值/);
  assert.equal(initial.viewportWidth, 1600);
  assert.ok(initial.panelRight <= initial.viewportWidth && initial.panelRight >= initial.viewportWidth - 40, '面板必须位于顶层视口右侧空白边缘');
  assert.deepEqual(imeiAttached, { path: '/goip_imei_cn.html', ports: 1, homeHidden: false }, '默认固定时进入指导仍保留左侧功能导航');
  assert.equal(guarded.workspaceVisible, true, '未提交预览时不得离开工作区');
  assert.equal(guarded.previewVisible, true, '被阻止切换时预览必须保留');
  assert.match(guarded.message, /尚未完成/);
  assert.equal(guarded.reminderCount, 0, '预览或预览保护不得生成保存重启提醒');
  assert.equal(imeiRebootCard.title, '建议保存并重启');
  assert.match(imeiRebootCard.text, /IMEI 修改/);
  assert.deepEqual(imeiRebootCard.saved, ['imei']);
  assert.equal(imeiRebootCard.mark, '1');
  assert.equal(imeiRebootLater.cardHidden, true, '稍后处理只收起当前工作区卡片');
  assert.equal(imeiRebootLater.result, imeiRebootCard.result, '稍后处理不得覆盖提交或回读结果');
  assert.deepEqual(imeiRebootLater.saved, ['imei'], '稍后处理不得清除后台提醒');
  assert.equal(imeiRebootLater.markVisible, true);
  assert.equal(imeiRebootLater.mark, '1');
  assert.deepEqual(attemptedNavigation, { path: '/goip_imei_cn.html', homeVisible: true, previewHidden: false, previewName: 'IMEI 修改', manualLink: true }, '返回功能列表后保留固定说明与手册入口，同时允许已尝试 Submit 的页面切换');
  assert.deepEqual(imeiReminderCenter, { visible: true, title: '待保存重启 · 1 项', names: 'IMEI 修改', cardHidden: true });
  assert.deepEqual(etmsNavigation, { path: '/user_management_cn.html', active: true, moduleName: 'ETMS 注册' });
  assert.equal(etmsAttached.workspaceVisible, true, 'ETMS 页面应进入独立工作区');
  assert.match(etmsAttached.current, /ETMS · remote\.tyhtsf\.com:50000 · testeSIM/);
  assert.equal(etmsAttached.panelFormRemoved, true, '面板不再提供服务/密码等表单字段，全部直接在真实表单填写');
  assert.deepEqual(etmsHelpCollapsed, { open: false, summary: '填写说明与隐私', compact: true }, '长说明默认收起，只占一行摘要');
  assert.equal(etmsHelpExpanded.open, true, '点击摘要后应展开说明');
  assert.equal(etmsHelpExpanded.expanded, true, '展开后完整说明应增加可见内容高度');
  assert.match(etmsHelpExpanded.text, /设备真实表单/, '中文说明必须指向助手左侧的真实表单');
  assert.equal(etmsHelpEnglish.summary, 'Form guidance & privacy');
  assert.match(etmsHelpEnglish.text, /real device form/, '英文说明必须指向真实表单的正确方向');
  assert.equal(etmsHelpReclosed, false, '再次点击摘要应收起说明');
  assert.match(etmsAsyncStatus, /状态 OK/, '页面异步刷新 ETMS 状态后，工作区应自动同步显示，无需重新附加');
  assert.match(etmsEmptyPassword.result, /请先在真实表单中填写 ETMS 密码/);
  assert.equal(etmsEmptyPassword.previewHidden, true, '真实密码框为空时不得生成预览');
  assert.match(etmsPreview.text, /remote\.tyhtsf\.com/);
  assert.match(etmsPreview.text, /testeSIM/);
  assert.doesNotMatch(etmsPreview.text, /secret/, 'ETMS 预览不得显示密码');
  assert.match(etmsPreview.passwordLabel, /已填写/);
  assert.match(etmsPreview.text, /不读取、不显示、不保存/);
  assert.equal(etmsResult.status, 'OK');
  assert.equal(etmsResult.pending, null, 'ETMS 成功回读后应清除待回读记录');
  assert.equal(etmsResult.realPasswordKept, 'secret', '真实表单保持用户填写的内容，扩展不清除密码框');
  assert.match(etmsResult.result, /密码未保存/);
  assert.deepEqual(etmsResult.reminders, ['imei', 'etms-registration'], 'ETMS 状态 OK 不得擅自清除保存重启提醒');
  assert.equal(etmsResult.rebootCardVisible, true);
  assert.deepEqual(etmsReminderDedup, { saved: ['imei', 'etms-registration'], addCalls: 3, cardVisible: true }, '重复 Submit 可以记录再次调用，但同一模块提醒不得重复计数');
  assert.deepEqual(eimsNavigation, { path: '/eims_settings_cn.html', active: true, moduleName: 'EIMS 注册' });
  assert.equal(eimsAttached.workspaceVisible, true, 'EIMS 页面应进入独立工作区');
  assert.match(eimsAttached.current, /EIMS/, '进入功能时应把服务器类型选为 EIMS');
  assert.equal(eimsAttached.realType, '1', '真实下拉必须已选 EIMS');
  assert.equal(eimsAttached.serverUnchanged, true, '不得代填服务器地址');
  assert.equal(eimsAttached.usernameUnchanged, true, '不得代填用户名');
  assert.equal(eimsAttached.passwordUnchanged, true, '不得改密码框');
  assert.equal(eimsAttached.panelFormRemoved, true, '面板不再提供 EIMS 表单字段，全部直接在真实表单填写');
  assert.equal(eimsAttached.helpOpen, false, 'EIMS 长说明默认收起');
  assert.equal(eimsAttached.helpCompact, true, 'EIMS 收起时只占一行摘要');
  assert.match(eimsWrongType.result, /EIMS/);
  assert.equal(eimsWrongType.previewHidden, true, '服务器类型不是 EIMS 时不得生成预览');
  assert.match(eimsEmptyPassword.result, /请先在真实表单中填写 EIMS 密码/);
  assert.equal(eimsEmptyPassword.previewHidden, true, '真实密码框为空时不得生成预览');
  assert.match(eimsPreview.text, /eims\.example\.com/);
  assert.match(eimsPreview.text, /eimsUser/);
  assert.equal(eimsPreview.protocol, 'TCP');
  assert.doesNotMatch(eimsPreview.text, /secret/, 'EIMS 预览不得显示密码');
  assert.match(eimsPreview.passwordLabel, /已填写/);
  assert.match(eimsAwaitingReboot.result, /保存并重启/);
  assert.match(eimsAwaitingReboot.result, /5 秒后重读/, '等待保存重启期间应计划低频重读');
  assert.notEqual(eimsAwaitingReboot.pending, null, '等待保存重启期间必须保留待回读记录');
  assert.equal(eimsAwaitingReboot.pending.attempts, 1, '首次空状态回读后应已记录一次重读尝试');
  assert.equal(eimsAwaitingReboot.step, '保存并重启');
  assert.equal(eimsAwaitingReboot.cardVisible, true);
  assert.equal(eimsAwaitingReboot.cardEims, 'EIMS 注册状态必须保存并重启后才会显示。');
  assert.deepEqual(eimsAwaitingReboot.reminders, ['imei', 'etms-registration', 'eims-settings']);
  assert.equal(eimsRebootGuide.submenuVisible, true, '完成卡定位入口应复用 EIMS 第 5 步并展开真实保存重启菜单');
  assert.match(eimsRebootGuide.message, /手动完成保存重启/);
  assert.equal(eimsResult.status, 'OK');
  assert.equal(eimsResult.pending, null, 'EIMS 成功回读后应清除待回读记录');
  assert.equal(eimsResult.realPasswordKept, 'secret', '真实表单保持用户填写的内容，扩展不清除密码框');
  assert.match(eimsResult.result, /不读取、不显示、不保存|密码未保存/);
  assert.deepEqual(eimsResult.reminders, ['imei', 'etms-registration', 'eims-settings'], 'EIMS 状态 OK 不得擅自清除保存重启提醒');
  assert.equal(eimsResult.cardVisible, true);
  assert.deepEqual(rebootCenterZh, { title: '待保存重启 · 3 项', names: 'IMEI 修改、ETMS 注册、EIMS 注册', mark: '3', saved: ['imei', 'etms-registration', 'eims-settings'] });
  assert.deepEqual(rebootCenterEn, { title: 'Pending save & reboot · 3', names: 'IMEI Change, ETMS Registration, EIMS Registration', fabAria: 'Open the assistant fan, 3 pending save and reboot' });
  assert.deepEqual(rebootCleared, { centerHidden: true, cardHidden: true, markVisible: false, path: '/eims_settings_cn.html', saveRebootClicks: 0 }, '手动确认只清除当前设备提醒，不导航、不点击真实 Save/Reboot');
  assert.equal(reboot.path, '/eims_settings_cn.html', 'Save/Reboot 指导不得自动导航或重启');
  assert.equal(reboot.submenuVisible, true, '应展开真实保存重启菜单');
  assert.match(reboot.badge, /^第 1 步 · .*Save and Reboot/);
  assert.match(reboot.message, /不会自动点击或自动重启/);
  assert.deepEqual(autoGuideOff, { wsHidden: true, hostVisible: true, etmsReady: true, pageBadge: false, saved: false }, '关闭自动弹出后，被动进入功能页不得展开工作区或绘制页面指导标记，但状态应照常就绪');
  assert.deepEqual(explicitOpen, { wsVisible: true, etmsVisible: true, pageBadge: true }, '扇形主动打开必须绕过自动弹出开关，并恢复页面步骤徽标');
  assert.deepEqual(autoGuideRestored, { wsVisible: true, imeiVisible: true, saved: true, rebootCardHidden: true, reminderCount: 0 }, '重新开启后被动进入功能页应恢复自动展开；仅打开页面不得重新生成已清除提醒');
  assert.equal(enBadge, 'Step 1 · Confirm "Specified IMEI prefix" mode', '切英文后页面步骤徽标应立即显示英文');
  assert.match(zhBadge, /^第 1 步 · 确认/, '切回中文后页面步骤徽标应立即恢复中文');
  console.log(JSON.stringify({ initial, automaticVoice, fixedAfterNavigation, softwareFallback, unknownFallback, sipAttached, sipSharedTargets, sipP2pState, sipP2pTargets, sipPhoneBookGuide, sipP2pRebootGuide, sipPerPortState, sipPerPortTargets, sipRebootGuide, manualVoice, manualSms, restoredAuto, smsTestInitialForm, smsTestAttached, smsTestTargets, smsStatsSimple, smsTestDetails, smsTestReturned, smsTestEnglish, spotlightOff, guideCancelled, imeiAttached, guarded, attemptedNavigation, imeiRebootCard, imeiRebootLater, imeiReminderCenter, etmsNavigation, etmsAttached, etmsHelpCollapsed, etmsHelpExpanded, etmsHelpEnglish, etmsHelpReclosed, etmsAsyncStatus, etmsEmptyPassword, etmsPreview, etmsResult, etmsReminderDedup, eimsNavigation, eimsAttached, eimsWrongType, eimsEmptyPassword, eimsPreview, eimsAwaitingReboot, eimsRebootGuide, eimsResult, rebootCenterZh, rebootCenterEn, rebootCleared, reboot, autoGuideOff, explicitOpen, autoGuideRestored, enBadge, zhBadge, screenshot: screenshotPath, voiceHelpScreenshot: voiceHelpScreenshotPath }, null, 2));
  console.log('PASS: 设备识别与手动切换、测试短信首屏定位、短信统计核对与不代发、SIP 注册/多端口/点对点、Ready 与 Phone Book 仅定位指导、语音次数限制短句与手册规则共享说明、仅导航固定说明与说明/指导标签、ETMS/EIMS 真实表单直填注册指导/确认后代操作、EIMS 保存重启等待与回读、全局操作、预览保护、保存重启仅定位、提交后统一完成卡、全局待保存重启提醒中心、稍后处理、模块去重、双语、手动确认清除、自动弹出指导开关、页面徽标双语和表单说明按需展开均符合预期。');
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);
  await new Promise((resolve) => server.close(resolve));
}
