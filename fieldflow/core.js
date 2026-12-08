import {attachTournamentNavigation} from './tournament-navigation.js';
import {installAppViewport,applyTournamentLayout} from './app-layout.js';

if(typeof window!=='undefined')installAppViewport(window);

export const CONFIG = Object.freeze({
  url: 'https://qhsvvlcgwdmxxappplzh.supabase.co',
  key: 'sb_publishable_AzlSdUYiNA5DM7BXGOe5OA_M8wrJGoO',
  storageKey: 'fieldflow-tournaments-auth-v1',
});
export const SPORTS = Object.freeze({rugby:'Rugby',volleyball:'Volleyball',hockey:'Hockey',football:'Football'});
export const STATUS = Object.freeze({upcoming:'Próximo',live:'En vivo',finished:'Finalizado',available:'Disponible'});
const SPORT_SYMBOLS = Object.freeze({
  rugby:[
    ['ellipse',{cx:12,cy:12,rx:10,ry:6,transform:'rotate(-35 12 12)'}],
    ['path',{d:'M8 12h8M9 10v4M12 10v4M15 10v4',transform:'rotate(-35 12 12)'}],
  ],
  volleyball:[
    ['circle',{cx:12,cy:12,r:9}],
    ['path',{d:'M12 3c3.5 3.3 4.2 7.1 2.1 11.1M20.2 16c-4.6 1.2-8.3-.4-10.9-3.6M4 16.1c.9-4.5 3.6-7.2 7.8-8.1M6.3 5.1c3.7 1.4 6 3.8 7.2 7.4M20.8 10.1c-3.5 1.6-5.7 4.3-6.7 8.3M8.5 20.3c.5-3.9-.3-7.1-2.4-9.4'}],
  ],
  hockey:[
    ['path',{d:'M254 0 270 4 158 324C154 338 143 346 128 348C104 351 84 337 79 315L77 300C75 291 80 282 89 280C98 278 107 283 109 292L112 302C114 310 119 315 125 315C132 315 136 309 139 301Z',transform:'scale(0.0689655)',fill:'currentColor',stroke:'none'}],
    ['circle',{cx:99.5,cy:219.7,r:22,transform:'scale(0.0689655)',fill:'currentColor',stroke:'none'}],
  ],
  football:[
    ['circle',{cx:12,cy:12,r:9}],
    ['path',{d:'m12 7 4.8 3.5L15 16H9l-1.8-5.5L12 7Zm0 0V3m4.8 7.5L20.5 9M15 16l2.5 3.3M9 16l-2.5 3.3m.7-8.8L3.5 9'}],
  ],
});
export const $ = id => document.getElementById(id);
export const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function publicationTime(value){
  const milliseconds=Date.parse(value);
  if(!Number.isFinite(milliseconds))return 0;
  // Postgres timestamps can distinguish publications within one millisecond.
  const tail=String(value).match(/\.\d{3}(\d{1,3})/);
  return milliseconds*1000 + Number(tail?tail[1].padEnd(3,'0'):0);
}
export function sortCatalog(rows) {
  return [...rows].sort((a,b) => publicationTime(b.published_at)-publicationTime(a.published_at) || a.slug.localeCompare(b.slug));
}
export function filterCatalog(rows,{sport='',year='',query=''}={}) {
  const term=normalize(query.trim());
  return sortCatalog(rows).filter(t => (!sport || t.sport===sport) && (!year || String(t.edition_year)===String(year)) &&
    (!term || normalize([t.name,t.organizer,t.venue,SPORTS[t.sport],t.edition_year].join(' ')).includes(term)));
}
export function entryRoute(rows,requested) {
  if (requested && rows.some(t=>t.slug===requested)) return requested;
  return rows.length===1 ? rows[0].slug : null;
}
export function safeTournamentURL(value,{admin=false}={}) {
  try {
    const u=new URL(value);
    if(u.protocol!=='https:' || u.username || u.password) return null;
    if(u.origin==='https://fieldflowapp.github.io') return u.href;
    if(!admin && u.origin==='https://script.google.com' && u.pathname.endsWith('/exec')) return u.href;
  } catch {}
  return null;
}
export function dateLabel(t) {
  if(!t.starts_on) return `Edición ${t.edition_year}`;
  const fmt=value=>new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
  return t.ends_on && t.ends_on!==t.starts_on ? `${fmt(t.starts_on)} — ${fmt(t.ends_on)}` : fmt(t.starts_on);
}
export function element(tag,classes,text) {
  const el=document.createElement(tag);
  if(classes)el.className=classes;
  if(text!==undefined)el.textContent=text;
  return el;
}
function sportLabel(sport){
  const label=element('span','sport-label');
  if(SPORT_SYMBOLS[sport]){
    const ns='http://www.w3.org/2000/svg';
    const icon=document.createElementNS(ns,'svg');
    for(const [name,value] of Object.entries({class:'sport-icon',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))icon.setAttribute(name,value);
    for(const [tag,attributes] of SPORT_SYMBOLS[sport]){
      const shape=document.createElementNS(ns,tag);
      for(const [name,value] of Object.entries(attributes))shape.setAttribute(name,String(value));
      icon.append(shape);
    }
    label.append(icon);
  }
  label.append(element('span','',SPORTS[sport]||sport));
  return label;
}
export function createCard(t,{admin=false,onOpen}={}) {
  const card=element('article',`tournament-card sport-${t.sport}`);
  card.dataset.slug=t.slug;
  const top=element('div','card-top');
  const badge=element('span',`status status-${t.status}`,STATUS[t.status]||'Disponible');
  top.append(sportLabel(t.sport),badge);
  const emblem=element('div','card-emblem');
  if(t.logo_url && safeTournamentLogo(t.logo_url)) {
    const img=new Image(); img.src=t.logo_url;img.alt=t.organizer;img.loading='lazy';
    img.addEventListener('error',()=>{
      if(t.logo_url.endsWith('/schools/craighouse-school.jpg'))img.src=new URL('../assets/logo-ch-reducido.webp',import.meta.url).href;
      else {img.remove();emblem.textContent=initials(t.organizer);}
    },{once:true});
    emblem.append(img);
  } else emblem.textContent=initials(t.organizer);
  const heading=element('h3','',t.name);
  const info=element('div','card-info');
  info.append(element('p','organizer',t.organizer),element('p','event-date',dateLabel(t)));
  if(t.venue)info.append(element('p','venue',t.venue));
  const button=element('a','card-link',admin?'Administrar torneo':'Ver torneo');
  button.href=`?torneo=${encodeURIComponent(t.slug)}`;
  button.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen(t);});
  const arrow=element('span','','→');arrow.setAttribute('aria-hidden','true');button.append(arrow);
  const foot=element('div','card-foot');
  foot.append(element('span','',admin?roleLabel(t.role):`Temporada ${t.edition_year}`),button);
  card.append(top,emblem,heading,info,foot);
  return card;
}
export function initials(name){return String(name).split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();}
export function roleLabel(role){return ({super_admin:'Administrador general',owner:'Director del torneo',admin:'Administrador',scorer:'Resultados',viewer:'Consulta'})[role]||'Acceso autorizado';}
function safeTournamentLogo(value){
  try {const u=new URL(value);return u.protocol==='https:' && ['qhsvvlcgwdmxxappplzh.supabase.co','fieldflowapp.github.io'].includes(u.hostname);}catch{return false;}
}
export function openFrame(t,admin=false,{push=true}={}) {
  const target=safeTournamentURL(admin?t.admin_url:t.public_url,{admin});
  if(!target)throw new Error('El enlace de este torneo todavía no está disponible.');
  let frame=$('tournament-frame');
  const requested=new URLSearchParams(location.search).get('torneo');
  const route=`?torneo=${encodeURIComponent(t.slug)}`;
  // Shared links and automatic admin entry also need a catalogue to go back to.
  if(!history.state?.fieldflow && requested===t.slug){
    history.replaceState({fieldflow:true},'',location.pathname);
    history.pushState({fieldflow:true,torneo:t.slug},'',route);
  }else if(push || requested!==t.slug){
    if(!history.state?.fieldflow)history.replaceState({fieldflow:true},'',location.pathname);
    history.pushState({fieldflow:true,torneo:t.slug},'',route);
  }
  $('catalogue').hidden=true;
  $('viewer').hidden=false;
  document.body.classList.add('viewing');
  if(frame.dataset.slug!==t.slug) {
    // Set src before attaching a new frame: its initial navigation replaces the
    // initial blank document instead of adding it to the browser's Back stack.
    const next=frame.cloneNode(false);
    next.title=`${admin?'Administración':'Torneo'} · ${t.name}`;
    next.src=target;next.dataset.slug=t.slug;
    next.addEventListener('load',()=>{applyTournamentLayout(next);attachTournamentNavigation(next,{admin});});
    frame.replaceWith(next);frame=next;
    // Attach at DOM readiness, without waiting for images or videos to finish.
    const deadline=performance.now()+15000;
    function connectNavigation(){
      if(!next.isConnected)return;
      const layoutReady=applyTournamentLayout(next);
      const navigationReady=attachTournamentNavigation(next,{admin});
      if((!layoutReady || !navigationReady) && performance.now()<deadline)requestAnimationFrame(connectNavigation);
    }
    connectNavigation();
  }
  document.title=`${t.name} · ${admin?'FF Admin':'Field Flow'}`;
  $('frame-back').focus();
}
export function closeFrame({push=true,admin=false}={}) {
  if(push && new URLSearchParams(location.search).has('torneo'))history.pushState({fieldflow:true},'',location.pathname);
  const frame=$('tournament-frame');
  if(frame.dataset.slug){
    const next=frame.cloneNode(false);next.src='about:blank';delete next.dataset.slug;
    frame.replaceWith(next);
  }
  $('viewer').hidden=true;$('catalogue').hidden=false;
  document.body.classList.remove('viewing');
  document.title=admin?'FF Admin · Mis torneos':'Field Flow · Torneos';
}
