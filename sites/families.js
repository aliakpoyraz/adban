// Alan adını sık değiştiren siteler. Filtre listelerinde ailenin eski adreslerine
// yazılmış gizleme kuralları ve buradaki kurallar ailenin her adresinde uygulanır.
export const FAMILIES = [
  {
    name: 'dizipal',
    host: /^dizipal\d*\.[a-z]{2,}$/, // dizipal2168.com → dizipal2169.com …
    hide: [
      '.ad-container', '.ad-banner-container', '.footer-sticky-ad', '.footer-floating-ad', '#mobileTopAd',
      '.embed-text-banner', '.pageskin-desktop-wrapper', '.pageskin-click-left', '.pageskin-click-right',
      '.pageskin-mobile-wrapper',
      // Yedek: oynatıcı reklam kutusunu gizli görünce reklamı kendisi geçiyor.
      '#prerollAd',
    ],
    css: ['body.has-footer-ad{padding-bottom:0!important}'],
    js: 'sites/dizipal.js',
  },
];

// Alt alan adlarıyla gelen sayfalar için zincirin herhangi bir halkası eşleşebilir.
export const familyOf = (chain) => FAMILIES.find((family) => chain.some((host) => family.host.test(host)));
