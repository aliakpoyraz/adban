// Siteye özel gizleme kurallarını arka plandan ister; CSS'i arka plan enjekte eder.
if (location.hostname) {
  chrome.runtime.sendMessage({ type: 'cosmetic', host: location.hostname.replace(/^www\./, '') }).catch(() => {});
}
