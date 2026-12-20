#!/usr/bin/env node
// Mağaza görselleri için eklentinin gerçek ekranlarını çeker → store/src/shots/*.png
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.OUT || path.join(ROOT, 'store', 'src', 'shots');
const core = process.env.PLAYWRIGHT_CORE || '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs';
const { chromium } = await import(pathToFileURL(core).href);
await mkdir(OUT, { recursive: true });
const watchdog = setTimeout(() => { console.error('zaman aşımı'); process.exit(2); }, 150000);
watchdog.unref();

const server = http.createServer(async (req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(await readFile(path.join(ROOT, 'store', 'src', 'mock-site.html')));
}).listen(0);
const PORT = server.address().port;
const site = `http://ornekdizi.test:${PORT}/kirik-saat/1-sezon-4-bolum`;
const args = ['--host-resolver-rules=MAP * 127.0.0.1', '--lang=tr', '--force-dark-mode=false'];
const exe = process.env.CHROME || undefined;
const scheme = process.env.SCHEME || 'light';

// 1) Eklentisiz site
const plain = await chromium.launch({ executablePath: exe, args });
const p0 = await plain.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: scheme });
await p0.goto(site);
await p0.screenshot({ path: path.join(OUT, 'site-before.png') });
await plain.close();

// 2) Eklentili
const ctx = await chromium.launchPersistentContext('', {
  channel: 'chromium', headless: true, executablePath: exe, colorScheme: scheme, locale: 'tr-TR',
  args: [...args, `--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`],
});
try {
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent('serviceworker');
  const id = new URL(sw.url()).host;
  await sw.evaluate(async () => {
    for (let i = 0; i < 50 && !(await chrome.declarativeNetRequest.getDynamicRules()).length; i++) await new Promise((r) => setTimeout(r, 200));
  });
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'site-after.png') });

  // Popup: etkin sekme bu site gibi davransın diye yalnızca bu çekimde tabs.query yerine sitenin sekmesi verilir.
  const [tab] = await sw.evaluate(() => chrome.tabs.query({ url: '*://ornekdizi.test/*' }));
  await sw.evaluate(async (tabId) => {
    await chrome.storage.local.set({ stats: { kumarHidden: 1284, sitesBlocked: 37, popupsClosed: 12, since: Date.now() }, learned: ['luckyspinz.io', 'kazancbahis-giris.net', 'vipspin-tr.com', 'slotzone88.org'] });
    await chrome.storage.session.set({ tabs: { [tabId]: 4 } });
    await chrome.action.setBadgeText({ tabId, text: '86' });
  }, tab.id);
  const popup = await ctx.newPage();
  await popup.addInitScript((t) => { chrome.tabs.query = async () => [t]; }, { id: tab.id, url: site });
  await popup.setViewportSize({ width: 312, height: 400 });
  await popup.goto(`chrome-extension://${id}/popup/popup.html`);
  await popup.waitForTimeout(400);
  await popup.screenshot({ path: path.join(OUT, 'popup.png'), clip: await popup.evaluate(() => ({ x: 0, y: 0, width: 312, height: document.body.scrollHeight })) , omitBackground: false });

  const blocked = await ctx.newPage();
  await blocked.setViewportSize({ width: 1280, height: 800 });
  await blocked.goto(`http://megaspin-casino.test:${PORT}/`).catch(() => {});
  await blocked.goto(`chrome-extension://${id}/blocked/blocked.html?r=page#https://www.vipspin-tr.com/`);
  await blocked.waitForTimeout(400);
  await blocked.screenshot({ path: path.join(OUT, 'blocked.png') });

  const options = await ctx.newPage();
  await options.setViewportSize({ width: 1280, height: 800 });
  await options.goto(`chrome-extension://${id}/options/options.html`);
  await options.waitForTimeout(500);
  await options.screenshot({ path: path.join(OUT, 'options.png'), fullPage: true });
  await sw.evaluate(() => chrome.storage.local.set({ strict: true }));
  await options.reload();
  await options.waitForTimeout(400);
  await options.click('[data-key="kumarSites"]');
  await options.waitForTimeout(3300);
  await options.screenshot({ path: path.join(OUT, 'strict.png') });
} finally {
  await ctx.close();
  server.close();
}
console.log('çekimler:', OUT);
