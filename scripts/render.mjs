#!/usr/bin/env node
// İkonları ve mağaza görsellerini üretir (Chromium ile). Kullanım: node scripts/render.mjs [icons|store]
// Playwright çekirdeği: PLAYWRIGHT_CORE ortam değişkeni ya da genel @playwright/cli kurulumu.
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { iconSvg } from './icon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const core = process.env.PLAYWRIGHT_CORE || '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs';
const { chromium } = await import(pathToFileURL(core).href);
const what = process.argv[2] || 'icons';

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const watchdog = setTimeout(() => { console.error('zaman aşımı'); process.exit(2); }, 120000);
watchdog.unref();
try {
  if (what === 'icons') {
    for (const size of [16, 32, 48, 128]) {
      const page = await browser.newPage({ viewport: { width: size, height: size } });
      await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${iconSvg(size)}`);
      await page.screenshot({ path: path.join(ROOT, 'icons', `${size}.png`), omitBackground: true });
      await page.close();
    }
    await writeFile(path.join(ROOT, 'store', 'src', 'icon.svg'), iconSvg(512, { pad: 0 }));
    await mkdir(path.join(ROOT, 'store', 'images'), { recursive: true });
    const touch = await browser.newPage({ viewport: { width: 180, height: 180 } });
    await touch.setContent(`<style>html,body{margin:0;background:#D3303A}svg{display:block}</style>${iconSvg(180, { pad: 0 }).replace(/rx="[^"]+"/, 'rx="0"')}`);
    await touch.screenshot({ path: path.join(ROOT, 'store', 'images', 'icon-180.png') });
    await touch.close();
    console.log('ikonlar yazıldı');
  }
  if (what === 'store') {
    const out = path.join(ROOT, 'store', 'images');
    await mkdir(out, { recursive: true });
    const shots = [
      ['screenshot-1.html', 1280, 800], ['screenshot-2.html', 1280, 800], ['screenshot-3.html', 1280, 800],
      ['screenshot-4.html', 1280, 800], ['promo-small.html', 440, 280], ['promo-marquee.html', 1400, 560], ['og.html', 1200, 630],
    ];
    for (const [file, width, height] of shots) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      await page.goto(pathToFileURL(path.join(ROOT, 'store', 'src', file)).href);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(out, file.replace('.html', '.png')) });
      await page.close();
    }
    console.log('mağaza görselleri yazıldı');
  }
} finally {
  await browser.close();
}
