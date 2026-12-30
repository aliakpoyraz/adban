import { t, translate, formatNumber, save } from '../ui/i18n.js';

translate();
const $ = (id) => document.getElementById(id);
const DEFAULTS = {
  paused: false, allow: [], ads: true, smart: true, smartAllow: [], kumarAds: true, kumarSites: true, licensed: false,
  strict: false, closePopups: true, kumarAllow: [], learned: [], stats: {},
};
const GUARDED = ['kumarAds', 'kumarSites', 'strict']; // katı modda kapatılması beklemeli
let s = {};

$('version').textContent = t('version', chrome.runtime.getManifest().version);
$('privacyLink').href = t('privacyUrl');

function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 1800);
}

function render() {
  for (const input of document.querySelectorAll('[data-key]')) input.checked = !!s[input.dataset.key];
  const stats = s.stats || {};
  $('statKumarHidden').textContent = formatNumber(stats.kumarHidden || 0);
  $('statSitesBlocked').textContent = formatNumber(stats.sitesBlocked || 0);
  $('statPopupsClosed').textContent = formatNumber(stats.popupsClosed || 0);
  $('statLearned').textContent = formatNumber(s.learned.length);

  for (const section of document.querySelectorAll('[data-list]')) {
    const key = section.dataset.list;
    const list = section.querySelector('.domains');
    list.replaceChildren(...[...s[key]].reverse().map((domain) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'mono';
      name.textContent = domain;
      const button = document.createElement('button');
      button.className = 'btn btn-text';
      button.textContent = t('remove');
      button.addEventListener('click', () => update({ [key]: s[key].filter((d) => d !== domain) }));
      li.append(name, button);
      return li;
    }));
    section.querySelector('[data-clear]').hidden = s[key].length < 2;
  }
}

async function load() {
  s = { ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) };
  render();
}

async function update(values, extra) {
  const result = await save(values, extra);
  if (result?.ok) toast(t('saved'));
  else if (result?.reason === 'strict') toast(t('strictRefused'));
  await load();
}

// Katı modda korumayı gevşetmek 60 sn bekletir.
function confirmStrict(values) {
  const dialog = $('strictDialog');
  const button = $('strictConfirm');
  let left = 60;
  const tick = () => {
    $('strictCount').textContent = left > 0 ? t('strictWait', left) : '';
    button.disabled = left > 0;
    left--;
  };
  tick();
  const timer = setInterval(tick, 1000);
  dialog.returnValue = '';
  dialog.showModal();
  dialog.addEventListener('close', () => {
    clearInterval(timer);
    if (dialog.returnValue === 'confirm') update(values, { confirmStrict: true });
    else render();
  }, { once: true });
}

for (const input of document.querySelectorAll('[data-key]')) {
  input.addEventListener('change', () => {
    const values = { [input.dataset.key]: input.checked };
    if (s.strict && GUARDED.includes(input.dataset.key) && !input.checked) {
      input.checked = true;
      confirmStrict(values);
      return;
    }
    update(values);
  });
}

for (const section of document.querySelectorAll('[data-list]')) {
  section.querySelector('[data-clear]').addEventListener('click', () => update({ [section.dataset.list]: [] }));
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.learned || changes.stats || changes.smartAllow)) load();
});

load();
