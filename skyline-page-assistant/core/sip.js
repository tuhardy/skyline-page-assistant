(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SkylineSip = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 真实 protocol_config 页面指纹。只读取协议模式，不读取账号、密码、服务器、端口或状态值，
     不生成提交计划，也不提供点击 Submit、电话本新增/删除的 API。 */
  const SIP_MODES = Object.freeze({ POINT_TO_POINT: 0, REGISTRATION: 1, MULTIPLE_PORTS: 2 });
  const MODE_LABELS = {
    0: 'Point-to-Point / 点对点',
    1: 'Registration / 注册',
    2: 'Multiple Port Support / 多端口注册'
  };
  // Phone Book 是 SIP 点对点分支的内嵌定位目标，不作为独立全局功能注册。
  const PHONE_BOOK_MODULE = Object.freeze({
    id: 'phone-book',
    name: 'Phone Book / 电话本',
    capability: 'guide',
    family: 'voice',
    pages: Object.freeze(['phone_book_en.html', 'phone_book_cn.html'])
  });

  function firstAccountStatus(table) {
    if (!table) return null;
    const rows = Array.from(table.querySelectorAll('tbody tr:not(.lastTr)'));
    for (const row of rows) {
      const cells = row.querySelectorAll('td');
      if (cells.length) return cells[cells.length - 1];
    }
    return table;
  }

  function formSubmit(box) {
    const form = box && box.closest('form');
    return form && form.querySelector('.infoBoxBodyBtns input[type="submit"]');
  }

  function readCurrent(doc) {
    const basicBox = doc && doc.querySelector('#SipOtherConfigBox');
    const accountsBox = doc && doc.querySelector('#SipAccountsBox');
    if (!basicBox || !accountsBox) return null;
    const mode = basicBox.querySelector('#ID_sip_reg') || basicBox.querySelector('[name="sip_reg"]');
    const phoneRow = basicBox.querySelector('#ID_RegTel');
    const accountRow = basicBox.querySelector('#ID_RegAcct');
    const passwordRow = basicBox.querySelector('#ID_RegPwd');
    const server = basicBox.querySelector('[name="sip_domain"]');
    const port = basicBox.querySelector('[name="sip_svrport"]');
    const encryption = basicBox.querySelector('[name="crypt_method"]');
    const accountTable = accountsBox.querySelector('#ID_TabSipAccounts');
    const basicSubmit = formSubmit(basicBox);
    const accountSubmit = formSubmit(accountsBox);
    const perPortServer = accountTable && accountTable.querySelector('[name="sip_port_svr(1)"]');
    if (!mode || !phoneRow || !accountRow || !passwordRow || !server || !port
      || !accountTable || !basicSubmit || !accountSubmit) return null;
    const modeValue = Number(mode.value);
    return {
      modeValue: Number.isInteger(modeValue) ? modeValue : null,
      modeLabel: Object.hasOwn(MODE_LABELS, modeValue) ? MODE_LABELS[modeValue] : `Unknown / 未知 (${mode.value})`,
      elements: {
        basicBox,
        body: basicBox.querySelector('#ID_SipOtherConfigBox_Body') || basicBox,
        mode,
        phoneRow,
        accountRow,
        passwordRow,
        serverRow: server.closest('tr') || server,
        portRow: port.closest('tr') || port,
        encryptionRow: encryption ? (encryption.closest('tr') || encryption) : null,
        basicSubmit,
        accountsBox,
        accountTable,
        perPortServerRow: perPortServer ? (perPortServer.closest('tr') || perPortServer) : accountTable,
        accountSubmit,
        firstStatus: firstAccountStatus(accountTable)
      }
    };
  }

  function stepAction(current, step) {
    if (!current) return 'locate';
    if ((current.modeValue === SIP_MODES.REGISTRATION && step === 6)
      || (current.modeValue === SIP_MODES.MULTIPLE_PORTS && step === 5)
      || (current.modeValue === SIP_MODES.POINT_TO_POINT && step === 6)) return 'reboot';
    if (current.modeValue === SIP_MODES.POINT_TO_POINT && step === 4) return 'phone-book';
    return 'locate';
  }

  function stepTarget(current, step) {
    if (!current || stepAction(current, step) !== 'locate') return null;
    const elements = current.elements;
    if (current.modeValue === SIP_MODES.REGISTRATION) {
      return {
        1: elements.mode,
        2: elements.accountRow,
        3: elements.serverRow,
        4: elements.encryptionRow || elements.body,
        5: elements.basicSubmit,
        7: elements.firstStatus || elements.accountTable
      }[step] || null;
    }
    if (current.modeValue === SIP_MODES.MULTIPLE_PORTS) {
      return {
        1: elements.mode,
        2: elements.accountTable,
        3: elements.perPortServerRow,
        4: elements.accountSubmit,
        6: elements.accountTable
      }[step] || null;
    }
    if (current.modeValue === SIP_MODES.POINT_TO_POINT) {
      return {
        1: elements.mode,
        2: elements.body,
        3: elements.serverRow,
        5: elements.basicSubmit,
        7: elements.body
      }[step] || null;
    }
    return null;
  }

  function isSupportedPage(locationLike, doc) {
    return /^\/protocol_config_(?:en|cn)\.html$/.test(locationLike && locationLike.pathname)
      && Boolean(readCurrent(doc));
  }

  return {
    MODE_LABELS,
    PHONE_BOOK_MODULE,
    SIP_MODES,
    isSupportedPage,
    readCurrent,
    stepAction,
    stepTarget
  };
});
