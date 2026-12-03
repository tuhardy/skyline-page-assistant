/**
 * 构建期手册转换器（开发工具，不属于扩展运行时）。
 *
 * 输入（清单见 MANUALS）：
 * - ../文档 下的原生 PDF 手册；
 * - converted/ 下由 export-docx-pdf.ps1 从 DOCX 导出的 PDF（Word COM，中间产物不入库）。
 * 输出：
 * - ../skyline-page-assistant/core/docs-data.js（UMD 纯数据模块：目录 + 检索文本 + 页码）；
 * - ../skyline-page-assistant/manuals/*.pdf（全部原件随扩展打包）。
 *
 * 用法：
 *   cd docs-tools
 *   npm install                    # 仅开发期需要 pdfjs-dist
 *   # 有 DOCX 更新时先运行 export-docx-pdf.ps1（需要本机 Word / 兼容 COM 软件）
 *   npm run convert
 *
 * 设计约束：
 * - 全部文档统一走 PDF 管线：每节都带真实页码，文档中心点击即跳原件 `#page=N`。
 * - 文本提取、章节划分全部在这里完成；扩展运行时只做检索与渲染，零解析、零网络。
 * - PDF 章节优先取自带书签大纲（outline），没有大纲时退化为“每页一节”。
 * - 旧版 .doc（非 docx）无法解析，跳过并警告。
 * - 图片不提取进检索文本；图表/截图以打包的 PDF 原件为准。
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INPUT_DIR = path.resolve(HERE, '..', '文档');
const CONVERTED_DIR = path.resolve(HERE, 'converted');
const OUTPUT_FILE = path.resolve(HERE, '..', 'skyline-page-assistant', 'core', 'docs-data.js');
/* PDF 原件随扩展打包：目录/检索命中用浏览器自带阅读器打开 `#page=N`（图表/截图可见）。 */
const MANUALS_OUT_DIR = path.resolve(HERE, '..', 'skyline-page-assistant', 'manuals');

/**
 * 手册清单：id 供模块摘要与文档中心引用，lang 用于按面板语言排序（不过滤）。
 * file = 打包到 manuals/ 的文件名（DOCX 转换件用短名，URL 友好）；
 * source = 实际读取的 PDF 路径（相对 docs-tools）。
 */
const MANUALS = [
  { file: 'SK系列语音网关说明书.pdf', source: '../文档/SK系列语音网关说明书.pdf', id: 'voice-manual-cn', title: 'SK 系列语音网关说明书', lang: 'zh' },
  { file: 'SKYLINE SK Gateway User Manual.pdf', source: '../文档/SKYLINE SK Gateway User Manual.pdf', id: 'user-manual-en', title: 'SKYLINE SK Gateway User Manual', lang: 'en' },
  { file: 'SKYLINE-Gateway-HTTP-API2.4.0-CN.pdf', source: '../文档/SKYLINE-Gateway-HTTP-API2.4.0-CN.pdf', id: 'http-api-cn', title: 'SKYLINE 网关 HTTP API 2.4.0（中文）', lang: 'zh' },
  { file: 'SKYLINE Gateway HTTP APIV2.4.0-EN.pdf', source: '../文档/SKYLINE Gateway HTTP APIV2.4.0-EN.pdf', id: 'http-api-en', title: 'SKYLINE Gateway HTTP API 2.4.0 (EN)', lang: 'en' },
  { file: 'sk设备电源适配器相关参数.pdf', source: '../文档/sk设备电源适配器相关参数.pdf', id: 'power-adapter-cn', title: 'SK 设备电源适配器相关参数', lang: 'zh' },
  { file: 'ip-access-cn.pdf', source: 'converted/ip-access-cn.pdf', id: 'ip-access-cn', title: 'SK 设备配置 IP 访问设备页面', lang: 'zh' },
  { file: 'http-ussd-api-en.pdf', source: 'converted/http-ussd-api-en.pdf', id: 'http-ussd-api-en', title: 'SK Device HTTP-USSD API', lang: 'en' },
  { file: 'sip-extension-en.pdf', source: 'converted/sip-extension-en.pdf', id: 'sip-extension-en', title: 'SK Gateway SIP 分机号设置', lang: 'en' },
  { file: 'etms-api-en.pdf', source: 'converted/etms-api-en.pdf', id: 'etms-api-en', title: 'ETMS API', lang: 'en' }
];

function cleanText(text) {
  return String(text || '')
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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

  // 连续同标题同层级的页合并为一节，目录与检索以“章节”为单位而不是单页。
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

/* ---------- 主流程 ---------- */

async function main() {
  const docs = [];
  await mkdir(MANUALS_OUT_DIR, { recursive: true });
  for (const manual of MANUALS) {
    const filePath = path.resolve(HERE, manual.source);
    process.stdout.write(`转换 ${manual.file} ... `);
    let sections;
    try {
      sections = await extractPdf(filePath);
    } catch (error) {
      if (manual.source.startsWith('converted/')) {
        console.log(`跳过（${manual.source} 不存在或不可读，请先运行 export-docx-pdf.ps1）`);
      } else {
        console.log(`跳过（${error.message}）`);
      }
      continue;
    }
    const chars = sections.reduce((sum, s) => sum + s.text.length, 0);
    docs.push({ file: manual.file, id: manual.id, title: manual.title, lang: manual.lang, sections });
    await copyFile(filePath, path.join(MANUALS_OUT_DIR, manual.file));
    console.log(`${sections.length} 节，${chars} 字`);
  }

  const body = JSON.stringify(docs, null, 2);
  const output = `/* 本文件由 docs-tools/convert.mjs 生成，请勿手工编辑。
   手册目录 + 检索文本 + 原件页码，运行时仅检索与跳转，零解析、零网络。
   更新手册后运行：cd docs-tools && npm run convert（DOCX 先运行 export-docx-pdf.ps1） */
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
