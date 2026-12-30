// Filtre listelerinde henüz olmayan gizleme kuralları. build.mjs bu dosyaya dokunmaz.
// '*' her sitede geçerlidir; diğer anahtarlar alt alan adlarını da kapsar.
export const CUSTOM = {
  // Siropu Ads Manager: XenForo forumlarının (TurkMMO vb.) giydirme ve banner eklentisi
  '*': ['.samBgBannerItem', '.samBannerUnit'],
  'turkmmo.com': ['a[href*="utm_medium=banner"]'],
  'pvpizle.com': ['[id^="ad-"]'],
};

// Gizlemenin yetmediği yerler: reklam sütunu kalkınca içeriği genişleten kurallar.
export const CUSTOM_CSS = {
  'forum.donanimhaber.com': [
    '.sayfafull:has(> .sagtaraf .sagreklam):not(:has(.sagtaraf-feed-module > *)) > .sagtaraf{display:none!important}',
    '.sayfafull:has(> .sagtaraf .sagreklam):not(:has(.sagtaraf-feed-module > *)) > .soltaraf{width:100%!important;max-width:none!important}',
  ],
};
