/* ---------- 外觀：深色（預設）、淺色、跟隨 iPhone；只存本機 ---------- */
const themeMQ=matchMedia('(prefers-color-scheme: light)');
function themeNow(){const t=settings.theme||'dark';return t==='auto'?(themeMQ.matches?'light':'dark'):t}
function applyTheme(){
  const t=settings.theme||'dark',r=document.documentElement;r.dataset.theme=t;r.dataset.look=themeNow();
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=themeNow()==='light'?'#F2F3F5':'#000000';
  document.querySelectorAll('[data-theme-set]').forEach(b=>{const on=b.dataset.themeSet===t;b.classList.toggle('on',on);b.setAttribute('aria-checked',on)});
}
if(themeMQ.addEventListener)themeMQ.addEventListener('change',applyTheme);
document.addEventListener('click',e=>{const b=e.target.closest('[data-theme-set]');if(!b)return;settings.theme=b.dataset.themeSet;saveSettings();applyTheme()});
applyTheme();
