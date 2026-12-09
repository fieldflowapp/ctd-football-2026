// Keep update activation separate from reloading an operator's working screen.
export function manageAppUpdates(registration,{admin=false}={}){
  const serviceWorker=navigator.serviceWorker;
  const scriptURL=new URL('./sw.js',location.href).href;
  const observed=new WeakSet(),dismissed=new WeakSet();
  let controller=serviceWorker.controller,needsReload=false,approved=false;
  let activating=null,bannerWorker=null,reloading=false,queued=false;
  let checking=false,lastCheck=Date.now();

  function safeToReload(){
    if(document.hidden)return false;
    if(!admin)return true;
    if(document.body.classList.contains('viewing') || document.getElementById('catalogue')?.hidden)return false;
    const assigned=document.getElementById('assigned-section');
    if(assigned && !assigned.hidden)return true;
    const login=document.getElementById('login-section');
    return !!login && !login.hidden && !document.getElementById('login-submit')?.disabled
      && ![...login.querySelectorAll('input')].some(input=>input.value);
  }
  function removeBanner(){document.getElementById('update-banner')?.remove();bannerWorker=null;}
  function reload(){
    if(reloading)return;
    reloading=true;removeBanner();location.reload();
  }
  function activate(worker){
    if(activating===worker)return;
    activating=worker;
    try{worker.postMessage({type:'SKIP_WAITING'});}
    catch{
      // A worker can become redundant between reading waiting and posting.
      // Wait for its next lifecycle event instead of retrying in a microtask loop.
      activating=null;approved=false;
      const apply=document.querySelector('#update-banner .primary');
      if(apply){apply.disabled=false;apply.textContent='Reintentar';}
    }
  }
  function showBanner(worker){
    if(dismissed.has(worker)){removeBanner();return;}
    if(bannerWorker===worker && document.getElementById('update-banner'))return;
    removeBanner();bannerWorker=worker;
    const banner=document.createElement('aside');banner.id='update-banner';
    banner.className='notice app-update';banner.setAttribute('role','status');
    const text=document.createElement('span');
    text.textContent='Nueva versión disponible. Guarda los resultados antes de actualizar. También se aplicará al volver a Torneos.';
    const actions=document.createElement('div');actions.className='app-update-actions';
    const apply=document.createElement('button');apply.type='button';apply.className='btn primary';apply.textContent='Actualizar app';
    apply.onclick=()=>{
      approved=true;
      const waiting=registration.waiting;
      if(needsReload){reload();return;}
      if(waiting?.state==='installed'){
        apply.disabled=true;apply.textContent='Actualizando…';activate(waiting);
      }else schedule();
    };
    const later=document.createElement('button');later.type='button';later.className='btn subtle';later.textContent='Después';
    later.onclick=()=>{dismissed.add(worker);removeBanner();};
    actions.append(apply,later);banner.append(text,actions);document.body.append(banner);
  }
  function observe(worker){
    if(!worker || observed.has(worker))return;
    observed.add(worker);
    worker.addEventListener('statechange',()=>{
      if(worker.state==='redundant' && activating===worker){activating=null;approved=false;}
      schedule();
    });
  }
  function reconcile(){
    if(reloading)return;
    if(needsReload){
      if(approved || safeToReload()){reload();return;}
      if(admin && controller)showBanner(controller);
      return;
    }
    const waiting=registration.waiting;
    if(!waiting || waiting.state!=='installed'){removeBanner();return;}
    observe(waiting);
    if(!admin || safeToReload()){removeBanner();activate(waiting);}
    else showBanner(waiting);
  }
  function schedule(){
    if(queued)return;
    queued=true;queueMicrotask(()=>{queued=false;reconcile();});
  }
  // Register before sending SKIP_WAITING, including when another window sends it.
  serviceWorker.addEventListener('controllerchange',()=>{
    const next=serviceWorker.controller;
    if(!next || next===controller)return;
    const replacedOwnWorker=controller?.scriptURL===scriptURL;
    controller=next;activating=null;
    // First installation (or the public worker yielding to Admin) is not an update.
    if(replacedOwnWorker && next.scriptURL===scriptURL)needsReload=true;
    reconcile();
  });
  registration.addEventListener('updatefound',()=>{observe(registration.installing);schedule();});
  observe(registration.installing);observe(registration.waiting);
  new MutationObserver(schedule).observe(document.body,{attributes:true,subtree:true,attributeFilter:['class','hidden']});
  document.addEventListener('input',schedule);
  document.addEventListener('visibilitychange',()=>{
    schedule();
    if(document.hidden || checking || Date.now()-lastCheck<60000)return;
    checking=true;lastCheck=Date.now();
    registration.update().catch(()=>{}).finally(()=>{checking=false;});
  });
  addEventListener('pageshow',schedule);
  reconcile();
}
