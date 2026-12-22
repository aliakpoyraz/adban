#!/usr/bin/env node
// adban.aliakpoyraz.com statik sitesini üretir → site/dist
// Görseller store/src/shots'tan (önce node scripts/shots.mjs), og.png store/images'tan gelir.
import { mkdir, rm, cp, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { iconSvg, RED } from './icon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'site', 'dist');
const ORIGIN = 'https://adban.aliakpoyraz.com';
// Eklentinin mağaza adresi; boşken düğme "yakında" der.
const STORE_URL = 'https://chromewebstore.google.com/detail/adban-reklam-ve-bahis-eng/lngblmcmemjkpjmogdhgpoocdaadicik';
const EMAIL = 'iletisim@aliakpoyraz.com';
const REPO = 'https://github.com/aliakpoyraz/adban';
const UPDATED = { tr: '20 Aralık 2026', en: 'December 20, 2026' };

const T = {
  tr: {
    lang: 'tr', path: '/', privacyPath: '/gizlilik/', other: { label: 'English', href: '/en/' },
    title: 'AdBan: Reklam ve Bahis Engelleyici · Chrome eklentisi',
    desc: 'Reklamları, izleyicileri ve bahis reklamlarını engelleyen, kumar sitelerini açılmadan durduran ücretsiz Chrome eklentisi. Hiçbir veri toplamaz.',
    navHow: 'Nasıl çalışır', navPrivacy: 'Gizlilik',
    add: 'Chrome’a ekle', soon: 'Yakında Chrome Web Mağazası’nda',
    h1: 'Bahis reklamı görmeden gez.',
    lead: 'AdBan reklamları ve izleyicileri engeller, sitelerdeki bahis ve casino reklamlarını kaldırır, kumar sitelerini açılmadan durdurur.',
    note: 'Ücretsiz. Hiçbir veri toplamaz.',
    before: 'AdBan olmadan', after: 'AdBan ile',
    whatH: 'Ne süzer?',
    cols: [
      ['Bahis reklamları', ['Afişler, açılır pencereler ve yapışkan bantlar', 'Sayfayı kaplayan reklam katmanları', 'Kısaltılmış ve yönlendirmeli bağlantılar', 'Sayfaya sonradan eklenen reklamlar'], 'Kumarla ilgili haberler ve görseller yerinde kalır.'],
      ['Kumar siteleri', ['79 binden fazla bilinen kumar sitesi', 'Adres değiştiren bahis markalarının yeni adresleri', 'Listelerde olmayan, içeriğinden tanınan siteler', 'Başka sayfanın kendiliğinden açtığı kumar sekmeleri'], 'Nesine, Bilyoner gibi lisanslı siteler istersen engellenir.'],
      ['Reklam ve izleyiciler', ['EasyList ve EasyPrivacy listeleri', 'AdGuard Türkçe listesi', 'YouTube video reklamları', 'Siteye göre tek dokunuşla açma, kapatma'], 'Reklam engelleme ve kumar koruması ayrı ayrı açılıp kapanır.'],
    ],
    howH: 'Listede olmayanı da tanır',
    howLead: 'Her gün yeni bir bahis adresi açılıyor. AdBan açtığın sayfayı sırayla üç yoldan değerlendirir.',
    steps: [
      ['Bilinen liste', 'Adres bilinen 79 bin kumar sitesinden biriyse sayfa hiç açılmaz.'],
      ['Marka kalıbı', 'Sürekli adres değiştiren bahis markalarının yeni numaralı adresleri adından tanınır.'],
      ['Sayfanın içeriği', 'Oyun menüsü, casino oyun sağlayıcıları, bonus teklifleri ve lisans dipnotlarına birlikte bakılır. Kumar sitesi çıkarsa engellenir, sonraki ziyarette ağ düzeyinde durdurulur.'],
    ],
    howAside: 'Yanlış tespit olursa engel sayfasından o siteye izin verebilirsin.',
    blockedAlt: 'AdBan engel sayfası: Bu site engellendi',
    strictH: 'Bırakmak isteyene katı mod',
    strictP: 'Katı modda engel sayfasından siteye geçiş yoktur ve duraklatma kumar korumasını durdurmaz. Korumayı kapatmak istersen 60 saniye beklemen gerekir. Bu süre, kararını gözden geçirmen için.',
    help: 'Kumar oynamayı bırakmak istiyorsan Yeşilay Danışmanlık Merkezi’ni (YEDAM) 115’ten ücretsiz arayabilirsin.',
    strictAlt: 'Katı modda kumar korumasını kapatma penceresi, 60 saniyelik bekleme',
    privH: 'Hiçbir veri toplamaz',
    privP: 'AdBan’ın sunucusu yok. Listeler eklentiyle birlikte gelir, sayfalar tarayıcında incelenir, hiçbir şey dışarı gönderilmez.',
    privLink: 'Gizlilik politikasını oku',
    srcLink: 'Kaynak kodu GitHub’da (MIT)',
    srcNote: 'AdBan açık kaynaklıdır, MIT lisansıyla dağıtılır.',
    footer: 'Ali Akpoyraz',
    pTitle: 'Gizlilik politikası · AdBan',
    pH1: 'AdBan gizlilik politikası',
    pDate: `Son güncelleme: ${UPDATED.tr}`,
    pBody: [
      ['', 'AdBan: Reklam ve Bahis Engelleyici (“AdBan”), Google Chrome için bir tarayıcı eklentisidir. Bu sayfa eklentinin hangi bilgileri nasıl işlediğini anlatır.'],
      ['Toplanan veri', 'AdBan hiçbir kişisel veri ya da kullanım verisi toplamaz, saklamaz, satmaz veya üçüncü taraflarla paylaşmaz. Eklentinin bir sunucusu yoktur ve hiçbir sunucuya istek göndermez.'],
      ['Tarayıcında kalan bilgiler', 'Eklentinin çalışması için şu bilgiler yalnızca tarayıcının eklenti depolamasında tutulur ve cihazından çıkmaz: ayarların, engellemeyi kapattığın ya da “kumar sitesi değil” olarak işaretlediğin siteler, AdBan’ın kendiliğinden tanıdığı kumar sitelerinin alan adları, gizlenen reklam ve engellenen site sayıları. Bunları ayarlar sayfasından silebilir ya da eklentiyi kaldırarak tamamen yok edebilirsin.'],
      ['Sayfa içeriği', 'Reklamları ve kumar sitelerini tanımak için AdBan açtığın sayfaların içeriğine tarayıcında bakar. Bu inceleme cihazında yapılır; sayfa içeriği hiçbir yere gönderilmez ve kaydedilmez.'],
      ['Açık kaynak', `AdBan’ın kaynak kodu MIT lisansıyla açıktır; bu sayfada yazanları <a href="${REPO}">kodda</a> doğrulayabilirsin.`],
      ['İletişim', `Sorular için: <a href="mailto:${EMAIL}">${EMAIL}</a>`],
    ],
  },
  en: {
    lang: 'en', path: '/en/', privacyPath: '/privacy/', other: { label: 'Türkçe', href: '/' },
    title: 'AdBan: Ad & Gambling Blocker · Chrome extension',
    desc: 'A free Chrome extension that blocks ads, trackers and betting ads, and stops gambling sites before they open. Collects no data.',
    navHow: 'How it works', navPrivacy: 'Privacy',
    add: 'Add to Chrome', soon: 'Coming soon to the Chrome Web Store',
    h1: 'Browse without betting ads.',
    lead: 'AdBan blocks ads and trackers, removes betting and casino ads from the sites you visit, and stops gambling sites before they open.',
    note: 'Free. Collects no data.',
    before: 'Without AdBan', after: 'With AdBan',
    whatH: 'What it filters',
    cols: [
      ['Betting ads', ['Banners, pop-ups and sticky bars', 'Overlays that cover the page', 'Shortened and redirecting links', 'Ads added to the page later'], 'News and images about gambling stay where they are.'],
      ['Gambling sites', ['More than 79,000 known gambling sites', 'New addresses of betting brands that keep moving', 'Sites on no list, recognized from their content', 'Gambling tabs another page opens on its own'], 'Licensed Turkish betting sites are blocked only if you choose.'],
      ['Ads and trackers', ['EasyList and EasyPrivacy', 'AdGuard Turkish list', 'YouTube video ads', 'One switch per site'], 'Ad blocking and gambling protection switch on and off separately.'],
    ],
    howH: 'It recognizes sites no list has yet',
    howLead: 'New betting addresses appear every day. AdBan checks each page you open in three steps.',
    steps: [
      ['Known list', 'If the address is one of 79,000 known gambling sites, the page never opens.'],
      ['Brand pattern', 'New numbered addresses of betting brands that keep changing domains are recognized by name.'],
      ['Page content', 'Game menus, casino game providers, bonus offers and licence footers are weighed together. If it is a gambling site it is blocked, and on the next visit it is stopped at network level.'],
    ],
    howAside: 'If a site is flagged by mistake, you can allow it from the block page.',
    blockedAlt: 'AdBan block page: This site is blocked',
    strictH: 'Strict mode for people who want to quit',
    strictP: 'In strict mode there is no way past the block page and pausing does not stop gambling protection. Turning protection off takes a 60-second wait, time to reconsider.',
    help: 'If you are in Türkiye and want to stop gambling, Yeşilay’s YEDAM line 115 is free.',
    strictAlt: 'Strict mode dialog with a 60-second wait before turning gambling protection off',
    privH: 'Collects no data',
    privP: 'AdBan has no server. Lists ship with the extension, pages are checked inside your browser, and nothing is sent anywhere.',
    privLink: 'Read the privacy policy',
    srcLink: 'Source code on GitHub (MIT)',
    srcNote: 'AdBan is open source, released under the MIT licence.',
    footer: 'Ali Akpoyraz',
    pTitle: 'Privacy policy · AdBan',
    pH1: 'AdBan privacy policy',
    pDate: `Last updated: ${UPDATED.en}`,
    pBody: [
      ['', 'AdBan: Ad &amp; Gambling Blocker (“AdBan”) is a Google Chrome extension. This page explains what information it handles and how.'],
      ['Data collected', 'AdBan does not collect, store, sell or share any personal or usage data. The extension has no server and makes no requests to any server.'],
      ['Information kept in your browser', 'To work, the extension keeps the following only in your browser’s extension storage, and it never leaves your device: your settings, the sites where you turned blocking off or marked as not gambling, the domains of gambling sites AdBan recognized on its own, and counts of hidden ads and blocked sites. You can clear these in the settings page or by removing the extension.'],
      ['Page content', 'To recognize ads and gambling sites, AdBan looks at the content of the pages you open, locally in your browser. Page content is never sent anywhere or saved.'],
      ['Open source', `AdBan’s source code is open under the MIT licence; you can check everything on this page <a href="${REPO}">in the code</a>.`],
      ['Contact', `Questions: <a href="mailto:${EMAIL}">${EMAIL}</a>`],
    ],
  },
};

const esc = (s) => s.replace(/&(?!amp;|#)/g, '&amp;');
const wordmark = '<span class="wordmark" aria-label="AdBan">Ad<span class="wm-ban">Ban</span></span>';

function head(t, { title, desc, canonical, alt }) {
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${ORIGIN}${canonical}">
${alt.map(([lang, href]) => `<link rel="alternate" hreflang="${lang}" href="${ORIGIN}${href}">`).join('\n')}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${ORIGIN}${canonical}">
<meta property="og:image" content="${ORIGIN}/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${RED}">
<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">
<link rel="icon" href="/assets/icon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="/assets/icon-180.png">
<link rel="stylesheet" href="/assets/tokens.css">
<link rel="stylesheet" href="/assets/site.css">
</head>`;
}

function bar(t, home) {
  const cta = STORE_URL
    ? `<a class="btn btn-primary" href="${STORE_URL}">${t.add}</a>`
    : `<span class="btn btn-ghost btn-soon">${t.soon}</span>`;
  return `<header class="wrap bar">
  <a class="logo" href="${t.path}"><img src="/assets/mark.svg" alt="" width="32" height="32">${wordmark}</a>
  <nav class="nav">
    ${home ? `<a href="#nasil">${t.navHow}</a>` : ''}
    <a href="${t.privacyPath}">${t.navPrivacy}</a>
    <a href="${home ? t.other.href : (t.lang === 'tr' ? '/privacy/' : '/gizlilik/')}" hreflang="${t.lang === 'tr' ? 'en' : 'tr'}">${t.other.label}</a>
    ${cta}
  </nav>
</header>`;
}

const foot = (t) => `<footer>
  <div class="wrap">
    <span>© 2026 ${t.footer}</span>
    <nav><a href="${t.privacyPath}">${t.navPrivacy}</a><a href="${REPO}">GitHub</a><a href="${t.other.href}">${t.other.label}</a><a href="mailto:${EMAIL}">${EMAIL}</a></nav>
  </div>
</footer>
</body>
</html>
`;

function home(t) {
  const big = STORE_URL ? `<a class="btn btn-primary btn-lg" href="${STORE_URL}">${t.add}</a>` : `<span class="btn btn-ghost btn-lg btn-soon">${t.soon}</span>`;
  return `${head(t, { title: t.title, desc: t.desc, canonical: t.path, alt: [['tr', '/'], ['en', '/en/'], ['x-default', '/']] })}
<body>
${bar(t, true)}
<main>
  <div class="wrap hero">
    <div>
      <h1>${t.h1}</h1>
      <p class="lead">${t.lead}</p>
      <div class="cta">${big}<span class="note">${t.note}</span></div>
    </div>
    <div class="stage" role="img" aria-label="${t.before} / ${t.after}">
      <figure class="before"><img src="/assets/img/site-before.webp" alt="" width="1280" height="800"><figcaption>${t.before}</figcaption></figure>
      <figure class="after"><img src="/assets/img/site-after.webp" alt="" width="1280" height="800"><figcaption>${t.after}</figcaption></figure>
      <figure class="pop"><img src="/assets/img/popup.webp" alt="" width="624" height="760"></figure>
    </div>
  </div>

  <section>
    <div class="wrap">
      <h2>${t.whatH}</h2>
      <div class="three">
        ${t.cols.map(([h, items, aside]) => `<div><h3>${h}</h3><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul><p class="aside">${aside}</p></div>`).join('\n        ')}
      </div>
    </div>
  </section>

  <section id="nasil">
    <div class="wrap">
      <h2>${t.howH}</h2>
      <p class="section-lead">${t.howLead}</p>
      <div class="how">
        <div>
          <ol class="steps">${t.steps.map(([b, p]) => `<li><div><b>${b}</b><p>${p}</p></div></li>`).join('')}</ol>
          <p class="aside">${t.howAside}</p>
        </div>
        <figure class="shot"><img src="/assets/img/blocked.webp" alt="${t.blockedAlt}" width="1280" height="800" loading="lazy"></figure>
      </div>
    </div>
  </section>

  <section>
    <div class="wrap split">
      <div>
        <h2>${t.strictH}</h2>
        <p>${t.strictP}</p>
        <p class="help">${t.help}</p>
      </div>
      <figure class="shot"><img src="/assets/img/strict.webp" alt="${t.strictAlt}" width="1280" height="800" loading="lazy"></figure>
    </div>
  </section>

  <section>
    <div class="wrap">
      <h2>${t.privH}</h2>
      <p class="section-lead">${t.privP}</p>
      <p>${t.srcNote}</p>
      <p class="links"><a href="${t.privacyPath}">${t.privLink}</a><a href="${REPO}">${t.srcLink}</a></p>
    </div>
  </section>
</main>
${foot(t)}`;
}

function privacy(t) {
  return `${head(t, { title: t.pTitle, desc: t.pH1, canonical: t.privacyPath, alt: [['tr', '/gizlilik/'], ['en', '/privacy/']] })}
<body>
${bar(t, false)}
<main class="wrap doc">
  <h1>${t.pH1}</h1>
  <p class="date">${t.pDate}</p>
  ${t.pBody.map(([h, p]) => `${h ? `<h2>${h}</h2>` : ''}<p>${p}</p>`).join('\n  ')}
</main>
${foot(t)}`;
}

// Eleme bandı: yukarıdan aşağı küçülen altıgen delikler
function elemeSvg(w = 1200, h = 900) {
  const gap = 26, rows = Math.ceil(h / (gap * 0.866)) + 1, out = [];
  for (let i = 0; i < rows; i++) {
    const y = i * gap * 0.866, r = 5.2 - 4.4 * (i / (rows - 1));
    for (let x = (i % 2) * gap / 2; x < w + gap; x += gap) out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMin slice"><g fill="${RED}" fill-opacity=".16">${out.join('')}</g></svg>`;
}

await rm(OUT, { recursive: true, force: true });
await mkdir(path.join(OUT, 'assets', 'img'), { recursive: true });
await cp(path.join(ROOT, 'ui', 'fonts'), path.join(OUT, 'assets', 'fonts'), { recursive: true });
await writeFile(path.join(OUT, 'assets', 'tokens.css'), await readFile(path.join(ROOT, 'ui', 'tokens.css')));
await cp(path.join(ROOT, 'site', 'src', 'site.css'), path.join(OUT, 'assets', 'site.css'));
await writeFile(path.join(OUT, 'assets', 'eleme.svg'), elemeSvg());
await writeFile(path.join(OUT, 'assets', 'mark.svg'), iconSvg(128, { pad: 0 }));
await cp(path.join(ROOT, 'icons', '32.png'), path.join(OUT, 'assets', 'icon-32.png'));
await cp(path.join(ROOT, 'store', 'images', 'icon-180.png'), path.join(OUT, 'assets', 'icon-180.png'));
await cp(path.join(ROOT, 'store', 'images', 'og.png'), path.join(OUT, 'assets', 'og.png'));
for (const name of ['site-before', 'site-after', 'popup', 'blocked', 'strict']) {
  execFileSync('cwebp', ['-quiet', '-q', '82', path.join(ROOT, 'store', 'src', 'shots', `${name}.png`), '-o', path.join(OUT, 'assets', 'img', `${name}.webp`)]);
}
const notFound = `${head(T.tr, { title: 'Sayfa bulunamadı · AdBan', desc: T.tr.desc, canonical: '/', alt: [] }).replace('<link rel="canonical" href="' + ORIGIN + '/">', '<meta name="robots" content="noindex">')}
<body>
${bar(T.tr, false)}
<main class="wrap doc">
  <h1>Sayfa bulunamadı</h1>
  <p>Aradığın sayfa burada değil. <a href="/">Ana sayfaya dön</a>.</p>
  <p lang="en">Page not found. <a href="/en/">Go to the home page</a>.</p>
</main>
${foot(T.tr)}`;
const pages = [['404.html', notFound], ['index.html', home(T.tr)], ['en/index.html', home(T.en)], ['gizlilik/index.html', privacy(T.tr)], ['privacy/index.html', privacy(T.en)]];
for (const [file, html] of pages) {
  await mkdir(path.dirname(path.join(OUT, file)), { recursive: true });
  await writeFile(path.join(OUT, file), html);
}
await writeFile(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);
await writeFile(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', '/en/', '/gizlilik/', '/privacy/'].map((p) => `  <url><loc>${ORIGIN}${p}</loc></url>`).join('\n')}
</urlset>
`);
await writeFile(path.join(OUT, 'llms.txt'), `# AdBan\n\n> ${T.en.desc}\n\n- [Home (Turkish)](${ORIGIN}/)\n- [Home (English)](${ORIGIN}/en/)\n- [Privacy policy](${ORIGIN}/privacy/)\n- [Chrome Web Store](${STORE_URL})\n- [Source code, MIT](${REPO})\n`);
console.log('site:', path.relative(ROOT, OUT));
