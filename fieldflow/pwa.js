import {manageAppUpdates} from './updates.js';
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
    manageAppUpdates(registration,{admin});
  }).catch(()=>{});
}
