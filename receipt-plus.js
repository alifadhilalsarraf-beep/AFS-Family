/* AFS Family v56 – Receipt scanner add-on (receipt-plus.js)
   Shopping → «🧾 مسح وصل»: photo of a German supermarket receipt (ALDI, Lidl, REWE, EDEKA, dm, Rossmann, Netto,
   Penny, Kaufland …) → OCR → items, quantities, prices, date and total → review → saved as bought items.
   OCR: Google Drive's own OCR (same Google sign-in, nothing to install); fallback: Tesseract.js (German) in the browser.
   Learns: when you rename an item (e.g. «صدر دجاج» for «Hähn. Brustf. XXL») it is remembered in the price list,
   so the next receipt from any branch maps it automatically. Open shopping requests with the same item are marked bought. */
(()=>{'use strict';if(window.__afsRcpt)return;window.__afsRcpt=1;
try{document.querySelector('meta[name=app-version]').setAttribute('content','v56')}catch(_){}
const X=(a,e)=>LT(a,e);
/* ---------- parsing ---------- */
const STORES=[['ALDI',/\bALDI\b/i],['LIDL',/\bLIDL\b/i],['REWE',/\bREWE\b/i],['EDEKA',/\bEDEKA\b/i],['dm',/\bdm[\s-]*drogerie|\bdm\.de\b|^\s*dm\s*$/im],['Rossmann',/ROSSMANN/i],['Netto',/\bNETTO\b/i],['Penny',/\bPENNY\b/i],['Kaufland',/KAUFLAND/i],['Norma',/\bNORMA\b/i],['Real',/\breal,?-?\s*(markt)?\b/i],['Müller',/\bM[UÜ]LLER\b/i],['Globus',/\bGLOBUS\b/i]];
const fixNum=s=>String(s).replace(/(\d)\s*[,.]\s*(\d{2})(?![\d.])/g,'$1,$2');
const pnum=s=>{const m=String(s).replace(/\s/g,'').match(/^(-?)(\d{1,4}),(\d{2})$/);return m?(m[1]?-1:1)*Math.round(+m[2]*100+ +m[3])/100:NaN};
const STOP=/^(aldipreis|lidlpreis|\d+artikel|summe|sum|zuzahlen|zahlbetrag|gesamt|gesamtsumme|total|betrag|kundenbeleg|bezahlung|bar|gegeben|rückgeld|ruckgeld|visa|mastercard|girocard|ec-?karte|kartenzahlung|mwst|netto|brutto|steuer|ust|posten|anzahlartikel)/;
const SKIP=/^(eur|euro|€|preisineur|uid|tel|www|filiale|kasse|bon|datum|uhrzeit|vielen|danke|öffnungszeiten|offnungszeiten|mo-|str\.)/;
const key=l=>l.toLowerCase().replace(/[\s.:*_-]/g,'');
function parseReceipt(text){
 const raw=String(text||'').replace(/\r/g,'').split('\n').map(l=>fixNum(l).replace(/\s+/g,' ').trim()).filter(Boolean);
 const all=raw.join('\n'),store=(STORES.find(([,r])=>r.test(all))||[''])[0];
 let date='',time='';{const d=String(text||'').match(/\b(\d{2})\.(\d{2})\.(\d{4}|\d{2})\b/);if(d)date=(d[3].length===2?'20'+d[3]:d[3])+'-'+d[2]+'-'+d[1];const t=all.match(/\b([01]\d|2[0-3]):([0-5]\d)\b/);if(t)time=t[1]+':'+t[2]}
 let total=NaN;for(const l of raw){const k=key(l);if(/^(aldipreis|summe|sum|zuzahlen|zahlbetrag|gesamt|total|betrag)/.test(k)){const m=l.match(/(-?\d{1,4},\d{2})(?!.*\d,\d{2})/);if(m){total=pnum(m[1]);break}}}
 /* item region: after the header (line "EUR" or the address with a postcode) until the first sum/payment line */
 let s=0;for(let i=0;i<Math.min(raw.length,14);i++){const k=key(raw[i]);if(k==='eur'||k==='preisineur'){s=i+1;break}if(/\b\d{5}\s+\p{L}/u.test(raw[i]))s=i+1}
 let e=raw.length;for(let i=s;i<raw.length;i++){if(STOP.test(key(raw[i]))){e=i;break}}
 const R=raw.slice(s,e),items=[],itemRx=/^(?:\d{3,8}\s+)?(.*?\p{L}.*?)\s+(-?\d{1,4},\d{2})(?:\s*-)?(?:\s+[A-Z0-9*]{1,2})?\s*$/u,qtyRx=/^(\d{1,3})\s*(?:stk\.?|st\.?)?\s*[x×*]\s*(-?\d{1,4},\d{2})/i,priceOnly=/^(-?\d{1,4},\d{2})(?:\s*-)?(?:\s+[A-Z0-9*]{1,2})?$/,kgRx=/kg\s*[x×*]|€\s*\/\s*kg|eur\s*\/\s*kg/i;
 const names=[],prices=[];
 for(const l of R){const k=key(l);if(!k||SKIP.test(k))continue;
  const q=l.match(qtyRx);if(q){const last=items[items.length-1];if(last)last.q=+q[1];continue}
  if(kgRx.test(l))continue;
  const m=l.match(itemRx);if(m){const pv=pnum(m[2]),run=items.reduce((t,x)=>t+x.p,0);if(items.length>1&&Math.abs(pv-run)<0.005){if(isNaN(total))total=pv;break}items.push({ocr:m[1].replace(/^\d{3,8}\s+/,'').trim(),p:pnum(m[2]),q:1});continue}
  const po=l.match(priceOnly);if(po){prices.push(pnum(po[1]));continue}
  if(/\p{L}{2}/u.test(l))names.push(l.replace(/^\d{3,8}\s+/,'').trim())}
 /* columns read separately (names first, prices later): pair them in order */
 if(names.length&&prices.length&&names.length===prices.length)names.forEach((n,i)=>items.push({ocr:n,p:prices[i],q:1}));
 return{store,date,time,total,items:items.filter(x=>!isNaN(x.p)),raw:raw.join('\n'),cur:/\bEUR\b|€/.test(all)?'EUR':''}}
window.afsParseReceipt=parseReceipt;
/* ---------- OCR ---------- */
async function driveOcr(blob){const b='rc'+Date.now(),meta=JSON.stringify({name:'AFS_receipt_ocr_'+Date.now(),mimeType:'application/vnd.google-apps.document',parents:[dfolder()]}),
 body=new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: image/jpeg\r\n\r\n`,blob,`\r\n--${b}--`]);
 const r=await(await api(UP+'?uploadType=multipart&ocrLanguage=de&supportsAllDrives=true&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body})).json();
 try{return await(await api(D+'/'+r.id+'/export?mimeType=text/plain')).text()}finally{api(D+'/'+r.id+'?supportsAllDrives=true',{method:'DELETE'}).catch(()=>{})}}
const loadTess=()=>window.Tesseract?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)});
async function tessOcr(blob,st){await loadTess();const r=await Tesseract.recognize(blob,'deu',{logger:m=>{if(st&&m.status==='recognizing text')st(Math.round(m.progress*100)+'%')}});return r.data.text}
window.afsOcr=window.afsOcr||(async(blob,st)=>{try{st&&st('Google OCR…');return{t:await driveOcr(blob),by:'Google'}}catch(e){st&&st('Tesseract…');return{t:await tessOcr(blob,st),by:'Tesseract'}}});
/* ---------- matching with the price list and open requests ---------- */
function findName(ocr){const k=norm(ocr);if(!k)return null;const C=(F&&F.cat||[]).filter(c=>!c.hide);let c=C.find(x=>x.de&&norm(x.de)===k)||C.find(x=>norm(x.n)===k);if(c)return c.n;
 const t=(F&&F.todos||[]).slice().reverse().find(x=>(x.de&&norm(x.de)===k)||norm(x.title)===k);return t?t.title:null}
const findOpen=(title,ocr,used)=>(F.todos||[]).find(t=>t.status!=='bought'&&!used.has(t.id)&&(norm(t.title)===norm(title)||(t.de&&norm(t.de)===norm(ocr))));
const f2=n=>(Math.round(n*100)/100).toFixed(2).replace('.',',');
/* ---------- UI ---------- */
/* ================= helpers ================= */
const isAr=s=>/[\u0600-\u06FF]/.test(s||'');
/* stored per item: de = German name, title = Arabic name (or German when no Arabic) */
const deOf=t=>t.de||(isAr(t.title)?'':t.title||''),arOf=t=>isAr(t.title)?t.title:(t.ar||'');
function learn(D2,de,ar){if(!de||!ar)return;D2.cat=D2.cat||[];let c=D2.cat.find(x=>x.de&&norm(x.de)===norm(de))||D2.cat.find(x=>norm(x.n)===norm(ar));if(!c){c={id:uid(),n:ar};D2.cat.push(c)}c.n=ar;c.de=de;c.hide=false}
/* ---------- automatic translation German ⇄ Arabic (free public endpoints, cached on the device) ---------- */
const TRK='afsTr1',trC=(()=>{try{return JSON.parse(localStorage[TRK]||'{}')}catch(_){return{}}})(),trSave=()=>{try{localStorage[TRK]=JSON.stringify(trC)}catch(_){}};
const tmo=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),ms))]);
async function trOne(q,sl,tl){q=String(q||'').trim();if(!q)return'';const k=sl+tl+'|'+q;if(trC[k])return trC[k];let out='';
 try{const j=await tmo(fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(q)}`).then(r=>r.json()),6000);out=(j[0]||[]).map(x=>x[0]).join('').trim()}catch(_){}
 if(!out)try{const j=await tmo(fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${sl}|${tl}`).then(r=>r.json()),6000);out=String(j.responseData&&j.responseData.translatedText||'').trim()}catch(_){}
 if(out&&norm(out)!==norm(q)){trC[k]=out;trSave();return out}return''}
const trMany=async(list,sl,tl)=>{const r=[];for(const q of list)r.push(await trOne(q,sl,tl));return r};
/* fill the missing language of saved items (German → Arabic line, Arabic → German line) */
async function fillLang(items){const need=items.filter(t=>!arOf(t)&&deOf(t)||arOf(t)&&!deOf(t));if(!need.length)return false;const res=[];
 for(const t of need){if(!arOf(t)){const a=await trOne(deOf(t),'de','ar');if(a)res.push({id:t.id,ar:a})}else{const d=await trOne(arOf(t),'ar','de');if(d)res.push({id:t.id,de:d})}}
 if(!res.length)return false;await mut(D2=>res.forEach(x=>{const y=(D2.todos||[]).find(z=>z.id===x.id);if(!y)return;if(x.ar&&!arOf(y)){y.de=y.de||y.title;y.title=x.ar;y.trA=1}if(x.de&&!y.de){y.de=x.de;y.trA=1}}));return true}
const totTxt=o=>Object.entries(o).filter(([,v])=>Math.abs(v)>=0.005).map(([c,v])=>f2(v)+' '+c).join(' + ')||'0';
const LOCd=()=>L.lang==='en'?'en-GB':'ar-IQ-u-nu-latn';
const dLab=t=>{const d=new Date(t);return d.toLocaleDateString(LOCd(),{weekday:'short',day:'numeric',month:'short'})+' · '+d.toLocaleTimeString(LOCd(),{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})};
const mLab=m=>new Date(m+'-15T12:00').toLocaleDateString(LOCd(),{month:'long',year:'numeric'});
const dkey=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const nameLines=t=>{const de=deOf(t),ar=arOf(t);return`<div class="nm2"><b dir="ltr" lang="de" translate="no">${esc(de||ar)}</b>${de&&ar?`<span dir="rtl" translate="no">${esc(ar)}${t.trA?' <i title="'+X('ترجمة آلية','machine translation')+'">⚙︎</i>':''}</span>`:''}</div>`};
/* ================= live camera: finds the receipt (white paper) and captures only that area ================= */
function detectBox(cv,W,H){const c=cv.getContext('2d',{willReadFrequently:true}),d=c.getImageData(0,0,W,H).data,Y=new Uint8Array(W*H);let s=0;
 for(let i=0,p=0;i<W*H;i++,p+=4){const v=(d[p]*299+d[p+1]*587+d[p+2]*114)/1000;Y[i]=v;s+=v}const mean=s/(W*H),th=Math.max(140,Math.min(215,mean+28));
 const rc=new Array(H).fill(0),cc=new Array(W).fill(0);for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(Y[y*W+x]>th){rc[y]++;cc[x]++}
 const rows=[];for(let y=0;y<H;y++)if(rc[y]>W*.12)rows.push(y);if(rows.length<H*.2)return null;
 /* longest run of bright rows (allows small gaps) */
 let best=[0,0],a=rows[0],b=rows[0];for(let i=1;i<rows.length;i++){if(rows[i]-b<=4)b=rows[i];else{if(b-a>best[1]-best[0])best=[a,b];a=b=rows[i]}}if(b-a>best[1]-best[0])best=[a,b];
 const c2=new Array(W).fill(0);for(let y=best[0];y<=best[1];y++)for(let x=0;x<W;x++)if(Y[y*W+x]>th)c2[x]++;const hh=best[1]-best[0]+1,cols=[];for(let x=0;x<W;x++)if(c2[x]>hh*.35)cols.push(x);if(cols.length<W*.12)return null;
 let ba=[cols[0],cols[0]],ca=cols[0],cb=cols[0];for(let i=1;i<cols.length;i++){if(cols[i]-cb<=3)cb=cols[i];else{if(cb-ca>ba[1]-ba[0])ba=[ca,cb];ca=cb=cols[i]}}if(cb-ca>ba[1]-ba[0])ba=[ca,cb];
 const box={x:ba[0]/W,y:best[0]/H,w:(ba[1]-ba[0]+1)/W,h:hh/H};return box.w*box.h>.08&&box.w<.98?box:null}
function enhance(src,box){const pad=.015,x=Math.max(0,box.x-pad),y=Math.max(0,box.y-pad),w=Math.min(1-x,box.w+2*pad),h=Math.min(1-y,box.h+2*pad),SW=src.videoWidth||src.width,SH=src.videoHeight||src.height;
 const sx=x*SW,sy=y*SH,sw=w*SW,sh=h*SH,k=Math.min(1,2600/Math.max(sw,sh)),c=document.createElement('canvas');c.width=Math.round(sw*k);c.height=Math.round(sh*k);const g=c.getContext('2d');g.drawImage(src,sx,sy,sw,sh,0,0,c.width,c.height);
 const im=g.getImageData(0,0,c.width,c.height),D=im.data;let lo=255,hi=0;const hist=new Array(256).fill(0);for(let p=0;p<D.length;p+=4){const v=(D[p]*299+D[p+1]*587+D[p+2]*114)/1000|0;hist[v]++}
 let n=0,tot=D.length/4;for(let v=0;v<256;v++){n+=hist[v];if(n>tot*.02){lo=v;break}}n=0;for(let v=255;v>=0;v--){n+=hist[v];if(n>tot*.02){hi=v;break}}const r=Math.max(1,hi-lo);
 for(let p=0;p<D.length;p+=4){const v=(D[p]*299+D[p+1]*587+D[p+2]*114)/1000,o=Math.max(0,Math.min(255,(v-lo)*255/r));D[p]=D[p+1]=D[p+2]=o}g.putImageData(im,0,0);
 return new Promise(ok=>c.toBlob(b=>ok(b),'image/jpeg',.9))}
function liveScan(done){if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return done(null,X('الكاميرا المباشرة غير مدعومة في هذا المتصفح','Live camera is not supported in this browser'));
 const o=document.createElement('div');o.className='rcCam';o.innerHTML=`<video playsinline muted autoplay></video><div class="rcBox"></div><div class="rcTop"><button id="ccX">✕</button><span id="ccMsg">${X('وجّه الكاميرا إلى الوصل…','Point the camera at the receipt…')}</span><span id="ccN"></span></div>
 <div class="rcBot"><label><input type="checkbox" id="ccAuto" checked> ${X('التقاط تلقائي','Auto capture')}</label><button id="ccShot" class="p">⬤ ${X('التقاط','Capture')}</button><button id="ccDone" disabled>${X('قراءة الوصل','Read receipt')}</button></div><p class="rcHint">${X('للوصل الطويل: التقط الجزء العلوي ثم حرّك الكاميرا والتقط الباقي، ثم «قراءة الوصل».','Long receipt: capture the top part, move down and capture the rest, then “Read receipt”.')}</p>`;document.body.appendChild(o);
 const v=o.querySelector('video'),bx=o.querySelector('.rcBox'),cv=document.createElement('canvas'),parts=[];let stream=null,box=null,stable=0,last=null,tm=0,busy=false,stop=false;
 const close=()=>{stop=true;clearTimeout(tm);if(stream)stream.getTracks().forEach(t=>t.stop());o.remove()};
 const msg=t=>o.querySelector('#ccMsg').textContent=t;
 const place=()=>{const vw=v.videoWidth,vh=v.videoHeight;if(!vw)return;const R=v.getBoundingClientRect(),sc=Math.max(R.width/vw,R.height/vh),dw=vw*sc,dh=vh*sc,ox=(R.width-dw)/2,oy=(R.height-dh)/2,b=box||{x:.1,y:.08,w:.8,h:.84};
  Object.assign(bx.style,{left:(R.left+ox+b.x*dw)+'px',top:(R.top+oy+b.y*dh)+'px',width:b.w*dw+'px',height:b.h*dh+'px'});bx.classList.toggle('ok',!!box)};
 const shoot=async()=>{if(busy||!v.videoWidth)return;busy=true;const b=box||{x:.1,y:.08,w:.8,h:.84};bx.classList.add('flash');try{parts.push(await enhance(v,b));o.querySelector('#ccN').textContent='📄 '+parts.length;o.querySelector('#ccDone').disabled=false;msg(X('تم الالتقاط ✓ – التقط جزءاً آخر أو اضغط «قراءة الوصل»','Captured ✓ – capture another part or tap “Read receipt”'));stable=-12}finally{setTimeout(()=>{bx.classList.remove('flash');busy=false},350)}};
 const loop=()=>{if(stop)return;if(v.videoWidth){const W=120,H=Math.round(120*v.videoHeight/v.videoWidth);cv.width=W;cv.height=H;cv.getContext('2d').drawImage(v,0,0,W,H);const nb=detectBox(cv,W,H);
   if(nb&&last&&Math.abs(nb.x-last.x)+Math.abs(nb.y-last.y)+Math.abs(nb.w-last.w)+Math.abs(nb.h-last.h)<.06)stable++;else if(stable>0)stable=0;else stable++;last=nb;box=nb;place();
   if(!busy)msg(nb?(stable>3?X('ثبّت الكاميرا…','Hold still…'):X('تم التعرّف على الوصل','Receipt detected')):X('وجّه الكاميرا إلى الوصل…','Point the camera at the receipt…'));
   if(nb&&stable>=7&&o.querySelector('#ccAuto').checked&&parts.length<6)shoot()}tm=setTimeout(loop,180)};
 o.querySelector('#ccX').onclick=()=>{close();done(null)};o.querySelector('#ccShot').onclick=shoot;o.querySelector('#ccDone').onclick=()=>{close();done(parts)};
 navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false}).then(s=>{stream=s;v.srcObject=s;v.play().catch(()=>{});loop()}).catch(e=>{close();done(null,X('لم يُسمح باستخدام الكاميرا','Camera access was not allowed'))})}
/* ================= scan flow ================= */
async function readParts(blobs,st){let txt='',by='';for(let i=0;i<blobs.length;i++){st&&st((blobs.length>1?(i+1)+'/'+blobs.length+' ':''));const r=await window.afsOcr(blobs[i],st);txt+=(txt?'\n':'')+r.t;by=r.by}return{t:txt,by}}
function scanReceipt(){const o=sheet(`<h2>🧾 ${X('مسح وصل الشراء','Scan a receipt')}</h2><p class="mu">${X('«الكاميرا الذكية» تتعرّف على الوصل وتلتقط منطقته فقط تلقائياً. ويمكن أيضاً اختيار صورة من المعرض.','The smart camera detects the receipt and captures only its area automatically. You can also pick a photo from the gallery.')}</p>
 <input id="rcF" type="file" accept="image/*" capture="environment" hidden><input id="rcG" type="file" accept="image/*" hidden>
 <button class="p" id="rc0" style="width:100%;margin-bottom:8px">🎯 ${X('الكاميرا الذكية (التعرّف على الوصل)','Smart camera (detect receipt)')}</button><div class="fl"><button id="rc1">📷 ${X('صورة عادية','Normal photo')}</button><button id="rc2">${X('من المعرض','From gallery')}</button></div><div id="rcS" class="mu" style="margin-top:10px"></div>`),g=s=>o.querySelector(s);
 const st=t=>g('#rcS').textContent=X('جارٍ قراءة الوصل… ','Reading the receipt… ')+t,dis=v=>['#rc0','#rc1','#rc2'].forEach(k=>g(k).disabled=v);
 const run=async blobs=>{dis(true);st('');try{const r=await readParts(blobs,st),P=parseReceipt(r.t);o.remove();review(P,blobs[0],r.by)}catch(err){g('#rcS').innerHTML=`<span class="er">${X('تعذّرت قراءة الوصل: ','Could not read the receipt: ')}${esc(err.message||err)}</span>`;dis(false)}};
 const got=async e=>{const f=e.target.files[0];if(!f)return;run([await shrinkB(f,2600)])};
 g('#rcF').onchange=got;g('#rcG').onchange=got;g('#rc1').onclick=()=>g('#rcF').click();g('#rc2').onclick=()=>g('#rcG').click();
 g('#rc0').onclick=()=>{o.style.display='none';liveScan((parts,err)=>{o.style.display='';if(err)return toast(err);if(parts&&parts.length)run(parts)})}}
/* ================= review after scanning ================= */
function review(P,blob,by){const cur=P.cur||(typeof DEFC==='function'?DEFC():'EUR'),used=new Set(),rows=P.items.map(it=>{const n=findName(it.ocr),ar=n&&isAr(n)?n:'',op=findOpen(n||it.ocr,it.ocr,used);if(op)used.add(op.id);return{...it,de:it.ocr,ar:op&&isAr(op.title)?op.title:ar,open:op?op.id:'',on:true}});
 const o=sheet(`<h2>🧾 ${esc(P.store||X('وصل','Receipt'))}</h2><div class="row" style="gap:6px"><input id="rvD" type="date" value="${esc(P.date)}" style="flex:1"><input id="rvT" type="time" value="${esc(P.time||'12:00')}" style="width:110px"></div>
 <div class="mu">${X('المتجر','Store')}</div><input id="rvS" value="${esc(P.store)}" placeholder="ALDI, dm, REWE…">
 <p class="mu" style="margin:6px 0 2px">${X('لكل مادة: الاسم الألماني · الاسم العربي (يُترجم تلقائياً ويمكن تعديله) · الكمية · السعر','Per item: German name · Arabic name (auto-translated, editable) · qty · price')}</p>
 <div id="rvL"></div><button id="rvAdd" style="width:100%;margin:6px 0">＋ ${X('إضافة سطر','Add line')}</button><div class="card" id="rvSum" style="padding:10px"></div>
 <label class="row" style="justify-content:flex-start;margin:6px 0"><input type="checkbox" id="rvPh" checked style="width:20px;height:20px;margin:0 0 0 8px;flex:none"><span class="mu">${X('حفظ صورة الوصل مع المشتريات','Keep the receipt photo with the purchases')}</span></label>
 <button class="p" id="rvSave" style="width:100%">${X('حفظ الفاتورة','Save invoice')}</button>
 <details style="margin-top:10px"><summary class="mu">${X('النص المقروء','Recognised text')} (${esc(by)})</summary><pre style="white-space:pre-wrap;font-size:11px;direction:ltr;text-align:left">${esc(P.raw)}</pre></details>`),g=s=>o.querySelector(s);
 const draw=()=>{g('#rvL').innerHTML=rows.length?rows.map((r,i)=>`<div class="card" style="padding:8px;margin-bottom:6px;${r.on?'':'opacity:.5'}"><div class="row" style="gap:6px;align-items:center"><input type="checkbox" data-on="${i}" ${r.on?'checked':''} style="width:22px;height:22px;margin:0;flex:none"><input data-de="${i}" value="${esc(r.de)}" dir="ltr" lang="de" placeholder="Deutsch" style="flex:1;margin:0;font-weight:700"><input data-q="${i}" value="${r.q}" inputmode="numeric" style="width:42px;margin:0;text-align:center"><input data-p="${i}" value="${f2(r.p)}" inputmode="decimal" style="width:74px;margin:0;text-align:center" dir="ltr"></div>
   <input data-ar="${i}" value="${esc(r.ar)}" dir="rtl" placeholder="${X('الاسم بالعربي','Arabic name')}${r.trying?' …':''}" style="margin:5px 0 0;font-size:13px;padding:7px">${r.open?`<div class="ok mu">✓ ${X('يطابق طلباً مفتوحاً','matches an open request')}</div>`:''}</div>`).join(''):`<p class="er">${X('لم يُتعرّف على مواد. أضف الأسطر يدوياً أو أعد التصوير بإضاءة أفضل.','No items recognised. Add lines manually or retake the photo with better light.')}</p>`;
  const Lr=g('#rvL');Lr.querySelectorAll('[data-on]').forEach(c=>c.onchange=()=>{rows[+c.dataset.on].on=c.checked;draw()});
  Lr.querySelectorAll('[data-de]').forEach(c=>c.oninput=()=>{rows[+c.dataset.de].de=c.value});Lr.querySelectorAll('[data-ar]').forEach(c=>c.oninput=()=>{const r=rows[+c.dataset.ar];r.ar=c.value;r.edited=1;r.trA=0});
  Lr.querySelectorAll('[data-q]').forEach(c=>c.oninput=()=>{rows[+c.dataset.q].q=Math.max(1,parseInt(c.value)||1)});
  Lr.querySelectorAll('[data-p]').forEach(c=>c.oninput=()=>{const v=pnum(fixNum(c.value.replace('.',',')));rows[+c.dataset.p].p=isNaN(v)?0:v;sum()});sum()};
 const sum=()=>{const s=rows.filter(r=>r.on).reduce((a,r)=>a+(+r.p||0),0),ok=!isNaN(P.total)&&Math.abs(s-P.total)<0.005;
  g('#rvSum').innerHTML=`<div class="row"><span class="mu">${X('مجموع المواد المحددة','Selected items total')}</span><b dir="ltr">${f2(s)} ${esc(cur)}</b></div>${isNaN(P.total)?'':`<div class="row"><span class="mu">${X('مجموع الوصل','Receipt total')}</span><b dir="ltr">${f2(P.total)} ${esc(cur)}</b></div><div class="${ok?'ok':'er'}" style="font-weight:700">${ok?'✓ '+X('مطابق','Matches'):'⚠ '+X('فرق ','Difference ')+f2(s-P.total)+' '+esc(cur)+' – '+X('راجع الأسعار أو الأسطر','check prices or lines')}</div>`}`};
 draw();g('#rvAdd').onclick=()=>{rows.push({ocr:'',de:'',ar:'',p:0,q:1,on:true,open:''});draw()};
 /* Arabic line: translate the German names that have no Arabic name yet */
 (async()=>{for(const r of rows){if(r.ar||!r.de||!document.body.contains(o))continue;const a=await trOne(r.de,'de','ar');if(a&&!r.edited&&!r.ar&&document.body.contains(o)){r.ar=a;r.trA=1;const inp=g(`[data-ar="${rows.indexOf(r)}"]`);if(inp&&!inp.value)inp.value=a}}})();
 g('#rvSave').onclick=async()=>{const Ls=rows.filter(r=>r.on&&(r.de.trim()||r.ar.trim()));if(!Ls.length)return toast(X('لا توجد مواد للحفظ','Nothing to save'));const bt=g('#rvSave');bt.disabled=true;bt.textContent='…';
  const store=g('#rvS').value.trim(),d=g('#rvD').value,t=g('#rvT').value||'12:00',at0=d?new Date(d+'T'+t).getTime():Date.now(),rid=uid();
  try{for(const r of Ls){if(r.ar.trim()&&!r.de.trim()){r.de=await trOne(r.ar,'ar','de');r.trD=1}}
   const ph=g('#rvPh').checked&&typeof upPhotos==='function'?await upPhotos([blob]):[],tot=Ls.reduce((a,r)=>a+(+r.p||0),0);o.remove();
   await mut(D2=>{D2.todos=D2.todos||[];Ls.forEach((r,i)=>{const at=at0+i,de=r.de.trim(),ar=r.ar.trim(),title=ar||de,y=r.open&&D2.todos.find(x=>x.id===r.open&&x.status!=='bought'),tr=r.trA||r.trD?1:0;
     if(y)Object.assign(y,{status:'bought',price:+r.p||0,pcur:cur,qty:r.q||y.qty||1,boughtBy:me,boughtAt:at,shop:store,rc:rid,de:de||y.de||'',title:ar||y.title,ph:[...(y.ph||[]),...ph],trA:tr});
     else D2.todos.push({id:uid(),title,de,qty:r.q||1,est:+r.p||0,cur,note:'',as:'',ph,cm:[],by:me,at,status:'bought',price:+r.p||0,pcur:cur,boughtBy:me,boughtAt:at,shop:store,rc:rid,trA:tr});
     if(!tr)learn(D2,de,ar)})},
    {k:'msg',a:[nm(me),`🧾 ${store||X('وصل','Receipt')}: ${Ls.length} ${X('مادة','items')} = ${f2(tot)} ${cur}`],to:typeof others==='function'?others():[]});
   shopF='done';render();toast(X(`تمت إضافة الفاتورة (${Ls.length} مادة) ✓`,`Invoice added (${Ls.length} items) ✓`))}catch(e){bt.disabled=false;bt.textContent=X('حفظ الفاتورة','Save invoice');toast(X('تعذّر الحفظ: ','Could not save: ')+e.message)}}}
/* ================= purchase history: every invoice on its own ================= */
/* invoice = one scanned receipt (rc) ; purchases without a receipt are one entry per purchase moment (same minute + same buyer) */
function invoices(){const G=new Map();(F&&F.todos||[]).forEach(t=>{if(t.status!=='bought')return;const k=t.rc?'r:'+t.rc:'m:'+(t.boughtBy||'')+':'+Math.floor((t.boughtAt||t.at||0)/6e4);if(!G.has(k))G.set(k,[]);G.get(k).push(t)});
 return[...G].map(([k,it])=>{it.sort((a,b)=>(a.boughtAt||0)-(b.boughtAt||0));const tot={};it.forEach(t=>{const c=t.pcur||t.cur||(typeof DEFC==='function'?DEFC():'');tot[c]=(tot[c]||0)+(+t.price||0)});
  return{k,rc:k[0]==='r',it,store:(it.find(t=>t.shop)||{}).shop||'',by:it[0].boughtBy,at:it[0].boughtAt||it[0].at,tot,ph:(it.find(t=>t.rc&&(t.ph||[]).length)||{ph:[]}).ph[0]}}).sort((a,b)=>b.at-a.at)}
const invTitle=v=>v.rc?(v.store||X('فاتورة','Invoice')):(v.store||X('شراء يدوي','Manual purchase'));
function histHtml2(){const q=typeof sq==='string'&&sq?norm(sq):'',by=typeof shopBy==='string'&&shopBy&&(F.members||[]).some(m=>m.email===shopBy)?shopBy:'';
 const V=invoices().filter(v=>(!by||v.it.some(t=>t.by===by||t.boughtBy===by))&&(!q||norm(invTitle(v)+' '+v.it.map(t=>t.title+' '+(t.de||'')).join(' ')).includes(q)));
 if(!V.length)return`<p class="mu">${X('لا توجد مشتريات بعد.','No purchases yet.')}</p>`;const M=new Map();V.forEach(v=>{const m=dkey(v.at).slice(0,7);if(!M.has(m))M.set(m,[]);M.get(m).push(v)});
 return`<p class="mu">${X('كل فاتورة تظهر منفصلة بمجموعها. اضغط على الفاتورة لعرض موادها أو تعديلها أو حذفها.','Every invoice is shown on its own with its total. Tap an invoice to see, edit or delete it.')}</p>`+[...M].map(([m,L2])=>{const tot={};L2.forEach(v=>Object.entries(v.tot).forEach(([c,x])=>tot[c]=(tot[c]||0)+x));
  return`<div class="invM"><div><b>${esc(mLab(m))}</b><span class="mu">${L2.length} ${X('فواتير','invoices')}</span></div><div style="text-align:end"><b class="ok" dir="ltr" translate="no">${esc(totTxt(tot))}</b></div></div>
  ${L2.map(v=>`<div class="invRow" role="button" tabindex="0" data-inv="${esc(v.k)}"><span class="invIc">${v.rc?'🧾':'🛒'}</span><div class="invMid"><b translate="no">${esc(invTitle(v))}</b><span class="mu">${esc(dLab(v.at))} · ${v.it.length} ${X('مادة','items')}${v.ph?' · 📷':''}${v.by&&v.by!==me&&typeof nm==='function'?' · <span translate="no">'+esc(nm(v.by))+'</span>':''}</span></div><b class="invTot" dir="ltr" translate="no">${esc(totTxt(v.tot))}</b></div>`).join('')}`}).join('')}
function invSheet(k){const v=invoices().find(x=>x.k===k);if(!v)return;const can=(typeof adm==='function'&&adm())||v.it.every(t=>t.boughtBy===me||t.by===me);
 const o=sheet(`<div class="row"><div><h2 translate="no" style="margin:0">${v.rc?'🧾':'🛒'} ${esc(invTitle(v))}</h2><span class="mu">${esc(dLab(v.at))}</span></div>${v.ph?`<button id="ivPh">📷</button>`:''}</div>
 <div class="card" style="padding:6px 10px;margin-top:8px">${v.it.map(t=>`<div class="row doc invIt" data-it2="${esc(t.id)}">${nameLines(t)}<b dir="ltr" translate="no" class="invP">${(t.qty||1)>1?t.qty+' × ':''}${f2(+t.price||0)}</b></div>`).join('')}
 <div class="row" style="padding-top:8px"><b>${X('المجموع','Total')}</b><b class="ok" dir="ltr">${esc(totTxt(v.tot))}</b></div></div><div id="ivTr" class="mu"></div>
 <div class="fl"><button id="ivSh">↗ ${X('مشاركة','Share')}</button>${can?`<button id="ivEd">✎ ${X('تعديل الفاتورة','Edit invoice')}</button><button class="e" id="ivDel">🗑 ${X('حذف الفاتورة','Delete invoice')}</button>`:''}</div><button class="p" id="ivX" style="width:100%;margin-top:8px">${X('إغلاق','Close')}</button>`),g=s=>o.querySelector(s);
 g('#ivX').onclick=()=>o.remove();const pb=g('#ivPh');if(pb)pb.onclick=()=>{if(typeof viewPhoto==='function')viewPhoto(v.ph)};
 g('#ivSh').onclick=async()=>{const txt=`${v.rc?'🧾':'🛒'} ${invTitle(v)} – ${dLab(v.at)}\n`+v.it.map(t=>`• ${deOf(t)||arOf(t)}${deOf(t)&&arOf(t)?' / '+arOf(t):''}${(t.qty||1)>1?' × '+t.qty:''}: ${f2(+t.price||0)} ${t.pcur||t.cur||''}`).join('\n')+`\n${X('المجموع','Total')}: ${totTxt(v.tot)}`;if(navigator.share){try{await navigator.share({text:txt})}catch(_){}}else window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank')};
 const del=g('#ivDel');if(del)del.onclick=()=>{if(!confirm(X(`حذف هذه الفاتورة فقط (${invTitle(v)} – ${v.it.length} مادة – ${totTxt(v.tot)})؟`,`Delete only this invoice (${invTitle(v)} – ${v.it.length} items – ${totTxt(v.tot)})?`)))return;const ids=new Set(v.it.map(t=>t.id));o.remove();mut(D2=>{D2.todos=(D2.todos||[]).filter(t=>!ids.has(t.id))}).then(ok=>ok&&toast(X('حُذفت الفاتورة','Invoice deleted')))};
 const ed=g('#ivEd');if(ed)ed.onclick=()=>{o.remove();invEdit(v)};
 o.querySelectorAll('[data-it2]').forEach(el=>el.onclick=()=>{if(!can)return;const t=v.it.find(x=>x.id===el.dataset.it2);o.remove();itemEdit(t,v.k)});
 /* add the missing language line once, then refresh */
 if(v.it.some(t=>!arOf(t)&&deOf(t)||arOf(t)&&!deOf(t))){g('#ivTr').textContent=X('جارٍ إضافة سطر اللغة الثانية…','Adding the second-language line…');fillLang(v.it).then(ch=>{if(!document.body.contains(o))return;if(ch){o.remove();invSheet(k)}else g('#ivTr').textContent=''}).catch(()=>{g('#ivTr').textContent=''})}}
function invEdit(v){const o=sheet(`<h2>✎ ${X('تعديل الفاتورة','Edit invoice')}</h2><div class="mu">${X('المتجر','Store')}</div><input id="ieS" value="${esc(v.store)}">
 <div class="row" style="gap:6px"><input id="ieD" type="date" value="${dkey(v.at)}" style="flex:1"><input id="ieT" type="time" value="${new Date(v.at).toTimeString().slice(0,5)}" style="width:110px"></div>
 <div id="ieL">${v.it.map(t=>`<div class="card" style="padding:8px;margin:6px 0" data-r="${esc(t.id)}"><div class="row" style="gap:6px"><input data-de value="${esc(deOf(t))}" dir="ltr" lang="de" placeholder="Deutsch" style="flex:1;margin:0;font-weight:700"><input data-q value="${t.qty||1}" inputmode="numeric" style="width:42px;margin:0;text-align:center"><input data-p value="${f2(+t.price||0)}" inputmode="decimal" dir="ltr" style="width:74px;margin:0;text-align:center"><button data-x class="e" style="padding:6px 9px">✕</button></div><input data-ar value="${esc(arOf(t))}" dir="rtl" placeholder="${X('الاسم بالعربي','Arabic name')}" style="margin:5px 0 0;font-size:13px;padding:7px"></div>`).join('')}</div>
 <div class="card" id="ieSum" style="padding:10px"></div><button class="p" id="ieSave" style="width:100%">${X('حفظ التعديل','Save changes')}</button><button id="ieBack" style="width:100%;margin-top:8px">${X('رجوع','Back')}</button>`),g=s=>o.querySelector(s),rm=new Set();
 const sum=()=>{const tot={};o.querySelectorAll('[data-r]').forEach(r=>{if(rm.has(r.dataset.r))return;const t=v.it.find(x=>x.id===r.dataset.r),c=t.pcur||t.cur||'',p=pnum(fixNum(r.querySelector('[data-p]').value.replace('.',',')));tot[c]=(tot[c]||0)+(isNaN(p)?0:p)});g('#ieSum').innerHTML=`<div class="row"><b>${X('المجموع الجديد','New total')}</b><b dir="ltr">${esc(totTxt(tot))}</b></div>`};
 o.querySelectorAll('[data-p]').forEach(i=>i.oninput=sum);o.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{const r=b.closest('[data-r]');rm.add(r.dataset.r);r.style.display='none';sum()});sum();
 g('#ieBack').onclick=()=>{o.remove();invSheet(v.k)};
 g('#ieSave').onclick=()=>{const st=g('#ieS').value.trim(),d=g('#ieD').value,tm=g('#ieT').value||'12:00',at0=d?new Date(d+'T'+tm).getTime():v.at,ch={};let bad=false;
  o.querySelectorAll('[data-r]').forEach(r=>{if(rm.has(r.dataset.r))return;const de=r.querySelector('[data-de]').value.trim(),ar=r.querySelector('[data-ar]').value.trim(),p=pnum(fixNum(r.querySelector('[data-p]').value.replace('.',',')));if(isNaN(p)||(!de&&!ar))bad=true;ch[r.dataset.r]={de,ar,p,q:Math.max(1,parseInt(r.querySelector('[data-q]').value)||1)}});
  if(bad)return toast(X('أكمل الأسماء والأسعار','Complete names and prices'));o.remove();let nk=v.k;
  mut(D2=>{const ids=v.it.map(t=>t.id);D2.todos=(D2.todos||[]).filter(t=>!rm.has(t.id));ids.filter(id=>!rm.has(id)).forEach((id,i)=>{const y=D2.todos.find(t=>t.id===id),c=ch[id];if(!y||!c)return;
    if(c.p!==+y.price)(y.hist=y.hist||[]).push({at:Date.now(),by:me,f:'act',o:+y.price||0,oc:y.pcur||y.cur,n:c.p,nc:y.pcur||y.cur});const ar0=arOf(y);Object.assign(y,{de:c.de,title:c.ar||c.de,price:c.p,qty:c.q,shop:st,boughtAt:at0+i});if(c.ar!==ar0)y.trA=0;learn(D2,c.de,c.ar)})}).then(ok=>{if(!ok)return;toast(X('تم حفظ الفاتورة','Invoice saved'));const keep=v.it.find(t=>!rm.has(t.id)),nv=keep&&invoices().find(x=>x.it.some(z=>z.id===keep.id));if(nv)invSheet(nv.k)})}}
function itemEdit(t,k){const o=sheet(`<h2>${X('تعديل المادة','Edit item')}</h2><div class="mu">${X('الاسم بالألمانية','German name')}</div><input id="itDe" dir="ltr" lang="de" value="${esc(deOf(t))}">
 <div class="mu">${X('الاسم بالعربية','Arabic name')}</div><input id="itAr" dir="rtl" value="${esc(arOf(t))}">
 <div class="row" style="gap:6px"><input id="itQ" inputmode="numeric" value="${t.qty||1}" style="width:70px;text-align:center"><input id="itP" inputmode="decimal" dir="ltr" value="${f2(+t.price||0)}" style="text-align:center"></div>
 <p class="mu">${X('يُحفظ الاسمان في قائمة الأسعار ويُستخدمان تلقائياً في الفواتير القادمة.','Both names are saved in the price list and used automatically on future invoices.')}</p><button class="p" id="itS" style="width:100%">${X('حفظ','Save')}</button><button id="itB" style="width:100%;margin-top:8px">${X('رجوع','Back')}</button>`),g=s=>o.querySelector(s);
 g('#itB').onclick=()=>{o.remove();invSheet(k)};
 g('#itS').onclick=async()=>{const de=g('#itDe').value.trim(),ar=g('#itAr').value.trim(),p=pnum(fixNum(g('#itP').value.replace('.',','))),q=Math.max(1,parseInt(g('#itQ').value)||1);if(!de&&!ar)return toast(X('اكتب الاسم','Enter the name'));if(isNaN(p))return toast(X('السعر غير صحيح','Invalid price'));o.remove();
  await mut(D2=>{const y=(D2.todos||[]).find(x=>x.id===t.id);if(!y)return;if(p!==+y.price)(y.hist=y.hist||[]).push({at:Date.now(),by:me,f:'act',o:+y.price||0,oc:y.pcur||y.cur,n:p,nc:y.pcur||y.cur});Object.assign(y,{de,title:ar||de,price:p,qty:q,trA:0});learn(D2,de,ar)});invSheet(k)}}
window.afsScanReceipt=scanReceipt;
/* ================= hook into the shopping tab (after shop-plus.js) ================= */
try{const _todo=todo;todo=function(){let h;
  /* purchase history: render the original view without bought items (keeps header + totals), then put the invoice list where the day tiles were */
  if(typeof shopF!=='undefined'&&shopF==='done'&&F&&(F.todos||[]).some(t=>t.status==='bought')){const full=_todo.apply(this,arguments),T0=F.todos;let part;try{F.todos=T0.filter(t=>t.status!=='bought');part=_todo.apply(this,arguments)}finally{F.todos=T0}
   const k='<div class="fl"',i1=full.indexOf(k),i2=part.indexOf(k);h=i1>0&&i2>0?full.slice(0,i1)+part.slice(i2):part;
   const noP=['لا توجد مشتريات بعد.','No purchases yet.',typeof LT==='function'?LT('لا توجد مشتريات بعد.','No purchases yet.'):''].filter(Boolean).map(x=>'<p class="mu">'+x+'</p>').find(x=>h.includes(x));
   h=noP?h.replace(noP,histHtml2()):h+histHtml2()}else h=_todo.apply(this,arguments);
  if(typeof h!=='string'||h.includes('id="rcpt"'))return h;const b=`<button id="rcpt">🧾 ${X('مسح وصل','Scan receipt')}</button>`;
  return h.includes('<button id="ntl">')?h.replace('<button id="ntl">',b+'<button id="ntl">'):h.replace(/(<button[^>]*id="nt"[^>]*>[^<]*<\/button>)/,'$1'+b)}}catch(_){}
try{const _bt=bindTodo;bindTodo=function(){const r=_bt.apply(this,arguments);const b=document.getElementById('rcpt');if(b)b.onclick=scanReceipt;
  document.querySelectorAll('[data-inv]').forEach(x=>{const op=()=>invSheet(x.dataset.inv);x.onclick=op;x.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();op()}}});return r}}catch(_){}
try{if(typeof EN==='object'){EN['مسح وصل']='Scan receipt'}}catch(_){}
if(!document.getElementById('rcCss2')){const st=document.createElement('style');st.id='rcCss2';st.textContent=`
.invM{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:14px 0 6px;padding:8px 2px;border-bottom:2px solid var(--pr)}.invM>div{display:flex;flex-direction:column;gap:2px}.invM b{font-size:15px}.invRep{padding:4px 10px;font-size:12px;margin-top:4px}
.invRow{display:flex;align-items:center;gap:12px;background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:11px 12px;margin-bottom:7px;cursor:pointer}.invRow:active{transform:scale(.99)}
.invIc{font-size:24px;flex:none}.invMid{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.invMid b{font-size:15px;color:var(--pr);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.invTot{font-size:16px;white-space:nowrap;color:var(--ok)}
.invIt{padding:8px 0;border-bottom:1px dashed var(--bd);align-items:flex-start;gap:12px}.invP{white-space:nowrap}.nm2{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.nm2 b{text-align:start;unicode-bidi:plaintext}.nm2 span{font-size:13px;color:var(--mu);unicode-bidi:plaintext;text-align:start}.nm2 i{font-style:normal;font-size:11px;opacity:.6}
.rcCam{position:fixed;inset:0;z-index:80;background:#000}.rcCam video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.rcBox{position:fixed;border:3px dashed #ffffffaa;border-radius:10px;box-shadow:0 0 0 9999px #0007;transition:all .15s;pointer-events:none}.rcBox.ok{border:3px solid #2ecc71}.rcBox.flash{background:#ffffff55}
.rcTop{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;color:#fff;background:linear-gradient(#000a,#0000)}.rcTop span{flex:1;font-weight:700}.rcTop #ccN{flex:none}.rcTop button{background:#fff3;color:#fff;border:0}
.rcBot{position:absolute;bottom:0;left:0;right:0;display:flex;align-items:center;gap:8px;padding:12px 12px calc(14px + env(safe-area-inset-bottom));background:linear-gradient(#0000,#000c);color:#fff}.rcBot label{display:flex;align-items:center;gap:5px;font-size:12.5px;flex:none}.rcBot label input{width:18px;height:18px;margin:0}.rcBot button{flex:1;border:0;font-weight:700}.rcBot button:disabled{opacity:.45}
.rcHint{position:absolute;bottom:calc(70px + env(safe-area-inset-bottom));left:12px;right:12px;margin:0;color:#fffc;font-size:12px;text-align:center}`;document.head.appendChild(st)}
})();
