// Yedek hat: ayıklamadan kaçan video reklamını sona sarar ve geç düğmesine basar.
const SKIP_BUTTONS = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern';

setInterval(() => {
  const player = document.querySelector('.html5-video-player.ad-showing');
  if (!player) return;
  const video = player.querySelector('video');
  if (video && Number.isFinite(video.duration) && video.currentTime < video.duration - 0.1) {
    video.currentTime = video.duration;
  }
  player.querySelector(SKIP_BUTTONS)?.click();
}, 300);
