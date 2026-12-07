/* 离线文档中心运行时 API：文档列表、全文检索、模块摘要。
   正文数据来自 core/docs-data.js（docs-tools 构建期生成），本文件只做检索与关联，
   不解析 PDF/Word、不发起网络请求。UMD 与 core/modules.js 一致，可在 node:test 注入假数据。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let data = null;
    try { data = require('./docs-data.js'); } catch { data = null; }
    const api = factory(data);
    module.exports = api;
  } else {
    root.SkylineDocs = factory(root.SkylineDocsData || null);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (dataApi) {
  'use strict';

  /* 模块摘要：从手册提炼的简短说明（中英双语），复用原 CALL_LIMIT_HELP 内容。
     ref 指向文档中心完整章节：docId + 章节标题包含的关键字（findSection 不区分大小写）。 */
  const MODULE_SUMMARIES = {
    imei: {
      zh: [
        'IMEI 共 15 位，末位是校验位；静态修改只需输入前 14 位，提交后设备自动生成末位。',
        '修改 IMEI 常用于 SIM 卡防封杀；各端口需要相同前缀时，可先填前缀再点“复制”。',
        '手册另有“自定义范围”动态 IMEI（换卡或重启自动变化）；助手只处理“指定 IMEI 前缀”模式。',
        '修改配置后须保存并重启才会生效。'
      ],
      en: [
        'An IMEI has 15 digits with a check digit at the end; for static changes enter only the first 14 and the device appends the last one on Submit.',
        'Changing IMEIs is commonly used to reduce SIM blocking. To share one prefix across ports, fill the prefix first and click Copy.',
        'The manual also describes dynamic IMEI ranges (changed on SIM switch or reboot); the assistant only handles the fixed-prefix mode.',
        'Save and reboot for configuration changes to take effect.'
      ],
      ref: { docId: 'voice-manual-cn', section: 'IMEI设置' }
    },
    'etms-registration': {
      zh: [
        '远程网管用于跨局域网管理多台网关：设备注册到 ETMS 服务器后，可通过网管账号远程登录设备。',
        '需先在服务商处注册网管账号；助手不打开外部注册链接。',
        '注册结果以真实状态回读 OK 为准；设备会保留已填内容，可多次尝试。'
      ],
      en: [
        'Remote management lets you administer many gateways across networks: once registered with the ETMS server, you log in to the device through your management account.',
        'Register an account with your provider first; the assistant never opens external registration links.',
        'Registration is confirmed only when the real status reads OK; the device keeps the entered values so you can retry.'
      ],
      ref: { docId: 'voice-manual-cn', section: '用户及设备管理' }
    },
    'eims-settings': {
      zh: [
        'EIMS 是通过私有协议连接设备的短信服务器，也支持以 HTTP / SMPP 对接第三方短信系统。',
        '服务器类型必须选 EIMS；EMDA 用于虚拟串口发短信，不属于本流程。',
        '注册状态必须保存并重启设备后才会显示。'
      ],
      en: [
        'EIMS is an SMS server that connects to the device over a private protocol; it also supports HTTP and SMPP for third-party SMS systems.',
        'The server type must be EIMS; EMDA is for virtual COM ports and is not part of this flow.',
        'The registration status appears only after saving and rebooting the device.'
      ],
      ref: { docId: 'user-manual-en', section: 'EIMS Settings' }
    },
    'sms-control': {
      zh: [
        '按每张 SIM 卡限制短信发送数量：累计 / 单日 / 单月最大条数。',
        '达到限额可自动切换 SIM 卡；可按端口分别设置不同限额。',
        '计数写入 SIM 卡，重启设备或拔插卡都不会清零。'
      ],
      en: [
        'Limits how many SMS each SIM can send: total, daily and monthly maximums.',
        'The device can switch SIMs when a limit is reached, and limits can be set per port.',
        'Counters are written to the SIM card; rebooting or reseating the card does not reset them.'
      ],
      ref: { docId: 'voice-manual-cn', section: '短信设置' }
    },
    'sip-registration': {
      zh: [
        '共享账号选“注册”；每端口独立账号选“多端口注册”；“点对点”不需要账号密码，不属于本流程。',
        '共享账号在基本设置填写账号、密码、SIP 服务器和端口；号码通常留空或与 SIP ID 一致。独立账号在 SIP 账号表逐端口填写。',
        'SIP 服务器端口默认为 5060，以软交换实际配置为准；代理和加密选项无明确需求时保持原值。',
        '核对所在整张表后，手动点击对应区块的真实 Submit；助手不代填、不代提交，也不读取账号或密码。',
        '保存并重启后回到 SIP 账号表核对状态；OK 才确认注册成功，0 或其他错误码不能当作成功。'
      ],
      en: [
        'Choose Registration for a shared account or Multiple Port Support for per-port accounts; Point-to-Point needs no account credentials and is not this flow.',
        'For a shared account, fill account, password, SIP server and port under Basic Settings; Phone Number is usually empty or the SIP ID. For per-port accounts, use the SIP Accounts table.',
        'The SIP server port defaults to 5060 but must match the softswitch; leave proxy and encryption options unchanged unless required.',
        'Review the entire form, then manually click the real Submit in that section; the assistant never fills or submits forms and never reads accounts or passwords.',
        'After saving and rebooting, return to the SIP Accounts table and check Status; only OK confirms registration, while 0 or another error code does not.'
      ],
      ref: { docId: 'voice-manual-cn', section: 'SIP设置' }
    },
    'call-duration': {
      zh: [
        '按每张 SIM 卡限制通话时长，常用于包月或限时 SIM 卡。',
        '累计达到上限锁卡，只能手动“复位”解锁；时长写入 SIM 卡，重启或拔插卡不清零。',
        '当日达到上限锁卡，次日自动复位（设备时间需正确）。',
        '“立即挂机”启用时达到上限立刻挂断并锁卡；禁用则当前通话结束后才锁卡。',
        '最小计量单位按运营商计费方式设置（如 60 秒）。'
      ],
      en: [
        'Limits call duration per SIM, commonly used for monthly-plan or time-limited SIMs.',
        'Reaching the total limit locks the SIM until you reset it manually; durations are written to the SIM, so reboots or reseating do not clear them.',
        'Reaching the daily limit locks the SIM until the next day (device time must be correct).',
        'With Hang Up enabled the call is dropped and the SIM locked at the limit; otherwise locking happens after the current call ends.',
        'Set the minimum billing unit to match the carrier (e.g. 60 seconds).'
      ],
      ref: { docId: 'voice-manual-cn', section: '呼叫时长控制' }
    },
    'call-control': {
      zh: [
        '限制单位时间段内的呼叫次数、通话次数或通话时长，例如每小时最高呼叫次数。',
        '控制类型：呼叫次数 / 通话数 / 通话时长；控制周期即统计时间段（如 1 小时），最大值为该周期内上限。'
      ],
      en: [
        'Limits calls, connected calls or call duration within a time window, e.g. maximum calls per hour.',
        'Control type: calls / connected calls / duration. The period is the counting window (e.g. 1 hour) and the maximum is the allowed value within it.'
      ],
      ref: { docId: 'voice-manual-cn', section: '呼叫频率限制' }
    },
    'save-reboot': {
      zh: [
        '修改网关配置后，必须保存并重启，配置才会生效。',
        '重启期间设备暂时离线，待恢复后再核对页面和状态。'
      ],
      en: [
        'Configuration changes take effect only after saving and rebooting the gateway.',
        'The device is offline while rebooting; verify pages and status after it comes back.'
      ],
      ref: { docId: 'voice-manual-cn', section: '保存重启' }
    },
    'call-count': {
      zh: [
        '按每张 SIM 卡分别统计。',
        '累计：达到限额锁卡，需手动复位。',
        '当日：达到限额锁卡，次日清零。',
        '当月：达到限额锁卡，次月清零；“计时开始日”即月度清零日。',
        '示例：拨出 5 次、接通 2 次，呼叫计 5 次，通话计 2 次。'
      ],
      en: [
        'Counted separately for each SIM.',
        'Total: reaching the limit locks the SIM; reset manually.',
        'Daily: reaching the limit locks the SIM; resets the next day.',
        'Monthly: reaching the limit locks the SIM; resets the next month. Start Day sets the monthly reset date.',
        'Example: 5 dials, 2 connected → Call +5, Talk +2.'
      ],
      ref: { docId: 'voice-manual-cn', section: '呼叫次数限制' }
    },
    // ID 沿用早期版本；真实中文名为通话次数限制，与呼叫次数限制共享锁卡规则。
    'talk-numbers': {
      zh: [
        '按每张 SIM 卡分别统计。',
        '累计：达到限额锁卡，需手动复位。',
        '当日：达到限额锁卡，次日清零。',
        '当月：达到限额锁卡，次月清零；“计时开始日”即月度清零日。',
        '示例：拨出 5 次、接通 2 次，呼叫计 5 次，通话计 2 次。'
      ],
      en: [
        'Counted separately for each SIM.',
        'Total: reaching the limit locks the SIM; reset manually.',
        'Daily: reaching the limit locks the SIM; resets the next day.',
        'Monthly: reaching the limit locks the SIM; resets the next month. Start Day sets the monthly reset date.',
        'Example: 5 dials, 2 connected → Call +5, Talk +2.'
      ],
      ref: { docId: 'voice-manual-cn', section: '通话次数限制' }
    }
  };

  /* 文档设备族：voice 文档只在语音/未识别设备显示，common 始终显示。
     功能包只控制显示，与模块入口同一哲学：不做权限判断。 */
  const DOC_FAMILIES = {
    'voice-manual-cn': 'voice',
    'user-manual-en': 'common',
    'http-api-cn': 'common',
    'http-api-en': 'common',
    'power-adapter-cn': 'common',
    'ip-access-cn': 'common',
    'http-ussd-api-en': 'common',
    'sip-extension-en': 'voice',
    'etms-api-en': 'sms'
  };

  const SEARCH_LIMIT = 50;
  const SNIPPET_RADIUS = 60;

  function createDocsApi(data) {
    const DOCS = data && typeof data.listDocs === 'function' ? data.listDocs() : [];

    function getDoc(docId) {
      return DOCS.find((doc) => doc.id === docId) || null;
    }

    /* 文档元信息列表（不含正文），可按设备功能包过滤。 */
    function listDocs(profile) {
      return DOCS.filter((doc) => {
        const family = DOC_FAMILIES[doc.id] || 'common';
        if (!profile || profile === 'unknown') return true;
        if (family === 'common') return true;
        return family === profile;
      }).map((doc) => ({
        id: doc.id,
        title: doc.title,
        file: doc.file,
        format: doc.format || (/\.docx$/i.test(doc.file) ? 'docx' : 'pdf'),
        lang: doc.lang,
        sectionCount: doc.sections.length,
        charCount: doc.sections.reduce((sum, s) => sum + s.text.length, 0)
      }));
    }

    /* 按标题关键字定位章节，供模块摘要“查看完整章节”跳转。 */
    function findSection(docId, titleHint) {
      const doc = getDoc(docId);
      if (!doc || !titleHint) return -1;
      const hint = String(titleHint).toLowerCase();
      return doc.sections.findIndex((section) => section.title.toLowerCase().includes(hint));
    }

    function makeSnippet(text, terms) {
      const lower = text.toLowerCase();
      let at = -1;
      for (const term of terms) {
        at = lower.indexOf(term);
        if (at >= 0) break;
      }
      if (at < 0) return text.slice(0, SNIPPET_RADIUS * 2);
      const start = Math.max(0, at - SNIPPET_RADIUS);
      const end = Math.min(text.length, at + SNIPPET_RADIUS);
      return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
    }

    /* 全文检索：空白分隔多关键词，AND 语义，不区分大小写。
       中文按子串匹配，无需分词；标题命中排在正文命中之前。 */
    function searchDocs(query, options) {
      const opts = options || {};
      const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (!terms.length) return [];
      const limit = opts.limit || SEARCH_LIMIT;
      const allowed = opts.profile ? new Set(listDocs(opts.profile).map((doc) => doc.id)) : null;
      const hits = [];
      for (const doc of DOCS) {
        if (allowed && !allowed.has(doc.id)) continue;
        doc.sections.forEach((section, sectionIndex) => {
          const title = section.title.toLowerCase();
          const text = section.text.toLowerCase();
          const titleHit = terms.every((term) => title.includes(term));
          const textHit = terms.every((term) => text.includes(term));
          if (!titleHit && !textHit) return;
          hits.push({
            docId: doc.id,
            docTitle: doc.title,
            docLang: doc.lang,
            sectionIndex,
            sectionTitle: section.title,
            page: section.page || null,
            titleHit,
            snippet: makeSnippet(section.text.replace(/\n+/g, ' '), terms)
          });
        });
      }
      hits.sort((a, b) => Number(b.titleHit) - Number(a.titleHit));
      return hits.slice(0, limit);
    }

    function getModuleSummary(moduleId) {
      return MODULE_SUMMARIES[moduleId] || null;
    }

    return {
      listDocs,
      getDoc,
      findSection,
      searchDocs,
      getModuleSummary
    };
  }

  const api = createDocsApi(dataApi);
  return { ...api, createDocsApi, DOC_FAMILIES, MODULE_SUMMARIES };
});
