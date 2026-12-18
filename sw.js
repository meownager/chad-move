const C='chad-move-v7',A=['./','index.html','app.js','local.js','cloud.js','config.js','asr-worker.js','quality.js','style.css','manifest.webmanifest','icon.svg'];
self.oninstall=e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(A)))};
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
const save=(r,res)=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res};
self.onfetch=e=>{const r=e.request,u=r.url;if(r.method!=='GET')return;
if(u.startsWith(self.location.origin))e.respondWith(fetch(r).then(res=>save(r,res)).catch(()=>caches.match(r)));
else if(/cdn.jsdelivr.net|fonts.googleapis.com|fonts.gstatic.com/.test(u))e.respondWith(caches.match(r).then(c=>c||fetch(r).then(res=>save(r,res))))};
