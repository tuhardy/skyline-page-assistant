(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SkylineSip = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 真实 protocol_config 页面指纹。这里只定位指导步骤，不读取账号、服务器或密码值，
     不生成提交计划，也不提供任何点击 Submit 的 API。 */
  const MODE_LABELS = {
    0: 'Point-to-Point / 点对点',
    1: 'Registration / 注册',
    2: 'Multiple Port Support / 多端口注册'
  };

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
        basicSubmit,
        accountsBox,
        accountTable,
        perPortServerRow: perPortServer ? (perPortServer.closest('tr') || perPortServer) : accountTable,
        accountSubmit,
        firstStatus: firstAccountStatus(accountTable)
      }
    };
  }

  function stepTarget(current, step) {
    if (!current) return null;
    const elements = current.elements;
    const perPort = current.modeValue === 2;
    if (step === 1) return elements.body;
    if (step === 2) return elements.mode;
    if (step === 3) return perPort ? elements.accountTable : elements.accountRow;
    if (step === 4) return perPort ? elements.perPortServerRow : elements.serverRow;
    if (step === 5) return perPort ? elements.accountSubmit : elements.basicSubmit;
    if (step === 6) return elements.firstStatus || elements.accountTable;
    return null;
  }

  function isSupportedPage(locationLike, doc) {
    return /^\/protocol_config_(?:en|cn)\.html$/.test(locationLike && locationLike.pathname)
      && Boolean(readCurrent(doc));
  }

  return {
    MODE_LABELS,
    isSupportedPage,
    readCurrent,
    stepTarget
  };
});
