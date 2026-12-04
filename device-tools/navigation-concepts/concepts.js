(() => {
  'use strict';

  const GROUPS = [
    { id: 'mobile', name: '移动设置' },
    { id: 'sms', name: '短信设置' },
    { id: 'voice', name: '语音设置' },
    { id: 'sys', name: '系统设置' },
    { id: 'docs', name: '助手资源' }
  ];

  const MODULES = [
    {
      id: 'imei', group: 'mobile', short: 'IMEI', name: 'IMEI 修改', menu: 'Mobile Setting', cap: 'act', capName: '代操作',
      path: '移动设置 → Mobile Setting', desc: '单个或批量修改端口 IMEI，先核对预览，再确认提交。',
      warning: '确认前请核对端口与槽位；本原型不会提交真实修改。',
      tips: ['支持单个修改与批量生成', '密码以外的真实配置不会被改动'], doc: 'SK 系列语音网关说明书 · Mobile Setting',
      fields: [
        { label: '端口:', value: '1', options: ['1', '2', '3', '4'] },
        { label: '槽位:', value: '01', options: ['01', '02', '03'] },
        { label: '当前 IMEI:', value: '867383058252281', readonly: true },
        { label: '新 IMEI:', value: '867383051234567', tip: '14 / 15 位数字' }
      ]
    },
    {
      id: 'eims-settings', group: 'sms', short: 'EIMS', name: 'EIMS 注册', menu: 'EIMS 设置', cap: 'act', capName: '代操作',
      path: '短信设置 → EIMS 设置', desc: '读取并核对真实注册表单，确认后由助手代点 Submit。',
      warning: '提交后必须保存并重启，注册状态才会显示。',
      tips: ['密码只检查是否填写，不读取、不显示', '状态回读为 OK 才判定注册成功'], doc: 'SK Gateway User Manual · EIMS Settings',
      fields: [
        { label: '服务器类型:', value: 'EIMS', options: ['NONE', 'EIMS', 'EMDA'] },
        { label: '服务器地址:', value: 'eims.example.com', tip: '如需指定端口，请加端口' },
        { label: 'UDP/TCP:', value: 'TCP', options: ['UDP', 'TCP'] },
        { label: '用户名:', value: 'eimsUser' },
        { label: '密码:', value: 'secret', password: true },
        { label: '注册状态:', value: '保存重启后读取', readonly: true }
      ]
    },
    {
      id: 'sms-control', group: 'sms', short: 'SMS', name: 'SMS 控制', menu: 'SMS 控制', cap: 'nav', capName: '仅导航',
      path: '短信设置 → SMS 控制', desc: '按卡限制短信发送数量；达到限额后可按规则换卡。',
      warning: '此模块只打开真实页面，参数由你手动修改。',
      tips: ['先阅读当前发送限额', '达到限额后的换卡行为以设备配置为准'], doc: 'SK Gateway User Manual · SMS Control',
      fields: [
        { label: '短信发送:', value: '启用', options: ['启用', '停用'] },
        { label: '每日限额:', value: '100', tip: '每条 SIM 卡' },
        { label: '达到限额:', value: '切换到下一张卡', options: ['切换到下一张卡', '停止发送'] }
      ]
    },
    {
      id: 'call-duration', group: 'voice', short: '时长', name: '呼叫时长限制', menu: 'Call Duration Limit', cap: 'nav', capName: '仅导航',
      path: '语音设置 → Call Duration Limit', desc: '按通话时长限制呼叫，进入真实页面查看和修改参数。',
      warning: '修改前请确认时长单位与适用端口。',
      tips: ['仅提供菜单导航与字段说明', ' Submit 由你在设备页面手动点击'], doc: 'SK 系列语音网关说明书 · Call Duration Limit',
      fields: [
        { label: '控制开关:', value: '启用', options: ['启用', '停用'] },
        { label: '时长上限:', value: '60', tip: '单位：秒' },
        { label: '适用端口:', value: '全部端口', options: ['全部端口', '端口 1'] }
      ]
    },
    {
      id: 'call-count', group: 'voice', short: '呼叫', name: '呼叫次数限制', menu: 'Call Num Control', cap: 'nav', capName: '仅导航',
      path: '语音设置 → Call Num Control', desc: '按呼叫次数限制端口；未接通的呼叫也会计入次数。',
      warning: '未接通也计数；达到限额会锁卡。',
      tips: ['先确认计数周期', '锁卡后需在真实页面检查端口状态'], doc: 'SK 系列语音网关说明书 · Call Num Control',
      fields: [
        { label: '控制开关:', value: '启用', options: ['启用', '停用'] },
        { label: '次数上限:', value: '20', tip: '未接通也计数' },
        { label: '统计周期:', value: '每天', options: ['每小时', '每天', '每月'] }
      ]
    },
    {
      id: 'talk-numbers', group: 'voice', short: '通话', name: '通话次数限制', menu: 'Talk Number Settings', cap: 'nav', capName: '仅导航',
      path: '语音设置 → Talk Number Settings', desc: '按已接通的通话计数；与呼叫次数限制的统计口径不同。',
      warning: '仅接通后计数；达到限额会锁卡。',
      tips: ['注意与 Call Num Control 的区别', '真实菜单位置显示在上方路径中'], doc: 'SK 系列语音网关说明书 · Talk Number Settings',
      fields: [
        { label: '控制开关:', value: '启用', options: ['启用', '停用'] },
        { label: '通话上限:', value: '20', tip: '仅接通后计数' },
        { label: '统计周期:', value: '每天', options: ['每小时', '每天', '每月'] }
      ]
    },
    {
      id: 'call-control', group: 'voice', short: '流量', name: '呼叫流量限制', menu: 'Call Ctrl Settings', cap: 'nav', capName: '仅导航',
      path: '语音设置 → Call Ctrl Settings', desc: '查看并调整呼叫行为控制参数，助手只负责定位真实菜单。',
      warning: '此模块不会自动修改或提交设备配置。',
      tips: ['参数含义可查看完整手册', '保存与重启仍需手动完成'], doc: 'SK 系列语音网关说明书 · Call Ctrl Settings',
      fields: [
        { label: '控制开关:', value: '启用', options: ['启用', '停用'] },
        { label: '流量上限:', value: '100', tip: '以真实页面单位为准' },
        { label: '适用端口:', value: '全部端口', options: ['全部端口', '端口 1'] }
      ]
    },
    {
      id: 'etms-registration', group: 'sys', short: 'ETMS', name: 'ETMS 注册', menu: 'User & Device', cap: 'act', capName: '代操作',
      path: '系统设置 → User & Device', desc: '读取设备网管注册表单，预览后确认提交，并回读注册状态。',
      warning: '密码只检查是否填写；不会进入扩展或预览内容。',
      tips: ['服务器类型必须选择 ETMS', '注册状态回读为 OK 才判定成功'], doc: 'ETMS API · User & Device Registration',
      fields: [
        { label: '服务器类型:', value: 'ETMS', options: ['NONE', 'ETMS'] },
        { label: '服务器地址:', value: 'etms.example.com' },
        { label: '端口:', value: '8080' },
        { label: '账号:', value: 'device-admin' },
        { label: '密码:', value: 'secret', password: true },
        { label: '注册状态:', value: 'OK', readonly: true }
      ]
    },
    {
      id: 'save-reboot', group: 'sys', short: '重启', name: '保存 / 重启', menu: 'Save and Reboot', cap: 'loc', capName: '仅定位',
      path: '系统设置 → Save and Reboot', desc: '只展开并定位真实菜单，保存和重启始终由你手动执行。',
      warning: '助手绝不会自动保存或重启设备。',
      tips: ['先确认需要保存的配置已提交', '重启期间设备会暂时断开连接'], doc: 'SK Gateway User Manual · Save and Reboot', fields: []
    },
    {
      id: 'docs-center', group: 'docs', short: '文档', name: '设备文档中心', menu: '', cap: 'doc', capName: '离线阅读',
      path: '面板内离线阅读，不打开设备页面', desc: '检索内置手册，按目录定位章节，并直达原件对应页码。',
      warning: '这里展示的是原型章节摘要，不会打开真实 PDF。',
      tips: ['手册内容随扩展离线打包', '支持按设备类型过滤文档'], doc: '设备文档中心 · 目录与全文检索', fields: []
    }
  ];

  const byId = (id) => MODULES.find((item) => item.id === id) || MODULES[1];
  const el = (tag, className, text) => {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  };
  const makeButton = (className, text, handler) => {
    const item = el('button', className, text);
    item.type = 'button';
    if (handler) item.addEventListener('click', handler);
    return item;
  };

  function stepsFor(module) {
    if (module.id === 'eims-settings') return [
      ['确认 EIMS 区块', '只在“基本设置”的 EIMS 注册区块操作，避免改动其他服务配置。'],
      ['选择 EIMS', '服务器类型必须选为 EIMS；NONE 或 EMDA 不能生成注册预览。'],
      ['填写注册信息', '在真实表单填写服务器、协议和账号；密码不会进入扩展。'],
      ['预览并提交', '核对预览后确认，助手代点设备页面上的真实 Submit。'],
      ['保存并重启', '只定位 Save and Reboot 菜单，由你手动保存并重启。'],
      ['回读注册状态', '设备恢复后回读注册状态，显示 OK 才判定成功。']
    ];
    if (module.id === 'imei') return [
      ['选择修改方式', '选择单个修改或批量生成，再确定需要处理的端口范围。'],
      ['选择端口槽位', '确认目标端口与槽位，读取修改前的 IMEI。'],
      ['填写新 IMEI', '输入 14 或 15 位数字；批量模式先生成完整变更清单。'],
      ['核对变更预览', '逐项核对目标、原值与新值，确认没有选错端口。'],
      ['确认并提交', '确认预览后才调用真实页面提交；本原型只演示流程。'],
      ['保存并重启', '按提醒定位真实保存重启菜单，由你手动完成。']
    ];
    if (module.id === 'etms-registration') return [
      ['确认注册区块', '在 User & Device 页面确认 ETMS 注册区域。'],
      ['选择 ETMS', '将真实表单的服务器类型设置为 ETMS。'],
      ['填写连接信息', '填写服务器、端口和账号；密码只检查是否已填写。'],
      ['预览并提交', '核对非密码字段，确认后代点真实 Submit。'],
      ['等待状态更新', '等待设备处理注册请求，不重复提交。'],
      ['回读注册状态', '真实页面回读为 OK 才判定注册成功。']
    ];
    if (module.id === 'save-reboot') return [
      ['打开系统设置', '展开设备真实的系统设置菜单。'],
      ['定位保存重启', '找到 Save and Reboot，不自动点击任何执行按钮。'],
      ['确认待保存配置', '先检查需要保留的配置是否已在各功能页提交。'],
      ['手动保存', '由你在真实页面点击 Save，助手不会代操作。'],
      ['手动重启', '确认业务可以中断后，由你手动点击 Reboot。'],
      ['等待设备恢复', '等待设备重新上线，再检查配置和注册状态。']
    ];
    if (module.id === 'docs-center') return [
      ['选择设备类型', '按短信或语音设备过滤适用文档。'],
      ['输入检索词', '输入功能名、参数或问题关键字。'],
      ['查看命中章节', '检查 snippet 与来源，选择对应手册章节。'],
      ['阅读目录', '也可以从文档目录逐级定位章节。'],
      ['打开原件页码', '在真实扩展中会直达打包 PDF 的对应页。'],
      ['返回功能指导', '读完说明后返回当前功能继续操作。']
    ];
    return [
      ['确认真实菜单', `核对当前位置为 ${module.path}。`],
      ['读取当前配置', '先阅读设备页面已有参数，不要直接覆盖。'],
      ['理解统计口径', module.warning],
      ['手动调整参数', '此功能只提供导航与说明，参数由你在真实页面修改。'],
      ['手动 Submit', '核对参数后，由你点击设备真实 Submit。'],
      ['按需保存重启', '如页面提示需要重启，再前往 Save and Reboot 手动完成。']
    ];
  }

  function buildDevice(stage, openModule, previewModule, showToast) {
    const host = stage.querySelector('[data-device]');
    host.replaceChildren();
    const shell = el('div', 'device-shell');
    const brand = el('div', 'device-brand', 'SKYLINE');
    const status = el('div', 'device-status');
    status.append(el('span', 'device-model', 'SK 32-4G · Firmware V8.5'), el('span', 'device-connected', '已连接真实页面 · 演示'));
    const menu = el('nav', 'device-menu');
    menu.setAttribute('aria-label', '设备真实菜单演示');
    GROUPS.filter((group) => group.id !== 'docs').forEach((group) => {
      menu.appendChild(el('div', 'device-group-label', group.name));
      MODULES.filter((module) => module.group === group.id).forEach((module) => {
        const wrap = el('div', 'menu-item-wrap');
        wrap.dataset.menuWrap = module.id;
        const main = makeButton('menu-main', module.menu, () => openModule(module.id));
        main.dataset.menuId = module.id;
        main.title = module.path;
        const mark = makeButton('native-mark', '✦', () => openModule(module.id));
        mark.dataset.markId = module.id;
        mark.title = `${module.name}：查看助手说明`;
        mark.setAttribute('aria-label', `预览 ${module.name} 助手说明`);
        mark.addEventListener('mouseenter', () => previewModule(module.id));
        mark.addEventListener('focus', () => previewModule(module.id));
        wrap.append(main, mark);
        menu.appendChild(wrap);
      });
    });
    const main = el('main', 'device-main');
    const path = el('div', 'device-path');
    path.dataset.devicePath = '';
    const body = el('div', 'device-body');
    const info = el('section', 'device-infobox');
    info.dataset.deviceInfo = '';
    body.appendChild(info);
    main.append(path, body);
    shell.append(brand, status, menu, main);
    host.appendChild(shell);

    stage.querySelectorAll('[data-device-action]').forEach((button) => button.remove());
    return {
      setModule(module) {
        path.textContent = `当前路径：${module.path}`;
        menu.querySelectorAll('[data-menu-id]').forEach((button) => {
          const active = button.dataset.menuId === module.id;
          button.classList.toggle('active', active);
          if (active) button.setAttribute('aria-current', 'page');
          else button.removeAttribute('aria-current');
        });
        menu.querySelectorAll('[data-mark-id]').forEach((button) => button.classList.toggle('active', button.dataset.markId === module.id));
        info.replaceChildren();
        const head = el('div', 'device-info-head');
        head.append(el('span', '', module.id === 'docs-center' ? '设备文档中心' : '基本设置'), el('span', '', module.short));
        const content = el('div', 'device-info-body');
        if (module.id === 'save-reboot') {
          content.appendChild(el('div', 'device-safety', '保存会写入当前配置；重启会暂时中断设备业务。两个按钮都只展示外观，不会在原型中执行。'));
          const actions = el('div', 'device-actions');
          actions.append(
            makeButton('device-btn', 'Save', () => showToast('原型演示：不会保存真实设备配置')),
            makeButton('device-btn', 'Reboot', () => showToast('原型演示：不会重启真实设备'))
          );
          content.appendChild(actions);
        } else if (module.id === 'docs-center') {
          content.appendChild(el('div', 'device-safety', '文档中心在助手面板内运行，不改变设备页面。可从目录进入章节，或按“锁卡、注册、IMEI”等关键词检索。'));
        } else {
          module.fields.forEach((field, index) => {
            const row = el('div', 'device-field');
            const label = el('label', '', field.label);
            const id = `device-${module.id}-${index}`;
            label.htmlFor = id;
            let control;
            if (field.options) {
              control = document.createElement('select');
              field.options.forEach((value) => {
                const option = el('option', '', value);
                option.value = value;
                if (value === field.value) option.selected = true;
                control.appendChild(option);
              });
            } else if (field.readonly) {
              control = el('div', 'device-value', field.value);
            } else {
              control = document.createElement('input');
              control.value = field.value;
              if (field.password) control.type = 'password';
            }
            control.id = id;
            row.append(label, control, el('span', 'field-tip', field.tip || ''));
            content.appendChild(row);
          });
          const actions = el('div', 'device-actions');
          actions.append(
            makeButton('device-btn', 'Submit', () => showToast('原型演示：不会提交真实设备配置')),
            makeButton('device-btn', 'Reset', () => {
              device.setModule(module);
              showToast('已还原当前演示表单');
            })
          );
          content.appendChild(actions);
        }
        info.append(head, content);
      },
      highlight() {
        info.classList.remove('attention');
        void info.offsetWidth;
        info.classList.add('attention');
        info.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      },
      clearHighlight() { info.classList.remove('attention'); }
    };
  }

  function makePanel(className, title, onClose) {
    const panel = el('section', `panel ${className}`);
    const head = el('header', 'panel-head');
    const heading = el('span', 'panel-title', title);
    const tools = el('span', 'panel-tools');
    tools.append(el('span', 'panel-lang', '中 | EN'));
    if (onClose) {
      const close = makeButton('panel-close', '×', onClose);
      close.title = '收起此面板';
      close.setAttribute('aria-label', '收起此面板');
      tools.appendChild(close);
    }
    head.append(heading, tools);
    const body = el('div', 'panel-body panel-scroll');
    panel.append(head, body);
    return { panel, head, heading, body };
  }

  const NAV_PIN_KEY = 'skyline.prototype.navigation-pinned';
  function readNavPinned() {
    try {
      const saved = window.localStorage.getItem(NAV_PIN_KEY);
      return saved === null ? true : saved === 'true';
    } catch (_) {
      return true;
    }
  }
  function saveNavPinned(value) {
    try { window.localStorage.setItem(NAV_PIN_KEY, String(value)); } catch (_) {}
  }

  function init(stage) {
    const concept = stage.dataset.concept;
    const ui = stage.querySelector('[data-ui]');
    const toastNode = stage.querySelector('[data-toast]');
    let toastTimer;
    const state = stage.__demoState || {
      previewId: 'eims-settings', activeId: 'eims-settings', mode: 'preview', step: 0, query: '',
      drawerOpen: true, contextVisible: true, previewVisible: true, navVisible: true,
      navPinned: readNavPinned(),
      quickOpen: false, pinned: new Set(['imei', 'etms-registration', 'eims-settings', 'save-reboot'])
    };
    if (typeof state.navPinned !== 'boolean') state.navPinned = readNavPinned();
    stage.__demoState = state;

    function showToast(text) {
      clearTimeout(toastTimer);
      toastNode.textContent = text;
      toastNode.hidden = false;
      toastTimer = setTimeout(() => { toastNode.hidden = true; }, 2300);
    }

    let device;
    let nav;
    let navPinButton;
    let previewPanelHost;
    let contextHost;
    let drawerHandle;
    let fab;
    let quickMenu;

    function canPinNavigation() {
      return concept === 'drawer' && stage.clientWidth > 900;
    }

    function isNavigationPinEffective() {
      return state.navPinned && canPinNavigation();
    }

    function previewModule(id) {
      if (state.mode === 'guide' && (concept === 'native' || isNavigationPinEffective())) return;
      if (state.mode === 'docs' && id !== 'docs-center') state.mode = 'preview';
      state.previewId = id;
      if (concept === 'inspector') state.previewVisible = true;
      else state.contextVisible = true;
      renderContext();
      refreshRows();
      renderVisibility();
    }

    function openModule(id) {
      const module = byId(id);
      state.activeId = id;
      state.previewId = id;
      state.step = 0;
      state.quickOpen = false;
      if (id === 'docs-center') {
        state.mode = 'docs';
      } else {
        state.mode = 'guide';
      }
      if (concept === 'drawer') state.drawerOpen = isNavigationPinEffective();
      if (concept === 'inspector') {
        state.navVisible = id === 'docs-center';
        state.previewVisible = id === 'docs-center';
      }
      state.contextVisible = true;
      device.setModule(module);
      refreshRows();
      renderContext();
      renderVisibility();
      showToast(id === 'docs-center' ? '已打开文档中心演示' : `已打开「${module.name}」指导演示`);
    }

    function showHome() {
      state.mode = 'preview';
      state.step = 0;
      state.previewId = state.activeId;
      state.contextVisible = true;
      if (concept === 'drawer') state.drawerOpen = true;
      if (concept === 'inspector') {
        state.navVisible = true;
        state.previewVisible = true;
      }
      device.clearHighlight();
      renderContext();
      refreshRows();
      renderVisibility();
    }

    function showDoc(id) {
      state.previewId = id;
      state.mode = 'docs';
      state.contextVisible = true;
      if (concept === 'inspector') state.previewVisible = true;
      renderContext();
      renderVisibility();
    }

    function buildPreview(module) {
      const fragment = document.createDocumentFragment();
      const heading = el('div', 'preview-heading');
      heading.append(el('h2', '', module.name), el('span', `capability-badge ${module.cap}`, module.capName));
      fragment.appendChild(heading);
      fragment.appendChild(el('p', 'preview-path', module.path));
      fragment.appendChild(el('p', 'preview-desc', module.desc));
      fragment.appendChild(el('p', 'key-warning', module.warning));
      fragment.appendChild(el('span', 'detail-label', '你会获得'));
      const tips = el('ul', 'preview-tips');
      module.tips.forEach((tip) => tips.appendChild(el('li', '', tip)));
      fragment.appendChild(tips);
      const actions = el('div', 'action-stack');
      if (concept !== 'inspector') {
        actions.appendChild(makeButton('btn-primary', module.id === 'docs-center' ? '打开文档中心' : '进入并开始指导', () => openModule(module.id)));
      }
      actions.appendChild(makeButton('btn-secondary', '查看完整章节摘要', () => showDoc(module.id)));
      fragment.appendChild(actions);
      fragment.appendChild(el('p', 'preview-hint', concept === 'inspector'
        ? '点击右侧功能名直接进入；说明卡会保持当前选择。'
        : '悬停只预览，点击后才进入真实功能演示。'));
      return fragment;
    }

    function buildDoc(module) {
      const fragment = document.createDocumentFragment();
      fragment.appendChild(makeButton('text-button back-link', '← 返回功能说明', () => {
        state.mode = 'preview';
        renderContext();
      }));
      const paper = el('article', 'doc-paper');
      paper.appendChild(el('span', 'doc-source', module.doc));
      paper.appendChild(el('h3', '', module.name));
      paper.appendChild(el('p', '', module.desc));
      const list = el('ul');
      [module.warning, ...module.tips].forEach((text) => list.appendChild(el('li', '', text)));
      paper.appendChild(list);
      paper.appendChild(el('p', '', '真实实现中，此处可继续打开扩展内置 PDF 的对应页码；对比原型仅展示信息层级。'));
      fragment.appendChild(paper);
      return fragment;
    }

    function buildGuide(module) {
      const fragment = document.createDocumentFragment();
      fragment.appendChild(makeButton('text-button back-link', concept === 'native' ? '← 返回菜单说明' : '← 返回功能列表', showHome));
      const summary = el('div', 'guide-summary');
      summary.append(el('h2', '', `${module.name}指导`), el('p', '', module.path));
      fragment.appendChild(summary);
      const steps = stepsFor(module);
      const progress = el('nav', 'step-progress');
      progress.setAttribute('aria-label', '操作步骤');
      steps.forEach((step, index) => {
        const button = makeButton(index < state.step ? 'done' : (index === state.step ? 'current' : ''), String(index + 1), () => {
          state.step = index;
          device.clearHighlight();
          renderContext();
        });
        button.title = step[0];
        if (index === state.step) button.setAttribute('aria-current', 'step');
        progress.appendChild(button);
      });
      fragment.appendChild(progress);
      const current = el('section', 'guide-current');
      current.append(
        el('span', 'guide-count', `第 ${state.step + 1} 步，共 ${steps.length} 步`),
        el('h3', '', steps[state.step][0]),
        el('p', '', steps[state.step][1])
      );
      const actions = el('div', 'guide-actions');
      actions.append(
        makeButton('text-button', '定位本步', () => {
          device.highlight();
          showToast('已在设备页面标出本步位置（演示）');
        }),
        makeButton('text-button', state.step === steps.length - 1 ? '回到第一步' : '下一步 →', () => {
          state.step = state.step === steps.length - 1 ? 0 : state.step + 1;
          device.clearHighlight();
          renderContext();
        })
      );
      current.appendChild(actions);
      fragment.appendChild(current);
      fragment.appendChild(el('p', 'guide-note', module.cap === 'act'
        ? '只有确认预览后才可能代操作；保存重启始终手动完成。'
        : '此功能不自动提交配置，请在设备真实页面手动操作。'));
      return fragment;
    }

    function renderContext() {
      const module = byId(state.mode === 'guide' ? state.activeId : state.previewId);
      if (concept === 'inspector' && state.mode === 'preview' || concept === 'inspector' && state.mode === 'docs') {
        previewPanelHost.replaceChildren();
        const view = makePanel('shared-preview', state.mode === 'docs' ? '手册章节摘要' : '功能说明', () => {
          state.previewVisible = false;
          renderVisibility();
        });
        view.body.appendChild(state.mode === 'docs' ? buildDoc(module) : buildPreview(module));
        previewPanelHost.appendChild(view.panel);
        contextHost.replaceChildren();
        return;
      }
      contextHost.replaceChildren();
      const title = state.mode === 'guide' ? `${module.name}指导` : (state.mode === 'docs' ? '手册章节摘要' : (concept === 'native' ? '菜单助手' : '功能预览'));
      const view = makePanel(concept === 'native' ? 'native-context' : 'context-panel', title, () => {
        state.contextVisible = false;
        device.clearHighlight();
        renderVisibility();
      });
      if (state.mode === 'guide') view.body.appendChild(buildGuide(module));
      else if (state.mode === 'docs') view.body.appendChild(buildDoc(module));
      else view.body.appendChild(buildPreview(module));
      contextHost.appendChild(view.panel);
      if (concept === 'inspector') previewPanelHost.replaceChildren();
    }

    function renderRows() {
      if (!nav) return;
      const needle = nav.search.value.trim().toLowerCase();
      nav.list.replaceChildren();
      let any = false;
      GROUPS.forEach((group) => {
        const modules = MODULES.filter((module) => module.group === group.id).filter((module) => {
          const haystack = [module.name, module.short, module.path, module.desc, module.warning, ...module.tips].join(' ').toLowerCase();
          return !needle || haystack.includes(needle);
        });
        if (!modules.length) return;
        any = true;
        const groupNode = el('section', 'module-group');
        const head = el('div', 'module-group-head');
        head.append(el('span', '', group.name), el('span', 'group-count', String(modules.length)));
        const body = el('div', 'module-group-body');
        modules.forEach((module) => {
          const row = el('div', 'module-row');
          row.dataset.rowId = module.id;
          row.classList.toggle('previewing', state.previewId === module.id);
          const open = makeButton('module-open', '', () => openModule(module.id));
          open.dataset.openId = module.id;
          open.append(el('span', `cap-code ${module.cap}`, module.cap === 'act' ? '代' : module.cap === 'loc' ? '位' : module.cap === 'doc' ? '阅' : '导'), el('span', 'module-name', module.name));
          open.title = `${module.name} · ${module.capName}`;
          const pin = makeButton(`pin-btn${state.pinned.has(module.id) ? ' pinned' : ''}`, state.pinned.has(module.id) ? '✓' : '＋', () => {
            if (state.pinned.has(module.id)) state.pinned.delete(module.id);
            else state.pinned.add(module.id);
            refreshPins();
            showToast(state.pinned.has(module.id) ? `已固定「${module.name}」` : `已取消固定「${module.name}」`);
          });
          pin.dataset.pinId = module.id;
          pin.title = state.pinned.has(module.id) ? '从扇形移除' : '添加到扇形';
          pin.setAttribute('aria-label', pin.title);
          row.addEventListener('mouseenter', () => previewModule(module.id));
          row.addEventListener('focusin', () => previewModule(module.id));
          open.addEventListener('keydown', (event) => moveFocus(event, open));
          row.append(open, pin);
          body.appendChild(row);
        });
        groupNode.append(head, body);
        nav.list.appendChild(groupNode);
      });
      nav.empty.hidden = any;
      refreshPins();
    }

    function moveFocus(event, current) {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const buttons = [...nav.list.querySelectorAll('.module-open')];
      const index = buttons.indexOf(current);
      let next = index;
      if (event.key === 'ArrowDown') next = Math.min(buttons.length - 1, index + 1);
      if (event.key === 'ArrowUp') next = Math.max(0, index - 1);
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = buttons.length - 1;
      if (next !== index) {
        event.preventDefault();
        buttons[next].focus();
      }
    }

    function refreshPins() {
      if (!nav) return;
      nav.panel.querySelectorAll('[data-pin-id]').forEach((button) => {
        const on = state.pinned.has(button.dataset.pinId);
        button.classList.toggle('pinned', on);
        button.textContent = on ? '✓' : '＋';
        button.title = on ? '从扇形移除' : '添加到扇形';
        button.setAttribute('aria-label', button.title);
      });
    }

    function refreshRows() {
      if (!nav) return;
      nav.panel.querySelectorAll('[data-row-id]').forEach((row) => row.classList.toggle('previewing', row.dataset.rowId === state.previewId));
    }

    function syncNavPinButton() {
      if (!navPinButton) return;
      const wideEnough = canPinNavigation();
      navPinButton.textContent = state.navPinned ? '已固定' : '固定';
      navPinButton.disabled = !wideEnough;
      navPinButton.setAttribute('aria-pressed', String(state.navPinned));
      navPinButton.title = !wideEnough
        ? (state.navPinned ? '已记住固定偏好，宽屏下生效；窄屏暂时自动收起' : '宽屏下可固定左侧导航')
        : (state.navPinned ? '取消固定：进入功能后自动收起左侧导航' : '固定导航：进入功能后保留左侧列表，方便连续切换');
    }

    function buildNavigation() {
      const view = makePanel(concept === 'drawer' ? 'drawer-panel' : 'inspector-panel', '功能导航', concept === 'drawer' ? () => {
        state.drawerOpen = false;
        renderVisibility();
      } : null);
      navPinButton = null;
      if (concept === 'drawer') {
        navPinButton = makeButton('nav-pin', '固定', () => {
          state.navPinned = !state.navPinned;
          saveNavPinned(state.navPinned);
          if (state.mode === 'guide' && !state.navPinned) state.drawerOpen = false;
          syncNavPinButton();
          renderVisibility();
          showToast(state.navPinned ? '左侧导航已固定，点击功能即可连续切换指导' : '已恢复自动收起');
        });
        navPinButton.id = `nav-pin-${concept}`;
        navPinButton.dataset.navPin = 'true';
        const tools = view.head.querySelector('.panel-tools');
        tools.insertBefore(navPinButton, tools.firstChild);
        syncNavPinButton();
      }
      const strip = el('div', 'connection-strip');
      strip.append(el('strong', '', '● 语音设备'), el('span', '', 'GoIP · 已连接'));
      const searchBox = el('div', 'search-box');
      const search = document.createElement('input');
      search.id = `module-search-${concept}`;
      search.type = 'search';
      search.placeholder = '搜索名称、路径或说明…';
      search.value = state.query || '';
      search.setAttribute('aria-label', '搜索功能');
      searchBox.appendChild(search);
      const hint = el('p', 'search-hint', '↑ ↓ 选择 · Enter 进入 · Esc 清空');
      const list = el('div', 'module-list');
      const empty = el('div', 'no-results', '没有匹配的功能，试试“注册”或“锁卡”。');
      empty.hidden = true;
      const foot = el('p', 'panel-footnote', '代 = 确认后代操作　导 = 仅导航\n位 = 仅定位　阅 = 离线阅读');
      foot.style.whiteSpace = 'normal';
      view.body.append(strip, searchBox, hint, list, empty, foot);
      nav = { ...view, search, list, empty };
      search.addEventListener('input', () => {
        state.query = search.value;
        renderRows();
      });
      search.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === 'Enter') {
          const first = list.querySelector('.module-open');
          if (!first) return;
          event.preventDefault();
          if (event.key === 'Enter') first.click();
          else first.focus();
        } else if (event.key === 'Escape') {
          if (search.value) {
            search.value = '';
            state.query = '';
            renderRows();
          } else if (concept === 'drawer') {
            state.drawerOpen = false;
            renderVisibility();
          }
        }
      });
      renderRows();
      return view.panel;
    }

    function buildQuickMenu() {
      quickMenu = el('div', 'quick-menu');
      quickMenu.appendChild(el('strong', '', '常用功能'));
      ['imei', 'etms-registration', 'eims-settings', 'save-reboot', 'docs-center'].forEach((id) => {
        quickMenu.appendChild(makeButton('', byId(id).name, () => openModule(id)));
      });
      quickMenu.hidden = true;
      return quickMenu;
    }

    function renderVisibility() {
      if (concept === 'drawer' && state.mode === 'guide' && !isNavigationPinEffective()) state.drawerOpen = false;
      syncNavPinButton();
      stage.classList.toggle('drawer-is-open', concept === 'drawer' && state.drawerOpen);
      if (nav) {
        nav.panel.hidden = concept === 'drawer' ? !state.drawerOpen : !state.navVisible;
        if (concept === 'inspector') nav.panel.hidden = !state.navVisible;
      }
      if (drawerHandle) drawerHandle.hidden = state.drawerOpen;
      if (concept === 'inspector') {
        previewPanelHost.hidden = !state.previewVisible || !state.navVisible && state.mode !== 'guide';
        contextHost.hidden = !state.contextVisible || state.mode !== 'guide';
      } else {
        contextHost.hidden = !state.contextVisible;
      }
      if (fab) fab.setAttribute('aria-expanded', String(state.quickOpen));
      if (quickMenu) quickMenu.hidden = !state.quickOpen;
    }

    function setup() {
      ui.replaceChildren();
      stage.classList.remove('drawer-is-open');
      state.quickOpen = false;
      if (state.mode === 'guide') {
        state.drawerOpen = isNavigationPinEffective();
        state.navVisible = false;
        state.previewVisible = false;
        state.contextVisible = true;
      } else {
        state.drawerOpen = true;
        state.navVisible = true;
        state.previewVisible = true;
        state.contextVisible = true;
      }
      const navHost = el('div');
      contextHost = el('div');
      previewPanelHost = el('div');
      ui.append(navHost, previewPanelHost, contextHost);
      if (concept !== 'native') {
        nav = null;
        const panel = buildNavigation();
        navHost.appendChild(panel);
      } else {
        nav = null;
        fab = makeButton('fab-demo', 'SKYLINE', () => {
          state.quickOpen = !state.quickOpen;
          if (!state.contextVisible) {
            state.contextVisible = true;
            renderContext();
          }
          renderVisibility();
        });
        fab.setAttribute('aria-label', '打开常用功能');
        ui.appendChild(fab);
        ui.appendChild(buildQuickMenu());
      }
      if (concept === 'drawer') {
        drawerHandle = makeButton('drawer-handle', '功能导航', () => {
          state.drawerOpen = true;
          state.contextVisible = true;
          renderVisibility();
        });
        drawerHandle.setAttribute('aria-label', '展开功能导航');
        ui.appendChild(drawerHandle);
      } else drawerHandle = null;
      device.setModule(byId(state.activeId));
      renderContext();
      renderVisibility();
    }

    device = buildDevice(stage, openModule, previewModule, showToast);
    setup();
    stage.__refreshNavPin = renderVisibility;
    if (!stage.__navPinResizeBound) {
      stage.__navPinResizeBound = true;
      window.addEventListener('resize', () => stage.__refreshNavPin());
    }

    const reset = document.querySelector('[data-reset-demo]');
    if (reset && !reset.dataset.bound) {
      reset.dataset.bound = 'true';
      reset.addEventListener('click', () => window.location.reload());
    }
  }

  const LAYOUT_KEY = 'skyline.prototype.navigation-layout';
  const modeCopy = {
    drawer: '当前为左侧抽屉：可固定左栏连续切换，也可在浏览后自动收起。',
    inspector: '当前为右侧列表：位置不变，所有功能共用一张说明卡。'
  };

  function syncModeSwitch(stage) {
    document.querySelectorAll('[data-ui-mode]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.uiMode === stage.dataset.concept));
    });
    document.querySelectorAll('[data-mode-description]').forEach((node) => {
      node.textContent = modeCopy[stage.dataset.concept] || '';
    });
  }

  document.querySelectorAll('[data-ui-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      const stage = document.querySelector('.demo-stage[data-dual-mode]');
      if (!stage || stage.dataset.concept === button.dataset.uiMode) return;
      stage.dataset.concept = button.dataset.uiMode;
      try { window.localStorage.setItem(LAYOUT_KEY, stage.dataset.concept); } catch (_) {}
      init(stage);
      syncModeSwitch(stage);
    });
  });

  document.querySelectorAll('.demo-stage[data-concept]').forEach((stage) => {
    if (stage.hasAttribute('data-dual-mode')) {
      try {
        const saved = window.localStorage.getItem(LAYOUT_KEY);
        if (saved === 'drawer' || saved === 'inspector') stage.dataset.concept = saved;
      } catch (_) {}
    }
    init(stage);
    syncModeSwitch(stage);
  });
})();
