const C='afs-family-v40',F=['./','index.html','manifest.json','icon-192.png','icon-512.png','shop-plus.js'];
const ADDON='<script src="shop-plus.js"></script>';
/* adds the v40 shopping add-on to index.html if the line is missing */
async function inject(r){if(!r)return r;const ct=r.headers.get('content-type')||'';if(!/html/.test(ct))return r;const t=await r.text();
 return new Response(t.includes('shop-plus.js')?t:t.replace(/<\/body>/i,ADDON+'\n</body>'),{status:r.status,statusText:r.statusText,headers:(()=>{const h=new Headers(r.headers);h.delete('content-length');h.delete('content-encoding');h.set('Content-Type','text/html; charset=utf-8');return h})()})}
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>Promise.all(F.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 const nav=e.request.mode==='navigate',req=nav?new Request(e.request.url,{cache:'reload',credentials:'same-origin'}):new Request(e.request,{cache:'reload'});
 e.respondWith(fetch(req).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(e.request,x))}return nav?inject(r):r}).catch(async()=>{const m=await caches.match(e.request,{ignoreSearch:nav});return nav?inject(m):m}))});
self.addEventListener('notificationclick',event=>{event.notification.close();const url=event.notification.data?.url||new URL('./',self.registration.scope).href;event.waitUntil((async()=>{const clientsList=await self.clients.matchAll({type:'window',includeUncontrolled:true});const target=new URL(url);for(const client of clientsList){if(new URL(client.url).origin===target.origin){await client.navigate(url);return client.focus()}}return self.clients.openWindow(url)})())});
