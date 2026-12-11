/* AFS Family v42 – Shopping add-on
   v41: safe saving (no lost price edits), purchase history tiles, monthly PDF report
   1) price parsing: 3.4 / 3,4 / ٣٫٤ → 3.4  (25,000 and 1.250.000 → thousands)
   2) purchases grouped per day with day totals
   3) permanent price list (auto from purchases + price edits), pick items when adding requests
   4) German name for every item
   5) default currency from location (Germany → EUR, Iraq → IQD), changeable
   6) Restart & update button in Settings
   Loaded after the main script; overrides only shopping/settings functions. Data stays compatible
   (new optional fields: todo.de, AM_Shopping.json → cat). */
if(!window.__afsShopPlus){window.__afsShopPlus=1;
SEC.shop.includes('cat')||SEC.shop.push('cat');
try{document.querySelector('meta[name=app-version]').setAttribute('content','v42')}catch(_){}


/* ---------- v41: safe saving ---------- */
let _saveQ=Promise.resolve(),_lock=0,_allow=0,_inflight=null;const _famLoad0=famLoad,_mut0=mut;
famLoad=function(){if(_lock&&!_allow)return Promise.resolve();if(_allow)_allow--;const p=_famLoad0.apply(this,arguments);_inflight=p.then(()=>{},()=>{});return p};
mut=function(...a){const run=async()=>{_lock++;try{if(_inflight)await _inflight;_allow=1;const ok=await _mut0.apply(this,a);_allow=0;if(ok===false){try{await _famLoad0()}catch(_){}render()}return ok}finally{_allow=0;_lock--}};const r=_saveQ.then(run,run);_saveQ=r.then(()=>{},()=>{});return r};
window.afsSaving=()=>_lock>0;

/* ---------- numbers ---------- */
const num=v=>{let x=String(v??'').trim().replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g,'.').replace(/[٬،]/g,',').replace(/[^\d.,-]/g,'');
 if(!x||x==='-')return NaN;const c=x.lastIndexOf(','),d=x.lastIndexOf('.');
 if(c>=0&&d>=0){const dec=c>d?',':'.',th=dec===','?'.':',';x=x.split(th).join('').replace(dec,'.')}
 else if(c>=0)x=/^-?\d{1,3}(,\d{3})+$/.test(x)?x.replace(/,/g,''):x.replace(/,/g,'.');
 else if((x.match(/\./g)||[]).length>1)x=/^-?\d{1,3}(\.\d{3})+$/.test(x)?x.replace(/\./g,''):x;
 const n=+x;return isFinite(n)?Math.round(n*100)/100:NaN};
window.afsNum=num;
const calcDiff2=(est,ec,act,ac)=>{const e=num(est),a=num(act);return e>0&&!isNaN(a)&&ec===ac?{d:a-e,c:ac,p:(a-e)/e*100}:null};

/* ---------- currency by location (per device) ---------- */
const C2CUR={DE:'EUR',AT:'EUR',NL:'EUR',BE:'EUR',FR:'EUR',IT:'EUR',ES:'EUR',LU:'EUR',FI:'EUR',IE:'EUR',PT:'EUR',GR:'EUR',IQ:'IQD',US:'USD',GB:'GBP',TR:'TRY',AE:'AED',JO:'JOD',CH:'CHF'};
const TZC={'Europe/Berlin':'DE','Europe/Busingen':'DE','Asia/Baghdad':'IQ','Europe/Vienna':'AT','Europe/Amsterdam':'NL','Europe/London':'GB','Europe/Istanbul':'TR','Asia/Dubai':'AE','Asia/Amman':'JO','Europe/Zurich':'CH'};
const cName=c=>({DE:LT('ألمانيا','Germany'),IQ:LT('العراق','Iraq'),AT:LT('النمسا','Austria'),NL:LT('هولندا','Netherlands'),GB:LT('بريطانيا','UK'),TR:LT('تركيا','Türkiye'),AE:LT('الإمارات','UAE'),JO:LT('الأردن','Jordan'),US:LT('أمريكا','USA'),CH:LT('سويسرا','Switzerland')})[c]||c||'—';
const locCountry=()=>{try{const s=JSON.parse(localStorage.afsLoc||'null');if(s&&s.c&&Date.now()-s.at<12*36e5)return{c:s.c,src:'gps'}}catch(_){}let z='';try{z=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(_){}return{c:TZC[z]||(z.startsWith('Europe/')?'EU':''),src:'tz'}};
const curMode=()=>localStorage.afsCurMode||'auto';
const locCur=()=>{if(curMode()==='manual'&&localStorage.afsCurManual)return localStorage.afsCurManual;const c=locCountry().c;return C2CUR[c]||(c==='EU'?'EUR':DEFC())};
const detectLoc=()=>new Promise(res=>{if(!navigator.geolocation)return res(null);navigator.geolocation.getCurrentPosition(async p=>{try{const r=await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${p.coords.latitude}&longitude=${p.coords.longitude}&localityLanguage=en`);const j=await r.json();if(j&&j.countryCode){localStorage.afsLoc=JSON.stringify({c:j.countryCode.toUpperCase(),at:Date.now()});return res(j.countryCode)}}catch(_){}res(null)},()=>res(null),{timeout:12000,maximumAge:30*6e4})});
let lastLoc=0;const autoLoc=async()=>{if(curMode()!=='auto'||Date.now()-lastLoc<36e5)return;lastLoc=Date.now();try{const p=await navigator.permissions.query({name:'geolocation'});if(p.state!=='granted')return}catch(_){return}const before=locCur();await detectLoc();if(locCur()!==before&&(tab==='todo'||tab==='set')&&!document.querySelector('.ov'))render()};
addEventListener('load',()=>setTimeout(autoLoc,1500));document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoLoc()});
const curSel2=(id,v)=>`<select id="${id}" style="width:auto;min-width:90px">${[...new Set([...CUR(),v].filter(Boolean))].map(c=>`<option ${c===v?'selected':''}>${c}</option>`).join('')}</select>`;
const ensureOpt=(s,c)=>{if(c&&![...s.options].some(o=>o.value===c))s.add(new Option(c,c))};

/* ---------- dates ---------- */
const pad2=n=>String(n).padStart(2,'0'),dkey=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate())};
const loc=()=>L.lang==='en'?'en-GB':'ar-IQ-u-nu-latn';
const dlabel=k=>{const s=new Date(k+'T12:00').toLocaleDateString(loc(),{weekday:'long',day:'numeric',month:'long',year:'numeric'});return k===dkey(Date.now())?LT('اليوم','Today')+' · '+s:k===dkey(Date.now()-864e5)?LT('أمس','Yesterday')+' · '+s:s};
const dshort=t=>new Date(t).toLocaleDateString(loc(),{day:'numeric',month:'short',year:'numeric'}),hhmm=t=>new Date(t).toLocaleTimeString(loc(),{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const sumBy=T=>{const o={};T.forEach(t=>{const c=t.pcur||tcur(t);o[c]=(o[c]||0)+(+t.price||0)});return o};

/* ---------- v41: purchase history (tiles per day) + monthly report ---------- */
const mkey=k=>k.slice(0,7),mlabel=m=>new Date(m+'-15T12:00').toLocaleDateString(loc(),{month:'long',year:'numeric'});
const wday=k=>new Date(k+'T12:00').toLocaleDateString(loc(),{weekday:'long'}),dnum=k=>new Date(k+'T12:00').toLocaleDateString(loc(),{day:'numeric',month:'short'});
const boughtList=()=>{const by=shopBy&&(F.members||[]).some(m=>m.email===shopBy)?shopBy:'';return(F.todos||[]).filter(t=>t.status==='bought'&&(!by||t.by===by))};
const groupDays=T=>{const G=new Map();T.slice().sort((a,b)=>(b.boughtAt||b.at||0)-(a.boughtAt||a.at||0)).forEach(t=>{const k=dkey(t.boughtAt||t.at);if(!G.has(k))G.set(k,[]);G.get(k).push(t)});return G};
const fsl=o=>Object.entries(o).filter(([,v])=>v).map(([c,v])=>`<div translate="no">${money(Math.round(v*100)/100)} ${esc(c)}</div>`).join('')||'<div>0</div>';
const histHtml=T=>{const G=groupDays(T),M=new Map(),td=dkey(Date.now());[...G].forEach(([k,it])=>{const m=mkey(k);if(!M.has(m))M.set(m,[]);M.get(m).push([k,it])});
 if(!M.size)return`<p class="mu">${LT('لا توجد مشتريات بعد.','No purchases yet.')}</p>`;
 return`<p class="mu">${LT('اضغط على أي يوم لعرض مشترياته وتعديل أسعارها.','Tap a day to see its purchases and edit prices.')}</p>`+[...M].map(([m,days])=>{const all=days.flatMap(x=>x[1]);
 return`<div class="card" style="padding:10px 12px;margin-bottom:8px"><div class="row" style="align-items:flex-start"><div><b>${esc(mlabel(m))}</b><div class="mu">${LT(`${days.length} يوم شراء · ${all.length} مادة`,`${days.length} shopping days · ${all.length} items`)}</div></div><div style="text-align:end"><b class="ok">${fsl(sumBy(all))}</b></div></div><button data-rep="${m}" style="width:100%;margin-top:8px">📄 ${LT('التقرير الشهري (PDF)','Monthly report (PDF)')}</button></div>
 <div class="dtiles">${days.map(([k,it])=>`<button type="button" class="dtile${k===td?' td':''}" data-day="${k}"><span class="dw">${esc(wday(k))}</span><span class="dd">${esc(dnum(k))}</span><span class="dt">${fsl(sumBy(it))}</span><span class="dc">${LT(`${it.length} مادة`,`${it.length} items`)}</span></button>`).join('')}</div>`}).join('')};
const daySheet=k=>{const it=boughtList().filter(t=>dkey(t.boughtAt||t.at)===k&&(!sq||norm(t.title+' '+(t.de||'')+' '+(t.note||'')).includes(norm(sq))));if(!it.length)return;
 const o=sheet(dayCard(k,it.sort((a,b)=>(b.boughtAt||0)-(a.boughtAt||0)))+`<button class="p" id="dclose" style="width:100%">${LT('إغلاق','Close')}</button>`);
 o.querySelectorAll('[data-pr]').forEach(b=>b.onclick=e=>{e.stopPropagation();o.remove();priceSheet(b.dataset.pr)});
 o.querySelectorAll('[data-it]').forEach(c=>c.onclick=e=>{if(e.target.closest('button'))return;o.remove();itemSheet(c.dataset.it)});
 o.querySelectorAll('[data-dsh]').forEach(b=>b.onclick=async e=>{e.stopPropagation();const txt=dayText(k,it);if(navigator.share){try{await navigator.share({text:txt})}catch(_){}}else window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank')});
 o.querySelector('#dclose').onclick=()=>o.remove()};
if(!document.getElementById('afsV41css')){const st=document.createElement('style');st.id='afsV41css';st.textContent=`
.dtiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin:0 0 14px}
.dtile{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:start;padding:10px 12px;border-radius:14px;background:var(--card);border:1px solid var(--bd);min-height:96px}
.dtile.td{border:2px solid var(--pr)}.dtile .dw{font-weight:800;color:var(--pr);font-size:14px}.dtile .dd{font-size:12.5px;color:var(--mu)}
.dtile .dt{font-weight:800;font-size:15px;margin-top:auto;color:var(--ok)}.dtile .dc{font-size:11.5px;color:var(--mu)}
#afsRep,#tsRep{position:fixed;inset:0;z-index:70;background:#fff;color:#111;overflow:auto;-webkit-overflow-scrolling:touch;font:14px Tajawal,system-ui,sans-serif}
#afsRep .rbar,#tsRep .rbar{position:sticky;top:0;display:flex;gap:6px;flex-wrap:wrap;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;background:#12474a;z-index:2}
#afsRep .rbar select{width:auto;margin:0;flex:1;min-width:130px;background:#fff;color:#111}#afsRep .rbar button,#tsRep .rbar button{background:#ffffff22;color:#fff;border:0}
#afsRep .rpage,#tsRep .rpage{max-width:780px;margin:0 auto;padding:18px 16px 40px}#afsRep h1,#tsRep h1{font-size:20px;margin:0;color:#12474a}#afsRep h3,#tsRep h3{margin:18px 0 6px;font-size:15px;color:#12474a}
#afsRep table,#tsRep table{width:100%;border-collapse:collapse;margin:8px 0}#afsRep th,#afsRep td,#tsRep th,#tsRep td{border:1px solid #cfc6b2;padding:6px 7px;text-align:start;vertical-align:top}
#afsRep th,#tsRep th{background:#f1ebdd}#afsRep tfoot td,#tsRep tfoot td{font-weight:800;background:#e8f1ee}#afsRep .num,#tsRep .num{white-space:nowrap;text-align:end}#afsRep .sm,#tsRep .sm{color:#666;font-size:12px}
#afsRep .kpi,#tsRep .kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}#afsRep .kpi div,#tsRep .kpi div{border:1px solid #cfc6b2;border-radius:10px;padding:8px;text-align:center}#afsRep .kpi b,#tsRep .kpi b{display:block;font-size:17px;color:#12474a}
@media print{@page{size:A4;margin:12mm}html,body{background:#fff!important;padding:0!important}body>*:not(#afsRep):not(#tsRep){display:none!important}#afsRep,#tsRep{position:static;overflow:visible}#afsRep .np,#tsRep .np{display:none!important}#afsRep .rpage,#tsRep .rpage{padding:0;max-width:none}#afsRep tr,#tsRep tr{break-inside:avoid}}`;document.head.appendChild(st)}
const repText=(m,T)=>{const G=[...groupDays(T)].reverse();return`🧾 ${LT('تقرير المشتريات','Shopping report')} – ${mlabel(m)}\n`+G.map(([k,it])=>`${k} ${wday(k)}: ${fs(sumBy(it))}`).join('\n')+`\n${LT('المجموع الكلي','Grand total')}: ${fs(sumBy(T))}`};
const repSheet=m=>{const B=boughtList(),months=[...new Set(B.map(t=>mkey(dkey(t.boughtAt||t.at))))].sort().reverse();if(!months.length)return toast(LT('لا توجد مشتريات','No purchases'));if(!months.includes(m))m=months[0];
 const T=B.filter(t=>mkey(dkey(t.boughtAt||t.at))===m),G=[...groupDays(T)].reverse(),tot=sumBy(T),by=shopBy&&(F.members||[]).some(x=>x.email===shopBy)?shopBy:'',old=document.getElementById('afsRep');if(old)old.remove();
 const cell=o=>Object.entries(o).filter(([,v])=>v).map(([c,v])=>`${money(Math.round(v*100)/100)} ${esc(c)}`).join('<br>')||'0';
 const r=document.createElement('div');r.id='afsRep';r.dir=L.lang==='en'?'ltr':'rtl';
 r.innerHTML=`<div class="rbar np"><button id="rx">✕</button><select id="rm">${months.map(x=>`<option value="${x}" ${x===m?'selected':''}>${esc(mlabel(x))}</option>`).join('')}</select><button id="rp">🖨 ${LT('طباعة / حفظ PDF','Print / Save PDF')}</button><button id="rs">↗ ${LT('مشاركة','Share')}</button></div>
 <div class="rpage"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;border-bottom:3px solid #12474a;padding-bottom:8px"><div><h1>${LT('تقرير المشتريات الشهري','Monthly shopping report')}</h1><div style="font-size:16px;font-weight:700;margin-top:3px">${esc(mlabel(m))}</div>${by?`<div class="sm">${LT('مقدّم الطلب','Requested by')}: <span translate="no">${esc(nm(by))}</span></div>`:''}</div><div class="sm" style="text-align:end"><b translate="no">${esc(bname())}</b><br>${LT('تاريخ الإصدار','Issued')}: ${new Date().toLocaleString(loc(),{dateStyle:'medium',timeStyle:'short',hourCycle:'h23'})}</div></div>
 <div class="kpi"><div><b>${G.length}</b>${LT('أيام الشراء','Shopping days')}</div><div><b>${T.length}</b>${LT('عدد المواد','Items')}</div><div><b translate="no">${cell(tot)}</b>${LT('المجموع الكلي','Grand total')}</div></div>
 <h3>${LT('الصرفيات اليومية','Daily spending')}</h3><table><thead><tr><th>${LT('التاريخ','Date')}</th><th>${LT('اليوم','Day')}</th><th>${LT('المواد','Items')}</th><th class="num">${LT('المجموع','Total')}</th></tr></thead>
 <tbody>${G.map(([k,it])=>`<tr><td translate="no" dir="ltr" style="text-align:start">${k}</td><td>${esc(wday(k))}</td><td>${it.length}</td><td class="num" translate="no">${cell(sumBy(it))}</td></tr>`).join('')}</tbody>
 <tfoot><tr><td colspan="2">${LT('المجموع الكلي للشهر','Month grand total')}</td><td>${T.length}</td><td class="num" translate="no">${cell(tot)}</td></tr></tfoot></table>
 <h3>${LT('تفاصيل المشتريات','Purchase details')}</h3>${G.map(([k,it])=>`<table><thead><tr><th colspan="4">${esc(wday(k))} · <span translate="no" dir="ltr">${k}</span></th></tr><tr><th>${LT('المادة','Item')}</th><th>${LT('الكمية','Qty')}</th><th>${LT('اشتراه','Bought by')}</th><th class="num">${LT('السعر','Price')}</th></tr></thead><tbody>${it.slice().sort((a,b)=>(a.boughtAt||0)-(b.boughtAt||0)).map(t=>`<tr><td translate="no">${esc(t.title)}${t.de?` <span class="sm" dir="ltr">(${esc(t.de)})</span>`:''}</td><td>${t.qty||1}</td><td translate="no">${esc(nm(t.boughtBy))} <span class="sm">${hhmm(t.boughtAt)}</span></td><td class="num" translate="no">${money(t.price)} ${esc(t.pcur||tcur(t))}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">${LT('مجموع اليوم','Day total')}</td><td class="num" translate="no">${cell(sumBy(it))}</td></tr></tfoot></table>`).join('')}
 <p class="sm" style="margin-top:14px">${LT('الأسعار هي الأسعار الفعلية المسجلة عند الشراء (بعد آخر تعديل). العملات المختلفة تُجمع كلٌّ على حدة.','Prices are the actual recorded purchase prices (after the latest edit). Different currencies are totalled separately.')}</p></div>`;
 document.body.appendChild(r);const ot=document.title;
 r.querySelector('#rx').onclick=()=>r.remove();r.querySelector('#rm').onchange=e=>repSheet(e.target.value);
 r.querySelector('#rp').onclick=()=>{document.title=(L.lang==='en'?'Shopping report ':'تقرير المشتريات ')+m;const back=()=>{document.title=ot;removeEventListener('afterprint',back)};addEventListener('afterprint',back);window.print()};
 r.querySelector('#rs').onclick=async()=>{const txt=repText(m,T);if(navigator.share){try{await navigator.share({text:txt})}catch(_){}}else window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank')}};
window.afsReport=repSheet;

/* ---------- price list (catalog) ---------- */
const catSet=(d,n,patch)=>{d.cat=d.cat||[];const k=norm(n);let e=d.cat.find(x=>norm(x.n)===k);if(!e){e={id:uid(),n};d.cat.push(e)}Object.assign(e,patch);if('p' in patch){e.at=Date.now();e.by=me}};
function catalog(){const m=new Map(),get=(n)=>{const k=norm(n);if(!k)return null;let e=m.get(k);if(!e){e={k,n:String(n).trim(),de:'',p:0,c:'',at:0,cnt:0};m.set(k,e)}return e};
 (F&&F.todos||[]).forEach(t=>{const e=get(t.title);if(!e)return;if(t.de&&!e.de)e.de=t.de;
  if(t.status==='bought'&&t.price!=null){e.cnt++;if((t.boughtAt||0)>=e.at){e.p=+t.price;e.c=t.pcur||tcur(t);e.at=t.boughtAt||0;e.src='buy'}}
  else if(+t.est>0&&(t.at||0)>=(e.estAt||0)){e.est=+t.est;e.ec=tcur(t);e.estAt=t.at||0}});
 (F&&F.cat||[]).forEach(c=>{const e=get(c.n);if(!e)return;if(c.de)e.de=c.de;e.hide=!!c.hide;if(c.p!=null&&(c.at||0)>e.at){e.p=+c.p;e.c=c.c||e.c;e.at=c.at;e.src='edit'}});
 return[...m.values()].filter(e=>!e.hide).map(e=>(!e.at&&e.est?Object.assign(e,{p:e.est,c:e.ec,at:e.estAt,src:'est'}):e)).sort((a,b)=>a.n.localeCompare(b.n,'ar'))}
const srcTxt=e=>e.src==='buy'?LT('آخر سعر شراء','Last purchase price'):e.src==='edit'?LT('سعر معدَّل','Edited price'):e.src==='est'?LT('سعر تقديري','Estimated price'):LT('بدون سعر','No price');
const deTag=t=>t.de?` <span class="mu" translate="no" dir="ltr" lang="de">· ${esc(t.de)}</span>`:'';

/* ---------- shopping list ---------- */
const card=t=>`<div class="card doc ${t.status==='bought'?'bought':''}" data-it="${t.id}"><div class="row" style="align-items:flex-start"><div style="flex:1"><b translate="no">${esc(t.title)}</b>${t.qty>1?' × '+t.qty:''}${deTag(t)}<div class="mu">أضافه ${esc(nm(t.by))} · ${dt(t.at)}</div>
 ${t.as?`<div class="mu">المكلّف: <b translate="no">${esc(nm(t.as))}</b></div>`:''}
 <div class="mu">${t.status==='bought'?`<span class="ok">✓ اشتراه ${esc(nm(t.boughtBy))} بسعر ${money(t.price)} ${t.pcur||t.cur||''}</span> · المتوقع ${money(t.est)} ${t.cur||''}`:'السعر المتوقع: '+money(t.est)+' '+(t.cur||DEFC())}</div>${diffLine(t)}
 <div class="mu">${(t.ph||[]).length?'📷 '+t.ph.length+' ':''}${(t.cm||[]).length?'💬 '+t.cm.length:''}</div></div></div>
 <div class="row" style="margin-top:8px">${t.status==='bought'?(adm()?`<button data-u="${t.id}">إلغاء الشراء</button>`:'<span></span>'):`<button class="p" data-b="${t.id}">تأكيد الشراء</button>`}<span>${canPrice(t)?`<button data-pr="${t.id}">تعديل السعر</button> `:''}${t.status!=='bought'&&(adm()||t.by===me)?`<button data-as="${t.id}">إسناد</button> `:''}${adm()||t.by===me?`<button class="e" data-x="${t.id}">حذف</button>`:''}</span></div></div>`;
const dayText=(k,items)=>`🛒 ${dlabel(k)}\n`+items.map(t=>`• ${t.title}${t.de?' ('+t.de+')':''}${t.qty>1?' × '+t.qty:''}: ${money(t.price)} ${t.pcur||tcur(t)}`).join('\n')+`\n${LT('المجموع','Total')}: ${fs(sumBy(items))}`;
const dayCard=(k,items)=>{const E={};items.forEach(t=>{const d=priceDiff(t);if(d)E[d.c]=(E[d.c]||0)+d.d});
 return`<div class="card"><div class="row" style="border-bottom:1px solid var(--bd);padding-bottom:6px;margin-bottom:2px"><b>${dlabel(k)}</b><span class="row" style="gap:6px"><span class="tag">${items.length}</span><button data-dsh="${k}" style="padding:4px 9px" title="${LT('مشاركة','Share')}">↗</button></span></div>
 ${items.map(t=>`<div class="row doc" data-it="${t.id}" style="padding:8px 0;border-bottom:1px dashed var(--bd);align-items:flex-start"><div style="flex:1;min-width:0"><span translate="no">${esc(t.title)}</span>${t.qty>1?' × '+t.qty:''}${deTag(t)}<div class="mu" translate="no">${esc(nm(t.boughtBy))} · ${hhmm(t.boughtAt)}</div>${diffLine(t)}</div><b translate="no" style="white-space:nowrap">${money(t.price)} ${esc(t.pcur||tcur(t))}</b>${canPrice(t)?`<button data-pr="${t.id}" style="padding:4px 9px">✎</button>`:''}</div>`).join('')}
 <div class="row" style="padding-top:8px"><b>${LT('مجموع اليوم','Day total')}</b><b translate="no" class="ok">${fs(sumBy(items))}</b></div>${Object.keys(E).length?`<div class="row"><span class="mu">${LT('الفرق عن المتوقع','Difference vs expected')}</span><span class="mu" translate="no">${fsd(E)}</span></div>`:''}</div>`};
const priceListHtml=()=>{const C=catalog().filter(e=>!sq||norm(e.n+' '+e.de).includes(norm(sq)));
 return`<div class="fl" style="margin-bottom:6px"><button class="p" id="catNew">${LT('＋ مادة جديدة','＋ New product')}</button><button id="catPick">${LT('☑ اختيار عدة مواد','☑ Pick several')}</button></div>
 <p class="mu">${LT('تُحدَّث الأسعار تلقائياً من كل شراء أو تعديل سعر، وتبقى للمستقبل.','Prices update automatically from every purchase or price edit and are kept for the future.')}</p>
 ${C.map(e=>`<div class="card" style="padding:10px"><div class="row" style="align-items:flex-start"><div style="flex:1;min-width:0"><b translate="no">${esc(e.n)}</b>${deTag(e)}<div class="mu">${e.p?`<b translate="no">${money(e.p)} ${esc(e.c)}</b> · `:''}${srcTxt(e)}${e.at?' · '+dshort(e.at):''}${e.cnt?' · '+e.cnt+'×':''}</div></div><button data-cadd="${esc(e.k)}" title="${LT('إضافة طلب شراء','Add purchase request')}">＋🛒</button> <button data-ced="${esc(e.k)}">✎</button></div></div>`).join('')||`<p class="mu">${LT('لا توجد مواد بعد. تُضاف تلقائياً بعد أول شراء أو من «＋ مادة جديدة».','No products yet. They are added after the first purchase or via “＋ New product”.')}</p>`}`};
todo=function(){const g=gate();if(g)return g;const all=F.todos||[],by=shopBy&&(F.members||[]).some(m=>m.email===shopBy)?shopBy:'',base=by?all.filter(t=>t.by===by):all,S=sums(base),DS=diffSums(base),dv=Object.values(DS).filter(v=>Math.abs(v)>=0.005),dcl=dv.length&&dv.every(v=>v>0)?'er':dv.length&&dv.every(v=>v<0)?'ok':'';
 const td=dkey(Date.now()),today=base.filter(t=>t.status==='bought'&&t.boughtAt&&dkey(t.boughtAt)===td),Q=t=>!sq||norm(t.title+' '+(t.de||'')+' '+(t.note||'')).includes(norm(sq));
 const ln=(l,o)=>`<div class="row"><span class="mu">${l}</span><b translate="no">${fs(o)}</b></div>`;
 const person=by?(()=>{const mine=all.filter(t=>t.by===by),bt=mine.filter(t=>t.status==='bought').length;return`<div class="card"><div class="row"><b translate="no">${esc(nm(by))}</b><span class="mu">${LT(`${mine.length} طلب · ${mine.length-bt} قيد الشراء · ${bt} تم شراؤها`,`${mine.length} requests · ${mine.length-bt} open · ${bt} bought`)}</span></div>${by!==me?`<button id="msgBy" style="width:100%;margin-top:8px">${LT('✉ إرسال إشعار إلى ','✉ Send a notification to ')}<span translate="no">${esc(nm(by))}</span></button>`:''}</div>`})():'';
 let body;
 if(shopF==='prices')body=priceListHtml();
 else if(shopF==='done')body=histHtml(base.filter(t=>t.status==='bought'&&Q(t)));
 else body=base.filter(t=>shopF==='all'?true:shopF==='mine'?t.status!=='bought'&&t.as===me:t.status!=='bought').filter(Q).sort((a,b)=>b.at-a.at).map(card).join('')||'<p class="mu">لا توجد أغراض.</p>';
 return`<div class="card">${ln('السعر المتوقع',S.e)}${ln('المصروف فعلياً',S.a)}${ln('المجموع الحالي',S.c)}${dv.length?`<div class="row"><span class="mu">الفرق عن المتوقع (للمشتريات المنجزة)</span><b translate="no" class="${dcl}">${fsd(DS)}</b></div>`:''}${base.some(t=>t.status==='bought')?`<div class="row doc" id="goToday" style="border-top:1px dashed var(--bd);margin-top:6px;padding-top:6px"><span class="mu">🧾 ${LT('تاريخ الشراء (المشتريات السابقة)','Purchase history')} ›</span><b translate="no" class="ok">${today.length?LT('اليوم: ','Today: ')+fs(sumBy(today)):''}</b></div>`:''}</div>
 <div class="fl" style="margin-bottom:6px"><button class="p" id="nt">＋ إضافة غرض</button><button id="ntl">${LT('☑ من قائمة الأسعار','☑ From price list')}</button></div>
 <div class="mu">مقدّم الطلب</div><select id="shopBy" aria-label="مقدّم الطلب"><option value="">كل مقدّمي الطلبات</option>${(F.members||[]).map(m=>`<option value="${esc(m.email)}" ${m.email===by?'selected':''} translate="no">${esc(m.name)} (${all.filter(t=>t.by===m.email).length})</option>`).join('')}</select>${person}
 <div class="chips">${[['open','قيد الشراء'],['mine','مكلّف بها لي'],['done',LT('🧾 تاريخ الشراء','🧾 Purchase history')],['prices',LT('📋 قائمة الأسعار','📋 Price list')],['all','الكل']].map(([k,l])=>`<button class="${shopF===k?'on':''}" data-f="${k}">${l}</button>`).join('')}</div>
 ${srch('sq',sq,shopF==='prices'?LT('بحث بالعربي أو الألماني…','Search in Arabic or German…'):'بحث…')}${body}`};

/* ---------- new item / pick from list ---------- */
const newItemSheet=(pre={})=>{const ph=[],o=sheet(`<h2>غرض جديد</h2><input id="a" placeholder="الغرض" autocomplete="off" value="${esc(pre.n||'')}"><input id="de" dir="ltr" lang="de" autocomplete="off" placeholder="${LT('الاسم بالألمانية (اختياري) – z. B. Käse','German name (optional) – e.g. Käse')}" value="${esc(pre.de||'')}"><div class="sg" id="sg"></div>
 <div class="row"><input id="b" inputmode="numeric" placeholder="الكمية" value="1" style="width:30%"><input id="c" inputmode="decimal" placeholder="السعر المتوقع" value="${pre.p||''}">${curSel2('cu',pre.c||locCur())}</div><div class="mu" id="cv" style="min-height:16px"></div>
 <div class="mu">إسناد إلى</div>${memSel('as','',1)}<textarea id="d" rows="2" placeholder="تعليق / ملاحظة (اختياري)"></textarea>${photoBtns}<button class="p" id="s" style="width:100%;margin-top:8px">حفظ وإشعار الجميع</button>`);
 pickPhotos(o,ph);const q=s=>o.querySelector(s),a=q('#a'),de=q('#de'),sg=q('#sg');let S=[];
 const cv=()=>{const v=q('#c').value.trim(),n=num(v);q('#cv').textContent=v?(isNaN(n)?LT('⚠ السعر غير صحيح','⚠ Invalid price'):'= '+money(n)+' '+q('#cu').value):''};
 const sug=v=>{const k=norm(v);S=k?catalog().filter(e=>norm(e.n+' '+e.de).includes(k)).slice(0,6):[];sg.innerHTML=S.map((e,i)=>`<button type="button" data-i="${i}" translate="no">${esc(e.n)}${e.de?' · '+esc(e.de):''}${e.p?' · '+money(e.p)+' '+esc(e.c):''}</button>`).join('');
  sg.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const e=S[+b.dataset.i];a.value=e.n;if(e.de)de.value=e.de;if(e.p)q('#c').value=e.p;if(e.c){ensureOpt(q('#cu'),e.c);q('#cu').value=e.c}sg.innerHTML=e.at?`<span class="mu">${srcTxt(e)} · ${dshort(e.at)}</span>`:'';cv()})};
 a.oninput=()=>sug(a.value);de.oninput=()=>sug(de.value);q('#c').oninput=cv;q('#cu').onchange=cv;cv();
 q('#s').onclick=async()=>{const title=a.value.trim();if(!title)return toast('اكتب اسم الغرض');const pv=q('#c').value.trim(),est=pv?num(pv):0;if(isNaN(est)||est<0)return toast(LT('السعر غير صحيح','Invalid price'));const bt=q('#s');bt.disabled=true;
  try{const ids=ph.length?await upPhotos(ph):[],as=q('#as').value,cu=q('#cu').value,note=q('#d').value.trim(),dn=de.value.trim(),qty=Math.max(1,Math.round(num(q('#b').value))||1);
   const t={id:uid(),title,de:dn,qty,est,cur:cu,note:'',as,ph:ids,cm:note?[{by:me,at:Date.now(),x:note}]:[],by:me,at:Date.now(),status:'open'};o.remove();
   await mut(d=>{d.todos.push(t);if(dn)catSet(d,title,{de:dn,hide:false})},{k:'add',ref:t.id,a:[nm(me),title,money(est)+' '+cu],to:others(as?[as]:[])},...(as&&as!==me?[{k:'assign',ref:t.id,a:[nm(me),title],to:[as]}]:[]))}catch(e){bt.disabled=false;toast('تعذّر الحفظ: '+e.message)}}};
const pickSheet=()=>{const C=catalog();if(!C.length)return toast(LT('قائمة الأسعار فارغة بعد','The price list is still empty'));const sel=new Set(),o=sheet(`<h2>${LT('اختيار من قائمة الأسعار','Pick from the price list')}</h2><input id="pkq" type="search" placeholder="${LT('بحث بالعربي أو الألماني…','Search in Arabic or German…')}"><div id="pl" class="card" style="padding:4px 8px"></div><div class="mu">إسناد إلى</div>${memSel('as','',1)}<button class="p" id="s" style="width:100%;margin-top:8px"></button>`),q=s=>o.querySelector(s);
 const upd=()=>{const tot={};C.filter(e=>sel.has(e.k)).forEach(e=>{const c=e.c||locCur();tot[c]=(tot[c]||0)+(+e.p||0)});q('#s').textContent=LT('إضافة المحدد','Add selected')+` (${sel.size})`+(sel.size?' · '+fs(tot):'')};
 const draw=f=>{q('#pl').innerHTML=C.filter(e=>!f||norm(e.n+' '+e.de).includes(norm(f))).map(e=>`<label class="row" style="justify-content:flex-start;padding:9px 2px;border-bottom:1px solid var(--bd);cursor:pointer"><input type="checkbox" data-k="${esc(e.k)}" ${sel.has(e.k)?'checked':''} style="width:20px;height:20px;margin:0 0 0 8px;flex:none"><span style="flex:1;min-width:0" translate="no">${esc(e.n)}${e.de?` <span class="mu" dir="ltr">· ${esc(e.de)}</span>`:''}</span><b class="mu" translate="no" style="white-space:nowrap">${e.p?money(e.p)+' '+esc(e.c):''}</b></label>`).join('')||'<p class="mu">—</p>';
  q('#pl').querySelectorAll('[data-k]').forEach(c=>c.onchange=()=>{c.checked?sel.add(c.dataset.k):sel.delete(c.dataset.k);upd()})};
 q('#pkq').oninput=e=>draw(e.target.value);draw('');upd();
 q('#s').onclick=()=>{if(!sel.size)return toast(LT('اختر مادة واحدة على الأقل','Select at least one product'));const as=q('#as').value,now=Date.now(),items=C.filter(e=>sel.has(e.k)).map((e,i)=>({id:uid(),title:e.n,de:e.de||'',qty:1,est:+e.p||0,cur:e.c||locCur(),note:'',as,ph:[],cm:[],by:me,at:now+i,status:'open'})),tot={};items.forEach(t=>tot[t.cur]=(tot[t.cur]||0)+t.est);const names=items.map(t=>t.title).join(LT('، ',', '));o.remove();
  mut(d=>items.forEach(t=>d.todos.push(t)),{k:'add',ref:items[0].id,a:[nm(me),names,fs(tot)],to:others(as?[as]:[])},...(as&&as!==me?[{k:'assign',ref:items[0].id,a:[nm(me),names],to:[as]}]:[]))}};
const catEdit=k=>{const e=k?catalog().find(x=>x.k===k):null,o=sheet(`<h2 translate="no">${e?esc(e.n):LT('مادة جديدة','New product')}</h2>${e?'':`<input id="cn" placeholder="${LT('الاسم','Name')}">`}<input id="cd" dir="ltr" lang="de" placeholder="${LT('الاسم بالألمانية','German name')}" value="${esc(e&&e.de||'')}"><div class="row"><input id="cp" inputmode="decimal" placeholder="${LT('السعر','Price')}" value="${e&&e.p||''}">${curSel2('cc2',e&&e.c||locCur())}</div>
 ${e?`<p class="mu">${srcTxt(e)}${e.at?' · '+dshort(e.at):''}</p>`:''}<label class="row" style="justify-content:flex-start;margin:4px 0 8px"><input type="checkbox" id="capply" checked style="width:20px;height:20px;margin:0 0 0 8px;flex:none"><span class="mu">${LT('تحديث السعر المتوقع لكل الطلبات المفتوحة بنفس الاسم','Also update the expected price of open requests with the same name')}</span></label><button class="p" id="s" style="width:100%">حفظ</button>${e?`<button id="ad" style="width:100%;margin-top:8px">${LT('＋ إضافة طلب شراء','＋ Add purchase request')}</button>`:''}${e&&adm()?`<button class="e" id="dl" style="width:100%;margin-top:8px">${LT('إزالة من القائمة','Remove from list')}</button>`:''}`),q=s=>o.querySelector(s);
 q('#s').onclick=()=>{const n=e?e.n:q('#cn').value.trim();if(!n)return toast(LT('اكتب الاسم','Enter the name'));const pv=q('#cp').value.trim(),p=pv?num(pv):null,c=q('#cc2').value;if(pv&&(isNaN(p)||p<0))return toast(LT('السعر غير صحيح','Invalid price'));
  const patch={de:q('#cd').value.trim(),hide:false};if(p!=null&&(!e||p!==e.p||c!==e.c)){patch.p=p;patch.c=c}const ap=q('#capply').checked&&'p' in patch,kk=norm(n);let cnt=0;o.remove();mut(d=>{catSet(d,n,patch);if(ap)(d.todos||[]).forEach(t=>{if(t.status!=='bought'&&norm(t.title)===kk&&(+t.est!==patch.p||tcur(t)!==patch.c)){(t.hist=t.hist||[]).push({at:Date.now(),by:me,f:'est',o:+t.est||0,oc:tcur(t),n:patch.p,nc:patch.c});t.est=patch.p;t.cur=patch.c;cnt++}})}).then(ok=>ok&&toast(LT('تم حفظ السعر في القائمة','Saved in the price list')+(cnt?LT(` · حُدّث ${cnt} طلب مفتوح`,` · ${cnt} open request(s) updated`):'')))};
 const ad=q('#ad');if(ad)ad.onclick=()=>{o.remove();newItemSheet(e)};const dl=q('#dl');if(dl)dl.onclick=()=>{if(!confirm(LT('إزالة هذه المادة من قائمة الأسعار؟','Remove this product from the price list?')))return;o.remove();mut(d=>catSet(d,e.n,{hide:true}))}};

/* ---------- buy / price edit with correct decimals ---------- */
buySheet=function(id){const t=F.todos.find(x=>x.id===id);if(!t)return;const lb=lastBuy(t.title),ec=tcur(t),o=sheet(`<h2>تأكيد شراء «${esc(t.title)}»</h2>${t.de?`<p class="mu" dir="ltr" translate="no">${esc(t.de)}</p>`:''}${lb?`<p class="mu">آخر سعر شراء: <b translate="no">${money(lb.price)} ${lb.pcur||lb.cur||''}</b> · ${dt(lb.boughtAt)}</p>`:''}<div class="card"><div class="row"><span class="mu">السعر المتوقع</span><b translate="no">${t.est?money(t.est)+' '+esc(ec):'—'}</b></div></div><div class="mu">السعر الفعلي (الحقيقي)</div><div class="row"><input id="p" inputmode="decimal" placeholder="السعر الفعلي">${curSel2('pc2',ec)}</div><div id="pd" style="min-height:22px;margin:4px 0"></div>${t.est?'<button id="same" style="width:100%;margin-bottom:6px">مطابق للمتوقع</button>':''}<button class="p" id="s" style="width:100%">تم الشراء</button>`);
 const q=x=>o.querySelector(x),upd=()=>{const v=q('#p').value.trim(),n=num(v),d=calcDiff2(t.est,ec,v,q('#pc2').value);q('#pd').innerHTML=(v&&!isNaN(n)?`<span class="mu">= ${money(n)} ${esc(q('#pc2').value)}</span> `:'')+(d?`<b class="${diffCls(d)}">${diffTxt(d)}</b>`:'')};
 ['input','change'].forEach(ev=>{q('#p').addEventListener(ev,upd);q('#pc2').addEventListener(ev,upd)});const sm=q('#same');if(sm)sm.onclick=()=>{q('#p').value=t.est;q('#pc2').value=ec;upd()};
 q('#s').onclick=()=>{const p=num(q('#p').value),c=q('#pc2').value;if(isNaN(p)||p<0)return toast('أدخل السعر الفعلي');o.remove();mut(d=>Object.assign(d.todos.find(x=>x.id===id),{status:'bought',price:p,pcur:c,boughtBy:me,boughtAt:Date.now()}),{k:'buy2',ref:id,a:[nm(me),t.title,money(p)+' '+c,t.est?money(t.est)+' '+ec:'—'],to:others()})}};
priceSheet=function(id){const t=(F.todos||[]).find(x=>x.id===id);if(!t||!canPrice(t))return;const bought=t.status==='bought',oec=tcur(t),
 hist=(t.hist||[]).slice(-10).reverse().map(h=>`<div class="mu" style="font-size:12px;margin-top:4px"><span translate="no">${esc(nm(h.by))}</span> · ${dt(h.at)}<br>${h.f==='est'?LT('المتوقع','Expected'):LT('الفعلي','Actual')}: <span translate="no">${money(h.o)} ${esc(h.oc)} → ${money(h.n)} ${esc(h.nc)}</span></div>`).join('');
 const o=sheet(`<h2 translate="no">${esc(t.title)}</h2>${t.de?`<p class="mu" dir="ltr" translate="no">${esc(t.de)}</p>`:''}<div class="mu">السعر المتوقع</div><div class="row"><input id="pe" inputmode="decimal" value="${t.est||''}" placeholder="0">${curSel2('pec',oec)}</div>${bought?`<div class="mu" style="margin-top:8px">السعر الفعلي (الحقيقي)</div><div class="row"><input id="pa" inputmode="decimal" value="${t.price??''}" placeholder="0">${curSel2('pac',t.pcur||oec)}</div><div id="pd" class="card" style="margin-top:8px"></div>`:''}<button class="p" id="s" style="width:100%;margin-top:8px">حفظ التعديل</button>${hist?`<div class="mu" style="margin-top:12px">سجل تغيّر الأسعار</div>${hist}`:''}`);
 const q=x=>o.querySelector(x),upd=()=>{if(!bought)return;const d=calcDiff2(q('#pe').value,q('#pec').value,q('#pa').value,q('#pac').value);q('#pd').innerHTML=d?`<b class="${diffCls(d)}">${diffTxt(d)}</b>`:`<span class="mu">${LT('أدخل السعر المتوقع والفعلي بنفس العملة لإظهار الفرق.','Enter the expected and actual prices in the same currency to see the difference.')}</span>`};
 (bought?['#pe','#pec','#pa','#pac']:[]).forEach(x=>['input','change'].forEach(ev=>q(x).addEventListener(ev,upd)));upd();
 q('#s').onclick=()=>{const ne=num(q('#pe').value),nec=q('#pec').value,oe=+t.est||0,ev=isNaN(ne)?0:ne,ch=[];if(ev!==oe||nec!==oec)ch.push({f:'est',o:oe,oc:oec,n:ev,nc:nec});
  if(bought){const na=num(q('#pa').value),nac=q('#pac').value;if(isNaN(na)||na<0)return toast('أدخل السعر الفعلي');if(na!==t.price||nac!==(t.pcur||oec))ch.push({f:'act',o:t.price,oc:t.pcur||oec,n:na,nc:nac})}
  if(!ch.length){o.remove();return}
  const who=[...new Set([t.by,t.as,t.boughtBy].filter(e=>e&&e!==me))],fm=(v,c)=>money(v)+' '+c,ce=ch.find(x=>x.f==='est'),exp=ce?fm(ce.n,ce.nc):fm(oe,oec);o.remove();
  mut(d=>{const y=d.todos.find(x=>x.id===id);ch.forEach(c=>{(y.hist=y.hist||[]).push({at:Date.now(),by:me,...c});if(c.f==='est'){y.est=c.n;y.cur=c.nc}else{y.price=c.n;y.pcur=c.nc}});y.hist=y.hist.slice(-30)},...(who.length?ch.map(c=>c.f==='est'?{k:'estchg',ref:id,a:[nm(me),t.title,fm(c.o,c.oc),fm(c.n,c.nc)],to:who}:{k:'actchg',ref:id,a:[nm(me),t.title,fm(c.o,c.oc),fm(c.n,c.nc),exp],to:who}):[]));toast(LT('تم حفظ تعديل السعر','Price updated'))}};
const _itemSheet=itemSheet;itemSheet=function(id){_itemSheet(id);const t=(F.todos||[]).find(x=>x.id===id),h=[...document.querySelectorAll('.ov h2')].pop();if(t&&t.de&&h)h.insertAdjacentHTML('beforeend',` <span class="mu" dir="ltr" lang="de" style="font-weight:400">· ${esc(t.de)}</span>`)};

bindTodo=function(){document.querySelectorAll('[data-clr]').forEach(b=>b.onclick=()=>{sq='';render()});document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{shopF=b.dataset.f;render()});
 const si=$('#sq');if(si)si.oninput=e=>{sq=e.target.value;const p=e.target.selectionStart;render();const n=$('#sq');n.focus();n.setSelectionRange(p,p)};
 const sbBy=$('#shopBy');if(sbBy)sbBy.onchange=e=>{shopBy=e.target.value;if(shopBy&&shopF==='open')shopF='all';render()};const mb=$('#msgBy');if(mb)mb.onclick=()=>msgSheet([shopBy]);
 document.querySelectorAll('[data-pr]').forEach(b=>b.onclick=e=>{e.stopPropagation();priceSheet(b.dataset.pr)});
 const nt=$('#nt');if(!nt)return;nt.onclick=()=>newItemSheet();$('#ntl').onclick=pickSheet;const gt=$('#goToday');if(gt)gt.onclick=()=>{shopF='done';sq='';render()};
 document.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>daySheet(b.dataset.day));document.querySelectorAll('[data-rep]').forEach(b=>b.onclick=()=>repSheet(b.dataset.rep));
 const cn=$('#catNew');if(cn)cn.onclick=()=>catEdit('');const cp=$('#catPick');if(cp)cp.onclick=pickSheet;
 document.querySelectorAll('[data-cadd]').forEach(b=>b.onclick=()=>newItemSheet(catalog().find(e=>e.k===b.dataset.cadd)||{}));document.querySelectorAll('[data-ced]').forEach(b=>b.onclick=()=>catEdit(b.dataset.ced));
 document.querySelectorAll('[data-dsh]').forEach(b=>b.onclick=async e=>{e.stopPropagation();const k=b.dataset.dsh,it=(F.todos||[]).filter(t=>t.status==='bought'&&dkey(t.boughtAt||t.at)===k&&(!shopBy||t.by===shopBy)),txt=dayText(k,it);if(navigator.share){try{await navigator.share({text:txt})}catch(_){}}else window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank')});
 document.querySelectorAll('[data-it]').forEach(c=>c.onclick=e=>{if(!e.target.closest('button'))itemSheet(c.dataset.it)});
 document.querySelectorAll('[data-b]').forEach(b=>b.onclick=()=>buySheet(b.dataset.b));
 document.querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>mut(d=>Object.assign(d.todos.find(x=>x.id===b.dataset.u),{status:'open',price:null})));
 document.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{if(confirm('حذف هذا الغرض؟'))mut(d=>d.todos=d.todos.filter(x=>x.id!==b.dataset.x))});
 document.querySelectorAll('[data-as]').forEach(b=>b.onclick=()=>{const t=F.todos.find(x=>x.id===b.dataset.as),o=sheet(`<h2>إسناد «${esc(t.title)}»</h2>${memSel('w',t.as,1)}<button class="p" id="s" style="width:100%">حفظ وإشعار المكلّف</button>`);
  o.querySelector('#s').onclick=()=>{const w=o.querySelector('#w').value;o.remove();mut(d=>d.todos.find(x=>x.id===t.id).as=w,...(w&&w!==me?[{k:'assign',ref:t.id,a:[nm(me),t.title],to:[w]}]:[]))}})};

/* ---------- settings: restart + currency by location ---------- */
const hardRestart=async()=>{toast(LT('جارٍ إعادة التشغيل والتحديث…','Restarting and updating…'));try{const r=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(r){await r.update().catch(()=>{});if(r.waiting)r.waiting.postMessage('skip')}const k=await caches.keys();await Promise.all(k.map(x=>caches.delete(x)))}catch(_){}setTimeout(()=>location.reload(),400)};
window.afsRestart=hardRestart;
const extraSet=()=>{const m=curMode(),lc=locCountry();return`<div class="card"><b>${LT('إعادة التشغيل والتحديث','Restart & update')}</b><p class="mu">${LT('يغلق التطبيق ويعيد فتحه بآخر نسخة منشورة (يمسح النسخة المخزنة على الجهاز فقط).','Closes and reopens the app with the latest published version (clears only the cached copy on this device).')}</p><button class="p" id="hardRs" style="width:100%">⟳ ${LT('إعادة التشغيل والتحديث','Restart & update')}</button><p class="mu" style="margin:6px 0 0">v42</p></div>
 <div class="card"><b>${LT('العملة حسب الموقع','Currency by location')}</b><p class="mu">${LT('الموقع','Location')}: <b translate="no">${esc(cName(lc.c))}</b> (${lc.src==='gps'?'GPS':LT('المنطقة الزمنية','time zone')}) → ${LT('العملة','currency')} <b translate="no">${esc(locCur())}</b></p>
 <div class="seg2"><button data-cmode="auto" class="${m==='auto'?'on':''}">${LT('تلقائي','Automatic')}</button><button data-cmode="manual" class="${m==='manual'?'on':''}">${LT('يدوي','Manual')}</button></div>${m==='manual'?curSel2('cmv',localStorage.afsCurManual||DEFC()):`<button id="locNow" style="width:100%">📍 ${LT('تحديد الموقع الآن','Detect location now')}</button>`}
 <p class="mu">${LT('ألمانيا ← يورو، العراق ← دينار عراقي. تبقى العملة قابلة للتغيير في كل غرض. هذا الإعداد خاص بهذا الجهاز.','Germany → EUR, Iraq → IQD. You can still change it per item. This setting is per device.')}</p></div>`};
const _settings=settings;settings=function(){const h=_settings(),i=h.indexOf('<div class="card"><b>اللغة</b>');return i>=0?h.slice(0,i)+extraSet()+h.slice(i):extraSet()+h};
const _bindSet=bindSet;bindSet=function(){_bindSet();const r=$('#hardRs');if(r)r.onclick=hardRestart;document.querySelectorAll('[data-cmode]').forEach(b=>b.onclick=()=>{localStorage.afsCurMode=b.dataset.cmode;if(b.dataset.cmode==='auto'){lastLoc=0;autoLoc()}render()});
 const mv=$('#cmv');if(mv)mv.onchange=e=>{localStorage.afsCurManual=e.target.value;render()};const ln=$('#locNow');if(ln)ln.onclick=async()=>{ln.disabled=true;ln.textContent='…';const c=await detectLoc();toast(c?LT('الموقع: ','Location: ')+cName(c.toUpperCase())+' → '+locCur():LT('تعذر تحديد الموقع، تُستخدم المنطقة الزمنية.','Could not get the location; using the time zone.'));render()}};
try{if(typeof weatherHtml==='function'){const _weatherHtml=weatherHtml;weatherHtml=function(){return String(_weatherHtml.apply(this,arguments)).replace('· v39','· v42')}}}catch(_){}
}
