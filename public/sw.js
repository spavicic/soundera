const CACHE='soundera-v5';
const FILES=['./','./index.html','./styles.css','./config.js','./app.js','./catalog.js','./engine.js','./spotify.js','./youtube.js','./player.js','./update.js','./setup.js','./filters.js','./library.js','./combobox.js','./catalog.json','./version.js','./backend.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./example-deck.json'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('soundera-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 if(url.origin!==self.location.origin||url.searchParams.has('check'))return;
 url.search=''; // One cache entry, not one per ?room= link.
 // no-cache asks the server whether the file changed; GitHub Pages otherwise allows 10 minutes of stale files.
 e.respondWith(fetch(e.request,{cache:e.request.cache==='default'?'no-cache':e.request.cache}).then(r=>{
  if(r.ok){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(url.href,copy)))}
  return r;
 }).catch(()=>caches.match(url.href).then(r=>r||(e.request.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
