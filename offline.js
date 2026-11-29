const scope=new URL(self.registration.scope);
const cachePrefix='daywell-access:'+scope.pathname+':';
const cacheName=cachePrefix+'f7c02661bfdcf3d0181c30e0b9dee4d9f528b08a11dd4533d2a873eaf340786e';
const paths=['./','index.html','assets/access.js','assets/access.css','assets/icon.svg','manifest.webmanifest'];
const files=paths.map(path=>new URL(path,scope));
const allowed=new Set(files.map(url=>url.pathname));

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(files.map(url=>new Request(url,{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith(cachePrefix)&&key!==cacheName).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==scope.origin||!allowed.has(url.pathname))return;
  event.respondWith(fetch(event.request).catch(async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(url.origin+url.pathname)||Response.error();
  }));
});
