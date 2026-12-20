#!/usr/bin/env node
// Uçtan uca test: eklentiyi Chromium'a yükler, yerel sunucudaki sahte sitelerde davranışı ölçer.
// Kullanım: CHROME=<Chrome for Testing yolu> node test/e2e.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT = process.env.EXT || path.resolve(HERE, '..');
const core = process.env.PLAYWRIGHT_CORE || '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs';
const { chromium } = await import(pathToFileURL(core).href);

const SITES = { 'ornekdizi.com': 'dizi.html', 'luckyspinz.io': 'casino.html', 'gundemhaber.com': 'news.html' };
const server = http.createServer(async (req, res) => {
  const host = (req.headers.host || '').split(':')[0].replace(/^www\./, '');
  if (req.url.match(/\.(gif|jpg|png)$/)) { res.writeHead(404); return res.end(); }
  const file = SITES[host] || 'plain.html';
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(await readFile(path.join(HERE, 'fixtures', file)));
}).listen(0);
const PORT = server.address().port;
const url = (host, p = '/') => `http://${host}:${PORT}${p}`;

const watchdog = setTimeout(() => { console.error('ZAMAN AŞIMI'); process.exit(2); }, 150000);
watchdog.unref();

let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) failed++; };

const ctx = await chromium.launchPersistentContext('', {
  channel: 'chromium', headless: true, executablePath: process.env.CHROME || undefined,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--host-resolver-rules=MAP * 127.0.0.1'],
});
try {
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  const errors = [];
  ctx.on('weberror', (e) => errors.push(e.error().message));

  // Kurulum bitene kadar bekle (kurulumda ayarlar sekmesi açılır, kurallar yazılır)
  await sw.evaluate(async () => {
    for (let i = 0; i < 50; i++) {
      const rules = await chrome.declarativeNetRequest.getDynamicRules();
      if (rules.length) return;
      await new Promise((r) => setTimeout(r, 200));
    }
  });
  const info = await sw.evaluate(async () => ({
    dynamic: (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.id),
    rulesets: await chrome.declarativeNetRequest.getEnabledRulesets(),
    scripts: (await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id),
  }));
  check('dinamik kurallar yazıldı', info.dynamic.includes(10) && info.dynamic.includes(11) && info.dynamic.filter((id) => id >= 100).length >= 120, info.dynamic.length + ' kural');
  check('statik kural setleri açık', info.rulesets.length === 4, info.rulesets.join(','));
  check('içerik betikleri kayıtlı', ['generic', 'content', 'kumar', 'youtube'].every((id) => info.scripts.includes(id)), info.scripts.join(','));

  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`sayfa: ${e.message}`));

  // 1) Reklam süzgeci
  await page.goto(url('ornekdizi.com', '/bolum-4'));
  await page.waitForTimeout(2200);
  const visible = async (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }, sel);
  for (const id of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9']) check(`gizlendi #${id}`, (await visible(`#${id}`)) === false);
  for (const id of ['internal', 'news-img', 'news-link', 'legit1', 'legit2', 'legit3']) check(`görünür #${id}`, (await visible(`#${id}`)) === true);
  check('kaplama gizlendi', (await visible('#ov')) === false);
  check('kaydırma kilidi açıldı', await page.evaluate(() => getComputedStyle(document.body).overflow !== 'hidden'));
  const tabCount = await sw.evaluate(async () => Object.values((await chrome.storage.session.get('tabs')).tabs || {}));
  check('sekme sayacı', tabCount.some((n) => n >= 8), JSON.stringify(tabCount));

  // 2) Marka kalıbı ve liste
  await page.goto(url('casibom913.com', '/giris')).catch(() => {});
  check('marka adresi engellendi', page.url().startsWith(`chrome-extension://${extId}/blocked/blocked.html?r=brand`), page.url());
  check('engel sayfasında alan adı', (await page.textContent('#host')) === 'casibom913.com');
  await page.goto(url('1king-casino.fr')).catch(() => {});
  check('listedeki site engellendi', page.url().includes('blocked.html?r=list'), page.url());
  await page.goto(url('nesine.com')).catch(() => {});
  check('lisanslı site varsayılan açık', page.url().startsWith('http://nesine.com'), page.url());
  await page.goto(url('casino.fr')).catch(() => {});
  check('casino.fr (market) açık', page.url().startsWith('http://casino.fr'), page.url());

  // 3) İçerikten tespit + öğrenme
  await page.goto(url('gundemhaber.com', '/haber/1'));
  await page.waitForTimeout(3200);
  check('haber sitesi engellenmedi', page.url().startsWith('http://gundemhaber.com'), page.url());
  await page.goto(url('luckyspinz.io', '/'));
  await page.waitForURL(/blocked\.html/, { timeout: 8000 }).catch(() => {});
  check('kumar sitesi içerikten tanındı', page.url().includes('blocked.html?r=page'), page.url());
  const learned = await sw.evaluate(async () => (await chrome.storage.local.get('learned')).learned);
  check('öğrenilen listede', learned.includes('luckyspinz.io'), JSON.stringify(learned));
  await page.goto(url('luckyspinz.io', '/baska')).catch(() => {});
  check('ikinci ziyarette ağ düzeyinde engel', page.url().includes('blocked.html?r=learned'), page.url());

  // 4) "Kumar sitesi değil"
  await page.click('#notGambling');
  await page.click('#allow');
  await page.waitForURL(/^http:\/\/luckyspinz/, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(3200);
  check('istisna sonrası site açılıyor', page.url().startsWith('http://luckyspinz.io'), page.url());

  // 5) Katı mod
  const opts = await ctx.newPage();
  opts.on('pageerror', (e) => errors.push(`ayarlar: ${e.message}`));
  await opts.goto(`chrome-extension://${extId}/options/options.html`);
  await opts.waitForTimeout(500);
  const strict = await opts.evaluate(async () => {
    const send = (m) => chrome.runtime.sendMessage(m);
    const on = await send({ type: 'set', values: { strict: true } });
    const off = await send({ type: 'set', values: { kumarSites: false } });
    const allow = await send({ type: 'kumar-allow', url: 'http://casibom913.com/' });
    const offOk = await send({ type: 'set', values: { strict: false }, confirmStrict: true });
    return { on: on.ok, off: off.ok, allow: allow.ok, offOk: offOk.ok };
  });
  check('katı mod: gevşetme reddedildi', strict.on && !strict.off && !strict.allow && strict.offOk, JSON.stringify(strict));
  check('ayarlar listeleri çizildi', (await opts.locator('[data-list="kumarAllow"] li').count()) === 1);

  // 6) Reklam engelleme ayrı kapanıyor, kumar koruması sürüyor
  const adsOff = await opts.evaluate(async () => (await chrome.runtime.sendMessage({ type: 'set', values: { ads: false } })).ok);
  const afterOff = await sw.evaluate(async () => ({
    rulesets: await chrome.declarativeNetRequest.getEnabledRulesets(),
    scripts: (await chrome.scripting.getRegisteredContentScripts()).map((x) => x.id),
    kumar: (await chrome.declarativeNetRequest.getDynamicRules()).some((r) => r.id === 10),
  }));
  check('reklam engelleme kapandı, kumar sürüyor', adsOff && !afterOff.rulesets.length && !afterOff.scripts.includes('generic') && afterOff.scripts.includes('kumar') && afterOff.kumar, JSON.stringify(afterOff));
  await opts.evaluate(() => chrome.runtime.sendMessage({ type: 'set', values: { ads: true } }));
  check('reklam engelleme geri açıldı', (await sw.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets())).length === 4);

  // 7) Popup hatasız açılıyor
  const pop = await ctx.newPage();
  pop.on('pageerror', (e) => errors.push(`popup: ${e.message}`));
  await pop.goto(`chrome-extension://${extId}/popup/popup.html`);
  await pop.waitForTimeout(500);
  check('popup çizildi', (await pop.textContent('#host')).length > 0 && (await pop.isChecked('#ads')));

  check('sayfa/betik hatası yok', errors.length === 0, errors.join(' | '));
} finally {
  await ctx.close();
  server.close();
}
console.log(failed ? `\n${failed} test başarısız` : '\ntüm testler geçti');
process.exit(failed ? 1 : 0);
