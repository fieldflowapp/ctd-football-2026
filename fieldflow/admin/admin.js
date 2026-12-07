import {CONFIG,$,sortCatalog,entryRoute,createCard,openFrame,closeFrame,element} from '../core.js';
const db=supabase.createClient(CONFIG.url,CONFIG.key,{auth:{storageKey:CONFIG.storageKey,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
let assigned=[],currentUser=null,epoch=0,checking=false,lastCheck=0,booted=false,rerun=false,pendingAuto=false,accessVerified=false;
function notice(message,error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);$('notice').hidden=!message;}
function signedOut(){
  epoch++;assigned=[];currentUser=null;booted=false;accessVerified=false;closeFrame({push:false,admin:true});
  $('access-blocker')?.remove();
  $('boot').hidden=true;$('assigned-section').hidden=true;$('login-section').hidden=false;
  $('account-email').hidden=true;$('account-email').textContent='';$('logout').hidden=true;
  $('password').value='';$('assigned').replaceChildren();
}
function selectTournament(t,{push=true}={}){
  if(!accessVerified || !assigned.some(row=>row.slug===t.slug))return;
  openFrame(t,true,{push});
}
function renderAssignments(){
  $('assigned-count').textContent=assigned.length;
  $('assigned').replaceChildren(...assigned.map(t=>createCard(t,{admin:true,onOpen:selectTournament})));
  if(!assigned.length){const empty=element('div','empty');empty.append(element('strong','','No tienes torneos asignados'),'Solicita al organizador que habilite tu cuenta para el torneo correspondiente.');$('assigned').append(empty);}
}
async function loadAssignments({auto=false}={}){
  if(checking){rerun=true;pendingAuto ||= auto;return;}
  checking=true;const requestEpoch=epoch,clearNotice=!accessVerified;
  try{
    const {data:{user},error:authError}=await db.auth.getUser();
    if(requestEpoch!==epoch)return;
    if(authError && ![401,403].includes(authError.status))throw authError;
    if(authError || !user){signedOut();return;}
    const {data,error}=await db.from('fieldflow_my_tournaments').select('*').order('published_at',{ascending:false});
    if(error)throw error;
    if(requestEpoch!==epoch)return;
    currentUser=user;assigned=sortCatalog(data);lastCheck=Date.now();accessVerified=true;
    $('access-blocker')?.remove();
    $('account-email').textContent=user.email;$('account-email').hidden=false;$('logout').hidden=false;
    $('boot').hidden=true;$('login-section').hidden=true;$('assigned-section').hidden=false;
    if(clearNotice)notice('');renderAssignments();
    const active=$('tournament-frame').dataset.slug;
    if(active && !assigned.some(t=>t.slug===active)){
      closeFrame({admin:true});notice('Tu acceso a ese torneo cambió. Selecciona uno de los torneos disponibles.',true);
    } else if(!active && auto){
      const requested=new URLSearchParams(location.search).get('torneo');
      const slug=entryRoute(assigned,requested);
      if(slug)selectTournament(assigned.find(t=>t.slug===slug),{push:false});
      else if(requested){history.replaceState({},'',location.pathname);notice('No tienes acceso a ese torneo. Selecciona uno de tus torneos asignados.',true);}
    }
    booted=true;
  }catch{
    if(requestEpoch!==epoch)return;
    accessVerified=false;$('boot').hidden=true;$('login-section').hidden=!!currentUser;
    if($('tournament-frame').dataset.slug){
      // Preserve the iframe and any draft inputs during a transient outage.
      if(!$('access-blocker')){
        const blocker=element('div','access-blocker');blocker.id='access-blocker';blocker.setAttribute('role','alert');
        const content=element('div');content.append(element('h2','','Necesitamos comprobar la conexión'),element('p','','Tu pantalla se conserva. Reintenta para verificar tus permisos y continuar.'));
        const retry=element('button','btn primary','Reintentar conexión');retry.onclick=()=>loadAssignments();
        content.append(retry);blocker.append(content);$('viewer').append(blocker);
      }
    }else{
      $('assigned-section').hidden=false;$('assigned').replaceChildren();
      notice('No pudimos comprobar tus permisos. Revisa tu conexión y pulsa Actualizar accesos. No se abrirá ningún torneo hasta verificarlos.',true);
    }
  }finally{checking=false;if(rerun){const autoAgain=pendingAuto;rerun=false;pendingAuto=false;setTimeout(()=>loadAssignments({auto:autoAgain}),0);}}
}
$('login-form').addEventListener('submit',async event=>{
  event.preventDefault();$('login-error').hidden=true;$('login-submit').disabled=true;$('login-submit').textContent='Ingresando…';
  try{
    const {error}=await db.auth.signInWithPassword({email:$('email').value.trim().toLowerCase(),password:$('password').value});
    if(error)throw error;
    $('password').value='';await loadAssignments({auto:true});
  }catch(error){$('login-error').textContent=error.status===400?'Correo o contraseña incorrectos.':error.message||'No pudimos iniciar sesión. Revisa tu conexión.';$('login-error').hidden=false;}
  finally{$('login-submit').disabled=false;$('login-submit').textContent='Ingresar →';}
});
$('toggle-password').addEventListener('click',()=>{
  const visible=$('password').type==='password';$('password').type=visible?'text':'password';
  $('toggle-password').textContent=visible?'Ocultar':'Mostrar';$('toggle-password').setAttribute('aria-label',visible?'Ocultar contraseña':'Mostrar contraseña');
});
$('logout').addEventListener('click',async()=>{
  epoch++;closeFrame({push:false,admin:true});
  const {error}=await db.auth.signOut({scope:'local'});
  if(error){localStorage.removeItem(CONFIG.storageKey);location.replace(location.pathname);return;}
  history.replaceState({},'',location.pathname);signedOut();notice('Sesión cerrada en este dispositivo.');
});
$('frame-back').addEventListener('click',()=>{closeFrame({admin:true});loadAssignments();});
$('refresh-access').addEventListener('click',()=>loadAssignments({auto:!booted}));
addEventListener('popstate',()=>{
  const slug=new URLSearchParams(location.search).get('torneo');const t=assigned.find(t=>t.slug===slug);
  if(t)selectTournament(t,{push:false});else closeFrame({push:false,admin:true});
});
db.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'){signedOut();return;}
  if(session && ['SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED'].includes(event)){
    // Leave the auth lock before calling other Supabase methods.
    setTimeout(()=>loadAssignments({auto:!booted}),0);
  }
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden && currentUser && Date.now()-lastCheck>20000)loadAssignments();});
setInterval(()=>{if(currentUser && !document.hidden)loadAssignments();},60000);
async function boot(){
  try{const {data:{session},error}=await db.auth.getSession();if(error)throw error;if(session)await loadAssignments({auto:true});else signedOut();}
  catch{signedOut();notice('No pudimos recuperar tu sesión. Vuelve a ingresar.',true);}
}
boot();
