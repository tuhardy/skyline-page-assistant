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
    'sms-test': {
      zh: [
        '测试先选一张状态正常的 SIM 端口；All 为全选，多选端口会扩大实际发送范围。',
        '收件人号码不带 + 号，多个号码用英文分号隔开，并按页面提示控制总长度。',
        '短信内容按真实页面提示填写，注意中英文编码与长短信差异。',
        '发送会使用真实 SIM 并可能产生运营商费用；助手只定位发送按钮，不读取号码或内容，也不代发。',
        '发送后进入“状态信息 → 短信统计”，选择时间范围并逐端口核对成功、失败和成功率，与实收比对；ClearData 只清统计，助手不代点。'
      ],
      en: [
        'Start with one healthy SIM port; All selects every port, and multiple ports expand the real sending scope.',
        'Enter recipients without a leading + and separate multiple numbers with English semicolons, respecting the page length limit.',
        'Enter content according to the real page hints, allowing for encoding and long-SMS differences.',
        'Sending uses real SIMs and may incur carrier charges; the assistant only locates Send, never reads recipients/content or auto-sends.',
        'After sending, open Status Information → SMS Statistics, choose a range and verify per-port success, failure and success rate against actual recipients; ClearData only resets statistics and is never automated.'
      ],
      ref: { docId: 'voice-manual-cn', section: '短信设置' }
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
    'smpp-settings': {
      zh: [
        'Client：SK 主动连接远端 SMPP Server，无需设备公网 IP；在远端平台创建账号，设备填写账号、密码、服务器 IP 和端口。',
        'Server：SK 开门等待对端连接，需要公网可达的 IP 和防火墙/端口放行；账号在设备上创建。',
        '公网 IP 是对端可路由访问的地址，不是仅有一个局域网地址或 NAT 地址就算对接成功；双方必须先确认 IP/端口连通。',
        '账号、密码、目的地址和端口只由你在真实表单填写；高级响应、编码、重试和路由选项无明确要求时保持原值。',
        '可选中转部署：Ubuntu 22.04+、2 核 CPU、8 GB 内存（推荐 16 GB）、60 GB 可用硬盘和 1 个公网 IPv4，用于在自有或租用服务器部署 SMPP 平台。',
        '基本/高级设置分别手动提交；Idle 不等于已连接，须用测试短信、设备统计和对端会话/日志共同验收。'
      ],
      en: [
        'Client: SK connects to a remote SMPP Server and needs no public IP. Create the account on the remote platform, then enter its account, password, server IP and port on SK.',
        'Server: SK listens for peers and requires a publicly reachable IP plus firewall/port access. Create SMPP accounts on the SK device.',
        'A public IP must be routable by the peer; a LAN address or NAT alone does not prove connectivity. Check IP/port reachability first.',
        'Enter account, password, destination and port only in the real form. Leave response, encoding, retry and routing options unchanged unless the platform requires changes.',
        'Optional relay deployment: Ubuntu 22.04+, 2 CPU cores, 8 GB RAM (16 GB recommended), 60 GB free disk and one public IPv4 for your own or rented SMPP server.',
        'Submit Basic and Advanced Settings manually. Idle does not mean connected; verify with a test SMS, device statistics and peer session/logs.'
      ],
      ref: { docId: 'user-manual-en', section: 'SMPP V3.4' }
    },
    'sip-registration': {
      zh: [
        '注册：所有端口共享同一套账号和服务器；多端口：按线路/群组配置，相同账号、密码和服务器构成群组。',
        '点对点通常用于同一 LAN；跨 LAN 时双方需有可互通公网 IP。互 ping 是基础检查，还需确认 SIP 端口和路由可达。',
        '点对点通常只需服务器 IP 和端口，不注册也不显示 Ready；多个送量 IP 可在 Phone Book 添加 Gateway IP/Port，电话本仅用于点对点。',
        '注册模式填写 Account、Password、SIP Server/Port；Security 配合 Primary Proxy IP/Proxy Port 使用中继，NONE 不启用中继。',
        'SIP 端口以软交换实际配置为准（常用 5060）；号码通常留空或与 SIP ID 一致。',
        '核对整张表后由你手动点击对应真实 Submit；助手只读取协议模式，不代填、不代提交，也不操作 Add New/Delete。',
        '注册/多端口必须逐目标端口核对 Ready；0、空值或其他错误码不是成功。点对点通过实际双向呼叫验证。'
      ],
      en: [
        'Registration shares one account/server configuration across all ports. Multiple Port Support configures lines/groups; the same account, password and server form a group.',
        'Point-to-Point normally uses one LAN; across LANs, both sides need directly reachable public IPs. Ping is only a basic check—also confirm the SIP port and route.',
        'Point-to-Point usually needs only server IP/port, does not register and shows no Ready. For multiple calling IPs, add Gateway IP/Port in Phone Book, which is only for Point-to-Point.',
        'Registration uses Account, Password and SIP Server/Port; Security uses Primary Proxy IP/Proxy Port for relay, while NONE disables relay.',
        'Match the softswitch SIP port (commonly 5060); Phone Number is usually empty or the SIP ID.',
        'Review the entire form and manually click its real Submit. The assistant reads only the protocol mode; it never fills, submits, or operates Add New/Delete.',
        'For Registration/Multiple Port Support, every target port must show Ready; 0, empty values or error codes are not success. Verify Point-to-Point with real two-way calls.'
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
