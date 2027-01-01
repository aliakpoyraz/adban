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

  // Yanıttan reklamı silmek yetmiyor: sunucu, reklam verdiği oturumda videoyu reklam süresi kadar
  // bekletiyor. Bu yüzden oynatıcı isteği baştan reklamsız oturum isteyecek biçimde gönderilir.
  const NO_AD_PARAMS = 'eAFgAQ';
  const CLIENTS = new Set(['WEB', 'MWEB']);

  const withoutAds = (body) => {
    if (!body || typeof body !== 'object' || !CLIENTS.has(body.context?.client?.clientName)) return body;
    if (location.pathname.startsWith('/clip/')) return body; // klip aralığı params içinde taşınır
    if (body.playerRequest?.playbackContext?.contentPlaybackContext) {
      return { ...body, playerRequest: { ...body.playerRequest, params: NO_AD_PARAMS } };
    }
    if (body.videoId && body.playbackContext?.contentPlaybackContext) return { ...body, params: NO_AD_PARAMS };
    return body;
  };

  const stringify = JSON.stringify;
  JSON.stringify = function (value, ...rest) {
    return stringify.call(this, withoutAds(value), ...rest);
  };

  // Doğrudan açılan sayfada ilk yanıt HTML'in içinde gelir, isteği değiştirilemez.
  // Reklamlıysa ve video bekletiliyorsa aynı video reklamsız istekle bir kez yeniden yüklenir.
  const BUFFERING = 3;
  const reloadIfStalled = (videoId) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > 15000) return clearInterval(timer);
      const player = document.getElementById('movie_player');
      const video = player?.querySelector('video');
      if (!video || !player.loadVideoById || !player.getPlayerState) return;
      if (player.getVideoData?.().video_id !== videoId || video.readyState > 1) return clearInterval(timer);
      if (player.getPlayerState() !== BUFFERING) return;
      clearInterval(timer);
      const at = new URLSearchParams(location.search).get('t');
      player.loadVideoById(videoId, player.getCurrentTime() || parseInt(at, 10) || 0);
    }, 250);
  };

  let initial;
  Object.defineProperty(window, 'ytInitialPlayerResponse', {
    configurable: true,
    get: () => initial,
    set: (value) => {
      const hadAds = AD_KEYS.some((key) => value?.[key]?.length);
      initial = prune(value);
      if (hadAds && location.pathname === '/watch') reloadIfStalled(value.videoDetails?.videoId);
    },
  });
})();
