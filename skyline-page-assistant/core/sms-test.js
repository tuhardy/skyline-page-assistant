(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SkylineSmsTest = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 只识别 goip_sms 页面底部的真实 Send SMS 区块并定位控件。
     不读取端口选择、收件人、短信内容、发送计数或清空按钮命令，不提供发送 API。 */
  function readCurrent(doc) {
    const box = doc && doc.querySelector('#GoipSendSmsBox');
    if (!box) return null;
    const form = box.querySelector('form') || box.closest('form');
    const portControls = Array.from(box.querySelectorAll('input[type="checkbox"]'));
    const recipients = box.querySelector('#goip_sms_dst') || box.querySelector('[name="goip_sms_dst"]');
    const content = box.querySelector('#goip_sms_send') || box.querySelector('[name="goip_sms_send"]');
    const send = box.querySelector('#ID_BtnSend');
    const success = box.querySelector('[name="goip_sms_sent"]');
    const failure = box.querySelector('[name="goip_sms_sendfail"]');
    if (!form || !portControls.length || !recipients || !content || !send || !success || !failure) return null;
    return {
      elements: {
        box,
        body: box.querySelector('#ID_GoipSendSmsBox_Body') || box,
        form,
        portControls,
        portRow: portControls[0].closest('tr') || portControls[0],
        recipientRow: recipients.closest('tr') || recipients,
        contentRow: content.closest('tr') || content,
        send,
        successRow: success.closest('tr') || success,
        failureRow: failure.closest('tr') || failure
      }
    };
  }

  function stepTarget(current, step) {
    if (!current) return null;
    const elements = current.elements;
    return {
      1: elements.portRow,
      2: elements.recipientRow,
      3: elements.contentRow,
      4: elements.send,
      5: elements.successRow
    }[step] || null;
  }

  const SMS_STATS_MODULE = Object.freeze({
    id: 'sms-statistics-page',
    name: 'SMS Statistics / 短信统计',
    capability: 'guide',
    family: 'sms',
    pages: Object.freeze(['goip_sms_stat_en.html', 'goip_sms_stat_cn.html'])
  });

  function stepAction(step) {
    return step === 5 ? 'statistics' : 'locate';
  }

  function readStatsCurrent(doc) {
    const box = doc && doc.querySelector('#SmsStatBox');
    if (!box) return null;
    const form = box.querySelector('form') || box.closest('form');
    const range = box.querySelector('#ID_SmsStatisticsBox_Select');
    const table = box.querySelector('#ID_TabSmsStat');
    const rows = table ? Array.from(table.querySelectorAll('tbody tr')) : [];
    if (!form || !range || !table || !rows.length) return null;
    const totalRow = rows.find((row) => {
      const firstCell = row.querySelector('td');
      return firstCell && /^total\b/i.test(firstCell.textContent.trim());
    }) || rows[0];
    return {
      elements: {
        box,
        form,
        rangeRow: range.closest('tr') || range,
        table,
        totalRow
      }
    };
  }

  function statsStepTarget(current, step) {
    if (!current) return null;
    if (step === 1) return current.elements.rangeRow;
    if (step === 2) return current.elements.totalRow || current.elements.table;
    return null;
  }

  function isSupportedStatsPage(locationLike, doc) {
    return /^\/goip_sms_stat_(?:en|cn)\.html$/.test(locationLike && locationLike.pathname)
      && Boolean(readStatsCurrent(doc));
  }

  function isSupportedPage(locationLike, doc) {
    return /^\/goip_sms_(?:en|cn)\.html$/.test(locationLike && locationLike.pathname)
      && Boolean(readCurrent(doc));
  }

  return {
    SMS_STATS_MODULE,
    isSupportedPage,
    isSupportedStatsPage,
    readCurrent,
    readStatsCurrent,
    statsStepTarget,
    stepAction,
    stepTarget
  };
});
