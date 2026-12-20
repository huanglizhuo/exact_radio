const preferenceKey = 'roam-site-language';
const root = document.documentElement;

function preferredLanguage() {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (saved === 'en' || saved === 'zh-Hans') return saved;
  } catch {}
  const preferred = navigator.languages.find(tag => /^(zh|en)(-|$)/i.test(tag));
  return /^zh/i.test(preferred || navigator.language) ? 'zh-Hans' : 'en';
}

function showLanguage(language) {
  root.lang = language;
  const english = language === 'en';
  const title = document.querySelector('title');
  title.textContent = english ? title.dataset.en : title.dataset.zh;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = english ? description.dataset.en : description.dataset.zh;
  const toggle = document.querySelector('#language');
  toggle.lang = english ? 'zh-Hans' : 'en';
  toggle.textContent = english ? '中文' : 'English';
  toggle.hidden = false;
}

// Set the language before the page is painted, including the lazy screenshot gallery.
root.lang = preferredLanguage();
root.classList.add('localized');
document.addEventListener('DOMContentLoaded', () => {
  showLanguage(root.lang);
  document.querySelector('#language').addEventListener('click', event => {
    showLanguage(event.currentTarget.lang);
    try { localStorage.setItem(preferenceKey, root.lang); } catch {}
  });
});
window.addEventListener('pageshow', event => {
  if (event.persisted) showLanguage(preferredLanguage());
});
