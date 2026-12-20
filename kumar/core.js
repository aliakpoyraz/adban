// Kumar tespitinin ortak parçası: hem içerik betiği hem arka plan kullanır.
// Klasik betik olarak yüklenir ve globalThis.ADBAN'i tanımlar.
globalThis.ADBAN ??= (() => {
  // Türkiye'de reklamı en sık görülen yasa dışı bahis/casino markaları (rakamsız ad).
  // Alan adları dönerken (casibom912, casibom913…) ad sabit kalır.
  const BRANDS = [
    'casibom', 'grandpashabet', 'betwoon', 'spinco', 'betsin', 'royalbet', 'palacebet', 'romabet', 'betasus',
    'matbet', 'jojobet', 'holiganbet', 'marsbahis', 'onwin', 'sekabet', 'bets10', 'mobilbahis', 'tipobet',
    'imajbet', 'meritking', 'kingroyal', 'pusulabet', 'dumanbet', 'vaycasino', 'superbetin', 'betebet', 'betnano',
    'sahabet', 'ultrabet', 'restbet', 'betpark', 'casinomaxi', 'casinometropol', 'bahsegel', 'betgaranti', 'kralbet',
    'betkanyon', '1xbet', 'mostbet', 'pinup', 'melbet', 'betwinner', 'parimatch', 'betboo', 'youwin', 'artemisbet',
    'bettilt', 'betkom', 'hitbet', 'padisahbet', 'perabet', 'piabellacasino', 'piabet', 'portobet', 'rexbet',
    'savoybetting', 'tempobet', 'timebet', 'tulipbet', 'vdcasino', 'venusbet', 'wipbet', 'xslot', 'baywin',
    'betcio', 'betexper', 'betlike', 'betmatik', 'betpas', 'betvole', 'betzula', 'bycasino', 'cratosslot',
    'celtabet', 'extrabet', 'fixbet', 'galabet', 'hilbet', 'ikimisli', 'kavbet', 'kolaybet', 'kulisbet', 'lunabet',
    'maltcasino', 'mariobet', 'milanobet', 'nesinecasino', 'orisbet', 'pashagaming', 'polobet', 'ramadabet',
    'rinabet', 'sapphirebet', 'sultanbet', 'starzbet', 'betpipo', 'tarafbet', 'matadorbet', 'betist', 'dinamobet',
    'otobet', 'trwin', 'betpuan', 'damabet', 'nerobet', 'pokerklas', 'elexbet', 'gamdom', 'hiltonbet', 'jasminbet',
    'kingbetting', 'limanbet', 'oleybet', 'pashabet', 'betandyou', 'betorspin', 'bettomax', 'casinoper',
    'efesbetcasino', 'vegabet', 'bahiscom', 'betturkey', 'trbet', 'yakabet', 'zirvebet', 'egebet', 'hepbet',
  ];
  // Yalnızca bahis reklamına yönlendirdiği görülen ara adresler
  const REDIRECTS = ['rogagir.com', 'girgara.com', 'bwjetly.com', 'damajetly.com', 'shortbsgir.com'];
  const SHORTENERS = [
    't.ly', 'rebrand.ly', 'bit.ly', 'cutt.ly', 'tinyurl.com', 'is.gd', 'rb.gy', 'shorturl.at',
    'shrgo.net', 'sivo.to', 'sivo.la', 's2m.ac', 'gshort.top', 'tr.link', 'ay.live', 'shorte.st',
  ];
  // Türkiye'de lisanslı şans oyunu siteleri: varsayılan olarak engellenmez (ayardan açılır).
  const LICENSED = [
    'nesine.com', 'bilyoner.com', 'misli.com', 'oley.com', 'tuttur.com', 'bitalih.com', 'iddaa.com',
    'sportoto.gov.tr', 'millipiyangoonline.com', 'mpi.gov.tr', 'tjk.org', 'ekuri.com', 'hipodrom.com',
    'birebin.com', 'sisalsans.com', 'tjk.org.tr',
  ];
  // Adında "bet" geçen ama bahisle ilgisi olmayan kelimeler
  const NOT_BET = new Set(['alphabet', 'alfabet', 'tibet', 'sorbet', 'sherbet', 'serbet', 'mabet', 'gibbet', 'barbet', 'quodlibet']);
  // Adres sonuna eklenen dönen-adres kalıpları: casibomgiris, casibom-guncel…
  const SUFFIX = 'giris|guncel|adres|app|mobil|tv|vip|yeni|resmi';
  const SLD = /^(com|net|org|gov|edu|co|gen|web|bel|k12|av|ac|biz|info|tv|name|tel|pol|dr|bbs|tsk|kep)$/;

  const brandSet = new Set(BRANDS);
  const brandRe = new RegExp(`(${BRANDS.join('|')})(?=$|[0-9-]|${SUFFIX})`);
  // Metin ve dosya yolunda geçen marka adı (ayrı kelime olarak)
  const brandWordRe = new RegExp(`(?:^|[^a-z0-9])(${BRANDS.join('|')})(?=$|[^a-z])`);

  const fold = (text) => String(text).toLocaleLowerCase('tr').replace(/ı/g, 'i')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');

  // Kayıt edilebilir alan adı: www.foo.com.tr → foo.com.tr
  function site(host) {
    const parts = host.toLowerCase().replace(/\.$/, '').replace(/^www\d*\./, '').split('.');
    if (parts.length < 2) return parts.join('.');
    const n = parts.length > 2 && SLD.test(parts.at(-2)) && parts.at(-1).length === 2 ? 3 : 2;
    return parts.slice(-n).join('.');
  }

  // 2: kesin kumar alanı, 1: kuşkulu (bağlama bakılır), 0: değil
  function hostVerdict(domain) {
    if (REDIRECTS.includes(domain)) return 2;
    const name = domain.split('.')[0];
    if (brandRe.test(name) || /bahis|casino|kasino|freespin|bahsegel/.test(name)) return 2;
    if (/(bet|casino|slot)\d{2,}/.test(name)) return 2;
    let verdict = 0;
    for (const word of name.split(/[-0-9]+/)) {
      if (!word) continue;
      if (brandSet.has(word)) return 2;
      if (/^[a-z]{3,}bet$/.test(word) && !NOT_BET.has(word)) verdict = 1;
      if (/slot|rulet|poker|jackpot|bingo/.test(word)) verdict = 1;
    }
    return verdict;
  }

  // Kendiliğinden öğrenilip engellenecek kadar kesin mi? ("casino" tek başına yetmez: casino.fr bir market zinciri)
  function learnable(domain) {
    const name = domain.split('.')[0];
    return REDIRECTS.includes(domain) || brandRe.test(name) || /bahis|bahsegel|kasino/.test(name)
      || /(bet|casino|slot)\d{2,}/.test(name) || name.split(/[-0-9]+/).some((w) => brandSet.has(w));
  }

  // DNR için RE2 kalıpları: alan adının herhangi bir etiketinde marka geçiyorsa eşleşir.
  // Chrome kalıp başına ~2 KB derleme sınırı koyuyor; birden çok marka tek kalıba sığmadığından her marka ayrı kural.
  function dnrPatterns() {
    const head = '^https?://(?:[a-z0-9-]+\\.)*[a-z0-9-]*';
    const tail = `(?:(?:[0-9-]|${SUFFIX})[a-z0-9-]*)?\\.[a-z0-9.-]+(?::[0-9]+)?(?:[/?#]|$)`;
    const open = '[a-z0-9-]*\\.[a-z0-9.-]+(?::[0-9]+)?(?:[/?#]|$)';
    return [
      ...BRANDS.map((brand) => `${head}${brand}${tail}`),
      ...['bahis', 'kasino', 'bahsegel'].map((word) => `${head}${word}${open}`),
      ...['bet', 'casino', 'slot'].map((word) => `${head}${word}[0-9]{2,}${open}`),
    ];
  }

  return { BRANDS, REDIRECTS, SHORTENERS, LICENSED, fold, site, hostVerdict, learnable, dnrPatterns, brandRe, brandWordRe };
})();
