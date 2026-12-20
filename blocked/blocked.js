import { t, translate } from '../ui/i18n.js';

translate();
const $ = (id) => document.getElementById(id);
const REASONS = { list: 'blkReasonList', brand: 'blkReasonBrand', learned: 'blkReasonLearned', page: 'blkReasonPage' };
const reason = new URLSearchParams(location.search).get('r') || 'list';
const target = location.hash.slice(1); // engellenen adres (DNR yönlendirmesi ekler)

let host = '';
try { host = new URL(target).hostname.replace(/^www\./, ''); } catch {}
$('host').textContent = host || '—';
$('reason').textContent = t(REASONS[reason] || REASONS.list);
document.title = host ? `${t('blkTitle')} · ${host}` : t('blkTitle');

const { strict = false, closePopups = true } = await chrome.storage.local.get(['strict', 'closePopups']);
const tab = await chrome.tabs.getCurrent();

// Başka sayfanın kendiliğinden açtığı kumar sekmesi: göstermeden kapat.
const popup = tab?.openerTabId !== undefined && history.length <= 1;
if (closePopups && popup) {
  await chrome.runtime.sendMessage({ type: 'kumar-blocked', closed: true }).catch(() => {});
  chrome.tabs.remove(tab.id);
} else if (reason !== 'page') {
  chrome.runtime.sendMessage({ type: 'kumar-blocked' }).catch(() => {}); // 'page' arka planda sayıldı
}

const canGoBack = history.length > 1;
$('back').textContent = t(canGoBack ? 'blkBack' : 'blkCloseTab');
$('back').addEventListener('click', () => {
  if (canGoBack) history.back();
  else if (tab) chrome.tabs.remove(tab.id);
});

if (strict || !host) {
  $('notGambling').hidden = true;
  $('strict').hidden = !strict;
}
$('notGambling').addEventListener('click', () => {
  $('confirm').hidden = false;
  $('notGambling').hidden = true;
  $('allow').focus();
});
$('cancel').addEventListener('click', () => {
  $('confirm').hidden = true;
  $('notGambling').hidden = false;
});
$('allow').addEventListener('click', async () => {
  $('allow').disabled = true;
  const result = await chrome.runtime.sendMessage({ type: 'kumar-allow', url: target });
  if (result?.ok) location.replace(target);
  else {
    $('allow').disabled = false;
    $('confirm').hidden = true;
    $('strict').hidden = false;
  }
});
