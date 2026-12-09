(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SkylineSmpp = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 只识别 smpp_config 的真实结构并返回定位目标。
     不读取模式、账号、密码、IP、端口、目的地址、高级配置或状态值，
     不提供改值、Submit、Add New/Delete 或保存重启 API。 */
  function readCurrent(doc) {
    if (!doc) return null;
    const mode = doc.querySelector('#ID_smpp_enable');
    const listenPort = doc.querySelector('[name="smpp_port"]');
    const accountTable = doc.querySelector('#ID_smppTableBox');
    const submitResponse = doc.querySelector('#ID_smpp_submit_resp');
    const form = mode && mode.closest('form');
    const submit = form && form.querySelector('input[type="submit"]');
    if (!mode || !listenPort || !accountTable || !submitResponse || !form || !submit) return null;
    return {
      elements: {
        modeRow: mode.closest('tr') || mode,
        listenPortRow: listenPort.closest('tr') || listenPort,
        accountTable,
        submitResponseRow: submitResponse.closest('tr') || submitResponse,
        submit
      }
    };
  }

  function stepTarget(current, step) {
    if (!current) return null;
    const elements = current.elements;
    return {
      1: elements.modeRow,
      2: elements.listenPortRow,
      3: elements.accountTable,
      4: elements.accountTable,
      5: elements.submitResponseRow,
      6: elements.submit,
      7: elements.accountTable
    }[step] || null;
  }

  function isSupportedPage(locationLike, doc) {
    return /^\/smpp_config_(?:en|cn)\.html$/.test(locationLike && locationLike.pathname)
      && Boolean(readCurrent(doc));
  }

  return { isSupportedPage, readCurrent, stepTarget };
});
