import { translate, formatNumber, save } from '../ui/i18n.js';

translate();
const $ = (id) => document.getElementById(id);
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

let host = '';
try {
  const url = new URL(tab.url);
  if (/^https?:$/.test(url.protocol)) host = url.hostname.replace(/^www\./, '');
} catch {}

const DEFAULTS = { paused: false, allow: [], ads: true, kumarAds: true, kumarSites: true, strict: false };
let s = { ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) };
const { tabs = {} } = await chrome.storage.session.get('tabs');

$('host').textContent = host || chrome.i18n.getMessage('popupNoSite');
const requests = host ? parseInt(await chrome.action.getBadgeText({ tabId: tab.id }), 10) || 0 : 0;
$('requests').textContent = formatNumber(requests);
$('gambling').textContent = formatNumber(host ? tabs[tab.id] || 0 : 0);

function render() {
  const siteOn = !s.paused && !!host && !s.allow.includes(host);
  $('site').checked = siteOn;
  $('site').disabled = s.paused || !host;
  $('ads').checked = s.ads && !s.paused;
  $('ads').disabled = s.paused;
  $('kumar').checked = s.kumarAds && s.kumarSites;
  $('kumar').disabled = s.strict && $('kumar').checked;
  $('strictNote').hidden = !s.strict;
  $('paused').checked = s.paused;
  $('pauseNote').hidden = !s.strict;
  $('plate').classList.toggle('is-off', !siteOn);
}
render();

async function apply(values) {
  const result = await save(values);
  if (result?.ok) {
    s = { ...s, ...values };
    if (host) chrome.tabs.reload(tab.id);
  }
  render();
}

$('site').addEventListener('change', () => {
  apply({ allow: $('site').checked ? s.allow.filter((h) => h !== host) : [...s.allow, host] });
});
$('ads').addEventListener('change', () => apply({ ads: $('ads').checked }));
$('kumar').addEventListener('change', () => {
  const on = $('kumar').checked;
  apply({ kumarAds: on, kumarSites: on });
});
$('paused').addEventListener('change', () => apply({ paused: $('paused').checked }));
$('settings').addEventListener('click', () => { chrome.runtime.openOptionsPage(); window.close(); });
