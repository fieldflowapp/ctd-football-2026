import {CONFIG,$,filterCatalog,createCard,openFrame,closeFrame} from './core.js';
let tournaments=[];
const filters={sport:'',year:'',query:''};
function showNotice(message){$('notice').textContent=message;$('notice').hidden=!message;}
function open(t,options){try{openFrame(t,false,options);}catch(e){showNotice(e.message);}}
function route(){
  const slug=new URLSearchParams(location.search).get('torneo');
  const t=tournaments.find(t=>t.slug===slug);
  if(t)open(t,{push:false});
  else {closeFrame({push:false});if(slug)showNotice('Este torneo no está publicado o ya no está disponible. Selecciona otro del catálogo.');}
}
function render(){
  const rows=filterCatalog(tournaments,filters);
  $('list-heading').textContent=`${rows.length} ${rows.length===1?'torneo':'torneos'}`;
  $('tournaments').replaceChildren(...rows.map(t=>createCard(t,{onOpen:open})));
  if(!rows.length){
    const empty=document.createElement('div');empty.className='empty';
    const title=document.createElement('strong');title.textContent='No encontramos torneos con esos filtros';
    empty.append(title,'Prueba otro deporte, año o nombre.');$('tournaments').append(empty);
  }
}
async function load(){
  try{
    const response=await fetch(`${CONFIG.url}/rest/v1/fieldflow_tournament_catalog?select=slug,name,sport,edition_year,organizer,venue,starts_on,ends_on,status,logo_url,public_url,published_at&published=eq.true&order=published_at.desc,slug.asc`,{headers:{apikey:CONFIG.key},cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('Catálogo no disponible');
    tournaments=await response.json();
    if(!Array.isArray(tournaments))throw new Error('Catálogo inválido');
  }catch{
    try{
      const response=await fetch('./catalogue.json');
      if(!response.ok)throw new Error();
      tournaments=await response.json();
      showNotice('Mostrando el catálogo guardado. Necesitas conexión para consultar resultados actualizados.');
    }catch{
      $('tournaments').replaceChildren();showNotice('No pudimos cargar los torneos. Revisa tu conexión y vuelve a abrir la app.');return;
    }
  }
  $('total-count').textContent=tournaments.length;
  const years=[...new Set(tournaments.map(t=>t.edition_year))].sort((a,b)=>b-a);
  for(const year of years)$('year').add(new Option(String(year),String(year)));
  render();route();
}
$('sports').addEventListener('click',event=>{
  const button=event.target.closest('[data-sport]');if(!button)return;
  filters.sport=button.dataset.sport;
  for(const b of $('sports').children)b.setAttribute('aria-pressed',String(b===button));render();
});
$('search').addEventListener('input',event=>{filters.query=event.target.value;render();});
$('year').addEventListener('change',event=>{filters.year=event.target.value;render();});
$('frame-back').addEventListener('click',()=>{closeFrame();$('search').focus();});
addEventListener('popstate',route);
load();
