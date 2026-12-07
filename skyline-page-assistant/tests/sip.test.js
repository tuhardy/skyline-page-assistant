const test = require('node:test');
const assert = require('node:assert/strict');
const sip = require('../core/sip.js');

function element(props = {}) {
  return {
    value: '',
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    ...props
  };
}

// Faithful to the real protocol_config page: each form wraps its infoBox,
// shared fields are rows in Basic Settings and per-port status is the last td.
function sipDocument(options = {}) {
  const mode = element({ value: String(options.mode ?? 1) });
  const body = element({ id: 'ID_SipOtherConfigBox_Body' });
  const phoneRow = element({ id: 'ID_RegTel' });
  const accountRow = element({ id: 'ID_RegAcct' });
  const passwordRow = element({ id: 'ID_RegPwd' });
  // Even accidental value reads would fail the test; SIP guidance never reads credentials.
  Object.defineProperty(accountRow, 'value', { get() { throw new Error('account value read'); } });
  Object.defineProperty(passwordRow, 'value', { get() { throw new Error('password value read'); } });
  const serverRow = element({ id: 'shared-server-row' });
  const portRow = element({ id: 'shared-port-row' });
  const encryptionRow = element({ id: 'encryption-row' });
  const encryption = element({ closest: (selector) => selector === 'tr' ? encryptionRow : null });
  const server = element({ closest: (selector) => selector === 'tr' ? serverRow : null });
  const port = element({ closest: (selector) => selector === 'tr' ? portRow : null });
  const basicSubmit = options.missingSubmit ? null : element({ id: 'sip-basic-submit' });
  const accountSubmit = element({ id: 'sip-account-submit' });
  const basicForm = { querySelector: (selector) => selector === '.infoBoxBodyBtns input[type="submit"]' ? basicSubmit : null };
  const accountForm = { querySelector: (selector) => selector === '.infoBoxBodyBtns input[type="submit"]' ? accountSubmit : null };
  const basicFields = new Map([
    ['#ID_sip_reg', mode], ['[name="sip_reg"]', mode], ['#ID_RegTel', phoneRow],
    ['#ID_RegAcct', accountRow], ['#ID_RegPwd', passwordRow],
    ['[name="sip_domain"]', server], ['[name="sip_svrport"]', port],
    ['[name="crypt_method"]', encryption],
    ['#ID_SipOtherConfigBox_Body', body]
  ]);
  const basicBox = element({
    closest: (selector) => selector === 'form' ? basicForm : null,
    querySelector: (selector) => basicFields.get(selector) || null
  });
  const perPortServerRow = element({ id: 'sip-account-row' });
  const perPortServer = element({ closest: (selector) => selector === 'tr' ? perPortServerRow : null });
  const status = element({ id: '', title: options.status || 'Ready' });
  const accountDataRow = element({ querySelectorAll: (selector) => selector === 'td' ? [element(), status] : [] });
  const accountTable = element({
    id: 'ID_TabSipAccounts',
    querySelector: (selector) => selector === '[name="sip_port_svr(1)"]' ? perPortServer : null,
    querySelectorAll: (selector) => selector === 'tbody tr:not(.lastTr)' ? [accountDataRow] : []
  });
  const accountsBox = element({
    closest: (selector) => selector === 'form' ? accountForm : null,
    querySelector: (selector) => selector === '#ID_TabSipAccounts' ? accountTable : null
  });
  const doc = {
    querySelector(selector) {
      if (selector === '#SipOtherConfigBox') return basicBox;
      if (selector === '#SipAccountsBox') return accountsBox;
      return null;
    }
  };
  return { doc, elements: { mode, body, accountRow, serverRow, encryptionRow, basicSubmit, accountTable, perPortServerRow, accountSubmit, status } };
}

test('recognizes only real protocol_config pages with both SIP forms', () => {
  const { doc } = sipDocument();
  assert.equal(sip.isSupportedPage({ pathname: '/protocol_config_en.html' }, doc), true);
  assert.equal(sip.isSupportedPage({ pathname: '/protocol_config_cn.html' }, doc), true);
  assert.equal(sip.isSupportedPage({ pathname: '/goip_sip_en.html' }, doc), false);
  assert.equal(sip.isSupportedPage({ pathname: '/protocol_config_en.html?x=1' }, doc), false);
  assert.equal(sip.isSupportedPage({ pathname: '/protocol_config_en.html' }, sipDocument({ missingSubmit: true }).doc), false);
  assert.equal(sip.readCurrent(null), null);
});

test('reads only protocol mode and never reads account or password values', () => {
  const current = sip.readCurrent(sipDocument({ mode: 2 }).doc);
  assert.equal(current.modeValue, 2);
  assert.match(current.modeLabel, /Multiple Port Support/);
  assert.deepEqual(Object.keys(current), ['modeValue', 'modeLabel', 'elements']);
  assert.equal(Object.hasOwn(current, 'account'), false);
  assert.equal(Object.hasOwn(current, 'password'), false);
  assert.equal(Object.hasOwn(current, 'server'), false);
  assert.equal(Object.hasOwn(current, 'status'), false);
});

test('registration workflow starts with mode, covers relay/Submit and ends at Ready status', () => {
  const { doc, elements } = sipDocument({ mode: 1 });
  const current = sip.readCurrent(doc);
  assert.equal(sip.stepTarget(current, 1), elements.mode);
  assert.equal(sip.stepTarget(current, 2), elements.accountRow);
  assert.equal(sip.stepTarget(current, 3), elements.serverRow);
  assert.equal(sip.stepTarget(current, 4), elements.encryptionRow);
  assert.equal(sip.stepTarget(current, 5), elements.basicSubmit);
  assert.equal(sip.stepAction(current, 6), 'reboot');
  assert.equal(sip.stepTarget(current, 6), null);
  assert.equal(sip.stepTarget(current, 7), elements.status);
});

test('multiple-port workflow supports line/group rows and every-port Ready verification', () => {
  const { doc, elements } = sipDocument({ mode: 2 });
  const current = sip.readCurrent(doc);
  assert.equal(sip.stepTarget(current, 1), elements.mode);
  assert.equal(sip.stepTarget(current, 2), elements.accountTable);
  assert.equal(sip.stepTarget(current, 3), elements.perPortServerRow);
  assert.equal(sip.stepTarget(current, 4), elements.accountSubmit);
  assert.equal(sip.stepAction(current, 5), 'reboot');
  assert.equal(sip.stepTarget(current, 6), elements.accountTable);
});

test('point-to-point workflow needs no credentials or Ready and conditionally locates Phone Book', () => {
  const { doc, elements } = sipDocument({ mode: 0 });
  const current = sip.readCurrent(doc);
  assert.equal(sip.stepTarget(current, 1), elements.mode);
  assert.equal(sip.stepTarget(current, 2), elements.body);
  assert.equal(sip.stepTarget(current, 3), elements.serverRow);
  assert.equal(sip.stepAction(current, 4), 'phone-book');
  assert.equal(sip.stepTarget(current, 4), null);
  assert.equal(sip.stepTarget(current, 5), elements.basicSubmit);
  assert.equal(sip.stepAction(current, 6), 'reboot');
  assert.equal(sip.stepTarget(current, 7), elements.body);
  assert.deepEqual(sip.PHONE_BOOK_MODULE.pages, ['phone_book_en.html', 'phone_book_cn.html']);
  assert.equal(sip.stepAction(sip.readCurrent(sipDocument({ mode: 1 }).doc), 4), 'locate');
});
