// data-i18n="anahtar" → metin, data-i18n-title / data-i18n-aria → nitelik.
export const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

export function translate(root = document) {
  document.documentElement.lang = chrome.i18n.getUILanguage().startsWith('tr') ? 'tr' : 'en';
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
}

export const formatNumber = (n) => new Intl.NumberFormat(chrome.i18n.getUILanguage()).format(n);

// Ayar değişikliği her zaman arka plandan geçer (kural ve betik kayıtları orada güncellenir).
export const save = (values, extra = {}) => chrome.runtime.sendMessage({ type: 'set', values, ...extra });
