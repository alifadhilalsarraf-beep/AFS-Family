/* AFS Family v54 – Receipt scanner add-on (receipt-plus.js)
   Shopping → «🧾 مسح وصل»: photo of a German supermarket receipt (ALDI, Lidl, REWE, EDEKA, dm, Rossmann, Netto,
   Penny, Kaufland …) → OCR → items, quantities, prices, date and total → review → saved as bought items.
   OCR: Google Drive's own OCR (same Google sign-in, nothing to install); fallback: Tesseract.js (German) in the browser.
   Learns: when you rename an item (e.g. «صدر دجاج» for «Hähn. Brustf. XXL») it is remembered in the price list,
   so the next receipt from any branch maps it automatically. Open shopping requests with the same item are marked bought. */
(()=>{'use strict';if(window.__afsRcpt)return;window.__afsRcpt=1;
try{document.querySelector('meta[name=app-version]').setAttribute('content','v54')}catch(_){}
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
function scanReceipt(){const o=sheet(`<h2>🧾 ${X('مسح وصل الشراء','Scan a receipt')}</h2><p class="mu">${X('صوّر الوصل كاملاً ومستقيماً وبإضاءة جيدة. يقرأ التطبيق المواد والأسعار والتاريخ تلقائياً، ثم تراجعها قبل الحفظ.','Photograph the whole receipt, straight and well lit. Items, prices and date are read automatically; you review them before saving.')}</p>
 <input id="rcF" type="file" accept="image/*" capture="environment" hidden><input id="rcG" type="file" accept="image/*" hidden><div class="fl"><button class="p" id="rc1">📷 ${X('الكاميرا','Camera')}</button><button id="rc2">${X('من المعرض','From gallery')}</button></div><div id="rcS" class="mu" style="margin-top:10px"></div>`),g=s=>o.querySelector(s);
 const got=async e=>{const f=e.target.files[0];if(!f)return;g('#rc1').disabled=g('#rc2').disabled=true;const st=t=>g('#rcS').textContent=X('جارٍ قراءة الوصل… ','Reading the receipt… ')+t;st('');
  try{const blob=await shrinkB(f,2600),r=await window.afsOcr(blob,st),P=parseReceipt(r.t);o.remove();review(P,blob,r.by)}catch(err){g('#rcS').innerHTML=`<span class="er">${X('تعذّرت قراءة الوصل: ','Could not read the receipt: ')}${esc(err.message||err)}</span>`;g('#rc1').disabled=g('#rc2').disabled=false}};
 g('#rcF').onchange=got;g('#rcG').onchange=got;g('#rc1').onclick=()=>g('#rcF').click();g('#rc2').onclick=()=>g('#rcG').click()}
function review(P,blob,by){const cur=P.cur||(typeof DEFC==='function'?DEFC():'EUR'),used=new Set(),rows=P.items.map(it=>{const t=findName(it.ocr)||it.ocr,op=findOpen(t,it.ocr,used);if(op)used.add(op.id);return{...it,title:op?op.title:t,open:op?op.id:'',on:true}});
 const o=sheet(`<h2>🧾 ${esc(P.store||X('وصل','Receipt'))}</h2><div class="row" style="gap:6px"><input id="rvD" type="date" value="${esc(P.date)}" style="flex:1"><input id="rvT" type="time" value="${esc(P.time||'12:00')}" style="width:110px"></div>
 <div class="mu">${X('المتجر','Store')}</div><input id="rvS" value="${esc(P.store)}" placeholder="ALDI, dm, REWE…">
 <div id="rvL"></div><button id="rvAdd" style="width:100%;margin:6px 0">＋ ${X('إضافة سطر','Add line')}</button><div class="card" id="rvSum" style="padding:10px"></div>
 <label class="row" style="justify-content:flex-start;margin:6px 0"><input type="checkbox" id="rvPh" checked style="width:20px;height:20px;margin:0 0 0 8px;flex:none"><span class="mu">${X('حفظ صورة الوصل مع المشتريات','Keep the receipt photo with the purchases')}</span></label>
 <button class="p" id="rvSave" style="width:100%">${X('حفظ المشتريات','Save purchases')}</button>
 <details style="margin-top:10px"><summary class="mu">${X('النص المقروء','Recognised text')} (${esc(by)})</summary><pre style="white-space:pre-wrap;font-size:11px;direction:ltr;text-align:left">${esc(P.raw)}</pre></details>`),g=s=>o.querySelector(s);
 const draw=()=>{g('#rvL').innerHTML=rows.length?rows.map((r,i)=>`<div class="card" style="padding:8px;margin-bottom:6px;${r.on?'':'opacity:.5'}"><div class="row" style="gap:6px;align-items:center"><input type="checkbox" data-on="${i}" ${r.on?'checked':''} style="width:22px;height:22px;margin:0;flex:none"><input data-t="${i}" value="${esc(r.title)}" style="flex:1;margin:0"><input data-q="${i}" value="${r.q}" inputmode="numeric" style="width:44px;margin:0;text-align:center"><input data-p="${i}" value="${f2(r.p)}" inputmode="decimal" style="width:78px;margin:0;text-align:center" dir="ltr"></div>
   <div class="mu" dir="ltr" style="text-align:left;margin-top:3px">${esc(r.ocr||'—')}${r.open?` <span class="ok">· ✓ ${X('يطابق طلباً مفتوحاً','matches an open request')}</span>`:''}</div></div>`).join(''):`<p class="er">${X('لم يُتعرّف على مواد. أضف الأسطر يدوياً أو أعد التصوير بإضاءة أفضل.','No items recognised. Add lines manually or retake the photo with better light.')}</p>`;
  g('#rvL').querySelectorAll('[data-on]').forEach(c=>c.onchange=()=>{rows[+c.dataset.on].on=c.checked;draw()});
  g('#rvL').querySelectorAll('[data-t]').forEach(c=>c.oninput=()=>{rows[+c.dataset.t].title=c.value});
  g('#rvL').querySelectorAll('[data-q]').forEach(c=>c.oninput=()=>{rows[+c.dataset.q].q=Math.max(1,parseInt(c.value)||1)});
  g('#rvL').querySelectorAll('[data-p]').forEach(c=>c.oninput=()=>{const v=pnum(fixNum(c.value.replace('.',',')));rows[+c.dataset.p].p=isNaN(v)?0:v;sum()});sum()};
 const sum=()=>{const s=rows.filter(r=>r.on).reduce((a,r)=>a+(+r.p||0),0),ok=!isNaN(P.total)&&Math.abs(s-P.total)<0.005;
  g('#rvSum').innerHTML=`<div class="row"><span class="mu">${X('مجموع المواد المحددة','Selected items total')}</span><b dir="ltr">${f2(s)} ${esc(cur)}</b></div>${isNaN(P.total)?'':`<div class="row"><span class="mu">${X('مجموع الوصل','Receipt total')}</span><b dir="ltr">${f2(P.total)} ${esc(cur)}</b></div><div class="${ok?'ok':'er'}" style="font-weight:700">${ok?'✓ '+X('مطابق','Matches'):'⚠ '+X('فرق ','Difference ')+f2(s-P.total)+' '+esc(cur)+' – '+X('راجع الأسعار أو الأسطر','check prices or lines')}</div>`}`};
 draw();g('#rvAdd').onclick=()=>{rows.push({ocr:'',title:'',p:0,q:1,on:true,open:''});draw()};
 g('#rvSave').onclick=async()=>{const L=rows.filter(r=>r.on&&r.title.trim());if(!L.length)return toast(X('لا توجد مواد للحفظ','Nothing to save'));const bt=g('#rvSave');bt.disabled=true;bt.textContent='…';
  const store=g('#rvS').value.trim(),d=g('#rvD').value,t=g('#rvT').value||'12:00',at0=d?new Date(d+'T'+t).getTime():Date.now(),rid=uid();
  try{const ph=g('#rvPh').checked&&typeof upPhotos==='function'?await upPhotos([blob]):[],tot=L.reduce((a,r)=>a+(+r.p||0),0);o.remove();
   await mut(D2=>{D2.todos=D2.todos||[];D2.cat=D2.cat||[];L.forEach((r,i)=>{const at=at0+i,title=r.title.trim(),ocr=(r.ocr||'').trim(),y=r.open&&D2.todos.find(x=>x.id===r.open&&x.status!=='bought');
     if(y)Object.assign(y,{status:'bought',price:+r.p||0,pcur:cur,boughtBy:me,boughtAt:at,shop:store,rc:rid,de:y.de||ocr,ph:[...(y.ph||[]),...ph]});
     else D2.todos.push({id:uid(),title,de:ocr&&norm(ocr)!==norm(title)?ocr:'',qty:r.q||1,est:+r.p||0,cur,note:'',as:'',ph,cm:[],by:me,at,status:'bought',price:+r.p||0,pcur:cur,boughtBy:me,boughtAt:at,shop:store,rc:rid});
     if(ocr&&norm(ocr)!==norm(title)){let c=D2.cat.find(x=>norm(x.n)===norm(title));if(!c){c={id:uid(),n:title};D2.cat.push(c)}c.de=ocr;c.hide=false}})},
    {k:'msg',a:[nm(me),`🧾 ${store||X('وصل','Receipt')}: ${L.length} ${X('مادة','items')} = ${f2(tot)} ${cur}`],to:typeof others==='function'?others():[]});
   shopF='done';render();toast(X(`تمت إضافة ${L.length} مادة من الوصل ✓`,`${L.length} items added from the receipt ✓`))}catch(e){bt.disabled=false;bt.textContent=X('حفظ المشتريات','Save purchases');toast(X('تعذّر الحفظ: ','Could not save: ')+e.message)}}}
window.afsScanReceipt=scanReceipt;
/* ---------- hook into the shopping tab (after shop-plus.js) ---------- */
try{const _todo=todo;todo=function(){let h=_todo.apply(this,arguments);if(typeof h!=='string'||h.includes('id="rcpt"'))return h;const b=`<button id="rcpt">🧾 ${X('مسح وصل','Scan receipt')}</button>`;
  return h.includes('<button id="ntl">')?h.replace('<button id="ntl">',b+'<button id="ntl">'):h.includes('id="nt"')?h.replace(/(<button[^>]*id="nt"[^>]*>[^<]*<\/button>)/,'$1'+b):h}}catch(_){}
try{const _bt=bindTodo;bindTodo=function(){const r=_bt.apply(this,arguments);const b=document.getElementById('rcpt');if(b)b.onclick=scanReceipt;return r}}catch(_){}
try{if(typeof EN==='object'){EN['مسح وصل']='Scan receipt'}}catch(_){}
})();
