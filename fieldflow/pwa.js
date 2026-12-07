const admin=location.pathname.endsWith('/admin/') || location.pathname.endsWith('/admin/index.html');
let offer=null;
const installed=()=>matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
function updateButtons(){for(const button of document.querySelectorAll('[data-install]'))button.hidden=installed();}
addEventListener('beforeinstallprompt',event=>{event.preventDefault();offer=event;updateButtons();});
addEventListener('appinstalled',()=>{offer=null;updateButtons();});
for(const button of document.querySelectorAll('[data-install]'))button.addEventListener('click',async()=>{
  if(offer){const prompt=offer;offer=null;await prompt.prompt();await prompt.userChoice;return;}
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  document.getElementById('install-instructions').textContent=ios
    ? 'Abre esta página en Safari. Toca Compartir y luego Agregar a inicio. Así tendrás acceso directo desde tu pantalla de inicio.'
    : 'En el menú de tu navegador busca Instalar aplicación o Agregar a pantalla de inicio. Si aún no aparece, puedes seguir usando Field Flow desde esta página.';
  document.getElementById('install-help').showModal();
});
document.querySelector('[data-close-install]')?.addEventListener('click',()=>document.getElementById('install-help').close());
updateButtons();
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(registration=>{
    function activateUpdate(){
      if(!registration.waiting)return;
      if(!admin){registration.waiting.postMessage({type:'SKIP_WAITING'});return;}
      if(document.getElementById('update-banner'))return;
      const banner=document.createElement('aside');banner.id='update-banner';banner.className='notice';
      banner.style.cssText='position:fixed;bottom:12px;left:12px;right:12px;z-index:1000;box-shadow:0 5px 30px #071d2d30;display:flex;gap:15px;align-items:center;justify-content:center;flex-wrap:wrap';
      const text=document.createElement('span');text.textContent='Hay una actualización de FF Admin. Guarda tu trabajo antes de aplicarla.';
      const button=document.createElement('button');button.className='btn primary';button.textContent='Actualizar app';
      button.onclick=()=>{registration.waiting?.postMessage({type:'SKIP_WAITING'});navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});};
      banner.append(text,button);document.body.append(banner);
    }
    activateUpdate();
    registration.addEventListener('updatefound',()=>{const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed' && navigator.serviceWorker.controller)activateUpdate();});});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)registration.update().catch(()=>{});});
  }).catch(()=>{});
  if(!admin){let reloading=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!reloading){reloading=true;location.reload();}});}
}
