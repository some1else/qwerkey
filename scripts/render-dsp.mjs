import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../docs/audio-dsp.mmd', import.meta.url));
const args = process.argv.slice(2);
if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
  console.log('Usage: npm run render:dsp -- [output.svg|output.png]');
  console.log('Default: docs/audio-dsp.svg (relative to the repository).');
  process.exit(0);
}
const output = args[0] ? resolve(args[0]) : source.replace(/\.mmd$/, '.svg');
const format = extname(output).toLowerCase();
if (args.length > 1 || !['.svg', '.png'].includes(format)) {
  console.error('Expected one optional output path ending in .svg or .png.');
  process.exit(1);
}

const definition = await readFile(source, 'utf8');
const mermaid = fileURLToPath(import.meta.resolve('mermaid/dist/mermaid.min.js'));
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  // All rendering assets are local; no development server or network is needed.
  await page.route('**/*', route => route.abort());
  await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:white"><main></main></body></html>');
  await page.addScriptTag({ path: mermaid });
  const svg = await page.evaluate(async definition => {
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'neutral',
      fontFamily: 'Arial, sans-serif',
      htmlLabels: false,
      deterministicIds: true,
      deterministicIDSeed: 'qwerkey-audio-dsp',
      flowchart: { useMaxWidth: false, curve: 'linear', nodeSpacing: 30, rankSpacing: 35 },
    });
    const { svg } = await window.mermaid.render('audio-dsp', definition);
    const container = document.querySelector('main');
    container.innerHTML = svg;
    const diagram = container.querySelector('svg');
    // Explicit dimensions keep SVG exports readable in image viewers as well.
    const { width, height } = diagram.viewBox.baseVal;
    diagram.setAttribute('width', Math.ceil(width));
    diagram.setAttribute('height', Math.ceil(height));
    diagram.style.backgroundColor = 'white';
    await document.fonts.ready;
    return diagram.outerHTML;
  }, definition);
  await mkdir(dirname(output), { recursive: true });
  if (format === '.svg') {
    await writeFile(output, `${svg}\n`);
  } else {
    await page.locator('main > svg').screenshot({ path: output, type: 'png' });
  }
  console.log(`Rendered ${source} → ${output}`);
} finally {
  await browser.close();
}
