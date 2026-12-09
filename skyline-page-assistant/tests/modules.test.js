const test = require('node:test');
const assert = require('node:assert/strict');
const modules = require('../core/modules.js');

test('registers unique bundled modules with only IMEI, ETMS and EIMS allowed to operate', () => {
  const list = modules.listModules();
  assert.equal(new Set(list.map((module) => module.id)).size, list.length);
  const allPages = list.flatMap((module) => module.pages);
  assert.equal(new Set(allPages).size, allPages.length);
  assert.deepEqual(list.filter((module) => module.capability === 'operation').map((module) => module.id), ['imei', 'etms-registration', 'eims-settings']);
  assert.equal(modules.getModule('save-reboot').capability, 'guide');
  assert.equal(modules.getModule('sms-test').capability, 'guide');
  assert.equal(modules.getModule('smpp-settings').capability, 'guide');
  assert.equal(modules.getModule('smpp-settings').family, 'sms');
  assert.deepEqual(modules.getModule('smpp-settings').pages, ['smpp_config_en.html', 'smpp_config_cn.html']);
  assert.equal(modules.getModule('sms-test').family, 'sms');
  assert.deepEqual(modules.getModule('sms-test').pages, ['goip_sms_en.html', 'goip_sms_cn.html', 'goip_sms_stat_en.html', 'goip_sms_stat_cn.html']);
  assert.equal(modules.getModule('sip-registration').capability, 'guide');
  assert.equal(modules.getModule('sip-registration').family, 'voice');
  assert.deepEqual(modules.getModule('sip-registration').pages, ['protocol_config_en.html', 'protocol_config_cn.html']);
  assert.equal(modules.getModule('missing'), null);
  assert.equal(modules.getModule('etms-registration').pages[0], 'user_management_en.html');
  assert.equal(modules.getModule('call-duration').name, '呼叫时长限制');
  assert.equal(modules.getModule('talk-numbers').name, '通话次数限制');
  assert.equal(modules.getModule('call-count').name, '呼叫次数限制');
  assert.equal(modules.getModule('call-control').name, '呼叫流量限制');
  assert.deepEqual(modules.getModule('call-duration').pages, ['call_dur_ctl_en.html', 'call_dur_ctl_cn.html'], 'Call Duration Limit label correction must not change its real menu mapping');
  assert.deepEqual(modules.getModule('talk-numbers').pages, ['goip_talks_ctl_en.html', 'goip_talks_ctl_cn.html'], 'correcting the Chinese label must not change the real menu mapping');
  assert.deepEqual(modules.getModule('call-count').pages, ['goip_calls_ctl_en.html', 'goip_calls_ctl_cn.html'], 'Call Num Control must remain a separate module');
  assert.deepEqual(modules.getModule('call-control').pages, ['call_ctrl_setting_en.html', 'call_ctrl_setting_cn.html'], 'Call Ctrl Settings label correction must not change its real menu mapping');
  assert.notEqual(modules.getModule('etms-registration').id, modules.getModule('eims-settings').id, 'ETMS registration must remain separate from EIMS registration');
});

test('matches only exact real functional-page filenames', () => {
  assert.equal(modules.matchLocation({ pathname: '/goip_imei_cn.html' }).id, 'imei');
  assert.equal(modules.matchLocation({ pathname: '/nested/eims_settings_en.html' }).id, 'eims-settings');
  assert.equal(modules.matchLocation({ pathname: '/protocol_config_cn.html' }).id, 'sip-registration');
  assert.equal(modules.matchLocation({ pathname: '/goip_sip_cn.html' }), null);
  assert.equal(modules.matchLocation({ pathname: '/goip_sms_cn.html' }).id, 'sms-test');
  assert.equal(modules.matchLocation({ pathname: '/goip_sms_ctl_cn.html' }).id, 'sms-control');
  assert.equal(modules.matchLocation({ pathname: '/goip_sms_stat_cn.html' }).id, 'sms-test');
  assert.equal(modules.matchLocation({ pathname: '/smpp_config_en.html' }).id, 'smpp-settings');
  assert.equal(modules.matchLocation({ pathname: '/goip_imei_cn.html?x=1' }), null);
  assert.equal(modules.matchLocation({ pathname: '/fake_goip_imei_cn.html' }), null);
  assert.equal(modules.matchLocation({ pathname: '/initial_config_cn.html' }), null);
});

test('finds real Chinese and English right-frame menu links without translated text', () => {
  const link = (href, text) => ({ href, text, getAttribute: (name) => (name === 'href' ? href : null) });
  const imei = link('goip_imei_cn.html', '任意翻译');
  const eims = link('eims_settings_cn.html', 'EIMS');
  const sip = link('protocol_config_cn.html', '任意 SIP 翻译');
  const smsTest = link('goip_sms_cn.html', '任意短信翻译');
  const smpp = link('smpp_config_cn.html', '任意 SMPP 翻译');
  const selectors = new Map([
    ['a[target="right"][href="goip_imei_cn.html"]', [imei]],
    ['a[target="right"][href="eims_settings_cn.html"]', [eims]],
    ['a[target="right"][href="protocol_config_cn.html"]', [sip]],
    ['a[target="right"][href="goip_sms_cn.html"]', [smsTest]],
    ['a[target="right"][href="smpp_config_cn.html"]', [smpp]]
  ]);
  const doc = { querySelectorAll: (selector) => selectors.get(selector) || [] };
  assert.equal(modules.findMenuLink(doc, 'imei'), imei);
  assert.equal(modules.findMenuLink(doc, modules.getModule('eims-settings')), eims);
  assert.equal(modules.findMenuLink(doc, 'sip-registration'), sip);
  assert.equal(modules.findMenuLink(doc, 'sms-test'), smsTest);
  assert.equal(modules.findMenuLink(doc, 'smpp-settings'), smpp);
  assert.equal(modules.findMenuLink(doc, 'sms-control'), null);
  assert.equal(modules.findMenuLink(null, 'imei'), null);
});

test('does not treat temporary or external URLs as ordinary module menu links', () => {
  const doc = { querySelectorAll: () => [] };
  assert.equal(modules.findMenuLink(doc, 'imei'), null);
  assert.equal(modules.matchLocation({ pathname: '/eims_cdr_en.html' }), null);
  assert.equal(modules.matchLocation({ pathname: '/login_cn.html' }), null);
});
