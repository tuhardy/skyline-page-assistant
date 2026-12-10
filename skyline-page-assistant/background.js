const PENDING_KEY = 'skyline.imei.pending';
const ETMS_PENDING_KEY = 'skyline.etms.pending';
const EIMS_PENDING_KEY = 'skyline.eims.pending';
const PROFILE_KEY = 'skyline.device-profile.preferences';
const PROFILE_PREFERENCES = ['auto', 'sms', 'voice'];
const UI_PREFS_KEY = 'skyline.ui.preferences';
const UI_LANGS = ['auto', 'zh', 'en'];
const UI_LAYOUTS = ['drawer', 'inspector'];
const UI_PANEL_IDS = ['navigation', 'preview', 'guide'];
const UI_COORDINATE_LIMIT = 10000;
const REBOOT_REMINDER_KEY = 'skyline.reboot.reminders';
const REBOOT_REMINDER_MODULES = ['imei', 'etms-registration', 'eims-settings'];

chrome.action.onClicked.addListener((tab) => {
  if (!tab.id) return;
  chrome.tabs.sendMessage(tab.id, { type: 'skyline.toggle-panel' }, () => {
    // Unsupported pages and closed frames have no receiver; no action is needed.
    void chrome.runtime.lastError;
  });
});

// chrome.storage.session is not exposed to content scripts by default. Keep it
// behind a narrow background broker instead of widening its access level.
// Pending records never include ETMS/EIMS passwords; only non-secret readback facts are stored.
// Keep preferences behind a fixed-key broker. The only accepted values are
// auto/sms/voice; device credentials, menus and configuration are never stored.
// UI preferences are equally narrow: fan pin ids, language, auto-open guidance,
// theater spotlight, the navigation layout and three sets of numeric panel coordinates.
function sanitizePanelPositions(value) {
  const positions = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return positions;
  for (const id of UI_PANEL_IDS) {
    const position = value[id];
    if (!position || typeof position !== 'object' || Array.isArray(position)) continue;
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) continue;
    positions[id] = {
      x: Math.min(UI_COORDINATE_LIMIT, Math.max(0, Math.round(position.x))),
      y: Math.min(UI_COORDINATE_LIMIT, Math.max(0, Math.round(position.y)))
    };
  }
  return positions;
}

function sanitizeUiPrefs(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const pinned = Array.isArray(value.pinned)
    ? [...new Set(value.pinned.filter((id) => typeof id === 'string' && /^[a-z0-9-]{1,40}$/i.test(id)))].slice(0, 4)
    : [];
  const lang = UI_LANGS.includes(value.lang) ? value.lang : 'auto';
  const autoGuide = typeof value.autoGuide === 'boolean' ? value.autoGuide : true;
  const spotlight = typeof value.spotlight === 'boolean' ? value.spotlight : true;
  const layout = UI_LAYOUTS.includes(value.layout) ? value.layout : 'drawer';
  const panelPositions = sanitizePanelPositions(value.panelPositions);
  return { pinned, lang, autoGuide, spotlight, layout, panelPositions };
}

// 保存重启提醒只记录由真实 Submit 触发过的模块 id；来源取自真实 sender，
// 不包含表单值、账号、密码或任何设备配置。
function sanitizeRebootReminders(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id) => REBOOT_REMINDER_MODULES.includes(id)))];
}

function profileOrigin(sender) {
  const url = new URL(sender && sender.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('不支持的设备页面来源。');
  return url.origin;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message) return;
  let operation;
  if (message.key === PROFILE_KEY && (message.type === 'skyline.profile.get' || message.type === 'skyline.profile.set')) {
    try {
      const origin = profileOrigin(sender);
      if (message.type === 'skyline.profile.set' && !PROFILE_PREFERENCES.includes(message.value)) {
        throw new Error('无效的设备类型偏好。');
      }
      operation = chrome.storage.local.get(PROFILE_KEY).then((items) => {
        const saved = items[PROFILE_KEY];
        const preferences = saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...saved } : {};
        if (message.type === 'skyline.profile.get') {
          return PROFILE_PREFERENCES.includes(preferences[origin]) ? preferences[origin] : 'auto';
        }
        preferences[origin] = message.value;
        return chrome.storage.local.set({ [PROFILE_KEY]: preferences }).then(() => message.value);
      });
    } catch (error) {
      operation = Promise.reject(error);
    }
  } else if (message.key === UI_PREFS_KEY && (message.type === 'skyline.ui.get' || message.type === 'skyline.ui.set')) {
    try {
      const origin = profileOrigin(sender);
      operation = chrome.storage.local.get(UI_PREFS_KEY).then((items) => {
        const saved = items[UI_PREFS_KEY];
        const all = saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...saved } : {};
        if (message.type === 'skyline.ui.get') {
          return sanitizeUiPrefs(all[origin]);
        }
        const prefs = sanitizeUiPrefs(message.value);
        if (!prefs) throw new Error('无效的界面偏好。');
        all[origin] = prefs;
        return chrome.storage.local.set({ [UI_PREFS_KEY]: all }).then(() => prefs);
      });
    } catch (error) {
      operation = Promise.reject(error);
    }
  } else if (message.key === REBOOT_REMINDER_KEY && ['skyline.reboot.get', 'skyline.reboot.add', 'skyline.reboot.clear'].includes(message.type)) {
    try {
      const origin = profileOrigin(sender);
      operation = chrome.storage.session.get(REBOOT_REMINDER_KEY).then((items) => {
        const saved = items[REBOOT_REMINDER_KEY];
        const all = saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...saved } : {};
        const current = sanitizeRebootReminders(all[origin]);
        if (message.type === 'skyline.reboot.get') return current;
        if (message.type === 'skyline.reboot.clear') {
          if (!Object.hasOwn(all, origin)) return [];
          delete all[origin];
          return chrome.storage.session.set({ [REBOOT_REMINDER_KEY]: all }).then(() => []);
        }
        if (!REBOOT_REMINDER_MODULES.includes(message.value)) throw new Error('无效的保存重启提醒模块。');
        const next = sanitizeRebootReminders([...current, message.value]);
        all[origin] = next;
        return chrome.storage.session.set({ [REBOOT_REMINDER_KEY]: all }).then(() => next);
      });
    } catch (error) {
      operation = Promise.reject(error);
    }
  } else if (message.key === PENDING_KEY || message.key === ETMS_PENDING_KEY || message.key === EIMS_PENDING_KEY) {
    if (message.type === 'skyline.pending.get') {
      operation = chrome.storage.session.get(message.key).then((items) => items[message.key]);
    } else if (message.type === 'skyline.pending.set') {
      operation = chrome.storage.session.set({ [message.key]: message.value });
    } else if (message.type === 'skyline.pending.remove') {
      operation = chrome.storage.session.remove(message.key);
    } else {
      return;
    }
  } else {
    return;
  }
  operation.then(
    (value) => sendResponse({ ok: true, value }),
    (error) => sendResponse({ ok: false, error: error.message })
  );
  return true;
});
