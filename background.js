import './kumar/core.js';
import { familyOf } from './sites/families.js';
import { CUSTOM, CUSTOM_CSS } from './sites/custom.js';

const K = globalThis.ADBAN;
const HIDE = '{display:none!important}';
const WEB = ['http://*/*', 'https://*/*'];
const YOUTUBE = ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*'];
const ADS_RULESETS = ['easylist', 'easyprivacy', 'turkish', 'custom'];
const SUB_TYPES = ['sub_frame', 'script', 'image', 'media', 'xmlhttprequest', 'ping', 'font', 'stylesheet', 'object', 'websocket', 'other'];
const LEARNED_MAX = 5000;

export const DEFAULTS = {
  paused: false, allow: [], ads: true, smart: true, smartAllow: [],
  kumarAds: true, kumarSites: true, licensed: false, strict: false, closePopups: true,
  kumarAllow: [], learned: [],
};
// Dinamik kural numaraları
const ID = { allowMain: 1, allowSub: 2, listRedirect: 10, listBlock: 11, learnedRedirect: 12, learnedBlock: 13, brandRedirect: 100 };

const load = (file) => fetch(chrome.runtime.getURL(file));
const specific = load('cosmetic/specific.json').then((r) => r.json());
let genericLines;
let knownList; // paketteki kumar alan adı listesi
const known = () => (knownList ??= load('kumar/domains.json').then((r) => r.json()));
let brandPatterns; // tarayıcının desteklediği RE2 kalıpları
const settings = async () => ({ ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) });

const pattern = (host) => `*://*.${host}/*`;
function domainChain(host) {
  const parts = host.split('.');
  return parts.map((_, i) => parts.slice(i).join('.'));
}

// ---------- Kozmetik (siteye özel gizleme) ----------
const familyHosts = new Map();
async function hostsOf(family) {
  if (!familyHosts.has(family)) {
    const { hide } = await specific;
    familyHosts.set(family, Object.keys(hide).filter((h) => family.host.test(h)));
  }
  return familyHosts.get(family);
}

async function cssFor(host, family) {
  const { hide, except } = await specific;
  const chain = domainChain(host);
  const skip = new Set(chain.flatMap((d) => except[d] || []));
  const hosts = family ? [...new Set([...chain, ...(await hostsOf(family))])] : chain;
  const selectors = new Set([...hosts.flatMap((d) => hide[d] || []), ...['*', ...chain].flatMap((d) => CUSTOM[d] || []), ...(family?.hide || [])]);
  const lines = [...selectors].filter((s) => !skip.has(s)).map((s) => s + HIDE);
  if (family?.css) lines.push(...family.css);
  lines.push(...chain.flatMap((d) => CUSTOM_CSS[d] || []));
  if (skip.size) {
    // İstisnası olan sitelerde genel CSS kayıtlı değil; süzülmüş hali buradan gider.
    genericLines ??= load('cosmetic/generic.css').then((r) => r.text()).then((t) => t.split('\n'));
    for (const line of await genericLines) {
      if (!skip.has(line.slice(0, -HIDE.length))) lines.push(line);
    }
  }
  return lines.join('\n');
}

// ---------- Kurallar ----------
const blockedPage = (reason) => `${chrome.runtime.getURL('blocked/blocked.html')}?r=${reason}#\\0`;
const redirect = (reason) => ({ type: 'redirect', redirect: { regexSubstitution: blockedPage(reason) } });

async function supportedPatterns() {
  if (!brandPatterns) {
    const checks = await Promise.all(K.dnrPatterns().map((regex) => chrome.declarativeNetRequest.isRegexSupported({ regex })));
    brandPatterns = K.dnrPatterns().filter((_, i) => checks[i].isSupported);
    if (brandPatterns.length < checks.length) console.warn('desteklenmeyen kumar kalıbı', checks);
  }
  return brandPatterns;
}

// Kumar korumasının açık olup olmadığı: katı modda duraklatma kumar korumasını kapatmaz.
const kumarState = (s) => ({
  sites: s.kumarSites && (!s.paused || s.strict),
  ads: s.kumarAds && (!s.paused || s.strict),
  priority: s.strict ? 300 : 40, // katı modda "bu sitede kapalı" izni kumar engelini geçemez
  exclude: s.kumarAllow.length ? { excludedRequestDomains: s.kumarAllow } : {},
});

function learnedRules(s) {
  const k = kumarState(s);
  if (!s.learned.length) return [];
  const rules = [];
  if (k.sites) rules.push({ id: ID.learnedRedirect, priority: k.priority, action: redirect('learned'), condition: { regexFilter: '^.+$', requestDomains: s.learned, resourceTypes: ['main_frame'], ...k.exclude } });
  if (k.ads) rules.push({ id: ID.learnedBlock, priority: k.priority, action: { type: 'block' }, condition: { requestDomains: s.learned, resourceTypes: SUB_TYPES, ...k.exclude } });
  return rules;
}

async function dynamicRules(s) {
  const k = kumarState(s);
  const rules = [];
  if (s.allow.length && !s.paused) {
    rules.push(
      { id: ID.allowMain, priority: 100, action: { type: 'allowAllRequests' }, condition: { requestDomains: s.allow, resourceTypes: ['main_frame'] } },
      { id: ID.allowSub, priority: 100, action: { type: 'allow' }, condition: { initiatorDomains: s.allow } },
    );
  }
  const list = [...(await known()), ...(s.licensed ? K.LICENSED : [])];
  // Marka kalıpları yalnızca sayfa açılışını yakalar; alt kaynakları liste ve içerik betiği süzer.
  const patterns = k.sites ? await supportedPatterns() : [];
  if (k.sites) {
    rules.push({ id: ID.listRedirect, priority: k.priority, action: redirect('list'), condition: { regexFilter: '^.+$', requestDomains: list, resourceTypes: ['main_frame'], ...k.exclude } });
    patterns.forEach((regexFilter, i) => rules.push({ id: ID.brandRedirect + i, priority: k.priority, action: redirect('brand'), condition: { regexFilter, resourceTypes: ['main_frame'], ...k.exclude } }));
  }
  if (k.ads) {
    rules.push({ id: ID.listBlock, priority: k.priority, action: { type: 'block' }, condition: { requestDomains: list, resourceTypes: SUB_TYPES, ...k.exclude } });
  }
  return [...rules, ...learnedRules(s)];
}

async function apply() {
  const s = await settings();
  const dnr = chrome.declarativeNetRequest;
  const adsOn = s.ads && !s.paused;
  try {
    await dnr.updateEnabledRulesets(adsOn ? { enableRulesetIds: ADS_RULESETS } : { disableRulesetIds: ADS_RULESETS });
  } catch (error) {
    // Ortak statik kural havuzu doluysa setler tek tek denenir.
    for (const id of ADS_RULESETS) {
      await dnr.updateEnabledRulesets(adsOn ? { enableRulesetIds: [id] } : { disableRulesetIds: [id] }).catch((e) => console.warn(`kural seti: ${id}`, e));
    }
  }

  const current = await dnr.getDynamicRules();
  await dnr.updateDynamicRules({ removeRuleIds: current.map((r) => r.id), addRules: await dynamicRules(s) });

  await chrome.scripting.unregisterContentScripts();
  const k = kumarState(s);
  const { except } = await specific;
  const off = s.allow.map(pattern);
  const script = (id, matches, extra, exclude = off) => ({
    id, matches, runAt: 'document_start', allFrames: true,
    ...(exclude.length ? { excludeMatches: exclude } : {}),
    ...extra,
  });
  const scripts = [];
  if (adsOn) {
    scripts.push(
      script('generic', WEB, { css: ['cosmetic/generic.css'] }, [...off, ...Object.keys(except).map(pattern)]),
      script('content', WEB, { js: ['content.js'] }),
      script('youtube-main', YOUTUBE, { js: ['youtube/inject.js'], world: 'MAIN' }),
      script('youtube', YOUTUBE, { js: ['youtube/skip.js'], css: ['youtube/hide.css'] }),
    );
  }
  if (adsOn && s.smart) scripts.push({ ...script('smart', WEB, { js: ['kumar/core.js', 'smart/detect.js'] }), allFrames: false });
  if (k.ads || k.sites) {
    scripts.push(script('kumar', WEB, { js: ['kumar/core.js', 'kumar/detect.js'], matchOriginAsFallback: true }, s.strict ? [] : off));
  }
  if (scripts.length) await chrome.scripting.registerContentScripts(scripts);
}

// Art arda gelen değişiklikler kayıtları çakıştırmasın diye her iş sıraya alınır.
let queue = Promise.resolve();
const enqueue = (job) => (queue = queue.then(job).catch((error) => console.error(error)));
const sync = () => enqueue(apply);

// ---------- Öğrenme ----------
const DOMAIN_RE = /^(?!-)[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})+$/;
let knownSet;
let patternRes;
async function learn(domains, force = false) {
  const s = await settings();
  knownSet ??= new Set(await known());
  patternRes ??= (await supportedPatterns()).map((p) => new RegExp(p));
  const patterns = patternRes;
  const fresh = domains.map((d) => K.site(String(d))).filter((d, i, all) => DOMAIN_RE.test(d) && all.indexOf(d) === i
    && !knownSet.has(d) && !s.learned.includes(d) && !s.kumarAllow.includes(d) && !K.LICENSED.includes(d)
    && (force || K.learnable(d)) && !patterns.some((re) => re.test(`https://${d}/`)));
  if (!fresh.length) return;
  const learned = [...s.learned, ...fresh].slice(-LEARNED_MAX);
  await chrome.storage.local.set({ learned });
  const next = { ...s, learned };
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [ID.learnedRedirect, ID.learnedBlock],
    addRules: learnedRules(next),
  });
}

// ---------- Sayaçlar ----------
// Sekme başına gizlenen kumar öğesi (oturumluk) ve toplam istatistik.
const statDelta = { kumarHidden: 0, sitesBlocked: 0, popupsClosed: 0 };
let statTimer = null;
function bumpStat(key, n = 1) {
  statDelta[key] += n;
  statTimer ??= setTimeout(() => enqueue(async () => {
    statTimer = null;
    const { stats = {} } = await chrome.storage.local.get('stats');
    for (const name of Object.keys(statDelta)) {
      stats[name] = (stats[name] || 0) + statDelta[name];
      statDelta[name] = 0;
    }
    stats.since ??= Date.now();
    await chrome.storage.local.set({ stats });
  }), 1000);
}

function tabCount(tabId, change) {
  enqueue(async () => {
    const { tabs = {} } = await chrome.storage.session.get('tabs');
    tabs[tabId] = change === null ? 0 : (tabs[tabId] || 0) + change;
    await chrome.storage.session.set({ tabs });
  });
}

chrome.tabs.onRemoved.addListener((tabId) => enqueue(async () => {
  const { tabs = {} } = await chrome.storage.session.get('tabs');
  delete tabs[tabId];
  await chrome.storage.session.set({ tabs });
}));

// ---------- Ayar güvenliği ----------
// Katı modda kumar korumasını gevşeten değişiklik yalnızca ayarlar sayfasındaki bekleme süresinden sonra kabul edilir.
function weakens(values, s) {
  return (values.kumarAds === false && s.kumarAds) || (values.kumarSites === false && s.kumarSites)
    || (values.strict === false && s.strict) || (Array.isArray(values.kumarAllow) && values.kumarAllow.some((d) => !s.kumarAllow.includes(d)));
}

// ---------- Mesajlar ----------
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const own = chrome.runtime.getURL('');
  const fromExtension = !!sender.url?.startsWith(own); // popup, ayarlar, engel sayfası
  const fromPage = !!sender.tab && !fromExtension; // içerik betiği (about:blank çerçeveler dahil)
  switch (message?.type) {
    case 'cosmetic': {
      if (!sender.tab) return;
      const target = { tabId: sender.tab.id, documentIds: [sender.documentId] };
      const family = familyOf(domainChain(message.host));
      if (family?.js) chrome.scripting.executeScript({ target, files: [family.js] }).catch(() => {});
      cssFor(message.host, family).then((css) => {
        if (!css) return;
        return chrome.scripting.insertCSS({ target, css, origin: 'USER' });
      }).catch(() => {}); // sekme/çerçeve bu arada kapanmış olabilir
      return;
    }
    case 'smart-allow': {
      if (!fromPage || sender.frameId !== 0 || typeof message.sig !== 'string') return;
      enqueue(async () => {
        const { smartAllow } = await settings();
        const entry = `${K.site(new URL(sender.url).hostname)} ${message.sig.slice(0, 200)}`;
        await chrome.storage.local.set({ smartAllow: [...new Set([...smartAllow, entry])].slice(-LEARNED_MAX) });
      });
      return;
    }
    case 'kumar-reset':
      if (fromPage && sender.frameId === 0) tabCount(sender.tab.id, null);
      return;
    case 'kumar-hidden': {
      if (!fromPage) return;
      const added = Math.max(0, Math.min(500, Number(message.added) || 0));
      if (added) { tabCount(sender.tab.id, added); bumpStat('kumarHidden', added); }
      if (Array.isArray(message.domains) && message.domains.length) enqueue(() => learn(message.domains.slice(0, 50)));
      return;
    }
    case 'kumar-site': {
      if (!fromPage || sender.frameId !== 0) return;
      enqueue(async () => {
        const s = await settings();
        const host = K.site(new URL(sender.url).hostname);
        if (!kumarState(s).sites || s.kumarAllow.includes(host)) return;
        if (K.LICENSED.includes(host) && !s.licensed) return;
        await learn([host], true);
        bumpStat('sitesBlocked');
        const url = `${chrome.runtime.getURL('blocked/blocked.html')}?r=page#${sender.url}`;
        await chrome.tabs.update(sender.tab.id, { url }).catch(() => {});
      });
      return;
    }
    case 'kumar-blocked':
      if (!fromExtension) return;
      bumpStat(message.closed ? 'popupsClosed' : 'sitesBlocked');
      return;
    case 'kumar-allow': {
      if (!fromExtension) return;
      enqueue(async () => {
        const s = await settings();
        if (s.strict) return respond({ ok: false, reason: 'strict' });
        let host;
        try { host = K.site(new URL(message.url).hostname); } catch { return respond({ ok: false }); }
        await chrome.storage.local.set({
          kumarAllow: [...new Set([...s.kumarAllow, host])],
          learned: s.learned.filter((d) => d !== host),
        });
        await apply();
        respond({ ok: true, host });
      }).then(() => respond({ ok: false })); // iş hata verdiyse yanıtsız kalmasın
      return true;
    }
    case 'set': {
      if (!fromExtension) return;
      enqueue(async () => {
        const s = await settings();
        if (weakens(message.values, s) && !message.confirmStrict) return respond({ ok: false, reason: 'strict' });
        const values = Object.fromEntries(Object.entries(message.values).filter(([key]) => key in DEFAULTS));
        await chrome.storage.local.set(values);
        await apply();
        respond({ ok: true });
      }).then(() => respond({ ok: false }));
      return true;
    }
  }
});

chrome.declarativeNetRequest.setExtensionActionOptions({ displayActionCountAsBadgeText: true });
chrome.action.setBadgeBackgroundColor({ color: '#D3303A' });
chrome.action.setBadgeTextColor?.({ color: '#FFFFFF' });

chrome.runtime.onInstalled.addListener(({ reason }) => {
  sync();
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(sync);
