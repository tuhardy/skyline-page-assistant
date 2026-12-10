(function () {
  'use strict';

  const imei = globalThis.SkylineImei;
  const moduleRegistry = globalThis.SkylineModules;
  const deviceProfile = globalThis.SkylineDeviceProfile;
  const etms = globalThis.SkylineEtms;
  const eims = globalThis.SkylineEims;
  const sip = globalThis.SkylineSip;
  const smsTest = globalThis.SkylineSmsTest;
  const smpp = globalThis.SkylineSmpp;
  const isMainPage = /^\/main_(?:en|cn)\.html$/.test(location.pathname);
  const isDirectImeiPage = /^\/goip_imei_(?:en|cn)\.html$/.test(location.pathname);
  if (!imei || !moduleRegistry || !etms || !eims || !sip || !smsTest || !smpp || (isMainPage && !deviceProfile) || (!isMainPage && !isDirectImeiPage) || window !== window.top) return;

  const STORAGE_KEY = 'skyline.imei.pending';
  const ETMS_STORAGE_KEY = 'skyline.etms.pending';
  const EIMS_STORAGE_KEY = 'skyline.eims.pending';
  const PROFILE_KEY = 'skyline.device-profile.preferences';
  const HIGHLIGHT_CLASS = 'skyline-page-assistant-highlight';
  const BADGE_CLASS = 'skyline-page-assistant-step-badge';
  const SPOTLIGHT_ID = 'skyline-page-assistant-spotlight';
  const SPOTLIGHT_ROOT_CLASS = 'skyline-page-assistant-spotlight-root';
  const SPOTLIGHT_CUTOUT_CLASS = 'skyline-page-assistant-spotlight-cutout';
  const DANGER_RING_CLASS = 'skyline-page-assistant-danger-ring';
  const STYLE_ID = 'skyline-page-assistant-styles';
  let pageDocument = null;
  let pageWindow = null;
  let controls = [];
  let highlighted = null;
  let highlightedWindow = null;
  let badge = null;
  let badgeTarget = null;
  let badgeStep = null;
  let badgeLabel = null;
  let spotlightRoot = null;
  let spotlightCutout = null;
  let spotlightDangerSignature = '';
  let badgeFrame = 0;
  const dangerControlsByDocument = new WeakMap();
  const diagnostics = [];
  const MAX_DIAGNOSTICS = 40;

  function recordDiagnostic(code, detail = '') {
    const safeDetail = String(detail).replace(/https?:\/\/\S+/gi, '[url]').replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip]').replace(/\s+/g, ' ').trim().slice(0, 160);
    diagnostics.push({
      at: new Date().toISOString(),
      code: String(code).slice(0, 60),
      path: pageWindow ? pageWindow.location.pathname : location.pathname,
      module: activeModule ? activeModule.id : null,
      detail: safeDetail
    });
    if (diagnostics.length > MAX_DIAGNOSTICS) diagnostics.splice(0, diagnostics.length - MAX_DIAGNOSTICS);
  }

  /* 真实页面上的步骤徽标跟随面板语言；面板结果消息保持中文原文不变。
     键为各 highlight 调用点的中文原文（含模块名拼接出的「打开…」），
     未收录的标签回退中文原文。 */
  const BADGE_EN = {
    '确认“指定 IMEI 前缀”模式': 'Confirm "Specified IMEI prefix" mode',
    '在这个真实输入框填写 IMEI': 'Enter the IMEI in this real input',
    '核对预览后点击真实 Submit': 'Review the preview, then click the real Submit',
    '范围起点：在这里填入前 8 位': 'Range start: enter the first 8 digits here',
    '真实 Copy：填充其他空白框': 'Real Copy: fill the other empty inputs',
    '真实 Auto Complete：随机补齐并计算校验位': 'Real Auto Complete: complete randomly with check digit',
    '核对全部变更后点击真实 Submit': 'Review all changes, then click the real Submit',
    '清空所选范围': 'Clear the selected range',
    '复制到所选范围': 'Copy to the selected range',
    '自动补全所选范围': 'Auto-complete the selected range',
    '已恢复快照，可重新填写前 8 位': 'Snapshot restored; re-enter the first 8 digits',
    '已调用真实 Submit，等待设备返回': 'Real Submit invoked; waiting for the device',
    '提交后的真实回读位置': 'Real readback position after submit',
    '确认设备网管区块': 'Confirm the EMS management section',
    '选择 ETMS 网管类型': 'Select the ETMS management type',
    '在真实表单填写服务器、端口、账号、密码': 'Fill server, port, account and password in the real form',
    '等待状态回读为 OK': 'Wait for the status readback to be OK',
    'ETMS 状态 OK': 'ETMS status OK',
    'ETMS 回读不一致': 'ETMS readback mismatch',
    '等待 ETMS 状态 OK': 'Waiting for ETMS status OK',
    '已调用真实 Submit，等待状态 OK': 'Real Submit invoked; waiting for status OK',
    'ETMS 注册': 'ETMS Registration',
    '确认基本设置区块': 'Confirm the basic settings section',
    '选择 EIMS 服务器类型': 'Select the EIMS server type',
    '在真实表单填写服务器、协议、用户名、密码': 'Fill server, protocol, username and password in the real form',
    '重启后等待注册状态回读为 OK': 'After reboot, wait for the registration status readback to be OK',
    'EIMS 注册状态 OK': 'EIMS registration status OK',
    'EIMS 回读不一致': 'EIMS readback mismatch',
    '等待 EIMS 注册状态': 'Waiting for EIMS registration status',
    '已调用真实 Submit': 'Real Submit invoked',
    'EIMS 注册': 'EIMS Registration',
    '选择点对点模式': 'Select Point-to-Point mode',
    '检查双向网络互通': 'Check two-way network connectivity',
    '填写 SIP 服务器和端口': 'Fill SIP server and port',
    'Phone Book：手动 Add New / Submit': 'Phone Book: use Add New / Submit manually',
    '核对后手动点击真实 Submit': 'Review, then manually click the real Submit',
    '点对点无 Ready，通过实际呼叫验证': 'No Ready for Point-to-Point; verify with real calls',
    '选择注册模式': 'Select Registration mode',
    '填写共享 SIP 账号和密码': 'Fill shared SIP account and password',
    '按需配置 Security 中继': 'Configure the Security relay if needed',
    '核对整张表后手动点击真实 Submit': 'Review the whole form, then manually click the real Submit',
    '在 SIP 账号表核对 Ready': 'Check Ready in SIP Accounts',
    '选择多端口注册': 'Select Multiple Port Support',
    '按线路或群组填写 SIP 账号': 'Fill SIP accounts by line or group',
    '填写每端口 SIP 服务器': 'Fill the SIP server for each port',
    '核对全部端口后手动点击账号表 Submit': 'Review every port, then manually click SIP Accounts Submit',
    '逐端口核对 Ready': 'Check Ready on every port',
    '选择测试端口': 'Select test ports',
    '填写收件人': 'Enter recipients',
    '填写短信内容': 'Enter SMS content',
    '人工点击真实 Send': 'Manually click the real Send',
    '核对成功/失败计数': 'Verify success and failure counts',
    '测试短信': 'Test SMS',
    '打开短信统计': 'Open SMS Statistics',
    '选择 Client 或 Server': 'Select Client or Server',
    '确认网络与公网条件': 'Check network and public access',
    '确认账号在哪里创建': 'Confirm where the account is created',
    '填写对端 IP 和端口': 'Enter peer IP and port',
    '按需核对高级设置': 'Review Advanced Settings as required',
    '人工提交真实表单': 'Submit the real forms manually',
    '核对状态并测试短信': 'Check status and test SMS',
    'SMPP 设置': 'SMPP Settings',
    'SIP 注册': 'SIP Registration',
    '点击 Save and Reboot；进入后仍需单独确认': 'Click Save and Reboot; a separate confirmation is still required',
    '打开IMEI 修改': 'Open IMEI Change',
    '打开ETMS 注册': 'Open ETMS Registration',
    '打开EIMS 注册': 'Open EIMS Registration',
    '打开SIP 注册': 'Open SIP Registration',
    '打开测试短信': 'Open Test SMS',
    '打开SMPP 设置': 'Open SMPP Settings',
    '打开SMS 控制': 'Open SMS Control',
    '打开呼叫时长限制': 'Open Call Duration Limit',
    '打开呼叫次数限制': 'Open Call Num Control',
    '打开通话次数限制': 'Open Talk Number Settings',
    '打开呼叫流量限制': 'Open Call Ctrl Settings'
  };
  let submitting = false;
  let verificationTimer = null;
  let verificationSequence = 0;
  let etmsSubmitting = false;
  let etmsVerificationTimer = null;
  let etmsVerificationSequence = 0;
  let etmsStatusRefreshAt = 0;
  let eimsSubmitting = false;
  let eimsVerificationTimer = null;
  let eimsVerificationSequence = 0;
  let eimsStatusRefreshAt = 0;
  let activeModule = null;
  let profilePreference = 'auto';
  let detectedProfile = 'unknown';
  let detectedProfileDetail = '';
  let effectiveProfile = 'unknown';
  let softwareVersion = '';
  let softwareDetectionState = 'idle';
  let profileDetectionStartedAt = Date.now();
  let moduleSignature = '';
  let profileChangeSequence = 0;
  let pageSyncTimer = null;
  const observedFrames = new WeakSet();
  let topScriptsDocument = null;
  let topScriptsText = '';

  function profileStorage(action, value) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({
        type: `skyline.profile.${action}`,
        key: PROFILE_KEY,
        value
      }, (response) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) reject(new Error(runtimeError.message));
        else if (!response || !response.ok) reject(new Error((response && response.error) || '扩展后台未能处理设备类型偏好。'));
        else resolve(response.value);
      });
    });
  }

  function pendingStorage(action, value, key = STORAGE_KEY) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({
        type: `skyline.pending.${action}`,
        key,
        value
      }, (response) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) reject(new Error(runtimeError.message));
        else if (!response || !response.ok) reject(new Error((response && response.error) || '扩展后台未能处理待回读记录。'));
        else resolve(response.value);
      });
    });
  }

  // 框架导航通过 load 事件立即同步；低频定时器只作旧固件和动态 DOM 的兜底。
  // 隐藏标签页进一步降频，恢复可见时立即核对，提交后的独立回读定时器不受影响。
  function schedulePageSync(delay) {
    if (!isMainPage) return;
    if (pageSyncTimer) clearTimeout(pageSyncTimer);
    const wait = Number.isFinite(delay) ? delay : (document.hidden ? 3000 : 1000);
    pageSyncTimer = setTimeout(() => {
      pageSyncTimer = null;
      syncPage();
      schedulePageSync();
    }, wait);
  }

  function requestPageSync() {
    schedulePageSync(0);
  }

  function observeFrame(frame) {
    if (!frame || observedFrames.has(frame)) return;
    observedFrames.add(frame);
    frame.addEventListener('load', requestPageSync);
  }

  function findMainIndexDocument() {
    const outer = Array.from(document.querySelectorAll('iframe')).find((frame) => (
      /mainindex_(?:en|cn)\.html$/.test(frame.src)
    )) || document.querySelector('iframe');
    if (!outer) return null;
    observeFrame(outer);
    try {
      return outer.contentDocument;
    } catch (_) {
      return null;
    }
  }

  function findFrame(name) {
    const mainIndexDocument = findMainIndexDocument();
    const frame = mainIndexDocument && mainIndexDocument.querySelector(`frame[name="${name}"]`);
    observeFrame(frame);
    return frame;
  }

  function findTopFrame() {
    const mainIndexDocument = findMainIndexDocument();
    if (!mainIndexDocument) return null;
    const frame = mainIndexDocument.querySelector('frame[name="top"]')
      || Array.from(mainIndexDocument.querySelectorAll('frame')).find((candidate) => (
        /main_top_(?:en|cn)\.html(?:[?#]|$)/.test(candidate.src)
      ))
      || null;
    observeFrame(frame);
    return frame;
  }

  function readTopModelText() {
    const topFrame = findTopFrame();
    if (!topFrame) return '';
    try {
      const topDocument = topFrame.contentDocument;
      const link = topDocument.querySelector('.top_info_link');
      const rendered = (link && link.textContent) || '';
      // 顶部脚本在同一文档中通常不变；型号显示文字仍每次读取，保留动态更新能力。
      if (topScriptsDocument !== topDocument) {
        topScriptsDocument = topDocument;
        topScriptsText = Array.from(topDocument.scripts).map((script) => script.textContent).join('\n');
      }
      const match = /short_version\s*=\s*"([^"]+)"/.exec(topScriptsText);
      const modelText = [rendered, match && match[1]].filter(Boolean).join(' ').trim();
      if (modelText) return modelText;
      return (topDocument.body && topDocument.body.innerText) || '';
    } catch (_) {
      return '';
    }
  }

  async function fetchSoftwareVersion() {
    const statusPage = /_cn\.html$/.test(location.pathname) ? 'device_status_cn.html' : 'device_status_en.html';
    try {
      const response = await fetch(statusPage, { credentials: 'same-origin', cache: 'no-store' });
      if (response.ok) {
        const html = await response.text();
        const match = /\b[56]\d{2}(?:-[A-Za-z0-9]+)+/.exec(html);
        if (match) return match[0];
      }
    } catch (_) {
      // The dynamic status page does not contain the version; try its read-only data endpoint below.
    }
    try {
      const response = await fetch('get_parameter.html', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body: new URLSearchParams({ type: 'sysStatus', target: 'dev_info' })
      });
      if (!response.ok) return '';
      const data = await response.json();
      return data && data.dev_info && typeof data.dev_info.sw_ver === 'string' ? data.dev_info.sw_ver : '';
    } catch (_) {
      return '';
    }
  }

  function loadSoftwareVersion() {
    if (softwareDetectionState !== 'idle') return;
    softwareDetectionState = 'loading';
    fetchSoftwareVersion().then((version) => {
      softwareVersion = version;
      softwareDetectionState = version ? 'loaded' : 'failed';
      syncProfile();
    }).catch(() => {
      softwareDetectionState = 'failed';
    });
  }

  function realButton(action) {
    return pageDocument && imei.findBatchButton(pageDocument, action);
  }

  function realSubmitButton() {
    return pageDocument && (pageDocument.querySelector('#GoipPortImeiConfigBox form[name="form1"] input[type="submit"]')
      || pageDocument.querySelector('form[name="form1"] input[type="submit"]'));
  }

  function modeRadio() {
    return pageDocument && pageDocument.querySelector('#imeiDisplayType0_ID');
  }

  function firstEditableControl(selection) {
    try {
      const requested = selection || panel.getBatchSelection();
      const selected = imei.selectBatchControls(
        controls,
        requested.startPort,
        requested.endPort,
        requested.slotCount
      );
      const targets = requested.scope === 'all'
        ? selected
        : selected.filter((control) => control.value === '');
      return targets[0] || null;
    } catch (_) {
      return null;
    }
  }

  function dispatchInput(control) {
    control.element.dispatchEvent(new pageWindow.Event('input', { bubbles: true }));
    control.element.dispatchEvent(new pageWindow.Event('change', { bubbles: true }));
  }

  function isDangerControl(element) {
    if (!element || element.nodeType !== 1) return false;
    const type = (element.getAttribute('type') || '').toLowerCase();
    const name = (element.getAttribute('name') || '').toLowerCase();
    const id = (element.id || '').toLowerCase();
    const value = (element.value || '').replace(/\s+/g, '').toLowerCase();
    if (type === 'submit' || type === 'reset') return true;
    if (id === 'id_btnsend' || name === 'goip_sms_stat_clr') return true;
    return /^(send|clear|cleardata|submit|确定|发送|清空)$/i.test(value);
  }

  function collectDangerControls(doc, except) {
    if (!doc) return [];
    let controlsForDocument = dangerControlsByDocument.get(doc);
    if (!controlsForDocument) {
      controlsForDocument = Array.from(doc.querySelectorAll('input[type="submit"], input[type="reset"], input[type="button"], button'))
        .filter((el) => isDangerControl(el));
      dangerControlsByDocument.set(doc, controlsForDocument);
    }
    return except ? controlsForDocument.filter((el) => el !== except) : controlsForDocument;
  }

  function eachAssistantDocument(callback) {
    const seen = new Set();
    const visit = (doc) => {
      if (!doc || seen.has(doc)) return;
      seen.add(doc);
      callback(doc);
    };
    visit(document);
    visit(pageDocument);
    if (highlightedWindow) visit(highlightedWindow.document);
    try { visit(findFrame('left') && findFrame('left').contentDocument); } catch (_) {}
    try { visit(findFrame('right') && findFrame('right').contentDocument); } catch (_) {}
  }

  function ensureSpotlight(targetDocument) {
    if (!panel.isSpotlightEnabled() || !targetDocument || !targetDocument.documentElement) return null;
    spotlightRoot = targetDocument.getElementById(SPOTLIGHT_ID);
    if (!spotlightRoot) {
      spotlightRoot = targetDocument.createElement('div');
      spotlightRoot.id = SPOTLIGHT_ID;
      spotlightRoot.className = SPOTLIGHT_ROOT_CLASS;
      spotlightRoot.setAttribute('aria-hidden', 'true');
      (targetDocument.body || targetDocument.documentElement).appendChild(spotlightRoot);
    }
    spotlightCutout = spotlightRoot.querySelector(`.${SPOTLIGHT_CUTOUT_CLASS}`);
    if (!spotlightCutout) {
      spotlightCutout = targetDocument.createElement('div');
      spotlightCutout.className = SPOTLIGHT_CUTOUT_CLASS;
      spotlightRoot.appendChild(spotlightCutout);
    }
    return spotlightRoot;
  }

  function removeSpotlightNodes(doc) {
    if (!doc) return;
    doc.querySelectorAll(`#${SPOTLIGHT_ID}, .${SPOTLIGHT_ROOT_CLASS}`).forEach((node) => node.remove());
  }

  function clearSpotlight() {
    eachAssistantDocument(removeSpotlightNodes);
    if (spotlightRoot && spotlightRoot.isConnected) spotlightRoot.remove();
    spotlightRoot = null;
    spotlightCutout = null;
    spotlightDangerSignature = '';
  }

  function clearLegacyGuideMarkers() {
    eachAssistantDocument((doc) => {
      removeSpotlightNodes(doc);
      doc.querySelectorAll(`.${BADGE_CLASS}`).forEach((node) => node.remove());
      doc.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((node) => node.classList.remove(HIGHLIGHT_CLASS));
    });
    spotlightRoot = null;
    spotlightCutout = null;
    spotlightDangerSignature = '';
  }

  function positionSpotlight() {
    if (!panel.isSpotlightEnabled()) {
      spotlightRoot = null;
      spotlightCutout = null;
      spotlightDangerSignature = '';
      return;
    }
    if (!highlightedWindow) return;
    const doc = highlightedWindow.document;
    if (!ensureSpotlight(doc) || !spotlightCutout) return;
    if (!badgeTarget || !badgeTarget.isConnected) {
      spotlightRoot.style.display = 'none';
      return;
    }
    spotlightRoot.style.display = 'block';
    const pad = 8;
    const rect = badgeTarget.getBoundingClientRect();
    const left = Math.max(0, rect.left - pad);
    const top = Math.max(0, rect.top - pad);
    const width = Math.max(24, rect.width + pad * 2);
    const height = Math.max(24, rect.height + pad * 2);
    spotlightCutout.style.left = `${left}px`;
    spotlightCutout.style.top = `${top}px`;
    spotlightCutout.style.width = `${width}px`;
    spotlightCutout.style.height = `${height}px`;
    const positions = collectDangerControls(doc, badgeTarget).map((control) => {
      const box = control.getBoundingClientRect();
      return box.width >= 4 && box.height >= 4
        ? { left: Math.max(0, box.left - 4), top: Math.max(0, box.top - 4), width: box.width + 8, height: box.height + 8 }
        : null;
    }).filter(Boolean);
    const signature = positions.map((box) => [box.left, box.top, box.width, box.height].join(',')).join('|');
    if (signature === spotlightDangerSignature) return;
    spotlightDangerSignature = signature;
    spotlightRoot.querySelectorAll(`.${DANGER_RING_CLASS}`).forEach((node) => node.remove());
    positions.forEach((box) => {
      const ring = doc.createElement('div');
      ring.className = DANGER_RING_CLASS;
      ring.style.left = `${box.left}px`;
      ring.style.top = `${box.top}px`;
      ring.style.width = `${box.width}px`;
      ring.style.height = `${box.height}px`;
      spotlightRoot.appendChild(ring);
    });
  }

  function clearHighlight() {
    if (highlighted) highlighted.classList.remove(HIGHLIGHT_CLASS);
    highlighted = null;
    badgeTarget = null;
    if (badge) badge.remove();
    badge = null;
    clearSpotlight();
    if (highlightedWindow) {
      if (badgeFrame) highlightedWindow.cancelAnimationFrame(badgeFrame);
      badgeFrame = 0;
      highlightedWindow.removeEventListener('scroll', scheduleBadgePosition, true);
      highlightedWindow.removeEventListener('resize', scheduleBadgePosition);
    }
    highlightedWindow = null;
  }

  function scheduleBadgePosition() {
    if (badgeFrame || !highlightedWindow) return;
    badgeFrame = highlightedWindow.requestAnimationFrame(() => {
      badgeFrame = 0;
      positionBadge();
    });
  }

  function positionBadge() {
    if (!badge || !badgeTarget || !badgeTarget.isConnected) return;
    const rect = badgeTarget.getBoundingClientRect();
    const ownerWindow = badgeTarget.ownerDocument.defaultView;
    const badgeWidth = badge.offsetWidth || 180;
    const left = Math.max(4, Math.min(rect.left, ownerWindow.innerWidth - badgeWidth - 4));
    const top = rect.top > 42
      ? rect.top - 34
      : Math.min(ownerWindow.innerHeight - 32, rect.bottom + 6);
    badge.style.left = `${left}px`;
    badge.style.top = `${Math.max(4, top)}px`;
    positionSpotlight();
  }

  function installAssistantStyles(targetDocument) {
    if (targetDocument && !panel.isSpotlightEnabled()) removeSpotlightNodes(targetDocument);
    if (!targetDocument || targetDocument.getElementById(STYLE_ID)) return;
    const style = targetDocument.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .${HIGHLIGHT_CLASS} { outline: 3px solid #ff9f1c !important; outline-offset: 3px !important; box-shadow: 0 0 0 6px rgba(255,159,28,.18) !important; }
      .${BADGE_CLASS} { position: fixed; z-index: 2147483646; max-width: 310px; padding: 5px 9px; border-radius: 5px; color: #fff; background: #d66b00; box-shadow: 0 3px 10px rgba(0,0,0,.25); font: 600 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif; pointer-events: none; }
      .${SPOTLIGHT_ROOT_CLASS} { position: fixed; inset: 0; z-index: 2147483644; pointer-events: none; overflow: hidden; }
      .${SPOTLIGHT_CUTOUT_CLASS} { position: absolute; box-sizing: border-box; border-radius: 6px; box-shadow: 0 0 0 9999px rgba(8, 16, 32, .52), 0 0 0 3px rgba(255, 159, 28, .95), 0 0 22px 4px rgba(255, 159, 28, .45); }
      .${DANGER_RING_CLASS} { position: absolute; box-sizing: border-box; border: 2px dashed #d33a2c; border-radius: 5px; box-shadow: 0 0 0 3px rgba(211, 58, 44, .22); }
    `;
    (targetDocument.head || targetDocument.documentElement).appendChild(style);
  }

  function highlightIn(targetDocument, targetWindow, element, step, label, scroll = true) {
    clearHighlight();
    if (!element) return;
    highlighted = element;
    highlightedWindow = targetWindow;
    badgeTarget = element;
    badgeStep = step;
    badgeLabel = label;
    installAssistantStyles(targetDocument);
    element.classList.add(HIGHLIGHT_CLASS);
    badge = targetDocument.createElement('div');
    badge.className = BADGE_CLASS;
    badge.style.cssText = 'all: initial; display: block; position: fixed; z-index: 2147483646; box-sizing: border-box; width: max-content; max-width: 310px; padding: 5px 9px; border-radius: 5px; color: #fff; background: #d66b00; box-shadow: 0 3px 10px rgba(0,0,0,.25); font: 600 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif; pointer-events: none;';
    badge.textContent = panel.lang === 'en'
      ? `Step ${step} · ${BADGE_EN[label] || label}`
      : `第 ${step} 步 · ${label}`;
    (targetDocument.body || targetDocument.documentElement).appendChild(badge);
    spotlightDangerSignature = '';
    targetWindow.addEventListener('scroll', scheduleBadgePosition, true);
    targetWindow.addEventListener('resize', scheduleBadgePosition);
    if (scroll) element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    positionBadge();
    targetWindow.setTimeout(scheduleBadgePosition, 350);
  }

  function highlight(element, step, label, scroll = true) {
    if (pageDocument && pageWindow) highlightIn(pageDocument, pageWindow, element, step, label, scroll);
  }

  /* 被动指导标记（页面附加、待回读重读）：只有工作区实际可见时才画到真实页面上；
     用户手动定位、步进、预览、提交等显式操作仍直接调用 highlight*。 */
  function highlightAuto(element, step, label, scroll = false) {
    if (panel.isWorkspaceVisible()) highlight(element, step, label, scroll);
  }

  function selectedControl() {
    const selection = panel.getSelection();
    return imei.findControl(controls, selection.port, selection.slot);
  }

  function snapshotControls() {
    return controls.map((control) => ({ name: control.name, value: control.value }));
  }

  function assertSnapshotMatches(snapshot, message) {
    const current = new Map(controls.map((control) => [control.name, control.value]));
    const changed = !Array.isArray(snapshot)
      || snapshot.length !== controls.length
      || current.size !== controls.length
      || snapshot.some((item) => !current.has(item.name) || current.get(item.name) !== item.value);
    if (changed) throw new Error(message);
  }

  function restoreInputSnapshot(snapshot) {
    const byName = new Map(controls.map((control) => [control.name, control]));
    if (snapshot.some((saved) => !byName.has(saved.name))) {
      throw new Error('页面输入框集合已变化，不能完整恢复快照。');
    }
    snapshot.forEach((saved) => {
      const control = byName.get(saved.name);
      control.element.value = saved.value;
      dispatchInput(control);
    });
    controls = imei.collectImeiControls(pageDocument);
  }

  function readPage() {
    controls = imei.collectImeiControls(pageDocument);
    const mode = imei.getMode(pageDocument);
    panel.setPage(mode, controls);
    if (mode !== 0) {
      panel.setResult('info', '当前模式不允许直接编辑端口 IMEI。请先查看第 1 步；助手不会擅自切换模式。');
    } else {
      panel.setResult('info', `已读取 ${controls.length} 个真实 IMEI 输入框。请选择单个或批量修改。`);
    }
  }

  function revealMenuLink(targetWindow, link) {
    const submenu = link.closest('.menuSub');
    const menu = link.closest('.leftMenu');
    const header = menu && menu.querySelector('.menuHdr');
    if (submenu && header && targetWindow.getComputedStyle(submenu).display === 'none') {
      header.click();
    }
  }

  function canLeaveCurrentPage() {
    if (panel.plan && !panel.plan.attempted) {
      panel.setResult('unconfirmed', '当前预览尚未完成，请先取消或确认真实 Submit。');
      return false;
    }
    if (panel.etmsPlan && !panel.etmsPlan.attempted) {
      panel.setResult('unconfirmed', '当前 ETMS 预览尚未完成，请先取消或确认真实 Submit。');
      return false;
    }
    if (panel.eimsPlan && !panel.eimsPlan.attempted) {
      panel.setResult('unconfirmed', '当前 EIMS 预览尚未完成，请先取消或确认真实 Submit。');
      return false;
    }
    return true;
  }

  function syncProfile() {
    if (!isMainPage) return;
    let detection = { profile: 'unknown', source: 'none', detail: '' };
    const modelText = readTopModelText();
    // 型号或软件版本已经可判定时，不再重复扫描整个左侧菜单。
    const needsMenuEvidence = deviceProfile.classifyModelText(modelText).profile === 'unknown'
      && deviceProfile.classifySoftwareVersion(softwareVersion).profile === 'unknown';
    const leftFrame = needsMenuEvidence ? findFrame('left') : null;
    try {
      detection = deviceProfile.detect(
        leftFrame ? leftFrame.contentDocument : null,
        moduleRegistry,
        { modelText, softwareVersion }
      );
    } catch (_) {
      // A menu that is still loading is insufficient evidence, not a voice device.
    }
    if (
      (detection.source === 'menu' || detection.profile === 'unknown')
      && softwareDetectionState === 'idle'
      && Date.now() - profileDetectionStartedAt >= 1500
    ) {
      loadSoftwareVersion();
    }
    detectedProfile = detection.profile;
    detectedProfileDetail = detection.detail || '';
    effectiveProfile = deviceProfile.resolveEffective(profilePreference, detectedProfile);
    panel.setProfileState(profilePreference, detectedProfile, effectiveProfile, detectedProfileDetail);
    const visibleModules = deviceProfile.modulesForProfile(moduleRegistry.listModules(), effectiveProfile);
    const signature = visibleModules.map((module) => module.id).join('|');
    if (signature !== moduleSignature) {
      moduleSignature = signature;
      panel.setModules(visibleModules);
      if (!pageDocument && activeModule && !visibleModules.some((module) => module.id === activeModule.id)) {
        activeModule = null;
        panel.showModules();
      }
    }
  }

  async function loadProfilePreference() {
    const sequence = profileChangeSequence;
    let loadedPreference = 'auto';
    try {
      loadedPreference = deviceProfile.normalizePreference(await profileStorage('get'));
    } catch (_) {
      loadedPreference = 'auto';
    }
    if (sequence === profileChangeSequence) profilePreference = loadedPreference;
    syncProfile();
  }

  function openModule(moduleId) {
    const module = moduleRegistry.getModule(moduleId);
    if (!module) {
      panel.setResult('failure', '未找到该内置功能模块。');
      return;
    }
    if (module.id === 'save-reboot') {
      locateReboot();
      return;
    }
    if (!canLeaveCurrentPage()) return;
    // 主动模块导航：离开文档视图，让后续页面附加正常进入对应工作区。
    panel.leaveDocs();
    const leftFrame = findFrame('left');
    if (!leftFrame) {
      panel.setResult('unconfirmed', '当前页面没有真实左侧菜单，未执行导航。');
      return;
    }
    try {
      const leftWindow = leftFrame.contentWindow;
      const leftDocument = leftFrame.contentDocument;
      const link = moduleRegistry.findMenuLink(leftDocument, module);
      if (!link || !deviceProfile.isModuleAvailable(leftDocument, module)) throw new Error('missing or unavailable menu');
      revealMenuLink(leftWindow, link);
      highlightIn(leftDocument, leftWindow, link, 1, `打开${module.name}`, true);
      activeModule = module;
      link.click();
      // 导航确实已由助手发起：放行接下来那一次页面附加，即使自动弹出指导已关闭。
      panel.markExplicitOpen();
      if (module.id !== 'imei') panel.showModules(module.id, module);
      panel.setResult('info', `已点击真实“${module.name}”菜单，等待功能页面返回。`);
    } catch (_) {
      panel.setResult('unconfirmed', `未在真实左侧菜单找到可用的“${module.name}”，未执行导航。`);
    }
  }

  function locateReboot(options = {}) {
    const leftFrame = findFrame('left');
    if (!leftFrame) {
      panel.setResult('unconfirmed', '当前是直接打开的功能页，没有左侧真实菜单。请回到 main_en.html 后使用保存/重启指导。');
      return;
    }
    try {
      const leftWindow = leftFrame.contentWindow;
      const leftDocument = leftFrame.contentDocument;
      const link = moduleRegistry.findMenuLink(leftDocument, 'save-reboot');
      if (!link || !deviceProfile.isModuleAvailable(leftDocument, moduleRegistry.getModule('save-reboot'))) throw new Error('missing or unavailable menu');
      revealMenuLink(leftWindow, link);
      const onImeiPage = Boolean(pageDocument && !panel.imeiWorkspace.hidden);
      const lastStep = panel.workflow === 'batch' ? 6 : 4;
      const badgeStep = options.badgeStep || (onImeiPage ? lastStep : 1);
      if (onImeiPage) panel.setStep(lastStep);
      highlightIn(leftDocument, leftWindow, link, badgeStep, '点击 Save and Reboot；进入后仍需单独确认', true);
      panel.setResult('info', options.message || '已定位真实 Save and Reboot 菜单。保存/重启可能中断连接，本版本不会自动点击或自动重启。');
    } catch (_) {
      panel.setResult('unconfirmed', '未在真实左侧菜单找到 Save and Reboot，未执行任何操作。');
    }
  }

  function readEtmsPage() {
    const current = etms.readCurrent(pageDocument);
    if (!current) throw new Error('未找到 ETMS 设备网管表单。');
    panel.setEtmsPage(current);
    return current;
  }

  function etmsStepTarget(step) {
    const current = etms.readCurrent(pageDocument);
    if (!current) return null;
    const elements = current.elements;
    if (step === 1) return pageDocument.querySelector('#ID_EjoinRemMgmtBox_Body') || pageDocument.querySelector('#EjoinRemMgmtBox');
    if (step === 2) return elements.radios.find((radio) => Number(radio.value) === etms.ETMS_TYPE) || elements.checked;
    if (step === 3) return elements.server;
    if (step === 4) return elements.submit;
    return elements.status;
  }

  function highlightEtmsStep(step, scroll = true) {
    const labels = {
      1: '确认设备网管区块',
      2: '选择 ETMS 网管类型',
      3: '在真实表单填写服务器、端口、账号、密码',
      4: '核对预览后点击真实 Submit',
      5: '等待状态回读为 OK'
    };
    panel.setEtmsStep(step);
    highlight(etmsStepTarget(step), step, labels[step] || 'ETMS 注册', scroll);
  }

  // ETMS 状态由设备页面异步刷新（注册成功后再回到本页时，附加瞬间状态往往还没就绪），
  // 工作区激活期间每秒同步一次当前状态行；只读页面、只更新显示，不触碰表单和预览。
  function refreshEtmsStatus() {
    if (etmsSubmitting || !pageDocument) return;
    const now = Date.now();
    if (now - etmsStatusRefreshAt < 1000) return;
    etmsStatusRefreshAt = now;
    const current = etms.readCurrent(pageDocument);
    if (current) panel.refreshEtmsCurrent(current);
  }

  function scheduleEtmsVerification(targetDocument, delay) {
    if (etmsVerificationTimer) clearTimeout(etmsVerificationTimer);
    const sequence = ++etmsVerificationSequence;
    etmsVerificationTimer = setTimeout(() => {
      if (sequence !== etmsVerificationSequence || targetDocument !== pageDocument) return;
      verifyEtmsPending(targetDocument).catch((error) => {
        etmsSubmitting = false;
        panel.setBusy(false);
        panel.setResult('unconfirmed', `ETMS 回读处理失败：${error.message}。请人工核对真实页面。`);
      });
    }, delay);
  }

  async function verifyEtmsPending(targetDocument) {
    if (targetDocument !== pageDocument || !pageWindow) return;
    const pending = await pendingStorage('get', null, ETMS_STORAGE_KEY);
    if (targetDocument !== pageDocument) return;
    if (!pending || pending.kind !== 'etms' || pending.origin !== pageWindow.location.origin || pending.path !== pageWindow.location.pathname) return;
    if (Date.now() - pending.createdAt > 15 * 60 * 1000) {
      await pendingStorage('remove', null, ETMS_STORAGE_KEY);
      etmsSubmitting = false;
      panel.setBusy(false);
      panel.clearEtmsPreview();
      panel.setResult('unconfirmed', '一次 ETMS 注册已超过 15 分钟，停止自动回读。请人工检查真实页面状态。');
      return;
    }
    const current = etms.readCurrent(pageDocument);
    panel.setEtmsPage(current);
    panel.setEtmsStep(5);
    const result = etms.evaluateRegistrationReadback(pending, current);
    etmsSubmitting = false;
    panel.setBusy(false);
    if (result.status === 'success') {
      panel.clearEtmsPreview();
      panel.setEtmsStep(5);
      panel.setResult('success', result.message);
      highlightAuto(current && current.elements.status, 5, 'ETMS 状态 OK');
      await pendingStorage('remove', null, ETMS_STORAGE_KEY);
      return;
    }
    if (result.status === 'failure') {
      panel.clearEtmsPreview();
      panel.setResult('failure', result.message);
      highlightAuto(current && current.elements.status, 5, 'ETMS 回读不一致');
      await pendingStorage('remove', null, ETMS_STORAGE_KEY);
      return;
    }
    if (pending.attempts < 12) {
      pending.attempts += 1;
      await pendingStorage('set', pending, ETMS_STORAGE_KEY);
      panel.setResult('unconfirmed', `${result.message} ${(pending.attempts * 2.5).toFixed(1)} 秒后重读（第 ${pending.attempts}/12 次）。`);
      highlightAuto(current && current.elements.status, 5, '等待 ETMS 状态 OK');
      scheduleEtmsVerification(targetDocument, 2500);
      return;
    }
    await pendingStorage('remove', null, ETMS_STORAGE_KEY);
    panel.clearEtmsPreview();
    panel.setResult('unconfirmed', `${result.message} 已等待约 30 秒，请人工核对 ETMS 状态。`);
  }

  async function submitEtmsChanges(plan) {
    if (etmsSubmitting) return;
    const current = etms.readCurrent(pageDocument);
    if (!current) throw new Error('真实 ETMS 表单已不存在，未执行提交。');
    if (!etms.snapshotsEqual(plan.snapshot, etms.snapshot(current))) {
      throw new Error('预览后真实表单已变化，已停止 Submit。请重新生成预览。');
    }
    if (current.type !== etms.ETMS_TYPE) {
      throw new Error('真实表单的网管类型已不是 ETMS，已停止 Submit。');
    }
    if (!current.passwordFilled) {
      throw new Error('真实密码框已为空，请在真实表单重新填写密码后再提交。');
    }
    const submittedDocument = pageDocument;
    const pending = {
      version: 1,
      kind: 'etms',
      origin: pageWindow.location.origin,
      path: pageWindow.location.pathname,
      expected: {
        type: etms.ETMS_TYPE,
        server: plan.server,
        port: String(plan.port),
        account: plan.account
      },
      attempts: 0,
      createdAt: Date.now()
    };
    await pendingStorage('set', pending, ETMS_STORAGE_KEY);
    if (pageDocument !== submittedDocument) {
      await pendingStorage('remove', null, ETMS_STORAGE_KEY);
      throw new Error('等待写入回读记录时真实页面已变化，未点击 Submit。请重新识别页面并预览。');
    }
    etmsSubmitting = true;
    panel.setBusy(true);
    panel.markEtmsAttempted();
    panel.setEtmsStep(5);
    panel.setResult('info', '正在点击真实表单原有的 Submit。结果必须等待状态回读为 OK。');
    highlight(current.elements.submit, 4, '已调用真实 Submit，等待状态 OK', false);
    current.elements.submit.click();
    panel.markSubmittedForReboot('etms-registration');
    scheduleEtmsVerification(submittedDocument, 1000);
  }

  function readEimsPage() {
    const current = eims.readCurrent(pageDocument);
    if (!current) throw new Error('未找到 EIMS 注册表单。');
    panel.setEimsPage(current);
    return current;
  }

  function selectEimsTypeOnPage() {
    const current = eims.readCurrent(pageDocument);
    const result = eims.selectEimsType(current);
    if (result.changed && pageWindow) {
      result.typeSelect.dispatchEvent(new pageWindow.Event('input', { bubbles: true }));
      result.typeSelect.dispatchEvent(new pageWindow.Event('change', { bubbles: true }));
    }
    return readEimsPage();
  }

  function eimsStepTarget(step) {
    const current = eims.readCurrent(pageDocument);
    if (!current) return null;
    const elements = current.elements;
    if (step === 1) return pageDocument.querySelector('#ID_ESN_Box_Body') || pageDocument.querySelector('#ESN_Box');
    if (step === 2) return elements.typeSelect;
    if (step === 3) return elements.server;
    if (step === 4) return elements.submit;
    return elements.status;
  }

  function highlightEimsStep(step, scroll = true) {
    panel.setEimsStep(step);
    if (step === 5) {
      // EIMS 注册状态必须保存并重启后才会显示；只定位真实菜单，不自动点击或重启。
      locateReboot({
        badgeStep: 5,
        message: '已定位真实 Save and Reboot 菜单。EIMS 注册状态必须保存并重启后才会显示；请手动完成保存重启，设备恢复后回到本页，助手会继续核对注册状态。'
      });
      return;
    }
    const labels = {
      1: '确认基本设置区块',
      2: '选择 EIMS 服务器类型',
      3: '在真实表单填写服务器、协议、用户名、密码',
      4: '核对预览后点击真实 Submit',
      6: '重启后等待注册状态回读为 OK'
    };
    highlight(eimsStepTarget(step), step, labels[step] || 'EIMS 注册', scroll);
  }

  // 与 ETMS 相同：EIMS 状态要等保存重启、回到本页后才就绪，工作区激活期间每秒
  // 同步一次当前状态行；只读页面、只更新显示，不触碰表单和预览。
  function refreshEimsStatus() {
    if (eimsSubmitting || !pageDocument) return;
    const now = Date.now();
    if (now - eimsStatusRefreshAt < 1000) return;
    eimsStatusRefreshAt = now;
    const current = eims.readCurrent(pageDocument);
    if (current) panel.refreshEimsCurrent(current);
  }

  function readSipPage() {
    const current = sip.readCurrent(pageDocument);
    if (!current) throw new Error('未找到 SIP 基本设置和 SIP 账号表。');
    panel.setSipPage(current);
    return current;
  }

  function locateSipPhoneBook(step) {
    const current = sip.readCurrent(pageDocument);
    if (!current || current.modeValue !== sip.SIP_MODES.POINT_TO_POINT) {
      panel.setResult('unconfirmed', '电话本仅用于点对点模式。请先在真实 SIP 页面确认 Protocol Mode 为 Point-to-Point；助手不会代为切换。');
      return;
    }
    const leftFrame = findFrame('left');
    if (!leftFrame) {
      panel.setResult('unconfirmed', '当前没有真实左侧菜单，无法定位 Phone Book。');
      return;
    }
    try {
      const leftWindow = leftFrame.contentWindow;
      const leftDocument = leftFrame.contentDocument;
      const link = moduleRegistry.findMenuLink(leftDocument, sip.PHONE_BOOK_MODULE);
      if (!link || !deviceProfile.isModuleAvailable(leftDocument, sip.PHONE_BOOK_MODULE)) throw new Error('missing or unavailable menu');
      revealMenuLink(leftWindow, link);
      highlightIn(leftDocument, leftWindow, link, step, 'Phone Book：手动 Add New / Submit', true);
      panel.setResult('info', '已定位真实 Phone Book 菜单（仅点对点可用）。多个送量 IP 时，由你手动 Add New/Submit，填写 Remote Gateway ID、Gateway IP、Gateway Port；助手不点击链接、不新增或删除记录。');
    } catch (_) {
      panel.setResult('unconfirmed', '未在真实左侧菜单找到可用的 Phone Book，未执行任何操作。');
    }
  }

  function highlightSipStep(step, scroll = true) {
    const current = sip.readCurrent(pageDocument);
    panel.setSipStep(step);
    const action = sip.stepAction(current, step);
    if (action === 'reboot') {
      locateReboot({
        badgeStep: step,
        message: current && current.modeValue === sip.SIP_MODES.POINT_TO_POINT
          ? '已定位真实 Save and Reboot 菜单。请手动保存重启；点对点不显示 Ready，设备恢复后通过实际双向呼叫验证。'
          : '已定位真实 Save and Reboot 菜单。请手动保存重启；设备恢复后回到 SIP 账号表，本次所有目标端口均为 Ready 才确认成功。'
      });
      return;
    }
    if (action === 'phone-book') {
      locateSipPhoneBook(step);
      return;
    }
    const labels = {
      0: {
        1: '选择点对点模式',
        2: '检查双向网络互通',
        3: '填写 SIP 服务器和端口',
        5: '核对后手动点击真实 Submit',
        7: '点对点无 Ready，通过实际呼叫验证'
      },
      1: {
        1: '选择注册模式',
        2: '填写共享 SIP 账号和密码',
        3: '填写 SIP 服务器和端口',
        4: '按需配置 Security 中继',
        5: '核对整张表后手动点击真实 Submit',
        7: '在 SIP 账号表核对 Ready'
      },
      2: {
        1: '选择多端口注册',
        2: '按线路或群组填写 SIP 账号',
        3: '填写每端口 SIP 服务器',
        4: '核对全部端口后手动点击账号表 Submit',
        6: '逐端口核对 Ready'
      }
    };
    // 只定位真实字段或按钮，绝不改写值，也绝不调用 Submit.click()。
    highlight(sip.stepTarget(current, step), step, current && labels[current.modeValue] && labels[current.modeValue][step] || 'SIP 注册', scroll);
  }

  function refreshSipPage() {
    if (!pageDocument || !activeModule || activeModule.id !== 'sip-registration') return;
    const current = sip.readCurrent(pageDocument);
    if (current) {
      const modeChanged = panel.refreshSipCurrent(current);
      if (modeChanged && panel.isWorkspaceVisible()) highlightSipStep(1, false);
    }
  }

  function readSmsTestPage() {
    const current = smsTest.readCurrent(pageDocument);
    if (!current) throw new Error('未找到真实 Send SMS 区块或端口控件。');
    panel.setSmsTestPage(current);
    return current;
  }

  function openSmsStatistics() {
    const leftFrame = findFrame('left');
    if (!leftFrame) {
      panel.setResult('unconfirmed', '当前没有真实左侧菜单，无法打开短信统计。');
      return;
    }
    try {
      const leftWindow = leftFrame.contentWindow;
      const leftDocument = leftFrame.contentDocument;
      const link = moduleRegistry.findMenuLink(leftDocument, smsTest.SMS_STATS_MODULE);
      if (!link || !deviceProfile.isModuleAvailable(leftDocument, smsTest.SMS_STATS_MODULE)) throw new Error('missing or unavailable menu');
      revealMenuLink(leftWindow, link);
      highlightIn(leftDocument, leftWindow, link, 5, '打开短信统计', true);
      activeModule = moduleRegistry.getModule('sms-test');
      link.click();
      panel.markExplicitOpen();
      panel.showModules('sms-test', moduleRegistry.getModule('sms-test'));
      panel.setResult('info', '已打开真实短信统计页面。请选择统计范围并核对各端口结果；助手不会点击 ClearData。');
    } catch (_) {
      panel.setResult('unconfirmed', '未在真实左侧菜单找到可用的短信统计入口，未执行导航。');
    }
  }

  function highlightSmsTestStep(step, scroll = true) {
    const current = smsTest.readCurrent(pageDocument);
    if (smsTest.stepAction(step) === 'statistics') {
      openSmsStatistics();
      return;
    }
    panel.setSmsTestStep(step);
    const labels = {
      1: '选择测试端口',
      2: '填写收件人',
      3: '填写短信内容',
      4: '人工点击真实 Send',
      5: '核对成功/失败计数'
    };
    // 只定位真实控件，绝不读取号码/内容，也绝不调用 Send.click()。
    highlight(smsTest.stepTarget(current, step), step, labels[step] || '测试短信', scroll);
  }

  function readSmppPage() {
    const current = smpp.readCurrent(pageDocument);
    if (!current) throw new Error('未找到真实 SMPP 设置表单。');
    panel.setSmppPage(current);
    return current;
  }

  function highlightSmppStep(step, scroll = true) {
    const current = smpp.readCurrent(pageDocument);
    panel.setSmppStep(step);
    const labels = {
      1: '选择 Client 或 Server',
      2: '确认网络与公网条件',
      3: '确认账号在哪里创建',
      4: '填写对端 IP 和端口',
      5: '按需核对高级设置',
      6: '人工提交真实表单',
      7: '核对状态并测试短信'
    };
    // 只定位真实结构；不读取配置值，也绝不调用 Submit/Add New/Delete。
    highlight(smpp.stepTarget(current, step), step, labels[step] || 'SMPP 设置', scroll);
  }

  function scheduleEimsVerification(targetDocument, delay) {
    if (eimsVerificationTimer) clearTimeout(eimsVerificationTimer);
    const sequence = ++eimsVerificationSequence;
    eimsVerificationTimer = setTimeout(() => {
      if (sequence !== eimsVerificationSequence || targetDocument !== pageDocument) return;
      verifyEimsPending(targetDocument).catch((error) => {
        eimsSubmitting = false;
        panel.setBusy(false);
        panel.setResult('unconfirmed', `EIMS 回读处理失败：${error.message}。请人工核对真实页面。`);
      });
    }, delay);
  }

  async function verifyEimsPending(targetDocument) {
    if (targetDocument !== pageDocument || !pageWindow) return;
    const pending = await pendingStorage('get', null, EIMS_STORAGE_KEY);
    if (targetDocument !== pageDocument) return;
    if (!pending || pending.kind !== 'eims' || pending.origin !== pageWindow.location.origin || pending.path !== pageWindow.location.pathname) return;
    // 保存重启加设备恢复可能耗时较长，EIMS 待回读记录保留 60 分钟。
    if (Date.now() - pending.createdAt > 60 * 60 * 1000) {
      await pendingStorage('remove', null, EIMS_STORAGE_KEY);
      eimsSubmitting = false;
      panel.setBusy(false);
      panel.clearEimsPreview();
      panel.setResult('unconfirmed', '一次 EIMS 注册已超过 60 分钟，停止自动回读。请人工检查真实页面注册状态。');
      return;
    }
    const current = eims.readCurrent(pageDocument);
    panel.setEimsPage(current);
    const result = eims.evaluateRegistrationReadback(pending, current);
    eimsSubmitting = false;
    panel.setBusy(false);
    if (result.status === 'success') {
      panel.clearEimsPreview();
      panel.setEimsStep(6);
      panel.setResult('success', result.message);
      highlightAuto(current && current.elements.status, 6, 'EIMS 注册状态 OK');
      await pendingStorage('remove', null, EIMS_STORAGE_KEY);
      return;
    }
    if (result.status === 'failure') {
      panel.clearEimsPreview();
      panel.setResult('failure', result.message);
      highlightAuto(current && current.elements.status, 6, 'EIMS 回读不一致');
      await pendingStorage('remove', null, EIMS_STORAGE_KEY);
      return;
    }
    if (result.status === 'awaiting-reboot') {
      // 表单已保存但设备尚未重启：状态行必然为空，这不是失败。保留待回读记录并
      // 低频重读一段时间；用户完成保存重启回到本页时，附加流程会重新核对。
      panel.clearEimsPreview();
      panel.setEimsStep(5);
      if (pending.attempts < 12) {
        pending.attempts += 1;
        await pendingStorage('set', pending, EIMS_STORAGE_KEY);
        panel.setResult('unconfirmed', `${result.message} 请完成第 5 步保存并重启；${(pending.attempts * 5).toFixed(0)} 秒后重读（第 ${pending.attempts}/12 次）。`);
        scheduleEimsVerification(targetDocument, 5000);
      } else {
        panel.setResult('unconfirmed', `${result.message} 请完成第 5 步保存并重启；设备恢复后回到本页会自动继续核对。`);
      }
      return;
    }
    if (pending.attempts < 12) {
      pending.attempts += 1;
      await pendingStorage('set', pending, EIMS_STORAGE_KEY);
      panel.setResult('unconfirmed', `${result.message} ${(pending.attempts * 2.5).toFixed(1)} 秒后重读（第 ${pending.attempts}/12 次）。`);
      highlightAuto(current && current.elements.status, 6, '等待 EIMS 注册状态');
      scheduleEimsVerification(targetDocument, 2500);
      return;
    }
    await pendingStorage('remove', null, EIMS_STORAGE_KEY);
    panel.clearEimsPreview();
    panel.setResult('unconfirmed', `${result.message} 已等待约 30 秒，请人工核对 EIMS 注册状态。`);
  }

  async function submitEimsChanges(plan) {
    if (eimsSubmitting) return;
    const current = eims.readCurrent(pageDocument);
    if (!current) throw new Error('真实 EIMS 表单已不存在，未执行提交。');
    if (!eims.snapshotsEqual(plan.snapshot, eims.snapshot(current))) {
      throw new Error('预览后真实表单已变化，已停止 Submit。请重新生成预览。');
    }
    if (current.type !== eims.EIMS_TYPE) {
      throw new Error('真实表单的服务器类型已不是 EIMS，已停止 Submit。');
    }
    if (!current.passwordFilled) {
      throw new Error('真实密码框已为空，请在真实表单重新填写密码后再提交。');
    }
    const submittedDocument = pageDocument;
    const pending = {
      version: 1,
      kind: 'eims',
      origin: pageWindow.location.origin,
      path: pageWindow.location.pathname,
      expected: {
        type: eims.EIMS_TYPE,
        server: plan.server,
        protocol: plan.protocol,
        username: plan.username
      },
      attempts: 0,
      createdAt: Date.now()
    };
    await pendingStorage('set', pending, EIMS_STORAGE_KEY);
    if (pageDocument !== submittedDocument) {
      await pendingStorage('remove', null, EIMS_STORAGE_KEY);
      throw new Error('等待写入回读记录时真实页面已变化，未点击 Submit。请重新识别页面并预览。');
    }
    eimsSubmitting = true;
    panel.setBusy(true);
    panel.markEimsAttempted();
    panel.setEimsStep(5);
    panel.setResult('info', '正在点击真实表单原有的 Submit。提交后必须保存并重启设备，注册状态才会显示。');
    highlight(current.elements.submit, 4, '已调用真实 Submit', false);
    current.elements.submit.click();
    panel.markSubmittedForReboot('eims-settings');
    scheduleEimsVerification(submittedDocument, 1000);
  }

  function exportDiagnostics() {
    recordDiagnostic('diagnostics-exported');
    const manifest = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest
      ? chrome.runtime.getManifest()
      : { version: 'dev' };
    const report = {
      product: 'SKYLINE 页面助手',
      version: manifest.version,
      generatedAt: new Date().toISOString(),
      path: pageWindow ? pageWindow.location.pathname : location.pathname,
      module: activeModule ? activeModule.id : null,
      spotlightEnabled: panel.isSpotlightEnabled(),
      note: '仅包含路径、模块和诊断事件；不包含账号、密码、配置值、Cookie 或完整设备 URL。',
      events: diagnostics
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `skyline-diagnostics-${manifest.version}-${Date.now()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    panel.setResult('info', '诊断报告已导出；不包含账号、密码、配置值、Cookie 或完整设备 URL。');
  }

  // 扩展重载不会移除旧内容脚本插入的宿主；新面板创建前先移除，避免双面板。
  document.querySelectorAll('#skyline-page-assistant-host').forEach((host) => host.remove());
  const panel = new globalThis.SkylinePanel({
    onWorkflowChange(workflow) {
      if (panel.plan && panel.plan.kind === 'batch') {
        panel.setResult('unconfirmed', '当前批量预览仍占用页面输入框。请先“取消预览”恢复快照，或核对后确认 Submit，再切换功能。');
        return;
      }
      panel.setWorkflow(workflow);
      const step = 1;
      highlight(modeRadio(), step, '确认“指定 IMEI 前缀”模式', false);
    },
    onStep(step) {
      panel.setStep(step);
      if (step === 1) {
        highlight(modeRadio(), 1, '确认“指定 IMEI 前缀”模式');
        return;
      }
      if ((panel.workflow === 'single' && step === 4) || (panel.workflow === 'batch' && step === 6)) {
        locateReboot();
        return;
      }
      if (panel.workflow === 'single') {
        if (step === 2) {
          const control = selectedControl();
          highlight(control && control.element, 2, '在这个真实输入框填写 IMEI');
        } else {
          highlight(realSubmitButton(), 3, '核对预览后点击真实 Submit');
        }
        return;
      }
      if (step === 2) {
        const seed = firstEditableControl();
        highlight(seed && seed.element, 2, '范围起点：在这里填入前 8 位');
      } else if (step === 3) {
        highlight(realButton('Copy'), 3, '真实 Copy：填充其他空白框');
      } else if (step === 4) {
        highlight(realButton('AutoComplete'), 4, '真实 Auto Complete：随机补齐并计算校验位');
      } else {
        highlight(realSubmitButton(), 5, '核对全部变更后点击真实 Submit');
      }
    },
    onEtmsStep(step) {
      if (!pageDocument || !activeModule || activeModule.id !== 'etms-registration') {
        openModule('etms-registration');
        return;
      }
      highlightEtmsStep(step);
    },
    onEtmsPreview() {
      try {
        const current = etms.readCurrent(pageDocument);
        if (!current) throw new Error('当前页面不是可识别的 ETMS 设备网管页面。');
        const plan = etms.createChangePlan(current);
        panel.setEtmsPreview(plan);
        highlightEtmsStep(4, false);
      } catch (error) {
        panel.setResult('failure', error.message);
      }
    },
    onEtmsCancel() {
      panel.clearEtmsPreview();
      panel.setEtmsStep(3);
      panel.setResult('info', '已取消 ETMS 预览；未点击 Submit，真实表单保持你填写的内容。');
      highlightEtmsStep(3, false);
    },
    onEtmsExecute(plan) {
      submitEtmsChanges(plan).catch((error) => {
        etmsSubmitting = false;
        panel.setBusy(false);
        panel.setResult('failure', error.message);
      });
    },
    onEimsStep(step) {
      if (!pageDocument || !activeModule || activeModule.id !== 'eims-settings') {
        openModule('eims-settings');
        return;
      }
      highlightEimsStep(step);
    },
    onEimsPreview() {
      try {
        const current = eims.readCurrent(pageDocument);
        if (!current) throw new Error('当前页面不是可识别的 EIMS 注册页面。');
        const plan = eims.createChangePlan(current);
        panel.setEimsPreview(plan);
        highlightEimsStep(4, false);
      } catch (error) {
        panel.setResult('failure', error.message);
      }
    },
    onEimsCancel() {
      panel.clearEimsPreview();
      panel.setEimsStep(3);
      panel.setResult('info', '已取消 EIMS 预览；未点击 Submit，真实表单保持你填写的内容。');
      highlightEimsStep(3, false);
    },
    onEimsExecute(plan) {
      submitEimsChanges(plan).catch((error) => {
        eimsSubmitting = false;
        panel.setBusy(false);
        panel.setResult('failure', error.message);
      });
    },
    onSipStep(step) {
      if (!pageDocument || !activeModule || activeModule.id !== 'sip-registration') {
        openModule('sip-registration');
        return;
      }
      highlightSipStep(step);
    },
    onSmsTestStep(step) {
      if (!pageDocument || !activeModule || activeModule.id !== 'sms-test') {
        openModule('sms-test');
        return;
      }
      highlightSmsTestStep(step);
    },
    onSmppStep(step) {
      if (!pageDocument || !activeModule || activeModule.id !== 'smpp-settings') {
        openModule('smpp-settings');
        return;
      }
      highlightSmppStep(step);
    },
    onTargetChange() {
      panel.setStep(2);
      const control = selectedControl();
      highlight(control && control.element, 2, '在这个真实输入框填写 IMEI');
    },
    onPreview(selection) {
      try {
        readPage();
        const control = imei.findControl(controls, selection.port, selection.slot);
        const plan = imei.createChangePlan(imei.getMode(pageDocument), control, selection.value);
        plan.formSnapshot = snapshotControls();
        panel.setPreview(plan);
        panel.setStep(3);
        highlight(realSubmitButton(), 3, '核对预览后点击真实 Submit');
      } catch (error) {
        panel.setResult('failure', error.message);
      }
    },
    onBatchPrepare(selection) {
      let preparationSnapshot = null;
      try {
        if (imei.getMode(pageDocument) !== 0) throw new Error('当前不是可编辑模式，请先查看第 1 步。');
        const prefix = imei.normalizeBatchPrefix(selection.prefix);
        readPage();
        const batchControls = imei.selectBatchControls(
          controls,
          selection.startPort,
          selection.endPort,
          selection.slotCount
        );
        const operationControls = selection.scope === 'all'
          ? batchControls
          : batchControls.filter((control) => control.value === '');
        const seed = operationControls[0];
        if (!seed) {
          throw new Error(selection.scope === 'all'
            ? '所选范围没有可编辑的 IMEI 输入框。'
            : '所选范围没有空白槽位，未准备批量修改。');
        }
        const copyButton = realButton('Copy');
        const autoButton = realButton('AutoComplete');
        const clearButton = realButton('Clear');
        if (!copyButton || !autoButton || !clearButton) throw new Error('找不到真实 Copy、Clear 或 Auto Complete 按钮，未准备批量修改。');

        const before = controls.map((control) => ({ ...control }));
        const beforeSnapshot = snapshotControls();
        preparationSnapshot = beforeSnapshot;
        const enabledElements = new Set(operationControls.map((control) => control.element));
        const tableInputs = Array.from(pageDocument.querySelectorAll('#ID_TabImeiList input'));
        const disabledSnapshot = tableInputs.map((element) => ({ element, disabled: element.disabled }));
        try {
          tableInputs.forEach((element) => { element.disabled = !enabledElements.has(element); });
          if (selection.scope === 'all') {
            highlight(clearButton, 3, '清空所选范围', false);
            clearButton.click();
          }
          seed.element.value = prefix;
          dispatchInput(seed);
          panel.setStep(3);
          highlight(copyButton, 3, '复制到所选范围', false);
          copyButton.click();
          panel.setStep(4);
          highlight(autoButton, 4, '自动补全所选范围', false);
          autoButton.click();
        } finally {
          disabledSnapshot.forEach(({ element, disabled }) => { element.disabled = disabled; });
        }

        controls = imei.collectImeiControls(pageDocument);
        const changes = imei.buildBatchChanges(before, controls);
        if (!changes.length) throw new Error('真实按钮没有产生任何变更，请检查页面状态。');
        const operationNames = new Set(operationControls.map((control) => control.name));
        if (changes.some((change) => !operationNames.has(change.inputName))) {
          throw new Error('检测到处理方式目标之外的输入变化，已停止批量预览。');
        }
        changes.forEach((change) => imei.normalizeImei(change.finalValue));
        const plan = {
          kind: 'batch',
          prefix,
          scope: selection.scope,
          startPort: selection.startPort,
          endPort: selection.endPort,
          slotCount: selection.slotCount,
          targetCount: operationControls.length,
          beforeSnapshot,
          afterSnapshot: snapshotControls(),
          changes
        };
        panel.setBatchPreview(plan);
        panel.setStep(5);
        highlight(realSubmitButton(), 5, '核对全部变更后点击真实 Submit');
      } catch (error) {
        let recovery = '';
        if (preparationSnapshot) {
          try {
            controls = imei.collectImeiControls(pageDocument);
            restoreInputSnapshot(preparationSnapshot);
            readPage();
            panel.setWorkflow('batch');
            panel.setStep(2);
            recovery = ' 已恢复本次准备前的页面输入快照。';
          } catch (restoreError) {
            recovery = ` 快照恢复未完成：${restoreError.message}。请人工核对或刷新真实页面。`;
          }
        }
        panel.setResult('failure', `${error.message}${recovery} 本次没有点击 Submit。`);
      }
    },
    onBatchCancel(plan) {
      try {
        controls = imei.collectImeiControls(pageDocument);
        assertSnapshotMatches(plan.afterSnapshot, '预览后页面输入又发生变化，不能安全自动恢复。请人工核对或刷新真实页面。');
        restoreInputSnapshot(plan.beforeSnapshot);
        readPage();
        panel.setWorkflow('batch');
        panel.setStep(2);
        panel.setResult('info', '已恢复批量准备前的页面输入快照；本次没有点击 Submit，设备配置未提交。');
        const seed = firstEditableControl();
        highlight(seed && seed.element, 2, '已恢复快照，可重新填写前 8 位', false);
      } catch (error) {
        panel.setResult('unconfirmed', error.message);
      }
    },
    async onExecute(plan) {
      if (submitting) return;
      try {
        controls = imei.collectImeiControls(pageDocument);
        let changes;
        if (plan.kind === 'batch') {
          assertSnapshotMatches(plan.afterSnapshot, '预览后页面输入已变化，已停止 Submit。请重新生成批量预览。');
          changes = plan.changes;
        } else {
          assertSnapshotMatches(plan.formSnapshot, '预览后有输入框发生变化，已停止执行。请重新预览。');
          const control = imei.findControl(controls, plan.port, plan.slot);
          const freshPlan = imei.createChangePlan(imei.getMode(pageDocument), control, plan.enteredValue);
          if (freshPlan.finalValue !== plan.finalValue) throw new Error('页面状态已变化，请重新预览。');
          control.element.value = plan.enteredValue;
          dispatchInput(control);
          changes = [{
            inputName: plan.inputName,
            port: plan.port,
            slot: plan.slot,
            slotLabel: plan.slotLabel,
            previousValue: plan.previousValue,
            finalValue: plan.finalValue
          }];
        }
        await submitRealChanges(plan.kind, changes);
      } catch (error) {
        if (plan.kind === 'single' && !plan.attempted) {
          const control = imei.findControl(controls, plan.port, plan.slot);
          if (control && (control.value === plan.enteredValue || control.value === plan.finalValue)) {
            control.element.value = plan.previousValue;
            dispatchInput(control);
          }
        }
        submitting = false;
        panel.setBusy(false);
        panel.setResult('failure', error.message);
      }
    },
    async onProfileChange(value) {
      const previous = profilePreference;
      const sequence = ++profileChangeSequence;
      profilePreference = deviceProfile.normalizePreference(value);
      if (profilePreference === 'auto') {
        softwareVersion = '';
        softwareDetectionState = 'idle';
        profileDetectionStartedAt = Date.now();
      }
      syncProfile();
      try {
        await profileStorage('set', profilePreference);
      } catch (error) {
        if (sequence !== profileChangeSequence) return;
        profilePreference = previous;
        syncProfile();
        panel.setResult('failure', `设备类型偏好保存失败：${error.message}。本次已恢复原选择。`);
      }
    },
    onModuleOpen: openModule,
    onGuidanceHidden() {
      clearHighlight();
    },
    onSpotlightChange() {
      recordDiagnostic('spotlight-preference', panel.isSpotlightEnabled() ? 'on' : 'off');
      if (!panel.isSpotlightEnabled()) {
        clearSpotlight();
        return;
      }
      if (badge && badgeTarget && badgeTarget.isConnected && highlightedWindow) positionSpotlight();
    },
    onDiagnosticsExport: exportDiagnostics,
    onLangChange() {
      // 语言切换后，真实页面上现有的步骤徽标按新语言立即重绘，不滚动页面。
      if (badge && badgeTarget && badgeTarget.isConnected && highlightedWindow) {
        highlightIn(badgeTarget.ownerDocument, highlightedWindow, badgeTarget, badgeStep, badgeLabel, false);
      }
    },
    onBackModules() {
      if (!canLeaveCurrentPage()) return;
      clearHighlight();
      panel.leaveDocs();
      if (panel.fixedModuleId) panel.showWorkspaceTab('details');
      panel.showModules(activeModule && activeModule.id, activeModule);
      panel.setResult('info', '已返回功能列表，真实功能页面保持不变。');
    },
    onRebootGuide() {
      if (activeModule && activeModule.id === 'sip-registration' && sip.readCurrent(pageDocument)) {
        // 三种模式的保存重启都在倒数第二步，最后一步分别核对 Ready 或实际呼叫。
        highlightSipStep(panel.currentSipSteps().length - 1);
        return;
      }
      locateReboot();
    }
  });

  syncProfile();
  panel.setShell(isMainPage);
  panel.toggle(isMainPage);

  async function submitRealChanges(kind, changes) {
    const submitButton = realSubmitButton();
    if (!submitButton) throw new Error('找不到设备原有的 Submit 按钮，未执行修改。');
    const submittedDocument = pageDocument;
    const pending = {
      version: 2,
      kind,
      origin: pageWindow.location.origin,
      path: pageWindow.location.pathname,
      changes,
      verificationAttempts: 0,
      createdAt: Date.now()
    };
    await pendingStorage('set', pending);
    if (pageDocument !== submittedDocument || !submitButton.isConnected) {
      await pendingStorage('remove');
      throw new Error('等待写入回读记录时真实页面已变化，未点击 Submit。请重新识别页面并预览。');
    }
    submitting = true;
    panel.setBusy(true);
    panel.markAttempted();
    panel.setStep(kind === 'batch' ? 5 : 3);
    panel.setResult('info', `已准备 ${changes.length} 项变更，正在点击真实 Submit。结果必须等待页面回读。`);
    highlight(submitButton, kind === 'batch' ? 5 : 3, '已调用真实 Submit，等待设备返回', false);
    submitButton.click();
    panel.markSubmittedForReboot('imei');
    setTimeout(() => {
      if (!submitting || pageDocument !== submittedDocument) return;
      submitting = false;
      panel.setBusy(false);
      panel.setResult('unconfirmed', '已调用真实 Submit，但页面尚未完成返回。设备可能有延迟或校验提示；当前不能确认保存成功。');
    }, 7000);
  }

  async function verifyPendingOperation(targetDocument) {
    let pending = await pendingStorage('get');
    if (targetDocument !== pageDocument) return;
    if (!pending || !pageWindow || pending.origin !== pageWindow.location.origin || pending.path !== pageWindow.location.pathname) return;
    if (Date.now() - pending.createdAt > 15 * 60 * 1000) {
      await pendingStorage('remove');
      submitting = false;
      panel.setBusy(false);
      panel.setResult('unconfirmed', '一次待回读操作已超过 15 分钟，停止自动重试。请人工检查真实页面。');
      return;
    }
    if (pending.version === 1) {
      pending = {
        version: 2,
        kind: 'single',
        origin: pending.origin,
        path: pending.path,
        changes: [{
          inputName: pending.inputName,
          port: pending.port,
          slot: pending.slot,
          slotLabel: pending.slotLabel,
          previousValue: pending.previousValue,
          finalValue: pending.finalValue
        }],
        verificationAttempts: 0,
        createdAt: pending.createdAt
      };
    }
    if (!Array.isArray(pending.changes) || !pending.changes.length) return;

    controls = imei.collectImeiControls(pageDocument);
    const result = imei.evaluateBatchReadback(pending, controls);
    panel.setPage(imei.getMode(pageDocument), controls);
    panel.setWorkflow(pending.kind === 'batch' ? 'batch' : 'single');
    if (pending.kind !== 'batch') panel.selectTarget(pending.changes[0].port, pending.changes[0].slot);
    panel.setStep(pending.kind === 'batch' ? 5 : 3);
    submitting = false;
    panel.setBusy(false);

    if (result.status === 'success') {
      panel.clearPreview();
      panel.setResult('success', result.message);
      await pendingStorage('remove');
    } else if (pending.verificationAttempts < 2) {
      pending.verificationAttempts += 1;
      await pendingStorage('set', pending);
      const delay = pending.verificationAttempts * 2500;
      panel.setResult('unconfirmed', `${result.message} 将在 ${delay / 1000} 秒后刷新真实功能页重读（第 ${pending.verificationAttempts}/2 次重试）。`);
      const sequence = ++verificationSequence;
      verificationTimer = setTimeout(() => {
        if (sequence !== verificationSequence || pageDocument !== targetDocument || !pageWindow) return;
        pageWindow.location.reload();
      }, delay);
    } else {
      panel.clearPreview();
      panel.setResult(result.status, `${result.message} 已完成 2 次自动重读，请人工核对设备状态。`);
      await pendingStorage('remove');
    }
    const first = controls.find((control) => control.name === pending.changes[0].inputName);
    highlightAuto(first && first.element, pending.kind === 'batch' ? 5 : 3, '提交后的真实回读位置');
  }

  function attachPage(targetDocument, targetWindow) {
    clearHighlight();
    if (verificationTimer) clearTimeout(verificationTimer);
    verificationSequence += 1;
    pageDocument = targetDocument;
    pageWindow = targetWindow;
    activeModule = moduleRegistry.getModule('imei');
    submitting = false;
    etmsSubmitting = false;
    panel.setBusy(false);
    installAssistantStyles(pageDocument);
    readPage();
    panel.toggle(true);
    if (panel.isWorkspaceVisible()) highlight(modeRadio(), 1, '确认“指定 IMEI 前缀”模式', false);
    verifyPendingOperation(targetDocument).catch((error) => {
      submitting = false;
      panel.setBusy(false);
      panel.setResult('unconfirmed', `真实页面已返回，但待回读记录处理失败：${error.message}。请人工核对当前值。`);
    });
  }

  function attachEtmsPage(targetDocument, targetWindow) {
    clearHighlight();
    if (etmsVerificationTimer) clearTimeout(etmsVerificationTimer);
    etmsVerificationSequence += 1;
    pageDocument = targetDocument;
    pageWindow = targetWindow;
    controls = [];
    activeModule = moduleRegistry.getModule('etms-registration');
    submitting = false;
    etmsSubmitting = false;
    eimsSubmitting = false;
    panel.setBusy(false);
    installAssistantStyles(pageDocument);
    readEtmsPage();
    panel.toggle(true);
    if (panel.isWorkspaceVisible()) highlightEtmsStep(1, false);
    verifyEtmsPending(targetDocument).catch((error) => {
      etmsSubmitting = false;
      panel.setBusy(false);
      panel.setResult('unconfirmed', `真实页面已返回，但 ETMS 回读记录处理失败：${error.message}。请人工核对当前状态。`);
    });
  }

  function attachEimsPage(targetDocument, targetWindow) {
    clearHighlight();
    if (eimsVerificationTimer) clearTimeout(eimsVerificationTimer);
    eimsVerificationSequence += 1;
    pageDocument = targetDocument;
    pageWindow = targetWindow;
    controls = [];
    activeModule = moduleRegistry.getModule('eims-settings');
    submitting = false;
    etmsSubmitting = false;
    eimsSubmitting = false;
    panel.setBusy(false);
    installAssistantStyles(pageDocument);
    selectEimsTypeOnPage();
    panel.toggle(true);
    if (panel.isWorkspaceVisible()) highlightEimsStep(1, false);
    verifyEimsPending(targetDocument).catch((error) => {
      eimsSubmitting = false;
      panel.setBusy(false);
      panel.setResult('unconfirmed', `真实页面已返回，但 EIMS 回读记录处理失败：${error.message}。请人工核对当前状态。`);
    });
  }

  function attachSipPage(targetDocument, targetWindow) {
    clearHighlight();
    pageDocument = targetDocument;
    pageWindow = targetWindow;
    controls = [];
    activeModule = moduleRegistry.getModule('sip-registration');
    submitting = false;
    etmsSubmitting = false;
    eimsSubmitting = false;
    panel.setBusy(false);
    installAssistantStyles(pageDocument);
    readSipPage();
    panel.setResult('info', '已识别 SIP 注册真实表单。助手只读取协议模式并定位步骤；请自行填写、提交并核对状态。');
    panel.toggle(true);
    if (panel.isWorkspaceVisible()) highlightSipStep(1, false);
  }

  function attachSmsTestPage(targetDocument, targetWindow) {
    clearHighlight();
    pageDocument = targetDocument;
    pageWindow = targetWindow;
    controls = [];
    activeModule = moduleRegistry.getModule('sms-test');
    submitting = false;
    etmsSubmitting = false;
    eimsSubmitting = false;
    panel.setBusy(false);
    installAssistantStyles(pageDocument);
    readSmsTestPage();
    panel.setResult('info', '已识别真实 Send SMS 区块。请按步骤选择端口、填写并人工发送；助手不读取号码或内容，也不会代发。');
    panel.toggle(true);
    if (panel.isWorkspaceVisible()) highlightSmsTestStep(1);
  }

  function attachSmppPage(targetDocument, targetWindow) {
    clearHighlight();
    pageDocument = targetDocument;
    pageWindow = targetWindow;
    controls = [];
    activeModule = moduleRegistry.getModule('smpp-settings');
    submitting = false;
    etmsSubmitting = false;
    eimsSubmitting = false;
    panel.setBusy(false);
    installAssistantStyles(pageDocument);
    readSmppPage();
    panel.setResult('info', '已识别真实 SMPP 设置表单。请按 Client/Server 步骤自行填写、提交并验收；助手不读取配置值，也不会代提交。');
    panel.toggle(true);
    if (panel.isWorkspaceVisible()) highlightSmppStep(1);
  }

  function attachSmsStatsPage(targetDocument, targetWindow) {
    clearHighlight();
    pageDocument = targetDocument;
    pageWindow = targetWindow;
    controls = [];
    activeModule = moduleRegistry.getModule('sms-test');
    submitting = false;
    etmsSubmitting = false;
    eimsSubmitting = false;
    panel.setBusy(false);
    if (!smsTest.readStatsCurrent(pageDocument)) throw new Error('真实短信统计表尚未加载完成。');
    // 统计页只需要直接查看真实表格：保留功能导航与一句提示，不再展开第二套步骤表单。
    panel.showModules('sms-test', moduleRegistry.getModule('sms-test'));
    panel.setResult('info', '已打开短信统计页面。请选择时间范围，核对各端口发送成功、失败及成功率；ClearData 请手动操作。');
    panel.toggle(true);
  }

  function detachPage() {
    const discardedPreview = Boolean((panel.plan && !panel.plan.attempted) || (panel.etmsPlan && !panel.etmsPlan.attempted) || (panel.eimsPlan && !panel.eimsPlan.attempted));
    clearHighlight();
    if (verificationTimer) clearTimeout(verificationTimer);
    if (etmsVerificationTimer) clearTimeout(etmsVerificationTimer);
    if (eimsVerificationTimer) clearTimeout(eimsVerificationTimer);
    verificationSequence += 1;
    etmsVerificationSequence += 1;
    eimsVerificationSequence += 1;
    pageDocument = null;
    pageWindow = null;
    controls = [];
    submitting = false;
    etmsSubmitting = false;
    eimsSubmitting = false;
    panel.setBusy(false);
    panel.clearEtmsPreview();
    panel.clearEimsPreview();
    panel.clearPreview();
    if (isMainPage) {
      panel.showModules(activeModule && activeModule.id, activeModule);
      panel.toggle(true);
      if (discardedPreview) {
        panel.setResult('unconfirmed', '真实功能页已切换，未提交预览已关闭；本次没有点击 Submit。');
      }
    } else {
      panel.toggle(false);
    }
  }

  function syncPage() {
    syncProfile();
    if (isDirectImeiPage) {
      if (pageDocument !== document && imei.isSupportedPage(location, document) && imei.hasImeiControls(document)) {
        attachPage(document, window);
      }
      return;
    }
    const rightFrame = findFrame('right');
    if (!rightFrame) return;
    try {
      const targetWindow = rightFrame.contentWindow;
      const targetDocument = rightFrame.contentDocument;
      const isImei = imei.isSupportedPage(targetWindow.location, targetDocument) && imei.hasImeiControls(targetDocument);
      const isEtms = !isImei && etms.isSupportedPage(targetWindow.location, targetDocument);
      const isEims = !isImei && !isEtms && eims.isSupportedPage(targetWindow.location, targetDocument);
      const isSip = !isImei && !isEtms && !isEims && sip.isSupportedPage(targetWindow.location, targetDocument);
      const isSmpp = !isImei && !isEtms && !isEims && !isSip && smpp.isSupportedPage(targetWindow.location, targetDocument);
      const isSmsTest = !isImei && !isEtms && !isEims && !isSip && !isSmpp && smsTest.isSupportedPage(targetWindow.location, targetDocument);
      const isSmsStats = !isImei && !isEtms && !isEims && !isSip && !isSmpp && !isSmsTest && smsTest.isSupportedStatsPage(targetWindow.location, targetDocument);
      const nextModuleId = isImei ? 'imei'
        : (isEtms ? 'etms-registration'
          : (isEims ? 'eims-settings'
            : (isSip ? 'sip-registration'
              : (isSmpp ? 'smpp-settings'
                : ((isSmsTest || isSmsStats) ? 'sms-test' : null)))));
      if (nextModuleId) {
        if (pageDocument !== targetDocument) {
          if (pageDocument && activeModule && activeModule.id !== nextModuleId) detachPage();
          if (isImei) attachPage(targetDocument, targetWindow);
          else if (isEtms) attachEtmsPage(targetDocument, targetWindow);
          else if (isEims) attachEimsPage(targetDocument, targetWindow);
          else if (isSip) attachSipPage(targetDocument, targetWindow);
          else if (isSmpp) attachSmppPage(targetDocument, targetWindow);
          else if (isSmsTest) attachSmsTestPage(targetDocument, targetWindow);
          else attachSmsStatsPage(targetDocument, targetWindow);
          recordDiagnostic('page-attached', nextModuleId);
        } else if (isEtms) {
          refreshEtmsStatus();
        } else if (isEims) {
          refreshEimsStatus();
        } else if (isSip) {
          refreshSipPage();
        }
      } else {
        activeModule = moduleRegistry.matchLocation(targetWindow.location);
        if (pageDocument) detachPage();
        else {
          panel.showModules(activeModule && activeModule.id, activeModule);
          panel.toggle(true);
        }
      }
    } catch (error) {
      recordDiagnostic('page-sync-error', error && error.name ? error.name : 'Error');
      if (pageDocument) detachPage();
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message && message.type === 'skyline.toggle-panel') {
      if (pageDocument) panel.toggle();
      sendResponse({ ok: Boolean(pageDocument) });
    }
  });

  clearLegacyGuideMarkers();
  recordDiagnostic('controller-started');
  syncPage();
  if (isMainPage) {
    loadProfilePreference();
    schedulePageSync();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) schedulePageSync(3000);
      else requestPageSync();
    });
  }
})();
