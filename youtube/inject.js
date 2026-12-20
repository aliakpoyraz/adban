// Sayfa dünyasında (MAIN) çalışır: oynatıcı yanıtlarından reklam alanlarını ayıklar.
(() => {
  const AD_KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];

  const prune = (data) => {
    if (!data || typeof data !== 'object') return data;
    for (const target of [data, data.playerResponse]) {
      if (!target || typeof target !== 'object') continue;
      for (const key of AD_KEYS) if (key in target) delete target[key];
    }
    return data;
  };

  const parse = JSON.parse;
  JSON.parse = function (...args) {
    return prune(parse.apply(this, args));
  };

  const json = Response.prototype.json;
  Response.prototype.json = function (...args) {
    return json.apply(this, args).then(prune);
  };

  let initial;
  Object.defineProperty(window, 'ytInitialPlayerResponse', {
    configurable: true,
    get: () => initial,
    set: (value) => { initial = prune(value); },
  });
})();
