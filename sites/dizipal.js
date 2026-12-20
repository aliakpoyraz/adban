// Video öncesi reklam listesi #videoContainer[data-preroll] alanında duruyor;
// alan yoksa site oynatıcıyı reklamsız açıyor.
(() => {
  if (globalThis.__reklamPreroll) return;
  globalThis.__reklamPreroll = true;
  const strip = () => {
    for (const el of document.querySelectorAll('[data-preroll]')) el.removeAttribute('data-preroll');
  };
  strip();
  new MutationObserver(strip).observe(document, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['data-preroll'],
  });
})();
