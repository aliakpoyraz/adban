# AdBan: Reklam ve Bahis Engelleyici

Chrome (MV3) eklentisi. Reklamları ve izleyicileri engeller, bahis/casino reklamlarını her sitede gizler, kumar sitelerini açılmadan durdurur.

**Chrome Web Mağazası:** [AdBan'ı Chrome'a ekle](https://chromewebstore.google.com/detail/adban-reklam-ve-bahis-eng/lngblmcmemjkpjmogdhgpoocdaadicik), ücretsiz.

Site: https://adban.aliakpoyraz.com · Kaynak: https://github.com/aliakpoyraz/adban

## Yapı

| Yol | Ne yapar |
|---|---|
| `background.js` | Kural setleri, dinamik DNR kuralları (kumar yönlendirme/engel, izin listesi), içerik betiği kaydı, öğrenme, sayaçlar |
| `kumar/core.js` | Ortak sözlük: markalar, lisanslı siteler, alan adı kararı, DNR marka kalıpları |
| `kumar/detect.js` | İçerik betiği: bahis reklamı süzgeci + sayfanın kumar sitesi olup olmadığını puanlama |
| `kumar/domains.json` | HaGeZi Gambling mini listesi (build üretir) |
| `content.js`, `cosmetic/`, `sites/` | Siteye özel gizleme (EasyList kozmetik kuralları, alan adı değiştiren site aileleri) |
| `smart/detect.js` | Akıllı algılama: listelerde olmayan reklamları bağlantı, yol, ölçü, konum ve etiket izlerinden puanlar; "Göster" ile geri açılır |
| `sites/custom.js`, `rules/custom.json` | Elle yazılan siteye özel kurallar (build dokunmaz) |
| `youtube/` | YouTube reklam ayıklama |
| `popup/`, `options/`, `blocked/` | Arayüz; ortak token'lar `ui/tokens.css`, metinler `_locales/{tr,en}` |

Kumar engeli üç katmanlı: bilinen liste (79 bin alan adı) → marka kalıpları (dönen adresler, marka başına bir RE2 kuralı; Chrome kalıp başına ~2 KB sınırı koyuyor) → içerikten puanlama (menü, sağlayıcı, bonus, lisans dipnotu). Puanla tanınan site `learned` listesine girer, sonraki ziyarette ağ düzeyinde engellenir.

## Komutlar

```sh
node scripts/build.mjs        # listeleri indir ve DNR/kozmetik dosyalarını üret
node test/e2e.mjs             # uçtan uca test (CHROME=<Chrome for Testing yolu>)
node scripts/shots.mjs        # mağaza için gerçek ekran çekimleri
node scripts/render.mjs icons # ikonlar
node scripts/render.mjs store # mağaza görselleri → store/images
node scripts/pack.mjs         # dist/adban-<sürüm>.zip
node scripts/site.mjs         # adban.aliakpoyraz.com → site/dist
```

Site ve gizlilik politikası: `scripts/site.mjs` (çıktı `site/dist`).

## Lisans

AdBan'ın kendi kodu [MIT](LICENSE) lisanslıdır. Pakete eklenen filtre listeleri ve yazı tipi kendi lisanslarıyla gelir (EasyList, AdGuard ve HaGeZi listeleri GPL-3.0, Schibsted Grotesk SIL OFL 1.1); ayrıntı [NOTICES.md](NOTICES.md).
