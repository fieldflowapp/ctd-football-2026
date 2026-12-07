// Keep bookmarked event URLs useful while exposing the common app.
(() => {
  if(window.top!==window.self)return;
  const admin=document.currentScript?.dataset.mode==='admin';
  const bar=document.createElement('nav');bar.setAttribute('aria-label','Field Flow');
  bar.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 18px;background:'+(admin?'#064485':'#fff')+';color:'+(admin?'#fff':'#071d2d')+';border-bottom:1px solid #dbe3eb;font:600 13px system-ui,sans-serif';
  const brand=document.createElement('span');brand.textContent=admin?'FF Admin':'Field Flow';
  const link=document.createElement('a');link.textContent=admin?'Mis torneos →':'Todos los torneos →';link.href='https://fieldflowapp.github.io/ctd-football-2026/fieldflow/'+(admin?'admin/':'');link.style.cssText='color:inherit;text-decoration:none;padding:6px 0';
  bar.append(brand,link);document.body.prepend(bar);
})();
