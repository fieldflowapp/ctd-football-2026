const CACHE=SETTINGS.name+'-'+SETTINGS.version;
const scope=new URL(self.registration.scope);
const shell=new URL('./index.html',scope).href;
const assets=new Set(SETTINGS.files.map(path=>new URL(path,scope).href));
// Refresh HTTP caches so a new shell version cannot retain older scripts.
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...assets].map(url=>new Request(url,{cache:'reload'})))));});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(SETTINGS.name+'-') && key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET' || url.origin!==scope.origin)return;
  // Never cache tokens, Supabase requests, tournament results, or the other app.
  if(!SETTINGS.admin && url.pathname.startsWith(scope.pathname+'admin/'))return;
  const plain=new URL(url);plain.search='';plain.hash='';
  const navigation=request.mode==='navigate' && (plain.href===scope.href || plain.href===shell);
  if(!navigation && !assets.has(plain.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{
      const response=await fetch(request,{cache:'no-cache'});
      if(response.ok)await cache.put(navigation?shell:plain.href,response.clone());
      return response;
    }catch(error){
      const cached=await cache.match(navigation?shell:plain.href);
      if(cached)return cached;
      throw error;
    }
  })());
});
