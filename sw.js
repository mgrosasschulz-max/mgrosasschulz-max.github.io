// Cambia este número y el de i18n.js?v= (acá y en index.html) cada vez que subas una versión nueva
const CACHE='rumbo-v60';
const BASE=['./','./index.html','./i18n.js?v=55','./sync.js?v=2','./seguro.js?v=1','./manifest.webmanifest','./munin-192.png','./munin-512.png','./privacidad.html'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(BASE)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(r.mode==='navigate'){ // la app: primero red (versión nueva), si no hay conexión, la guardada
    e.respondWith(fetch(r).then(x=>{const c=x.clone();caches.open(CACHE).then(k=>k.put('./index.html',c));return x}).catch(()=>caches.match('./index.html')));
    return;
  }
  if(u.origin===location.origin||u.host.includes('fonts.g')){ // recursos y tipografías: guardados primero
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(x=>{const c=x.clone();caches.open(CACHE).then(k=>k.put(r,c));return x}).catch(()=>m)));
  }
});
