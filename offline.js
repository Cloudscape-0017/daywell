const scope=new URL(self.registration.scope);
const cachePrefix='daywell-access:'+scope.pathname+':';
const cacheName=cachePrefix+'82bcfbb27bf64fa7e94d602a1ebebdded3436cf44f0f99f510043fd499303c43';
const paths=['./','index.html','assets/access.js','assets/access.css','assets/icon.svg','assets/icon-192.png','assets/icon-512.png','manifest.webmanifest'];
const files=paths.map(path=>new URL(path,scope));
const allowed=new Set(files.map(url=>url.pathname));
function fetchWithTimeout(request,ms=4500){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),ms);
  return fetch(request,{signal:controller.signal}).finally(()=>clearTimeout(timer));
}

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
  event.respondWith(fetchWithTimeout(event.request).then(response=>response.status>=500?Promise.reject(new Error('HTTP '+response.status)):response).catch(async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(url.origin+url.pathname)||Response.error();
  }));
});
