/**
 * 构建期手册转换器（开发工具，不属于扩展运行时）。
 *
 * 输入：../文档 下的 PDF / DOCX 手册（清单见 MANUALS）。
 * 输出：../skyline-page-assistant/core/docs-data.js（UMD 纯数据模块）。
 *
 * 用法：
 *   cd docs-tools
 *   npm install        # 仅开发期需要 pdfjs-dist + mammoth
 *   npm run convert
 *
 * 设计约束：
 * - 文本提取、章节划分全部在这里完成；扩展运行时只做检索与渲染，零解析、零网络。
 * - PDF 章节优先取自带书签大纲（outline），没有大纲时退化为“每页一节”。
 * - DOCX 用 mammoth 转 HTML 后按 <h1>-<h6> 切章节；无标题则全文一节。
 * - 旧版 .doc（非 docx）无法解析，跳过并警告。
 * - 图片不提取；PDF 原件可由扩展打包后用浏览器自带阅读器打开（与本文本数据互补）。
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INPUT_DIR = path.resolve(HERE, '..', '文档');
const OUTPUT_FILE = path.resolve(HERE, '..', 'skyline-page-assistant', 'core', 'docs-data.js');
/* PDF 原件随扩展打包：文档中心“查看原件”用浏览器自带阅读器打开（图表/截图可见），
   DOCX 不打包（浏览器无法直接渲染，以转换后的文本为准）。 */
const MANUALS_OUT_DIR = path.resolve(HERE, '..', 'skyline-page-assistant', 'manuals');

/** 手册清单：id 供模块摘要与文档中心引用，lang 用于按面板语言排序（不过滤）。 */
const MANUALS = [
  { file: 'SK系列语音网关说明书.pdf', id: 'voice-manual-cn', title: 'SK 系列语音网关说明书', lang: 'zh' },
  { file: 'SKYLINE SK Gateway User Manual.pdf', id: 'user-manual-en', title: 'SKYLINE SK Gateway User Manual', lang: 'en' },
  { file: 'SKYLINE-Gateway-HTTP-API2.4.0-CN.pdf', id: 'http-api-cn', title: 'SKYLINE 网关 HTTP API 2.4.0（中文）', lang: 'zh' },
  { file: 'SKYLINE Gateway HTTP APIV2.4.0-EN.pdf', id: 'http-api-en', title: 'SKYLINE Gateway HTTP API 2.4.0 (EN)', lang: 'en' },
  { file: 'sk设备电源适配器相关参数.pdf', id: 'power-adapter-cn', title: 'SK 设备电源适配器相关参数', lang: 'zh' },
  { file: 'SK设备配置IP访问设备页面.docx', id: 'ip-access-cn', title: 'SK 设备配置 IP 访问设备页面', lang: 'zh' },
  { file: 'SK Device HTTP-USSD API.docx', id: 'http-ussd-api-en', title: 'SK Device HTTP-USSD API', lang: 'en' },
  { file: 'SK gateway sets each SIP extension number to be as.docx', id: 'sip-extension-en', title: 'SK Gateway SIP 分机号设置', lang: 'en' },
  { file: 'ETMS API.docx', id: 'etms-api-en', title: 'ETMS API', lang: 'en' }
];

function cleanText(text) {
  return String(text || '')
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeHtml(text) {
  return String(text || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripHtml(html) {
  return cleanText(decodeHtml(String(html || '').replace(/<[^>]+>/g, '')));
}

/* ---------- PDF ---------- */

async function extractPdf(filePath) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(await readFile(filePath));
  const doc = await getDocument({
    data,
    isEvalSupported: false,
    disableFontFace: true,
    verbosity: 0
  }).promise;

  // 每页文本：hasEOL 换行，其余直接拼接（PDF 本身没有空格概念，检索用子串匹配）。
  const pages = [];
  for (let pageNo = 1; pageNo <= doc.numPages; pageNo += 1) {
    const page = await doc.getPage(pageNo);
    const content = await page.getTextContent();
    let text = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      text += item.str;
      if (item.hasEOL) text += '\n';
    }
    pages.push(cleanText(text));
  }

  // 大纲 -> 起始页码（可能解析失败，失败的条目丢弃）。
  const outline = (await doc.getOutline().catch(() => null)) || [];
  const marks = [];
  async function walk(items, level) {
    for (const item of items) {
      let pageNo = null;
      try {
        let dest = item.dest;
        if (typeof dest === 'string') dest = await doc.getDestination(dest);
        if (Array.isArray(dest) && dest[0]) {
          pageNo = (await doc.getPageIndex(dest[0])) + 1;
        }
      } catch {
        pageNo = null;
      }
      const title = cleanText(item.title);
      if (title && pageNo) marks.push({ title, level, page: pageNo });
      if (item.items && item.items.length) await walk(item.items, level + 1);
    }
  }
  await walk(outline, 1);
  await doc.destroy();

  if (!marks.length) {
    return pages
      .map((text, index) => ({ title: `第 ${index + 1} 页 / Page ${index + 1}`, level: 1, page: index + 1, text }))
      .filter((section) => section.text);
  }

  // 每页归入“最近一个起始页 <= 当前页”的大纲条目；大纲前的页归入第一节。
  const perPage = pages
    .map((text, index) => {
      const pageNo = index + 1;
      let mark = marks[0];
      for (const candidate of marks) {
        if (candidate.page <= pageNo) mark = candidate;
        else break;
      }
      return { title: mark.title, level: mark.level, page: pageNo, text };
    })
    .filter((section) => section.text);

  // 连续同标题同层级的页合并为一节，阅读与检索以“章节”为单位而不是单页。
  const merged = [];
  for (const section of perPage) {
    const last = merged[merged.length - 1];
    if (last && last.title === section.title && last.level === section.level) {
      last.text += `\n${section.text}`;
    } else {
      merged.push({ ...section });
    }
  }
  return merged;
}

/* ---------- DOCX ---------- */

async function extractDocx(filePath) {
  const mammoth = (await import('mammoth')).default;
  const { value: html } = await mammoth.convertToHtml({ path: filePath });
  const sections = [];
  let current = { title: '', level: 1, page: null, text: '' };

  // 轻量按块解析：只识别标题与段落/表格块，不引 DOM 依赖。
  const blocks = String(html).match(/<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>|<p[^>]*>[\s\S]*?<\/p>|<table[^>]*>[\s\S]*?<\/table>|<li[^>]*>[\s\S]*?<\/li>/g) || [];
  function flush() {
    const text = cleanText(current.text);
    if (text) sections.push({ ...current, title: current.title || sections[0]?.title || '', text });
    current = { title: '', level: 1, page: null, text: '' };
  }
  for (const block of blocks) {
    const heading = block.match(/^<h([1-6])[^>]*>/);
    if (heading) {
      flush();
      current = { title: stripHtml(block), level: Number(heading[1]), page: null, text: '' };
    } else {
      current.text += `${stripHtml(block)}\n`;
    }
  }
  flush();

  if (!sections.length) return [];
  if (sections.length === 1 && !sections[0].title) {
    sections[0].title = path.basename(filePath);
  }
  // 首个标题之前的前言块没有标题时，用第一节标题兜底，保证目录树不为空。
  for (const section of sections) {
    if (!section.title) section.title = sections.find((s) => s.title)?.title || path.basename(filePath);
  }
  return sections;
}

/* ---------- 主流程 ---------- */

async function main() {
  const docs = [];
  for (const manual of MANUALS) {
    const filePath = path.join(INPUT_DIR, manual.file);
    process.stdout.write(`转换 ${manual.file} ... `);
    let sections;
    if (/\.pdf$/i.test(manual.file)) {
      sections = await extractPdf(filePath);
    } else if (/\.docx$/i.test(manual.file)) {
      sections = await extractDocx(filePath);
    } else {
      console.log('跳过（不支持的格式）');
      continue;
    }
    const chars = sections.reduce((sum, s) => sum + s.text.length, 0);
    docs.push({ ...manual, sections });
    if (/\.pdf$/i.test(manual.file)) {
      await mkdir(MANUALS_OUT_DIR, { recursive: true });
      await copyFile(filePath, path.join(MANUALS_OUT_DIR, manual.file));
    }
    console.log(`${sections.length} 节，${chars} 字`);
  }

  const body = JSON.stringify(docs, null, 2);
  const output = `/* 本文件由 docs-tools/convert.mjs 生成，请勿手工编辑。
   手册正文数据：章节标题 + 纯文本，运行时仅检索与渲染，零解析、零网络。
   更新手册后运行：cd docs-tools && npm run convert */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SkylineDocsData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DOCS = ${body};
  function listDocs() { return DOCS; }
  return { listDocs };
});
`;
  await mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  await writeFile(OUTPUT_FILE, output, 'utf8');
  console.log(`\n已生成 ${OUTPUT_FILE}（${docs.length} 篇文档，${(Buffer.byteLength(output) / 1024 / 1024).toFixed(2)} MB）`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
