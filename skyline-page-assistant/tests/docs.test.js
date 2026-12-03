const test = require('node:test');
const assert = require('node:assert/strict');
const docs = require('../core/docs.js');

/* 假数据：覆盖中英文、章节标题/正文命中、设备族过滤。 */
const fakeData = {
  listDocs: () => [
    {
      id: 'voice-manual-cn',
      title: 'SK 系列语音网关说明书',
      file: 'voice.pdf',
      lang: 'zh',
      sections: [
        { title: '3.3.17 呼叫次数限制', level: 3, page: 42, text: '按每张SIM卡分别统计。累计达到限额锁卡，需手动复位。' },
        { title: '3.3.18 通话次数限制', level: 3, page: 43, text: '仅接通后计数。当日达到限额锁卡，次日清零。' }
      ]
    },
    {
      id: 'http-api-en',
      title: 'SKYLINE Gateway HTTP API',
      file: 'api.pdf',
      lang: 'en',
      sections: [
        { title: 'Send SMS', level: 2, page: 5, text: 'Use the send_sms command to send one SMS message.' }
      ]
    },
    {
      id: 'etms-api-en',
      title: 'ETMS API',
      file: 'etms.docx',
      lang: 'en',
      sections: [
        { title: 'Overview', level: 1, page: null, text: 'ETMS manages SMS devices remotely.' }
      ]
    }
  ]
};

const api = docs.createDocsApi(fakeData);

test('lists document metadata without section text and filters by device profile', () => {
  const all = api.listDocs();
  assert.equal(all.length, 3);
  assert.equal(all[0].charCount > 0, true);
  assert.equal(all[0].sectionCount, 2);
  assert.equal('text' in all[0], false, 'metadata must not embed full text');
  assert.equal(all[0].format, 'pdf');
  assert.equal(all[2].format, 'docx');

  assert.deepEqual(api.listDocs('voice').map((doc) => doc.id), ['voice-manual-cn', 'http-api-en']);
  assert.deepEqual(api.listDocs('sms').map((doc) => doc.id), ['http-api-en', 'etms-api-en']);
  assert.equal(api.listDocs('unknown').length, 3, 'unknown profile opens all docs');
});

test('search returns empty for blank queries and matches substrings case-insensitively', () => {
  assert.deepEqual(api.searchDocs(''), []);
  assert.deepEqual(api.searchDocs('   '), []);
  const hits = api.searchDocs('锁卡');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].docId, 'voice-manual-cn');
  assert.match(hits[0].snippet, /锁卡/);
  const en = api.searchDocs('send_sms');
  assert.equal(en.length, 1);
  assert.equal(en[0].sectionTitle, 'Send SMS');
  assert.equal(en[0].page, 5);
});

test('search AND-combines whitespace separated terms and ranks title hits first', () => {
  assert.equal(api.searchDocs('锁卡 不存在词').length, 0);
  assert.equal(api.searchDocs('接通 清零').length, 1);

  const hits = api.searchDocs('sms');
  assert.equal(hits.length, 2, 'title hit and text hit');
  assert.equal(hits[0].titleHit, true, 'title hit ranks before body hit');
  assert.equal(hits[1].titleHit, false);
});

test('search respects result limit and profile filter', () => {
  assert.equal(api.searchDocs('锁卡', { limit: 1 }).length, 1);
  assert.deepEqual(api.searchDocs('锁卡', { profile: 'sms' }), []);
  assert.equal(api.searchDocs('ETMS', { profile: 'sms' }).length, 1);
});

test('findSection locates sections by case-insensitive title hint', () => {
  assert.equal(api.findSection('voice-manual-cn', '3.3.18'), 1);
  assert.equal(api.findSection('voice-manual-cn', '呼叫次数'), 0);
  assert.equal(api.findSection('http-api-en', 'send sms'), 0);
  assert.equal(api.findSection('voice-manual-cn', '不存在'), -1);
  assert.equal(api.findSection('missing-doc', 'x'), -1);
  assert.equal(api.findSection('voice-manual-cn', ''), -1);
});

test('module summaries keep bilingual call limit help with doc references', () => {
  for (const id of Object.keys(docs.MODULE_SUMMARIES)) {
    const summary = api.getModuleSummary(id);
    assert.ok(summary, `${id} summary exists`);
    assert.equal(summary.zh.length, summary.en.length, `${id} zh/en line counts match`);
    assert.ok(summary.zh.every((line) => line.length > 0));
    assert.ok(summary.ref.docId);
    assert.ok(summary.ref.section);
  }
  assert.equal(api.getModuleSummary('imei').zh.length > 0, true);
  assert.equal(api.getModuleSummary('missing-module'), null);
});

test('empty or missing docs-data degrades to empty library instead of throwing', () => {
  const empty = docs.createDocsApi(null);
  assert.deepEqual(empty.listDocs(), []);
  assert.deepEqual(empty.searchDocs('锁卡'), []);
  assert.equal(empty.findSection('voice-manual-cn', '3.3.17'), -1);
  assert.ok(empty.getModuleSummary('call-count'), 'hand-written summaries still available');
});

/* 生成数据存在时做集成校验：摘要引用必须能解析到真实章节，手册更新后防止失效。 */
test('generated docs-data resolves every module summary reference', (t) => {
  let generated = null;
  try { generated = require('../core/docs-data.js'); } catch { generated = null; }
  if (!generated || !generated.listDocs().length) {
    t.skip('docs-data.js not generated yet; run docs-tools convert');
    return;
  }
  const real = docs.createDocsApi(generated);
  for (const id of Object.keys(docs.MODULE_SUMMARIES)) {
    const { ref } = real.getModuleSummary(id);
    assert.ok(real.getDoc(ref.docId), `${id}: ${ref.docId} exists`);
    assert.ok(real.findSection(ref.docId, ref.section) >= 0, `${id}: ${ref.section} resolves to a real section`);
  }
  assert.ok(real.listDocs().length >= 5, 'manual library is populated');
  // 真实数据冒烟：中文手册可检索到关键规则，英文手册包含 EIMS 章节。
  assert.ok(real.searchDocs('锁卡').length > 0, 'Chinese full-text search finds lock rules');
  assert.ok(real.findSection('user-manual-en', 'EIMS Settings') >= 0, 'English EIMS section exists');
});
