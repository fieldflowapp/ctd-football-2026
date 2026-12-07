// Add browser Back/Forward to the existing public tournament tabs. This only
// changes navigation; each tournament keeps its own rendering and results.
const attached=new WeakSet();
const waiting=new WeakSet();

export function attachTournamentNavigation(frame,{admin=false}={}){
  if(admin)return true;
  let win,doc;
  try{win=frame.contentWindow;doc=win.document;}catch{return true;}
  if(!doc || doc.URL==='about:blank')return false;
  if(attached.has(doc))return true;
  if(doc.readyState==='loading'){
    if(!waiting.has(doc)){
      waiting.add(doc);
      doc.addEventListener('DOMContentLoaded',()=>attachTournamentNavigation(frame,{admin}),{once:true});
    }
    return true;
  }

  const adapters=[
    {selector:'button[data-panel]',key:b=>b.dataset.panel,active:b=>b.getAttribute('aria-pressed')==='true'},
    {selector:'.tab[data-v]',key:b=>b.dataset.v,active:b=>b.classList.contains('active')},
    {selector:'.bottom button[data-tab]',key:b=>b.dataset.tab,active:b=>b.classList.contains('active')},
    {selector:'.tab[onclick]',key:b=>b.getAttribute('onclick')?.match(/^showView\('([\w-]+)',this\)$/)?.[1],active:b=>b.classList.contains('active')},
  ];
  const adapter=adapters.find(a=>[...doc.querySelectorAll(a.selector)].filter(b=>a.key(b)).length>1);
  if(!adapter)return true;
  attached.add(doc);
  const buttons=()=>[...doc.querySelectorAll(adapter.selector)].filter(b=>adapter.key(b));
  const main=adapter.key(buttons().find(adapter.active)||buttons()[0]);
  let current=main,replaying=false;
  function restore(key){
    const button=buttons().find(b=>adapter.key(b)===key);
    if(!button)return;
    replaying=true;
    try{button.click();current=key;}finally{replaying=false;}
  }
  const saved=win.history.state?.fieldflowView;
  if(saved)restore(saved);
  win.history.replaceState({...win.history.state,fieldflowView:current},'');
  doc.addEventListener('click',event=>{
    if(replaying)return;
    const button=event.target.closest?.(adapter.selector);
    if(!button)return;
    const key=adapter.key(button);
    if(!key || key===current)return;
    current=key;
    win.history.pushState({...win.history.state,fieldflowView:key},'');
  });
  win.addEventListener('popstate',event=>restore(event.state?.fieldflowView||main));
  return true;
}
