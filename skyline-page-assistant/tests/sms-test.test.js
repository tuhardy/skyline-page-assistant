const test = require('node:test');
const assert = require('node:assert/strict');
const smsTest = require('../core/sms-test.js');

function element(props = {}) {
  return {
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    ...props
  };
}

// Real GoipSendSmsBox structure: form is nested in the box; port checkboxes are dynamic.
function smsDocument(options = {}) {
  const form = element({});
  const portRow = element({ id: 'port-row' });
  const recipientRow = element({ id: 'recipient-row' });
  const contentRow = element({ id: 'content-row' });
  const successRow = element({ id: 'success-row' });
  const failureRow = element({ id: 'failure-row' });
  const port = element({ closest: (selector) => selector === 'tr' ? portRow : null });
  Object.defineProperty(port, 'checked', { get() { throw new Error('port selection read'); } });
  const recipients = element({ closest: (selector) => selector === 'tr' ? recipientRow : null });
  const content = element({ closest: (selector) => selector === 'tr' ? contentRow : null });
  const success = element({ closest: (selector) => selector === 'tr' ? successRow : null });
  const failure = element({ closest: (selector) => selector === 'tr' ? failureRow : null });
  for (const [name, el] of Object.entries({ recipients, content, success, failure })) {
    Object.defineProperty(el, 'value', { get() { throw new Error(`${name} value read`); } });
  }
  const send = options.missingSend ? null : element({ id: 'ID_BtnSend' });
  const fields = new Map([
    ['#goip_sms_dst', recipients], ['[name="goip_sms_dst"]', recipients],
    ['#goip_sms_send', content], ['[name="goip_sms_send"]', content],
    ['#ID_BtnSend', send], ['[name="goip_sms_sent"]', success],
    ['[name="goip_sms_sendfail"]', failure], ['#ID_GoipSendSmsBox_Body', element({})],
    ['form', form]
  ]);
  const box = {
    querySelector: (selector) => fields.get(selector) || null,
    querySelectorAll: (selector) => selector === 'input[type="checkbox"]' ? [port] : [],
    closest: (selector) => selector === 'form' ? form : null
  };
  const doc = { querySelector: (selector) => selector === '#GoipSendSmsBox' ? box : null };
  return { doc, elements: { form, portRow, recipientRow, contentRow, send, successRow, failureRow } };
}

test('recognizes only the real bottom Send SMS form, not other goip_sms pages', () => {
  const { doc } = smsDocument();
  assert.equal(smsTest.isSupportedPage({ pathname: '/goip_sms_en.html' }, doc), true);
  assert.equal(smsTest.isSupportedPage({ pathname: '/goip_sms_cn.html' }, doc), true);
  assert.equal(smsTest.isSupportedPage({ pathname: '/goip_sms_ctl_en.html' }, doc), false);
  assert.equal(smsTest.isSupportedPage({ pathname: '/goip_sms_en.html?x=1' }, doc), false);
  assert.equal(smsTest.isSupportedPage({ pathname: '/goip_sms_en.html' }, smsDocument({ missingSend: true }).doc), false);
  assert.equal(smsTest.readCurrent(null), null);
});

test('reads only structural elements and never reads recipients, content, counts or port selections', () => {
  const current = smsTest.readCurrent(smsDocument().doc);
  assert.deepEqual(Object.keys(current), ['elements']);
  assert.equal(Object.hasOwn(current, 'recipients'), false);
  assert.equal(Object.hasOwn(current, 'content'), false);
  assert.equal(Object.hasOwn(current, 'success'), false);
  assert.equal(Object.hasOwn(current, 'failure'), false);
  assert.equal(Object.hasOwn(current, 'selectedPorts'), false);
});

test('maps all five guide steps to real fields and the Send button without sending', () => {
  const { doc, elements } = smsDocument();
  const current = smsTest.readCurrent(doc);
  assert.equal(smsTest.stepTarget(current, 1), elements.portRow);
  assert.equal(smsTest.stepTarget(current, 2), elements.recipientRow);
  assert.equal(smsTest.stepTarget(current, 3), elements.contentRow);
  assert.equal(smsTest.stepTarget(current, 4), elements.send);
  assert.equal(smsTest.stepTarget(current, 5), elements.successRow);
  assert.equal(smsTest.stepTarget(current, 6), null);
  assert.equal(smsTest.stepTarget(null, 1), null);
  assert.equal(smsTest.stepAction(5), 'statistics');
  assert.equal(smsTest.stepAction(1), 'locate');
});

test('recognizes statistics only after real data rows load and locates range and Total without reading counts', () => {
  const form = element({});
  const rangeRow = element({ id: 'range-row' });
  const range = element({ closest: (selector) => selector === 'tr' ? rangeRow : null });
  Object.defineProperty(range, 'value', { get() { throw new Error('range value read'); } });
  const totalCell = element({ textContent: 'Total' });
  const totalRow = element({
    querySelector: (selector) => selector === 'td' ? totalCell : null
  });
  Object.defineProperty(totalRow, 'textContent', { get() { throw new Error('full statistics row read'); } });
  const table = element({ querySelectorAll: (selector) => selector === 'tbody tr' ? [totalRow] : [] });
  const fields = new Map([
    ['#ID_SmsStatisticsBox_Select', range], ['#ID_TabSmsStat', table], ['form', form]
  ]);
  const box = {
    querySelector: (selector) => fields.get(selector) || null,
    closest: (selector) => selector === 'form' ? form : null
  };
  const doc = { querySelector: (selector) => selector === '#SmsStatBox' ? box : null };
  const current = smsTest.readStatsCurrent(doc);
  assert.deepEqual(Object.keys(current), ['elements']);
  assert.equal(smsTest.statsStepTarget(current, 1), rangeRow);
  assert.equal(smsTest.statsStepTarget(current, 2), totalRow);
  assert.equal(smsTest.isSupportedStatsPage({ pathname: '/goip_sms_stat_en.html' }, doc), true);
  assert.equal(smsTest.isSupportedStatsPage({ pathname: '/goip_sms_stat_cn.html' }, doc), true);
  assert.equal(smsTest.isSupportedStatsPage({ pathname: '/goip_sms_en.html' }, doc), false);
  assert.equal(smsTest.isSupportedStatsPage({ pathname: '/goip_sms_stat_en.html' }, null), false);
});
