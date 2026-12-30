// Siteye özel gizleme kurallarını arka plandan ister; CSS'i arka plan enjekte eder.
if (location.hostname) {
  chrome.runtime.sendMessage({ type: 'cosmetic', host: location.hostname.replace(/^www\./, '') }).catch(() => {});
}

// Reklamı engellenen kutuların sayfada bıraktığı boşluğu kapatır.
// Boş olmak tek başına yetmez (slayt, iskelet ekran, menü): kutuda ya da içinde reklam izi aranır.
(() => {
  const CANDIDATES = ['ad', 'reklam', 'sponsor', 'dfp', 'banner'].map((w) => `[id*="${w}" i],[class*="${w}" i]`).join(',');
  const AD_RE = /(?:^|[\s_/-])(?:ads?|adv|adverts?|advertisement|adbox|adsense|adsbygoogle|adslot|adunit|adrenderer|dfp|reklam(?:lar|alani?)?|sagreklam|sponsor(?:lu|ed)?|banner-?(?:ad|reklam)s?)(?=$|[\s_/\d-])/i;
  const LABEL_RE = /^(?:reklam(?:lar)?|advertisement|ads?|sponsorlu|ilan)?$/i;
  const CONTENT = 'img,picture,video,audio,iframe,object,embed,canvas,svg,input,button,textarea,select,form';
  const IGNORE = 'script,style,noscript,template,link,meta';
  const BOX = 'div,section,aside,ins,center,p,li,figure';
  const NAME_RE = /(?:^|[\s_-])(?:oge|kisa|uzun|tam|kullanici|uye)[_-]ad(?=$|[\s_-])/i; // Türkçe "ad" (isim)
  const closed = new Map(); // öğe → önceki satır içi display değeri

  function isAd(el) {
    const names = `${el.id} ${el.getAttribute('class') || ''}`;
    return AD_RE.test(names) && !NAME_RE.test(names);
  }
  const drawn = (el, pseudo) => {
    const { content, backgroundImage } = getComputedStyle(el, pseudo);
    return backgroundImage !== 'none' || (pseudo && !['none', 'normal', '""'].includes(content));
  };
  const hidden = (el) => closed.has(el) || getComputedStyle(el).display === 'none';

  // Görünür olmasa bile gerçek içerik (kapalı menü, sıradaki slayt) kutuyu dolu sayar; yalnız gizli reklam atlanır.
  function empty(el) {
    let text = '';
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) { text += node.data; continue; }
      if (node.nodeType !== Node.ELEMENT_NODE || node.matches(IGNORE)) continue;
      if (isAd(node) && hidden(node)) continue;
      if (node.matches(CONTENT) || node.shadowRoot || !empty(node)) return false;
    }
    return LABEL_RE.test(text.trim()) && !drawn(el) && !drawn(el, '::before') && !drawn(el, '::after');
  }

  function close(el) {
    closed.set(el, [el.style.getPropertyValue('display'), el.style.getPropertyPriority('display')]);
    el.style.setProperty('display', 'none', 'important');
  }

  function reopen(el) {
    const [value, priority] = closed.get(el);
    closed.delete(el);
    if (value) el.style.setProperty('display', value, priority); else el.style.removeProperty('display');
  }

  function sweep() {
    // Sonradan içerik gelen kutu geri açılır.
    for (const el of [...closed.keys()]) {
      if (!el.isConnected) closed.delete(el);
      else if (!empty(el)) reopen(el);
    }
    for (const slot of document.querySelectorAll(CANDIDATES)) {
      if (closed.has(slot) || !slot.matches(BOX) || !isAd(slot)) continue;
      let el = hidden(slot) ? slot.parentElement : slot;
      let top = null;
      while (el && el.matches(BOX) && !closed.has(el) && empty(el)) { top = el; el = el.parentElement; }
      if (top && top.offsetHeight >= 20 && top.offsetWidth >= 20) close(top);
    }
  }

  let timer = null;
  const later = () => { timer ??= setTimeout(() => { timer = null; sweep(); }, 800); };
  function start() {
    later();
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  }
  if (window !== top) return;
  // Ağır sayfalarda load çok geç gelir; en fazla 3 sn beklenir.
  let started = false;
  const once = () => { if (!started && document.body) { started = true; start(); } };
  if (document.readyState === 'complete') once();
  else {
    addEventListener('load', once, { once: true });
    const soon = () => setTimeout(once, 3000);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', soon, { once: true }); else soon();
  }
})();
