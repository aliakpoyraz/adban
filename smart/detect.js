// Akıllı algılama: filtre listelerinde olmayan, sitenin kendi sunucusundan gelen reklamları izlerinden tanır.
// Her öğe puanlanır; gizlemek için iki ayrı iz (ya da dış siteye giden tek güçlü iz) ve eşik puanı gerekir. Yazı ve kullanıcı mesajı içine dokunulmaz.
(() => {
  if (globalThis.__adbanSmart || window !== window.top) return;
  globalThis.__adbanSmart = true;

  const { fold, site } = globalThis.ADBAN;
  const here = site(location.hostname || '');
  // Arama, sosyal ağ, posta ve uygulama siteleri: buradaki dış bağlantı ve görseller kullanıcı içeriğidir.
  const NEVER = /(^|\.)(google|bing|yandex|duckduckgo|yahoo|ecosia|brave|startpage|youtube|wikipedia|wikimedia|x|twitter|facebook|instagram|threads|reddit|tiktok|linkedin|pinterest|github|gitlab|stackoverflow|whatsapp|telegram|discord|twitch|kick|spotify|netflix|notion|figma|canva|apple|microsoft|live|office|outlook|proton|claude|openai|chatgpt)\.[a-z.]+$/;
  if (!here || NEVER.test(here)) return;

  // Paylaşım, mağaza, gömülü oynatıcı ve doğrulama adresleri reklam hedefi sayılmaz.
  const NEUTRAL = /^(facebook|twitter|x|instagram|youtube|youtube-nocookie|youtu|linkedin|pinterest|reddit|whatsapp|wa|t|telegram|discord|tiktok|threads|spotify|vimeo|dailymotion|twitch|kick|google|googleapis|goo|apple|microsoft|github|wikipedia|cloudflare|hcaptcha|recaptcha|gravatar|disqus|gov|etbis|eticaret|tubitak|mersis)$/;
  const SIZES = [[728, 90], [970, 250], [970, 90], [300, 250], [336, 280], [300, 600], [160, 600], [120, 600], [468, 60], [250, 250], [320, 50], [320, 100], [300, 100], [300, 50], [234, 60], [980, 120]];
  const SIZE_TEXT = new RegExp(`(?:^|\\D)(?:${SIZES.map(([w, h]) => `${w}x${h}`).join('|')})(?!\\d)`, 'i');
  const PATH = /\/(?:ads?|adverts?|advertising|advertisements?|reklam(?:lar)?|bannerlar|adserver|adclick|bannerclick|siropu)\//i;
  const FILE = /(?:^|[^a-z])(?:reklam|banner|advert)(?=$|[^a-z]|lar|lari|i(?=$|[^a-z]))/i;
  const TRACK = /[?&](?:utm_medium=(?:banner|display|cpc|cpm|paid|affiliate|sponsor\w*|reklam)|aff(?:iliate)?(?:_?id)?=|aff_sub|clickid=|click_id=|subid=|gclid=|partner_?id=|zoneid=|bannerid=)/i;
  const REF = /[?&](?:ref|referrer|referer|referans|utm_source|source|partner|via)=/i;
  // Yalın "sponsor" sayılmaz (kulüp ve etkinlik sitelerindeki sponsor logoları), "ilan" da (resmi ilan).
  const LABEL = /^(?:reklam(?:lar)?|reklamdir|sponsorlu(?: icerik| baglanti)?|sponsored|advertisement|advertorial|ads?)$/;
  const NAME = /(?:^|[\s_/-])(?:ads?|adv|adverts?|advertisement|adbox|adslot|adunit|adbanner|reklam\w*|sponsor(?:lu|ed))(?=$|[\s_/\d-])/i;
  const NAME_TR = /(?:^|[\s_-])(?:oge|kisa|uzun|tam|kullanici|uye)[_-]ad(?=$|[\s_-])/i; // Türkçe "ad" (isim)
  const USER_CONTENT = [
    'article p', 'article figure', '[itemprop=articleBody]', '[itemprop=text]', 'blockquote', 'figure', 'pre',
    '.bbWrapper', '.message-body', '.message-signature', '.message-content', '.signature', '.post-content', '.postbody',
    '.post_body', '.entry-content', '.article-body', '.article-content', '.comment', '.comments', '.msg',
    '[contenteditable]', '[role=textbox]',
  ].join(',');
  const STOP = /^(BODY|HTML|MAIN|ARTICLE|HEADER|FOOTER|NAV|FORM|TABLE|TBODY|TR|TD|UL|OL)$/;
  const THRESHOLD = 5;
  const SHOP_THRESHOLD = 8;
  // Dış siteye giden öğede tek başına yeten izler; ötekiler ikinci bir iz ister.
  const STRONG = ['path', 'label', 'rel', 'skin'];

  const units = new Map(); // gizlenen öğe → { boxes, reasons, score, sig }
  const settled = new WeakSet(); // görselleri yüklenmiş ve reklam çıkmamış öğeler
  let allowed = new Set();
  let shop = false;
  let revealed = false;
  let stopped = false;

  const parse = (raw) => { try { const url = new URL(raw, location.href); return /^https?:$/.test(url.protocol) ? url : null; } catch { return null; } };
  const sld = (domain) => domain.split('.')[0];
  function external(url) {
    if (!url) return false;
    const domain = site(url.hostname);
    if (domain === here || NEUTRAL.test(sld(domain)) || /\.gov(\.|$)|\.edu(\.|$)/.test(url.hostname)) return false;
    // Aynı sahibin öteki alan adları: hurriyet.com.tr ↔ hurriyetemlak.com
    const a = sld(domain), b = sld(here);
    return !(a.length > 3 && b.length > 3 && (a.includes(b) || b.includes(a)));
  }

  // Mağazalarda kampanya görselleri reklama benzer. Forum ve haber sitelerindeki tek ürün bağlantısı mağaza saydırmaz.
  function shopping() {
    if (/product/.test(document.querySelector('meta[property="og:type"]')?.content || '')) return true;
    const cart = [...document.querySelectorAll('a[href*="sepet" i],a[href*="cart" i],a[href*="basket" i]')].some((a) => {
      const url = parse(a.getAttribute('href'));
      return url && site(url.hostname) === here && /\/(?:sepet(?:im)?|cart|basket|checkout\/cart)\/?$/i.test(url.pathname);
    });
    return cart || [...document.querySelectorAll('script[type="application/ld+json"]')].some((el) => /"@type"\s*:\s*"(OnlineStore|Store)"/.test(el.textContent));
  }

  const imagesOf = (el) => (el.matches('img,iframe') ? [el] : [...el.querySelectorAll('img')]);
  // Satır içi bağlantının kendi kutusu görselinden küçük ölçülür; büyüğü esas alınır.
  const rectOf = (el) => [el, ...(el.matches('a') ? imagesOf(el) : [])].map((e) => e.getBoundingClientRect())
    .reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
  const sourceOf = (el) => el.currentSrc || el.src || el.dataset.src || '';
  const pathOf = (raw) => { const url = parse(raw); return url ? url.pathname : ''; };

  function adSized(el) {
    const near = (w, h) => SIZES.some(([x, y]) => Math.abs(w - x) <= 2 && Math.abs(h - y) <= 2);
    const box = el.getBoundingClientRect();
    return near(box.width, box.height) || (!!el.naturalWidth && (near(el.naturalWidth, el.naturalHeight) || near(el.naturalWidth / 2, el.naturalHeight / 2)));
  }

  // Öğenin çevresindeki sabit katman: sayfa yanındaki giydirme mi, ekranı kaplayan pencere mi?
  function layer(el) {
    const own = rectOf(el);
    for (let box = el, depth = 0; box && depth < 8 && !/^(BODY|HTML)$/.test(box.tagName); box = box.parentElement, depth++) {
      const { position } = getComputedStyle(box);
      if (position !== 'fixed' && position !== 'absolute') continue;
      const r = box.getBoundingClientRect();
      if (position === 'fixed' && r.width * r.height >= innerWidth * innerHeight * 0.6
        && own.width * own.height >= innerWidth * innerHeight * 0.06) return { kind: 'overlay', box };
      const side = r.left <= 4 || r.right >= document.documentElement.clientWidth - 4;
      if (side && own.height >= 450 && r.height >= 450 && r.width >= 80 && r.width <= innerWidth * 0.35 && r.height >= r.width * 1.5) return { kind: 'skin', box };
    }
    return null;
  }

  const labelIn = (el) => [...el.querySelectorAll('span,small,div,p,b,em,strong,h1,h2,h3,h4,h5')]
    .some((node) => !node.children.length && LABEL.test(fold(node.textContent).trim()));

  function labelled(el) {
    if (labelIn(el)) return true;
    // Hemen üstteki ya da alttaki etiket, yalnız kutuda başka içerik yoksa sayılır.
    for (let box = el.parentElement, depth = 0; box && depth < 2 && !STOP.test(box.tagName); box = box.parentElement, depth++) {
      const text = fold(box.textContent).replace(/\s+/g, ' ').trim();
      if (text.length > 60 + el.textContent.length) return false;
      for (const node of box.children) if (node !== el && !node.contains(el) && LABEL.test(fold(node.textContent).trim())) return true;
    }
    return false;
  }

  function named(el) {
    for (let box = el, depth = 0; box && depth < 4 && !STOP.test(box.tagName); box = box.parentElement, depth++) {
      const names = `${box.id} ${box.getAttribute('class') || ''}`;
      if (NAME.test(names) && !NAME_TR.test(names)) return true;
      if (box !== el && box.querySelectorAll('img,iframe').length > 3) return false; // artık liste kapsayıcısı
    }
    return false;
  }

  function evaluate(el) {
    const images = imagesOf(el);
    const link = el.matches('a') ? el : el.closest('a[href]');
    const url = parse(link?.getAttribute('href') || el.dataset.href || el.dataset.url || (el.matches('iframe') ? el.src : ''));
    const out = external(url);
    const sources = images.map(sourceOf).filter(Boolean);
    const reasons = [];
    let score = 0;
    const add = (points, reason) => { score += points; reasons.push(reason); };

    if (/\bsponsored\b/i.test(link?.rel || '')) add(3, 'rel');
    if (out && TRACK.test(url.search)) add(3, 'track');
    else if (out && REF.test(url.search)) add(2, 'ref');
    if (sources.some((s) => PATH.test(pathOf(s))) || (url && link && !out && PATH.test(url.pathname))) add(3, 'path');
    else if (sources.some((s) => FILE.test(pathOf(s).split('/').pop()))) add(out ? 2 : 1, 'file');
    if (images.some(adSized) || SIZE_TEXT.test(`${sources.map(pathOf).join(' ')} ${url?.search || ''}`)) add(2, 'size');
    const around = layer(el);
    // Kenardaki menü ve ekranı kaplayan galeri de sabit katmandır; dışarı gitmiyorsa ve reklam yolundan gelmiyorsa sayılmaz.
    // Başlığında "Reklam" yazan pencere, bağlantısı site içine gitse de reklamdır.
    const tagged = labelled(el) || (around?.kind === 'overlay' && labelIn(around.box));
    if (around && (out || reasons.includes('path') || (tagged && around.kind === 'overlay'))) add(around.kind === 'skin' ? 4 : 3, around.kind);
    if (tagged) add(3, 'label');
    if (named(el)) add(2, 'name');
    if (!reasons.length) return null;
    const strong = out && reasons.some((reason) => STRONG.includes(reason));
    if (out) score += strong ? 2 : 1;
    if (out && sources.some((s) => /\.gif$/i.test(pathOf(s)))) score += 1;

    const sig = out ? `link:${site(url.hostname)}`
      : sources.length ? `src:${pathOf(sources[0]).split('/').slice(0, -1).join('/') || '/'}`
        : `el:${el.tagName.toLowerCase()}.${(el.getAttribute('class') || '').trim().split(/\s+/)[0]}`;
    return { score, reasons, sig, around, out, sure: strong || reasons.length >= 2 };
  }

  function skip(el) {
    if (el.closest('[data-adban],[data-adban-smart]') || el.closest(USER_CONTENT)) return true;
    if (el.matches('iframe') && !external(parse(el.src))) return true;
    const r = rectOf(el);
    if (r.width < 80 || r.height < 30) return true; // simge, logo, izleme pikseli
    return el.textContent.trim().length > 160; // haber ve ürün kartı
  }

  const visible = (el) => {
    if (el.hasAttribute('data-adban-smart') || el.hasAttribute('data-adban') || el.matches('script,style,noscript,template,link')) return false;
    const style = getComputedStyle(el);
    return style.display !== 'none' && (el.offsetWidth > 1 || el.offsetHeight > 1);
  };

  function hide(el, unit) {
    const old = [el.style.getPropertyValue('display'), el.style.getPropertyPriority('display')];
    unit.boxes.push([el, old]);
    el.setAttribute('data-adban-smart', '');
    el.style.setProperty('display', 'none', 'important');
  }

  function restore(unit) {
    for (const [el, [value, priority]] of unit.boxes.splice(0)) {
      el.removeAttribute('data-adban-smart');
      if (value) el.style.setProperty('display', value, priority); else el.style.removeProperty('display');
    }
    if (unit.scroll) { unit.scroll.forEach(([root, value]) => { root.style.overflow = value; }); unit.scroll = null; }
  }

  function remove(el, unit) {
    hide(el, unit);
    // Yalnız reklamdan (ve "Reklam" etiketinden) oluşan üst kutular da kapanır.
    for (let box = el.parentElement, depth = 0; box && depth < 6 && !STOP.test(box.tagName); box = box.parentElement, depth++) {
      const own = [...box.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.data).join('').trim();
      if (own && !LABEL.test(fold(own).trim())) break;
      if ([...box.children].some((c) => visible(c) && !LABEL.test(fold(c.textContent).trim()))) break;
      hide(box, unit);
    }
    const { around } = unit;
    if (around?.kind !== 'overlay' || !around.box.isConnected) return;
    // Geriye yalnız "Kapat" düğmesi kaldıysa katman da kalkar ve kaydırma kilidi açılır.
    if (!around.box.hasAttribute('data-adban-smart')) {
      if (around.box.innerText.trim().length > 40 || around.box.querySelector('input,form,video')) return;
      hide(around.box, unit);
    }
    // Pencerenin ayrı duran karartması (Bootstrap .modal-backdrop vb.)
    for (const el of new Set([...document.body.children, ...(around.box.parentElement?.children || [])])) {
      if (el.childElementCount || el.textContent.trim() || !visible(el) || getComputedStyle(el).position !== 'fixed') continue;
      if (el.offsetWidth >= innerWidth * 0.9 && el.offsetHeight >= innerHeight * 0.9) hide(el, unit);
    }
    unit.scroll = [];
    for (const root of [document.documentElement, document.body]) {
      if (getComputedStyle(root).overflowY !== 'hidden') continue;
      unit.scroll.push([root, root.style.overflow]);
      root.style.setProperty('overflow', 'auto', 'important');
    }
  }

  // Sayfadaki görsellerin çoğu "reklam" çıkıyorsa yanılıyoruz demektir (galeri, bağlantı dizini): her şey geri açılır.
  function overreach() {
    // Adı, yolu ya da etiketi açıkça reklam diyenler sayılmaz: reklamı bol forumlar freni tetiklemesin.
    const weak = [...units.values()].filter(({ reasons }) => !reasons.some((reason) => reason === 'name' || STRONG.includes(reason))).length;
    if (weak < 12) return false;
    const rest = [...document.images].filter((img) => img.offsetWidth >= 80 && img.offsetHeight >= 30).length;
    return weak > rest;
  }

  function scan() {
    if (stopped || revealed) return;
    for (const [el, unit] of units) if (!el.isConnected) { units.delete(el); unit.boxes.length = 0; }
    const candidates = new Set();
    for (const el of document.querySelectorAll('a[href] img,img,iframe[src]')) {
      const link = el.closest('a[href]');
      candidates.add(link && link.querySelectorAll('img').length <= 3 ? link : el);
    }
    for (const el of candidates) {
      if (settled.has(el) || units.has(el) || skip(el)) continue;
      const result = evaluate(el);
      const limit = shop ? SHOP_THRESHOLD : THRESHOLD;
      if (result?.sure && result.score >= limit && !allowed.has(result.sig)) {
        const unit = { ...result, boxes: [] };
        units.set(el, unit);
        remove(el, unit);
      } else if (imagesOf(el).every((i) => i.matches('iframe') || (i.complete && i.naturalWidth > 1))) settled.add(el);
    }
    if (overreach()) { stopped = true; for (const unit of units.values()) restore(unit); units.clear(); }
  }

  // ---------- "Gizlenenleri göster" ----------
  let layerHost = null;
  let place = null;
  function reveal(on) {
    revealed = on;
    layerHost?.remove();
    layerHost = null;
    if (place) { removeEventListener('scroll', place, true); removeEventListener('resize', place); place = null; }
    for (const [el, unit] of units) { if (on) restore(unit); else remove(el, unit); }
    if (!on || !units.size) return;

    layerHost = document.createElement('div');
    layerHost.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
    const root = layerHost.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `.f{position:fixed;box-sizing:border-box;border:2px dashed #D3303A;pointer-events:none}
button{position:absolute;top:6px;left:6px;pointer-events:auto;border:0;border-radius:6px;padding:8px 12px;font:600 13px/1.2 system-ui,sans-serif;color:#fff;background:#D3303A;cursor:pointer}
button:hover{background:#B0262F}button:focus-visible{outline:2px solid #fff;outline-offset:-4px}`;
    root.append(style);
    const frames = [...units].map(([el, unit]) => {
      const frame = document.createElement('div');
      frame.className = 'f';
      const button = document.createElement('button');
      button.textContent = chrome.i18n.getMessage('smartNotAd');
      button.addEventListener('click', () => {
        allowed.add(unit.sig);
        chrome.runtime.sendMessage({ type: 'smart-allow', sig: unit.sig }).catch(() => {});
        for (const item of frames) if (item.unit.sig === unit.sig) { item.frame.remove(); units.delete(item.el); settled.add(item.el); }
      });
      frame.append(button);
      root.append(frame);
      return { el, unit, frame };
    });
    place = () => {
      for (const { el, frame } of frames) {
        const r = rectOf(el);
        frame.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;display:${r.width ? 'block' : 'none'}`;
      }
    };
    document.documentElement.append(layerHost);
    place();
    addEventListener('scroll', place, { capture: true, passive: true });
    addEventListener('resize', place);
    [...units.keys()][0].scrollIntoView({ block: 'center' });
    setTimeout(() => place?.(), 300);
  }

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message?.type === 'smart-reveal') reveal(!!message.on);
    else if (message?.type !== 'smart-state') return;
    respond({ count: units.size, revealed, stopped, shop, items: [...units.values()].map(({ score, reasons, sig }) => ({ score, reasons, sig })) });
  });

  // ---------- Çalıştırma ----------
  let timer = null;
  const later = () => { timer ??= setTimeout(() => { timer = null; scan(); }, 300); };
  chrome.storage.local.get('smartAllow').then(({ smartAllow = [] }) => {
    allowed = new Set(smartAllow.filter((entry) => entry.startsWith(`${here} `)).map((entry) => entry.slice(here.length + 1)));
    const go = () => {
      shop = shopping();
      scan();
      new MutationObserver((records) => {
        for (const { type, target } of records) {
          if (type !== 'attributes') continue;
          settled.delete(target);
          const link = target.closest('a[href]');
          if (link) settled.delete(link);
        }
        later();
      }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'src'] });
      document.addEventListener('load', later, true); // ölçü ancak görsel gelince belli olur
      addEventListener('load', () => { shop = shopping(); later(); }, { once: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true });
    else go();
  });
})();
