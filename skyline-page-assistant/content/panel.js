(function (root) {
  'use strict';

  /* 界面偏好：扇形项 + 语言 + 自动指导 + 布局 + 三个面板坐标，走 background 固定键代理。 */
  const UI_PREFS_KEY = 'skyline.ui.preferences';
  const REBOOT_REMINDER_KEY = 'skyline.reboot.reminders';
  const REBOOT_REMINDER_MODULES = ['imei', 'etms-registration', 'eims-settings'];
  const DEFAULT_PINNED = ['imei', 'etms-registration', 'eims-settings', 'save-reboot'];
  const FAN_MAX = 4;
  const FAN_RADIUS = 138;

  // 被动同步可能重复写入相同状态。避免无意义的 text/attribute DOM mutation，
  // 同时保留各调用方原有的视图切换与业务状态更新。
  function writeText(element, value) {
    const text = String(value ?? '');
    if (element.textContent !== text) element.textContent = text;
  }

  function writeHidden(element, hidden) {
    const next = Boolean(hidden);
    if (element.hidden !== next) element.hidden = next;
  }

  function writeAttribute(element, name, value) {
    const text = String(value ?? '');
    if (element.getAttribute(name) !== text) element.setAttribute(name, text);
  }

  /* 模块手册摘要已迁移到 core/docs.js（MODULE_SUMMARIES，含文档中心章节引用）；
     共享说明卡的摘要与“查看完整章节”统一从 SkylineDocs 读取。 */
  const DOC_CENTER_ID = 'docs-center';

  /* 视图层展示元数据：模块在设备真实菜单里的位置、扇形短标签和一句话说明。
     只影响显示，不参与导航、识别或可用性判断（那些仍由 core/modules.js、
     controller 与真实菜单决定）。分组按设备真实菜单位置（甲方案）：
     移动设置 / 短信设置 / 语音设置 / 系统设置。 */
  const MODULE_META = {
    imei: {
      group: 'mobile',
      label: { zh: 'IMEI', en: 'IMEI' },
      name: { zh: 'IMEI 修改', en: 'IMEI Change' },
      path: { zh: '移动设置 → Mobile Setting', en: 'Mobile Setting' },
      desc: { zh: '单个/批量修改端口 IMEI，预览后确认提交。', en: 'Change port IMEIs one by one or in batch, with preview.' }
    },
    'eims-settings': {
      group: 'sms',
      label: { zh: 'EIMS', en: 'EIMS' },
      name: { zh: 'EIMS 注册', en: 'EIMS Registration' },
      path: { zh: '短信设置 → EIMS 设置', en: 'SMS Settings → EIMS Settings' },
      desc: { zh: 'EIMS 注册：提交后须保存重启才显示状态。', en: 'EIMS registration: status appears only after save & reboot.' }
    },
    'sms-test': {
      group: 'sms',
      label: { zh: '测试', en: 'Test' },
      name: { zh: '测试短信', en: 'Test SMS' },
      path: { zh: '短信设置 → 短信设置', en: 'SMS Settings → SMS Settings' },
      desc: { zh: '选择端口、填写收件人和内容，人工发送并核对计数；不代发。', en: 'Select ports, enter recipients/content, send manually and verify counts; never auto-send.' }
    },
    'sms-control': {
      group: 'sms',
      label: { zh: 'SMS', en: 'SMS' },
      name: { zh: 'SMS 控制', en: 'SMS Control' },
      path: { zh: '短信设置 → SMS 控制', en: 'SMS Settings → SMS Control' },
      desc: { zh: '按卡限制短信发送数量；达到限额可换卡。', en: 'Limit SMS counts per SIM; can switch SIM at the limit.' }
    },
    'smpp-settings': {
      group: 'sms',
      label: { zh: 'SMPP', en: 'SMPP' },
      name: { zh: 'SMPP 设置', en: 'SMPP Settings' },
      path: { zh: '短信设置 → SMPP 设置', en: 'SMS Settings → SMPP Settings' },
      desc: { zh: 'Client/Server 模式、账号、IP/端口与连接验收；不代填或提交。', en: 'Client/server modes, accounts, IP/ports and connection checks; never fill or submit.' }
    },
    'sip-registration': {
      group: 'voice',
      label: { zh: 'SIP', en: 'SIP' },
      name: { zh: 'SIP 注册', en: 'SIP Registration' },
      path: { zh: '网关设置 → SIP 设置', en: 'Gateway Settings → SIP Settings' },
      desc: { zh: '注册、多端口、点对点分支指导，含中继与电话本；只定位。', en: 'Registration, per-port and point-to-point guides with relay and Phone Book; locate only.' }
    },
    'call-duration': {
      group: 'voice',
      label: { zh: '时长', en: 'Time' },
      name: { zh: '呼叫时长限制', en: 'Call Duration Limit' },
      path: { zh: '语音设置 → Call Duration Limit', en: 'Voice Settings → Call Duration Limit' },
      desc: { zh: '按时长限制呼叫。', en: 'Limit calls by duration.' }
    },
    'call-count': {
      group: 'voice',
      label: { zh: '呼叫', en: 'Count' },
      name: { zh: '呼叫次数限制', en: 'Call Num Control' },
      path: { zh: '语音设置 → Call Num Control', en: 'Voice Settings → Call Num Control' },
      desc: { zh: '未接通也计数；达到限额会锁卡。', en: 'Unanswered calls also count; reaching a limit locks the SIM.' }
    },
    // ID 沿用早期版本，避免已保存的扇形固定项失效；真实中文名为通话次数限制。
    'talk-numbers': {
      group: 'voice',
      label: { zh: '通话', en: 'Talk' },
      name: { zh: '通话次数限制', en: 'Talk Number Settings' },
      path: { zh: '语音设置 → Talk Number Settings', en: 'Voice Settings → Talk Number Settings' },
      desc: { zh: '仅接通后计数；达到限额会锁卡。', en: 'Only connected calls count; reaching a limit locks the SIM.' }
    },
    'call-control': {
      group: 'voice',
      label: { zh: '呼叫', en: 'Call' },
      name: { zh: '呼叫流量限制', en: 'Call Ctrl Settings' },
      path: { zh: '语音设置 → Call Ctrl Settings', en: 'Voice Settings → Call Ctrl Settings' },
      desc: { zh: '呼叫行为控制。', en: 'Call behavior control.' }
    },
    'etms-registration': {
      group: 'sys',
      label: { zh: 'ETMS', en: 'ETMS' },
      name: { zh: 'ETMS 注册', en: 'ETMS Registration' },
      path: { zh: '系统设置 → User & Device', en: 'System Settings → User & Device' },
      desc: { zh: '设备网管注册：真实表单直填，状态 OK 回读。', en: 'EMS registration via the real form, status read back as OK.' }
    },
    'save-reboot': {
      group: 'sys',
      label: { zh: '重启', en: 'Reboot' },
      name: { zh: '保存 / 重启', en: 'Save / Reboot' },
      path: { zh: '系统设置 → Save and Reboot', en: 'System Settings → Save and Reboot' },
      desc: { zh: '只展开并定位真实菜单，绝不自动执行。', en: 'Expand and locate the real menu only, never auto-run.' }
    },
    [DOC_CENTER_ID]: {
      group: 'docs',
      label: { zh: '文档', en: 'Docs' },
      name: { zh: '设备文档中心', en: 'Document Center' },
      path: { zh: '面板内离线阅读，不打开设备页面', en: 'Offline reading in the panel; no device page' },
      desc: { zh: '检索内置手册，按章节阅读。', en: 'Search bundled manuals and read by section.' }
    }
  };
  const GROUP_ORDER = ['mobile', 'sms', 'voice', 'sys', 'docs', 'other'];

  /* 面板自有文案的双语字典。controller 产生的消息（结果、回读）保持中文原文，
     这里只翻译面板自己拥有的静态与动态展示文本。 */
  const I18N = {
    zh: {
      viewHome: '功能导航',
      guideSuffix: '指导',
      subtitleHome: '全局助手 · 顶层页面模式',
      subtitleImeiMain: 'IMEI 设置 · 顶层页面模式',
      subtitleImeiFrame: 'IMEI 设置 · 功能页模式',
      subtitleEtmsMain: 'ETMS 注册 · 顶层页面模式',
      subtitleEtmsFrame: 'ETMS 注册 · 功能页模式',
      subtitleEimsMain: 'EIMS 注册 · 顶层页面模式',
      subtitleEimsFrame: 'EIMS 注册 · 功能页模式',
      subtitleSipMain: 'SIP 注册 · 顶层页面模式',
      subtitleSipFrame: 'SIP 注册 · 功能页模式',
      subtitleSmsTestMain: '测试短信 · 顶层页面模式',
      subtitleSmsTestFrame: '测试短信 · 功能页模式',
      subtitleSmppMain: 'SMPP 设置 · 顶层页面模式',
      subtitleSmppFrame: 'SMPP 设置 · 功能页模式',
      fabAria: '打开助手功能扇形',
      fabClose: '收起',
      minimizeTitle: '收起为圆形',
      hideTitle: '关闭（点击扩展图标可重新打开）',
      liveHome: '已连接设备主页面',
      liveImei: '已连接真实页面',
      liveEtms: '已连接 ETMS 页面',
      liveEims: '已连接 EIMS 页面',
      liveSip: '已连接 SIP 页面',
      liveSmsTest: '已连接短信发送页面',
      liveSmpp: '已连接 SMPP 设置页面',
      selectModule: '请选择功能',
      navOnlySuffix: ' · 仅导航',
      typeLabel: '设备类型',
      optAuto: '自动',
      optSms: '短信',
      optVoice: '语音',
      profileSms: '短信设备',
      profileVoice: '语音设备',
      profileUnknown: '未识别',
      profileAuto: (label, suffix) => `自动：${label}${suffix}`,
      profileManual: (label) => `手动：${label}`,
      profileSuffix: (detail) => `（${detail}）`,
      profileDetecting: '自动：识别中',
      searchPh: '搜索功能…',
      noMatch: '没有匹配的功能',
      homeNote: '悬停查看说明，点击进入功能；行尾 ＋ 固定到扇形。',
      autoGuideLabel: '自动弹出指导',
      autoGuideDesc: '进入功能页时自动展开指导面板；关闭后点右下角圆形手动打开。',
      spotlightLabel: '剧场打光',
      spotlightDesc: '指导时压暗其余区域并给 Submit/Send 画危险圈；关闭后只保留高亮框和步骤徽标。',
      cancelGuide: '取消指导',
      diagnostics: '导出诊断',
      diagnosticsTitle: '导出不含账号、密码、配置值、Cookie 或完整设备 URL 的诊断报告',
      layoutLabel: '导航布局',
      layoutDrawer: '左侧抽屉',
      layoutInspector: '右侧列表',
      movePanels: '移动',
      finishMove: '完成',
      movePanelsTitle: '拖动面板标题栏调整位置；也可用方向键移动',
      movePanelsNarrow: '宽屏下可拖拽调整面板位置',
      resetPositions: '重置位置',
      positionsReset: '已恢复默认面板位置',
      dragNavigation: '功能导航位置：拖拽或方向键移动',
      dragPreview: '功能说明位置：拖拽或方向键移动',
      dragGuide: '指导面板位置：拖拽或方向键移动',
      drawerHandle: '功能导航',
      modulePreviewTitle: '功能说明',
      previewOpen: '进入功能',
      previewOpenDocs: '打开文档中心',
      previewOpenGuide: '进入操作指导',
      workspaceDetails: '功能说明',
      workspaceGuide: '操作指导',
      previewHint: '悬停仅临时预览；点击功能固定说明。固定后可切换页面，移走悬停会恢复固定内容。',
      manualSummary: '手册摘要',
      closePreview: '关闭功能说明',
      helpSummary: '填写说明与隐私',
      tagAct: '代操作',
      tagNav: '仅导航',
      tagLoc: '仅定位',
      tagGuide: '指导',
      groupMobile: '移动设置',
      groupSms: '短信设置',
      groupVoice: '语音设置',
      groupSys: '系统设置',
      groupOther: '其他',
      moreLabel: '更多',
      moreName: '全部功能',
      moreDesc: '打开完整功能表：可搜索，行尾 ＋ 可固定到扇形。',
      moreCap: '功能表',
      addTitle: '添加到扇形',
      removeTitle: '从扇形移除',
      fanFull: '扇形最多 4 项：先在功能表移除一个，再添加。',
      backModules: '← 功能列表',
      reading: '正在读取…',
      wfSingle: '单个修改',
      wfBatch: '批量修改',
      workflows: {
        single: [
          ['确认模式', '需为“指定 IMEI 前缀”；切换模式会提交。'],
          ['选择并填写', '选择端口和槽位，输入 14 或 15 位 IMEI。'],
          ['提交并回读', '核对原值和新值，再确认真实 Submit。'],
          ['保存并重启', '仅定位真实菜单，不自动执行。']
        ],
        batch: [
          ['确认模式', '需为“指定 IMEI 前缀”。'],
          ['选择范围', '选择端口和数量，输入 8 位前缀。'],
          ['复制', '调用真实 Copy，仅处理所选范围。'],
          ['自动补全', '调用真实 Auto Complete，生成完整 IMEI。'],
          ['提交并回读', '核对变更后确认真实 Submit。'],
          ['保存并重启', '仅定位真实菜单，不自动执行。']
        ]
      },
      stepTabs: { single: ['模式', '填写', '提交', '重启'], batch: ['模式', '范围', 'Copy', '补全', '提交', '重启'] },
      etmsSteps: [
        ['确认 ETMS 区块', '只在“用户及设备管理”的设备网管区块操作。'],
        ['选择 ETMS', '在真实表单把网管类型选为 ETMS；NONE/ERMS 不是本流程。'],
        ['填写注册信息', '直接在设备真实表单填写服务器、端口、账号和密码。'],
        ['预览并提交', '核对真实表单的非密码字段后，再确认真实 Submit。'],
        ['回读状态', '等待真实状态变为 OK；不打开外部注册链接。']
      ],
      etmsTabLabels: ['区块', '类型', '填写', '提交', '状态'],
      eimsSteps: [
        ['确认 EIMS 区块', '只在“基本设置”的 EIMS 注册区块操作。'],
        ['选择 EIMS', '进入本功能时助手会把服务器类型选为 EIMS；NONE/EMDA 不是本流程。不代填其他字段，也不代提交。'],
        ['填写注册信息', '直接在设备真实表单填写服务器地址、UDP/TCP（如有）、用户名和密码。'],
        ['预览并提交', '核对真实表单的非密码字段后，再确认真实 Submit。'],
        ['保存并重启', 'EIMS 注册状态必须保存并重启设备后才会显示；助手只定位真实菜单，不自动重启。'],
        ['回读注册状态', '设备重启完成并回到本页后，等待真实注册状态显示 OK。']
      ],
      eimsTabLabels: ['区块', '类型', '填写', '提交', '重启', '状态'],
      sipWorkflows: {
        0: [
          ['选择点对点模式', '点对点不注册、不会显示 Ready；适用于同一局域网，或双方均有可直接互通的公网 IP。'],
          ['确认网络互通', 'SK 设备与 SIP 服务器需在同一 LAN，或双方都有可互通公网 IP；互 ping 是基础检查，还需确认 SIP 端口和路由可达。注册模式在服务器可达时可跨 LAN。'],
          ['填写 SIP 服务器', '通常只需填写服务器 IP 和 SIP 端口（以服务器配置为准，常用 5060）；账号和密码留空。'],
          ['按需定位电话本', '电话本仅用于点对点。单个送量 IP 无需添加；多个送量 IP 时定位 Phone Book，由你手动 Add New/Submit，填写 Remote Gateway ID、Gateway IP、Gateway Port；Delete 不代操作。'],
          ['手动提交真实表单', '核对后由你点击 SIP 基本设置的 Submit；电话本记录按真实页面的 Add New/Submit 流程手动保存。'],
          ['保存并重启', '只定位真实 Save and Reboot 菜单，由你手动操作；不会自动保存或重启。'],
          ['通过实际呼叫验证', '点对点不显示 Ready 属于正常；确认服务器配置已保存，并通过实际双向呼叫和服务器请求记录验证连通。']
        ],
        1: [
          ['选择注册模式', 'Registration 用于所有端口共享同一套 SIP 账号和服务器配置。'],
          ['填写共享账号', '在基本设置填写 Account 和 Password；Phone Number 通常留空或与 SIP ID 一致。'],
          ['填写 SIP 服务器', '填写软交换 IP/域名和 SIP 端口（以服务器为准，常用 5060）。'],
          ['按需配置中继', 'NONE 不启用中继；Security 配合 Primary Proxy IP 和 Proxy Port 使用中继；VOS2000 等选项无明确要求时保持原值。'],
          ['手动提交基本设置', 'Submit 保存基本设置整张表；核对其他未保存编辑后，由你手动点击，助手不代提交。'],
          ['保存并重启', '只定位真实 Save and Reboot 菜单，由你手动操作；不会自动保存或重启。'],
          ['核对 Ready 状态', '设备恢复后回到 SIP 账号表，目标端口状态 Ready 才确认注册成功；0、空值或其他错误码不能当作成功。']
        ],
        2: [
          ['选择多端口模式', 'Multiple Port Support 是按线路注册和按群组注册的集合，每个端口单独填写。'],
          ['按线路/群组填写账号', '不同端口可用不同账号；相同账号、密码和服务器构成一个群组。按真实需求填写，不自动复制或覆盖。'],
          ['填写每端口服务器', '在 SIP 账号表核对每端口服务器及其他字段；同组端口保持相同账号、密码和服务器。'],
          ['手动提交账号表', 'Submit 保存 SIP 账号表整张表；核对全部端口后，由你点击账号表自己的 Submit。'],
          ['保存并重启', '只定位真实 Save and Reboot 菜单，由你手动操作；不会自动保存或重启。'],
          ['逐端口核对 Ready', '逐一检查本次所有目标端口均为 Ready；第一个端口 Ready 不代表全部成功，0、空值或错误码需继续排查。']
        ]
      },
      sipTabLabels: {
        0: ['模式', '网络', '服务器', '电话本', '提交', '重启', '验证'],
        1: ['模式', '账号', '服务器', '中继', '提交', '重启', 'Ready'],
        2: ['模式', '线路/群组', '服务器', '提交', '重启', 'Ready']
      },
      smsTestSteps: [
        ['选择测试端口', '至少选择一个状态正常的 SIM 端口；All 为全选，多选会扩大真实发送范围，建议先用一个端口测试。'],
        ['填写收件人', '号码不带 + 号，多个收件人用英文分号隔开，并按真实页面提示控制总长度。'],
        ['填写短信内容', '按真实页面提示填写内容，注意中英文编码与长短信差异；先确认这是一次小范围测试。'],
        ['人工确认发送', '核对端口、号码和内容后，由你点击真实 Send。实际发送可能产生运营商费用，助手只定位、不代发。'],
        ['进入短信统计', '在真实“状态信息 → 短信统计”中选择范围并核对各端口结果；设备计数不等于对方已阅读，ClearData 不代点。']
      ],
      smsTestTabLabels: ['端口', '收件人', '内容', '发送', '结果'],
      smppSteps: [
        ['选择 Client 或 Server', '内网设备通常选 Client，由 SK 主动连接对方 SMPP Server；Server 则由 SK 开门监听，等待对端主动连接。NONE 表示不启用。'],
        ['确认网络与公网条件', 'Client 不需要设备公网 IP，但设备必须能访问对端 IP/端口。Server 需要公网可达地址，并在防火墙/NAT 放行或映射监听端口；仅 ping 通不代表 SMPP 会话成功。'],
        ['确认账号在哪里创建', 'Client 的账号由对端平台创建，再把账号和密码填到设备 Data List；Server 的账号在设备上创建，再交给对端平台使用。账号密码只在真实页面填写。'],
        ['填写对端 IP 和端口', 'SMPP 对接使用 IP 和端口。Client 在账号行填写对端 Server IP/端口；Server 核对设备监听端口及对端使用的公网映射地址/端口。Port 提示中的 :port 是设备页面原有用法，按对端要求配置。'],
        ['按需核对高级设置', 'Submit/Report Response、超时、Forward SMS、自动路由、重试和号码转换会影响业务语义；无明确对接要求时保持原值，不要为“能连接”随意修改。'],
        ['人工提交真实表单', '基本设置和高级设置分别由你在真实页面核对并点击各自 Submit；Data List 的新增/删除也手动完成。助手不代填、不代提交，也不自动保存重启。'],
        ['核对状态并测试短信', '在真实 Data List 查看 Status，并结合对端会话/日志验收；Idle 不等于已连接。需要时由你人工发送小范围测试短信，再核对设备统计和 Submit/Deliver Report。']
      ],
      smppTabLabels: ['模式', '网络', '账号', 'IP/端口', '高级', '提交', '验收'],
      modeLabels: { 0: '指定 IMEI 前缀', 1: '自定义范围', 3: '从 ESPS 服务器获取', 4: '从 ETMS 服务器获取' },
      modeUnknown: (mode) => `未知模式 (${mode})`,
      stepCount: (step, total) => `第 ${step} 步，共 ${total} 步`,
      nextStep: '下一步 →',
      lastStep: '已到最后一步',
      locate: '定位本步',
      portLabel: '端口',
      slotLabel: '槽位',
      portOption: (port) => `端口 ${port}`,
      slotOption: (label) => `槽位 ${label}`,
      beforeLabel: '原值：',
      emptyValue: '（空）',
      notFound: '未找到',
      imeiFormTitle: '修改 IMEI',
      newImeiLabel: '新 IMEI（15 位）',
      imeiPh: '输入完整 IMEI',
      previewBtn: '预览',
      batchFormTitle: '批量生成',
      startPortLabel: '起始端口',
      endPortLabel: '结束端口',
      perPortLabel: '每端口',
      prefixLabel: 'IMEI 前 8 位',
      prefixPh: '8 位数字',
      scopeLabel: '处理方式',
      scopeEmpty: '仅填空白',
      scopeAll: '清空所选范围后重建',
      batchPrepare: '生成批量预览',
      targetEmpty: '请选择范围',
      targetIncomplete: '请选择完整范围',
      targetSummary: (s, e, n, t) => `端口 ${s}–${e} · 每端口 ${n} 个 · 共 ${t} 个`,
      previewTitle: '核对变更',
      pvTarget: '目标',
      pvBefore: '原值',
      pvAfter: '新值',
      targetLine: (port, slotLabel) => `端口 ${port} / 槽位 ${slotLabel}`,
      autoAppend: '设备将追加第 15 位。',
      autoSaved: '由真实 Submit 保存。',
      autoUnchanged: '值未变化。',
      submitWhole: ' Submit 会保存整张表。',
      batchCount: (s, e, t, c) => `端口 ${s}–${e} · 目标 ${t} 个 · 实际变更 ${c} 个`,
      batchAutoNote: '由真实按钮生成；Submit 会保存整张表。',
      execChange: '确认并修改',
      execUnchanged: '值未变化，仍提交',
      execBatch: (n) => `确认提交 ${n} 项变更`,
      execRetry: '再次尝试 Submit（上次结果未确认）',
      cancelPreview: '取消预览',
      cancelRestore: '取消并恢复',
      resultPreview: '预览尚未提交。',
      resultBatchPreview: '预览未保存，可取消恢复。',
      resultAttemptedImei: '真实 Submit 已经尝试过，取消预览不能撤销设备修改。请等待回读或人工核对真实页面。',
      resultAttemptedReg: '真实 Submit 已经尝试过，取消预览不能撤销设备修改。请等待状态回读或人工核对真实页面。',
      etmsFormTitle: 'ETMS 注册',
      etmsNotice: '请直接在设备真实表单中选择 ETMS 类型，并填写服务器、端口、账号和密码；助手只读取非密码字段，密码只检查是否已填写。没有 ETMS 账号？请先在服务商处注册；助手不会打开外部注册链接。',
      readPreview: '读取真实表单并预览',
      etmsPreviewTitle: '核对 ETMS 注册',
      etmsAutoNote: '将按设备真实表单的当前值提交；密码只确认已填写，不读取、不显示、不保存。',
      execEtms: '确认并提交 ETMS 注册',
      resultEtmsPreview: 'ETMS 预览尚未提交。',
      etmsNoForm: '当前：未读取到 ETMS 设备网管表单',
      currentEtms: (type, server, port, account, status) => `当前：${type} · ${server}:${port} · ${account} · 状态 ${status}`,
      eimsFormTitle: 'EIMS 注册',
      eimsNotice: '请直接在设备真实表单中选择 EIMS 服务器类型，并填写服务器地址、UDP/TCP（如有）、用户名和密码；助手只读取非密码字段，密码只检查是否已填写。注册状态必须保存并重启设备后才会显示。',
      eimsPreviewTitle: '核对 EIMS 注册',
      eimsAutoNote: '将按设备真实表单的当前值提交；密码只确认已填写，不读取、不显示、不保存。提交后必须保存并重启设备，注册状态才会显示。',
      execEims: '确认并提交 EIMS 注册',
      resultEimsPreview: 'EIMS 预览尚未提交。',
      eimsNoForm: '当前：未读取到 EIMS 注册表单',
      currentEims: (type, server, protocol, username, status) => `当前：${type} · ${server}${protocol ? ` · ${protocol}` : ''} · ${username} · 状态 ${status}`,
      sipFormTitle: 'SIP 注册（仅指导）',
      sipNotice: '注册使用基本设置，多端口使用 SIP 账号表，点对点按需定位电话本。所有配置均由你直接在真实表单操作；助手只读取协议模式并定位步骤，不读取、显示或保存账号、密码和服务器，不点击真实 Submit/Add New/Delete，也不生成保存重启提醒。',
      sipNoForm: '当前：未读取到 SIP 注册表单',
      currentSip: (mode, modeValue) => modeValue === 0
        ? `当前协议模式：${mode}。点对点不显示 Ready，请按步骤检查网络并通过实际呼叫验证。`
        : `当前协议模式：${mode}。请按步骤在真实表单操作；目标端口 Ready 才确认注册成功。`,
      sipValue: (mode) => `${mode} · 仅指导`,
      smsTestFormTitle: '测试短信（仅指导，不代发）',
      smsTestNotice: '请直接在设备真实 Send SMS 区块选择端口、填写号码和内容。发送会使用真实 SIM 并可能产生运营商费用；助手只定位控件，不读取端口选择、号码、内容或发送计数，不点击 Send/Clear，也不生成保存重启提醒。',
      smsTestNoForm: '当前：未读取到真实 Send SMS 区块',
      currentSmsTest: '已识别真实 Send SMS 区块。端口、号码、内容和发送计数均请在真实页面核对，助手不读取这些值。',
      smsTestValue: '仅指导 · 不代发',
      smppFormTitle: 'SMPP 设置（仅指导，不代配置）',
      smppNotice: '所有配置都直接在设备真实页面完成。助手只识别结构并定位，不读取模式、账号、密码、IP、端口、目的地址、高级配置或状态值，不点击 Submit/Add New/Delete，也不自动保存重启。可选中转平台建议：Ubuntu 22.04+、2 核 CPU、8 GB 内存（推荐 16 GB）、60 GB 可用硬盘、1 个公网 IPv4；这是自有或租用服务器的部署建议，不是“租用后由我方安装”的产品承诺。',
      smppNoForm: '当前：未读取到真实 SMPP 设置表单',
      currentSmpp: '已识别真实 SMPP 表单。Client/Server 的账号来源和网络条件不同，请按步骤在真实页面填写并核对。',
      smppValue: '仅指导 · 不代配置',
      regValue: (type, status) => `${type} · 状态 ${status}`,
      statusEmpty: '空',
      typeUnknown: (type) => `未知 (${type})`,
      typeUnrecognized: '未识别',
      pvType: '类型',
      pvServer: '服务器',
      pvPort: '端口',
      pvAccount: '账号',
      pvProtocol: 'UDP/TCP',
      pvUsername: '用户名',
      pvPassword: '密码',
      passwordFilled: '已填写（不读取、不显示）',
      rebootCardTitle: '建议保存并重启',
      rebootCardText: (name) => `已调用“${name}”的真实 Submit。请手动保存并重启设备；是否生效仍以真实页面和状态回读为准。`,
      rebootCardEims: 'EIMS 注册状态必须保存并重启后才会显示。',
      rebootLocate: '定位保存 / 重启菜单',
      rebootLater: '稍后处理',
      rebootDone: '我已手动保存重启',
      rebootDoneTitle: '只清除当前设备的提醒，不执行保存或重启',
      rebootCenterTitle: (count) => `待保存重启 · ${count} 项`,
      rebootCenterDesc: '以下模块已调用真实 Submit；仅在你确认已手动保存重启后清除。',
      rebootStorageNote: '后台提醒存储不可用；当前仅保留在本页面，刷新后可能丢失。',
      fabRebootAria: (count) => `，${count} 项待保存重启`,
      privacy: '仅本机处理',
      rebootGuide: '保存 / 重启',
      viewDocs: '设备文档中心',
      subtitleDocs: '离线手册 · 目录检索 · 页码直达',
      groupDocs: '文档中心',
      tagDoc: '文档',
      docsSearchPh: '搜索手册全文（多关键词空格分隔）…',
      docsNoResult: '没有匹配的章节',
      docsEmpty: '文档库为空：请先运行 docs-tools 转换脚本生成手册数据。',
      docsLibraryNote: '点击章节或检索结果，在浏览器标签页打开原件对应页（离线 PDF，无网络）。',
      docsSectionCount: (n) => `${n} 个章节`,
      docsCharCount: (n) => `${Math.round(n / 1000)}k 字`,
      docsPage: (page) => `手册第 ${page} 页`,
      docsReadFull: '打开手册对应页 ↗',
      docsToc: '章节目录',
      docsHitIn: (docTitle) => `出自《${docTitle}》`
    },
    en: {
      viewHome: 'Modules',
      guideSuffix: ' Guide',
      subtitleHome: 'Global assistant · top page',
      subtitleImeiMain: 'IMEI settings · top page',
      subtitleImeiFrame: 'IMEI settings · frame page',
      subtitleEtmsMain: 'ETMS registration · top page',
      subtitleEtmsFrame: 'ETMS registration · frame page',
      subtitleEimsMain: 'EIMS registration · top page',
      subtitleEimsFrame: 'EIMS registration · frame page',
      subtitleSipMain: 'SIP registration · top page',
      subtitleSipFrame: 'SIP registration · frame page',
      subtitleSmsTestMain: 'Test SMS · top page',
      subtitleSmsTestFrame: 'Test SMS · frame page',
      subtitleSmppMain: 'SMPP settings · top page',
      subtitleSmppFrame: 'SMPP settings · frame page',
      fabAria: 'Open the assistant fan',
      fabClose: 'Close',
      minimizeTitle: 'Collapse to the circle',
      hideTitle: 'Close (reopen from the extension icon)',
      liveHome: 'Connected to the device top page',
      liveImei: 'Connected to the real page',
      liveEtms: 'Connected to the ETMS page',
      liveEims: 'Connected to the EIMS page',
      liveSip: 'Connected to the SIP page',
      liveSmsTest: 'Connected to Send SMS',
      liveSmpp: 'Connected to SMPP Settings',
      selectModule: 'Select a module',
      navOnlySuffix: ' · Navigate only',
      typeLabel: 'Device type',
      optAuto: 'Auto',
      optSms: 'SMS',
      optVoice: 'Voice',
      profileSms: 'SMS device',
      profileVoice: 'Voice device',
      profileUnknown: 'Unknown',
      profileAuto: (label, suffix) => `Auto: ${label}${suffix}`,
      profileManual: (label) => `Manual: ${label}`,
      profileSuffix: (detail) => ` (${detail})`,
      profileDetecting: 'Auto: detecting',
      searchPh: 'Search modules…',
      noMatch: 'No matching modules',
      homeNote: 'Hover for details, click to open; ＋ pins a module to the fan.',
      autoGuideLabel: 'Auto-open guidance',
      autoGuideDesc: 'Open the guide panel when entering a function page; when off, open it from the round button.',
      spotlightLabel: 'Theater lighting',
      spotlightDesc: 'Dim the rest of the page and ring Submit/Send during guidance; when off, only the outline and step badge remain.',
      cancelGuide: 'Cancel guide',
      diagnostics: 'Diagnostics',
      diagnosticsTitle: 'Export diagnostics without accounts, passwords, configuration values, cookies or the full device URL',
      layoutLabel: 'Navigation layout',
      layoutDrawer: 'Left drawer',
      layoutInspector: 'Right list',
      movePanels: 'Move',
      finishMove: 'Done',
      movePanelsTitle: 'Drag a panel header to reposition it; arrow keys also work',
      movePanelsNarrow: 'Panel dragging is available on wide screens',
      resetPositions: 'Reset positions',
      positionsReset: 'Default panel positions restored',
      dragNavigation: 'Navigation position: drag or use arrow keys',
      dragPreview: 'Module details position: drag or use arrow keys',
      dragGuide: 'Guide position: drag or use arrow keys',
      drawerHandle: 'Modules',
      modulePreviewTitle: 'Module details',
      previewOpen: 'Open module',
      previewOpenDocs: 'Open Document Center',
      previewOpenGuide: 'Open guided steps',
      workspaceDetails: 'Module details',
      workspaceGuide: 'Guided steps',
      previewHint: 'Hover previews temporarily; click a module to pin its details. Leaving a hover restores the pinned module.',
      manualSummary: 'Manual summary',
      closePreview: 'Close module details',
      helpSummary: 'Form guidance & privacy',
      tagAct: 'Assisted',
      tagNav: 'Navigate',
      tagLoc: 'Locate',
      tagGuide: 'Guide',
      groupMobile: 'Mobile Setting',
      groupSms: 'SMS Settings',
      groupVoice: 'Voice Settings',
      groupSys: 'System Settings',
      groupOther: 'Other',
      moreLabel: 'More',
      moreName: 'All Modules',
      moreDesc: 'Full searchable list; ＋ pins a module to the fan.',
      moreCap: 'Module list',
      addTitle: 'Pin to fan',
      removeTitle: 'Remove from fan',
      fanFull: 'The fan holds up to 4 modules: remove one in the list first.',
      backModules: '← Modules',
      reading: 'Reading…',
      wfSingle: 'Single',
      wfBatch: 'Batch',
      workflows: {
        single: [
          ['Confirm mode', 'Must be "Specified IMEI prefix"; switching modes submits.'],
          ['Select & fill', 'Choose port and slot, enter a 14- or 15-digit IMEI.'],
          ['Submit & read back', 'Check before/after values, then confirm the real Submit.'],
          ['Save & reboot', 'Only locates the real menu, never runs it.']
        ],
        batch: [
          ['Confirm mode', 'Must be "Specified IMEI prefix".'],
          ['Select range', 'Choose ports and count, enter the 8-digit prefix.'],
          ['Copy', 'Calls the real Copy, only inside the selected range.'],
          ['Auto Complete', 'Calls the real Auto Complete to build full IMEIs.'],
          ['Submit & read back', 'Review changes, then confirm the real Submit.'],
          ['Save & reboot', 'Only locates the real menu, never runs it.']
        ]
      },
      stepTabs: { single: ['Mode', 'Fill', 'Submit', 'Reboot'], batch: ['Mode', 'Range', 'Copy', 'Complete', 'Submit', 'Reboot'] },
      etmsSteps: [
        ['Confirm ETMS block', 'Work only in the device-management block under User & Device.'],
        ['Select ETMS', 'Set the management type to ETMS in the real form; NONE/ERMS is not this flow.'],
        ['Fill registration', 'Fill server, port, account and password in the real device form.'],
        ['Preview & submit', 'Check the non-password fields, then confirm the real Submit.'],
        ['Read back status', 'Wait for the real status to become OK; no external registration links.']
      ],
      etmsTabLabels: ['Block', 'Type', 'Fill', 'Submit', 'Status'],
      eimsSteps: [
        ['Confirm EIMS block', 'Work only in the EIMS block under Basic Settings.'],
        ['Select EIMS', 'Opening this module selects EIMS as the server type. NONE/EMDA is not this flow. Other fields are never filled and Submit is never clicked.'],
        ['Fill registration', 'Fill server address, UDP/TCP (if present), username and password in the real form.'],
        ['Preview & submit', 'Check the non-password fields, then confirm the real Submit.'],
        ['Save & reboot', 'The EIMS status appears only after save & reboot; the assistant only locates the real menu, never reboots.'],
        ['Read back status', 'After the device reboots and you return, wait for the real status to read OK.']
      ],
      eimsTabLabels: ['Block', 'Type', 'Fill', 'Submit', 'Reboot', 'Status'],
      sipWorkflows: {
        0: [
          ['Select Point-to-Point mode', 'Point-to-Point does not register and never shows Ready; use one LAN or directly reachable public IPs on both sides.'],
          ['Check network connectivity', 'The SK device and SIP server must share a LAN or both have reachable public IPs. Ping both ways as a basic check, then confirm the SIP port and route. Registration can cross LANs when the server is reachable.'],
          ['Fill SIP server', 'Usually only the server IP and SIP port are needed (match the server, commonly 5060); leave account and password empty.'],
          ['Locate Phone Book if needed', 'Phone Book is only for Point-to-Point. One calling IP needs no entry; for multiple calling IPs, locate Phone Book and manually use Add New/Submit with Remote Gateway ID, Gateway IP and Gateway Port. Delete is never automated.'],
          ['Submit the real forms manually', 'Review and click Submit in SIP Basic Settings yourself; save phone-book records through the real Add New/Submit flow.'],
          ['Save & reboot', 'Only locate the real Save and Reboot menu; perform it manually. The assistant never saves or reboots.'],
          ['Verify with real calls', 'No Ready is normal for Point-to-Point. Confirm that the server settings were saved and verify connectivity with real two-way calls and server request logs.']
        ],
        1: [
          ['Select Registration mode', 'Registration uses one shared SIP account and server configuration for all ports.'],
          ['Fill shared account', 'Enter Account and Password under Basic Settings; Phone Number is usually empty or the SIP ID.'],
          ['Fill SIP server', 'Enter the softswitch IP/domain and SIP port (match the server, commonly 5060).'],
          ['Configure relay if needed', 'NONE does not use a relay; Security uses Primary Proxy IP and Proxy Port. Leave VOS2000 and other options unchanged unless explicitly required.'],
          ['Submit Basic Settings manually', 'Submit saves the entire Basic Settings form. Review other unsaved edits and click it yourself; the assistant never submits.'],
          ['Save & reboot', 'Only locate the real Save and Reboot menu; perform it manually. The assistant never saves or reboots.'],
          ['Check Ready status', 'After the device returns, check the target ports in SIP Accounts. Only Ready confirms registration; 0, empty values or other error codes do not.']
        ],
        2: [
          ['Select Multiple Port Support', 'Multiple Port Support combines per-line and per-group registration, with a separate row for each port.'],
          ['Fill accounts by line/group', 'Ports may use different accounts; the same account, password and server form a group. Fill only as required, with no automatic copy or overwrite.'],
          ['Fill each port server', 'Check each port server and other fields in SIP Accounts; ports in one group keep the same account, password and server.'],
          ['Submit SIP Accounts manually', 'Submit saves the entire SIP Accounts table. Review every port, then click the table Submit yourself.'],
          ['Save & reboot', 'Only locate the real Save and Reboot menu; perform it manually. The assistant never saves or reboots.'],
          ['Check Ready on every target port', 'Every target port must show Ready; the first Ready does not prove all succeeded. Investigate 0, empty values or error codes.']
        ]
      },
      sipTabLabels: {
        0: ['Mode', 'Network', 'Server', 'Phone Book', 'Submit', 'Reboot', 'Verify'],
        1: ['Mode', 'Account', 'Server', 'Relay', 'Submit', 'Reboot', 'Ready'],
        2: ['Mode', 'Line/Group', 'Server', 'Submit', 'Reboot', 'Ready']
      },
      smsTestSteps: [
        ['Select test ports', 'Select at least one healthy SIM port. All selects every port and expands real sending scope; start with one port for testing.'],
        ['Enter recipients', 'Enter numbers without a leading + and separate multiple recipients with English semicolons, respecting the page length limit.'],
        ['Enter SMS content', 'Fill content according to the real page hints, allowing for encoding and long-SMS differences. Confirm this is a small-scope test.'],
        ['Confirm and send manually', 'Review ports, recipients and content, then click the real Send yourself. Real sending may incur carrier charges; the assistant only locates and never auto-sends.'],
        ['Open SMS Statistics', 'Choose a range in Status Information → SMS Statistics and verify per-port results. Device counts do not mean recipients read the messages; ClearData is never automated.']
      ],
      smsTestTabLabels: ['Ports', 'Recipients', 'Content', 'Send', 'Results'],
      smppSteps: [
        ['Select Client or Server', 'An internal SK device normally uses Client and actively connects to the peer SMPP Server. Server makes SK listen for the peer. NONE disables SMPP.'],
        ['Check network and public access', 'Client needs no public device IP, but SK must reach the peer IP/port. Server needs a publicly reachable address plus firewall/NAT access to its listening port. Ping alone does not prove an SMPP session works.'],
        ['Confirm where the account is created', 'For Client, create the account on the peer platform and enter its credentials in the device Data List. For Server, create the account on SK and give it to the peer. Enter credentials only in the real page.'],
        ['Enter peer IP and port', 'SMPP interconnection uses IP and port. Client uses the peer Server IP/port in the account row; Server checks its listening port and the public mapped address/port used by the peer. Follow peer requirements for the page’s :port notation.'],
        ['Review Advanced Settings only as required', 'Submit/Report Response, timeouts, Forward SMS, automatic routing, retries and number translation affect business behavior. Keep existing values unless the integration explicitly requires changes.'],
        ['Submit the real forms manually', 'Review and submit Basic and Advanced Settings separately on the real page; add or delete Data List records yourself. The assistant never fills, submits, saves or reboots.'],
        ['Check status and test SMS', 'Check Status in the real Data List together with peer sessions/logs; Idle does not mean connected. If needed, manually send a small test SMS and verify device statistics and Submit/Deliver Reports.']
      ],
      smppTabLabels: ['Mode', 'Network', 'Account', 'IP/Port', 'Advanced', 'Submit', 'Verify'],
      modeLabels: { 0: 'Specified IMEI prefix', 1: 'Custom range', 3: 'Fetch from ESPS server', 4: 'Fetch from ETMS server' },
      modeUnknown: (mode) => `Unknown mode (${mode})`,
      stepCount: (step, total) => `Step ${step} of ${total}`,
      nextStep: 'Next →',
      lastStep: 'Last step',
      locate: 'Locate this step',
      portLabel: 'Port',
      slotLabel: 'Slot',
      portOption: (port) => `Port ${port}`,
      slotOption: (label) => `Slot ${label}`,
      beforeLabel: 'Before: ',
      emptyValue: '(empty)',
      notFound: 'Not found',
      imeiFormTitle: 'Change IMEI',
      newImeiLabel: 'New IMEI (15 digits)',
      imeiPh: 'Full IMEI',
      previewBtn: 'Preview',
      batchFormTitle: 'Batch generate',
      startPortLabel: 'Start port',
      endPortLabel: 'End port',
      perPortLabel: 'Per port',
      prefixLabel: 'First 8 IMEI digits',
      prefixPh: '8 digits',
      scopeLabel: 'Mode',
      scopeEmpty: 'Fill empty only',
      scopeAll: 'Clear range and rebuild',
      batchPrepare: 'Build batch preview',
      targetEmpty: 'Select a range',
      targetIncomplete: 'Select the full range',
      targetSummary: (s, e, n, t) => `Ports ${s}–${e} · ${n} per port · ${t} total`,
      previewTitle: 'Review changes',
      pvTarget: 'Target',
      pvBefore: 'Before',
      pvAfter: 'After',
      targetLine: (port, slotLabel) => `Port ${port} / Slot ${slotLabel}`,
      autoAppend: 'The device appends the 15th digit.',
      autoSaved: 'Saved by the real Submit.',
      autoUnchanged: 'Value unchanged.',
      submitWhole: ' Submit saves the whole form.',
      batchCount: (s, e, t, c) => `Ports ${s}–${e} · target ${t} · changed ${c}`,
      batchAutoNote: 'Generated by the real buttons; Submit saves the whole form.',
      execChange: 'Confirm & change',
      execUnchanged: 'Unchanged, submit anyway',
      execBatch: (n) => `Submit ${n} changes`,
      execRetry: 'Retry Submit (last result unconfirmed)',
      cancelPreview: 'Cancel preview',
      cancelRestore: 'Cancel & restore',
      resultPreview: 'Preview not submitted yet.',
      resultBatchPreview: 'Preview not saved; you can cancel and restore.',
      resultAttemptedImei: 'Real Submit was already attempted; canceling the preview cannot undo device changes. Wait for readback or verify on the real page.',
      resultAttemptedReg: 'Real Submit was already attempted; canceling the preview cannot undo device changes. Wait for the status readback or verify on the real page.',
      etmsFormTitle: 'ETMS Registration',
      etmsNotice: 'Select the ETMS type in the real device form and fill in server, port, account and password; the assistant reads only non-password fields and only checks that the password is filled. No ETMS account? Register with your provider first; the assistant never opens external registration links.',
      readPreview: 'Read real form & preview',
      etmsPreviewTitle: 'Review ETMS registration',
      etmsAutoNote: 'Submits the current values of the real device form; the password is only checked as filled — never read, shown or stored.',
      execEtms: 'Confirm & submit ETMS registration',
      resultEtmsPreview: 'ETMS preview not submitted yet.',
      etmsNoForm: 'Current: the ETMS form was not found',
      currentEtms: (type, server, port, account, status) => `Current: ${type} · ${server}:${port} · ${account} · Status ${status}`,
      eimsFormTitle: 'EIMS Registration',
      eimsNotice: 'Select the EIMS server type in the real device form and fill in server address, UDP/TCP (if present), username and password; the assistant reads only non-password fields and only checks that the password is filled. The registration status appears only after saving and rebooting the device.',
      eimsPreviewTitle: 'Review EIMS registration',
      eimsAutoNote: 'Submits the current values of the real device form; the password is only checked as filled — never read, shown or stored. Save and reboot the device for the status to appear.',
      execEims: 'Confirm & submit EIMS registration',
      resultEimsPreview: 'EIMS preview not submitted yet.',
      eimsNoForm: 'Current: the EIMS registration form was not found',
      currentEims: (type, server, protocol, username, status) => `Current: ${type} · ${server}${protocol ? ` · ${protocol}` : ''} · ${username} · Status ${status}`,
      sipFormTitle: 'SIP Registration (Guide Only)',
      sipNotice: 'Use Basic Settings for registration, SIP Accounts for per-port registration, and locate Phone Book only for Point-to-Point. You perform all configuration in the real forms. The assistant reads only the protocol mode and locates steps; it never reads, displays or stores account, password or server values, never clicks Submit/Add New/Delete, and creates no save/reboot reminder.',
      sipNoForm: 'Current: the SIP registration form was not found',
      currentSip: (mode, modeValue) => modeValue === 0
        ? `Current protocol mode: ${mode}. Point-to-Point shows no Ready; check the network and verify with real calls.`
        : `Current protocol mode: ${mode}. Follow the real-form steps; only Ready on every target port confirms registration.`,
      sipValue: (mode) => `${mode} · Guide only`,
      smsTestFormTitle: 'Test SMS (Guide Only, Never Auto-send)',
      smsTestNotice: 'Use the real Send SMS section to select ports and enter recipients/content. Sending uses real SIMs and may incur carrier charges. The assistant only locates controls; it never reads port selections, recipients, content or result counts, never clicks Send/Clear, and creates no save/reboot reminder.',
      smsTestNoForm: 'Current: the real Send SMS section was not found',
      currentSmsTest: 'The real Send SMS section is recognized. Check ports, recipients, content and result counts on the device page; the assistant never reads those values.',
      smsTestValue: 'Guide only · Never auto-send',
      smppFormTitle: 'SMPP Settings (Guide Only, Never Auto-configure)',
      smppNotice: 'Perform all configuration on the real device page. The assistant recognizes structure and locates controls only; it never reads mode, accounts, passwords, IPs, ports, destinations, advanced values or status, never clicks Submit/Add New/Delete, and never saves or reboots. Optional relay-server recommendation: Ubuntu 22.04+, 2 CPU cores, 8 GB RAM (16 GB recommended), 60 GB free disk and one public IPv4. This is deployment advice for your own or rented server, not a promise that we install a platform after you rent one.',
      smppNoForm: 'Current: the real SMPP Settings form was not found',
      currentSmpp: 'The real SMPP form is recognized. Client and Server differ in account ownership and network requirements; follow the steps on the real page.',
      smppValue: 'Guide only · Never auto-configure',
      regValue: (type, status) => `${type} · Status ${status}`,
      statusEmpty: 'empty',
      typeUnknown: (type) => `Unknown (${type})`,
      typeUnrecognized: 'unrecognized',
      pvType: 'Type',
      pvServer: 'Server',
      pvPort: 'Port',
      pvAccount: 'Account',
      pvProtocol: 'UDP/TCP',
      pvUsername: 'Username',
      pvPassword: 'Password',
      passwordFilled: 'Filled (never read or shown)',
      rebootCardTitle: 'Save & reboot recommended',
      rebootCardText: (name) => `The real Submit for ${name} was called. Save and reboot the device manually; read back the real page or status to confirm the result.`,
      rebootCardEims: 'The EIMS registration status appears only after saving and rebooting.',
      rebootLocate: 'Locate Save / Reboot menu',
      rebootLater: 'Later',
      rebootDone: 'I saved and rebooted manually',
      rebootDoneTitle: 'Clears reminders for this device only; does not save or reboot',
      rebootCenterTitle: (count) => `Pending save & reboot · ${count}`,
      rebootCenterDesc: 'The real Submit was called for these modules. Clear only after confirming that you saved and rebooted manually.',
      rebootStorageNote: 'Reminder storage is unavailable; these reminders are kept on this page only and may be lost on refresh.',
      fabRebootAria: (count) => `, ${count} pending save and reboot`,
      privacy: 'Processed locally only',
      rebootGuide: 'Save / Reboot',
      viewDocs: 'Document Center',
      subtitleDocs: 'Offline manuals · TOC & search · page jumps',
      groupDocs: 'Documents',
      tagDoc: 'Docs',
      docsSearchPh: 'Search full text (space-separated terms)…',
      docsNoResult: 'No matching sections',
      docsEmpty: 'Library is empty: run the docs-tools converter to generate manual data first.',
      docsLibraryNote: 'Click a section or search hit to open the original PDF at that page in a browser tab (fully offline).',
      docsSectionCount: (n) => `${n} sections`,
      docsCharCount: (n) => `${Math.round(n / 1000)}k chars`,
      docsPage: (page) => `Manual page ${page}`,
      docsReadFull: 'Open manual page ↗',
      docsToc: 'Contents',
      docsHitIn: (docTitle) => `From ${docTitle}`
    }
  };

  class SkylinePanel {
    constructor(callbacks) {
      this.callbacks = callbacks || {};
      this.controls = [];
      this.mode = null;
      this.workflow = 'single';
      this.step = 1;
      this.plan = null;
      this.busy = false;
      this.isMainPage = false;
      this.modules = [];
      this.activeModuleId = null;
      this.etmsActive = false;
      this.etmsStep = 1;
      this.etmsPlan = null;
      this.etmsCurrent = null;
      this.eimsActive = false;
      this.eimsStep = 1;
      this.eimsPlan = null;
      this.eimsCurrent = null;
      this.sipActive = false;
      this.sipStep = 1;
      this.sipCurrent = null;
      this.smsTestActive = false;
      this.smsTestStep = 1;
      this.smsTestCurrent = null;
      this.smppStep = 1;
      this.smppCurrent = null;
      this.viewName = 'home';
      this.pageModule = null;
      this.lastProfile = null;
      this.uiPrefs = { pinned: [...DEFAULT_PINNED], lang: 'auto', autoGuide: true, spotlight: true, layout: 'drawer', panelPositions: {} };
      this.previewModuleId = null;
      this.fixedModuleId = null;
      this.previewTemporary = false;
      this.workspaceTab = 'details';
      this.previewVisible = false;
      this.previewHideTimer = null;
      this.guideVisible = false;
      this.navForceOpen = false;
      this.moveMode = false;
      this.activeDrag = null;
      this.panelZIndex = 10;
      this.lang = this.detectPageLang();
      this.rebootReminderModules = [];
      this.dismissedRebootCards = new Set();
      this.rebootRevision = 0;
      this.rebootQueue = Promise.resolve();
      this.rebootStorageFailed = false;

      this.host = document.createElement('div');
      this.host.id = 'skyline-page-assistant-host';
      this.host.dataset.layout = this.uiPrefs.layout;
      this.shadow = this.host.attachShadow({ mode: 'open' });
      this.shadow.innerHTML = `
        <style>
          :host {
            all: initial;
            position: fixed;
            inset: 0;
            z-index: 2147483647;
            pointer-events: none;
            color: #172033;
            font-family: "Segoe UI", "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif;
            font-size: 12.5px;
            line-height: 1.5;
          }
          :host([hidden]) { display: none; }
          * { box-sizing: border-box; }
          button, input, select { font: inherit; }
          button { cursor: pointer; }
          button:disabled, input:disabled, select:disabled { cursor: not-allowed; opacity: .58; }
          [hidden] { display: none !important; }
          .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

          /* ===== 双布局工作区（设备 infoBox 皮肤） =====
             导航、临时说明和指导是三个独立表面；移动模式下可分别拖拽并保存坐标。
             未自定义时使用 A/B 默认位置；指导打开时说明始终让位。 */
          .workspace-layer { display: contents; }
          .assistant-panel { position: absolute; top: 16px; z-index: 3; display: flex; flex-direction: column; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); pointer-events: auto; }
          .navigation-panel { bottom: 16px; left: 16px; width: 264px; }
          :host([data-layout="inspector"]) .navigation-panel { right: 16px; left: auto; width: 280px; }
          .preview-panel { right: 16px; width: 340px; }
          .guide-panel { right: 16px; width: 340px; }
          :host([data-layout="inspector"]) .preview-panel,
          :host([data-layout="inspector"]) .guide-panel { right: auto; left: 16px; }
          .workspace-tabs { display: flex; flex: none; padding: 0 8px; border-bottom: 1px solid #5480c3; background: #fff; }
          .workspace-tabs button { flex: 1; min-height: 32px; padding: 5px 8px; border: 0; border-bottom: 2px solid transparent; background: #fff; color: #536176; font-size: 12px; }
          .workspace-tabs button:hover { color: #2b579a; background: #f0f5fb; }
          .workspace-tabs button[aria-pressed="true"] { border-bottom-color: #2b579a; color: #1d3f72; font-weight: 650; }
          .workspace-tabs button:focus-visible { outline: 2px solid #2b579a; outline-offset: -2px; }
          .workspace-tabs button:disabled { color: #536176; background: #f9f9f9; }
          .ws-hdr { display: flex; flex: none; align-items: center; justify-content: space-between; min-height: 26px; padding-left: 8px; padding-right: 2px; border-radius: 4px 4px 0 0; background: #3061AC; color: #fff; font-size: 13px; font-weight: 600; }
          .ws-hdr .ttl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .ws-hright { display: flex; align-items: center; gap: 2px; flex: none; }
          .ws-lang { font-size: 11px; font-weight: 400; }
          .ws-lang a { padding: 0 2px; color: #c8dcf4; text-decoration: none; cursor: pointer; }
          .ws-lang a.on { color: #fff; font-weight: 700; text-decoration: underline; }
          .ws-lang a:focus-visible { outline: 1px solid #fff; outline-offset: 1px; }
          .ws-lang i { color: #7f9cc9; font-style: normal; }
          .hbtn { width: 22px; height: 22px; padding: 0; border: 0; color: #fff; background: transparent; font-size: 14px; font-weight: 600; line-height: 1; }
          .hbtn:hover { background: rgba(255,255,255,.16); }
          .hbtn:focus-visible, .layout-button:focus-visible, .nav-move:focus-visible, .position-reset:focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
          .body { min-height: 0; padding: 10px; overflow-y: auto; border: 1px solid #5480c3; border-top: none; background: #f9f9f9; }
          .navigation-panel .body { flex: 1; }
          .layout-bar { display: flex; align-items: center; gap: 5px; margin-bottom: 7px; }
          .layout-switch { display: inline-flex; flex: 1; min-width: 0; border: 1px solid #7491b5; background: #fff; }
          .layout-button { flex: 1; min-width: 0; min-height: 23px; padding: 2px 5px; border: 0; background: #fff; color: #536176; font-size: 10.5px; white-space: nowrap; }
          .layout-button[aria-pressed="true"] { background: #2b579a; color: #fff; }
          .nav-move { flex: none; min-width: 42px; height: 25px; padding: 2px 6px; border: 1px solid #2b579a; border-radius: 2px; background: #fff; color: #2b579a; font-size: 10.5px; }
          .nav-move[aria-pressed="true"] { background: #2b579a; color: #fff; font-weight: 600; }
          .position-reset { flex: none; padding: 2px 3px; border: 0; background: transparent; color: #2b579a; font-size: 10px; white-space: nowrap; }
          .position-reset:hover { text-decoration: underline; }
          .move-toggle { width: auto; min-width: 34px; padding: 0 5px; border: 1px solid rgba(255,255,255,.7); font-size: 10px; }
          .cancel-guide { width: auto; min-width: 52px; padding: 0 6px; font-size: 10px; }
          .ws-hdr[data-drag-handle] { touch-action: none; }
          :host(.move-mode) .ws-hdr[data-drag-handle] { cursor: move; outline: 1px dashed rgba(255,255,255,.85); outline-offset: -3px; }
          :host(.move-mode) .ws-hdr[data-drag-handle]:focus-visible { outline: 2px solid #fff; outline-offset: -3px; }
          .assistant-panel.dragging { user-select: none; box-shadow: 0 8px 24px rgba(20,50,90,.28); }
          .drawer-handle { position: absolute; top: 40%; left: 0; z-index: 4; width: 32px; min-height: 92px; padding: 9px 6px; border: 1px solid #274f8d; border-left: 0; border-radius: 0 4px 4px 0; background: #2b579a; color: #fff; box-shadow: 2px 4px 10px rgba(20,50,90,.2); font-size: 11px; letter-spacing: .12em; writing-mode: vertical-rl; pointer-events: auto; }

          /* 首页：设备类型 + 搜索 + 菜单镜像功能表 */
          .d-type { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; padding: 5px 8px; border: 1px solid #5480c3; background: #fff; font-size: 12px; }
          .d-type .lb { flex: none; color: #2b579a; font-weight: 600; }
          .d-type select { flex: none; width: 68px; height: 20px; border: 1px solid #7491b5; background: #fff; font-size: 12px; }
          .d-type .auto { color: blue; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .page-state { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 6px; padding: 3px 8px; border: 1px solid #d5e0ee; background: #fff; font-size: 11.5px; }
          .live { flex: none; color: #14663b; font-weight: 600; }
          .live::before { content: "●"; margin-right: 4px; }
          #module-page-value, #mode-value, #etms-current-value, #eims-current-value, #sip-current-value, #sms-test-current-value, #smpp-current-value { overflow: hidden; color: #536176; text-align: right; text-overflow: ellipsis; white-space: nowrap; }
          .d-search { margin-bottom: 6px; }
          .d-search input { width: 100%; height: 24px; padding: 0 8px; border: 1px solid #7491b5; background: #fff; font-size: 12px; }
          .d-search input:focus { outline: 1px solid #2b579a; }
          .d-notice { margin-bottom: 6px; padding: 4px 8px; border: 1px solid #dcc288; background: #faf3e0; color: #7a5b16; font-size: 11.5px; }
          .d-nomatch { padding: 10px 8px; border: 1px dashed #b9cbe4; background: #fff; color: #6b7a89; font-size: 12px; text-align: center; }
          .d-grp { margin-bottom: 7px; }
          .d-grp-h { display: flex; justify-content: space-between; align-items: baseline; height: 20px; line-height: 20px; padding: 0 8px; border-radius: 3px 3px 0 0; background: #3061AC; color: #fff; font-size: 11.5px; font-weight: 600; }
          .d-grp-h .cnt { color: #c8dcf4; font-size: 10.5px; font-weight: 400; }
          .d-grp-b { border: 1px solid #5480c3; border-top: none; background: #fff; }
          .d-row { display: flex; align-items: center; height: 34px; min-height: 34px; border-top: 1px solid #dce6f2; }
          .d-row:first-child { border-top: none; }
          .d-row:hover, .d-row:focus-within, .d-row.previewing { background: #eef4fb; }
          .d-row.active { background: #dbe7f7; box-shadow: inset 3px 0 #2b579a; }
          .d-open { display: flex; flex: 1; align-items: center; gap: 6px; min-width: 0; height: 100%; padding: 3px 4px 3px 7px; border: 0; background: transparent; text-align: left; }
          .d-open:focus-visible { outline: 2px solid #2b579a; outline-offset: -2px; }
          .d-row strong { flex: 1; min-width: 0; overflow: hidden; color: #1f3f6e; font-size: 12px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
          .d-tag { flex: none; padding: 0 4px; border: 1px solid; border-radius: 2px; font-size: 9.5px; line-height: 16px; }
          .d-tag.act { color: #1c5c34; border-color: #9cc7ab; background: #e9f5ec; }
          .d-tag.nav { color: #5d6b7a; border-color: #c3ccd5; background: #f2f5f8; }
          .d-tag.loc { color: #7a5b16; border-color: #dcc288; background: #faf3e0; }
          .d-add { display: flex; flex: none; align-items: center; justify-content: center; width: 20px; height: 20px; margin-right: 5px; padding: 0; border: 1.2px solid #2b579a; border-radius: 50%; background: #fff; color: #2b579a; font-size: 13px; line-height: 1; }
          .d-add:hover { transform: scale(1.12); }
          .d-add:focus-visible { outline: 2px solid #2b579a; outline-offset: 1px; }
          .d-add.pinned { background: #2b579a; color: #fff; }
          .module-note { margin: 2px 0 0; color: blue; font-size: 11px; }
          .d-set { display: flex; align-items: center; gap: 8px; margin-top: 8px; padding: 6px 8px; border: 1px solid #b9cbe4; background: #fff; }
          .d-set .tx { flex: 1; min-width: 0; }
          .d-set strong { display: block; color: #1f3f6e; font-size: 12px; font-weight: 600; }
          .d-set small { display: block; margin-top: 1px; color: #6b7a89; font-size: 11px; }
          .d-switch { position: relative; flex: none; width: 30px; height: 17px; }
          .d-switch input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
          .d-switch .sl { position: absolute; inset: 0; border: 1px solid #9aa5b1; border-radius: 9px; background: #dfe3e8; pointer-events: none; transition: background .15s; }
          .d-switch .sl::after { content: ''; position: absolute; top: 1px; left: 1px; width: 13px; height: 13px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.25); transition: left .15s; }
          .d-switch input:checked + .sl { border-color: #2b579a; background: #2b579a; }
          .d-switch input:checked + .sl::after { left: 14px; }
          .d-switch input:focus-visible + .sl { outline: 2px solid #2b579a; outline-offset: 1px; }

          /* 工作区内部（步骤 / 表单 / 预览） */
          .back-button { margin-bottom: 6px; }
          .link-button { padding: 2px 0; border: 0; color: #175f96; background: transparent; font-size: 12px; }
          .workflows { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px; }
          .workflow-button { height: 24px; border: 1px solid #9aa5b1; border-radius: 2px; background: linear-gradient(#fdfdfd,#dfe3e8); color: #222; font-size: 12px; }
          .workflow-button.active { border-color: #274f8d; background: linear-gradient(#3a6cba,#2b57a0); color: #fff; font-weight: 600; }
          .steps { display: flex; flex-direction: column; margin-bottom: 8px; border: 1px solid #b9cbe4; background: #fff; }
          .step-tab { display: block; width: 100%; min-height: 22px; padding: 2px 8px; border: 0; border-top: 1px solid #dce6f2; background: #fff; color: #333; font-size: 12px; text-align: left; }
          .step-tab:first-child { border-top: none; }
          .step-tab[aria-current="step"] { background: #dbe7f7; color: #2b579a; font-weight: 600; }
          .guide { margin-bottom: 8px; padding: 8px 10px; border: 1px solid #b9cbe4; background: #fff; }
          #step-count, #etms-step-count, #eims-step-count { color: #2b579a; font-size: 11.5px; font-weight: 600; }
          #step-title, #etms-step-title, #eims-step-title { margin: 2px 0 3px; font-size: 13.5px; }
          #step-description, #etms-step-description, #eims-step-description { margin: 0; color: #444; font-size: 12px; }
          .guide-actions { display: flex; justify-content: space-between; gap: 8px; margin-top: 6px; }
          .form-title { margin: 10px 0 6px; color: #2b579a; font-size: 12.5px; }
          .field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
          .field-row.three { grid-template-columns: 1fr 1fr .85fr; gap: 6px; }
          .field { display: block; margin-bottom: 6px; color: #536176; font-size: 11px; }
          .field input, .field select { display: block; width: 100%; height: 24px; margin-top: 2px; padding: 2px 6px; border: 1px solid #7491b5; border-radius: 0; background: #fff; color: #172033; font-size: 12px; }
          .field input:focus, .field select:focus { outline: 1px solid #2b579a; }
          .target-summary { margin: 2px 0 8px; padding: 5px 8px; border: 1px solid #d5e0ee; background: #fff; color: #265271; font-size: 12px; font-weight: 600; }
          .current { margin: 2px 0 8px; padding: 5px 8px; border: 1px solid #5480c3; background: #fff; color: #333; font-size: 12px; overflow-wrap: anywhere; }
          .notice { margin: 6px 0 8px; color: blue; font-size: 11.5px; line-height: 1.5; }
          .form-help { margin: 4px 0 8px; border: 1px solid #d5e0ee; background: #fff; }
          .form-help summary { display: flex; align-items: center; gap: 6px; min-height: 24px; padding: 3px 8px; color: #2b579a; font-size: 11.5px; cursor: pointer; list-style: none; user-select: none; }
          .form-help summary::-webkit-details-marker { display: none; }
          .form-help summary::before { content: '▸'; width: 10px; font-size: 10px; }
          .form-help[open] summary::before { content: '▾'; }
          .form-help summary:hover { background: #eef4fb; }
          .form-help summary:focus-visible { outline: 1px solid #2b579a; outline-offset: -2px; }
          .form-help .notice { margin: 0; padding: 6px 8px 8px; border-top: 1px solid #e3ecf6; }
          .preview-name { margin: 0 0 3px; color: #1f3f6e; font-size: 16px; line-height: 1.35; overflow-wrap: anywhere; }
          .preview-path { margin: 0 0 10px; color: #2b579a; font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
          .preview-desc { margin: 0 0 10px; color: #333; font-size: 12px; line-height: 1.6; }
          .preview-label { display: block; margin: 10px 0 4px; color: #536176; font-size: 11px; font-weight: 600; }
          .preview-help { margin-bottom: 10px; padding: 7px 9px; border: 1px solid #d5e0ee; background: #fff; }
          .preview-help ul { margin: 0; padding-left: 17px; color: #444; font-size: 11.5px; line-height: 1.55; }
          .preview-help li + li { margin-top: 4px; }
          .preview-help .link-button { margin-top: 6px; }
          .preview-hint { margin: 8px 0 0; color: #6b7a89; font-size: 10.5px; line-height: 1.5; text-align: center; }
          .primary { width: 100%; min-height: 26px; padding: 4px 10px; border: 1px solid #274f8d; border-radius: 2px; background: linear-gradient(#3a6cba,#2b57a0); color: #fff; font-size: 12px; font-weight: 600; }
          .secondary { width: 100%; min-height: 24px; margin-top: 6px; padding: 3px 10px; border: 1px solid #9aa5b1; border-radius: 2px; background: linear-gradient(#fdfdfd,#dfe3e8); color: #222; font-size: 12px; }
          .preview { margin-top: 8px; padding: 8px 10px; border: 1px solid #5480c3; background: #fff; }
          .preview-title { margin-bottom: 6px; color: #2b579a; font-size: 12.5px; font-weight: 600; }
          .change-line { margin: 3px 0; font-size: 12px; overflow-wrap: anywhere; }
          .change-line span { display: inline-block; min-width: 52px; color: #55677c; }
          .auto-note { margin: 6px 0 8px; color: blue; font-size: 11.5px; line-height: 1.5; }
          .batch-list { max-height: 160px; margin: 7px 0; overflow-y: auto; border: 1px solid #b9cbe4; background: #fff; }
          .batch-row { padding: 4px 6px; border-bottom: 1px solid #e3ecf6; font-family: Consolas, monospace; font-size: 10px; overflow-wrap: anywhere; }
          .batch-row:last-child { border-bottom: 0; }
          .result { margin-top: 8px; padding: 8px 10px; border: 1px solid; font-size: 12px; overflow-wrap: anywhere; }
          .result.info { color: #265271; border-color: #b9cbe4; background: #edf5fa; }
          .result.success { color: #14663b; border-color: #9cc7ab; background: #eaf7ef; }
          .result.failure { color: #9c2727; border-color: #e3b1b1; background: #fff0f0; }
          .result.unconfirmed { color: #795510; border-color: #dcc288; background: #fff6df; }
          .reboot-box { padding: 8px 10px; border: 1px solid #c99b45; background: #fff8e8; color: #62430d; }
          #reboot-center { margin-bottom: 6px; }
          #reboot-card { margin-top: 8px; }
          .reboot-title { display: flex; align-items: center; gap: 6px; color: #795510; font-size: 12.5px; font-weight: 700; }
          .reboot-title::before { content: '!'; display: inline-flex; flex: none; align-items: center; justify-content: center; width: 15px; height: 15px; border-radius: 50%; background: #a95b0b; color: #fff; font-size: 10px; }
          .reboot-text { margin: 4px 0 0; font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere; }
          #reboot-card-eims { color: #795510; font-weight: 600; }
          #reboot-center-names { color: #1f3f6e; font-weight: 600; }
          .reboot-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
          .reboot-actions .primary { flex: 1 0 100%; }
          .reboot-actions .secondary { flex: 1 1 118px; margin-top: 0; }
          .reboot-storage-note { margin: 6px 0 0; color: #9c2727; font-size: 10.5px; }
          /* 文档中心：库 / 检索结果 / 阅读视图（全部离线数据，Shadow DOM 内渲染） */
          .d-tag.doc { color: #265271; border-color: #b9cbe4; background: #edf5fa; }
          .doc-card { margin-bottom: 6px; border: 1px solid #b9cbe4; background: #fff; }
          .doc-card-h { display: block; width: 100%; padding: 5px 8px; border: 0; background: #fff; text-align: left; }
          summary.doc-card-h { position: relative; padding-left: 22px; cursor: pointer; list-style: none; user-select: none; }
          summary.doc-card-h::-webkit-details-marker { display: none; }
          summary.doc-card-h::before { content: '▸'; position: absolute; left: 8px; top: 5px; color: #2b579a; font-size: 10px; }
          .doc-card[open] summary.doc-card-h::before { content: '▾'; }
          .doc-card-h:hover { background: #eef4fb; }
          .doc-card-h strong { display: block; color: #1f3f6e; font-size: 12.5px; overflow-wrap: anywhere; }
          .doc-card-h .doc-meta { display: block; margin-top: 1px; color: #6b7a89; font-size: 10.5px; }
          .doc-toc { border-top: 1px solid #e3ecf6; }
          .doc-toc .toc-title { padding: 3px 8px 0; color: #2b579a; font-size: 11px; font-weight: 600; }
          .doc-sec { display: block; width: 100%; padding: 3px 8px 3px 14px; border: 0; border-top: 1px solid #f0f4f9; background: #fff; color: #333; font-size: 11.5px; text-align: left; overflow-wrap: anywhere; }
          .doc-sec:hover { background: #eef4fb; color: #2b579a; }
          .doc-hit { display: block; width: 100%; margin-bottom: 6px; padding: 5px 8px; border: 1px solid #d5e0ee; background: #fff; text-align: left; }
          .doc-hit:hover { background: #eef4fb; }
          .doc-hit strong { display: block; color: #1f3f6e; font-size: 12px; overflow-wrap: anywhere; }
          .doc-hit .doc-from { display: block; margin-top: 1px; color: #2b579a; font-size: 10.5px; overflow-wrap: anywhere; }
          .doc-hit .doc-snippet { display: block; margin-top: 3px; color: #444; font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere; }
          .doc-note { margin: 2px 0 8px; color: blue; font-size: 11px; }
          .footer { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-top: 8px; }
          .privacy { margin: 0; color: #718096; font-size: 10px; }

          /* ===== 扇形启动器 ===== */
          .fab-zone { position: absolute; right: 26px; bottom: 26px; z-index: 5; width: 52px; height: 52px; pointer-events: auto; }
          .fab { position: absolute; inset: 0; z-index: 2; width: 52px; height: 52px; border: 2px solid #1e406f; border-radius: 50%; background: #2b579a; color: #fff; font-family: Arial, sans-serif; font-size: 8.5px; font-weight: 800; font-style: italic; letter-spacing: .06em; box-shadow: 0 2px 10px rgba(20,50,90,.35); transition: transform .18s ease; }
          .fab:hover { transform: scale(1.06); }
          .fab .active-dot { position: absolute; top: -2px; right: -2px; display: none; width: 11px; height: 11px; border: 2px solid #fff; border-radius: 50%; background: #2f9e63; }
          .fab-zone.has-active .fab .active-dot { display: block; }
          .fab .reboot-mark { position: absolute; top: -6px; left: -7px; display: none; align-items: center; justify-content: center; min-width: 17px; height: 17px; padding: 0 4px; border: 2px solid #fff; border-radius: 9px; background: #a95b0b; color: #fff; font-size: 9.5px; font-style: normal; font-weight: 700; line-height: 1; letter-spacing: 0; }
          .fab-zone.has-reboot .fab .reboot-mark { display: flex; }
          .fan-item { position: absolute; left: 6px; top: 6px; z-index: 1; width: 40px; height: 40px; border: 1.5px solid #2b579a; border-radius: 50%; background: #fff; color: #2b579a; font-size: 11px; font-weight: 600; opacity: 0; transform: translate(0,0) scale(.3); transition: transform .22s cubic-bezier(.2,.9,.3,1.2), opacity .18s ease, box-shadow .15s ease; pointer-events: none; }
          .fab-zone.en .fan-item { font-size: 9.5px; }
          .fan-item:hover { box-shadow: 0 3px 10px rgba(20,50,90,.3); }
          .fan-item.utility { border-style: dashed; font-weight: 400; }
          .fab-zone.open .fan-item { opacity: 1; transform: translate(var(--fx), var(--fy)) scale(1); pointer-events: auto; }
          .fab-zone.open .fan-item:hover { transform: translate(var(--fx), var(--fy)) scale(1.16); }
          .fan-card { position: absolute; right: 26px; bottom: 216px; z-index: 6; width: 224px; pointer-events: auto; }
          .fan-card .fc-hdr { height: 24px; line-height: 24px; padding-left: 8px; border-radius: 4px 4px 0 0; background: #3061AC; color: #fff; font-size: 12.5px; font-weight: 600; }
          .fan-card .fc-body { padding: 8px 10px; border: 1px solid #5480c3; border-top: none; background: #fff; }
          .fan-card .fc-desc { margin: 0 0 5px; color: #333; font-size: 12px; line-height: 1.5; }
          .fan-card .fc-cap { display: inline-block; padding: 1px 7px; border: 1px solid #9cc7ab; border-radius: 2px; background: #e9f5ec; color: #1c5c34; font-size: 11px; }
          @media (prefers-reduced-motion: reduce) { .fab, .fan-item { transition: none; } }
          @media (max-width: 900px) {
            .navigation-panel, :host([data-layout="inspector"]) .navigation-panel { inset: 8px; width: auto; max-width: none; }
            .guide-panel, .preview-panel,
            :host([data-layout="inspector"]) .guide-panel,
            :host([data-layout="inspector"]) .preview-panel { top: 8px; right: 8px; left: auto; width: calc(100vw - 16px); max-width: none; max-height: calc(100vh - 16px); }
          }
          @media (max-width: 420px) {
            .fab-zone { right: 16px; bottom: 16px; }
            .fan-card { right: 16px; bottom: 206px; }
            .layout-button { font-size: 10px; }
          }
        </style>
        <div class="workspace-layer" id="ws" hidden>
        <section class="assistant-panel navigation-panel" id="navigation-panel" aria-label="SKYLINE 功能导航">
          <header class="ws-hdr" data-drag-handle="navigation">
            <span class="ttl" data-i18n="viewHome">功能导航</span>
            <span class="ws-hright">
              <span class="ws-lang"><a id="nav-lang-zh" class="on" tabindex="0" role="button">中</a><i>|</i><a id="nav-lang-en" tabindex="0" role="button">EN</a></span>
              <button class="hbtn" id="nav-minimize" type="button" data-i18n-title="minimizeTitle" title="收起为圆形">－</button>
              <button class="hbtn" id="nav-hide" type="button" data-i18n-title="hideTitle" title="关闭（点击扩展图标可重新打开）">×</button>
            </span>
          </header>
          <div class="body" id="navigation-body">
            <section id="module-home">
              <div class="layout-bar">
                <div class="layout-switch" role="group" aria-label="导航布局">
                  <button class="layout-button" type="button" data-layout-choice="drawer" data-i18n="layoutDrawer" aria-pressed="true">左侧抽屉</button>
                  <button class="layout-button" type="button" data-layout-choice="inspector" data-i18n="layoutInspector" aria-pressed="false">右侧列表</button>
                </div>
                <button class="nav-move" id="nav-move" type="button" aria-pressed="false" data-i18n="movePanels">移动</button>
                <button class="position-reset" id="reset-positions" type="button" data-i18n="resetPositions" hidden>重置位置</button>
              </div>
              <div class="d-type"><span class="lb" data-i18n="typeLabel">设备类型</span><select id="profile-preference" aria-label="设备类型"><option value="auto" data-i18n="optAuto">自动</option><option value="sms" data-i18n="optSms">短信</option><option value="voice" data-i18n="optVoice">语音</option></select><span class="auto" id="profile-status" data-i18n="profileDetecting">自动：识别中</span></div>
              <div class="page-state"><span class="live" data-i18n="liveHome">已连接设备主页面</span><span id="module-page-value">请选择功能</span></div>
              <section class="reboot-box" id="reboot-center" aria-live="polite" hidden>
                <div class="reboot-title" id="reboot-center-title"></div>
                <p class="reboot-text" id="reboot-center-names"></p>
                <p class="reboot-text" data-i18n="rebootCenterDesc">以下模块已调用真实 Submit；仅在你确认已手动保存重启后清除。</p>
                <div class="reboot-actions">
                  <button class="primary" id="reboot-center-locate" type="button" data-i18n="rebootLocate">定位保存 / 重启菜单</button>
                  <button class="secondary" id="reboot-center-done" type="button" data-i18n="rebootDone" data-i18n-title="rebootDoneTitle">我已手动保存重启</button>
                </div>
                <p class="reboot-storage-note" id="reboot-center-storage-note" data-i18n="rebootStorageNote" hidden></p>
              </section>
              <div class="d-search"><input id="module-search" type="search" data-i18n-ph="searchPh" placeholder="搜索功能…"></div>
              <div class="d-notice" id="fan-notice" hidden></div>
              <div class="module-list" id="module-list"></div>
              <div class="d-nomatch" id="module-nomatch" data-i18n="noMatch" hidden>没有匹配的功能</div>
              <p class="module-note" data-i18n="homeNote">悬停查看说明，点击进入功能；行尾 ＋ 固定到扇形。</p>
              <div class="d-set"><label class="d-switch"><input id="auto-guide" type="checkbox" checked><span class="sl"></span></label><span class="tx"><strong data-i18n="autoGuideLabel">自动弹出指导</strong><small data-i18n="autoGuideDesc">进入功能页时自动展开指导面板；关闭后点右下角圆形手动打开。</small></span></div>
              <div class="d-set"><label class="d-switch"><input id="spotlight-toggle" type="checkbox" checked><span class="sl"></span></label><span class="tx"><strong data-i18n="spotlightLabel">剧场打光</strong><small data-i18n="spotlightDesc">指导时压暗其余区域并给 Submit/Send 画危险圈；关闭后只保留高亮框和步骤徽标。</small></span></div>
            </section>
            <div class="footer" id="navigation-footer"><p class="privacy" data-i18n="privacy">仅本机处理</p><span><button class="link-button" id="diagnostics-export" type="button" data-i18n="diagnostics" data-i18n-title="diagnosticsTitle">导出诊断</button><button class="link-button" id="nav-reboot-guide" type="button" data-i18n="rebootGuide">保存 / 重启</button></span></div>
          </div>
        </section>
        <aside class="assistant-panel preview-panel" id="module-preview" aria-label="功能说明" hidden>
          <header class="ws-hdr" data-drag-handle="preview">
            <span class="ttl" data-i18n="modulePreviewTitle">功能说明</span>
            <span class="ws-hright"><span class="d-tag nav" id="preview-tag"></span><button class="hbtn" id="preview-close" type="button" data-i18n-title="closePreview" title="关闭功能说明">×</button></span>
          </header>
          <nav class="workspace-tabs" aria-label="功能说明与操作指导">
            <button type="button" data-workspace-tab="details" data-i18n="workspaceDetails" aria-pressed="true">功能说明</button>
            <button type="button" data-workspace-tab="guide" data-i18n="workspaceGuide" aria-pressed="false">操作指导</button>
          </nav>
          <div class="body" id="preview-body">
            <h2 class="preview-name" id="preview-name"></h2>
            <p class="preview-path" id="preview-path"></p>
            <p class="preview-desc" id="preview-desc"></p>
            <div class="preview-help" id="preview-help" hidden></div>
            <button class="primary" id="preview-open" type="button" data-i18n="previewOpen">进入功能</button>
            <p class="preview-hint" data-i18n="previewHint">悬停只查看说明，点击后才打开真实功能。</p>
            <div class="footer" id="preview-footer"><p class="privacy" data-i18n="privacy">仅本机处理</p></div>
          </div>
        </aside>
        <section class="assistant-panel guide-panel" id="guide-panel" aria-label="SKYLINE 页面助手" hidden>
          <header class="ws-hdr" data-drag-handle="guide">
            <span class="ttl" id="view-title">功能导航</span>
            <span class="sr-only" id="shell-subtitle">全局助手 · 顶层页面模式</span>
            <span class="ws-hright">
              <button class="hbtn cancel-guide" id="cancel-guide" type="button" data-i18n="cancelGuide" hidden>取消指导</button>
              <button class="hbtn move-toggle" id="guide-move" type="button" data-i18n="finishMove" hidden>完成</button>
              <span class="ws-lang"><a id="lang-zh" class="on" tabindex="0" role="button">中</a><i>|</i><a id="lang-en" tabindex="0" role="button">EN</a></span>
              <button class="hbtn" id="minimize" type="button" data-i18n-title="minimizeTitle" title="收起为圆形">－</button>
              <button class="hbtn" id="hide" type="button" data-i18n-title="hideTitle" title="关闭（点击扩展图标可重新打开）">×</button>
            </span>
          </header>
          <nav class="workspace-tabs" aria-label="功能说明与操作指导">
            <button type="button" data-workspace-tab="details" data-i18n="workspaceDetails" aria-pressed="false">功能说明</button>
            <button type="button" data-workspace-tab="guide" data-i18n="workspaceGuide" aria-pressed="true">操作指导</button>
          </nav>
          <div class="body" id="assistant-body">
            <section class="workspace" id="imei-workspace" hidden>
            <button class="link-button back-button" id="back-modules" type="button" data-i18n="backModules">← 功能列表</button>
            <div class="page-state"><span class="live" data-i18n="liveImei">已连接真实页面</span><span id="mode-value" data-i18n="reading">正在读取…</span></div>
            <div class="workflows">
              <button class="workflow-button" type="button" data-workflow="single" data-i18n="wfSingle">单个修改</button>
              <button class="workflow-button" type="button" data-workflow="batch" data-i18n="wfBatch">批量修改</button>
            </div>
            <nav class="steps" id="steps" aria-label="操作步骤"></nav>
            <section class="guide">
              <span id="step-count"></span><h2 id="step-title"></h2><p id="step-description"></p>
              <div class="guide-actions"><button class="link-button" id="locate" type="button" data-i18n="locate">定位本步</button><button class="link-button" id="next-step" type="button">下一步 →</button></div>
            </section>

            <form id="change-form">
              <h3 class="form-title" data-i18n="imeiFormTitle">修改 IMEI</h3>
              <div class="field-row">
                <label class="field"><span data-i18n="portLabel">端口</span><select id="port-select" data-operation required></select></label>
                <label class="field"><span data-i18n="slotLabel">槽位</span><select id="slot-select" data-operation required></select></label>
              </div>
              <div class="current"><span data-i18n="beforeLabel">原值：</span><strong id="current-value">—</strong></div>
              <label class="field"><span data-i18n="newImeiLabel">新 IMEI（14/15 位）</span><input id="imei-input" data-operation type="text" inputmode="numeric" autocomplete="off" maxlength="15" data-i18n-ph="imeiPh" placeholder="输入完整 IMEI" required></label>
              <button class="primary" id="preview-button" data-operation type="submit" data-i18n="previewBtn">预览</button>
            </form>

            <form id="batch-form" hidden>
              <h3 class="form-title" data-i18n="batchFormTitle">批量生成</h3>
              <div class="field-row three">
                <label class="field"><span data-i18n="startPortLabel">起始端口</span><select id="batch-start-port" data-operation></select></label>
                <label class="field"><span data-i18n="endPortLabel">结束端口</span><select id="batch-end-port" data-operation></select></label>
                <label class="field"><span data-i18n="perPortLabel">每端口</span><input id="batch-slot-count" data-operation type="number" min="1" step="1" value="32" required></label>
              </div>
              <div class="target-summary" id="batch-target">请选择范围</div>
              <label class="field"><span data-i18n="prefixLabel">IMEI 前 8 位</span><input id="batch-prefix" data-operation type="text" inputmode="numeric" autocomplete="off" maxlength="8" data-i18n-ph="prefixPh" placeholder="8 位数字" required></label>
              <label class="field"><span data-i18n="scopeLabel">处理方式</span>
                <select id="batch-scope" data-operation>
                  <option value="empty" data-i18n="scopeEmpty">仅填空白</option>
                  <option value="all" data-i18n="scopeAll">清空所选范围后重建</option>
                </select>
              </label>
              <button class="primary" id="batch-prepare" data-operation type="submit" data-i18n="batchPrepare">生成批量预览</button>
            </form>

            <section class="preview" id="preview" hidden>
              <div class="preview-title" data-i18n="previewTitle">核对变更</div>
              <div id="single-preview">
                <div class="change-line"><span data-i18n="pvTarget">目标</span><strong id="preview-target"></strong></div>
                <div class="change-line"><span data-i18n="pvBefore">原值</span><strong id="preview-before"></strong></div>
                <div class="change-line"><span data-i18n="pvAfter">新值</span><strong id="preview-after"></strong></div>
              </div>
              <div id="batch-preview" hidden><div class="change-line" id="batch-count"></div><div class="batch-list" id="batch-list"></div></div>
              <div class="auto-note" id="auto-note"></div>
              <button class="primary" id="execute-button" type="button">确认并修改</button>
              <button class="secondary" id="cancel-preview" type="button">取消预览</button>
            </section>
            </section>
            <section class="workspace" id="etms-workspace" hidden>
            <button class="link-button back-button" id="etms-back-modules" type="button" data-i18n="backModules">← 功能列表</button>
            <div class="page-state"><span class="live" data-i18n="liveEtms">已连接 ETMS 页面</span><span id="etms-current-value" data-i18n="reading">正在读取…</span></div>
            <nav class="steps" id="etms-steps" aria-label="ETMS 注册步骤"></nav>
            <section class="guide">
              <span id="etms-step-count"></span><h2 id="etms-step-title"></h2><p id="etms-step-description"></p>
              <div class="guide-actions"><button class="link-button" id="etms-locate" type="button" data-i18n="locate">定位本步</button><button class="link-button" id="etms-next-step" type="button">下一步 →</button></div>
            </section>
            <form id="etms-form">
              <h3 class="form-title" data-i18n="etmsFormTitle">ETMS 注册</h3>
              <div class="current" id="etms-current">当前：正在读取…</div>
              <details class="form-help" id="etms-help">
                <summary data-i18n="helpSummary">填写说明与隐私</summary>
                <div class="notice" data-i18n="etmsNotice">请直接在设备真实表单中选择 ETMS 类型，并填写服务器、端口、账号和密码；助手只读取非密码字段，密码只检查是否已填写。没有 ETMS 账号？请先在服务商处注册；助手不会打开外部注册链接。</div>
              </details>
              <button class="primary" id="etms-preview-button" data-etms-operation type="submit" data-i18n="readPreview">读取真实表单并预览</button>
            </form>
            <section class="preview" id="etms-preview" hidden>
              <div class="preview-title" data-i18n="etmsPreviewTitle">核对 ETMS 注册</div>
              <div class="change-line"><span data-i18n="pvType">类型</span><strong id="etms-preview-type"></strong></div>
              <div class="change-line"><span data-i18n="pvServer">服务器</span><strong id="etms-preview-server"></strong></div>
              <div class="change-line"><span data-i18n="pvPort">端口</span><strong id="etms-preview-port"></strong></div>
              <div class="change-line"><span data-i18n="pvAccount">账号</span><strong id="etms-preview-account"></strong></div>
              <div class="change-line"><span data-i18n="pvPassword">密码</span><strong id="etms-preview-password">已填写（不读取、不显示）</strong></div>
              <div class="auto-note" id="etms-auto-note"></div>
              <button class="primary" id="etms-execute-button" type="button">确认并提交</button>
              <button class="secondary" id="etms-cancel-preview" type="button" data-i18n="cancelPreview">取消预览</button>
            </section>
            </section>
            <section class="workspace" id="eims-workspace" hidden>
            <button class="link-button back-button" id="eims-back-modules" type="button" data-i18n="backModules">← 功能列表</button>
            <div class="page-state"><span class="live" data-i18n="liveEims">已连接 EIMS 页面</span><span id="eims-current-value" data-i18n="reading">正在读取…</span></div>
            <nav class="steps" id="eims-steps" aria-label="EIMS 注册步骤"></nav>
            <section class="guide">
              <span id="eims-step-count"></span><h2 id="eims-step-title"></h2><p id="eims-step-description"></p>
              <div class="guide-actions"><button class="link-button" id="eims-locate" type="button" data-i18n="locate">定位本步</button><button class="link-button" id="eims-next-step" type="button">下一步 →</button></div>
            </section>
            <form id="eims-form">
              <h3 class="form-title" data-i18n="eimsFormTitle">EIMS 注册</h3>
              <div class="current" id="eims-current">当前：正在读取…</div>
              <details class="form-help" id="eims-help">
                <summary data-i18n="helpSummary">填写说明与隐私</summary>
                <div class="notice" data-i18n="eimsNotice">请直接在设备真实表单中选择 EIMS 服务器类型，并填写服务器地址、UDP/TCP（如有）、用户名和密码；助手只读取非密码字段，密码只检查是否已填写。注册状态必须保存并重启设备后才会显示。</div>
              </details>
              <button class="primary" id="eims-preview-button" data-eims-operation type="submit" data-i18n="readPreview">读取真实表单并预览</button>
            </form>
            <section class="preview" id="eims-preview" hidden>
              <div class="preview-title" data-i18n="eimsPreviewTitle">核对 EIMS 注册</div>
              <div class="change-line"><span data-i18n="pvType">类型</span><strong id="eims-preview-type"></strong></div>
              <div class="change-line"><span data-i18n="pvServer">服务器</span><strong id="eims-preview-server"></strong></div>
              <div class="change-line" id="eims-preview-protocol-row"><span data-i18n="pvProtocol">UDP/TCP</span><strong id="eims-preview-protocol"></strong></div>
              <div class="change-line"><span data-i18n="pvUsername">用户名</span><strong id="eims-preview-username"></strong></div>
              <div class="change-line"><span data-i18n="pvPassword">密码</span><strong id="eims-preview-password">已填写（不读取、不显示）</strong></div>
              <div class="auto-note" id="eims-auto-note"></div>
              <button class="primary" id="eims-execute-button" type="button">确认并提交</button>
              <button class="secondary" id="eims-cancel-preview" type="button" data-i18n="cancelPreview">取消预览</button>
            </section>
            </section>
            <section class="workspace" id="sip-workspace" hidden>
            <button class="link-button back-button" id="sip-back-modules" type="button" data-i18n="backModules">← 功能列表</button>
            <div class="page-state"><span class="live" data-i18n="liveSip">已连接 SIP 页面</span><span id="sip-current-value" data-i18n="reading">正在读取…</span></div>
            <nav class="steps" id="sip-steps" aria-label="SIP 注册步骤"></nav>
            <section class="guide">
              <span id="sip-step-count"></span><h2 id="sip-step-title"></h2><p id="sip-step-description"></p>
              <div class="guide-actions"><button class="link-button" id="sip-locate" type="button" data-i18n="locate">定位本步</button><button class="link-button" id="sip-next-step" type="button">下一步 →</button></div>
            </section>
            <h3 class="form-title" data-i18n="sipFormTitle">SIP 注册（仅指导）</h3>
            <div class="current" id="sip-current">当前：正在读取…</div>
            <details class="form-help" id="sip-help">
              <summary data-i18n="helpSummary">填写说明与隐私</summary>
              <div class="notice" data-i18n="sipNotice"></div>
            </details>
            </section>
            <section class="workspace" id="sms-test-workspace" hidden>
            <button class="link-button back-button" id="sms-test-back-modules" type="button" data-i18n="backModules">← 功能列表</button>
            <div class="page-state"><span class="live" data-i18n="liveSmsTest">已连接短信发送页面</span><span id="sms-test-current-value" data-i18n="smsTestValue">仅指导 · 不代发</span></div>
            <nav class="steps" id="sms-test-steps" aria-label="测试短信步骤"></nav>
            <section class="guide">
              <span id="sms-test-step-count"></span><h2 id="sms-test-step-title"></h2><p id="sms-test-step-description"></p>
              <div class="guide-actions"><button class="link-button" id="sms-test-locate" type="button" data-i18n="locate">定位本步</button><button class="link-button" id="sms-test-next-step" type="button">下一步 →</button></div>
            </section>
            <h3 class="form-title" data-i18n="smsTestFormTitle">测试短信（仅指导，不代发）</h3>
            <div class="current" id="sms-test-current" data-i18n="smsTestNoForm">当前：未读取到真实 Send SMS 区块</div>
            <details class="form-help" id="sms-test-help">
              <summary data-i18n="helpSummary">填写说明与隐私</summary>
              <div class="notice" data-i18n="smsTestNotice"></div>
            </details>
            </section>
            <section class="workspace" id="smpp-workspace" hidden>
            <button class="link-button back-button" id="smpp-back-modules" type="button" data-i18n="backModules">← 功能列表</button>
            <div class="page-state"><span class="live" data-i18n="liveSmpp">已连接 SMPP 设置页面</span><span id="smpp-current-value" data-i18n="smppValue">仅指导 · 不代配置</span></div>
            <nav class="steps" id="smpp-steps" aria-label="SMPP 设置步骤"></nav>
            <section class="guide">
              <span id="smpp-step-count"></span><h2 id="smpp-step-title"></h2><p id="smpp-step-description"></p>
              <div class="guide-actions"><button class="link-button" id="smpp-locate" type="button" data-i18n="locate">定位本步</button><button class="link-button" id="smpp-next-step" type="button">下一步 →</button></div>
            </section>
            <h3 class="form-title" data-i18n="smppFormTitle">SMPP 设置（仅指导，不代配置）</h3>
            <div class="current" id="smpp-current" data-i18n="smppNoForm">当前：未读取到真实 SMPP 设置表单</div>
            <details class="form-help" id="smpp-help">
              <summary data-i18n="helpSummary">填写说明与隐私</summary>
              <div class="notice" data-i18n="smppNotice"></div>
            </details>
            </section>
            <section class="workspace" id="docs-workspace" hidden>
            <button class="link-button back-button" id="docs-back-modules" type="button" data-i18n="backModules">← 功能列表</button>
            <div class="d-search"><input id="docs-search" type="search" data-i18n-ph="docsSearchPh" placeholder="搜索手册全文…"></div>
            <div id="docs-content"></div>
            </section>
            <section class="reboot-box" id="reboot-card" aria-live="polite" hidden>
              <div class="reboot-title" data-i18n="rebootCardTitle">建议保存并重启</div>
              <p class="reboot-text" id="reboot-card-text"></p>
              <p class="reboot-text" id="reboot-card-eims" data-i18n="rebootCardEims" hidden></p>
              <div class="reboot-actions">
                <button class="primary" id="reboot-card-locate" type="button" data-i18n="rebootLocate">定位保存 / 重启菜单</button>
                <button class="secondary" id="reboot-card-later" type="button" data-i18n="rebootLater">稍后处理</button>
                <button class="secondary" id="reboot-card-done" type="button" data-i18n="rebootDone" data-i18n-title="rebootDoneTitle">我已手动保存重启</button>
              </div>
              <p class="reboot-storage-note" id="reboot-card-storage-note" data-i18n="rebootStorageNote" hidden></p>
            </section>
            <div class="result" id="result" role="status" aria-live="polite" hidden></div>
            <div class="footer" id="guide-footer"><p class="privacy" data-i18n="privacy">仅本机处理</p><span><button class="link-button" id="guide-diagnostics-export" type="button" data-i18n="diagnostics" data-i18n-title="diagnosticsTitle">导出诊断</button><button class="link-button" id="reboot-guide" type="button" data-i18n="rebootGuide">保存 / 重启</button></span></div>
          </div>
        </section>
        </div>
        <button class="drawer-handle" id="drawer-handle" type="button" data-i18n="drawerHandle" hidden>功能导航</button>
        <div class="fan-card" id="fan-card" hidden>
          <div class="fc-hdr" id="fc-name"></div>
          <div class="fc-body"><p class="fc-desc" id="fc-desc"></p><span class="fc-cap" id="fc-cap"></span></div>
        </div>
        <div class="fab-zone" id="fab-zone">
          <button class="fab" id="fab" type="button" aria-label="打开助手功能扇形"><span id="fab-label">SKYLINE</span><span class="active-dot"></span><span class="reboot-mark" id="reboot-mark" aria-hidden="true"></span></button>
        </div>`;

      (document.body || document.documentElement).appendChild(this.host);
      this.wsElement = this.shadow.getElementById('ws');
      this.navigationPanel = this.shadow.getElementById('navigation-panel');
      this.navigationBody = this.shadow.getElementById('navigation-body');
      this.navigationFooter = this.shadow.getElementById('navigation-footer');
      this.guidePanel = this.shadow.getElementById('guide-panel');
      this.guideFooter = this.shadow.getElementById('guide-footer');
      this.previewPanel = this.shadow.getElementById('module-preview');
      this.previewBody = this.shadow.getElementById('preview-body');
      this.previewFooter = this.shadow.getElementById('preview-footer');
      this.drawerHandle = this.shadow.getElementById('drawer-handle');
      this.navMoveButton = this.shadow.getElementById('nav-move');
      this.guideMoveButton = this.shadow.getElementById('guide-move');
      this.resetPositionsButton = this.shadow.getElementById('reset-positions');
      this.panelElements = {
        navigation: this.navigationPanel,
        preview: this.previewPanel,
        guide: this.guidePanel
      };
      this.dragHandles = {};
      this.shadow.querySelectorAll('[data-drag-handle]').forEach((handle) => {
        this.dragHandles[handle.dataset.dragHandle] = handle;
      });
      this.fabZone = this.shadow.getElementById('fab-zone');
      this.fab = this.shadow.getElementById('fab');
      this.fabLabel = this.shadow.getElementById('fab-label');
      this.fanCard = this.shadow.getElementById('fan-card');
      this.body = this.shadow.getElementById('assistant-body');
      this.portSelect = this.shadow.getElementById('port-select');
      this.slotSelect = this.shadow.getElementById('slot-select');
      this.imeiInput = this.shadow.getElementById('imei-input');
      this.batchStartPort = this.shadow.getElementById('batch-start-port');
      this.batchEndPort = this.shadow.getElementById('batch-end-port');
      this.batchSlotCount = this.shadow.getElementById('batch-slot-count');
      this.batchPrefix = this.shadow.getElementById('batch-prefix');
      this.batchScope = this.shadow.getElementById('batch-scope');
      this.previewButton = this.shadow.getElementById('preview-button');
      this.batchPrepareButton = this.shadow.getElementById('batch-prepare');
      this.executeButton = this.shadow.getElementById('execute-button');
      this.previewSection = this.shadow.getElementById('preview');
      this.resultElement = this.shadow.getElementById('result');
      this.moduleHome = this.shadow.getElementById('module-home');
      this.imeiWorkspace = this.shadow.getElementById('imei-workspace');
      this.etmsWorkspace = this.shadow.getElementById('etms-workspace');
      this.etmsPreviewButton = this.shadow.getElementById('etms-preview-button');
      this.etmsPreviewSection = this.shadow.getElementById('etms-preview');
      this.etmsExecuteButton = this.shadow.getElementById('etms-execute-button');
      this.eimsWorkspace = this.shadow.getElementById('eims-workspace');
      this.sipWorkspace = this.shadow.getElementById('sip-workspace');
      this.smsTestWorkspace = this.shadow.getElementById('sms-test-workspace');
      this.smppWorkspace = this.shadow.getElementById('smpp-workspace');
      this.docsWorkspace = this.shadow.getElementById('docs-workspace');
      this.docsSearch = this.shadow.getElementById('docs-search');
      this.docsContent = this.shadow.getElementById('docs-content');
      this.docsQuery = '';
      this.eimsPreviewButton = this.shadow.getElementById('eims-preview-button');
      this.eimsPreviewSection = this.shadow.getElementById('eims-preview');
      this.eimsExecuteButton = this.shadow.getElementById('eims-execute-button');
      this.moduleList = this.shadow.getElementById('module-list');
      this.moduleSearch = this.shadow.getElementById('module-search');
      this.profilePreference = this.shadow.getElementById('profile-preference');
      this.autoGuideToggle = this.shadow.getElementById('auto-guide');
      this.spotlightToggle = this.shadow.getElementById('spotlight-toggle');

      this.shadow.getElementById('minimize').addEventListener('click', () => this.setWsVisible(false));
      this.shadow.getElementById('nav-minimize').addEventListener('click', () => this.setWsVisible(false));
      this.shadow.getElementById('hide').addEventListener('click', () => this.toggle(false));
      this.shadow.getElementById('nav-hide').addEventListener('click', () => this.toggle(false));
      this.shadow.getElementById('lang-zh').addEventListener('click', () => this.setLangPref('zh'));
      this.shadow.getElementById('lang-en').addEventListener('click', () => this.setLangPref('en'));
      this.shadow.getElementById('nav-lang-zh').addEventListener('click', () => this.setLangPref('zh'));
      this.shadow.getElementById('nav-lang-en').addEventListener('click', () => this.setLangPref('en'));
      this.shadow.querySelectorAll('.ws-lang a').forEach((link) => {
        link.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          link.click();
        });
      });
      this.shadow.querySelectorAll('[data-layout-choice]').forEach((button) => {
        button.addEventListener('click', () => this.setLayoutPref(button.dataset.layoutChoice));
      });
      this.navMoveButton.addEventListener('click', () => this.setMoveMode(!this.moveMode));
      this.guideMoveButton.addEventListener('click', () => this.setMoveMode(false));
      this.resetPositionsButton.addEventListener('click', () => this.resetPanelPositions());
      Object.entries(this.dragHandles).forEach(([id, handle]) => {
        handle.addEventListener('pointerdown', (event) => this.startPanelDrag(id, event));
        handle.addEventListener('pointermove', (event) => this.movePanelDrag(id, event));
        handle.addEventListener('pointerup', (event) => this.finishPanelDrag(id, event));
        handle.addEventListener('pointercancel', (event) => this.finishPanelDrag(id, event));
        handle.addEventListener('keydown', (event) => this.movePanelWithKeyboard(id, event));
      });
      this.drawerHandle.addEventListener('click', () => {
        this.navForceOpen = true;
        this.syncLayout();
      });
      this.shadow.querySelectorAll('[data-workspace-tab]').forEach((button) => {
        button.addEventListener('click', () => this.showWorkspaceTab(button.dataset.workspaceTab));
      });
      this.shadow.getElementById('preview-close').addEventListener('click', () => this.closeModulePreview());
      this.previewPanel.addEventListener('mouseenter', () => this.cancelPreviewHide());
      this.previewPanel.addEventListener('mouseleave', () => this.schedulePreviewHide());
      this.previewPanel.addEventListener('focusout', (event) => {
        if (!this.previewPanel.contains(event.relatedTarget)) this.schedulePreviewHide(0);
      });
      this.shadow.getElementById('preview-open').addEventListener('click', () => this.openPreviewTarget());
      this.fab.addEventListener('click', () => {
        if (this.fabZone.classList.contains('open')) this.closeFan();
        else this.openFan();
      });
      this.moduleSearch.addEventListener('input', () => this.applyModuleFilter());
      this.moduleSearch.addEventListener('keydown', (event) => {
        const first = this.moduleList.querySelector('.d-row:not([style*="display: none"]) .d-open');
        if ((event.key === 'ArrowDown' || event.key === 'Enter') && first) {
          event.preventDefault();
          if (event.key === 'Enter') first.click();
          else first.focus();
        } else if (event.key === 'Escape' && this.moduleSearch.value) {
          this.moduleSearch.value = '';
          this.applyModuleFilter();
        }
      });
      this.shadow.getElementById('locate').addEventListener('click', () => this.emit('onStep', this.step));
      this.shadow.getElementById('next-step').addEventListener('click', () => this.emit('onStep', Math.min(this.T().workflows[this.workflow].length, this.step + 1)));
      this.shadow.getElementById('reboot-guide').addEventListener('click', () => this.emit('onRebootGuide'));
      this.shadow.getElementById('diagnostics-export').addEventListener('click', () => this.emit('onDiagnosticsExport'));
      this.shadow.getElementById('guide-diagnostics-export').addEventListener('click', () => this.emit('onDiagnosticsExport'));
      this.shadow.getElementById('nav-reboot-guide').addEventListener('click', () => this.emit('onRebootGuide'));
      this.shadow.getElementById('reboot-card-locate').addEventListener('click', () => {
        if (this.viewName === 'eims-settings') this.emit('onEimsStep', 5);
        else this.emit('onRebootGuide');
      });
      this.shadow.getElementById('reboot-center-locate').addEventListener('click', () => this.emit('onRebootGuide'));
      this.shadow.getElementById('reboot-card-later').addEventListener('click', () => {
        if (REBOOT_REMINDER_MODULES.includes(this.viewName)) this.dismissedRebootCards.add(this.viewName);
        this.renderRebootReminders();
      });
      this.shadow.getElementById('reboot-card-done').addEventListener('click', () => this.clearRebootReminders());
      this.shadow.getElementById('reboot-center-done').addEventListener('click', () => this.clearRebootReminders());
      this.shadow.getElementById('back-modules').addEventListener('click', () => this.emit('onBackModules'));
      this.shadow.getElementById('etms-back-modules').addEventListener('click', () => this.emit('onBackModules'));
      this.shadow.getElementById('etms-locate').addEventListener('click', () => this.emit('onEtmsStep', this.etmsStep));
      this.shadow.getElementById('etms-next-step').addEventListener('click', () => this.emit('onEtmsStep', Math.min(this.T().etmsSteps.length, this.etmsStep + 1)));
      this.shadow.getElementById('eims-back-modules').addEventListener('click', () => this.emit('onBackModules'));
      this.shadow.getElementById('docs-back-modules').addEventListener('click', () => this.emit('onBackModules'));
      this.docsSearch.addEventListener('input', () => {
        this.docsQuery = this.docsSearch.value || '';
        this.renderDocs();
      });
      this.shadow.getElementById('eims-locate').addEventListener('click', () => this.emit('onEimsStep', this.eimsStep));
      this.shadow.getElementById('eims-next-step').addEventListener('click', () => this.emit('onEimsStep', Math.min(this.T().eimsSteps.length, this.eimsStep + 1)));
      this.shadow.getElementById('sip-back-modules').addEventListener('click', () => this.emit('onBackModules'));
      this.shadow.getElementById('sip-locate').addEventListener('click', () => this.emit('onSipStep', this.sipStep));
      this.shadow.getElementById('sip-next-step').addEventListener('click', () => this.emit('onSipStep', Math.min(this.currentSipSteps().length, this.sipStep + 1)));
      this.shadow.getElementById('sms-test-back-modules').addEventListener('click', () => this.emit('onBackModules'));
      this.shadow.getElementById('sms-test-locate').addEventListener('click', () => this.emit('onSmsTestStep', this.smsTestStep));
      this.shadow.getElementById('sms-test-next-step').addEventListener('click', () => this.emit('onSmsTestStep', Math.min(this.currentSmsTestSteps().length, this.smsTestStep + 1)));
      this.shadow.getElementById('smpp-back-modules').addEventListener('click', () => this.emit('onBackModules'));
      this.shadow.getElementById('smpp-locate').addEventListener('click', () => this.emit('onSmppStep', this.smppStep));
      this.shadow.getElementById('smpp-next-step').addEventListener('click', () => this.emit('onSmppStep', Math.min(this.currentSmppSteps().length, this.smppStep + 1)));
      this.profilePreference.addEventListener('change', () => this.emit('onProfileChange', this.profilePreference.value));
      this.autoGuideToggle.addEventListener('change', () => this.setAutoGuidePref(this.autoGuideToggle.checked));
      this.spotlightToggle.addEventListener('change', () => this.setSpotlightPref(this.spotlightToggle.checked));
      this.shadow.getElementById('cancel-guide').addEventListener('click', () => this.cancelGuide());
      this.moduleList.addEventListener('click', (event) => {
        const pin = event.target.closest('[data-pin]');
        if (pin) {
          event.stopPropagation();
          this.togglePin(pin.dataset.pin);
          return;
        }
        const row = event.target.closest('[data-module-id]');
        if (row) this.openFromUi(row.dataset.moduleId);
      });
      this.moduleList.addEventListener('mouseover', (event) => {
        const row = event.target.closest('[data-module-id]');
        if (!row || row.contains(event.relatedTarget)) return;
        this.previewModule(row.dataset.moduleId);
      });
      this.moduleList.addEventListener('focusin', (event) => {
        const row = event.target.closest('[data-module-id]');
        if (row) this.previewModule(row.dataset.moduleId);
      });
      this.moduleList.addEventListener('mouseleave', () => this.schedulePreviewHide());
      this.moduleList.addEventListener('focusout', (event) => {
        if (!this.moduleList.contains(event.relatedTarget)) this.schedulePreviewHide(0);
      });
      this.moduleList.addEventListener('keydown', (event) => {
        const current = event.target.closest('.d-open');
        if (!current || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const buttons = [...this.moduleList.querySelectorAll('.d-row:not([style*="display: none"]) .d-open')];
        const index = buttons.indexOf(current);
        if (index < 0 || !buttons.length) return;
        let next = index;
        if (event.key === 'ArrowDown') next = Math.min(buttons.length - 1, index + 1);
        if (event.key === 'ArrowUp') next = Math.max(0, index - 1);
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = buttons.length - 1;
        if (next !== index) {
          event.preventDefault();
          buttons[next].focus();
        }
      });
      this.shadow.querySelectorAll('[data-workflow]').forEach((button) => {
        button.addEventListener('click', () => this.emit('onWorkflowChange', button.dataset.workflow));
      });
      this.portSelect.addEventListener('change', () => {
        this.renderSlots();
        this.clearPreview();
        this.emit('onTargetChange', this.getSelection());
      });
      this.slotSelect.addEventListener('change', () => {
        this.updateCurrentValue();
        this.clearPreview();
        this.emit('onTargetChange', this.getSelection());
      });
      this.imeiInput.addEventListener('input', () => this.clearPreview());
      this.batchPrefix.addEventListener('input', () => this.clearPreview());
      this.batchScope.addEventListener('change', () => this.clearPreview());
      this.batchStartPort.addEventListener('change', () => {
        if (Number(this.batchStartPort.value) > Number(this.batchEndPort.value)) this.batchEndPort.value = this.batchStartPort.value;
        this.clearPreview();
        this.updateBatchTargetSummary();
      });
      this.batchEndPort.addEventListener('change', () => {
        if (Number(this.batchEndPort.value) < Number(this.batchStartPort.value)) this.batchStartPort.value = this.batchEndPort.value;
        this.clearPreview();
        this.updateBatchTargetSummary();
      });
      this.batchSlotCount.addEventListener('input', () => {
        this.clearPreview();
        this.updateBatchTargetSummary();
      });
      this.shadow.getElementById('change-form').addEventListener('submit', (event) => {
        event.preventDefault();
        if (!this.busy) this.emit('onPreview', this.getSelection());
      });
      this.shadow.getElementById('batch-form').addEventListener('submit', (event) => {
        event.preventDefault();
        if (!this.busy) this.emit('onBatchPrepare', this.getBatchSelection());
      });
      this.shadow.getElementById('etms-form').addEventListener('submit', (event) => {
        event.preventDefault();
        if (!this.busy) this.emit('onEtmsPreview');
      });
      this.etmsExecuteButton.addEventListener('click', () => {
        if (!this.busy && this.etmsPlan) this.emit('onEtmsExecute', this.etmsPlan);
      });
      this.shadow.getElementById('etms-cancel-preview').addEventListener('click', () => {
        if (this.busy || !this.etmsPlan) return;
        if (this.etmsPlan.attempted) {
          this.setResult('unconfirmed', this.T().resultAttemptedReg);
          return;
        }
        this.emit('onEtmsCancel', this.etmsPlan);
      });
      this.shadow.getElementById('eims-form').addEventListener('submit', (event) => {
        event.preventDefault();
        if (!this.busy) this.emit('onEimsPreview');
      });
      this.eimsExecuteButton.addEventListener('click', () => {
        if (!this.busy && this.eimsPlan) this.emit('onEimsExecute', this.eimsPlan);
      });
      this.shadow.getElementById('eims-cancel-preview').addEventListener('click', () => {
        if (this.busy || !this.eimsPlan) return;
        if (this.eimsPlan.attempted) {
          this.setResult('unconfirmed', this.T().resultAttemptedReg);
          return;
        }
        this.emit('onEimsCancel', this.eimsPlan);
      });
      this.executeButton.addEventListener('click', () => {
        if (!this.busy && this.plan) this.emit('onExecute', this.plan);
      });
      this.shadow.getElementById('cancel-preview').addEventListener('click', () => {
        if (this.busy || !this.plan) return;
        if (this.plan.attempted) {
          this.setResult('unconfirmed', this.T().resultAttemptedImei);
          return;
        }
        if (this.plan.kind === 'batch') this.emit('onBatchCancel', this.plan);
        else this.clearPreview();
      });
      this._onKeydown = (event) => {
        if (event.key !== 'Escape') return;
        this.closeFan();
        if (this.moveMode) this.setMoveMode(false);
      };
      this._onDocumentClick = (event) => {
        if (event.target !== this.host) this.hidePreview();
        if (this.fabZone.classList.contains('open') && event.target !== this.host) this.closeFan();
      };
      this._onResize = () => {
        this.navForceOpen = false;
        if (!this.canUseCustomPositions()) this.moveMode = false;
        this.syncLayout();
        clearTimeout(this._positionResizeTimer);
        this._positionResizeTimer = setTimeout(() => this.saveUiPrefs(), 180);
      };
      document.addEventListener('keydown', this._onKeydown);
      document.addEventListener('click', this._onDocumentClick);
      window.addEventListener('resize', this._onResize);

      this.applyLang();
      this.setWorkflow('single');
      this.setShell(false);
      this.loadUiPrefs();
      this.loadRebootReminders();
    }

    emit(name, value) {
      if (typeof this.callbacks[name] === 'function') this.callbacks[name](value);
    }

    docsApi() {
      return typeof root.SkylineDocs === 'object' && root.SkylineDocs ? root.SkylineDocs : null;
    }

    /* 文档中心仍不触碰设备。普通模块点击后，固定对象与临时悬停分离：
       仅导航功能直接固定说明；指导功能在真实页面附加后进入指导标签。 */
    openFromUi(id) {
      this.cancelPreviewHide();
      if (id === DOC_CENTER_ID) {
        this.previewVisible = false;
        this.previewTemporary = false;
        this.showDocs();
        return;
      }
      const module = this.modules.find((item) => item.id === id);
      this.fixedModuleId = id;
      this.previewModuleId = id;
      this.previewTemporary = false;
      if (module && module.capability === 'navigation') {
        this.workspaceTab = 'details';
        this.guideVisible = false;
        this.previewVisible = true;
        this.renderPreview();
        this.setWsVisible(true);
      } else {
        this.workspaceTab = 'guide';
        this.previewVisible = false;
        this.guideVisible = false;
        this.syncLayout();
      }
      this.emit('onModuleOpen', id);
    }

    isGuidedView(id) {
      return ['imei', 'etms-registration', 'eims-settings', 'sip-registration', 'sms-test', 'smpp-settings'].includes(id);
    }

    openPreviewTarget() {
      const id = this.previewModuleId;
      if (!id) return;
      if (id === this.viewName && this.isGuidedView(id)) {
        this.showWorkspaceTab('guide');
        return;
      }
      this.openFromUi(id);
    }

    showWorkspaceTab(tab) {
      if (tab === 'guide') {
        if (!this.isGuidedView(this.viewName)) return;
        this.workspaceTab = 'guide';
        this.previewVisible = false;
        this.previewTemporary = false;
        this.guideVisible = true;
      } else {
        if (!this.fixedModuleId && this.isGuidedView(this.viewName)) this.fixedModuleId = this.viewName;
        if (!this.fixedModuleId) return;
        this.workspaceTab = 'details';
        this.guideVisible = false;
        this.previewVisible = true;
        this.previewTemporary = false;
        this.previewModuleId = this.fixedModuleId;
        this.renderPreview();
      }
      this.refreshModuleRows();
      this.setWsVisible(true);
    }

    closeModulePreview() {
      // 指导模块的说明关闭后回到指导标签；仅导航/临时说明则直接关闭并取消固定。
      if (this.isGuidedView(this.viewName)) {
        this.showWorkspaceTab('guide');
        return;
      }
      this.fixedModuleId = null;
      this.previewModuleId = null;
      this.previewTemporary = false;
      this.previewVisible = false;
      this.refreshModuleRows();
      this.syncLayout();
    }

    /* 主动离开文档视图（返回功能列表 / 主动模块导航）时由 controller 调用：
       仅重置视图标记，后续 show* 按正常逻辑切换。被动页面同步不调用它——
       show* 在 docs 视图下默认只更新状态、不切换视图，避免 500ms 同步打断阅读。 */
    leaveDocs() {
      if (this.viewName === DOC_CENTER_ID) this.viewName = 'home';
    }

    T() {
      return I18N[this.lang] || I18N.zh;
    }

    detectPageLang() {
      try {
        return /_en\.html?$/i.test(location.pathname) ? 'en' : 'zh';
      } catch (error) {
        return 'zh';
      }
    }

    sanitizePanelPositions(value) {
      const positions = {};
      if (!value || typeof value !== 'object' || Array.isArray(value)) return positions;
      for (const id of Object.keys(this.panelElements)) {
        const position = value[id];
        if (!position || typeof position !== 'object' || !Number.isFinite(position.x) || !Number.isFinite(position.y)) continue;
        positions[id] = {
          x: Math.min(10000, Math.max(0, Math.round(position.x))),
          y: Math.min(10000, Math.max(0, Math.round(position.y)))
        };
      }
      return positions;
    }

    /* 界面偏好：默认立即生效（固定 4 项 + 跟随页面语言），异步读取已保存值；
       读取失败（如无代理环境）时保持默认，不影响任何业务功能。 */
    loadUiPrefs() {
      this.uiStorage('get').then((value) => {
        if (!value || typeof value !== 'object') return;
        if (Array.isArray(value.pinned)) {
          this.uiPrefs.pinned = [...new Set(value.pinned.filter((id) => typeof id === 'string'))].slice(0, FAN_MAX);
        }
        if (value.lang === 'auto' || value.lang === 'zh' || value.lang === 'en') {
          this.uiPrefs.lang = value.lang;
        }
        if (typeof value.autoGuide === 'boolean') this.uiPrefs.autoGuide = value.autoGuide;
        if (typeof value.spotlight === 'boolean') this.uiPrefs.spotlight = value.spotlight;
        if (value.layout === 'drawer' || value.layout === 'inspector') this.uiPrefs.layout = value.layout;
        this.uiPrefs.panelPositions = this.sanitizePanelPositions(value.panelPositions);
        // 说明/指导已合并为标签视图，共用 guide 坐标；旧 preview 坐标只读迁移后丢弃。
        delete this.uiPrefs.panelPositions.preview;
        this.autoGuideToggle.checked = this.uiPrefs.autoGuide !== false;
        this.spotlightToggle.checked = this.uiPrefs.spotlight !== false;
        this.emit('onSpotlightChange');
        const nextLang = this.uiPrefs.lang === 'auto' ? this.detectPageLang() : this.uiPrefs.lang;
        if (nextLang !== this.lang) {
          this.lang = nextLang;
          this.applyLang();
        }
        this.renderFan();
        this.refreshPinButtons();
        this.syncLayout();
        // 同时完成旧固定字段迁移和窗口缩小后的坐标回收。
        this.saveUiPrefs();
      }).catch(() => {});
    }

    saveUiPrefs() {
      this.uiStorage('set', {
        pinned: [...this.uiPrefs.pinned],
        lang: this.uiPrefs.lang,
        autoGuide: this.uiPrefs.autoGuide !== false,
        spotlight: this.uiPrefs.spotlight !== false,
        layout: this.uiPrefs.layout,
        panelPositions: this.sanitizePanelPositions(this.uiPrefs.panelPositions)
      }).catch(() => {});
    }

    uiStorage(action, value) {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        return Promise.reject(new Error('界面偏好代理不可用。'));
      }
      return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: `skyline.ui.${action}`, key: UI_PREFS_KEY, value }, (response) => {
          const error = chrome.runtime.lastError;
          if (error) reject(new Error(error.message));
          else if (!response || !response.ok) reject(new Error((response && response.error) || '界面偏好读写失败。'));
          else resolve(response.value);
        });
      });
    }

    /* 待保存重启提醒：只保存当前设备来源下的白名单模块 id。
       “稍后处理”只影响本页卡片；只有明确的“我已手动保存重启”才调用 clear。
       初始化读取若晚于用户操作返回，修订号会阻止旧响应覆盖新状态。 */
    sanitizeRebootReminders(value) {
      if (!Array.isArray(value)) return [];
      return [...new Set(value.filter((id) => REBOOT_REMINDER_MODULES.includes(id)))];
    }

    rebootStorage(action, value) {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        return Promise.reject(new Error('保存重启提醒代理不可用。'));
      }
      return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: `skyline.reboot.${action}`, key: REBOOT_REMINDER_KEY, value }, (response) => {
          const error = chrome.runtime.lastError;
          if (error) reject(new Error(error.message));
          else if (!response || !response.ok) reject(new Error((response && response.error) || '保存重启提醒读写失败。'));
          else resolve(response.value);
        });
      });
    }

    queueRebootStorage(action, value) {
      const operation = this.rebootQueue.then(() => this.rebootStorage(action, value));
      this.rebootQueue = operation.catch(() => {});
      return operation;
    }

    loadRebootReminders() {
      const revision = this.rebootRevision;
      return this.rebootStorage('get').then((value) => {
        if (revision !== this.rebootRevision) return;
        this.rebootReminderModules = this.sanitizeRebootReminders(value);
        this.rebootStorageFailed = false;
        this.renderRebootReminders();
      }).catch(() => {});
    }

    markSubmittedForReboot(moduleId) {
      if (!REBOOT_REMINDER_MODULES.includes(moduleId)) return Promise.resolve();
      const revision = ++this.rebootRevision;
      this.dismissedRebootCards.delete(moduleId);
      this.rebootReminderModules = this.sanitizeRebootReminders([...this.rebootReminderModules, moduleId]);
      this.rebootStorageFailed = false;
      this.renderRebootReminders();
      return this.queueRebootStorage('add', moduleId).then((value) => {
        if (revision !== this.rebootRevision) return;
        this.rebootReminderModules = this.sanitizeRebootReminders(value);
        this.rebootStorageFailed = false;
        this.renderRebootReminders();
      }).catch(() => {
        if (revision !== this.rebootRevision) return;
        // 保留当前页面的内存提醒，但不暗示已经写入后台；不影响提交或回读。
        this.rebootStorageFailed = true;
        this.renderRebootReminders();
      });
    }

    clearRebootReminders() {
      const revision = ++this.rebootRevision;
      return this.queueRebootStorage('clear').then((value) => {
        if (revision !== this.rebootRevision) return;
        this.rebootReminderModules = this.sanitizeRebootReminders(value);
        this.dismissedRebootCards.clear();
        this.rebootStorageFailed = false;
        this.renderRebootReminders();
      }).catch(() => {
        if (revision !== this.rebootRevision) return;
        // 清除未获后台确认时保留提醒，避免刷新后重新出现造成误导。
        this.rebootStorageFailed = true;
        this.renderRebootReminders();
      });
    }

    renderRebootReminders() {
      const T = this.T();
      const modules = this.sanitizeRebootReminders(this.rebootReminderModules);
      this.rebootReminderModules = modules;
      const count = modules.length;
      const currentId = REBOOT_REMINDER_MODULES.includes(this.viewName) ? this.viewName : null;
      const showCard = Boolean(currentId && modules.includes(currentId) && !this.dismissedRebootCards.has(currentId));

      const card = this.shadow.getElementById('reboot-card');
      writeHidden(card, !showCard);
      writeText(this.shadow.getElementById('reboot-card-text'), currentId ? T.rebootCardText(this.moduleNameById(currentId)) : '');
      writeHidden(this.shadow.getElementById('reboot-card-eims'), currentId !== 'eims-settings');
      writeHidden(this.shadow.getElementById('reboot-card-storage-note'), !showCard || !this.rebootStorageFailed);

      writeHidden(this.shadow.getElementById('reboot-center'), count === 0);
      writeText(this.shadow.getElementById('reboot-center-title'), T.rebootCenterTitle(count));
      writeText(this.shadow.getElementById('reboot-center-names'), modules.map((id) => this.moduleNameById(id)).join(this.lang === 'zh' ? '、' : ', '));
      writeHidden(this.shadow.getElementById('reboot-center-storage-note'), count === 0 || !this.rebootStorageFailed);

      this.fabZone.classList.toggle('has-reboot', count > 0);
      writeText(this.shadow.getElementById('reboot-mark'), count ? String(count) : '');
      writeAttribute(this.fab, 'aria-label', `${T.fabAria}${count ? T.fabRebootAria(count) : ''}`);
    }

    setLangPref(lang) {
      if (lang !== 'auto' && lang !== 'zh' && lang !== 'en') return;
      this.uiPrefs.lang = lang;
      const nextLang = lang === 'auto' ? this.detectPageLang() : lang;
      this.saveUiPrefs();
      if (nextLang !== this.lang) {
        this.lang = nextLang;
        this.applyLang();
      }
    }

    setAutoGuidePref(on) {
      this.uiPrefs.autoGuide = Boolean(on);
      this.saveUiPrefs();
    }

    setSpotlightPref(on) {
      this.uiPrefs.spotlight = Boolean(on);
      this.saveUiPrefs();
      this.emit('onSpotlightChange');
    }

    isSpotlightEnabled() {
      return this.uiPrefs.spotlight !== false;
    }

    cancelGuide() {
      this.guideVisible = false;
      this.workspaceTab = 'details';
      this.setWsVisible(false);
    }

    setLayoutPref(layout) {
      if (layout !== 'drawer' && layout !== 'inspector') return;
      if (this.uiPrefs.layout === layout) return;
      this.uiPrefs.layout = layout;
      this.navForceOpen = false;
      this.hidePreview();
      this.saveUiPrefs();
      this.syncLayout();
    }

    canUseCustomPositions() {
      return window.innerWidth > 900;
    }

    canDockNavigation() {
      return this.isMainPage && this.uiPrefs.layout === 'drawer' && this.canUseCustomPositions();
    }

    setMoveMode(on) {
      const next = Boolean(on) && this.canUseCustomPositions();
      if (!next && this.activeDrag) this.finishActiveDrag();
      this.moveMode = next;
      this.closeFan();
      this.syncLayout();
    }

    resetPanelPositions() {
      this.uiPrefs.panelPositions = {};
      Object.values(this.panelElements).forEach((panel) => { panel.style.zIndex = ''; });
      this.saveUiPrefs();
      this.syncLayout();
      this.showFanNotice(this.T().positionsReset);
    }

    clampPanelPosition(id, x, y) {
      const panel = this.panelElements[id];
      const fallbackWidth = id === 'guide' ? 340 : (id === 'preview' ? 320 : 280);
      const width = panel.offsetWidth || fallbackWidth;
      const maxX = Math.max(8, window.innerWidth - width - 8);
      const maxY = Math.max(8, window.innerHeight - 48);
      return {
        x: Math.round(Math.min(maxX, Math.max(8, x))),
        y: Math.round(Math.min(maxY, Math.max(8, y)))
      };
    }

    applyPanelPosition(id) {
      const panel = this.panelElements[id];
      const preferenceId = id === 'preview' ? 'guide' : id;
      const saved = this.uiPrefs.panelPositions[preferenceId];
      if (!this.canUseCustomPositions() || !saved) {
        panel.style.left = '';
        panel.style.top = '';
        panel.style.right = '';
        panel.style.bottom = '';
        return;
      }
      const position = this.clampPanelPosition(id, saved.x, saved.y);
      this.uiPrefs.panelPositions[preferenceId] = position;
      panel.style.left = `${position.x}px`;
      panel.style.top = `${position.y}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    }

    applyPanelPositions() {
      Object.keys(this.panelElements).forEach((id) => this.applyPanelPosition(id));
    }

    bringPanelToFront(id) {
      this.panelElements[id].style.zIndex = String(++this.panelZIndex);
    }

    startPanelDrag(id, event) {
      if (!this.moveMode || !this.canUseCustomPositions() || event.button !== 0) return;
      if (event.target.closest('button, a, input, select')) return;
      event.preventDefault();
      const handle = this.dragHandles[id];
      const panel = this.panelElements[id];
      const rect = panel.getBoundingClientRect();
      this.uiPrefs.panelPositions[id === 'preview' ? 'guide' : id] = { x: rect.left, y: rect.top };
      this.applyPanelPosition(id);
      this.activeDrag = {
        id,
        pointerId: event.pointerId,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top
      };
      panel.classList.add('dragging');
      this.bringPanelToFront(id);
      handle.focus({ preventScroll: true });
      handle.setPointerCapture(event.pointerId);
    }

    movePanelDrag(id, event) {
      const drag = this.activeDrag;
      if (!drag || drag.id !== id || drag.pointerId !== event.pointerId) return;
      event.preventDefault();
      this.uiPrefs.panelPositions[id === 'preview' ? 'guide' : id] = this.clampPanelPosition(
        id,
        event.clientX - drag.offsetX,
        event.clientY - drag.offsetY
      );
      this.applyPanelPosition(id);
    }

    finishActiveDrag() {
      const drag = this.activeDrag;
      if (!drag) return;
      const handle = this.dragHandles[drag.id];
      this.panelElements[drag.id].classList.remove('dragging');
      try {
        if (handle.hasPointerCapture(drag.pointerId)) handle.releasePointerCapture(drag.pointerId);
      } catch (_) {}
      this.activeDrag = null;
      this.saveUiPrefs();
    }

    finishPanelDrag(id, event) {
      if (!this.activeDrag || this.activeDrag.id !== id || this.activeDrag.pointerId !== event.pointerId) return;
      this.finishActiveDrag();
    }

    movePanelWithKeyboard(id, event) {
      if (!this.moveMode || !this.canUseCustomPositions()) return;
      const directions = {
        ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
      };
      const direction = directions[event.key];
      if (!direction) return;
      event.preventDefault();
      const rect = this.panelElements[id].getBoundingClientRect();
      const step = event.shiftKey ? 25 : 5;
      this.uiPrefs.panelPositions[id === 'preview' ? 'guide' : id] = this.clampPanelPosition(
        id,
        rect.left + direction[0] * step,
        rect.top + direction[1] * step
      );
      this.applyPanelPosition(id);
      this.bringPanelToFront(id);
      this.saveUiPrefs();
    }

    /* 语言切换只重渲染面板自有文案；controller 产生的业务消息保持原样。 */
    applyLang() {
      const T = this.T();
      this.shadow.querySelectorAll('[data-i18n]').forEach((el) => {
        const value = T[el.dataset.i18n];
        if (typeof value === 'string') el.textContent = value;
      });
      this.shadow.querySelectorAll('[data-i18n-ph]').forEach((el) => {
        const value = T[el.dataset.i18nPh];
        if (typeof value === 'string') el.placeholder = value;
      });
      this.shadow.querySelectorAll('[data-i18n-title]').forEach((el) => {
        const value = T[el.dataset.i18nTitle];
        if (typeof value === 'string') el.title = value;
      });
      this.fab.setAttribute('aria-label', T.fabAria);
      this.shadow.getElementById('lang-zh').classList.toggle('on', this.lang === 'zh');
      this.shadow.getElementById('lang-en').classList.toggle('on', this.lang === 'en');
      this.shadow.getElementById('nav-lang-zh').classList.toggle('on', this.lang === 'zh');
      this.shadow.getElementById('nav-lang-en').classList.toggle('on', this.lang === 'en');
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderPageValue();
      if (this.lastProfile) this.setProfileState(...this.lastProfile);
      this.renderModuleList();
      this.renderFan();
      this.renderStepTabs();
      this.setStep(this.step);
      this.renderEtmsStepTabs();
      this.setEtmsStep(this.etmsStep);
      this.renderEimsStepTabs();
      this.setEimsStep(this.eimsStep);
      this.renderSipStepTabs();
      this.setSipStep(this.sipStep);
      this.renderSmsTestStepTabs();
      this.setSmsTestStep(this.smsTestStep);
      this.renderSmppStepTabs();
      this.setSmppStep(this.smppStep);
      if (this.controls.length) {
        this.renderModeValue();
        this.updateCurrentValue();
        this.updateBatchTargetSummary();
      }
      if (this.etmsActive) this.updateEtmsCurrent();
      if (this.eimsActive) this.updateEimsCurrent();
      if (this.sipActive) this.updateSipCurrent();
      if (this.smsTestActive) this.updateSmsTestCurrent();
      if (this.viewName === 'smpp-settings') this.updateSmppCurrent();
      if (this.plan) {
        if (this.plan.kind === 'batch') this.fillBatchPreview(this.plan);
        else this.fillSinglePreview(this.plan);
      }
      if (this.etmsPlan) this.fillEtmsPreview(this.etmsPlan);
      if (this.eimsPlan) this.fillEimsPreview(this.eimsPlan);
      this.renderDocs();
      this.renderRebootReminders();
      this.syncLayout();
      // 真实页面上的步骤徽标由 controller 持有，语言变化时通知其重绘。
      this.emit('onLangChange');
    }

    renderViewTitle() {
      const T = this.T();
      this.shadow.getElementById('view-title').textContent = this.viewName === 'home'
        ? T.viewHome
        : this.viewName === DOC_CENTER_ID
          ? T.viewDocs
          : `${this.moduleNameById(this.viewName)}${T.guideSuffix}`;
    }

    renderSubtitle() {
      const T = this.T();
      const workspaceNames = { imei: 'Imei', 'etms-registration': 'Etms', 'eims-settings': 'Eims', 'sip-registration': 'Sip', 'sms-test': 'SmsTest', 'smpp-settings': 'Smpp' };
      const key = this.viewName === 'home'
        ? 'subtitleHome'
        : this.viewName === DOC_CENTER_ID
          ? 'subtitleDocs'
          : `subtitle${workspaceNames[this.viewName] || 'Home'}${this.isMainPage ? 'Main' : 'Frame'}`;
      this.shadow.getElementById('shell-subtitle').textContent = T[key] || T.subtitleHome;
    }

    renderModeValue() {
      const T = this.T();
      this.shadow.getElementById('mode-value').textContent = T.modeLabels[this.mode] || T.modeUnknown(this.mode);
    }

    moduleMeta(id) {
      return MODULE_META[id] || null;
    }

    moduleNameById(id) {
      const module = this.modules.find((item) => item.id === id);
      if (module) return this.moduleName(module);
      const meta = this.moduleMeta(id);
      if (meta) return meta.name[this.lang] || meta.name.zh;
      return id;
    }

    moduleName(module) {
      const meta = this.moduleMeta(module.id);
      if (this.lang === 'en') return (meta && meta.name.en) || module.name;
      return module.name;
    }

    syncLayout() {
      if (!this.navigationPanel) return;
      const T = this.T();
      const drawer = this.uiPrefs.layout === 'drawer';
      const docked = this.canDockNavigation();
      if (!this.canUseCustomPositions()) this.moveMode = false;
      const moveActive = this.moveMode && this.canUseCustomPositions();
      this.host.dataset.layout = drawer ? 'drawer' : 'inspector';
      this.host.classList.toggle('move-mode', moveActive);

      // 说明与指导共用一块可切换表面；仅导航的固定说明不会收起功能列表。
      const unifiedVisible = this.guideVisible || this.previewVisible;
      const navAllowed = this.isMainPage && (!unifiedVisible || this.previewVisible || this.canUseCustomPositions() || (drawer && (docked || this.navForceOpen)));
      this.navigationPanel.hidden = !navAllowed;
      this.moduleHome.hidden = !navAllowed;
      this.guidePanel.hidden = !this.guideVisible;
      this.previewPanel.hidden = !this.isMainPage || this.guideVisible || !this.previewVisible || !this.previewModuleId;
      this.drawerHandle.hidden = this.wsElement.hidden || !this.isMainPage || !drawer || !unifiedVisible || navAllowed;
      this.applyPanelPositions();
      this.syncWorkspaceTabs();

      // 状态消息跟随当前可见表面移动，保持原有 #result API 与业务文本不变。
      const resultParent = this.guideVisible ? this.body : (this.previewVisible ? this.previewBody : this.navigationBody);
      const resultAnchor = this.guideVisible ? this.guideFooter : (this.previewVisible ? this.previewFooter : this.navigationFooter);
      if (this.resultElement.parentElement !== resultParent) resultParent.insertBefore(this.resultElement, resultAnchor);

      this.shadow.querySelectorAll('[data-layout-choice]').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.layoutChoice === this.uiPrefs.layout));
      });
      this.shadow.querySelector('.layout-switch').setAttribute('aria-label', T.layoutLabel);
      this.previewPanel.setAttribute('aria-label', T.modulePreviewTitle);
      this.shadow.getElementById('preview-close').setAttribute('aria-label', T.closePreview);
      this.navMoveButton.textContent = moveActive ? T.finishMove : T.movePanels;
      this.navMoveButton.setAttribute('aria-pressed', String(moveActive));
      this.navMoveButton.disabled = !this.canUseCustomPositions();
      this.navMoveButton.title = this.canUseCustomPositions() ? T.movePanelsTitle : T.movePanelsNarrow;
      this.resetPositionsButton.hidden = !moveActive;
      this.guideMoveButton.hidden = !moveActive;
      writeHidden(this.shadow.getElementById('cancel-guide'), !this.guideVisible);
      const dragLabels = { navigation: T.dragNavigation, preview: T.dragPreview, guide: T.dragGuide };
      Object.entries(this.dragHandles).forEach(([id, handle]) => {
        handle.tabIndex = moveActive ? 0 : -1;
        if (moveActive) handle.setAttribute('aria-label', dragLabels[id]);
        else handle.removeAttribute('aria-label');
      });
    }

    syncWorkspaceTabs() {
      const guided = this.isGuidedView(this.viewName);
      const visible = this.viewName !== DOC_CENTER_ID && (guided || Boolean(this.fixedModuleId));
      this.shadow.querySelectorAll('.workspace-tabs').forEach((tabs) => {
        tabs.hidden = !visible;
        const details = tabs.querySelector('[data-workspace-tab="details"]');
        const guide = tabs.querySelector('[data-workspace-tab="guide"]');
        details.setAttribute('aria-pressed', String(this.previewVisible && !this.guideVisible));
        guide.setAttribute('aria-pressed', String(this.guideVisible));
        guide.disabled = !guided;
      });
    }

    setWsVisible(visible) {
      this.wsElement.hidden = !visible;
      this.fabZone.classList.toggle('has-active', Boolean(visible));
      this.syncLayout();
      if (!visible) {
        this.hidePreview();
        this.setMoveMode(false);
        this.closeFan();
        // 工作区收起时，真实页面上的自动指导标记（高亮框/步骤徽标）一并清除。
        this.emit('onGuidanceHidden');
      }
    }

    isWorkspaceVisible() {
      return !this.host.hidden && !this.wsElement.hidden && this.guideVisible;
    }

    /* 自动弹出指导开关：关闭后被动页面识别只准备内容，不展开右侧指导。
       左侧导航是否打开与指导显隐分离；已经展开的指导在跨页面时仍保持。 */
    autoShowWorkspace() {
      const explicit = this.explicitOpenActive();
      const keepVisibleGuide = !this.wsElement.hidden && this.guideVisible;
      this.guideVisible = this.uiPrefs.autoGuide !== false || keepVisibleGuide || explicit;
      if (this.guideVisible) this.setWsVisible(true);
      else this.syncLayout();
    }

    /* 由 controller 在助手真实点击菜单链接、导航确实发生后调用；一次性生效，
       只放行接下来那一次页面附加，不影响其后的被动识别。 */
    markExplicitOpen() {
      this._explicitOpenUntil = Date.now() + 12000;
    }

    explicitOpenActive() {
      const active = Date.now() < (this._explicitOpenUntil || 0);
      if (active) this._explicitOpenUntil = 0;
      return active;
    }

    openFan() {
      this.renderFan();
      this.fabZone.classList.add('open');
      this.fabLabel.textContent = this.T().fabClose;
    }

    closeFan() {
      this.fabZone.classList.remove('open');
      this.fanCard.hidden = true;
      this.fabLabel.textContent = this.fabZone.classList.contains('open') ? this.T().fabClose : 'SKYLINE';
    }

    renderFan() {
      const T = this.T();
      this.fabZone.querySelectorAll('.fan-item').forEach((button) => button.remove());
      const ids = [...this.uiPrefs.pinned, 'more'];
      const count = ids.length;
      ids.forEach((id, index) => {
        const deg = count === 1 ? 136 : 100 + index * (72 / (count - 1));
        const rad = deg * Math.PI / 180;
        const meta = this.moduleMeta(id);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'fan-item' + (id === 'more' ? ' utility' : '');
        button.textContent = id === 'more' ? T.moreLabel : ((meta && meta.label[this.lang]) || this.moduleNameById(id));
        button.style.transitionDelay = `${index * 28}ms`;
        button.style.setProperty('--fx', `${(FAN_RADIUS * Math.cos(rad) - 6).toFixed(1)}px`);
        button.style.setProperty('--fy', `${(-FAN_RADIUS * Math.sin(rad) - 6).toFixed(1)}px`);
        button.addEventListener('mouseenter', () => {
          const tag = this.moduleTag(id);
          this.shadow.getElementById('fc-name').textContent = id === 'more' ? T.moreName : this.moduleNameById(id);
          this.shadow.getElementById('fc-desc').textContent = id === 'more' ? T.moreDesc : ((meta && meta.desc[this.lang]) || '');
          this.shadow.getElementById('fc-cap').textContent = id === 'more' ? T.moreCap : T[tag.labelKey];
          this.fanCard.hidden = false;
        });
        button.addEventListener('mouseleave', () => { this.fanCard.hidden = true; });
        button.addEventListener('click', () => {
          this.closeFan();
          if (id === 'more') {
            this.setWsVisible(true);
            if (this.moduleHome.hidden) this.emit('onBackModules');
          } else {
            this.openFromUi(id);
          }
        });
        this.fabZone.appendChild(button);
      });
      this.fabZone.classList.toggle('en', this.lang === 'en');
      this.fabLabel.textContent = this.fabZone.classList.contains('open') ? T.fabClose : 'SKYLINE';
    }

    moduleTag(id) {
      // 文档中心是面板追加的固定入口，不在 controller 的模块列表里，能力标签单独给出。
      if (id === DOC_CENTER_ID) return { className: 'doc', labelKey: 'tagDoc' };
      const module = this.modules.find((item) => item.id === id);
      const capability = module ? module.capability : 'navigation';
      if (capability === 'operation') return { className: 'act', labelKey: 'tagAct' };
      if (capability === 'guide') return id === 'save-reboot'
        ? { className: 'loc', labelKey: 'tagLoc' }
        : { className: 'nav', labelKey: 'tagGuide' };
      if (capability === 'docs') return { className: 'doc', labelKey: 'tagDoc' };
      return { className: 'nav', labelKey: 'tagNav' };
    }

    togglePin(id) {
      const pinned = this.uiPrefs.pinned;
      if (pinned.includes(id)) {
        this.uiPrefs.pinned = pinned.filter((item) => item !== id);
        this.hideFanNotice();
      } else {
        if (pinned.length >= FAN_MAX) {
          this.showFanNotice(this.T().fanFull);
          return;
        }
        this.uiPrefs.pinned = [...pinned, id];
        this.hideFanNotice();
      }
      this.saveUiPrefs();
      this.renderFan();
      this.refreshPinButtons();
    }

    refreshPinButtons() {
      const T = this.T();
      this.moduleList.querySelectorAll('[data-pin]').forEach((button) => {
        const on = this.uiPrefs.pinned.includes(button.dataset.pin);
        button.classList.toggle('pinned', on);
        button.textContent = on ? '✓' : '＋';
        button.title = on ? T.removeTitle : T.addTitle;
        button.setAttribute('aria-label', button.title);
      });
    }

    showFanNotice(text) {
      const notice = this.shadow.getElementById('fan-notice');
      notice.textContent = text;
      notice.hidden = false;
      clearTimeout(this._noticeTimer);
      this._noticeTimer = setTimeout(() => this.hideFanNotice(), 2600);
    }

    hideFanNotice() {
      const notice = this.shadow.getElementById('fan-notice');
      if (notice) notice.hidden = true;
    }

    applyModuleFilter() {
      const needle = (this.moduleSearch.value || '').trim().toLowerCase();
      let anyVisible = false;
      this.moduleList.querySelectorAll('.d-grp').forEach((group) => {
        let visible = 0;
        group.querySelectorAll('.d-row').forEach((row) => {
          const hit = !needle || (row.dataset.k || '').includes(needle);
          row.style.display = hit ? '' : 'none';
          if (hit) visible += 1;
        });
        group.style.display = visible ? '' : 'none';
        if (visible) anyVisible = true;
      });
      this.shadow.getElementById('module-nomatch').hidden = !needle || anyVisible;
    }

    setShell(isMainPage) {
      this.isMainPage = Boolean(isMainPage);
      this.shadow.getElementById('back-modules').hidden = !this.isMainPage;
      if (this.isMainPage) {
        this.showModules();
        // 主页面默认收起为右下角圆形启动器，点圆形或「更多」再展开功能表。
        this.setWsVisible(false);
      } else {
        this.showImei();
      }
    }

    setProfileState(preference, detected, effective, detail = '') {
      this.lastProfile = [preference, detected, effective, detail];
      const T = this.T();
      const labels = { sms: T.profileSms, voice: T.profileVoice, unknown: T.profileUnknown };
      const suffix = detail ? T.profileSuffix(detail) : '';
      this.profilePreference.value = preference;
      const status = preference === 'auto'
        ? T.profileAuto(labels[detected] || labels.unknown, suffix)
        : T.profileManual(labels[effective] || labels.unknown);
      writeText(this.shadow.getElementById('profile-status'), status);
      writeAttribute(this.shadow.getElementById('profile-status'), 'data-profile', effective);
    }

    setModules(modules) {
      this.modules = Array.isArray(modules) ? modules : [];
      this.renderModuleList();
    }

    /* 功能表按设备真实菜单位置分组（移动/短信/语音/系统设置），组内保持
       注册表顺序；搜索串覆盖中英文名与真实路径。 */
    renderModuleList() {
      const T = this.T();
      this.moduleList.replaceChildren();
      const groupNames = { mobile: T.groupMobile, sms: T.groupSms, voice: T.groupVoice, sys: T.groupSys, docs: T.groupDocs, other: T.groupOther };
      const groups = new Map();
      this.modules.forEach((module) => {
        const meta = this.moduleMeta(module.id);
        const groupId = meta ? meta.group : 'other';
        if (!groups.has(groupId)) groups.set(groupId, []);
        groups.get(groupId).push(module);
      });
      // 文档中心固定入口：不属于设备真实菜单，所有设备类型均可见，点击只在面板内阅读。
      groups.set('docs', [{ id: DOC_CENTER_ID, name: MODULE_META[DOC_CENTER_ID].name.zh, capability: 'docs', pages: [] }]);
      GROUP_ORDER.filter((groupId) => groups.has(groupId)).forEach((groupId) => {
        const group = document.createElement('div');
        group.className = 'd-grp';
        const header = document.createElement('div');
        header.className = 'd-grp-h';
        const title = document.createElement('span');
        title.textContent = groupNames[groupId];
        const count = document.createElement('span');
        count.className = 'cnt';
        count.textContent = String(groups.get(groupId).length);
        header.append(title, count);
        const body = document.createElement('div');
        body.className = 'd-grp-b';
        groups.get(groupId).forEach((module) => body.appendChild(this.buildModuleRow(module)));
        group.append(header, body);
        this.moduleList.appendChild(group);
      });
      this.refreshPinButtons();
      this.applyModuleFilter();
      this.renderPreview();
      this.refreshModuleRows();
      this.syncLayout();
    }

    buildModuleRow(module) {
      const T = this.T();
      const meta = this.moduleMeta(module.id);
      const tag = this.moduleTag(module.id);
      const name = this.moduleName(module);
      const path = meta ? (meta.path[this.lang] || meta.path.zh) : (module.pages[0] || '');
      const helpApi = this.docsApi();
      const help = helpApi ? helpApi.getModuleSummary(module.id) : null;
      const row = document.createElement('div');
      row.className = 'd-row';
      row.dataset.moduleId = module.id;
      row.dataset.k = [
        module.name, meta && meta.name.en, meta && meta.path.zh, meta && meta.path.en,
        meta && meta.label.zh, meta && meta.label.en, meta && meta.desc.zh, meta && meta.desc.en,
        help && help.zh.join(' '), help && help.en.join(' ')
      ].filter(Boolean).join(' ').toLowerCase();
      row.classList.toggle('active', module.id === this.activeModuleId);
      row.classList.toggle('previewing', module.id === this.previewModuleId);
      row.title = `${name} · ${path}`;

      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'd-open';
      const tagSpan = document.createElement('span');
      tagSpan.className = `d-tag ${tag.className}`;
      tagSpan.textContent = T[tag.labelKey];
      const strong = document.createElement('strong');
      strong.textContent = name;
      open.append(tagSpan, strong);

      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'd-add';
      pin.dataset.pin = module.id;
      row.append(open, pin);
      return row;
    }

    refreshModuleRows() {
      this.moduleList.querySelectorAll('[data-module-id]').forEach((row) => {
        row.classList.toggle('active', row.dataset.moduleId === this.activeModuleId);
        row.classList.toggle('previewing', this.previewVisible && row.dataset.moduleId === this.previewModuleId);
      });
    }

    cancelPreviewHide() {
      if (this.previewHideTimer) clearTimeout(this.previewHideTimer);
      this.previewHideTimer = null;
    }

    hidePreview() {
      this.cancelPreviewHide();
      if (!this.previewVisible && !this.previewTemporary) return;
      if (this.previewTemporary && this.fixedModuleId) {
        // 临时悬停结束：只恢复显示内容，不改变固定对象或真实页面。
        this.previewModuleId = this.fixedModuleId;
        this.previewTemporary = false;
        this.previewVisible = true;
        this.renderPreview();
      } else {
        this.previewVisible = Boolean(this.fixedModuleId && this.workspaceTab === 'details');
        this.previewTemporary = false;
      }
      this.refreshModuleRows();
      this.syncLayout();
    }

    schedulePreviewHide(delay = 250) {
      this.cancelPreviewHide();
      this.previewHideTimer = setTimeout(() => {
        this.previewHideTimer = null;
        // 鼠标或键盘进入说明面板时保留临时内容；离开面板后再恢复固定对象。
        const active = this.shadow.activeElement;
        if (this.previewPanel.matches(':hover') || (active && this.previewPanel.contains(active))) return;
        this.hidePreview();
      }, delay);
    }

    previewModule(id) {
      // 指导标签和移动操作优先；固定说明允许其他功能临时覆盖，随后恢复。
      if (this.guideVisible || this.moveMode || !this.moduleMeta(id)) return;
      this.cancelPreviewHide();
      this.workspaceTab = 'details';
      this.previewTemporary = this.fixedModuleId !== id;
      this.previewModuleId = id;
      this.previewVisible = true;
      this.renderPreview();
      this.refreshModuleRows();
      this.syncLayout();
    }

    renderPreview() {
      const firstKnown = this.modules.find((item) => this.moduleMeta(item.id));
      const available = this.moduleMeta(this.previewModuleId)
        ? this.previewModuleId
        : (this.moduleMeta(this.activeModuleId) ? this.activeModuleId : (firstKnown ? firstKnown.id : DOC_CENTER_ID));
      this.previewModuleId = available;
      const T = this.T();
      const meta = this.moduleMeta(available);
      const module = this.modules.find((item) => item.id === available) || { id: available, name: meta.name.zh, pages: [], capability: 'docs' };
      const tag = this.moduleTag(available);
      writeText(this.shadow.getElementById('preview-name'), this.moduleName(module));
      writeText(this.shadow.getElementById('preview-path'), meta.path[this.lang] || meta.path.zh);
      writeText(this.shadow.getElementById('preview-desc'), meta.desc[this.lang] || meta.desc.zh);
      const previewTag = this.shadow.getElementById('preview-tag');
      previewTag.className = `d-tag ${tag.className}`;
      writeText(previewTag, T[tag.labelKey]);
      writeText(this.shadow.getElementById('preview-open'), available === DOC_CENTER_ID
        ? T.previewOpenDocs
        : (available === this.viewName && this.isGuidedView(available) ? T.previewOpenGuide : T.previewOpen));

      const container = this.shadow.getElementById('preview-help');
      container.replaceChildren();
      const helpApi = this.docsApi();
      const help = helpApi ? helpApi.getModuleSummary(available) : null;
      container.hidden = !help;
      if (help) {
        const label = document.createElement('span');
        label.className = 'preview-label';
        label.textContent = T.manualSummary;
        const list = document.createElement('ul');
        (help[this.lang] || help.zh).forEach((text) => {
          const item = document.createElement('li');
          item.textContent = text;
          list.appendChild(item);
        });
        container.append(label, list);
        const refIndex = help.ref ? helpApi.findSection(help.ref.docId, help.ref.section) : -1;
        if (refIndex >= 0) {
          const link = document.createElement('button');
          link.type = 'button';
          link.className = 'link-button';
          link.textContent = T.docsReadFull;
          link.addEventListener('click', () => this.openDocSection(help.ref.docId, refIndex));
          container.appendChild(link);
        }
      }
      this.refreshModuleRows();
    }

    showModules(activeId = null, pageModule = null) {
      const nextPageModule = pageModule || null;
      const unchangedHome = this.viewName === 'home'
        && this.activeModuleId === activeId
        && (this.pageModule ? this.pageModule.id : null) === (nextPageModule ? nextPageModule.id : null)
        && !this.moduleHome.hidden;
      this.activeModuleId = activeId;
      this.pageModule = nextPageModule;
      this.etmsActive = false;
      this.eimsActive = false;
      this.sipActive = false;
      this.smsTestActive = false;
      // 被动同步（syncPage / syncProfile / detachPage）只更新状态，不打断文档阅读。
      if (this.viewName === DOC_CENTER_ID) {
        this.refreshModuleRows();
        this.renderRebootReminders();
        return;
      }
      // 首页和当前真实页面都未变化时，不再重复切 hidden、清预览或更新成组文本。
      if (unchangedHome) {
        this.renderRebootReminders();
        return;
      }
      this.viewName = 'home';
      this.guideVisible = false;
      this.navForceOpen = false;
      const keepFixedDetails = Boolean(this.fixedModuleId && this.workspaceTab === 'details');
      if (keepFixedDetails) this.previewModuleId = this.fixedModuleId;
      else if (activeId && this.moduleMeta(activeId)) this.previewModuleId = activeId;
      this.cancelPreviewHide();
      this.previewTemporary = false;
      this.previewVisible = keepFixedDetails;
      this.imeiWorkspace.hidden = true;
      this.etmsWorkspace.hidden = true;
      this.eimsWorkspace.hidden = true;
      this.sipWorkspace.hidden = true;
      this.smsTestWorkspace.hidden = true;
      this.smppWorkspace.hidden = true;
      this.docsWorkspace.hidden = true;
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderPageValue();
      this.renderPreview();
      this.refreshModuleRows();
      this.clearEtmsPreview();
      this.clearEimsPreview();
      this.clearPreview();
      this.renderRebootReminders();
      this.syncLayout();
    }

    renderPageValue() {
      const T = this.T();
      this.shadow.getElementById('module-page-value').textContent = this.pageModule
        ? `${this.moduleName(this.pageModule)}${this.pageModule.capability === 'navigation' ? T.navOnlySuffix : ''}`
        : T.selectModule;
    }

    beginGuideView(id) {
      if (this.viewName !== id) this.navForceOpen = false;
      this.cancelPreviewHide();
      this.previewVisible = false;
      this.previewTemporary = false;
      if (this.isMainPage && this.isGuidedView(id)) {
        this.fixedModuleId = id;
        this.workspaceTab = 'guide';
      }
      this.viewName = id;
      this.activeModuleId = id;
      this.previewModuleId = id;
      this.refreshModuleRows();
    }

    showImei() {
      this.etmsActive = false;
      this.eimsActive = false;
      this.sipActive = false;
      this.smsTestActive = false;
      // 被动页面附加不抢占文档视图；数据更新（setPage 等）照常进行。
      if (this.viewName === DOC_CENTER_ID) {
        this.renderRebootReminders();
        return;
      }
      this.beginGuideView('imei');
      this.imeiWorkspace.hidden = false;
      this.etmsWorkspace.hidden = true;
      this.eimsWorkspace.hidden = true;
      this.sipWorkspace.hidden = true;
      this.smsTestWorkspace.hidden = true;
      this.smppWorkspace.hidden = true;
      this.docsWorkspace.hidden = true;
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderRebootReminders();
      this.autoShowWorkspace();
    }

    showEtms() {
      this.etmsActive = true;
      this.eimsActive = false;
      this.sipActive = false;
      this.smsTestActive = false;
      if (this.viewName === DOC_CENTER_ID) {
        this.renderRebootReminders();
        return;
      }
      this.beginGuideView('etms-registration');
      this.imeiWorkspace.hidden = true;
      this.etmsWorkspace.hidden = false;
      this.eimsWorkspace.hidden = true;
      this.sipWorkspace.hidden = true;
      this.smsTestWorkspace.hidden = true;
      this.smppWorkspace.hidden = true;
      this.docsWorkspace.hidden = true;
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderRebootReminders();
      this.autoShowWorkspace();
    }

    showEims() {
      this.etmsActive = false;
      this.eimsActive = true;
      this.sipActive = false;
      this.smsTestActive = false;
      if (this.viewName === DOC_CENTER_ID) {
        this.renderRebootReminders();
        return;
      }
      this.beginGuideView('eims-settings');
      this.imeiWorkspace.hidden = true;
      this.etmsWorkspace.hidden = true;
      this.eimsWorkspace.hidden = false;
      this.sipWorkspace.hidden = true;
      this.smsTestWorkspace.hidden = true;
      this.smppWorkspace.hidden = true;
      this.docsWorkspace.hidden = true;
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderRebootReminders();
      this.autoShowWorkspace();
    }

    showSip() {
      this.etmsActive = false;
      this.eimsActive = false;
      this.sipActive = true;
      this.smsTestActive = false;
      if (this.viewName === DOC_CENTER_ID) {
        this.renderRebootReminders();
        return;
      }
      this.beginGuideView('sip-registration');
      this.imeiWorkspace.hidden = true;
      this.etmsWorkspace.hidden = true;
      this.eimsWorkspace.hidden = true;
      this.sipWorkspace.hidden = false;
      this.smsTestWorkspace.hidden = true;
      this.smppWorkspace.hidden = true;
      this.docsWorkspace.hidden = true;
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderRebootReminders();
      this.autoShowWorkspace();
    }

    showSmsTest() {
      this.etmsActive = false;
      this.eimsActive = false;
      this.sipActive = false;
      this.smsTestActive = true;
      if (this.viewName === DOC_CENTER_ID) {
        this.renderRebootReminders();
        return;
      }
      this.beginGuideView('sms-test');
      this.imeiWorkspace.hidden = true;
      this.etmsWorkspace.hidden = true;
      this.eimsWorkspace.hidden = true;
      this.sipWorkspace.hidden = true;
      this.smsTestWorkspace.hidden = false;
      this.smppWorkspace.hidden = true;
      this.docsWorkspace.hidden = true;
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderRebootReminders();
      this.autoShowWorkspace();
    }

    showSmpp() {
      this.etmsActive = false;
      this.eimsActive = false;
      this.sipActive = false;
      this.smsTestActive = false;
      if (this.viewName === DOC_CENTER_ID) {
        this.renderRebootReminders();
        return;
      }
      this.beginGuideView('smpp-settings');
      this.imeiWorkspace.hidden = true;
      this.etmsWorkspace.hidden = true;
      this.eimsWorkspace.hidden = true;
      this.sipWorkspace.hidden = true;
      this.smsTestWorkspace.hidden = true;
      this.smppWorkspace.hidden = false;
      this.docsWorkspace.hidden = true;
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderRebootReminders();
      this.autoShowWorkspace();
    }

    /* 文档中心视图：主动打开（功能表 / 扇形 / 模块摘要链接），始终展开工作区，
       不受自动指导开关影响；不触碰设备页面，也不影响其他模块的预览状态。 */
    showDocs() {
      this.etmsActive = false;
      this.eimsActive = false;
      this.sipActive = false;
      this.smsTestActive = false;
      this.beginGuideView(DOC_CENTER_ID);
      this.guideVisible = true;
      this.imeiWorkspace.hidden = true;
      this.etmsWorkspace.hidden = true;
      this.eimsWorkspace.hidden = true;
      this.sipWorkspace.hidden = true;
      this.smsTestWorkspace.hidden = true;
      this.smppWorkspace.hidden = true;
      this.docsWorkspace.hidden = false;
      this.renderViewTitle();
      this.renderSubtitle();
      this.renderRebootReminders();
      this.renderDocs();
      this.setWsVisible(true);
    }

    /* 模块摘要“查看完整章节”：直接打开原件对应页，不切换面板视图。 */
    openDocSection(docId, sectionIndex) {
      const api = this.docsApi();
      const doc = api ? api.getDoc(docId) : null;
      const section = doc && doc.sections[sectionIndex];
      this.openManual(docId, section ? section.page : null);
    }

    /* 全部手册统一为 PDF 原件（DOCX 已在构建期导出为 PDF），随扩展打包在 manuals/。
       目录/检索/摘要命中都通过 `#page=N` 直达对应页，交给浏览器自带阅读器，纯本地无网络。
       用命名窗口复用同一标签页，避免连点章节开一堆标签；不加 noopener——
       它会把命名 target 当作 _blank 而失效（扩展同源页面，opener 风险可忽略）。 */
    openManual(docId, page = null) {
      const api = this.docsApi();
      const doc = api ? api.getDoc(docId) : null;
      if (!doc || !/\.pdf$/i.test(doc.file)) return;
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.getURL) return;
      const file = doc.file.split('/').map(encodeURIComponent).join('/');
      const anchor = Number.isInteger(page) && page > 0 ? `#page=${page}` : '';
      window.open(chrome.runtime.getURL(`manuals/${file}`) + anchor, 'skyline-manual');
    }

    docsProfile() {
      return this.lastProfile ? this.lastProfile[2] : 'unknown';
    }

    renderDocs() {
      const T = this.T();
      const api = this.docsApi();
      this.docsContent.replaceChildren();
      if (this.docsSearch.value !== this.docsQuery) this.docsSearch.value = this.docsQuery;
      if (!api) {
        this.docsContent.appendChild(this.docsNote(T.docsEmpty));
        return;
      }
      if (this.docsQuery.trim()) {
        this.renderDocResults(api, this.docsQuery.trim());
        return;
      }
      this.renderDocLibrary(api);
    }

    docsNote(text) {
      const note = document.createElement('p');
      note.className = 'doc-note';
      note.textContent = text;
      return note;
    }

    /* 库视图：文档卡片 + 按需展开的章节目录；与面板语言一致的手册排前面。 */
    renderDocLibrary(api) {
      const T = this.T();
      const docs = api.listDocs(this.docsProfile());
      if (!docs.length) {
        this.docsContent.appendChild(this.docsNote(T.docsEmpty));
        return;
      }
      this.docsContent.appendChild(this.docsNote(T.docsLibraryNote));
      docs.slice().sort((a, b) => Number(b.lang === this.lang) - Number(a.lang === this.lang)).forEach((doc) => {
        const card = document.createElement('details');
        card.className = 'doc-card';
        const summary = document.createElement('summary');
        summary.className = 'doc-card-h';
        const title = document.createElement('strong');
        title.textContent = doc.title;
        const meta = document.createElement('span');
        meta.className = 'doc-meta';
        meta.textContent = `${doc.format.toUpperCase()} · ${doc.lang === 'zh' ? '中文' : 'EN'} · ${T.docsSectionCount(doc.sectionCount)} · ${T.docsCharCount(doc.charCount)}`;
        summary.append(title, meta);
        const toc = document.createElement('div');
        toc.className = 'doc-toc';
        card.append(summary, toc);
        // 章节目录懒渲染：首次展开才创建节点，避免大手册一次性生成上千按钮。
        let tocFilled = false;
        card.addEventListener('toggle', () => {
          if (!card.open || tocFilled) return;
          tocFilled = true;
          const full = api.getDoc(doc.id);
          const label = document.createElement('div');
          label.className = 'toc-title';
          label.textContent = T.docsToc;
          toc.appendChild(label);
          full.sections.forEach((section, sectionIndex) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'doc-sec';
            button.textContent = section.page ? `${section.title}（${T.docsPage(section.page)}）` : section.title;
            button.addEventListener('click', () => this.openManual(doc.id, section.page || null));
            toc.appendChild(button);
          });
        });
        this.docsContent.appendChild(card);
      });
    }

    renderDocResults(api, query) {
      const T = this.T();
      const hits = api.searchDocs(query, { profile: this.docsProfile() });
      if (!hits.length) {
        this.docsContent.appendChild(this.docsNote(T.docsNoResult));
        return;
      }
      hits.forEach((hit) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'doc-hit';
        const title = document.createElement('strong');
        title.textContent = hit.sectionTitle;
        const from = document.createElement('span');
        from.className = 'doc-from';
        from.textContent = T.docsHitIn(hit.docTitle) + (hit.page ? ` · ${T.docsPage(hit.page)}` : '');
        const snippet = document.createElement('span');
        snippet.className = 'doc-snippet';
        snippet.textContent = hit.snippet;
        button.append(title, from, snippet);
        button.addEventListener('click', () => this.openManual(hit.docId, hit.page || null));
        this.docsContent.appendChild(button);
      });
    }

    setPage(mode, controls) {
      this.showImei();
      const previous = this.getSelection();
      const previousBatch = this.getBatchSelection();
      this.mode = mode;
      this.controls = controls;
      this.renderModeValue();
      const ports = [...new Set(controls.map((control) => control.port))];
      const T = this.T();
      this.replaceOptions(this.portSelect, ports, previous.port, (port) => T.portOption(port));
      this.replaceOptions(this.batchStartPort, ports, previousBatch.startPort, (port) => T.portOption(port));
      this.replaceOptions(this.batchEndPort, ports, previousBatch.endPort, (port) => T.portOption(port));
      if (ports.length && !ports.includes(previousBatch.endPort)) this.batchEndPort.value = String(ports[ports.length - 1]);
      const maxSlots = controls.length ? Math.max(...controls.map((control) => control.slot)) : 1;
      this.batchSlotCount.max = String(maxSlots);
      this.batchSlotCount.value = String(Math.min(maxSlots, Math.max(1, previousBatch.slotCount || maxSlots)));
      this.renderSlots(previous.slot);
      this.updateBatchTargetSummary();
      this.clearPreview();
    }

    setEtmsPage(current) {
      this.etmsCurrent = current || null;
      this.showEtms();
      this.updateEtmsCurrent();
      this.clearEtmsPreview();
    }

    updateEtmsCurrent() {
      const T = this.T();
      const labels = { 0: 'NONE', 1: 'ERMS', 2: 'ETMS' };
      const current = this.etmsCurrent;
      const type = current && current.type !== null ? (labels[current.type] || T.typeUnknown(current.type)) : T.typeUnrecognized;
      const status = current && current.status ? current.status : T.statusEmpty;
      writeText(this.shadow.getElementById('etms-current-value'), T.regValue(type, status));
      writeText(this.shadow.getElementById('etms-current'), current
        ? T.currentEtms(type, current.server || '—', current.port || '—', current.account || '—', status)
        : T.etmsNoForm);
    }

    // 页面自身会异步刷新 ETMS 状态（readErmStatus），工作区只同步显示，
    // 不触碰表单字段、预览或计划，避免覆盖用户输入。
    refreshEtmsCurrent(current) {
      if (!this.etmsActive) return;
      this.etmsCurrent = current || null;
      this.updateEtmsCurrent();
    }

    renderEtmsStepTabs() {
      const T = this.T();
      const container = this.shadow.getElementById('etms-steps');
      container.replaceChildren();
      T.etmsSteps.forEach((_, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'step-tab';
        button.dataset.etmsStep = String(index + 1);
        button.textContent = `${index + 1} ${T.etmsTabLabels[index]}`;
        button.addEventListener('click', () => this.emit('onEtmsStep', index + 1));
        container.appendChild(button);
      });
    }

    setEtmsStep(step) {
      const T = this.T();
      this.etmsStep = Math.max(1, Math.min(T.etmsSteps.length, Number(step) || 1));
      const content = T.etmsSteps[this.etmsStep - 1];
      this.shadow.getElementById('etms-step-count').textContent = T.stepCount(this.etmsStep, T.etmsSteps.length);
      this.shadow.getElementById('etms-step-title').textContent = content[0];
      this.shadow.getElementById('etms-step-description').textContent = content[1];
      this.shadow.getElementById('etms-next-step').textContent = this.etmsStep === T.etmsSteps.length ? T.lastStep : T.nextStep;
      this.shadow.getElementById('etms-next-step').disabled = this.etmsStep === T.etmsSteps.length;
      this.shadow.querySelectorAll('[data-etms-step]').forEach((button) => {
        if (Number(button.dataset.etmsStep) === this.etmsStep) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }

    setEtmsPreview(plan) {
      this.etmsPlan = { ...plan, attempted: false };
      this.fillEtmsPreview(this.etmsPlan);
      this.etmsPreviewSection.hidden = false;
      this.updateEtmsLock();
      this.setEtmsStep(4);
      this.setResult('info', this.T().resultEtmsPreview);
    }

    fillEtmsPreview(plan) {
      const T = this.T();
      this.shadow.getElementById('etms-preview-type').textContent = 'ETMS';
      this.shadow.getElementById('etms-preview-server').textContent = plan.server;
      this.shadow.getElementById('etms-preview-port').textContent = String(plan.port);
      this.shadow.getElementById('etms-preview-account').textContent = plan.account;
      this.shadow.getElementById('etms-preview-password').textContent = T.passwordFilled;
      this.shadow.getElementById('etms-auto-note').textContent = T.etmsAutoNote;
      this.etmsExecuteButton.textContent = plan.attempted ? T.execRetry : T.execEtms;
    }

    clearEtmsPreview() {
      this.etmsPlan = null;
      this.etmsPreviewSection.hidden = true;
      this.etmsExecuteButton.disabled = true;
      this.updateEtmsLock();
    }

    markEtmsAttempted() {
      if (!this.etmsPlan) return;
      this.etmsPlan.attempted = true;
      this.etmsExecuteButton.textContent = this.T().execRetry;
    }

    updateEtmsLock() {
      const locked = Boolean(this.etmsPlan);
      this.etmsPreviewButton.disabled = this.busy || locked;
      this.etmsExecuteButton.disabled = this.busy || !this.etmsPlan;
    }

    setEimsPage(current) {
      this.eimsCurrent = current || null;
      this.showEims();
      this.updateEimsCurrent();
      this.clearEimsPreview();
    }

    updateEimsCurrent() {
      const T = this.T();
      const labels = { 0: 'NONE', 1: 'EIMS', 2: 'EMDA' };
      const protocolLabels = { 0: 'UDP', 1: 'TCP' };
      const current = this.eimsCurrent;
      const type = current && current.type !== null ? (labels[current.type] || T.typeUnknown(current.type)) : T.typeUnrecognized;
      const status = current && current.status ? current.status : T.statusEmpty;
      const protocol = current && current.protocol !== null && current.protocol !== undefined
        ? (protocolLabels[current.protocol] || current.protocol)
        : null;
      writeText(this.shadow.getElementById('eims-current-value'), T.regValue(type, status));
      writeText(this.shadow.getElementById('eims-current'), current
        ? T.currentEims(type, current.server || '—', protocol, current.username || '—', status)
        : T.eimsNoForm);
    }

    // 与 ETMS 相同：页面状态可能在重启后回到本页时才就绪，工作区只同步显示，
    // 不触碰表单字段、预览或计划。
    refreshEimsCurrent(current) {
      if (!this.eimsActive) return;
      this.eimsCurrent = current || null;
      this.updateEimsCurrent();
    }

    renderEimsStepTabs() {
      const T = this.T();
      const container = this.shadow.getElementById('eims-steps');
      container.replaceChildren();
      T.eimsSteps.forEach((_, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'step-tab';
        button.dataset.eimsStep = String(index + 1);
        button.textContent = `${index + 1} ${T.eimsTabLabels[index]}`;
        button.addEventListener('click', () => this.emit('onEimsStep', index + 1));
        container.appendChild(button);
      });
    }

    setEimsStep(step) {
      const T = this.T();
      this.eimsStep = Math.max(1, Math.min(T.eimsSteps.length, Number(step) || 1));
      const content = T.eimsSteps[this.eimsStep - 1];
      this.shadow.getElementById('eims-step-count').textContent = T.stepCount(this.eimsStep, T.eimsSteps.length);
      this.shadow.getElementById('eims-step-title').textContent = content[0];
      this.shadow.getElementById('eims-step-description').textContent = content[1];
      this.shadow.getElementById('eims-next-step').textContent = this.eimsStep === T.eimsSteps.length ? T.lastStep : T.nextStep;
      this.shadow.getElementById('eims-next-step').disabled = this.eimsStep === T.eimsSteps.length;
      this.shadow.querySelectorAll('[data-eims-step]').forEach((button) => {
        if (Number(button.dataset.eimsStep) === this.eimsStep) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }

    setEimsPreview(plan) {
      this.eimsPlan = { ...plan, attempted: false };
      this.fillEimsPreview(this.eimsPlan);
      this.eimsPreviewSection.hidden = false;
      this.updateEimsLock();
      this.setEimsStep(4);
      this.setResult('info', this.T().resultEimsPreview);
    }

    fillEimsPreview(plan) {
      const T = this.T();
      const protocolLabels = { 0: 'UDP', 1: 'TCP' };
      this.shadow.getElementById('eims-preview-type').textContent = 'EIMS';
      this.shadow.getElementById('eims-preview-server').textContent = plan.server;
      const protocolRow = this.shadow.getElementById('eims-preview-protocol-row');
      if (plan.protocol === null || plan.protocol === undefined) {
        protocolRow.hidden = true;
        this.shadow.getElementById('eims-preview-protocol').textContent = '';
      } else {
        protocolRow.hidden = false;
        this.shadow.getElementById('eims-preview-protocol').textContent = protocolLabels[plan.protocol] || String(plan.protocol);
      }
      this.shadow.getElementById('eims-preview-username').textContent = plan.username;
      this.shadow.getElementById('eims-preview-password').textContent = T.passwordFilled;
      this.shadow.getElementById('eims-auto-note').textContent = T.eimsAutoNote;
      this.eimsExecuteButton.textContent = plan.attempted ? T.execRetry : T.execEims;
    }

    clearEimsPreview() {
      this.eimsPlan = null;
      this.eimsPreviewSection.hidden = true;
      this.eimsExecuteButton.disabled = true;
      this.updateEimsLock();
    }

    markEimsAttempted() {
      if (!this.eimsPlan) return;
      this.eimsPlan.attempted = true;
      this.eimsExecuteButton.textContent = this.T().execRetry;
    }

    updateEimsLock() {
      const locked = Boolean(this.eimsPlan);
      this.eimsPreviewButton.disabled = this.busy || locked;
      this.eimsExecuteButton.disabled = this.busy || !this.eimsPlan;
    }

    setSipPage(current) {
      this.sipCurrent = current || null;
      this.showSip();
      this.updateSipCurrent();
    }

    currentSipSteps() {
      const workflows = this.T().sipWorkflows;
      const mode = this.sipCurrent ? this.sipCurrent.modeValue : 1;
      return workflows[mode] || workflows[1];
    }

    updateSipCurrent() {
      const T = this.T();
      const current = this.sipCurrent;
      const nextMode = current ? current.modeValue : null;
      if (this._sipRenderedMode !== nextMode) {
        this._sipRenderedMode = nextMode;
        this.sipStep = 1;
        this.renderSipStepTabs();
      }
      const mode = current ? current.modeLabel : T.typeUnrecognized;
      writeText(this.shadow.getElementById('sip-current-value'), current ? T.sipValue(mode) : T.typeUnrecognized);
      writeText(this.shadow.getElementById('sip-current'), current ? T.currentSip(mode, current.modeValue) : T.sipNoForm);
      this.setSipStep(this.sipStep);
    }

    refreshSipCurrent(current) {
      if (!this.sipActive) return false;
      const previousMode = this.sipCurrent ? this.sipCurrent.modeValue : null;
      const nextMode = current ? current.modeValue : null;
      this.sipCurrent = current || null;
      this.updateSipCurrent();
      return previousMode !== nextMode;
    }

    renderSipStepTabs() {
      const T = this.T();
      const container = this.shadow.getElementById('sip-steps');
      const mode = this.sipCurrent ? this.sipCurrent.modeValue : 1;
      const steps = this.currentSipSteps();
      const labels = T.sipTabLabels[mode] || T.sipTabLabels[1];
      container.replaceChildren();
      steps.forEach((_, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'step-tab';
        button.dataset.sipStep = String(index + 1);
        button.textContent = `${index + 1} ${labels[index]}`;
        button.addEventListener('click', () => this.emit('onSipStep', index + 1));
        container.appendChild(button);
      });
    }

    setSipStep(step) {
      const T = this.T();
      const steps = this.currentSipSteps();
      this.sipStep = Math.max(1, Math.min(steps.length, Number(step) || 1));
      const content = steps[this.sipStep - 1];
      writeText(this.shadow.getElementById('sip-step-count'), T.stepCount(this.sipStep, steps.length));
      writeText(this.shadow.getElementById('sip-step-title'), content[0]);
      writeText(this.shadow.getElementById('sip-step-description'), content[1]);
      writeText(this.shadow.getElementById('sip-next-step'), this.sipStep === steps.length ? T.lastStep : T.nextStep);
      this.shadow.getElementById('sip-next-step').disabled = this.sipStep === steps.length;
      this.shadow.querySelectorAll('[data-sip-step]').forEach((button) => {
        if (Number(button.dataset.sipStep) === this.sipStep) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }

    guideStepConfig(id) {
      return {
        'sms-test': { prefix: 'sms-test', stepKey: 'smsTestStep', stepsKey: 'smsTestSteps', labelsKey: 'smsTestTabLabels', datasetKey: 'smsTestStep', event: 'onSmsTestStep' },
        'smpp-settings': { prefix: 'smpp', stepKey: 'smppStep', stepsKey: 'smppSteps', labelsKey: 'smppTabLabels', datasetKey: 'smppStep', event: 'onSmppStep' }
      }[id] || null;
    }

    currentGuideSteps(id) {
      const config = this.guideStepConfig(id);
      return config ? this.T()[config.stepsKey] : [];
    }

    renderGuideStepTabs(id) {
      const config = this.guideStepConfig(id);
      if (!config) return;
      const T = this.T();
      const container = this.shadow.getElementById(`${config.prefix}-steps`);
      const steps = this.currentGuideSteps(id);
      container.replaceChildren();
      steps.forEach((_, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'step-tab';
        button.dataset[config.datasetKey] = String(index + 1);
        button.textContent = `${index + 1} ${T[config.labelsKey][index]}`;
        button.addEventListener('click', () => this.emit(config.event, index + 1));
        container.appendChild(button);
      });
    }

    setGuideStep(id, step) {
      const config = this.guideStepConfig(id);
      if (!config) return;
      const T = this.T();
      const steps = this.currentGuideSteps(id);
      this[config.stepKey] = Math.max(1, Math.min(steps.length, Number(step) || 1));
      const currentStep = this[config.stepKey];
      const content = steps[currentStep - 1];
      writeText(this.shadow.getElementById(`${config.prefix}-step-count`), T.stepCount(currentStep, steps.length));
      writeText(this.shadow.getElementById(`${config.prefix}-step-title`), content[0]);
      writeText(this.shadow.getElementById(`${config.prefix}-step-description`), content[1]);
      writeText(this.shadow.getElementById(`${config.prefix}-next-step`), currentStep === steps.length ? T.lastStep : T.nextStep);
      this.shadow.getElementById(`${config.prefix}-next-step`).disabled = currentStep === steps.length;
      this.shadow.querySelectorAll(`[data-${config.prefix}-step]`).forEach((button) => {
        if (Number(button.dataset[config.datasetKey]) === currentStep) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }

    currentSmsTestSteps() {
      return this.T().smsTestSteps;
    }

    setSmsTestPage(current) {
      this.smsTestCurrent = current || null;
      this.showSmsTest();
      this.updateSmsTestCurrent();
    }

    updateSmsTestCurrent() {
      const T = this.T();
      writeText(this.shadow.getElementById('sms-test-current'), this.smsTestCurrent ? T.currentSmsTest : T.smsTestNoForm);
      writeText(this.shadow.getElementById('sms-test-current-value'), T.smsTestValue);
      this.setSmsTestStep(this.smsTestStep);
    }

    renderSmsTestStepTabs() {
      this.renderGuideStepTabs('sms-test');
    }

    setSmsTestStep(step) {
      this.setGuideStep('sms-test', step);
    }

    currentSmppSteps() {
      return this.T().smppSteps;
    }

    setSmppPage(current) {
      this.smppCurrent = current || null;
      this.showSmpp();
      this.updateSmppCurrent();
    }

    updateSmppCurrent() {
      const T = this.T();
      writeText(this.shadow.getElementById('smpp-current'), this.smppCurrent ? T.currentSmpp : T.smppNoForm);
      writeText(this.shadow.getElementById('smpp-current-value'), T.smppValue);
      this.setSmppStep(this.smppStep);
    }

    renderSmppStepTabs() {
      this.renderGuideStepTabs('smpp-settings');
    }

    setSmppStep(step) {
      this.setGuideStep('smpp-settings', step);
    }

    replaceOptions(select, values, preferred, label) {
      select.replaceChildren();
      values.forEach((value) => {
        const option = document.createElement('option');
        option.value = String(value);
        option.textContent = label(value);
        select.appendChild(option);
      });
      if (values.includes(Number(preferred))) select.value = String(preferred);
    }

    renderSlots(preferredSlot) {
      const port = Number(this.portSelect.value);
      const slots = this.controls.filter((control) => control.port === port).map((control) => ({ value: control.slot, label: control.slotLabel }));
      this.slotSelect.replaceChildren();
      const T = this.T();
      slots.forEach((slot) => {
        const option = document.createElement('option');
        option.value = String(slot.value);
        option.textContent = T.slotOption(slot.label);
        this.slotSelect.appendChild(option);
      });
      if (slots.some((slot) => slot.value === Number(preferredSlot))) this.slotSelect.value = String(preferredSlot);
      this.updateCurrentValue();
    }

    getSelection() {
      return { port: Number(this.portSelect.value), slot: Number(this.slotSelect.value), value: this.imeiInput.value.trim() };
    }

    getBatchSelection() {
      return {
        prefix: this.batchPrefix.value.trim(),
        scope: this.batchScope.value,
        startPort: Number(this.batchStartPort.value),
        endPort: Number(this.batchEndPort.value),
        slotCount: Number(this.batchSlotCount.value)
      };
    }

    updateBatchTargetSummary() {
      const T = this.T();
      const selection = this.getBatchSelection();
      const target = this.shadow.getElementById('batch-target');
      if (!selection.startPort || !selection.endPort || !selection.slotCount) {
        target.textContent = T.targetIncomplete;
        return;
      }
      const total = Math.max(0, selection.endPort - selection.startPort + 1) * selection.slotCount;
      target.textContent = T.targetSummary(selection.startPort, selection.endPort, selection.slotCount, total);
    }

    getSelectedControl() {
      const selection = this.getSelection();
      return this.controls.find((control) => control.port === selection.port && control.slot === selection.slot) || null;
    }

    selectTarget(port, slot) {
      if (Array.from(this.portSelect.options).some((option) => Number(option.value) === Number(port))) {
        this.portSelect.value = String(port);
        this.renderSlots(slot);
      }
    }

    updateCurrentValue() {
      const T = this.T();
      const control = this.getSelectedControl();
      this.shadow.getElementById('current-value').textContent = control ? (control.value || T.emptyValue) : T.notFound;
    }

    setWorkflow(workflow) {
      if (!this.T().workflows[workflow]) return;
      this.workflow = workflow;
      this.shadow.querySelectorAll('[data-workflow]').forEach((button) => button.classList.toggle('active', button.dataset.workflow === workflow));
      this.shadow.getElementById('change-form').hidden = workflow !== 'single';
      this.shadow.getElementById('batch-form').hidden = workflow !== 'batch';
      this.clearPreview();
      this.renderStepTabs();
      this.setStep(1);
    }

    renderStepTabs() {
      const T = this.T();
      const container = this.shadow.getElementById('steps');
      container.replaceChildren();
      T.workflows[this.workflow].forEach((_, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'step-tab';
        button.dataset.step = String(index + 1);
        button.textContent = `${index + 1} ${T.stepTabs[this.workflow][index]}`;
        button.addEventListener('click', () => this.emit('onStep', index + 1));
        container.appendChild(button);
      });
    }

    setStep(step) {
      const T = this.T();
      const steps = T.workflows[this.workflow];
      this.step = Math.max(1, Math.min(steps.length, Number(step) || 1));
      const content = steps[this.step - 1];
      this.shadow.getElementById('step-count').textContent = T.stepCount(this.step, steps.length);
      this.shadow.getElementById('step-title').textContent = content[0];
      this.shadow.getElementById('step-description').textContent = content[1];
      this.shadow.getElementById('next-step').textContent = this.step === steps.length ? T.lastStep : T.nextStep;
      this.shadow.getElementById('next-step').disabled = this.step === steps.length;
      this.shadow.querySelectorAll('[data-step]').forEach((button) => {
        if (Number(button.dataset.step) === this.step) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }

    setPreview(plan) {
      this.plan = { ...plan, kind: 'single' };
      this.shadow.getElementById('single-preview').hidden = false;
      this.shadow.getElementById('batch-preview').hidden = true;
      this.fillSinglePreview(this.plan);
      this.previewSection.hidden = false;
      this.executeButton.disabled = this.busy;
      this.setResult('info', this.T().resultPreview);
    }

    fillSinglePreview(plan) {
      const T = this.T();
      this.shadow.getElementById('preview-target').textContent = T.targetLine(plan.port, plan.slotLabel);
      this.shadow.getElementById('preview-before').textContent = plan.previousValue || T.emptyValue;
      this.shadow.getElementById('preview-after').textContent = plan.finalValue;
      const actionNote = plan.autoCompleted ? T.autoAppend : (plan.changed ? T.autoSaved : T.autoUnchanged);
      this.shadow.getElementById('auto-note').textContent = `${actionNote}${T.submitWhole}`;
      this.shadow.getElementById('cancel-preview').textContent = T.cancelPreview;
      this.executeButton.textContent = plan.attempted ? T.execRetry : (plan.changed ? T.execChange : T.execUnchanged);
    }

    setBatchPreview(plan) {
      this.plan = { ...plan, kind: 'batch' };
      this.updateBatchPreparationLock();
      this.shadow.getElementById('single-preview').hidden = true;
      this.shadow.getElementById('batch-preview').hidden = false;
      this.fillBatchPreview(this.plan);
      this.previewSection.hidden = false;
      this.executeButton.disabled = this.busy || !plan.changes.length;
      this.setResult('info', this.T().resultBatchPreview);
      this.previewSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    fillBatchPreview(plan) {
      const T = this.T();
      this.shadow.getElementById('batch-count').textContent = T.batchCount(plan.startPort, plan.endPort, plan.targetCount, plan.changes.length);
      const list = this.shadow.getElementById('batch-list');
      list.replaceChildren();
      plan.changes.forEach((change) => {
        const row = document.createElement('div');
        row.className = 'batch-row';
        row.textContent = `${change.port}.${change.slotLabel}  ${change.previousValue || T.emptyValue} → ${change.finalValue}`;
        list.appendChild(row);
      });
      this.shadow.getElementById('auto-note').textContent = T.batchAutoNote;
      this.shadow.getElementById('cancel-preview').textContent = T.cancelRestore;
      this.executeButton.textContent = plan.attempted ? T.execRetry : T.execBatch(plan.changes.length);
    }

    clearPreview() {
      this.plan = null;
      this.previewSection.hidden = true;
      this.executeButton.disabled = true;
      this.updateBatchPreparationLock();
    }

    markAttempted() {
      if (!this.plan) return;
      this.plan.attempted = true;
      this.executeButton.textContent = this.T().execRetry;
    }

    updateBatchPreparationLock() {
      const locked = Boolean(this.plan && this.plan.kind === 'batch');
      this.batchPrefix.disabled = this.busy || locked;
      this.batchScope.disabled = this.busy || locked;
      this.batchStartPort.disabled = this.busy || locked;
      this.batchEndPort.disabled = this.busy || locked;
      this.batchSlotCount.disabled = this.busy || locked;
      this.batchPrepareButton.disabled = this.busy || locked;
    }

    setBusy(busy) {
      this.busy = busy;
      this.shadow.querySelectorAll('[data-operation]').forEach((control) => { control.disabled = busy; });
      this.previewButton.disabled = busy;
      this.updateBatchPreparationLock();
      this.executeButton.disabled = busy || !this.plan;
      this.updateEtmsLock();
      this.updateEimsLock();
    }

    setResult(status, message) {
      this.resultElement.className = `result ${status}`;
      this.resultElement.textContent = message;
      this.resultElement.hidden = false;
    }

    toggle(show) {
      const shouldShow = typeof show === 'boolean' ? show : this.host.hidden;
      this.host.hidden = !shouldShow;
      if (!shouldShow) {
        this.hidePreview();
        this.setMoveMode(false);
        this.closeFan();
        this.emit('onGuidanceHidden');
      }
    }
  }

  root.SkylinePanel = SkylinePanel;
})(typeof globalThis !== 'undefined' ? globalThis : this);
