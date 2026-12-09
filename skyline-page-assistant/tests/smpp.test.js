const test = require('node:test');
const assert = require('node:assert/strict');
const smpp = require('../core/smpp.js');

function element(props = {}) {
  return {
    closest() { return null; },
    querySelector() { return null; },
    ...props
  };
}

function smppDocument(options = {}) {
  const modeRow = element({ id: 'mode-row' });
  const listenPortRow = element({ id: 'listen-port-row' });
  const submitResponseRow = element({ id: 'submit-response-row' });
  const submit = options.missingSubmit ? null : element({ id: 'basic-submit' });
  const form = element({ querySelector: (selector) => selector === 'input[type="submit"]' ? submit : null });
  const mode = element({ closest: (selector) => selector === 'form' ? form : (selector === 'tr' ? modeRow : null) });
  const listenPort = element({ closest: (selector) => selector === 'tr' ? listenPortRow : null });
  const accountTable = element({ id: 'ID_smppTableBox' });
  const submitResponse = element({ closest: (selector) => selector === 'tr' ? submitResponseRow : null });
  for (const [name, el] of Object.entries({ mode, listenPort, submitResponse })) {
    Object.defineProperty(el, 'value', { get() { throw new Error(`${name} value read`); } });
  }
  const fields = new Map([
    ['#ID_smpp_enable', mode], ['[name="smpp_port"]', listenPort],
    ['#ID_smppTableBox', accountTable], ['#ID_smpp_submit_resp', submitResponse]
  ]);
  const doc = { querySelector: (selector) => fields.get(selector) || null };
  return { doc, elements: { modeRow, listenPortRow, accountTable, submitResponseRow, submit } };
}

test('recognizes only the real SMPP configuration structure', () => {
  assert.equal(smpp.isSupportedPage({ pathname: '/smpp_config_en.html' }, smppDocument().doc), true);
  assert.equal(smpp.isSupportedPage({ pathname: '/smpp_config_cn.html' }, smppDocument().doc), true);
  assert.equal(smpp.isSupportedPage({ pathname: '/goip_sms_en.html' }, smppDocument().doc), false);
  assert.equal(smpp.isSupportedPage({ pathname: '/smpp_config_en.html?x=1' }, smppDocument().doc), false);
  assert.equal(smpp.isSupportedPage({ pathname: '/smpp_config_en.html' }, smppDocument({ missingSubmit: true }).doc), false);
  assert.equal(smpp.readCurrent(null), null);
});

test('returns structural targets only and never reads configuration values', () => {
  const current = smpp.readCurrent(smppDocument().doc);
  assert.deepEqual(Object.keys(current), ['elements']);
  assert.deepEqual(Object.keys(current.elements).sort(), [
    'accountTable', 'listenPortRow', 'modeRow', 'submit', 'submitResponseRow'
  ].sort());
  assert.equal(Object.hasOwn(current, 'modeValue'), false);
  assert.equal(Object.hasOwn(current, 'accounts'), false);
  assert.equal(Object.hasOwn(current, 'status'), false);
});

test('maps seven steps to real controls without a submit or edit API', () => {
  const { doc, elements } = smppDocument();
  const current = smpp.readCurrent(doc);
  assert.equal(smpp.stepTarget(current, 1), elements.modeRow);
  assert.equal(smpp.stepTarget(current, 2), elements.listenPortRow);
  assert.equal(smpp.stepTarget(current, 3), elements.accountTable);
  assert.equal(smpp.stepTarget(current, 4), elements.accountTable);
  assert.equal(smpp.stepTarget(current, 5), elements.submitResponseRow);
  assert.equal(smpp.stepTarget(current, 6), elements.submit);
  assert.equal(smpp.stepTarget(current, 7), elements.accountTable);
  assert.equal(smpp.stepTarget(current, 8), null);
  assert.equal(smpp.stepTarget(null, 1), null);
  assert.equal(Object.hasOwn(smpp, 'submit'), false);
  assert.equal(Object.hasOwn(smpp, 'setValue'), false);
});
