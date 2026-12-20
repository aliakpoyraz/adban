// Kumar koruması (içerik betiği, tüm sitelerde ve çerçevelerde çalışır).
// 1) Reklam süzgeci: bahis/casino reklamı olan bağlantı, afiş, çerçeve ve açılır katmanları gizler.
// 2) Site tespiti: açılan sayfanın kendisi bir kumar sitesiyse arka plana bildirir, arka plan engeller.
(() => {
  if (globalThis.__adbanKumar) return;
  globalThis.__adbanKumar = true;

  const { SHORTENERS, LICENSED, fold, site, hostVerdict, learnable, brandWordRe } = globalThis.ADBAN;
  const isTop = window === window.top;
  const here = site(location.hostname || '');
  const send = (message) => { try { chrome.runtime.sendMessage(message).catch(() => {}); } catch {} }; // eklenti güncellenince bağlam kopar

  if (isTop) send({ type: 'kumar-reset' });

  // ---------- Ortak sözlük ----------
  // Haber başlıklarında da geçebilen "bahis sitesi", "çekim limiti" gibi ifadeler bilerek yok.
  const PHRASE = new RegExp([
    'deneme bonus', 'free ?spin', 'free ?bet', 'cevrimsiz', 'yatirimsiz',
    '(yatirim|hos ?geldin(iz)?|kayip|nakit|kayit|uyelik|casino|bahis|spor|slot) bonus',
    'canli casino', 'online casino', 'casino bonus', 'bahis bonus', 'slot (bonus|oyunlari)',
    '(bahis|casino|slot) (guncel )?giris',
  ].join('|'));
  // Resim dosya adında reklam işareti. Yalnız "bahis"/"casino" yetmez: haber görsellerinin adında da geçer.
  const AD_SIZES = /\b(728x90|300x250|970x250|970x90|320x50|320x100|160x600|300x600|468x60|336x280|250x250)\b/;
  const ASSET = /freespin|deneme-?bonus|bonus-?veren|casino-?bonus|bahis-?bonus|hos-?geldin-?bonus/;
  const MEDIA = 'img,picture,video,canvas,svg,iframe,embed,object';
  const STOP = /^(BODY|HTML|MAIN|ARTICLE|HEADER|FOOTER|NAV|FORM|TABLE|TBODY|UL|OL)$/;
  const REDIRECT_PARAM = /^(url|u|to|target|link|redirect|redir|r|go|out|dest|destination|href)$/i;
  const REDIRECT_PATH = /\/(go|out|git|gir|yonlendir|redirect|link|reklam|sponsor|ads?)\//i;

  // ---------- Ayarlar ----------
  let config = null;
  chrome.storage.local.get(['kumarAds', 'kumarSites', 'licensed', 'kumarAllow', 'paused', 'strict']).then((s) => {
    config = {
      ads: s.kumarAds !== false,
      sites: s.kumarSites !== false,
      licensed: !!s.licensed,
      // Kullanıcı "kumar sitesi değil" dediyse site tespiti atlanır, reklam süzgeci sürer.
      allowed: (s.kumarAllow || []).includes(here),
    };
    if (s.paused && !s.strict) return;
    start();
  });

  // ---------- Reklam süzgeci ----------
  const seen = new WeakSet();
  const pending = []; // kuşkulu afişler: sayfada kesin işaret çıkarsa gizlenir
  const found = new Set(); // öğrenilecek kumar alan adları
  let infested = false;
  let hiddenCount = 0;
  let reported = 0;

  function domainsOf(raw) {
    let url;
    try { url = new URL(raw, location.href); } catch { return null; }
    if (!/^https?:$/.test(url.protocol)) return null;
    const domains = [site(url.hostname)];
    // Kendi sitesindeki yönlendirme bağlantıları: /git?url=https://casibom912.com
    for (const [key, value] of url.searchParams) {
      if (!REDIRECT_PARAM.test(key) || !/^(https?:|\/\/|[a-z0-9-]+\.[a-z]{2,})/i.test(value)) continue;
      try { domains.push(site(new URL(/^https?:/i.test(value) ? value : `https://${value.replace(/^\/\//, '')}`).hostname)); } catch {}
    }
    if (REDIRECT_PATH.test(url.pathname)) {
      let path = url.pathname;
      try { path = decodeURIComponent(path); } catch {}
      const word = fold(path).match(brandWordRe);
      if (word) domains.push(`${word[1]}.redirect`);
    }
    return { url, domains };
  }

  function label(el) {
    let text = `${el.textContent.slice(0, 300)} ${el.title || ''} ${el.getAttribute('aria-label') || ''}`;
    for (const img of el.querySelectorAll('img')) text += ` ${img.alt} ${img.title}`;
    return fold(text);
  }

  function assetHint(el) {
    const sources = [];
    const push = (value) => { if (value) sources.push(value.split(/[?#]/)[0]); };
    const imgs = el.matches('img') ? [el] : el.querySelectorAll('img,source,video');
    for (const img of imgs) { push(img.currentSrc || img.src); push(img.getAttribute('srcset')); }
    push(el.style?.backgroundImage);
    const text = fold(sources.join(' '));
    return ASSET.test(text) || brandWordRe.test(text) || (AD_SIZES.test(text) && /casino|bahis|slot|bet/.test(text));
  }

  // Haber görselleri (makale içi, yatay 16:9 civarı) afiş sayılmaz; afişler ya çok yatay/dikey ya da standart ölçüde.
  function adShaped(img) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) return false;
    const ratio = w / h;
    return ratio >= 2.5 || ratio <= 0.45 || AD_SIZES.test(`${w}x${h}`);
  }

  const isBanner = (el) => !!(el.matches(MEDIA) || el.querySelector(MEDIA) || el.style?.backgroundImage
    || (el.offsetWidth >= 200 && el.offsetHeight >= 40 && el.textContent.trim().length < 40));

  const shown = (el) => {
    if (el.hasAttribute('data-adban')) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (el.offsetWidth > 1 || el.offsetHeight > 1) return true;
    return el.matches(MEDIA) || !!el.textContent.trim();
  };

  function hideEl(el) {
    el.setAttribute('data-adban', '');
    el.style.setProperty('display', 'none', 'important');
  }

  // Reklam kutusu yalnızca gizlenen öğelerden oluşuyorsa boş kutu da kalkar.
  function collapse(el) {
    let last = el;
    for (let box = el.parentElement, depth = 0; box && depth < 6; box = box.parentElement, depth++) {
      if (STOP.test(box.tagName)) break;
      const text = [...box.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
      if (text || [...box.children].some(shown)) break;
      hideEl(box);
      last = box;
    }
    releaseOverlay(last);
  }

  // Sayfayı kaplayan açılır reklam katmanı gizlendiyse sitenin kilitlediği kaydırmayı geri açar.
  function releaseOverlay(el) {
    for (let box = el, depth = 0; box && depth < 8 && !STOP.test(box.tagName); box = box.parentElement, depth++) {
      const style = getComputedStyle(box);
      if (style.position !== 'fixed' && style.position !== 'sticky') continue;
      if ([...box.children].some(shown)) return;
      hideEl(box);
      const wide = box.offsetWidth * box.offsetHeight >= innerWidth * innerHeight * 0.4 || style.inset === '0px';
      if (!wide) return;
      for (const root of [document.documentElement, document.body]) {
        if (root && getComputedStyle(root).overflow === 'hidden') root.style.setProperty('overflow', 'auto', 'important');
      }
      return;
    }
  }

  function remove(el) {
    if (el.hasAttribute('data-adban')) return;
    hideEl(el);
    collapse(el);
    hiddenCount++;
  }

  function verdictOf(domains) {
    let verdict = 0;
    for (const domain of domains) {
      if (domain.endsWith('.redirect')) { verdict = 2; continue; }
      const v = domain === here ? 0 : hostVerdict(domain);
      if (v === 2 && learnable(domain)) found.add(domain);
      verdict = Math.max(verdict, v);
    }
    return verdict;
  }

  // Metin içindeki bağlantı (kaynakça, haber cümlesi) reklam değildir: çevresinde bağlantı dışı metin çoksa dokunulmaz.
  // Reklam bloklarında ise metin neredeyse yalnızca bağlantılardan oluşur ("X giriş - Y giriş - …").
  function inProse(el) {
    if (el.querySelector(MEDIA)) return false;
    const block = el.closest('p,li,td,dd,blockquote,cite,figcaption');
    if (!block) return false;
    let linkText = 0;
    for (const a of block.querySelectorAll('a')) linkText += a.textContent.trim().length;
    const plain = block.textContent.replace(/\s+/g, ' ').trim().length - linkText;
    return plain > 40 && plain > linkText;
  }

  function checkLink(el, href) {
    const target = domainsOf(href);
    if (!target) return;
    const external = target.domains.some((d) => d !== here);
    if (!external) return;
    const verdict = verdictOf(target.domains);
    if (inProse(el)) {
      // Düzyazıda yalnız kesin yasa dışı bahis adresine giden bağlantı kalkar.
      if (target.domains.some((d) => d !== here && learnable(d))) remove(el);
      return;
    }
    const text = label(el);
    if (verdict === 2 || PHRASE.test(text) || assetHint(el)) {
      infested = true;
      remove(el);
    } else if (verdict === 1 && (isBanner(el) || /casino|bahis|slot|bonus/.test(text))) {
      infested = true;
      remove(el);
    } else if (verdict === 1 || (SHORTENERS.includes(target.domains[0]) && (el.querySelector(MEDIA) || !el.textContent.trim()))) {
      pending.push(el);
    }
  }

  function scanAds() {
    for (const el of document.querySelectorAll('a[href],area[href],[data-href],[data-url],[data-link]')) {
      if (seen.has(el)) continue;
      seen.add(el);
      const href = el.getAttribute('href') || el.dataset.href || el.dataset.url || el.dataset.link;
      if (href) checkLink(el, href);
    }
    // Başka siteden yüklenen reklam çerçeveleri
    for (const frame of document.querySelectorAll('iframe[src],frame[src],embed[src],object[data]')) {
      if (seen.has(frame)) continue;
      seen.add(frame);
      const target = domainsOf(frame.getAttribute('src') || frame.getAttribute('data'));
      if (target && verdictOf(target.domains.filter((d) => d !== here)) === 2) {
        infested = true;
        remove(frame);
      }
    }
    // Bağlantısız (tıklaması betikle yapılan) afiş resimleri
    for (const img of document.querySelectorAll('img')) {
      if (seen.has(img) || img.closest('[data-adban]')) continue;
      if (!img.complete && !img.src) continue;
      seen.add(img);
      if (!assetHint(img)) continue;
      const small = img.complete && img.naturalWidth > 0 && img.naturalWidth < 60 && img.naturalHeight < 60;
      if (small) continue;
      if (img.closest('article,figure,[itemprop=articleBody]') && !adShaped(img)) continue;
      infested = true;
      remove(img.closest('a,[onclick],[role=link]') || img);
    }
    if (infested) for (const el of pending.splice(0)) if (el.isConnected) remove(el);
    report();
  }

  function report() {
    const added = hiddenCount - reported;
    if (!added && !found.size) return;
    reported = hiddenCount;
    send({ type: 'kumar-hidden', added, domains: [...found].slice(0, 50) });
    found.clear();
  }

  // ---------- Site tespiti ----------
  // Platformlar ve arama motorları kumar içeriği gösterse de kumar sitesi değildir.
  const NEVER = /(^|\.)(google|bing|yandex|duckduckgo|yahoo|ecosia|startpage|brave|youtube|wikipedia|x|twitter|facebook|instagram|reddit|tiktok|linkedin|github|eksisozluk|whatsapp|telegram|t|discord|twitch|kick|archive|medium|substack|wordpress|blogspot)\.[a-z.]+$/;

  const NAV = new Set([
    'casino', 'canli casino', 'live casino', 'slot', 'slotlar', 'slots', 'slot oyunlari', 'canli bahis',
    'spor bahisleri', 'spor bahis', 'bahis', 'sanal sporlar', 'sanal bahis', 'poker', 'rulet', 'roulette',
    'blackjack', 'tombala', 'bingo', 'aviator', 'crash', 'jackpot', 'canli oyunlar', 'casino oyunlari',
    'masa oyunlari', 'live dealer', 'sportsbook', 'sports betting', 'e-spor bahisleri', 'kazino', 'baccarat',
  ]);
  const MONEY = /^(para yatir|para cek|yatirim yap|yatirim|cekim|deposit|withdraw|bonuslar|promosyonlar)$/;
  const PROVIDERS = /pragmatic ?play|evolution gaming|\bezugi\b|\bspribe\b|playtech|\bnetent\b|play'?n ?go|amusnet|egt digital|red tiger|hacksaw gaming|nolimit city|relax gaming|betsoft|habanero|\bwazdan\b|microgaming|yggdrasil|endorphina|smartsoft|\bbetgames\b|\btvbet\b|sweet bonanza|gates of olympus|big bass|sugar rush|book of dead|starlight princess|the dog house|wolf gold|zeus vs hades|crazy time|lightning roulette/g;
  const LICENSE = /curacao|antillephone|malta gaming authority|gaming curacao|mga\/b2c|kahnawake/;
  const CARE = /sorumlu oyun|responsible gaming|gamcare|begambleaware|gambling can be addictive/;
  const PAYMENT = /papara|payfix|mefete|parazula|cmt cuzdan|jeton cuzdan|astropay|paycell|pep ?para/g;
  const HEAD_CASINO = /\b(casino|kazino|slot|rulet|blackjack|baccarat|bakara|poker|jackpot)\b/;
  const HEAD_BET = /\b(canli bahis|spor bahis\w*|bahis sitesi|bahis)\b/;

  let decided = false;

  function classify() {
    if (decided || !isTop || !config.sites || config.allowed || !here || NEVER.test(here)) return;
    if (LICENSED.includes(here) && !config.licensed) return;

    const meta = (name) => document.querySelector(`meta[name="${name}"],meta[property="${name}"]`)?.content || '';
    const head = fold(`${document.title} ${meta('description')} ${meta('og:site_name')} ${meta('og:title')} ${document.querySelector('h1')?.textContent || ''}`);
    const body = fold((document.body?.textContent || '').slice(0, 200000));

    const nav = new Set();
    let money = 0;
    for (const el of document.querySelectorAll('a,button,[role=tab],[role=menuitem],[role=button]')) {
      const text = fold(el.textContent).replace(/\s+/g, ' ').trim();
      if (!text || text.length > 30) continue;
      if (NAV.has(text)) nav.add(text);
      else if (MONEY.test(text)) money++;
      if (nav.size >= 6) break;
    }
    const alts = fold([...document.querySelectorAll('img[alt]')].slice(0, 400).map((i) => i.alt).join(' '));
    const providers = new Set([...`${body} ${alts}`.matchAll(PROVIDERS)].map((m) => m[0]));
    const payments = new Set([...body.matchAll(PAYMENT)].map((m) => m[0]));
    const host = hostVerdict(here);

    const reasons = [];
    let score = 0;
    const add = (points, reason) => { score += points; reasons.push(reason); };
    if (host === 2) add(3, 'domain');
    else if (host === 1) add(1, 'domain-weak');
    if (PHRASE.test(head) || brandWordRe.test(head)) add(3, 'title-bonus');
    if (HEAD_CASINO.test(head)) add(2, 'title-casino');
    if (HEAD_BET.test(head)) add(2, 'title-bet');
    if (nav.size >= 3) add(3, 'menu');
    else if (nav.size === 2) add(2, 'menu-weak');
    if (money >= 2) add(1, 'money');
    if (providers.size >= 3) add(3, 'providers');
    else if (providers.size === 2) add(1, 'providers-weak');
    if (LICENSE.test(body)) add(2, 'license');
    if (CARE.test(body)) add(1, 'care');
    if (payments.size >= 2) add(1, 'payments');

    // Tek başına başlık yetmez: sitenin kendisinde kumar menüsü, oyun sağlayıcısı ya da kumar adı olmalı.
    const structural = nav.size >= 2 || providers.size >= 2 || host === 2;
    if (structural && score >= 7) {
      decided = true;
      send({ type: 'kumar-site', host: here, url: location.href, score, reasons });
    }
  }

  // ---------- Çalıştırma ----------
  let timer = null;
  let checks = 0;
  const run = () => {
    timer = null;
    if (config.ads) scanAds();
    // Sayfa içeriği geç gelen (SPA) sitelerde tespit ilk 15 sn içinde birkaç kez yinelenir.
    if (config.sites && checks < 6 && performance.now() < 15000) { checks++; classify(); }
  };
  const later = () => { timer ??= setTimeout(run, 300); };

  function start() {
    const go = () => {
      run();
      new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'src'] });
      if (config.sites) setTimeout(run, 2500);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true });
    else go();
  }
})();
