// Yedek hat: ayıklamadan kaçan video reklamını sessiz ve hızlı oynatır, geç düğmesine basar.
// Reklam sona sarılmaz: sarılınca oynatıcı kilitleniyor ve video hiç başlamıyor.
const SKIP_BUTTONS = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern';
const AD_RATE = 16;
let before = null;

setInterval(() => {
  const player = document.querySelector('.html5-video-player.ad-showing');
  const video = (player || document).querySelector('video');
  if (!player) {
    if (before && video) {
      video.muted = before.muted;
      video.playbackRate = before.rate;
    }
    before = null;
    return;
  }
  if (!video) return;
  before ??= { muted: video.muted, rate: video.playbackRate };
  video.muted = true;
  if (video.playbackRate !== AD_RATE) video.playbackRate = AD_RATE;
  player.querySelector(SKIP_BUTTONS)?.click();
}, 300);
