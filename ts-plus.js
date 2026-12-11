/* AFS Family v52 – Timesheet add-on (ts-plus.js)
   Archive and calculation of working hours, merged from "AFS Timesheet" (ts-v6) without approvals,
   requests, schedules or a separate server. Same engine: 8 h/day × 5 days + 30 min break, monthly target
   (default 160 h), overtime carried over month to month, shortfalls covered from the overtime balance,
   annual / compensatory / sick leave, German public holidays by state.
   v52: leave/overtime shown as available today vs after future bookings, with a full breakdown.
   v51: entries before the settlement are kept and shown as a locked archive (not counted twice).
   v50: approval tied to the app's super admin (superAdm), notifications to the super admin / employee.
   v49: final settlement (balance as of a date, approved by the super admin, locks everything before it), leave-day value 8 h.
   v47: the week is the unit – full Mon–Sun weeks (also when shared by two months), week-to-week balance, month view = its weeks.
   v46: running overtime/debt balance that counts only elapsed days (surplus of one week covers shortfalls of the
        following weeks, cumulatively), unpaid leave type (−daily share, to be made up), decimal input 42,5 / 42.5 / 42:30.
   v45: weekly-hours model (daily share = weekly/5, monthly target = Mon–Fri days × share), weekly breakdown under each month
        (required / carried balance / credited / remaining / balance), closing times (19:00, Friday 18:00) with minutes locked
        to :00 at the closing hour, German Working Hours Act (ArbZG) checks §3 §4 §5 §9 and BUrlG minimum leave hint.
   v44: break checkbox (08:00–16:30 with / 08:00–16:00 without), multi-day selection with the same times, tidy date fields.
   v43: own bottom tab "التايم شيت", quick "register today" on the home banner, even icon sizes.
   Data: AM_Timesheet.json in the AFS Family data folder on Google Drive. */
(()=>{'use strict';if(window.__afsTS)return;window.__afsTS=1;
try{document.querySelector('meta[name=app-version]').setAttribute('content','v52')}catch(_){}
/* ================= utils ================= */
const pad=n=>String(n).padStart(2,'0'),ymd=(y,m,d)=>y+'-'+pad(m)+'-'+pad(d);
const s2d=s=>new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10),12),d2s=d=>ymd(d.getFullYear(),d.getMonth()+1,d.getDate());
const addD=(s,n)=>{const d=s2d(s);d.setDate(d.getDate()+n);return d2s(d)},today=()=>d2s(new Date()),dow=s=>(s2d(s).getDay()+6)%7;
const dim=(y,m)=>new Date(y,m,0).getDate(),addM=(m,n)=>d2s(new Date(+m.slice(0,4),+m.slice(5,7)-1+n,1,12)).slice(0,7);
const mFirst=m=>m+'-01',mLast=m=>m+'-'+pad(dim(+m.slice(0,4),+m.slice(5,7))),curM=()=>today().slice(0,7);
const daysR=(a,b)=>{const o=[];for(let d=a;d<=b&&o.length<800;d=addD(d,1))o.push(d);return o};
const tmn=s=>{const p=String(s||'').split(':');return(+p[0]||0)*60+(+p[1]||0)};
const iso=x=>'\u2066'+x+'\u2069',hm=m=>{m=Math.round(m||0);const a=Math.abs(m);return iso((m<0?'−':'')+Math.floor(a/60)+':'+pad(a%60))},sg=m=>m>0?iso('+')+hm(m):hm(m);
const clean=s=>String(s).replace(/[\u2066\u2069]/g,''),r2=x=>Math.round(x*100)/100;
const LOC=()=>L.lang==='en'?'en-GB':'ar-IQ-u-nu-latn',fmC={},fmt=o=>{const k=L.lang+JSON.stringify(o);return fmC[k]||(fmC[k]=new Intl.DateTimeFormat(LOC(),o))};
const mtitle=m=>fmt({month:'long',year:'numeric'}).format(s2d(mFirst(m))),dlong=s=>fmt({weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(s2d(s));
const dshort=s=>iso(fmt({day:'numeric',month:'short'}).format(s2d(s))),dfull=s=>iso(fmt({day:'numeric',month:'short',year:'numeric'}).format(s2d(s))),wdn=s=>fmt({weekday:'short'}).format(s2d(s)),wdl=s=>fmt({weekday:'long'}).format(s2d(s));
const rng=(a,b)=>dshort(a)+(b&&b!==a?' → '+dshort(b):'');
const X=(a,e)=>LT(a,e),ic=(e,cls)=>`<span class="ic${cls?' '+cls:''}" aria-hidden="true">${e}</span>`;
const mmOpts=(h,m,max)=>{let L=[...new Set([...Array(12)].map((_,i)=>i*5).concat(m))].sort((a,b)=>a-b);if(max&&h===+max.slice(0,2))L=L.filter(x=>x<=+max.slice(3,5));if(!L.includes(m))m=L[L.length-1];return L.map(i=>`<option ${i===m?'selected':''}>${pad(i)}</option>`).join('')};
/* max = closing time: hours after it are hidden and at the closing hour only the allowed minutes (e.g. 19 → :00) remain */
function tsel(id,v,max){v=v||'08:00';if(max&&tmn(v)>tmn(max))v=max;const[h,m]=v.split(':').map(Number),mh=max?+max.slice(0,2):23;
 return`<div class="tsel" id="${id}"${max?` data-max="${max}"`:''}><select data-hh aria-label="HH">${[...Array(mh+1)].map((_,i)=>`<option ${i===h?'selected':''}>${pad(i)}</option>`).join('')}</select><b>:</b><select data-mm aria-label="MM">${mmOpts(h,m,max)}</select></div>`}
const fixMM=b=>{const max=b&&b.dataset.max;if(!max)return;const mm=b.querySelector('[data-mm]');mm.innerHTML=mmOpts(+b.querySelector('[data-hh]').value,+mm.value,max)};
document.addEventListener('change',e=>{const t=e.target;if(t&&t.matches&&t.matches('.tsel[data-max] [data-hh]'))fixMM(t.closest('.tsel'))},true);
const tval=(root,id)=>{const b=root.querySelector('#'+id);return b?b.querySelector('[data-hh]').value+':'+b.querySelector('[data-mm]').value:''};
const BRK=30,mn2t=n=>{n=((n%1440)+1440)%1440;return pad(Math.floor(n/60))+':'+pad(n%60)};
function tset(root,id,v){const b=root.querySelector('#'+id);if(!b)return;const max=b.dataset.max;if(max&&tmn(v)>tmn(max))v=max;const[h,m]=v.split(':');b.querySelector('[data-hh]').value=h;if(max){b.querySelector('[data-mm]').innerHTML=mmOpts(+h,+m,max);return}const mm=b.querySelector('[data-mm]');if(![...mm.options].some(o=>o.value===m)){const o=document.createElement('option');o.textContent=m;mm.appendChild(o)}mm.value=m}
const brkBox=(id,on,short)=>`<label class="chk${short?' sm':''}"><input type="checkbox" ${id?`id="${id}"`:'data-b'} ${on?'checked':''}><span>${short?X('استراحة','Break'):X('يوجد استراحة (30 دقيقة)','Break (30 min)')}</span></label>`;
/* ticking the break adds 30 min to the end time, unticking removes them (08:00–16:30 ⇄ 08:00–16:00); both times stay editable */
function brkWire(root,cb,sId,eId,after){cb.addEventListener('change',()=>{tset(root,eId,mn2t(tmn(tval(root,eId))+(cb.checked?BRK:-BRK)));if(after)after()})}
const dIn=(type,id,v)=>`<div class="dI">${ic('📅')}<input type="${type}" id="${id}" value="${esc(v)}"></div>`;
/* hours/days typed as 42,5 · 42.5 · ٤٢٫٥ · 42:30 · −5 */
const numv=v=>{let x=String(v??'').trim().replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٫,]/g,'.').replace(/[−–]/g,'-').replace(/\s/g,'');
 const t=x.match(/^(-?)(\d+):(\d{1,2})$/);if(t)return(t[1]?-1:1)*(+t[2]+(+t[3])/60);const n=parseFloat(x);return isFinite(n)?n:0},nv=el=>numv(el&&el.value);
const fld=(l,inner)=>`<label class="fld"><span>${l}</span>${inner}</label>`;
/* ================= storage ================= */
const TSN='AM_Timesheet.json';let TS=null,tsFid=null,tsSnap='',tsLoading=null,tsAt=0,tsVER=0,tsErr='';
const DEFCFG={lvH:8,start:'08:00',end:'16:30',brk:30,weekly:40,close:'19:00',closeF:'18:00',state:'HE',ded:'bank_first'};
const tsNorm=j=>{j=j&&typeof j==='object'?j:{};j.v=1;const c0=j.cfg||{};j.cfg=Object.assign({},DEFCFG,c0);if(c0.weekly==null&&+c0.monthly>0)j.cfg.weekly=r2(c0.monthly/4);j.people=j.people||{};j.att=j.att||{};j.leaves=Array.isArray(j.leaves)?j.leaves:[];return j};
async function tsLoad(force){if(!dfolder())throw new Error(X('لم يُحدد مجلد قاعدة البيانات','No database folder'));if(tsLoading)return tsLoading;if(!force&&TS&&Date.now()-tsAt<20000)return TS;
 tsLoading=(async()=>{if(!tsFid){const r=(await(await api(D+'?supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)&q='+encodeURIComponent(`'${dfolder()}' in parents and trashed=false and name='${TSN}'`),{cache:'no-store'})).json()).files||[];tsFid=r[0]?r[0].id:null}
  const j=tsFid?await(await api(D+'/'+tsFid+'?alt=media',{cache:'no-store'})).json():{};TS=tsNorm(j);tsSnap=tsFid?JSON.stringify(TS):'';tsAt=Date.now();tsVER++;tsErr='';return TS})().catch(e=>{tsErr=String(e&&e.message||e);throw e}).finally(()=>tsLoading=null);return tsLoading}
async function tsWrite(){const s=JSON.stringify(TS);if(s===tsSnap&&tsFid)return;
 if(tsFid)await api(UP+'/'+tsFid+'?uploadType=media&supportsAllDrives=true',{method:'PATCH',headers:{'Content-Type':'application/json'},body:s});
 else{const b='ts'+Date.now(),meta=JSON.stringify({name:TSN,parents:[dfolder()],mimeType:'application/json'});tsFid=(await(await api(UP+'?uploadType=multipart&supportsAllDrives=true&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body:`--${b}\r\nContent-Type: application/json\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${s}\r\n--${b}--`})).json()).id}
 tsSnap=s}
const refreshAll=()=>{tsDraw();if(!document.getElementById('tsx')&&tab==='home'&&!document.querySelector('.ov,.vw'))render()};
let tsQ=Promise.resolve();
function tsMut(fn,msg){const run=async()=>{try{await tsLoad(true);fn(TS);tsNorm(TS);tsVER++;await tsWrite();refreshAll();toast(msg||X('تم الحفظ ✓','Saved ✓'));return true}
 catch(e){toast(X('تعذّر الحفظ: ','Could not save: ')+(typeof errHint==='function'?errHint(e.message):e.message));try{await tsLoad(true)}catch(_){}refreshAll();return false}};const r=tsQ.then(run,run);tsQ=r.then(()=>{},()=>{});return r}
/* ================= German public holidays ================= */
const STATES={BW:'Baden-Württemberg',BY:'Bayern',BE:'Berlin',BB:'Brandenburg',HB:'Bremen',HH:'Hamburg',HE:'Hessen',MV:'Mecklenburg-Vorpommern',NI:'Niedersachsen',NW:'Nordrhein-Westfalen',RP:'Rheinland-Pfalz',SL:'Saarland',SN:'Sachsen',ST:'Sachsen-Anhalt',SH:'Schleswig-Holstein',TH:'Thüringen'};
const easter=y=>{const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=(h+l-7*m+114)%31+1;return ymd(y,mo,da)};
const HC={};
function hols(y,st){st=st||(TS?TS.cfg.state:'HE');const key=y+st;if(HC[key])return HC[key];const E=easter(y),m=new Map(),a=(d,ar,en)=>m.set(d,[ar,en]),is=(...l)=>l.includes(st);
 a(ymd(y,1,1),'رأس السنة','New Year');if(is('BW','BY','ST'))a(ymd(y,1,6),'عيد الغطاس','Epiphany');
 if(is('BE')||(is('MV')&&y>=2023))a(ymd(y,3,8),'يوم المرأة','Women’s Day');
 a(addD(E,-2),'الجمعة العظيمة','Good Friday');a(addD(E,1),'إثنين الفصح','Easter Monday');a(ymd(y,5,1),'عيد العمال','Labour Day');
 a(addD(E,39),'عيد الصعود','Ascension Day');a(addD(E,50),'إثنين العنصرة','Whit Monday');
 if(is('BW','BY','HE','NW','RP','SL'))a(addD(E,60),'عيد القربان','Corpus Christi');
 if(is('SL'))a(ymd(y,8,15),'انتقال العذراء','Assumption Day');if(is('TH')&&y>=2019)a(ymd(y,9,20),'يوم الطفل','Children’s Day');
 a(ymd(y,10,3),'يوم الوحدة الألمانية','German Unity Day');
 if(is('BB','MV','SN','ST','TH')||(is('HB','HH','NI','SH')&&y>=2018))a(ymd(y,10,31),'يوم الإصلاح','Reformation Day');
 if(is('BW','BY','NW','RP','SL'))a(ymd(y,11,1),'جميع القديسين','All Saints’ Day');
 if(is('SN')){let d=ymd(y,11,22);while(dow(d)!==2)d=addD(d,-1);a(d,'يوم التوبة','Day of Repentance')}
 a(ymd(y,12,25),'عيد الميلاد','Christmas Day');a(ymd(y,12,26),'ثاني أيام الميلاد','Boxing Day');return HC[key]=m}
const hName=s=>{const h=hols(+s.slice(0,4)).get(s);return h?h[L.lang==='en'?1:0]:''};
const isWork=s=>dow(s)<5&&!hName(s);
/* ================= calculation engine ================= */
const C=()=>TS.cfg,DAY=()=>tmn(C().end)-tmn(C().start)-C().brk;
const span=(s,e,b)=>{const a=tmn(s);let z=tmn(e);if(z<a)z+=1440;return Math.max(0,z-a-(b==null?C().brk:b))};
const prof=id=>TS&&TS.people[id]||null,tStart=p=>p&&p.startD?p.startD:p&&p.trackFrom?mFirst(p.trackFrom):'';
/* weekly model: required hours per week (person, else the global setting) spread over Mon–Fri */
const reqW=p=>(p&&(+p.wH||(+p.mH?r2(p.mH/4):0)))||+C().weekly||40;
const dayMin=p=>Math.round(reqW(p)*12);
/* value of one leave day taken from / owed to the balance (unpaid, comp): setting, default 8 h, never more than the daily share */
const LVM=p=>Math.min(Math.round((+C().lvH||8)*60),dayMin(p));
const monthReq=(p,m)=>{const st=tStart(p);return daysR(mFirst(m),mLast(m)).filter(d=>dow(d)<5&&(!st||d>=st)).length*dayMin(p)};
const closeOf=d=>(d&&dow(d)===4?C().closeF:C().close)||'23:55',clampT=(v,max)=>max&&tmn(v)>tmn(max)?max:v;
/* German Working Hours Act (ArbZG) checks for one logged day */
function law(id,d,a){const W=[];if(!a||!a.s||!a.e)return W;let g=tmn(a.e)-tmn(a.s);if(g<0)g+=1440;const b=+a.b||0,net=Math.max(0,g-b);
 if(net>600)W.push(['er','§3 ArbZG',X('أكثر من 10 ساعات عمل في اليوم (الحد الأقصى القانوني)','More than 10 h of work in a day (legal maximum)')]);
 else if(net>480)W.push(['wt','§3 ArbZG',X('أكثر من 8 ساعات: مسموح حتى 10 فقط إذا بقي المعدل 8 ساعات يومياً خلال 6 أشهر','Over 8 h: allowed up to 10 h only if the average stays at 8 h a day over 6 months')]);
 const need=net>540?45:net>360?30:0;if(b<need)W.push(['er','§4 ArbZG',X(`${clean(hm(net))} عمل تتطلب استراحة لا تقل عن ${need} دقيقة`,`${clean(hm(net))} of work requires a break of at least ${need} min`)]);
 if(id&&d){const rest=(e,s2)=>tmn(s2)+1440-tmn(e),pv=attAt(id,addD(d,-1)),nx=attAt(id,addD(d,1));
  if(pv&&rest(pv.e,a.s)<660)W.push(['er','§5 ArbZG',X('أقل من 11 ساعة راحة بعد دوام اليوم السابق','Less than 11 h rest after the previous day')]);
  if(nx&&rest(a.e,nx.s)<660)W.push(['er','§5 ArbZG',X('أقل من 11 ساعة راحة قبل دوام اليوم التالي','Less than 11 h rest before the next day')])}
 if(d&&(dow(d)===6||hName(d)))W.push(['wt','§9 ArbZG',X('عمل يوم أحد أو عطلة رسمية: مسموح فقط ضمن الاستثناءات (مثل الصيدليات) مع يوم راحة بديل','Work on a Sunday/public holiday: only allowed under exceptions (e.g. pharmacies) with a substitute rest day')]);
 return W}
const lawHtml=W=>W.map(([c,s2,t])=>`<div class="box ${c} lw"><b>${s2}</b> · ${t}</div>`).join('');
const lawBad=(id,d,a)=>law(id,d,a).some(w=>w[0]==='er');
const ORDER={bank_first:['comp','annual'],annual_first:['annual','comp'],annual:['annual'],bank:['comp']};
function allocate(type,list,al,bankMin,policy,dm){const kinds={},n={annual:0,comp:0,unpaid:0,sick:0};dm=dm||DAY();
 if(type==='sick'||type==='unpaid'){list.forEach(d=>{kinds[d]=type;n[type]++});return{kinds,...n}}
 const pol=policy||C().ded,mix=['bank_first','annual_first'].includes(pol);
 const ord=type==='comp'?(mix?['comp','annual']:['comp']):type==='annual'?(mix?['annual','comp']:['annual']):(ORDER[pol]||ORDER.bank_first),cap={annual:Math.max(0,Math.floor(al)),comp:Math.max(0,Math.floor(bankMin/dm))};
 list.forEach(d=>{const k=ord.find(x=>cap[x]>0)||'unpaid';if(k!=='unpaid')cap[k]--;kinds[d]=k;n[k]++});return{kinds,...n}}
const leaveDays=(a,b)=>{const all=daysR(a,b);return{list:all.filter(isWork),hol:all.filter(d=>dow(d)<5&&hName(d))}};
let IDX=null,IDXv=-1;const MS={};
const fresh=()=>{if(IDXv!==tsVER){IDX={};TS.leaves.forEach(l=>{const m=IDX[l.emp]||(IDX[l.emp]={});(l.list||[]).forEach(d=>m[d]={l,k:(l.kinds||{})[d]||'annual'})});IDXv=tsVER;for(const k in MS)delete MS[k]}};
const leaveAt=(id,d)=>{fresh();return(IDX[id]||{})[d]},attAt=(id,d)=>(TS.att[id]||{})[d];
function dayInfo(id,d){const p=prof(id);if(!p)return{k:'pre',min:0};
 /* before the start (settlement): keep the old entries visible as a locked archive, they are already included in the opening balance */
 if(tStart(p)&&d<tStart(p)){const a=attAt(id,d),L1=leaveAt(id,d);return a||L1?{k:'arch',min:0,a,old:a?span(a.s,a.e,a.b):0,lk:L1&&L1.k,lvA:L1&&L1.l}:{k:'pre',min:0}}const DM=dayMin(p),h=hName(d),we=dow(d)>=5,lv=leaveAt(id,d),a=attAt(id,d);
 if(lv&&!we&&!h)return{k:lv.k,min:lv.k==='unpaid'?DM-LVM(p):DM,lv:lv.l};
 if(a){const min=span(a.s,a.e,a.b);return{k:min>=DM?'work':'short',min,a}}
 if(h&&!we)return{k:'hol',min:DM,h};
 if(we)return{k:'we',min:0};
 if(d<today())return{k:'absent',min:0};
 return{k:'none',min:0}}
/* a day counts (requirement and credit) once it has passed – today only when something is logged/booked */
const elapsed=(id,d)=>{const T=today();return d<T||(d===T&&!!(attAt(id,d)||leaveAt(id,d)))};
function monthStat(id,m){fresh();const key=id+'|'+m+'|'+today();if(MS[key])return MS[key];const p=prof(id)||{},pre=!p.trackFrom||m<p.trackFrom,full=pre?0:monthReq(p,m),st=tStart(p),DM=dayMin(p);let cr=0,lost=0,req=0;const n={work:0,short:0,absent:0,annual:0,comp:0,sick:0,hol:0,unpaid:0};
 if(!pre)daysR(mFirst(m),mLast(m)).forEach(d=>{if(!elapsed(id,d))return;const x=dayInfo(id,d);if(dow(d)<5&&(!st||d>=st))req+=DM;cr+=x.min;if(x.k==='unpaid')lost+=LVM(p);if(n[x.k]!=null)n[x.k]++});return MS[key]={cr,req,full,diff:cr-req,n,pre,lost}}
const usedKinds=(id,k,yr)=>TS.leaves.filter(l=>l.emp===id).reduce((s,l)=>s+Object.entries(l.kinds||{}).filter(([d,v])=>v===k&&(!yr||d.startsWith(yr))&&d>=(tStart(prof(id))||'')).length,0);
const compMin=(id,f)=>TS.leaves.filter(l=>l.emp===id).reduce((s,l)=>s+Object.entries(l.kinds||{}).filter(([d,v])=>v==='comp'&&f(d)&&d>=(tStart(prof(id))||'')).length*LVM(prof(id)),0);
/* overtime balance at the start of month m = opening balance + every completed month's difference − comp leave taken before m */
/* ===== week engine: the week (Mon–Sun) is the unit; a week shared by two months is one complete week ===== */
const wkOf=d=>addD(d,-dow(d));
function weekStat(id,k){fresh();const key='w|'+id+'|'+k+'|'+today();if(MS[key])return MS[key];const p=prof(id),st=tStart(p),DM=dayMin(p),ds=daysR(k,addD(k,6));let R0=0,plan=0,cr=0,act=0,lost=0,el=0;const n={work:0,short:0,absent:0,annual:0,comp:0,sick:0,hol:0,unpaid:0};
 ds.forEach(d=>{const w=dow(d)<5&&(!st||d>=st);if(w)plan+=DM;if(!elapsed(id,d))return;el++;if(w)R0+=DM;const x=dayInfo(id,d);cr+=x.min;if(x.a)act+=span(x.a.s,x.a.e,x.a.b);if(x.k==='unpaid')lost+=LVM(p);if(n[x.k]!=null)n[x.k]++});
 const comp=compMin(id,d=>d>=k&&d<=ds[6]);return MS[key]={k,ds,kw:isoW(k),R:R0,plan,cr,act,comp,diff:cr-R0,net:cr-R0-comp,lost,n,future:!el&&plan>0,part:el>0&&R0<plan,shared:ds[0].slice(0,7)!==ds[6].slice(0,7)}}
/* balance at the start of week k = opening balance + net of every earlier week since tracking start */
function balBefore(id,k){const p=prof(id);if(!p||!p.trackFrom)return 0;fresh();const key='b|'+id+'|'+k+'|'+today();if(MS[key]!=null)return MS[key];const k0=wkOf(tStart(p));let b=(+p.bank0||0)-compMin(id,d=>d<k0),i=0;for(let w=k0;w<k&&i<3000;w=addD(w,7),i++)b+=weekStat(id,w).net;return MS[key]=b}
/* hours available for a leave starting on day d = balance at the start of its week − comp already booked from that week on */
const bankFor=(id,d)=>{const k=wkOf(d);return balBefore(id,k)-compMin(id,x=>x>=k)};
const bankAt=(id,m)=>balBefore(id,wkOf(mFirst(m)));
/* balance today = start of this month + this month so far − comp days booked from this month on (+ = hours I have, − = hours I owe) */
const bankNow=id=>{const k=wkOf(today());return balBefore(id,k)+weekStat(id,k).net-compMin(id,d=>d>addD(k,6))};
function anniv(p,after){const md=p.renew||(p.hire?p.hire.slice(5):'');if(!md)return'';let y=+after.slice(0,4);for(let i=0;i<300;i++,y++){let d=y+'-'+md;if(md==='02-29'&&dim(y,2)<29)d=y+'-02-28';if(d>after)return d}return''}
function accr(p){const T=today();if(!p||!(p.renew||p.hire)||!p.trackFrom||!(+p.alYear>0))return{n:0,next:p?anniv(p,T):''};let last=addD(tStart(p),-1),d,n=0,i=0;while((d=anniv(p,last))&&d<=T&&i++<200){if(p.renew||d>p.hire)n++;last=d}return{n,next:d||''}}
const alLeft=id=>{const p=prof(id);if(!p)return 0;return r2((+p.al0||0)+accr(p).n*(+p.alYear||0)-usedKinds(id,'annual'))};
/* annual leave: available today (taken up to today deducted) and booked from tomorrow on */
const alBooked=id=>{const p=prof(id),T=today(),st=tStart(p)||'';return TS.leaves.filter(l=>l.emp===id).reduce((s,l)=>s+Object.entries(l.kinds||{}).filter(([d,v])=>v==='annual'&&d>T&&d>=st).length,0)};
const alNow=id=>r2(alLeft(id)+alBooked(id));
const compBooked=id=>compMin(id,d=>d>today());
const bankToday=id=>bankNow(id)+compBooked(id);
const alTxt=id=>{const b=alBooked(id);return iso(alNow(id))+(b?` <span class="mu" style="font-size:11px">(${X('بعد المحجوز ','after booked ')}${iso(alLeft(id))})</span>`:'')};
const sickUsed=id=>{const p=prof(id),y=today().slice(0,4);return usedKinds(id,'sick',y)+(p&&p.trackFrom&&p.trackFrom.slice(0,4)===y?+p.sick0||0:0)};
/* month view = all weeks that touch the month, each counted complete */
function stat(id,m){const p=prof(id);if(!p||!p.trackFrom||m<p.trackFrom)return{pre:true,cr:0,req:0,full:0,diff:0,before:0,after:0,comp:0,cov:0,lost:0,n:{},weeks:[],ok:true};
 const W=[];for(let k=wkOf(mFirst(m));k<=mLast(m);k=addD(k,7))W.push(weekStat(id,k));const before=balBefore(id,W[0].k),n={work:0,short:0,absent:0,annual:0,comp:0,sick:0,hol:0,unpaid:0};let req=0,cr=0,full=0,comp=0,lost=0,B=before;
 const weeks=W.map(w=>{req+=w.R;cr+=w.cr;full+=w.plan;comp+=w.comp;lost+=w.lost;Object.keys(n).forEach(x=>n[x]+=w.n[x]||0);const carry=B;B+=w.net;return Object.assign({},w,{carry,after:B})});
 const diff=cr-req,cov=diff<0?Math.min(-diff,Math.max(0,before-comp)):0;return{pre:false,cr,req,full,diff,before,after:B,comp,cov,lost,n,weeks,ok:B>=0}}
function simulate(m,a,b,bankH,al,p){const D=dayMin(p),wd=daysR(mFirst(m),mLast(m)).filter(isWork),{list:all,hol}=leaveDays(a,b),list=all.filter(d=>d.startsWith(m)),A=allocate('regular',all,al,bankH*60,null,D),inM={annual:0,comp:0,unpaid:0};
 list.forEach(d=>inM[A.kinds[d]]++);const outside=wd.filter(d=>!list.includes(d)),hd=daysR(mFirst(m),mLast(m)).filter(d=>dow(d)<5&&hName(d)).length,cr=(inM.annual+inM.comp+outside.length+hd)*D,req=monthReq(p,m);
 return{list,all,hol,A,inM,outside,hd,cr,req,diff:cr-req,alAfter:al-A.annual}}
/* weekly breakdown of a month: required, carried balance, credited, remaining, balance (requirement and overtime carry on) */
const isoW=s0=>{const d=s2d(addD(s0,3-dow(s0))),y=new Date(d.getFullYear(),0,4,12);return 1+Math.round(((d-y)/864e5-3+((y.getDay()+6)%7))/7)};
const dm2=d=>+d.slice(8)+'/'+(+d.slice(5,7));
function weeksHtml(id,m,pdf){const s=stat(id,m);if(s.pre)return'';const W=s.weeks,H=pdf?(v=>clean(v)):(v=>v),mu=pdf?'sm':'mu',cl=v=>v<0?'er':v>0?'ok':'';
 const other=w=>{const o=w.ds.find(d=>!d.startsWith(m));return o?fmt({month:'long'}).format(s2d(o)):''};
 const rows=W.map(w=>{const st=!w.plan?`<span class="${mu}">—</span>`:w.future?`<span class="${mu}">${X('قادم','Upcoming')}</span>`:w.part?`<span class="${mu}">${X('جارٍ','Running')}</span>`:w.diff>=0?`<span class="ok">✓ ${X('تحقق','Reached')}</span>`:`<span class="er">${X('نقص','Short')}</span>`;
  return`<tr class="${w.future?'fut':''}${w.shared?' shr':''}"><td><b>${pdf?X('أسبوع ','Week '):''}${iso(w.kw)}</b>${w.act>3600?` <span class="er" title="§3 ArbZG">⚠</span>`:w.act>2880?` <span class="wt" title="§3 ArbZG">⚠</span>`:''}<div class="${mu}">${pdf?H(dshort(w.ds[0]))+'–'+H(dshort(w.ds[6])):iso(dm2(w.ds[0])+'–'+dm2(w.ds[6]))}</div>${w.shared?`<div class="shn">↔ ${X('مشترك مع ','shared with ')}${other(w)}</div>`:''}</td>
  ${w.future?`<td>${H(hm(w.plan))}</td><td colspan="2">${st}</td><td class="${cl(w.carry)}">${H(sg(w.carry))}</td><td class="${cl(w.after)}">${H(sg(w.after))}</td>`:
  `<td>${H(hm(w.part?w.R:w.plan))}${w.part?`<div class="${mu}">${X('من ','of ')}${H(hm(w.plan))}</div>`:''}</td><td>${H(hm(w.cr))}${w.comp?`<div class="${mu}">−${H(hm(w.comp))} ⏱</div>`:''}</td><td class="${cl(w.diff)}"><b>${H(sg(w.diff))}</b><div>${st}</div></td><td class="${cl(w.carry)}">${H(sg(w.carry))}</td><td class="${cl(w.after)}"><b>${H(sg(w.after))}</b></td>`}</tr>`}).join('');
 const th=`<tr><th>${X('الأسبوع','Week')}</th><th>${X('المطلوب','Required')}</th><th>${X('المنجز','Credited')}</th><th>${X('فرق الأسبوع','Week ±')}</th><th>${X('المنقول','Carried')}</th><th>${X('الرصيد','Balance')}</th></tr>`;
 const cw=W.find(w=>w.part),need=cw?Math.max(0,cw.plan-cw.R-Math.max(0,cw.after)):0;
 const note=X(`الحساب أسبوعي: المطلوب ${r2(reqW(prof(id)))} ساعة في كل أسبوع (الإثنين–الأحد، ${clean(hm(dayMin(prof(id))))} لكل يوم عمل). الأسبوع المشترك بين شهرين يُحسب أسبوعاً كاملاً مرة واحدة ويظهر في الشهرين. تُحسب الأيام التي مضت فقط. فائض كل أسبوع يُضاف إلى الرصيد، ونقصه يُستقطع منه في الأسابيع التالية بشكل تراكمي. الرصيد الموجب = ساعات متراكمة لك، والسالب = ساعات عليك يجب تعويضها.`,`Weekly calculation: ${r2(reqW(prof(id)))} h required every week (Mon–Sun, ${clean(hm(dayMin(prof(id))))} per workday). A week shared by two months is one complete week, counted once and shown in both months. Only days that have passed count. Each week's surplus is added to the balance, a shortfall is deducted from it in the following weeks, cumulatively. Positive = hours in your favour, negative = hours you owe.`)+(cw&&need?X(` · المتبقي في الأسبوع الحالي بعد احتساب الرصيد: ${clean(hm(need))}`,` · Still needed this week after the balance: ${clean(hm(need))}`):'');
 return pdf?`<h3>${X('الأسابيع','Weeks')}</h3><table><thead>${th}</thead><tbody>${rows}</tbody></table><p class="sm">${note}</p>`
  :`<div class="card"><b>${X('الأسابيع في ','Weeks in ')}${mtitle(m)}</b><div class="tw"><table class="t wk">${th}${rows}</table></div><p class="mu" style="margin:8px 0 0">${note}</p></div>`}
/* ================= UI state ================= */
let who='',ym=curM(),sub='cal',SIM=null,pick=null;
const pickable=d=>{const x=dayInfo(who,d);return canEdit(who)&&x.k!=='pre'&&x.k!=='arch'&&!x.lv};
/* super admin = the member flagged superAdmin in AFS Family (index.html superAdm()) */
const sup=()=>{try{if(typeof superAdm==='function')return!!superAdm()}catch(_){}return false},supMail=()=>((F&&F.members||[]).find(m=>m.superAdmin)||{}).email||'';
const tsNote=(to,text)=>{try{to=[...new Set(to)].filter(e=>e&&e!==me);if(to.length&&typeof mut==='function')mut(()=>{},{k:'msg',a:[nm(me),text],to})}catch(_){}};
const locked=p=>!!(p&&p.settle&&p.settle.st==='ok');
const canEdit=id=>id===me||adm(),people=()=>(F&&F.members||[]).filter(m=>!m.blocked&&(adm()||m.email===me));
const KC={arch:'var(--mu)',lx:'var(--er)',work:'var(--ok)',short:'var(--wt)',absent:'var(--er)',annual:'var(--an)',comp:'var(--cp)',sick:'var(--sk)',hol:'var(--ho)',unpaid:'var(--er)'};
const KN={work:['دوام كامل','Full day'],short:['أقل من المطلوب','Short day'],absent:['غياب / بدون تسجيل','Absent / not logged'],annual:['إجازة سنوية','Annual leave'],comp:['من الساعات المتراكمة','From overtime'],sick:['إجازة مرضية','Sick leave'],hol:['عطلة رسمية','Public holiday'],unpaid:['بدون راتب / غير مغطاة (دين)','Unpaid / uncovered (owed)'],pre:['قبل بدء الحساب','Before tracking start'],arch:['🔒 أرشيف (قبل الحساب النهائي)','🔒 Archive (before settlement)'],lx:['مخالفة لقانون ساعات العمل','Working-hours law issue'],we:['عطلة نهاية الأسبوع','Weekend'],none:['لم يُسجَّل بعد','Not logged yet']};
const kn=k=>X(...(KN[k]||[k,k]));
const LVI={annual:'🌴',comp:'⏱',sick:'🤒',unpaid:'💸',regular:'🗓'};
const LTY={unpaid:['إجازة بدون راتب (تُحسب دَيناً يُعوَّض)','Unpaid leave (counts as hours owed)'],regular:['إجازة (حسب ترتيب الاستقطاع)','Leave (deduction order)'],annual:['إجازة سنوية','Annual leave'],comp:['إجازة تعويضية (من المتراكم)','Comp. leave (overtime)'],sick:['إجازة مرضية','Sick leave']};
const DED={bank_first:['من المتراكم أولاً ثم السنوية','Overtime first, then annual'],annual_first:['من السنوية أولاً ثم المتراكم','Annual first, then overtime'],annual:['من السنوية فقط','Annual leave only'],bank:['من المتراكم فقط','Overtime only']};
const legend=(ks=['work','short','absent','annual','comp','unpaid','sick','hol'])=>`<div class="lg">${ks.map(k=>`<span><i style="background:${KC[k]}"></i>${kn(k)}</span>`).join('')}</div>`;
const navA=()=>L.lang==='en'?['‹','›']:['›','‹'];
const CELL={absent:'✕',annual:'🌴',comp:'⏱',sick:'🤒',unpaid:'💸',hol:'🏛'};
function calGrid(m,cell){const y=+m.slice(0,4),mo=+m.slice(5,7),f=dow(mFirst(m)),T=today(),out=[];
 const H=[0,1,2,3,4,5,6].map(i=>`<div class="h">${fmt({weekday:'short'}).format(new Date(2024,0,1+i,12))}</div>`).join('');
 for(let i=0;i<f;i++)out.push('<div></div>');
 for(let d=1;d<=dim(y,mo);d++){const s=ymd(y,mo,d),c=cell(s);out.push(`<div class="d ${c.cls||''}${s===T?' today':''}" data-tsd="${s}"><b>${d}</b><span class="dv">${c.html||''}</span></div>`)}
 return`<div class="cal">${H}${out.join('')}</div>`}
function rangePicker(box,o){let vm=(o.a||o.start||today()).slice(0,7),a=o.a||'',b=o.b||'',step=a&&!b?'to':'from';
 const draw=()=>{const[l,r]=navA(),lo=a&&b?(a<b?a:b):a,hi=a&&b?(a<b?b:a):a;
  box.innerHTML=`<div class="mnav"><button type="button" class="nb" data-pm="-1">${l}</button><b>${mtitle(vm)}</b><button type="button" class="nb" data-pm="1">${r}</button></div>`+
  calGrid(vm,d=>{const c=o.mark?o.mark(d):{cls:dow(d)>=5?'we':hName(d)?'hol':''};let cls=c.cls||'';if(lo&&d>=lo&&d<=(hi||lo))cls+=' sel';return{cls,html:c.html||(hName(d)&&dow(d)<5?CELL.hol:'')}})+
  `<div class="mu" style="margin-top:8px">${lo?`📅 <b>${rng(lo,hi)}</b>`:X('اختر يوم البداية ثم يوم النهاية','Pick the first day, then the last day')}</div>`;
  box.querySelectorAll('[data-pm]').forEach(x=>x.onclick=()=>{vm=addM(vm,+x.dataset.pm);draw()});
  box.querySelectorAll('[data-tsd]').forEach(x=>x.onclick=()=>{const d=x.dataset.tsd;if(step==='from'){a=d;b='';step='to'}else{if(d<a){b=a;a=d}else b=d;step='from'}draw();o.on&&o.on(a,b||a)})};
 draw();return{get:()=>[a,b||a],redraw:draw}}
function tsSheet(title,body){const o=sheet(`<div class="tsw" dir="${L.lang==='en'?'ltr':'rtl'}"><div class="shd"><h2>${title}</h2><button type="button" class="ib tsx" aria-label="close">✕</button></div>${body}</div>`);o.querySelector('.tsx').onclick=()=>o.remove();return o}
/* ================= views ================= */
const SUBS=[['cal','📅',['التقويم','Calendar']],['lv','🌴',['الإجازات','Leave']],['rep','📊',['التقرير','Report']],['sim','🧮',['المحاكاة','Simulator']],['set','⚙️',['الضبط','Settings']]];
function header(){const P=people(),[l,r]=navA();
 return`<div class="tbar">${ic('⏱','lg2')}<div style="flex:1;min-width:0"><b class="ttl">${X('التايم شيت','Timesheet')}</b>
 ${P.length>1?`<select id="tsWho" class="who">${P.map(m=>`<option value="${esc(m.email)}" ${m.email===who?'selected':''} translate="no">${esc(m.name)}${TS&&TS.people[m.email]?'':' — '+X('غير مضبوط','not set')}</option>`).join('')}</select>`:`<div class="mu" translate="no">${esc(nm(who))}</div>`}</div>
 <button id="tsRs" class="ib" title="${X('تحديث البيانات','Refresh')}" aria-label="refresh">↻</button><button id="tsClose" class="ib" aria-label="close">✕</button></div>
 <div class="stabs">${SUBS.map(([k,i,n])=>`<button data-sub="${k}" class="${sub===k?'on':''}">${ic(i)}<span>${X(...n)}</span></button>`).join('')}</div>
 ${['cal','rep'].includes(sub)?`<div class="mnav"><button class="nb" data-tm="-1">${l}</button><b>${mtitle(ym)}</b><button class="nb" data-tm="1">${r}</button></div>`:''}`}
const setupCard=()=>`<div class="card"><b>${X('لم تُضبط بيانات التايم شيت لهذا الشخص بعد','No timesheet profile for this person yet')}</b><p class="mu">${X('أدخل تاريخ التعيين، وشهر بدء الحساب، والرصيد الافتتاحي من الساعات والإجازات.','Enter the hire date, the start month and the opening balances.')}</p>${canEdit(who)?`<button class="p wide" data-sub="set">${ic('⚙️')}${X('ضبط البيانات','Set up')}</button>`:''}</div>`;
function statCard(id,m){const s=stat(id,m),p=prof(id);if(s.pre){const A2=daysR(mFirst(m),mLast(m)).map(d=>dayInfo(id,d)).filter(x=>x.k==='arch'),hrs=A2.reduce((t,x)=>t+x.old,0),nl=A2.filter(x=>x.lk).length;
  return`<div class="card"><p class="mu" style="margin:0">${kn('pre')} (${p&&tStart(p)?dfull(tStart(p)):'—'})</p>${A2.length?`<div class="box arc">🔒 ${X('أرشيف محفوظ: ','Archive kept: ')}${iso(A2.length-nl)} ${X('يوم مسجّل','logged days')} = <b>${hm(hrs)}</b>${nl?` · ${iso(nl)} ${X('يوم إجازة','leave days')}`:''}<br><span class="mu">${X('محسوب ضمن الحساب النهائي، ولا يُحتسب مرة ثانية.','Included in the final settlement, not counted again.')}</span></div>`:''}</div>`}
 return`<div class="card"><div class="g3"><div class="kpi"><b>${hm(s.cr)}</b><span>${X('المنجز (أسابيع الشهر)','Credited (weeks)')}</span></div><div class="kpi"><b>${hm(s.req)}</b><span>${m===curM()?X('المطلوب حتى اليوم','Required so far'):X('المطلوب','Required')}</span></div><div class="kpi"><b class="${s.diff<0?'er':'ok'}">${sg(s.diff)}</b><span>${X('الفرق','Difference')}</span></div></div>
 <div class="box bal ${s.after<0?'er':'ok'}"><span>${m===curM()?X('رصيد ساعاتي الآن','My hours balance now'):X('الرصيد في نهاية الشهر','Balance at month end')}</span><b>${sg(s.after)}</b><span>${s.after<0?X('ساعات عليّ (دَين) يجب تعويضها','hours I owe – to be made up'):X('ساعات متراكمة لي','hours in my favour')}</span></div>
 ${s.before<0?`<div class="box er"><b>${X('المطلوب منك في أسابيع هذا الشهر','Required from you in this month’s weeks')}</b><br>${hm(s.full)} ${X('الرسمي','regular')} + ${hm(-s.before)} ${X('دين منقول (نقص سابق / إجازة بدون راتب)','carried debt (earlier shortfall / unpaid leave)')} = <b>${hm(s.full-s.before)}</b></div>`:s.before>0?`<div class="box ok" style="font-weight:400">${X('لديك ','You have ')}${hm(s.before)}${X(' ساعات متراكمة تغطي أي نقص في هذه الأسابيع، أو تُستخدم إجازةً تعويضية.',' banked hours that cover any shortfall in these weeks or can be taken as comp. leave.')}</div>`:''}
 ${s.full&&s.full!==s.req?`<div class="kv"><span>${X('مطلوب أسابيع الشهر كاملة','Full requirement of these weeks')}</span><b>${hm(s.full)}</b></div>`:''}
 ${s.cov?`<div class="kv"><span>${X('عُوِّض من الساعات المتراكمة','Covered from overtime')}</span><b class="wt">${hm(s.cov)}</b></div>`:''}${s.lost?`<div class="kv"><span>${X('خُصم بسبب أيام غير مغطاة','Lost to uncovered days')}</span><b class="er">${hm(-s.lost)}</b></div>`:''}
 <div class="kv"><span>${X('الرصيد المنقول (قبل أول أسبوع)','Carried in (before first week)')}</span><b class="${s.before<0?'er':'ok'}">${sg(s.before)}</b></div>${s.comp?`<div class="kv"><span>${X('إجازة تعويضية في هذا الشهر','Comp. leave this month')}</span><b class="wt">${hm(-s.comp)}</b></div>`:''}<div class="kv"><span>${X('الرصيد بعد الشهر','Balance after month')}</span><b class="${s.after<0?'er':'ok'}">${sg(s.after)}</b></div>
 <div class="kv"><span>${X('الإجازة السنوية المتبقية','Annual leave left')}</span><b>${alTxt(id)} ${X('يوم','d')}</b></div><div class="kv"><span>${X('المرضية هذه السنة','Sick days this year')}</span><b>${sickUsed(id)}${p.sickMax?' / '+p.sickMax:''}</b></div>
 <div class="mu" style="margin-top:6px">${Object.keys(s.n).filter(k=>s.n[k]).map(k=>kn(k)+' '+s.n[k]).join(' · ')}</div></div>`}
function vCal(){if(!prof(who))return setupCard();
 const pb=pick?`<div class="card pbar"><div class="row"><b style="flex:1">${X('اختيار عدة أيام','Select several days')}: ${pick.size}</b><button id="pkX" class="ib" aria-label="cancel">✕</button></div><p class="mu">${X('اضغط على الأيام في التقويم لتحديدها ثم سجّلها بنفس التوقيت.','Tap days on the calendar, then log them with the same times.')}</p>
 <div class="g2 btn2"><button id="pkWk">${ic('\u2705')}<span>${X('أيام العمل حتى اليوم','Workdays up to today')}</span></button><button class="p" id="pkGo" ${pick.size?'':'disabled'}>${ic('\u23F1')}<span>${X('تسجيل المحدد','Log selected')}</span></button></div></div>`:'';
 return`${pb}<div class="card">${calGrid(ym,d=>{const x=dayInfo(who,d);return{cls:x.k+(pick&&pick.has(d)?' sel':'')+(x.a&&lawBad(who,d,x.a)?' lx':''),html:x.k==='arch'?(x.old?hm(x.old):(CELL[x.lk]||'🔒')):x.k==='work'||x.k==='short'?hm(x.min):x.k==='unpaid'?hm(-LVM(prof(who))):(CELL[x.k]||'')}})}${legend(['work','short','absent','annual','comp','unpaid','sick','hol','lx','arch'])}</div>
 ${canEdit(who)?`<div class="g3 btn3"><button class="p" id="tsTable">${ic('📝')}<span>${X('الشهر كجدول','Month table')}</span></button><button id="tsPick" class="${pick?'on':''}">${ic('☑️')}<span>${X('عدة أيام','Several days')}</span></button><button id="tsLv">${ic('🌴')}<span>${X('تسجيل إجازة','Record leave')}</span></button></div>`:''}${statCard(who,ym)}${weeksHtml(who,ym)}`}
function lvBreak(id){const p=prof(id),S=p.settle,ac=accr(p),used=r2((+p.al0||0)+ac.n*(+p.alYear||0)-alNow(id)),bk=alBooked(id),cb=compBooked(id),T=today();
 const fut=TS.leaves.filter(l=>l.emp===id&&l.list.some(d=>d>T)).map(l=>{const n={annual:0,comp:0,unpaid:0,sick:0};Object.entries(l.kinds||{}).forEach(([d,v])=>{if(d>T)n[v]++});return`<div class="mu">• ${rng(l.from,l.to)}: ${['annual','comp','unpaid','sick'].filter(k=>n[k]).map(k=>LVI[k]+' '+n[k]).join(' + ')}</div>`}).join('');
 return`${S&&S.st==='pending'?`<div class="box wt">⏳ ${X('الحساب النهائي بانتظار اعتماد السوبر أدمن – الأرقام أدناه لم تتغير بعد ولن تتغير حتى الاعتماد.','The final settlement awaits super admin approval – the figures below are unchanged until it is approved.')}</div>`:''}
 <details class="card inner" open><summary>${X('تفصيل الإجازة السنوية والساعات','Annual leave & hours breakdown')}</summary>
 <div class="kv"><span>${S&&S.st==='ok'?X('من الحساب النهائي','From the final settlement')+' ('+dfull(S.d)+')':X('الرصيد الافتتاحي','Opening balance')}</span><b>${iso(+p.al0||0)}</b></div>
 ${ac.n?`<div class="kv"><span>${X('تجديدات سنوية منذ البداية','Renewals since start')}</span><b>+${iso(ac.n*(+p.alYear||0))}</b></div>`:''}
 <div class="kv"><span>${X('مأخوذة حتى اليوم','Taken up to today')}</span><b>${iso(used?'−'+used:0)}</b></div>
 <div class="kv"><span><b>${X('المتوفرة حتى اليوم','Available today')}</b></span><b class="ok">${iso(alNow(id))}</b></div>
 ${bk?`<div class="kv"><span>${X('محجوزة لاحقاً','Booked ahead')}</span><b class="wt">−${iso(bk)}</b></div><div class="kv"><span>${X('بعد الإجازات المحجوزة','After booked leave')}</span><b>${iso(alLeft(id))}</b></div>`:''}
 <div class="kv"><span>${X('رصيد الساعات حتى اليوم','Hours balance today')}</span><b class="${bankToday(id)<0?'er':'ok'}">${sg(bankToday(id))}</b></div>
 ${cb?`<div class="kv"><span>${X('ساعات محجوزة لإجازة تعويضية قادمة','Hours booked for upcoming comp. leave')}</span><b class="wt">−${hm(cb)}</b></div><div class="kv"><span>${X('بعد المحجوز','After booked')}</span><b>${sg(bankNow(id))}</b></div>`:''}
 ${fut?`<div style="margin-top:6px"><b>${X('الإجازات القادمة المحجوزة','Upcoming booked leave')}</b>${fut}</div>`:''}</details>`}
function vLv(){if(!prof(who))return setupCard();const L2=TS.leaves.filter(l=>l.emp===who).sort((a,b)=>a.from<b.from?1:-1),b=bankNow(who),p=prof(who);
 return`<div class="card"><div class="g3"><div class="kpi">${ic('🌴')}<b>${iso(alNow(who))}</b><span>${X('السنوية المتبقية','Annual left')}</span></div><div class="kpi">${ic('⏱')}<b>${sg(bankToday(who))}</b><span>${X('المتراكم','Overtime')}</span></div><div class="kpi">${ic('🤒')}<b>${sickUsed(who)}${p.sickMax?'/'+p.sickMax:''}</b><span>${X('المرضية','Sick')}</span></div></div>
 ${lvBreak(who)}
 <div class="mu" style="margin-top:8px">${X('ترتيب الاستقطاع','Deduction order')}: <b>${X(...DED[C().ded])}</b> · ${X('الإضافة السنوية القادمة','Next annual addition')}: <b>${(n=>n?dfull(n)+' (+'+p.alYear+')':'—')(accr(p).next)}</b></div>
 ${canEdit(who)?`<button class="p wide" id="tsLv" style="margin-top:10px">${ic('🌴')}${X('تسجيل إجازة','Record leave')}</button>`:''}</div>
 ${L2.map(l=>{const n={annual:0,comp:0,unpaid:0,sick:0};Object.values(l.kinds||{}).forEach(v=>n[v]++);return`<div class="card"><div class="row">${ic(LVI[l.type]||'🗓')}<b style="flex:1">${X(...(LTY[l.type]||LTY.regular))}</b><b>${rng(l.from,l.to)}</b></div>
 <div class="kv"><span>${l.list.length} ${X('يوم عمل','workdays')}</span><b>${['annual','comp','unpaid','sick'].filter(k=>n[k]).map(k=>`<span style="color:${KC[k]}">${LVI[k]} ${n[k]}</span>`).join(' + ')}</b></div>${l.note?`<div class="mu">${esc(l.note)}</div>`:''}
 ${canEdit(who)?`<button class="e wide" data-lvdel="${l.id}" style="margin-top:6px">${X('حذف الإجازة (يعيد الرصيد)','Delete leave (restores balance)')}</button>`:''}</div>`}).join('')||`<p class="mu">${X('لا توجد إجازات مسجلة.','No leave recorded.')}</p>`}`}
function vRep(){if(!prof(who))return setupCard();let h=statCard(who,ym)+`<div class="g2 btn2"><button class="p" id="tsPdf">${ic('🖨')}<span>${X('التقرير الشهري PDF','Monthly report PDF')}</span></button><button id="tsWa">${ic('💬')}<span>${X('مشاركة','Share')}</span></button></div>`;
 if(adm()){const R=(F.members||[]).filter(m=>prof(m.email)).map(m=>({m,s:stat(m.email,ym)})).filter(r=>!r.s.pre);if(R.length>1)h+=`<div class="card"><b>${X('ملخص الجميع','Everyone')}</b><div class="tw"><table class="t"><tr><th>${X('الاسم','Name')}</th><th>${X('المحتسب','Credited')}</th><th>${X('المطلوب','Req.')}</th><th>${X('الفرق','Diff.')}</th><th>${X('الرصيد','Balance')}</th><th>${X('سنوية','Annual')}</th></tr>${R.map(({m,s})=>`<tr><td translate="no">${esc(m.name)}</td><td>${hm(s.cr)}</td><td>${hm(s.req)}</td><td class="${s.diff<0?'er':'ok'}">${sg(s.diff)}</td><td>${sg(s.after)}</td><td>${iso(alNow(m.email))}</td></tr>`).join('')}</table></div></div>`}
 return h}
const calcNote=()=>X(`القاعدة: الساعات المطلوبة أسبوعياً ${C().weekly} ساعة (أو حسب الشخص) موزعة على 5 أيام = ${hm(C().weekly*12)} لكل يوم عمل. المطلوب الشهري = أيام الإثنين–الجمعة في الشهر × الحصة اليومية. الإجازة المغطاة والمرضية والعطل الرسمية تُحسب بالحصة اليومية، وغير المغطاة = 0. الفائض يتراكم ويُرحَّل، والنقص يُعوَّض من الرصيد أو يُرحَّل كمطلوب للأسابيع والأشهر التالية. الإغلاق ${C().close}، والجمعة ${C().closeF}. تنبيهات قانون ساعات العمل الألماني (ArbZG): 10 ساعات حداً أقصى يومياً، استراحة 30 دقيقة لأكثر من 6 ساعات و45 لأكثر من 9، و11 ساعة راحة بين يومي عمل.`,`Rule: ${C().weekly} required hours a week (or per person) spread over 5 days = ${hm(C().weekly*12)} per workday. Monthly target = Mon–Fri days of the month × daily share. Covered leave, sick days and public holidays count the daily share; uncovered = 0. Surplus carries over; shortfalls are covered from the balance or carried on to the next weeks and months. Closing ${C().close}, Friday ${C().closeF}. German Working Hours Act (ArbZG) checks: max 10 h a day, 30 min break above 6 h and 45 min above 9 h, 11 h rest between workdays.`);
function vSim(){const p=prof(who);if(!SIM)SIM={a:'',b:'',bank:p?r2(bankNow(who)/60):16,al:p?alLeft(who):13,w:140,b2:42};
 return`<div class="card"><b>${X('محاكاة الإجازة (نفس حساب التايم شيت)','Leave simulation (same engine)')}</b><div class="kv"><span>${X('ترتيب الاستقطاع','Deduction order')}</span><b>${X(...DED[C().ded])}</b></div><div class="kv"><span>${X('الولاية','State')}</span><b>${STATES[C().state]}</b></div>
 <div class="card inner" id="srp"></div><div class="g2">${fld(X('الساعات المتراكمة (ساعة)','Overtime (h)'),`<input type="text" autocomplete="off" id="sb" value="${SIM.bank}" step="0.5" inputmode="decimal">`)}${fld(X('الإجازة المتبقية (يوم)','Annual left (days)'),`<input type="text" autocomplete="off" id="sa" value="${SIM.al}" step="0.5" inputmode="decimal">`)}</div>
 ${p?`<button id="sMine" class="wide">${X('استخدام بيانات ','Use data of ')}<span translate="no">${esc(nm(who))}</span></button>`:''}</div><div id="r1"></div>
 <div class="card"><b>${X('شهر بساعات ناقصة','Month with fewer hours')}</b><div class="g2">${fld(X('ساعات العمل الفعلية','Hours worked'),`<input type="text" autocomplete="off" id="sw" value="${SIM.w}" step="0.5" inputmode="decimal">`)}${fld(X('الساعات المتراكمة','Overtime balance'),`<input type="text" autocomplete="off" id="s2" value="${SIM.b2}" step="0.5" inputmode="decimal">`)}</div><div id="r2"></div></div>
 <p class="mu">${calcNote()}</p>`}
function settleCard(p){const S=p.settle,ce=canEdit(who);if(!ce&&!S)return'';
 const sum=S?`<div class="kv"><span>${X('تاريخ الحساب النهائي','Settlement date')}</span><b>${dfull(S.d)}</b></div><div class="kv"><span>${X('الساعات المطلوبة (عليّ) حتى التاريخ','Hours owed up to the date')}</span><b class="er">${S.owe?hm(-S.owe):hm(0)}</b></div><div class="kv"><span>${X('ساعات الأوفر تايم (لي) حتى التاريخ','Overtime in my favour up to the date')}</span><b class="ok">${S.ot?iso('+')+hm(S.ot):hm(0)}</b></div>
  <div class="kv"><span>${X('صافي الرصيد الافتتاحي','Net opening balance')}</span><b class="${S.ot-S.owe<0?'er':'ok'}">${sg(S.ot-S.owe)}</b></div><div class="kv"><span>${X('الإجازات السنوية المتوفرة','Annual leave available')}</span><b>${iso(S.al)} ${X('يوم','d')}</b></div><div class="kv"><span>${X('تاريخ تجديد الإجازة السنوية','Annual leave renewal')}</span><b>${dfull(S.renew)} (+${p.alYear||0})</b></div>
  <div class="kv"><span>${X('بداية الحساب الفعلي','Real tracking starts')}</span><b>${dfull(addD(S.d,1))}</b></div>`:'';
 if(S&&S.st==='ok')return`<div class="card stl ok"><b>🔒 ${X('الحساب النهائي – معتمد','Final settlement – approved')}</b>${sum}<p class="mu">${X('اعتمده ','Approved by ')}<span translate="no">${esc(nm(S.okBy))}</span> · ${dfull(new Date(S.okAt).toISOString().slice(0,10))}. ${X('كل ما قبل بداية الحساب مقفل ولا يمكن تغييره، والرصيد الافتتاحي والإجازات مقفلة.','Everything before the start is locked; opening balances cannot be changed.')}</p>${sup()?`<button class="e wide" id="stUn">${X('إلغاء الاعتماد (السوبر أدمن فقط)','Revoke approval (super admin only)')}</button>`:''}</div>`;
 if(S&&S.st==='pending')return`<div class="card stl wt"><b>⏳ ${X('الحساب النهائي – بانتظار موافقة السوبر أدمن','Final settlement – awaiting super admin approval')}</b>${sum}<p class="mu">${X('أرسله ','Sent by ')}<span translate="no">${esc(nm(S.by))}</span></p>
  ${sup()?`<div class="g2 btn2"><button class="p" id="stOk">✓ ${X('موافقة واعتماد','Approve')}</button><button class="e" id="stNo">${X('رفض','Reject')}</button></div>`:`<button class="e wide" id="stNo">${X('سحب الطلب','Withdraw')}</button>`}</div>`;
 const T=today();return`<div class="card stl"><b>📌 ${X('الحساب النهائي (بداية الانتظام بالتايم شيت)','Final settlement (start of regular timesheet)')}</b>
 <p class="mu">${X('أدخل الوضع كما هو حتى التاريخ المحدد. بعد موافقة السوبر أدمن يبدأ الحساب الفعلي من اليوم التالي، ويُقفل كل ما قبله ولا يمكن تغييره.','Enter the situation up to the chosen date. After super admin approval real tracking starts the next day and everything before is locked.')}</p>
 ${fld(X('حتى تاريخ (شاملاً)','Up to and including'),dIn('date','stD',T))}
 <div class="g2">${fld(X('الساعات المطلوبة عليّ (نقص)','Hours I owe (shortfall)'),`<input type="text" autocomplete="off" id="stOwe" inputmode="decimal" placeholder="0 · 12,5 · 12:30">`)}${fld(X('ساعات الأوفر تايم لي','Overtime in my favour'),`<input type="text" autocomplete="off" id="stOt" inputmode="decimal" placeholder="0 · 16 · 16:30">`)}</div>
 <div class="g2">${fld(X('الإجازات السنوية المتوفرة (يوم)','Annual leave available (days)'),`<input type="text" autocomplete="off" id="stAl" inputmode="decimal" value="${p.al0??''}">`)}${fld(X('تاريخ تجديد الإجازة السنوية','Annual leave renewal date'),dIn('date','stRn',p.renew?anniv(p,T):(p.hire?anniv(p,T):'')))}</div>
 <div class="hint" id="stHint"></div><button class="p wide" id="stSend">${sup()?X('حفظ واعتماد (يتطلب تأكيد)','Save & approve (needs confirmation)'):X('إرسال للسوبر أدمن للاعتماد','Send to the super admin for approval')}</button></div>`}
function vSet(){const p=prof(who)||{},A=adm(),ce=canEdit(who),c=C(),LK=locked(p);
 return`${settleCard(p)}${ce?`<div class="card"><b>${X('بيانات الحساب لـ ','Profile of ')}<span translate="no">${esc(nm(who))}</span></b>
 ${fld(X('تاريخ التعيين','Hire date'),dIn('date','pHire',p.hire||''))}${LK?`<div class="hint">🔒 ${X('بداية الحساب والرصيد الافتتاحي والإجازات المتوفرة مقفلة بالحساب النهائي (من ','Start, opening balance and leave are locked by the final settlement (from ')}${dfull(tStart(p))})</div>`:fld(X('بدء الحساب من شهر','Start tracking from'),dIn('month','pFrom',p.trackFrom||curM()))}
 ${LK?'':`<div class="g2">${fld(X('الساعات المتراكمة في البداية','Opening overtime (h)'),`<input type="text" autocomplete="off" id="pBank" value="${r2((+p.bank0||0)/60)}" inputmode="decimal" placeholder="42,5 · 42:30 · −5">`)}${fld(X('الإجازات المتبقية في البداية','Opening annual leave'),`<input type="text" autocomplete="off" id="pAl" value="${p.al0??''}" step="0.5" inputmode="decimal">`)}</div>`}
 <div class="g2">${fld(X('الإجازة السنوية (يوم/سنة) *','Annual leave (days/year) *'),`<input type="text" autocomplete="off" id="pAy" value="${p.alYear??''}" step="0.5" min="0" inputmode="decimal">`)}${fld(X('حد المرضية السنوي','Yearly sick limit'),`<input type="text" autocomplete="off" id="pSm" value="${p.sickMax||''}" inputmode="numeric" placeholder="—">`)}</div>
 ${fld(X('الساعات المطلوبة أسبوعياً (فارغ = الإعداد العام)','Required hours per week (empty = global setting)'),`<input type="text" autocomplete="off" id="pW" value="${p.wH||(+p.mH?r2(p.mH/4):'')}" step="0.5" min="0" max="60" inputmode="decimal" placeholder="${C().weekly}">`)}<div class="hint" id="pHint"></div>
 ${fld(X('المرضية المستخدمة هذه السنة قبل البدء','Sick days used this year before start'),`<input type="text" autocomplete="off" id="pS0" value="${p.sick0||''}" inputmode="numeric" placeholder="0">`)}
 <p class="mu">${X('أدخل الرصيد الافتتاحي كما هو في أول يوم من شهر بدء الحساب. الأيام قبل هذا الشهر لا تُحسب، وتُضاف الإجازة السنوية تلقائياً في كل ذكرى تعيين بعده.','Enter the balances as of the first day of the start month. Earlier days are not counted; annual leave is added automatically on every hire anniversary after it.')}</p>
 <button class="p wide" id="pSave">${X('حفظ','Save')}</button></div>`:''}
 ${A?`<div class="card"><b>${X('إعدادات الدوام (تُطبَّق على الجميع)','Work settings (for everyone)')}</b>
 <div class="g2">${fld(X('بداية الدوام','Start'),tsel('cS',c.start))}${fld(X('نهاية الدوام','End'),tsel('cE',c.end,c.close))}</div>
 ${brkBox('cB',c.brk>0)}<div class="hint" id="cHint"></div>${fld(X('قيمة يوم الإجازة من الرصيد (بدون راتب / تعويضية)','Leave-day value (unpaid / comp.)'),`<input type="text" autocomplete="off" id="cLv" value="${String(c.lvH??8).replace('.',',')}" inputmode="decimal" placeholder="8">`)}${fld(X('الساعات المطلوبة أسبوعياً (للجميع)','Required hours per week (everyone)'),`<input type="text" autocomplete="off" id="cW" value="${c.weekly}" step="0.5" min="1" max="60" inputmode="decimal">`)}
 <div class="g2">${fld(X('الإغلاق (باقي الأيام)','Closing (other days)'),tsel('cClose',c.close))}${fld(X('الإغلاق يوم الجمعة','Closing on Friday'),tsel('cCloseF',c.closeF))}</div>
 ${fld(X('الولاية (العطل الرسمية)','State (public holidays)'),`<select id="cSt">${Object.entries(STATES).map(([k,v])=>`<option value="${k}" ${c.state===k?'selected':''}>${v}</option>`).join('')}</select>`)}<button id="cLoc" class="wide" style="margin-bottom:10px">${ic('📍')}${X('الولاية من موقعي','State from my location')}</button>
 <div class="fld"><span>${X('ترتيب استقطاع الإجازة','Leave deduction order')}</span>${Object.keys(ORDER).map(k=>`<label class="opt ${c.ded===k?'on':''}"><input type="radio" name="tsded" value="${k}" ${c.ded===k?'checked':''}><span>${X(...DED[k])}</span></label>`).join('')}</div>
 <button class="p wide" id="cSave">${X('حفظ ونشر للجميع','Save & apply to everyone')}</button></div>`:`<div class="card"><p class="mu" style="margin:0">${calcNote()}</p></div>`}`}
/* ================= sheets ================= */
function dayOpen(d,id){id=id||who;const x=dayInfo(id,d),can=canEdit(id)&&x.k!=='pre'&&x.k!=='arch',a0=attAt(id,d),a=a0||{s:C().start,e:C().end,b:C().brk};
 const o=tsSheet(dlong(d),`${hName(d)?`<p class="er">${esc(hName(d))}</p>`:''}<div class="card"><div class="kv"><span translate="no">${esc(nm(id))}</span><b>${kn(x.k)}</b></div><div class="kv"><span>${X('الساعات المحتسبة','Credited')}</span><b>${hm(x.min)}</b></div>
 ${x.k==='arch'?`${x.a?`<div class="kv"><span>${X('المسجّل','Logged')}</span><b>${iso(x.a.s+'–'+x.a.e)} · ${hm(x.old)}</b></div>`:''}${x.lvA?`<div class="kv"><span>${X(...(LTY[x.lvA.type]||LTY.regular))}</span><b>${rng(x.lvA.from,x.lvA.to)}</b></div>`:''}<div class="box arc">🔒 ${X('محفوظ في الأرشيف ومحسوب ضمن الحساب النهائي – لا يمكن تعديله.','Kept in the archive and included in the final settlement – cannot be changed.')}</div>`:''} ${x.lv?`<div class="kv"><span>${X(...(LTY[x.lv.type]||LTY.regular))}</span><b>${rng(x.lv.from,x.lv.to)}</b></div>`:''}</div>
 ${x.lv&&can?`<button class="e wide" id="dLv">${X('حذف هذه الإجازة كاملة','Delete this whole leave')}</button>`:''}
 ${can&&!x.lv?`<div class="card"><div class="g2">${fld(X('الحضور','Start'),tsel('s',a.s))}${fld(X('الانصراف','End'),tsel('e',a.e,closeOf(d)))}</div>${brkBox('b',(a.b??C().brk)>0)}<div class="box" id="pv"></div><div id="lw"></div>
 <div class="g2 btn2"><button class="p" id="sv">${X('حفظ','Save')}</button><button id="full">${X('يوم كامل ','Full day ')}${iso(C().start+'–'+C().end)}</button></div>${a0?`<button class="e wide" id="cl" style="margin-top:8px">${X('مسح التسجيل','Clear entry')}</button>`:''}</div>`:''}`),q=s=>o.querySelector(s);
 const dl=q('#dLv');if(dl)dl.onclick=()=>{if(!confirm(X('حذف الإجازة؟','Delete leave?')))return;const lid=x.lv.id;o.remove();tsMut(S=>S.leaves=S.leaves.filter(l=>l.id!==lid))};
 if(!can||x.lv)return;const pv=()=>{const v0={s:tval(o,'s'),e:tval(o,'e'),b:q('#b').checked?BRK:0};q('#pv').innerHTML=X('الساعات: ','Hours: ')+'<b>'+hm(span(v0.s,v0.e,v0.b))+'</b> · '+X('الإغلاق ','Closing ')+closeOf(d);q('#lw').innerHTML=lawHtml(law(id,d,v0))};o.querySelectorAll('select').forEach(i=>i.onchange=pv);brkWire(o,q('#b'),'s','e',pv);pv();
 const put=v=>{o.remove();tsMut(S=>{(S.att[id]=S.att[id]||{})[d]=v})};
 q('#sv').onclick=()=>put({s:tval(o,'s'),e:tval(o,'e'),b:q('#b').checked?BRK:0});q('#full').onclick=()=>put({s:C().start,e:clampT(C().end,closeOf(d)),b:C().brk});
 const c=q('#cl');if(c)c.onclick=()=>{o.remove();tsMut(S=>{if(S.att[id])delete S.att[id][d]})}}
function multiSheet(L0){if(!L0.length)return;const id=who,a0=attAt(id,L0[0])||{s:C().start,e:C().end,b:C().brk},had=L0.some(d=>attAt(id,d));
 const o=tsSheet(X('تسجيل ','Log ')+L0.length+X(' يوم',' days'),`<div class="card"><div class="mu">${L0.map(d=>dshort(d)).join(' · ')}</div></div>
 <div class="card"><div class="g2">${fld(X('الحضور','Start'),tsel('s',a0.s))}${fld(X('الانصراف','End'),tsel('e',a0.e,C().close))}</div>${brkBox('b',(a0.b??C().brk)>0)}<div class="box" id="pv"></div>
 <button class="p wide" id="sv">${X('حفظ للأيام المحددة','Save for selected days')}</button>${had?`<button class="e wide" id="cl" style="margin-top:8px">${X('مسح تسجيل الأيام المحددة','Clear selected days')}</button>`:''}</div>`),q=s=>o.querySelector(s);
 const pv=()=>{const m=span(tval(o,'s'),tval(o,'e'),q('#b').checked?BRK:0);const fr=L0.some(d=>dow(d)===4)&&tmn(tval(o,'e'))>tmn(C().closeF);q('#pv').innerHTML=X('لكل يوم: ','Per day: ')+'<b>'+hm(m)+'</b> · '+X('المجموع: ','Total: ')+'<b>'+hm(L0.reduce((t,d)=>t+span(tval(o,'s'),clampT(tval(o,'e'),closeOf(d)),q('#b').checked?BRK:0),0))+'</b>'+(fr?'<br>'+X('الجمعة: يُسجَّل الانصراف ','Friday: end is saved as ')+C().closeF+X(' (وقت الإغلاق)',' (closing time)'):'')+lawHtml(law(null,null,{s:tval(o,'s'),e:tval(o,'e'),b:q('#b').checked?BRK:0}))};
 o.querySelectorAll('select').forEach(i=>i.onchange=pv);brkWire(o,q('#b'),'s','e',pv);pv();
 q('#sv').onclick=()=>{const v={s:tval(o,'s'),e:tval(o,'e'),b:q('#b').checked?BRK:0};if(span(v.s,v.e,v.b)<=0)return toast(X('أوقات غير صحيحة','Invalid times'));o.remove();pick=null;tsMut(S=>{const A=S.att[id]=S.att[id]||{};L0.forEach(d=>A[d]=Object.assign({},v,{e:clampT(v.e,closeOf(d))}))},X('تم تسجيل ','Logged ')+L0.length+X(' يوم ✓',' days ✓'))};
 const c=q('#cl');if(c)c.onclick=()=>{if(!confirm(X('مسح تسجيل الأيام المحددة؟','Clear the selected days?')))return;o.remove();pick=null;tsMut(S=>{const A=S.att[id];if(A)L0.forEach(d=>delete A[d])})}}
function tableSheet(){const p=prof(who),st=tStart(p),T=today(),R=daysR(mFirst(ym),mLast(ym)).filter(d=>(!st||d>=st)&&!(leaveAt(who,d)&&isWork(d))&&(isWork(d)||attAt(who,d)));
 const o=tsSheet(mtitle(ym),`<p class="mu">${X('حدّد الأيام وأوقات الحضور والانصراف (نظام 24 ساعة). الأيام غير المحددة تُمسح. أيام الإجازة لا تظهر هنا.','Tick the days and set the times (24 h). Unticked days are cleared. Leave days are not listed.')}</p>
 <div class="g2 btn2"><button id="tAll">${X('تحديد حتى اليوم','Tick up to today')}</button><button id="tNone">${X('إلغاء التحديد','Untick all')}</button></div>
 <div class="card inner"><b>${X('توقيت موحّد للأيام المحددة','Same times for the ticked days')}</b><div class="g2">${fld(X('الحضور','Start'),tsel('uS',C().start))}${fld(X('الانصراف','End'),tsel('uE',C().end,C().close))}</div>${brkBox('uB',C().brk>0)}<button class="p wide" id="tApply">${X('تطبيق على الأيام المحددة','Apply to ticked days')}</button></div>
 <div class="tw"><table class="t"><tr><th></th><th>${X('اليوم','Day')}</th><th>${X('الحضور','Start')}</th><th>${X('الانصراف','End')}</th><th>${X('استراحة','Brk')}</th><th>${X('ساعات','Hours')}</th></tr>${R.map(d=>{const a=attAt(who,d);return`<tr data-r="${d}"><td><input type="checkbox" data-on ${a?'checked':''}></td><td style="white-space:nowrap">${+d.slice(8)} <span class="mu">${wdn(d)}</span></td><td>${tsel('s'+d,a?a.s:C().start)}</td><td>${tsel('e'+d,a?a.e:C().end,closeOf(d))}</td><td>${brkBox('',(a?a.b??C().brk:C().brk)>0,1)}</td><td data-hrs></td></tr>`}).join('')}</table></div>
 <div class="box" id="tTot"></div><button class="p wide" id="tSave">${X('حفظ الشهر','Save month')}</button>`),q=s=>o.querySelector(s),rows=()=>[...o.querySelectorAll('tr[data-r]')];
 const up=()=>{let tot=0;rows().forEach(tr=>{const d=tr.dataset.r,on=tr.querySelector('[data-on]').checked,v0={s:tval(tr,'s'+d),e:tval(tr,'e'+d),b:tr.querySelector('[data-b]').checked?BRK:0},m=span(v0.s,v0.e,v0.b),lw=on?law(null,d,v0).filter(w=>w[0]==='er'):[];tr.querySelector('[data-hrs]').innerHTML=on?hm(m)+(lw.length?` <b class="er" title="${esc(lw.map(w=>w[1]+': '+w[2]).join(' | '))}">⚠</b>`:''):'—';tr.style.opacity=on?1:.55;if(on)tot+=m});q('#tTot').innerHTML=X('مجموع الأيام المحددة: ','Ticked total: ')+'<b>'+hm(tot)+'</b>'};
 rows().forEach(tr=>{const d=tr.dataset.r;tr.querySelectorAll('select,[data-on]').forEach(i=>i.onchange=up);brkWire(tr,tr.querySelector('[data-b]'),'s'+d,'e'+d,up)});brkWire(o,q('#uB'),'uS','uE');up();
 q('#tApply').onclick=()=>{const S0=tval(o,'uS'),E0=tval(o,'uE'),B0=q('#uB').checked;let n=0;rows().forEach(tr=>{if(!tr.querySelector('[data-on]').checked)return;const d=tr.dataset.r;tset(tr,'s'+d,S0);tset(tr,'e'+d,E0);tr.querySelector('[data-b]').checked=B0;n++});up();toast(n?X(`طُبّق على ${n} يوم – اضغط «حفظ الشهر»`,`Applied to ${n} days – press “Save month”`):X('حدّد الأيام أولاً','Tick the days first'))};
 q('#tAll').onclick=()=>{rows().forEach(tr=>{if(tr.dataset.r<=T&&isWork(tr.dataset.r))tr.querySelector('[data-on]').checked=true});up()};q('#tNone').onclick=()=>{rows().forEach(tr=>tr.querySelector('[data-on]').checked=false);up()};
 q('#tSave').onclick=()=>{const v={};rows().forEach(tr=>{const d=tr.dataset.r;v[d]=tr.querySelector('[data-on]').checked?{s:tval(tr,'s'+d),e:tval(tr,'e'+d),b:tr.querySelector('[data-b]').checked?BRK:0}:null});o.remove();
  tsMut(S=>{const A=S.att[who]=S.att[who]||{};Object.entries(v).forEach(([d,x])=>{if(x)A[d]=x;else delete A[d]})})}}
function leaveForm(type0){const p=prof(who);let typ=type0||'regular',A=null;
 const o=tsSheet(X('تسجيل إجازة','Record leave'),`<div class="fld"><span>${X('نوع الإجازة','Leave type')}</span>${['regular','annual','comp','sick','unpaid'].map(k=>`<div class="opt ${k===typ?'on':''}" data-ty="${k}">${ic(LVI[k])}<div><b>${X(...LTY[k])}</b><div class="mu">${k==='regular'?X(...DED[C().ded]):k==='annual'?X('المتبقي: ','Left: ')+alLeft(who)+X(' يوم',' d'):k==='comp'?X('الرصيد: ','Balance: ')+hm(bankNow(who)):k==='unpaid'?X('كل يوم = −','Each day = −')+hm(LVM(p))+X(' تُضاف إلى ديون الساعات',' added to the hours owed'):X('تُحسب دواماً كاملاً ولا تُخصم من أي رصيد','Counts as a full day, nothing is deducted')}</div></div></div>`).join('')}</div>
 <div class="card inner" id="rp"></div><div class="card" id="pv"></div>${fld(X('ملاحظة (اختياري)','Note (optional)'),'<input id="nt">')}<button class="p wide" id="sv">${X('حفظ الإجازة','Save leave')}</button>`),q=s=>o.querySelector(s);
 const calc=([a,b])=>{if(!a)return{err:X('اختر الفترة من التقويم','Pick the period on the calendar')};if(tStart(p)&&a<tStart(p))return{err:X('الفترة قبل بداية الحساب','Period is before tracking start')};const{list,hol}=leaveDays(a,b);if(!list.length)return{err:X('لا توجد أيام عمل في الفترة','No working days in this period'),list,hol};
  const clash=TS.leaves.some(l=>l.emp===who&&l.list.some(d=>list.includes(d)));A=allocate(typ,list,alLeft(who),bankFor(who,list[0]),null,LVM(p));
  return{list,hol,A,err:clash?X('تتداخل مع إجازة مسجلة','Overlaps a recorded leave'):'',warn:typ==='sick'&&p.sickMax&&sickUsed(who)+list.length>p.sickMax?X('يتجاوز حد المرضية','Exceeds the sick-day limit'):''}};
 const mark=d=>{const k=A&&A.kinds[d];if(k)return{cls:k,html:CELL[k]};return{cls:dow(d)>=5?'we':hName(d)?'hol':''}};
 const pv=()=>{A=null;const r=calc(P.get());let h='';if(r.list&&r.list.length){const dm=LVM(p),al=alLeft(who),bk=r.list&&r.list[0]?bankFor(who,r.list[0]):bankNow(who);h+=`<div class="kv"><span>${X('أيام العمل المحتسبة','Workdays counted')}</span><b>${r.list.length}</b></div>`;
   if(r.hol.length)h+=`<div class="kv"><span>${X('عطل رسمية مستثناة','Public holidays excluded')}</span><b>${r.hol.length}</b></div>`;
   if(typ!=='sick')h+=`${r.A.annual?`<div class="kv"><span><i class="dot" style="background:var(--an)"></i>${X('من الإجازة السنوية','From annual leave')}</span><b>${r.A.annual} → ${iso(r2(al-r.A.annual))}</b></div>`:''}${r.A.comp?`<div class="kv"><span><i class="dot" style="background:var(--cp)"></i>${X('من الساعات المتراكمة','From overtime')}</span><b>${r.A.comp} (${hm(r.A.comp*dm)}) → ${hm(bk-r.A.comp*dm)}</b></div>`:''}${r.A.unpaid?`<div class="kv"><span><i class="dot" style="background:var(--er)"></i>${X('غير مغطاة — 0 ساعة','Not covered — 0 h')}</span><b class="er">${r.A.unpaid}</b></div><div class="box er">⚠ ${r.A.unpaid} ${X('يوم غير مغطى ولن يُحتسب ساعات عمل','day(s) not covered — they count 0 hours')}</div>`:''}`;
   else h+=`<div class="kv"><span>${X('مرضية','Sick')}</span><b>${r.A.sick}</b></div>`;
   if(typ==='unpaid')h=h.replace(/<div class="kv"><span><i class="dot" style="background:var\(--er\)"><\/i>[\s\S]*$/,'')+`<div class="kv"><span><i class="dot" style="background:var(--er)"></i>${X('أيام بدون راتب','Unpaid days')}</span><b class="er">${r.A.unpaid} × −${hm(dm)}</b></div><div class="box er">${X('تُضاف ','Adds ')}${hm(r.A.unpaid*dm)}${X(' إلى ديون الساعات ويجب تعويضها. الرصيد الحالي: ',' to the hours owed – to be made up. Balance now: ')}${sg(bk)} → ${sg(bk-r.A.unpaid*dm)}</div>`}
  if(r.err)h+=`<div class="box er">⚠ ${r.err}</div>`;if(r.warn)h+=`<div class="box wt">⚠ ${r.warn}</div>`;q('#pv').innerHTML=h+legend(['annual','comp','unpaid','sick','hol']);q('#sv').disabled=!!r.err;P.redraw()};
 const P=rangePicker(q('#rp'),{start:ym+'-01',mark,on:pv});o.querySelectorAll('[data-ty]').forEach(x=>x.onclick=()=>{typ=x.dataset.ty;o.querySelectorAll('[data-ty]').forEach(y=>y.classList.toggle('on',y===x));pv()});pv();
 q('#sv').onclick=()=>{const[a,b]=P.get(),r0=calc([a,b]);if(r0.err)return toast(r0.err);const note=q('#nt').value.trim();o.remove();
  tsMut(S=>{const r=calc([a,b]);if(r.err)throw new Error(r.err);S.leaves.push({id:uid(),emp:who,type:typ,from:r.list[0],to:r.list[r.list.length-1],list:r.list,kinds:r.A.kinds,dm:dayMin(prof(who)),note,at:Date.now(),by:me})})}}
/* ================= report ================= */
function report(){const p=prof(who),s=stat(who,ym);if(s.pre&&!daysR(mFirst(ym),mLast(ym)).some(d=>dayInfo(who,d).k==='arch'))return toast(X('هذا الشهر قبل بداية الحساب','This month is before tracking start'));const D=daysR(mFirst(ym),mLast(ym)),old=document.getElementById('tsRep');if(old)old.remove();
 const r=document.createElement('div');r.id='tsRep';r.dir=L.lang==='en'?'ltr':'rtl';const rows=D.map(d=>({d,x:dayInfo(who,d)}));
 r.innerHTML=`<div class="rbar np"><button id="rx">✕</button><button id="rp">🖨 ${X('طباعة / حفظ PDF','Print / Save PDF')}</button></div><div class="rpage">
 <div style="display:flex;justify-content:space-between;gap:10px;border-bottom:3px solid #12474a;padding-bottom:8px"><div><h1>${X('تقرير الدوام الشهري','Monthly timesheet report')}</h1><div style="font-size:16px;font-weight:700;margin-top:3px">${mtitle(ym)} · <span translate="no">${esc(nm(who))}</span></div></div><div class="sm" style="text-align:end"><b translate="no">${esc(typeof bname==='function'?bname():'AFS Family')}</b><br>${X('تاريخ الإصدار','Issued')}: ${new Date().toLocaleString(LOC(),{dateStyle:'medium',timeStyle:'short',hourCycle:'h23'})}</div></div>
 <div class="kpi"><div><b>${clean(hm(s.cr))}</b>${X('الساعات المحتسبة','Credited')}</div><div><b>${clean(hm(s.req))}</b>${X('المطلوب','Required')}</div><div><b>${clean(sg(s.diff))}</b>${X('الفرق','Difference')}</div></div>
 <table><tr><th>${X('الساعات المتراكمة أول الشهر','Overtime at month start')}</th><td class="num">${clean(sg(s.before))}</td><th>${X('الرصيد بعد الشهر','Balance after month')}</th><td class="num">${clean(sg(s.after))}</td></tr>
 <tr><th>${X('الإجازة السنوية المتبقية','Annual leave left')}</th><td class="num">${alNow(who)}${alBooked(who)?' ('+X('بعد المحجوز ','after booked ')+alLeft(who)+')':''}</td><th>${X('المرضية هذه السنة','Sick days this year')}</th><td class="num">${sickUsed(who)}${p.sickMax?' / '+p.sickMax:''}</td></tr>
 <tr><th>${X('النتيجة','Result')}</th><td colspan="3">${s.ok?X('تحقق المطلوب','Target reached'):X('لم يتحقق المطلوب','Target not reached')}${s.cov?' · '+X('عُوِّض من المتراكم ','covered from overtime ')+clean(hm(s.cov)):''}${s.comp?' · '+X('إجازة تعويضية ','comp. leave ')+clean(hm(s.comp)):''}</td></tr></table>
 <h3>${X('تفاصيل الأيام','Daily details')}</h3><table><thead><tr><th>${X('التاريخ','Date')}</th><th>${X('اليوم','Day')}</th><th>${X('الحالة','Status')}</th><th>${X('الحضور','In')}</th><th>${X('الانصراف','Out')}</th><th class="num">${X('الساعات','Hours')}</th><th>${X('ملاحظة قانونية','Legal note')}</th></tr></thead>
 <tbody>${rows.filter(({x})=>x.k!=='pre'&&(x.k!=='we'||x.a)).map(({d,x})=>`<tr><td dir="ltr" style="text-align:start">${d}</td><td>${wdl(d)}</td><td>${kn(x.k)}${x.h?' · '+esc(x.h):''}</td><td>${x.a?x.a.s:''}</td><td>${x.a?x.a.e:''}</td><td class="num">${x.min?clean(hm(x.min)):x.old?'🔒 '+clean(hm(x.old)):''}</td><td class="sm">${x.a?law(who,d,x.a).map(w=>w[1]).join(', '):''}</td></tr>`).join('')}</tbody>
 <tfoot><tr><td colspan="5">${X('المجموع','Total')}</td><td class="num">${clean(hm(s.cr))}</td><td></td></tr></tfoot></table>${weeksHtml(who,ym,1)}
 <p class="sm">${Object.keys(s.n).filter(k=>s.n[k]).map(k=>kn(k)+': '+s.n[k]).join(' · ')}</p><p class="sm">${calcNote()}</p></div>`;
 document.body.appendChild(r);r.querySelector('#rx').onclick=()=>r.remove();const ot=document.title;
 r.querySelector('#rp').onclick=()=>{document.title=X('دوام ','Timesheet ')+nm(who)+' '+ym;const bk=()=>{document.title=ot;removeEventListener('afterprint',bk)};addEventListener('afterprint',bk);window.print()}}
const repText=()=>{const s=stat(who,ym);return`⏱ ${X('الدوام','Timesheet')} – ${nm(who)} – ${mtitle(ym)}\n${X('المحتسب','Credited')}: ${clean(hm(s.cr))} / ${clean(hm(s.req))}\n${X('الفرق','Difference')}: ${clean(sg(s.diff))}\n${X('الرصيد بعد الشهر','Balance after month')}: ${clean(sg(s.after))}\n${X('الإجازة المتبقية','Annual left')}: ${alNow(who)}`};
/* ================= simulator ================= */
function bSim(){const p=prof(who)||null;let P;const run=()=>{[SIM.a,SIM.b]=P.get();SIM.bank=nv($('#sb'))||0;SIM.al=nv($('#sa'))||0;SIM.w=nv($('#sw'))||0;SIM.b2=nv($('#s2'))||0;
  if(!SIM.a)$('#r1').innerHTML='';else{const ms=[...new Set(daysR(SIM.a,SIM.b).map(d=>d.slice(0,7)))];let chain=null,html='',A0=null;
   ms.forEach(m=>{const r=simulate(m,SIM.a,SIM.b,SIM.bank,SIM.al,p);if(!A0){A0=r;chain=SIM.bank*60-r.A.comp*dayMin(p)}const after=chain+r.diff,ok=r.diff>=0||after>=0,cov=r.diff<0?Math.min(-r.diff,Math.max(0,chain)):0;
    html+=`<div class="card"><div class="row" style="margin-bottom:8px"><b>${mtitle(m)}</b><span class="${ok?'ok':'er'}">${ok?'✓':'⚠'}</span></div>${calGrid(m,d=>{const k=r.A.kinds[d];if(k&&d.startsWith(m))return{cls:k,html:CELL[k]};if(dow(d)>=5)return{cls:'we'};if(hName(d))return{cls:'hol',html:CELL.hol};return{cls:'work',html:hm(dayMin(p))}})}
    <div class="kv"><span>${kn('work')}</span><b>${r.outside.length} × ${hm(dayMin(p))}</b></div>${r.hd?`<div class="kv"><span>${kn('hol')}</span><b>${r.hd}</b></div>`:''}${r.inM.annual?`<div class="kv"><span>${kn('annual')}</span><b>${r.inM.annual}</b></div>`:''}${r.inM.comp?`<div class="kv"><span>${kn('comp')}</span><b>${r.inM.comp}</b></div>`:''}${r.inM.unpaid?`<div class="kv"><span>${kn('unpaid')}</span><b class="er">${r.inM.unpaid} × 0</b></div>`:''}
    <div class="g3" style="margin:8px 0"><div class="kpi"><b>${hm(r.cr)}</b><span>${X('المحتسب','Credited')}</span></div><div class="kpi"><b>${hm(r.req)}</b><span>${X('المطلوب','Required')}</span></div><div class="kpi"><b class="${r.diff<0?'er':'ok'}">${sg(r.diff)}</b><span>${X('الفرق','Diff.')}</span></div></div>
    ${cov?`<div class="kv"><span>${X('عُوِّض من المتراكم','Covered from overtime')}</span><b class="wt">${hm(cov)}</b></div>`:''}<div class="kv"><span>${X('المتراكم بعد الشهر','Overtime after month')}</span><b class="${after<0?'er':'ok'}">${sg(after)}</b></div></div>`;chain=after});
   $('#r1').innerHTML=`<div class="card"><div class="kv"><span>${X('أيام العمل في الفترة','Workdays in period')}</span><b>${A0.all.length}</b></div><div class="kv"><span><i class="dot" style="background:var(--an)"></i>${X('من السنوية','From annual')}</span><b>${A0.A.annual}</b></div><div class="kv"><span><i class="dot" style="background:var(--cp)"></i>${X('من المتراكم','From overtime')}</span><b>${A0.A.comp}</b></div>${A0.A.unpaid?`<div class="kv"><span><i class="dot" style="background:var(--er)"></i>${X('غير مغطاة','Not covered')}</span><b class="er">${A0.A.unpaid}</b></div>`:''}<div class="kv"><span>${X('السنوية بعدها','Annual left after')}</span><b>${iso(r2(A0.alAfter))}</b></div>${A0.hol.length?`<div class="mu">${A0.hol.map(d=>dshort(d)+' '+esc(hName(d))).join(' · ')}</div>`:''}${legend(['work','annual','comp','unpaid','hol'])}</div>${html}
   ${p&&canEdit(who)?`<button class="p wide" id="sApply" style="margin-bottom:8px">${X('تنفيذ: تسجيل هذه الإجازة لـ ','Apply: record this leave for ')}<span translate="no">${esc(nm(who))}</span></button><p class="mu">${X('التنفيذ يستخدم الرصيد الحقيقي الحالي، لذلك قد يختلف التوزيع إذا غيّرت الأرقام أعلاه.','Applying uses the real current balance, so the split can differ if you changed the numbers above.')}</p>`:''}`;
   const ap=$('#sApply');if(ap)ap.onclick=()=>{const{list}=leaveDays(SIM.a,SIM.b);if(!list.length)return toast(X('لا توجد أيام عمل','No workdays'));if(tStart(p)&&list[0]<tStart(p))return toast(X('الفترة قبل بداية الحساب','Before tracking start'));
    tsMut(S=>{if(S.leaves.some(l=>l.emp===who&&l.list.some(d=>list.includes(d))))throw new Error(X('تتداخل مع إجازة مسجلة','Overlaps a recorded leave'));const A=allocate('regular',list,alLeft(who),bankFor(who,list[0]),null,LVM(prof(who)));S.leaves.push({id:uid(),emp:who,type:'regular',from:list[0],to:list[list.length-1],list,kinds:A.kinds,dm:dayMin(prof(who)),note:X('من المحاكاة','From simulator'),at:Date.now(),by:me})},X('تم تسجيل الإجازة ✓','Leave recorded ✓')).then(ok=>{if(ok){sub='lv';tsDraw()}})}}
  const RQ=monthReq(p,curM()),diff=SIM.w*60-RQ,bank=SIM.b2*60,cov=diff<0?Math.min(-diff,Math.max(0,bank)):0,after=bank+diff,ok=diff>=0||after>=0;
  $('#r2').innerHTML=`<div class="kv"><span>${X('الفرق','Difference')}</span><b class="${diff<0?'er':'ok'}">${sg(diff)}</b></div>${cov?`<div class="kv"><span>${X('عُوِّض من المتراكم','Covered from overtime')}</span><b class="wt">${hm(cov)}</b></div>`:''}<div class="kv"><span>${X('الرصيد بعد الشهر','Balance after month')}</span><b class="${after<0?'er':'ok'}">${sg(after)}</b></div><div class="box ${ok?'ok':'er'}">${ok?X('✓ يُحتسب الشهر ','✓ Month counts as ')+hm(RQ)+X(' كاملة',' in full'):X('⚠ ينقص ','⚠ Missing ')+hm(-after)}</div>`};
 P=rangePicker($('#srp'),{a:SIM.a,b:SIM.b,start:SIM.a||addM(curM(),1)+'-01',on:run});let deb;document.querySelectorAll('#tsx input').forEach(i=>i.oninput=()=>{clearTimeout(deb);deb=setTimeout(run,180)});
 const mn=$('#sMine');if(mn)mn.onclick=()=>{$('#sb').value=r2(bankNow(who)/60);$('#sa').value=alLeft(who);run()};run()}
/* ================= overlay (sits above the content, below the bottom tab bar) ================= */
const tabsH=()=>{const t=document.querySelector('.tabs');return t?t.offsetHeight:0};
function markTab(open){document.querySelectorAll('.tabs [data-t]').forEach(b=>{if(open)b.classList.toggle('on',b.dataset.t==='ts');else if(b.dataset.t==='ts')b.classList.remove('on')})}
function tsDraw(){const v=document.getElementById('tsx');if(!v)return;const st=v.scrollTop;v.dir=L.lang==='en'?'ltr':'rtl';v.style.bottom=tabsH()+'px';
 if(!TS){v.innerHTML=`<div class="tbar">${ic('⏱','lg2')}<b class="ttl" style="flex:1">${X('التايم شيت','Timesheet')}</b><button id="tsClose" class="ib">✕</button></div><div class="card">${tsErr?`<p class="er">${esc(tsErr)}</p><button class="p wide" id="tsRetry">${X('إعادة المحاولة','Try again')}</button>`:`<p class="mu">${X('جارٍ التحميل…','Loading…')}</p>`}</div>`;
  v.querySelector('#tsClose').onclick=closeTS;const rt=v.querySelector('#tsRetry');if(rt)rt.onclick=()=>{tsErr='';tsDraw();tsLoad(true).then(tsDraw,tsDraw)};return}
 if(!people().some(m=>m.email===who))who=me;
 v.innerHTML=header()+`<div id="tsBody">${{cal:vCal,lv:vLv,rep:vRep,sim:vSim,set:vSet}[sub]()}</div><p class="mu" style="text-align:center">AM_Timesheet.json · v52</p>`;
 v.scrollTop=st;bindTS()}
function bindTS(){const v=document.getElementById('tsx'),q=s=>v.querySelector(s),on=(s,f)=>{const e=q(s);if(e)e.onclick=f};
 on('#tsClose',closeTS);on('#tsRs',()=>{toast(X('جارٍ التحديث…','Refreshing…'));tsLoad(true).then(tsDraw,tsDraw)});
 const w=q('#tsWho');if(w)w.onchange=e=>{who=e.target.value;SIM=null;pick=null;tsDraw()};
 v.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>{sub=b.dataset.sub;pick=null;tsDraw();v.scrollTop=0});
 v.querySelectorAll('[data-tm]').forEach(b=>b.onclick=()=>{ym=addM(ym,+b.dataset.tm);tsDraw()});
 if(sub==='cal'){v.querySelectorAll('#tsBody .cal [data-tsd]').forEach(c=>c.onclick=()=>{const d=c.dataset.tsd;if(!pick)return dayOpen(d);if(!pickable(d))return toast(X('لا يمكن اختيار هذا اليوم','This day cannot be selected'));pick.has(d)?pick.delete(d):pick.add(d);tsDraw()});on('#tsTable',tableSheet);
  on('#tsPick',()=>{pick=pick?null:new Set();tsDraw()});on('#pkX',()=>{pick=null;tsDraw()});on('#pkGo',()=>multiSheet([...pick].sort()));
  on('#pkWk',()=>{const T=today();daysR(mFirst(ym),mLast(ym)).forEach(d=>{if(d<=T&&isWork(d)&&pickable(d))pick.add(d)});tsDraw()})}
 on('#tsLv',()=>leaveForm());v.querySelectorAll('[data-lvdel]').forEach(b=>b.onclick=()=>{const L0=TS.leaves.find(l=>l.id===b.dataset.lvdel),P0=prof(who);if(L0&&locked(P0)&&L0.to<tStart(P0))return toast(X('مقفل بالحساب النهائي 🔒','Locked by the final settlement 🔒'));if(!confirm(X('حذف الإجازة؟ يعود رصيدها تلقائياً.','Delete this leave? Its balance is restored.')))return;const id=b.dataset.lvdel;tsMut(S=>S.leaves=S.leaves.filter(l=>l.id!==id))});
 on('#tsPdf',report);on('#tsWa',()=>{const t=repText();if(navigator.share)navigator.share({text:t}).catch(()=>{});else window.open('https://wa.me/?text='+encodeURIComponent(t),'_blank')});
 if(sub==='sim')bSim();
 if(sub==='set'){const hh=()=>{const x=q('#pHint');if(!x)return;const W=nv(q('#pW'))||+C().weekly||40,ay=q('#pAy').value,f={wH:W};let t=X(`الحصة اليومية = ${clean(hm(W*12))} · المطلوب في ${mtitle(curM())} = ${clean(hm(monthReq(f,curM())))}`,`Daily share = ${clean(hm(W*12))} · required in ${mtitle(curM())} = ${clean(hm(monthReq(f,curM())))}`),bad=false;
   if(W>48){t+=' · ⚠ '+X('أكثر من 48 ساعة أسبوعياً (§3 ArbZG)','over 48 h a week (§3 ArbZG)');bad=true}
   if(ay!==''&&numv(ay)<20){t+=' · ⚠ '+X('الحد الأدنى القانوني للإجازة السنوية 20 يوم عمل لأسبوع من 5 أيام (§3 BUrlG)','legal minimum annual leave is 20 workdays for a 5-day week (§3 BUrlG)');bad=true}
   x.className='hint'+(bad?' er':'');x.textContent=t};
  if(q('#pW')){q('#pW').oninput=hh;q('#pAy').addEventListener('input',hh);hh()}
  on('#pSave',()=>{const W=nv(q('#pW'))||0,ay=q('#pAy').value,fr=q('#pFrom')?q('#pFrom').value:prof(who).trackFrom;if(ay===''||numv(ay)<0)return toast(X('أدخل عدد أيام الإجازة السنوية','Enter the annual leave days'));if(!/^\d{4}-\d{2}$/.test(fr))return toast(X('اختر شهر بدء الحساب','Choose the start month'));if(W>60)return toast(X('الحد الأعلى 60 ساعة أسبوعياً (§3 ArbZG)','Maximum 60 h a week (§3 ArbZG)'));
   const LK2=locked(prof(who)),v2=Object.assign(LK2?{}:{trackFrom:fr,bank0:Math.round((nv(q('#pBank'))||0)*60),al0:q('#pAl').value===''?numv(ay):nv(q('#pAl'))},{hire:q('#pHire').value,alYear:numv(ay),sickMax:nv(q('#pSm'))||0,wH:W,mH:0,sick0:nv(q('#pS0'))||0});tsMut(S=>{S.people[who]=Object.assign(S.people[who]||{},v2);if(!LK2)delete S.people[who].startD})});
  {const sh=()=>{const x=q('#stHint');if(!x)return;const o=nv(q('#stOwe')),t=nv(q('#stOt')),d=q('#stD').value;x.className='hint'+(t-o<0?' er':'');x.textContent=X(`صافي الرصيد الافتتاحي: ${clean(sg(Math.round((t-o)*60)))} · بداية الحساب الفعلي: ${d?clean(dfull(addD(d,1))):'—'}`,`Net opening balance: ${clean(sg(Math.round((t-o)*60)))} · real tracking starts: ${d?clean(dfull(addD(d,1))):'—'}`)};
   ['#stOwe','#stOt','#stD'].forEach(k=>{const e=q(k);if(e)e.oninput=e.onchange=sh});sh();
   const apply=(P,S)=>{const st=addD(S.d,1);Object.assign(P,{startD:st,trackFrom:st.slice(0,7),bank0:S.ot-S.owe,al0:S.al,renew:S.renew.slice(5)});S.st='ok';S.okBy=me;S.okAt=Date.now()};
   on('#stSend',()=>{const d=q('#stD').value,rn=q('#stRn').value,al=q('#stAl').value.trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return toast(X('اختر تاريخ الحساب النهائي','Choose the settlement date'));if(al==='')return toast(X('أدخل عدد الإجازات المتوفرة','Enter the available leave'));if(!/^\d{4}-\d{2}-\d{2}$/.test(rn))return toast(X('اختر تاريخ تجديد الإجازة السنوية','Choose the leave renewal date'));
    const S={d,owe:Math.round(Math.abs(nv(q('#stOwe')))*60),ot:Math.round(Math.abs(nv(q('#stOt')))*60),al:numv(al),renew:rn,by:me,at:Date.now(),st:'pending'},direct=sup();
    if(!confirm(X(`تأكيد الحساب النهائي لـ ${nm(who)} حتى ${d}:\nصافي الرصيد ${clean(sg(S.ot-S.owe))} · الإجازات ${S.al} يوم · التجديد ${rn}\n${direct?'سيُعتمد الآن ويُقفل كل ما قبل '+addD(d,1)+' ولا يمكن تغييره.':'سيُرسل للسوبر أدمن للموافقة.'}`,`Confirm the final settlement of ${nm(who)} up to ${d}:\nnet balance ${clean(sg(S.ot-S.owe))} · leave ${S.al} d · renewal ${rn}\n${direct?'It will be approved now and everything before '+addD(d,1)+' locked.':'It will be sent to the super admin.'}`)))return;
    tsMut(T=>{const P=T.people[who]=T.people[who]||{};P.settle=S;if(direct)apply(P,S)},direct?X('تم اعتماد الحساب النهائي 🔒','Settlement approved 🔒'):X('أُرسل للاعتماد ⏳','Sent for approval ⏳')).then(ok=>{if(!ok)return;if(direct)tsNote([who],X(`اعتُمد الحساب النهائي للتايم شيت حتى ${d} 🔒`,`Timesheet final settlement up to ${d} approved 🔒`));else tsNote([supMail()],X(`طلب اعتماد الحساب النهائي للتايم شيت لـ ${nm(who)} حتى ${d} ⏳`,`Please approve the timesheet settlement of ${nm(who)} up to ${d} ⏳`))})});
   on('#stOk',()=>{if(!sup())return;const P0=prof(who),S0=P0.settle;if(!confirm(X(`اعتماد الحساب النهائي لـ ${nm(who)}؟ سيُقفل كل ما قبل ${addD(S0.d,1)} ولا يمكن تغييره.`,`Approve the settlement of ${nm(who)}? Everything before ${addD(S0.d,1)} will be locked.`)))return;tsMut(T=>{const P=T.people[who];apply(P,P.settle)},X('تم الاعتماد 🔒','Approved 🔒')).then(ok=>ok&&tsNote([who,S0.by],X(`اعتُمد الحساب النهائي للتايم شيت حتى ${S0.d} 🔒`,`Timesheet final settlement up to ${S0.d} approved 🔒`)))});
   on('#stNo',()=>{if(!confirm(X('حذف طلب الحساب النهائي؟','Remove the settlement request?')))return;const by=(prof(who).settle||{}).by;tsMut(T=>{delete T.people[who].settle}).then(ok=>ok&&sup()&&tsNote([who,by],X('رُفض طلب الحساب النهائي للتايم شيت – راجع الأرقام وأرسله من جديد','The timesheet settlement request was rejected – check the figures and send it again')))});
   on('#stUn',()=>{if(!sup())return;if(!confirm(X('إلغاء اعتماد الحساب النهائي؟ يبقى الرصيد الافتتاحي كما هو لكن تُفتح الحقول للتعديل.','Revoke the settlement? Opening values stay but become editable again.')))return;tsMut(T=>{const P=T.people[who];P.settle.st='revoked';delete P.settle})})}
  v.querySelectorAll('[name=tsded]').forEach(r=>r.onchange=()=>v.querySelectorAll('label.opt').forEach(x=>x.classList.toggle('on',x.querySelector('input').checked)));
  on('#cLoc',()=>{if(!navigator.geolocation)return toast(X('تعذّر تحديد الموقع','Location unavailable'));navigator.geolocation.getCurrentPosition(async p=>{try{const a=(await(await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${p.coords.latitude}&lon=${p.coords.longitude}&accept-language=de`)).json()).address||{};if(a.country_code!=='de')return toast(X('الموقع خارج ألمانيا','Location is outside Germany'));const k=Object.keys(STATES).find(c=>String(a.state||'').includes(STATES[c]));if(!k)return toast(X('تعذّر تحديد الولاية','State not found'));q('#cSt').value=k;toast(STATES[k])}catch(_){toast(X('تعذّر تحديد الموقع','Location unavailable'))}},()=>toast(X('تعذّر تحديد الموقع','Location unavailable')),{timeout:12000})});
  if(q('#cB')){const ch=()=>{const b=q('#cB').checked?BRK:0,m=tmn(tval(v,'cE'))-tmn(tval(v,'cS'))-b,W=nv(q('#cW'))||40,L2=law(null,null,{s:tval(v,'cS'),e:tval(v,'cE'),b});q('#cHint').className='hint'+(m>0&&!L2.some(w=>w[0]==='er')?'':' er');
     q('#cHint').innerHTML=esc(X(`الدوام ${tval(v,'cS')}–${tval(v,'cE')}، الاستراحة ${b} دقيقة = ${clean(hm(Math.max(0,m)))} يومياً · الحصة اليومية من ${W} ساعة أسبوعياً = ${clean(hm(W*12))}`,`Work ${tval(v,'cS')}–${tval(v,'cE')}, break ${b} min = ${clean(hm(Math.max(0,m)))} a day · daily share of ${W} h/week = ${clean(hm(W*12))}`))+(W>48?'<br>⚠ '+X('أكثر من 48 ساعة أسبوعياً يتجاوز المعدل المسموح (§3 ArbZG)','More than 48 h a week exceeds the permitted average (§3 ArbZG)'):'')+L2.map(w=>'<br>⚠ '+w[1]+': '+esc(w[2])).join('')};
     q('#cW').oninput=ch;
   brkWire(v,q('#cB'),'cS','cE',ch);v.querySelectorAll('#cS select,#cE select').forEach(x=>x.onchange=ch);ch()}
  v.querySelectorAll('#cClose select').forEach(x=>x.addEventListener('change',()=>{const cl=tval(v,'cClose'),e0=tval(v,'cE'),box=q('#cE');box.outerHTML=tsel('cE',e0,cl);q('#cE').querySelectorAll('select').forEach(y=>y.onchange=ch);ch()}));
  on('#cSave',()=>{if(!adm())return;const c={start:tval(v,'cS'),end:tval(v,'cE'),brk:q('#cB').checked?BRK:0,weekly:nv(q('#cW'))||40,lvH:nv(q('#cLv'))||8,close:tval(v,'cClose'),closeF:tval(v,'cCloseF'),state:q('#cSt').value,ded:(v.querySelector('[name=tsded]:checked')||{}).value||'bank_first'};if(tmn(c.end)-tmn(c.start)-c.brk<=0||tmn(c.end)>tmn(c.close))return toast(X('أوقات الدوام غير صحيحة','Invalid work times'));if(c.weekly>60)return toast(X('الحد الأعلى 60 ساعة أسبوعياً (§3 ArbZG)','Maximum 60 h a week (§3 ArbZG)'));tsMut(S=>Object.assign(S.cfg,c),X('تم النشر للجميع ✓','Applied to everyone ✓'))})}}
function openTS(sub0){if(!F||!me)return;who=who||me;if(sub0)sub=sub0;let v=document.getElementById('tsx');if(!v){v=document.createElement('div');v.id='tsx';v.className='vw tsw';document.body.appendChild(v)}markTab(true);tsDraw();
 tsLoad(true).then(()=>{if(!TS.people[me]&&!adm())sub='set';tsDraw()},()=>tsDraw())}
function closeTS(){const v=document.getElementById('tsx');if(v)v.remove();markTab(false);if(typeof render==='function')render()}
window.afsTimesheet=openTS;
window.afsTsTest={get TS(){return TS},set TS(x){TS=tsNorm(x);tsVER++},stat,dayInfo,bankAt,bankNow,alLeft,allocate,simulate,hols,monthStat,sickUsed,weekStat,balBefore};
/* ================= AFS Family hooks ================= */
const tsOn=()=>!!(F&&typeof mem==='function'&&mem()&&!mem().tsOff);
let tsTried=false;
/* home banner with quick "register today" */
function banner(){const T=today();let line1=X('اضغط لفتح التايم شيت','Tap to open the timesheet'),line2='',quick='';
 if(TS&&prof(me)){const s=stat(me,curM()),x=dayInfo(me,T),a=attAt(me,T);const wk=weekStat(me,wkOf(T));line1=X('هذا الأسبوع ','This week ')+clean(hm(wk.cr))+' / '+clean(hm(wk.plan));line2=(bankToday(me)<0?X('عليّ ','I owe '):X('رصيدي ','My balance '))+clean(sg(bankToday(me)))+' · '+X('السنوية ','Annual ')+alNow(me);
  const st=a?X('اليوم مسجّل: ','Today logged: ')+a.s+'–'+a.e+' ('+clean(hm(x.min))+')':x.lv?X('اليوم: ','Today: ')+kn(x.k):x.k==='pre'?'':(x.k==='hol'?X('اليوم عطلة رسمية','Today is a public holiday'):x.k==='we'?X('اليوم عطلة نهاية الأسبوع','Today is the weekend'):X('اليوم غير مسجّل بعد','Today not logged yet'));
  if(x.k!=='pre'&&!x.lv)quick=`<div class="tsq"><span>${st}</span><div class="tsqb">${a?'':`<button type="button" data-tsquick>✓ ${X('تسجيل اليوم','Log today')} ${C().start}–${C().end}</button>`}<button type="button" data-tsday>${a?X('تعديل','Edit'):X('وقت آخر','Other time')}</button></div></div>`;else if(st)quick=`<div class="tsq"><span>${st}</span></div>`}
 else if(TS)line2=X('ابدأ بضبط بياناتك','Start by setting up your data');
 return`<div class="bn tsbn" data-tsgo><div class="tsbt"><i>⏱</i><div><b>${X('التايم شيت','Timesheet')}</b><span>${line1}</span>${line2?`<br><span>${line2}</span>`:''}</div></div>${quick}</div>`}
try{const _home=home;home=function(){const h=_home.apply(this,arguments);return tsOn()?h+banner():h}}catch(_){}
try{const _bw=bindWeather;bindWeather=function(){const r=_bw.apply(this,arguments);document.querySelectorAll('[data-tsgo]').forEach(b=>b.onclick=e=>{if(e.target.closest('button'))return;openTS()});
  const qk=document.querySelector('[data-tsquick]');if(qk)qk.onclick=e=>{e.stopPropagation();qk.disabled=true;qk.textContent='…';const d=today();tsMut(S=>{const A=S.att[me]=S.att[me]||{};if(!A[d])A[d]={s:S.cfg.start,e:clampT(S.cfg.end,closeOf(d)),b:S.cfg.brk}},X('تم تسجيل اليوم ✓','Today logged ✓'))};
  const dy=document.querySelector('[data-tsday]');if(dy)dy.onclick=e=>{e.stopPropagation();dayOpen(today(),me)};
  if(tsOn()&&!TS&&!tsTried&&dfolder()){tsTried=true;tsLoad().then(()=>{if(tab==='home'&&!document.querySelector('.ov,.vw'))render()},()=>{})}return r}}catch(_){}
/* bottom tab "التايم شيت" while it is switched on */
const TAB=['ts','⏱','التايم شيت'];try{if(typeof EN==='object'&&!EN['التايم شيت'])EN['التايم شيت']='Timesheet'}catch(_){}
const syncTab=()=>{try{const i=TABS.findIndex(t=>t[0]==='ts'),on=tsOn();if(on&&i<0)TABS.splice(Math.max(TABS.length-1,0),0,TAB);if(!on&&i>=0)TABS.splice(i,1)}catch(_){}};
try{const _render=render;render=function(){syncTab();if(tab==='ts')tab='home';const r=_render.apply(this,arguments);
  const b=document.querySelector('.tabs [data-t="ts"]');if(b)b.onclick=()=>openTS();
  document.querySelectorAll('.tabs [data-t]').forEach(x=>{if(x.dataset.t!=='ts')x.addEventListener('click',()=>{const v=document.getElementById('tsx');if(v){v.remove()}},true)});
  if(document.getElementById('tsx')){markTab(true);tsDraw()}return r}}catch(_){}
const setCard=()=>{const off=!tsOn();return`<div class="card"><b>⏱ ${X('التايم شيت (الدوام)','Timesheet')}</b><p class="mu">${X('أرشفة وحساب ساعات العمل والإجازات. عند التفعيل يظهر تبويب «التايم شيت» في الأسفل وبانر في الرئيسية. الإخفاء خاص بحسابك فقط ولا يحذف أي بيانات.','Archive and calculate working hours and leave. When on, a “Timesheet” tab and a home banner appear. Hiding affects only your account and deletes nothing.')}</p>
 <div class="seg2"><button data-tsvis="1" class="${off?'':'on'}">${X('مفعّل','On')}</button><button data-tsvis="0" class="${off?'on':''}">${X('مخفي','Hidden')}</button></div>${off?'':`<button class="p" id="tsOpen" style="width:100%">${X('فتح التايم شيت','Open timesheet')}</button>`}</div>`};
try{const _st=settings;settings=function(){const h=_st.apply(this,arguments),k='<div class="card"><b>اللغة</b>',i=h.indexOf(k);return i>=0?h.slice(0,i)+setCard()+h.slice(i):setCard()+h}}catch(_){}
try{const _bs=bindSet;bindSet=function(){const r=_bs.apply(this,arguments);const o=document.getElementById('tsOpen');if(o)o.onclick=()=>openTS();
  document.querySelectorAll('[data-tsvis]').forEach(b=>b.onclick=()=>{const off=b.dataset.tsvis==='0';if(off===!tsOn())return;mut(d=>{const x=(d.members||[]).find(m=>m.email===me);if(x){if(off)x.tsOff=true;else delete x.tsOff}})});return r}}catch(_){}
addEventListener('resize',()=>{const v=document.getElementById('tsx');if(v)v.style.bottom=tabsH()+'px'});
/* ================= styles ================= */
const css=document.createElement('style');css.textContent=`
.tsw{--wt:#b86e00;--an:#4f6bd8;--cp:#8a5cc7;--sk:#d0577b;--ho:#c0392b}
#tsx{position:fixed;top:0;left:0;right:0;bottom:0;z-index:4;background:var(--bg);color:var(--tx);display:block;overflow:auto;-webkit-overflow-scrolling:touch;padding:0 12px 24px;height:auto}
#tsx>*{max-width:640px;margin-left:auto;margin-right:auto}
.tsw .ic{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;font-size:18px;line-height:1;flex:none;font-style:normal}
.tsw .ic.lg2{width:34px;height:34px;font-size:26px}
.tsw .tbar{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 0 8px;background:var(--bg)}
.tsw .ttl{font-size:17px;color:var(--pr);display:block;line-height:1.3}.tsw select.who{margin:3px 0 0;height:36px;padding:4px 8px;font-size:14px}
.tsw .ib{width:42px;height:42px;min-width:42px;padding:0;border-radius:12px;font-size:18px;line-height:1;display:inline-flex;align-items:center;justify-content:center;flex:none}
.tsw .stabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:4px 0 10px}
.tsw .stabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:8px 2px;min-height:62px;border-radius:12px;font-size:11.5px;line-height:1.2;min-width:0}
.tsw .stabs button .ic{width:24px;height:24px;font-size:20px}.tsw .stabs button.on{background:var(--pr);color:#fff;border-color:var(--pr);font-weight:700}
.tsw .mnav{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0 10px}.tsw .mnav b{font-size:16px}
.tsw .nb{width:44px;height:40px;padding:0;font-size:20px;line-height:1;display:inline-flex;align-items:center;justify-content:center}
.tsw .wide{width:100%;display:flex;align-items:center;justify-content:center;gap:8px}
.tsw .btn2{margin-bottom:10px}.tsw .btn2 button{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:8px 10px;line-height:1.25}
.tsw .card.inner{margin:10px 0;padding:10px}
.tsw .shd{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}.tsw .shd h2{margin:0;font-size:17px}
.tsw .cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.tsw .cal .h{font-size:11px;color:var(--mu);text-align:center}
.tsw .d{height:50px;border:1px solid var(--bd);border-radius:9px;padding:4px 1px 2px;text-align:center;background:var(--card);cursor:pointer;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:space-between;user-select:none}
.tsw .d b{font-size:13px;line-height:1.1}.tsw .d .dv{display:flex;align-items:center;justify-content:center;height:16px;font-size:10.5px;line-height:1;white-space:nowrap}
.tsw .d.we{background:color-mix(in srgb,var(--mu) 11%,var(--card))}.tsw .d.hol{background:color-mix(in srgb,var(--ho) 13%,var(--card));border-color:color-mix(in srgb,var(--ho) 45%,var(--bd))}
.tsw .d.work{background:color-mix(in srgb,var(--ok) 16%,var(--card));border-color:var(--ok)}.tsw .d.short{background:color-mix(in srgb,var(--wt) 20%,var(--card));border-color:var(--wt)}
.tsw .d.absent,.tsw .d.unpaid{background:color-mix(in srgb,var(--er) 12%,var(--card));border:1px dashed var(--er)}.tsw .d.absent .dv,.tsw .d.unpaid .dv{color:var(--er);font-weight:700}
.tsw .d.annual{background:color-mix(in srgb,var(--an) 26%,var(--card));border-color:var(--an)}.tsw .d.comp{background:color-mix(in srgb,var(--cp) 26%,var(--card));border-color:var(--cp)}.tsw .d.sick{background:color-mix(in srgb,var(--sk) 24%,var(--card));border-color:var(--sk)}
.tsw .d.pre{opacity:.4}.tsw .d.arch{opacity:.8;background:repeating-linear-gradient(135deg,var(--card) 0 6px,color-mix(in srgb,var(--mu) 12%,var(--card)) 6px 12px);border:1px dashed var(--mu)}.tsw .d.arch .dv{color:var(--mu)}.tsw .box.arc{margin-top:8px;font-size:13px}.tsw .d.today{outline:2px solid var(--pr);outline-offset:1px}.tsw .d.sel{box-shadow:inset 0 0 0 2px var(--pr)}
.tsw .lg{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:11.5px;color:var(--mu);margin-top:10px}.tsw .lg i{display:inline-block;width:12px;height:12px;border-radius:4px;vertical-align:-1px;margin-inline-end:4px}
.tsw .g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.tsw .g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.tsw .kpi{background:var(--bg);border-radius:12px;padding:10px 4px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:2px}.tsw .kpi b{display:block;font-size:18px;line-height:1.3}.tsw .kpi span:not(.ic){font-size:11.5px;color:var(--mu)}
.tsw .kv{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:7px 0;border-bottom:1px solid color-mix(in srgb,var(--bd) 60%,transparent)}.tsw .kv:last-child{border:0}.tsw .kv>span:first-child{color:var(--mu);font-size:13px}.tsw .kv>b{text-align:end}
.tsw .box{background:var(--bg);border-radius:12px;padding:10px 12px;margin:8px 0}.tsw .box.ok{color:var(--ok);font-weight:700}.tsw .box.er{color:var(--er);font-weight:700}.tsw .box.wt,.tsw .wt{color:var(--wt)}
.tsw .fld{display:block;margin:0 0 8px}.tsw .fld>span{display:block;font-size:12.5px;color:var(--mu);margin-bottom:2px}.tsw .fld input,.tsw .fld select{margin:0}
.tsw .tsel{display:flex;align-items:center;gap:4px;direction:ltr}.tsw .tsel select{padding:6px 4px;text-align:center;flex:1;margin:0;min-width:0}.tsw .tsel b{color:var(--mu)}
.tsw .opt{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--bd);border-radius:12px;margin:0 0 8px;cursor:pointer;background:var(--card)}.tsw .opt.on{border-color:var(--pr);box-shadow:inset 0 0 0 1px var(--pr)}.tsw .opt input{width:20px;height:20px;margin:0;flex:none}.tsw .opt .ic{width:26px;height:26px;font-size:20px}
.tsw .dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-inline-end:6px}
.tsw .hint{font-size:12.5px;padding:8px 10px;border-radius:10px;margin:0 0 10px;background:color-mix(in srgb,var(--pr) 10%,var(--card))}.tsw .hint.er{color:var(--er);background:color-mix(in srgb,var(--er) 12%,var(--card))}
.tsw .tw{overflow-x:auto}.tsw table.t{width:100%;border-collapse:collapse;font-size:12.5px}.tsw table.t th,.tsw table.t td{border-bottom:1px solid var(--bd);padding:6px 3px;text-align:center}.tsw table.t th{color:var(--mu);font-size:11.5px}.tsw table.t td:first-child{text-align:start}
.tsw table.t .tsel{gap:2px}.tsw table.t .tsel select{height:34px;font-size:14px;padding:0;min-width:32px;-webkit-appearance:none;appearance:none;text-align:center;text-align-last:center;background:var(--card)}.tsw table.t th,.tsw table.t td{padding:6px 2px}.tsw table.t input[type=checkbox]{width:20px;height:20px;margin:0}.tsw table.t .brk{width:52px;height:34px;padding:0 4px;margin:0;text-align:center}
.tsw button:disabled{opacity:.45}
.tsw .stl{border:2px solid var(--pr)}.tsw .stl.ok{border-color:var(--ok)}.tsw .stl.wt{border-color:var(--wt)}
.tsw .box.bal{display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center;padding:12px}.tsw .box.bal b{font-size:26px;line-height:1.2}.tsw .box.bal span{font-size:12.5px;font-weight:600}
.tsw .box.bal.ok{background:color-mix(in srgb,var(--ok) 12%,var(--card))}.tsw .box.bal.er{background:color-mix(in srgb,var(--er) 11%,var(--card))}
.tsw table.wk tr.fut td{color:var(--mu)}.tsw table.wk .shn{font-size:10px;color:var(--pr);font-weight:700;white-space:normal}.tsw table.wk tr.shr td{background:color-mix(in srgb,var(--pr) 6%,transparent)}.tsw table.wk td div{font-size:10.5px}
.tsw .d{position:relative}.tsw .d.lx::after{content:'';position:absolute;top:3px;inset-inline-end:3px;width:7px;height:7px;border-radius:50%;background:var(--er)}
.tsw .box.lw{font-size:12.5px;font-weight:400;margin:6px 0;padding:8px 10px}.tsw .box.lw.er{background:color-mix(in srgb,var(--er) 10%,var(--card))}.tsw .box.lw.wt{background:color-mix(in srgb,var(--wt) 12%,var(--card))}
.tsw table.wk{font-size:11.5px;table-layout:fixed}.tsw table.wk th,.tsw table.wk td{padding:6px 1px;white-space:nowrap;overflow:hidden;text-overflow:clip}.tsw table.wk th{font-size:10.5px}.tsw table.wk td:first-child,.tsw table.wk th:first-child{width:21%}.tsw table.wk tr:last-child td{border-top:2px solid var(--bd);border-bottom:0}.tsw table.wk .mu{font-size:10.5px}
.tsw .dI{position:relative;display:flex;align-items:center}.tsw .dI>.ic{position:absolute;inset-inline-start:12px;pointer-events:none;width:20px;height:20px;font-size:17px}
.tsw .dI input{width:100%;height:46px;min-height:46px;margin:0;padding:0 12px;padding-inline-start:42px;direction:ltr;text-align:start;-webkit-appearance:none;appearance:none;display:flex;align-items:center;line-height:46px;box-sizing:border-box;background:var(--card)}
.tsw[dir=rtl] .dI input{text-align:right}.tsw .dI input::-webkit-date-and-time-value{text-align:inherit;margin:0}.tsw .dI input::-webkit-calendar-picker-indicator{opacity:0;position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;cursor:pointer}
.tsw .chk{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--bd);border-radius:12px;margin:0 0 8px;background:var(--card);cursor:pointer;font-size:14px}.tsw .chk input{width:22px;height:22px;margin:0;flex:none;accent-color:var(--pr)}
.tsw .chk.sm{display:inline-flex;flex-direction:column;gap:2px;padding:2px;border:0;margin:0;background:none;font-size:10.5px;color:var(--mu)}.tsw .chk.sm input{width:20px;height:20px}
.tsw .btn3{margin-bottom:10px}.tsw .btn3 button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:62px;padding:8px 4px;font-size:12.5px;line-height:1.2}.tsw .btn3 button.on{background:var(--pr);color:#fff;border-color:var(--pr)}
.tsw .pbar{border:2px solid var(--pr)}.tsw .pbar .row{display:flex;align-items:center;gap:8px}.tsw .pbar p{margin:4px 0 8px}
.tsw .d.sel{background:color-mix(in srgb,var(--pr) 30%,var(--card))!important;box-shadow:inset 0 0 0 2px var(--pr)}
.tsbn{flex-direction:column;align-items:stretch;gap:10px;background:linear-gradient(135deg,#5b46c6,#241a63)}
.tsbn .tsbt{display:flex;align-items:center;gap:16px}.tsbn .tsbt i{font-style:normal;font-size:44px;width:52px;text-align:center;flex:none}
.tsq{display:flex;flex-direction:column;gap:8px;position:relative;z-index:1;background:#ffffff1f;border-radius:14px;padding:10px 12px}.tsq>span{font-size:13px}
.tsqb{display:flex;gap:8px}.tsqb button{flex:1;background:#fff;color:#241a63;border:0;font-weight:700;padding:10px 8px;min-height:44px}.tsqb button+button{flex:0 0 auto;background:#ffffff33;color:#fff}
#tsRep{position:fixed;inset:0;z-index:70;background:#fff;color:#111;overflow:auto;-webkit-overflow-scrolling:touch;font:14px Tajawal,system-ui,sans-serif}
#tsRep .rbar{position:sticky;top:0;display:flex;gap:6px;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;background:#12474a;z-index:2}#tsRep .rbar button{background:#ffffff22;color:#fff;border:0}
#tsRep .rpage{max-width:780px;margin:0 auto;padding:18px 16px 40px}#tsRep h1{font-size:20px;margin:0;color:#12474a}#tsRep h3{margin:18px 0 6px;font-size:15px;color:#12474a}
#tsRep table{width:100%;border-collapse:collapse;margin:8px 0}#tsRep th,#tsRep td{border:1px solid #cfc6b2;padding:5px 6px;text-align:start;vertical-align:top;font-size:12.5px}#tsRep th{background:#f1ebdd}#tsRep tfoot td{font-weight:800;background:#e8f1ee}#tsRep .num{white-space:nowrap;text-align:end}#tsRep .sm{color:#666;font-size:12px}
#tsRep .kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}#tsRep .kpi div{border:1px solid #cfc6b2;border-radius:10px;padding:8px;text-align:center}#tsRep .kpi b{display:block;font-size:17px;color:#12474a}
@media print{@page{size:A4;margin:12mm}html,body{background:#fff!important;padding:0!important}body>*:not(#tsRep):not(#afsRep){display:none!important}#tsRep{position:static;overflow:visible}#tsRep .np{display:none!important}#tsRep .rpage{padding:0;max-width:none}#tsRep tr{break-inside:avoid}}`;document.head.appendChild(css);
if(document.readyState!=='loading')setTimeout(()=>{try{if(typeof me!=='undefined'&&me&&F)render()}catch(_){}},0);
})();
