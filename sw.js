const C='afs-family-v57',F=['./','index.html','manifest.json','icon-192.png','icon-512.png','shop-plus.js','ts-plus.js','receipt-plus.js'];
/* adds the add-ons (shopping + timesheet + receipt scanner) to index.html if their lines are missing */
const ADD=['shop-plus.js','ts-plus.js','receipt-plus.js'];
async function inject(r){if(!r)return r;const ct=r.headers.get('content-type')||'';if(!/html/.test(ct))return r;let t=await r.text();
 const miss=ADD.filter(s=>!t.includes(s)).map(s=>'<script src="'+s+'"></script>').join('\n');if(miss)t=t.replace(/<\/body>/i,miss+'\n</body>');
 return new Response(t,{status:r.status,statusText:r.statusText,headers:(()=>{const h=new Headers(r.headers);h.delete('content-length');h.delete('content-encoding');h.set('Content-Type','text/html; charset=utf-8');return h})()})}
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>Promise.all(F.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 const nav=e.request.mode==='navigate',req=nav?new Request(e.request.url,{cache:'reload',credentials:'same-origin'}):new Request(e.request,{cache:'reload'});
 e.respondWith(fetch(req).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(e.request,x))}return nav?inject(r):r}).catch(async()=>{const m=await caches.match(e.request,{ignoreSearch:nav});return nav?inject(m):m}))});
self.addEventListener('notificationclick',event=>{event.notification.close();const url=event.notification.data?.url||new URL('./',self.registration.scope).href;event.waitUntil((async()=>{const clientsList=await self.clients.matchAll({type:'window',includeUncontrolled:true});const target=new URL(url);for(const client of clientsList){if(new URL(client.url).origin===target.origin){await client.navigate(url);return client.focus()}}return self.clients.openWindow(url)})())});
