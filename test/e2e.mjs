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

const SITES = { 'ornekdizi.com': 'dizi.html', 'luckyspinz.io': 'casino.html', 'gundemhaber.com': 'news.html', 'forum.turkmmo.com': 'siropu.html', 'pvpizle.com': 'pvpizle.html', 'yenioyunforumu.com': 'smart.html' };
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
  check('içerik betikleri kayıtlı', ['generic', 'content', 'smart', 'kumar', 'youtube'].every((id) => info.scripts.includes(id)), info.scripts.join(','));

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

  // Listelerde olmayan siteye özel kurallar (sites/custom.js, rules/custom.json)
  await page.goto(url('forum.turkmmo.com'));
  await page.waitForTimeout(800);
  check('turkmmo giydirmesi gizlendi', (await visible('#skin')) === false);
  check('turkmmo içeriği görünür', (await visible('#topic')) === true);
  await page.waitForTimeout(1200);
  check('boş reklam alanı kapandı', (await visible('#gap > div')) === false);
  check('yalnız "Reklam" yazan kutu kapandı', (await visible('#labelled')) === false);
  check('slayt açık kaldı', (await visible('#slides')) === true);
  check('iskelet ekran açık kaldı', (await visible('#skeleton')) === true);
  check('menü düğmesi açık kaldı', (await visible('#menu .acici')) === true && (await visible('#icon')) === true);
  const lateClosed = (await visible('#late')) === false;
  await page.evaluate(() => { document.querySelector('#late').innerHTML = '<p>Gerçek içerik</p>'; });
  await page.waitForTimeout(1200);
  check('sonradan dolan kutu geri açıldı', lateClosed && (await visible('#late')) === true);
  await page.goto(url('pvpizle.com'));
  await page.waitForTimeout(800);
  check('pvpizle reklam kartı gizlendi', (await visible('#ad-1')) === false);
  check('pvpizle videosu görünür', (await visible('#video-1')) === true);
  const blocks = (u, type) => sw.evaluate(async ([target, t]) => (await chrome.declarativeNetRequest.testMatchOutcome(
    { url: target, type: t, initiator: new URL(target).origin })).matchedRules.some((r) => r.rulesetId === 'custom'), [u, type]);
  check('pvpizle reklam ucu engelli', await blocks('https://api.pvpizle.com/api/public/ads?type=popup', 'xmlhttprequest'));
  check('pvpizle video ucu açık', !(await blocks('https://api.pvpizle.com/api/public/videos', 'xmlhttprequest')));
  check('siropu görseli engelli', await blocks('https://forum.turkmmo.com/data/siropu/am/user/a.gif', 'image'));

  // Akıllı algılama: hiçbir listede olmayan site
  await page.goto(url('yenioyunforumu.com'));
  await page.waitForTimeout(1500);
  for (const id of ['s-skin', 's-boxwrap', 's-rel', 's-popup', 's-modal', 's-backdrop']) check(`akıllı: gizlendi #${id}`, (await visible(`#${id}`)) === false);
  for (const id of ['k-news', 'k-partner', 'k-ref', 'k-article', 'k-post', 'k-own', 'k-sponsor', 'k-side']) check(`akıllı: görünür #${id}`, (await visible(`#${id}`)) === true);
  check('akıllı: kaydırma açıldı', await page.evaluate(() => getComputedStyle(document.body).overflowY !== 'hidden'));
  const ask = (message) => sw.evaluate(async (m) => {
    const [tab] = await chrome.tabs.query({ url: '*://yenioyunforumu.com/*' });
    return chrome.tabs.sendMessage(tab.id, m, { frameId: 0 });
  }, message);
  check('akıllı: sayım', (await ask({ type: 'smart-state' })).count === 5, JSON.stringify(await ask({ type: 'smart-state' })));
  await ask({ type: 'smart-reveal', on: true });
  check('akıllı: göster geri açtı', (await visible('#s-rel')) === true && (await visible('#s-boxwrap')) === true);
  await page.waitForTimeout(500);
  const relBox = await page.evaluate(() => { const r = document.querySelector('#s-rel img').getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await page.evaluate(() => { for (const id of ['s-popup', 's-modal', 's-backdrop']) document.getElementById(id).style.pointerEvents = 'none'; });
  await page.mouse.click(relBox.x + 30, relBox.y + 20);
  await page.waitForTimeout(500);
  check('akıllı: "Reklam değil" kaydedildi', (await sw.evaluate(async () => (await chrome.storage.local.get('smartAllow')).smartAllow || [])).includes('yenioyunforumu.com link:hosting.example'));
  await page.goto(url('yenioyunforumu.com'));
  await page.waitForTimeout(1500);
  check('akıllı: bir daha gizlenmiyor', (await visible('#s-rel')) === true && (await visible('#s-skin')) === false);

  // 2) Marka kalıbı ve liste
  await page.goto(url('casibom913.com', '/giris')).catch(() => {});
  check('marka adresi engellendi', page.url().startsWith(`chrome-extension://${extId}/blocked/blocked.html?r=brand`), page.url());
  check('engel sayfasında alan adı', (await page.textContent('#host')) === 'casibom913.com');
  // Liste tazelendikçe adresler değişir; örnek paketteki listeden seçilir.
  const domains = JSON.parse(await readFile(path.join(EXT, 'kumar/domains.json'), 'utf8'));
  await page.goto(url(domains.find((d) => /^[a-z0-9]+-casino\.[a-z]+$/.test(d)))).catch(() => {});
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

  // YouTube: istek reklamsız oturum istemeli, yanıttaki reklam alanları ayıklanmalı
  const yt = await ctx.newPage();
  await yt.goto(url('www.youtube-nocookie.com'), { waitUntil: 'load' });
  const ytr = await yt.evaluate(() => {
    const context = { client: { clientName: 'WEB' } };
    const playbackContext = { contentPlaybackContext: {} };
    const body = { context, playerRequest: { videoId: 'a', params: 'x', playbackContext }, watchNextRequest: { params: 'y' } };
    const sent = JSON.parse(JSON.stringify(body));
    return {
      nested: sent.playerRequest.params, next: sent.watchNextRequest.params, original: body.playerRequest.params,
      flat: JSON.parse(JSON.stringify({ context, videoId: 'a', playbackContext })).params,
      other: JSON.stringify({ context, params: 'z' }).includes('"z"'),
      pruned: Object.keys(JSON.parse('{"adSlots":[1],"videoDetails":{}}')).join(),
    };
  });
  check('YouTube isteği reklamsız gönderiliyor', ytr.nested === 'eAFgAQ' && ytr.flat === 'eAFgAQ', JSON.stringify(ytr));
  check('YouTube: diğer istekler değişmiyor', ytr.next === 'y' && ytr.original === 'x' && ytr.other && ytr.pruned === 'videoDetails');
  await yt.close();
} finally {
  await ctx.close();
  server.close();
}
console.log(failed ? `\n${failed} test başarısız` : '\ntüm testler geçti');
process.exit(failed ? 1 : 0);
