import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';

const outputDir = process.argv[2];
const port = process.argv[3] || '9478';
if (!outputDir) throw new Error('Usage: node delivery-tools/render-pdfs.mjs <output-dir> [cdp-port]');
const docsDir = fileURLToPath(new URL('../customer-docs/', import.meta.url));
const base = `http://127.0.0.1:${port}`;

async function printPdf(input, output) {
  const target = await (await fetch(`${base}/json/new?${encodeURIComponent(pathToFileURL(input).href)}`, { method: 'PUT' })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  try {
    await call('Page.enable');
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const result = await call('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
      if (result.result.value === 'complete') break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const pdf = await call('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
    if (!pdf.data) throw new Error(`PDF data missing: ${input}`);
    await writeFile(output, Buffer.from(pdf.data, 'base64'));
  } finally {
    socket.close();
    await fetch(`${base}/json/close/${target.id}`).catch(() => {});
  }
}

for (const name of ['Quick-Install-Guide', 'User-Manual']) {
  const input = `${docsDir}${name}.html`;
  await readFile(input, 'utf8');
  const output = `${outputDir.replace(/[\\/]$/, '')}\\${name}.pdf`;
  await printPdf(input, output);
  console.log(output);
}
