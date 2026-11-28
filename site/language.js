const toggle = document.querySelector('#language');
let language = navigator.language.startsWith('zh') ? 'zh-Hans' : 'en';
try { language = localStorage.getItem('roam-site-language') || language; } catch {}

function showLanguage(value) {
  document.documentElement.lang = value === 'en' ? 'en' : 'zh-Hans';
  toggle.textContent = value === 'en' ? '中文' : 'English';
  toggle.lang = value === 'en' ? 'zh-Hans' : 'en';
}
showLanguage(language);
toggle.hidden = false;
toggle.addEventListener('click', () => {
  showLanguage(toggle.lang);
  try { localStorage.setItem('roam-site-language', document.documentElement.lang); } catch {}
});
