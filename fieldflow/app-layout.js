const installed=new WeakSet();
const touchStyles=`
html,body{touch-action:manipulation!important;-webkit-text-size-adjust:100%;text-size-adjust:100%;overscroll-behavior-y:contain}
button,a,input,select,textarea,[role="button"]{touch-action:manipulation!important}
@media(max-width:700px){
  input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),select,textarea{font-size:16px!important;min-height:44px!important}
  button,[role="button"]{min-height:44px!important}
}
`;

export function installAppViewport(win){
  if(installed.has(win))return;
  installed.add(win);
  let scheduled=false;
  function update(){
    scheduled=false;
    const viewport=win.visualViewport;
    // A keyboard or browser toolbar changes the usable height. Pinch zoom must
    // keep magnifying the current layout rather than resizing that layout.
    if(viewport && Math.abs(viewport.scale-1)>.02)return;
    const height=viewport?.height||win.innerHeight;
    if(height>0)win.document.documentElement.style.setProperty('--app-height',`${height}px`);
  }
  function schedule(){if(!scheduled){scheduled=true;win.requestAnimationFrame(update);}}
  win.visualViewport?.addEventListener('resize',schedule);
  win.addEventListener('resize',schedule);
  win.addEventListener('pageshow',schedule);
  update();
}

export function applyTournamentLayout(frame){
  let doc;
  try{doc=frame.contentWindow.document;}catch{return true;}
  if(!doc || doc.URL==='about:blank' || !doc.head)return false;
  if(!doc.getElementById('fieldflow-touch-layout')){
    const style=doc.createElement('style');
    style.id='fieldflow-touch-layout';style.textContent=touchStyles;
    doc.head.append(style);
  }
  return true;
}
