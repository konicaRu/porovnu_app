const CACHE="porovnu-pages-9fc44a46a664c6bf";
const BASE="/porovnu_app/";
const FILES=["/porovnu_app/","/porovnu_app/personal/","/porovnu_app/bill/","/porovnu_app/assets/index-CunhmEzU.js","/porovnu_app/assets/index-DXGNi2Xe.css","/porovnu_app/bill/app.js","/porovnu_app/bill/calc.mjs","/porovnu_app/bill/favicon.svg","/porovnu_app/bill/index.html","/porovnu_app/bill/style.css","/porovnu_app/icon-192.png","/porovnu_app/icon-512.png","/porovnu_app/icon.svg","/porovnu_app/index.html","/porovnu_app/manifest.webmanifest","/porovnu_app/personal/index.html","/porovnu_app/personal/manifest.webmanifest"];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('porovnu-pages-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(BASE))return;
  if(event.request.mode==='navigate'){
    event.respondWith(fetch(event.request).then(response=>{if(!response.ok)throw new Error('offline');return response;}).catch(async()=>{
      const path=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
      return await caches.match(path)||await caches.match(BASE+'index.html')||Response.error();
    }));
  }else if(FILES.includes(url.pathname)){
    event.respondWith(caches.match(url.pathname).then(cached=>cached||fetch(event.request)));
  }
});
