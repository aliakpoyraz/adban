#!/usr/bin/env node
// Filtre listelerini indirir; ağ kurallarını DNR JSON'una, kozmetik kuralları CSS'e çevirir.
// Kullanım: node scripts/build.mjs  (listeleri güncellemek için tekrar çalıştır, sonra eklentiyi yenile)
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Yeni liste eklenirse manifest.json > rule_resources'a da aynı id ile eklenmeli.
const LISTS = [
  { id: 'easylist', url: 'https://easylist.to/easylist/easylist.txt' },
  { id: 'easyprivacy', url: 'https://easylist.to/easylist/easyprivacy.txt' },
  { id: 'turkish', url: 'https://filters.adtidy.org/extension/chromium/filters/13.txt' },
];

const TYPES = {
  script: 'script', image: 'image', stylesheet: 'stylesheet', css: 'stylesheet', object: 'object',
  xmlhttprequest: 'xmlhttprequest', xhr: 'xmlhttprequest', subdocument: 'sub_frame', frame: 'sub_frame',
  ping: 'ping', beacon: 'ping', websocket: 'websocket', media: 'media', font: 'font', other: 'other',
  document: 'main_frame', doc: 'main_frame',
};

const HOST_RE = /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/;
const STRICT_HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const OPTIONS_RE = /^~?[a-z0-9-]+(=[^,]+)?(,~?[a-z0-9-]+(=[^,]+)?)*$/i;
const HOST_PATTERN_RE = /^\|\|([a-z0-9_-]+(?:\.[a-z0-9_-]+)+)\^$/i;
const COSMETIC_RE = /^([^#]*)#([@?$%]{0,2})#(.+)$/;
const COSMETIC_DOMAINS_RE = /^[a-z0-9.,~*_-]*$/i;
// Tarayıcının yerel olarak anlamadığı (uBO/AdGuard/ABP'ye özel) seçiciler
const PROCEDURAL_RE = /:(?:has-text|contains|xpath|matches-css(?:-before|-after)?|matches-attr|matches-path|matches-media|matches-prop|upward|remove|remove-attr|remove-class|style|min-text-length|watch-attr|others|nth-ancestor|if|if-not|spath)\(|:-abp-|[{}]/;

function parseDomains(value) {
  const include = [], exclude = [];
  let hadInclude = false;
  for (const raw of value.toLowerCase().split('|')) {
    const negated = raw.startsWith('~');
    const host = negated ? raw.slice(1) : raw;
    if (!negated) hadInclude = true;
    if (!HOST_RE.test(host)) {
      if (negated) return null; // istisna düşerse kural fazla genişler
      continue;
    }
    (negated ? exclude : include).push(host);
  }
  if (hadInclude && !include.length) return null;
  return { include, exclude };
}

function parseNetwork(line) {
  let allow = false;
  if (line.startsWith('@@')) { allow = true; line = line.slice(2); }

  let pattern = line, options = [];
  const dollar = line.lastIndexOf('$');
  if (dollar >= 0 && OPTIONS_RE.test(line.slice(dollar + 1))) {
    pattern = line.slice(0, dollar);
    options = line.slice(dollar + 1).split(',');
  }
  if (pattern.length > 1 && pattern.startsWith('/') && pattern.endsWith('/')) return null; // regex
  if (/[^\x21-\x7e]/.test(pattern)) return null;

  const condition = {};
  const types = new Set(), notTypes = new Set();
  let important = false;
  for (const raw of options) {
    const negated = raw.startsWith('~');
    const body = negated ? raw.slice(1) : raw;
    const eq = body.indexOf('=');
    const name = (eq < 0 ? body : body.slice(0, eq)).toLowerCase();
    const value = eq < 0 ? '' : body.slice(eq + 1);
    if (name in TYPES) { (negated ? notTypes : types).add(TYPES[name]); continue; }
    switch (name) {
      case 'third-party': case '3p': condition.domainType = negated ? 'firstParty' : 'thirdParty'; break;
      case 'first-party': case '1p': condition.domainType = negated ? 'thirdParty' : 'firstParty'; break;
      case 'match-case': condition.isUrlFilterCaseSensitive = true; break;
      case 'important': important = true; break;
      case 'domain': case 'from': {
        const domains = parseDomains(value);
        if (!domains) return null;
        if (domains.include.length) condition.initiatorDomains = domains.include;
        if (domains.exclude.length) condition.excludedInitiatorDomains = domains.exclude;
        break;
      }
      case 'denyallow': {
        const hosts = value.toLowerCase().split('|');
        if (!hosts.every((h) => HOST_RE.test(h))) return null;
        condition.excludedRequestDomains = hosts;
        break;
      }
      default: return null; // csp, redirect, popup, removeparam, generichide... desteklenmiyor
    }
  }

  let action = allow ? 'allow' : 'block';
  notTypes.delete('main_frame');
  if (types.has('main_frame')) {
    if (!allow) {
      types.delete('main_frame');
      if (!types.size) return null;
    } else {
      action = 'allowAllRequests';
      const frames = ['main_frame'];
      if (types.has('sub_frame')) frames.push('sub_frame');
      types.clear();
      frames.forEach((t) => types.add(t));
    }
  }
  if (types.size) condition.resourceTypes = [...types];
  else if (notTypes.size) condition.excludedResourceTypes = [...notTypes, 'main_frame'];

  let host = null;
  if (pattern === '' || pattern === '*') {
    if (!condition.initiatorDomains) return null;
  } else {
    const m = HOST_PATTERN_RE.exec(pattern);
    if (m && !condition.isUrlFilterCaseSensitive) host = m[1].toLowerCase();
    else {
      if (pattern.startsWith('||*')) pattern = pattern.slice(2);
      if (/^[|*^]*$/.test(pattern)) return null;
      condition.urlFilter = pattern;
    }
  }

  const priority = (allow ? 2 : 1) + (important ? 2 : 0);
  return { action, priority, condition, host };
}

function parseCosmetic(match, cosmetic) {
  const [, domainPart, kind, selector] = match;
  if (kind !== '' && kind !== '@') return;
  if (selector.startsWith('+js(') || selector.startsWith('^') || PROCEDURAL_RE.test(selector)) return;

  const include = [], exclude = [];
  for (const raw of domainPart.toLowerCase().split(',').filter(Boolean)) {
    const negated = raw.startsWith('~');
    const host = negated ? raw.slice(1) : raw;
    if (!STRICT_HOST_RE.test(host)) continue;
    (negated ? exclude : include).push(host);
  }
  const add = (map, host) => (map[host] ??= new Set()).add(selector);

  if (kind === '@') {
    if (!domainPart) cosmetic.dropped.add(selector);
    else include.forEach((h) => add(cosmetic.except, h));
    return;
  }
  if (!domainPart || (!include.length && exclude.length)) cosmetic.generic.add(selector);
  else if (!include.length) return;
  else include.forEach((h) => add(cosmetic.hide, h));
  exclude.forEach((h) => add(cosmetic.except, h));
}

function toRules(parsed) {
  const groups = new Map(), singles = new Set();
  for (const { action, priority, condition, host } of parsed) {
    const key = JSON.stringify({ priority, action: { type: action }, condition });
    if (!host) { singles.add(key); continue; }
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key).add(host);
  }
  const rules = [];
  const push = (rule) => rules.push({ id: rules.length + 1, ...rule });
  for (const [key, hosts] of groups) {
    const base = JSON.parse(key);
    const list = [...hosts];
    for (let i = 0; i < list.length; i += 10000) {
      push({ ...base, condition: { ...base.condition, requestDomains: list.slice(i, i + 10000) } });
    }
  }
  for (const key of singles) push(JSON.parse(key));
  return rules;
}

const cosmetic = { generic: new Set(), dropped: new Set(), hide: {}, except: {} };
await mkdir(path.join(ROOT, 'rules'), { recursive: true });
await mkdir(path.join(ROOT, 'cosmetic'), { recursive: true });

let total = 0;
for (const list of LISTS) {
  const response = await fetch(list.url);
  if (!response.ok) throw new Error(`${list.id}: HTTP ${response.status}`);
  const parsed = [];
  let filters = 0, skipped = 0;
  for (const raw of (await response.text()).split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('!') || line.startsWith('[') || line.includes('$$') || line.includes('$@$')) continue;
    const match = COSMETIC_RE.exec(line);
    if (match && COSMETIC_DOMAINS_RE.test(match[1])) { parseCosmetic(match, cosmetic); continue; }
    filters++;
    const rule = parseNetwork(line);
    if (rule) parsed.push(rule); else skipped++;
  }
  const rules = toRules(parsed);
  total += rules.length;
  await writeFile(path.join(ROOT, 'rules', `${list.id}.json`), JSON.stringify(rules));
  console.log(`${list.id}: ${filters} ağ filtresi, ${skipped} atlandı, ${rules.length} DNR kuralı`);
}

const HIDE = '{display:none!important}';
const generic = [...cosmetic.generic].filter((s) => !cosmetic.dropped.has(s));
await writeFile(path.join(ROOT, 'cosmetic', 'generic.css'), generic.map((s) => s + HIDE).join('\n'));
const plain = (map) => Object.fromEntries(Object.entries(map).map(([host, set]) => [host, [...set]]));
await writeFile(
  path.join(ROOT, 'cosmetic', 'specific.json'),
  JSON.stringify({ hide: plain(cosmetic.hide), except: plain(cosmetic.except) }),
);
// Kumar alan adı listesi (HaGeZi Gambling mini, GPL-3.0). Lisanslı Türk siteleri ayrı tutulur (ayarla açılır).
await import('../kumar/core.js');
const K = globalThis.ADBAN;
// Listede olup kumar sitesi olmayanlar (Fransız Casino market zinciri vb.)
const NOT_GAMBLING = new Set(['casino.fr', 'groupe-casino.fr', 'geantcasino.fr', 'casino-proximites.fr', 'casinodrive.fr', 'casinomax.fr']);
const GAMBLING_URL = 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/gambling.mini-onlydomains.txt';
{
  const response = await fetch(GAMBLING_URL);
  if (!response.ok) throw new Error(`kumar listesi: HTTP ${response.status}`);
  let raw = 0;
  const domains = [];
  for (const line of (await response.text()).split('\n')) {
    const domain = line.trim().toLowerCase();
    if (!domain || domain.startsWith('#')) continue;
    raw++;
    if (K.LICENSED.includes(domain) || NOT_GAMBLING.has(domain)) continue;
    domains.push(domain);
  }
  await writeFile(path.join(ROOT, 'kumar', 'domains.json'), JSON.stringify(domains));
  console.log(`kumar: ${raw} alan adı, ${domains.length} listede`);
}

console.log(`kozmetik: ${generic.length} genel, ${Object.keys(cosmetic.hide).length} siteye özel, ${Object.keys(cosmetic.except).length} istisna sitesi`);
console.log(`toplam DNR kuralı: ${total} (garantili statik limit 30000, fazlası ortak havuzdan)`);
