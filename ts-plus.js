/* AFS Family v43 – Timesheet add-on (ts-plus.js)
   Archive and calculation of working hours, merged from "AFS Timesheet" (ts-v6) without approvals,
   requests, schedules or a separate server. Same engine: 8 h/day × 5 days + 30 min break, monthly target
   (default 160 h), overtime carried over month to month, shortfalls covered from the overtime balance,
   annual / compensatory / sick leave, German public holidays by state.
   v44: break checkbox (08:00–16:30 with / 08:00–16:00 without), multi-day selection with the same times, tidy date fields.
   v43: own bottom tab "التايم شيت", quick "register today" on the home banner, even icon sizes.
   Data: AM_Timesheet.json in the AFS Family data folder on Google Drive. */
(()=>{'use strict';if(window.__afsTS)return;window.__afsTS=1;
try{document.querySelector('meta[name=app-version]').setAttribute('content','v44')}catch(_){}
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
function tsel(id,v){const[h,m]=(v||'08:00').split(':').map(Number),mins=[...new Set([...Array(12)].map((_,i)=>i*5).concat(m))].sort((a,b)=>a-b);
 return`<div class="tsel" id="${id}"><select data-hh aria-label="HH">${[...Array(24)].map((_,i)=>`<option ${i===h?'selected':''}>${pad(i)}</option>`).join('')}</select><b>:</b><select data-mm aria-label="MM">${mins.map(i=>`<option ${i===m?'selected':''}>${pad(i)}</option>`).join('')}</select></div>`}
const tval=(root,id)=>{const b=root.querySelector('#'+id);return b?b.querySelector('[data-hh]').value+':'+b.querySelector('[data-mm]').value:''};
const BRK=30,mn2t=n=>{n=((n%1440)+1440)%1440;return pad(Math.floor(n/60))+':'+pad(n%60)};
function tset(root,id,v){const b=root.querySelector('#'+id);if(!b)return;const[h,m]=v.split(':');b.querySelector('[data-hh]').value=h;const mm=b.querySelector('[data-mm]');if(![...mm.options].some(o=>o.value===m)){const o=document.createElement('option');o.textContent=m;mm.appendChild(o)}mm.value=m}
const brkBox=(id,on,short)=>`<label class="chk${short?' sm':''}"><input type="checkbox" ${id?`id="${id}"`:'data-b'} ${on?'checked':''}><span>${short?X('استراحة','Break'):X('يوجد استراحة (30 دقيقة)','Break (30 min)')}</span></label>`;
/* ticking the break adds 30 min to the end time, unticking removes them (08:00–16:30 ⇄ 08:00–16:00); both times stay editable */
function brkWire(root,cb,sId,eId,after){cb.addEventListener('change',()=>{tset(root,eId,mn2t(tmn(tval(root,eId))+(cb.checked?BRK:-BRK)));if(after)after()})}
const dIn=(type,id,v)=>`<div class="dI">${ic('📅')}<input type="${type}" id="${id}" value="${esc(v)}"></div>`;
const fld=(l,inner)=>`<label class="fld"><span>${l}</span>${inner}</label>`;
/* ================= storage ================= */
const TSN='AM_Timesheet.json';let TS=null,tsFid=null,tsSnap='',tsLoading=null,tsAt=0,tsVER=0,tsErr='';
const DEFCFG={start:'08:00',end:'16:30',brk:30,monthly:160,state:'HE',ded:'bank_first'};
const tsNorm=j=>{j=j&&typeof j==='object'?j:{};j.v=1;j.cfg=Object.assign({},DEFCFG,j.cfg||{});j.people=j.people||{};j.att=j.att||{};j.leaves=Array.isArray(j.leaves)?j.leaves:[];return j};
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
const prof=id=>TS&&TS.people[id]||null,tStart=p=>p&&p.trackFrom?mFirst(p.trackFrom):'';
const reqM=p=>!p?+C().monthly:(+p.mH||(+p.wH?p.wH*4:+C().monthly));
const isPart=p=>reqM(p)<+C().monthly;
const dayMin=p=>Math.min(DAY(),Math.round(reqM(p)*3));
const hConflict=(w,m)=>w>0&&m>0&&(m<w-1e-9||m>w*4+1e-9);
const ORDER={bank_first:['comp','annual'],annual_first:['annual','comp'],annual:['annual'],bank:['comp']};
function allocate(type,list,al,bankMin,policy,dm){const kinds={},n={annual:0,comp:0,unpaid:0,sick:0};dm=dm||DAY();
 if(type==='sick'){list.forEach(d=>{kinds[d]='sick';n.sick++});return{kinds,...n}}
 const pol=policy||C().ded,mix=['bank_first','annual_first'].includes(pol);
 const ord=type==='comp'?(mix?['comp','annual']:['comp']):type==='annual'?(mix?['annual','comp']:['annual']):(ORDER[pol]||ORDER.bank_first),cap={annual:Math.max(0,Math.floor(al)),comp:Math.max(0,Math.floor(bankMin/dm))};
 list.forEach(d=>{const k=ord.find(x=>cap[x]>0)||'unpaid';if(k!=='unpaid')cap[k]--;kinds[d]=k;n[k]++});return{kinds,...n}}
const leaveDays=(a,b)=>{const all=daysR(a,b);return{list:all.filter(isWork),hol:all.filter(d=>dow(d)<5&&hName(d))}};
let IDX=null,IDXv=-1;const MS={};
const fresh=()=>{if(IDXv!==tsVER){IDX={};TS.leaves.forEach(l=>{const m=IDX[l.emp]||(IDX[l.emp]={});(l.list||[]).forEach(d=>m[d]={l,k:(l.kinds||{})[d]||'annual'})});IDXv=tsVER;for(const k in MS)delete MS[k]}};
const leaveAt=(id,d)=>{fresh();return(IDX[id]||{})[d]},attAt=(id,d)=>(TS.att[id]||{})[d];
function dayInfo(id,d){const p=prof(id);if(!p||(tStart(p)&&d<tStart(p)))return{k:'pre',min:0};const DM=dayMin(p),h=hName(d),we=dow(d)>=5,lv=leaveAt(id,d),a=attAt(id,d);
 if(lv&&!we&&!h)return{k:lv.k,min:lv.k==='unpaid'?0:DM,lv:lv.l};
 if(a){const min=span(a.s,a.e,a.b);return{k:min>=DM?'work':'short',min,a}}
 if(h&&!we)return{k:'hol',min:isPart(p)?0:DM,h};
 if(we)return{k:'we',min:0};
 if(!isPart(p)&&d<today())return{k:'absent',min:0};
 return{k:'none',min:0}}
function monthStat(id,m){fresh();const key=id+'|'+m+'|'+today();if(MS[key])return MS[key];const p=prof(id)||{},pre=!p.trackFrom||m<p.trackFrom,req=pre?0:reqM(p)*60;let cr=0,lost=0;const n={work:0,short:0,absent:0,annual:0,comp:0,sick:0,hol:0,unpaid:0};
 if(!pre)daysR(mFirst(m),mLast(m)).forEach(d=>{const x=dayInfo(id,d);cr+=x.min;if(x.k==='unpaid')lost+=dayMin(p);if(n[x.k]!=null)n[x.k]++});return MS[key]={cr,req,diff:cr-req,n,pre,lost}}
const usedKinds=(id,k,yr)=>TS.leaves.filter(l=>l.emp===id).reduce((s,l)=>s+Object.entries(l.kinds||{}).filter(([d,v])=>v===k&&(!yr||d.startsWith(yr))).length,0);
const compMin=(id,f)=>TS.leaves.filter(l=>l.emp===id).reduce((s,l)=>s+Object.entries(l.kinds||{}).filter(([d,v])=>v==='comp'&&f(d)).length*(l.dm||dayMin(prof(id))),0);
/* overtime balance at the start of month m = opening balance + every completed month's difference − comp leave taken before m */
function bankAt(id,m){const p=prof(id);if(!p||!p.trackFrom)return 0;const cur=curM(),end=m<cur?m:cur;let b=(+p.bank0||0)-compMin(id,d=>d<mFirst(m)),i=0;for(let k=p.trackFrom;k<end&&i<600;k=addM(k,1),i++)b+=monthStat(id,k).diff;return b}
/* usable balance now = balance at the start of this month − comp days already booked from this month on */
const bankNow=id=>bankAt(id,curM())-compMin(id,d=>d>=mFirst(curM()));
function anniv(p,after){if(!p.hire)return'';const md=p.hire.slice(5);let y=+after.slice(0,4);for(let i=0;i<300;i++,y++){let d=y+'-'+md;if(md==='02-29'&&dim(y,2)<29)d=y+'-02-28';if(d>after)return d}return''}
function accr(p){const T=today();if(!p||!p.hire||!p.trackFrom||!(+p.alYear>0))return{n:0,next:p&&p.hire?anniv(p,T):''};let last=addD(tStart(p),-1),d,n=0,i=0;while((d=anniv(p,last))&&d<=T&&i++<200){if(d>p.hire)n++;last=d}return{n,next:d||''}}
const alLeft=id=>{const p=prof(id);if(!p)return 0;return r2((+p.al0||0)+accr(p).n*(+p.alYear||0)-usedKinds(id,'annual'))};
const sickUsed=id=>{const p=prof(id),y=today().slice(0,4);return usedKinds(id,'sick',y)+(p&&p.trackFrom&&p.trackFrom.slice(0,4)===y?+p.sick0||0:0)};
function stat(id,m){const s=monthStat(id,m),before=bankAt(id,m),comp=compMin(id,d=>d.startsWith(m)),after=before+s.diff-comp,cov=s.diff<0?Math.min(-s.diff,Math.max(0,before-comp)):0;return Object.assign({},s,{before,comp,after,cov,ok:s.diff>=0||after>=0})}
function simulate(m,a,b,bankH,al,p){const D=dayMin(p),wd=daysR(mFirst(m),mLast(m)).filter(isWork),{list:all,hol}=leaveDays(a,b),list=all.filter(d=>d.startsWith(m)),A=allocate('regular',all,al,bankH*60,null,D),inM={annual:0,comp:0,unpaid:0};
 list.forEach(d=>inM[A.kinds[d]]++);const outside=wd.filter(d=>!list.includes(d)),hd=daysR(mFirst(m),mLast(m)).filter(d=>dow(d)<5&&hName(d)).length,cr=(inM.annual+inM.comp+outside.length+(isPart(p)?0:hd))*D,req=reqM(p)*60;
 return{list,all,hol,A,inM,outside,hd,cr,req,diff:cr-req,alAfter:al-A.annual}}
/* ================= UI state ================= */
let who='',ym=curM(),sub='cal',SIM=null,pick=null;
const pickable=d=>{const x=dayInfo(who,d);return canEdit(who)&&x.k!=='pre'&&!x.lv};
const canEdit=id=>id===me||adm(),people=()=>(F&&F.members||[]).filter(m=>!m.blocked&&(adm()||m.email===me));
const KC={work:'var(--ok)',short:'var(--wt)',absent:'var(--er)',annual:'var(--an)',comp:'var(--cp)',sick:'var(--sk)',hol:'var(--ho)',unpaid:'var(--er)'};
const KN={work:['دوام كامل','Full day'],short:['أقل من المطلوب','Short day'],absent:['غياب / بدون تسجيل','Absent / not logged'],annual:['إجازة سنوية','Annual leave'],comp:['من الساعات المتراكمة','From overtime'],sick:['إجازة مرضية','Sick leave'],hol:['عطلة رسمية','Public holiday'],unpaid:['إجازة غير مغطاة (0 ساعة)','Uncovered leave (0 h)'],pre:['قبل بدء الحساب','Before tracking start'],we:['عطلة نهاية الأسبوع','Weekend'],none:['لم يُسجَّل بعد','Not logged yet']};
const kn=k=>X(...(KN[k]||[k,k]));
const LVI={annual:'🌴',comp:'⏱',sick:'🤒',unpaid:'✕',regular:'🗓'};
const LTY={regular:['إجازة (حسب ترتيب الاستقطاع)','Leave (deduction order)'],annual:['إجازة سنوية','Annual leave'],comp:['إجازة تعويضية (من المتراكم)','Comp. leave (overtime)'],sick:['إجازة مرضية','Sick leave']};
const DED={bank_first:['من المتراكم أولاً ثم السنوية','Overtime first, then annual'],annual_first:['من السنوية أولاً ثم المتراكم','Annual first, then overtime'],annual:['من السنوية فقط','Annual leave only'],bank:['من المتراكم فقط','Overtime only']};
const legend=(ks=['work','short','absent','annual','comp','unpaid','sick','hol'])=>`<div class="lg">${ks.map(k=>`<span><i style="background:${KC[k]}"></i>${kn(k)}</span>`).join('')}</div>`;
const navA=()=>L.lang==='en'?['‹','›']:['›','‹'];
const CELL={absent:'✕',annual:'🌴',comp:'⏱',sick:'🤒',unpaid:'✕',hol:'🏛'};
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
function statCard(id,m){const s=stat(id,m),p=prof(id);if(s.pre)return`<div class="card"><p class="mu" style="margin:0">${kn('pre')} (${p&&p.trackFrom?mtitle(p.trackFrom):'—'})</p></div>`;
 return`<div class="card"><div class="g3"><div class="kpi"><b>${hm(s.cr)}</b><span>${X('الساعات المحتسبة','Credited')}</span></div><div class="kpi"><b>${hm(s.req)}</b><span>${X('المطلوب','Required')}</span></div><div class="kpi"><b class="${s.diff<0?'er':'ok'}">${sg(s.diff)}</b><span>${X('الفرق','Difference')}</span></div></div>
 <div class="box ${s.ok?'ok':'er'}">${s.ok?X('✓ تحقق المطلوب ','✓ Target reached ')+hm(s.req):X('⚠ ينقص ','⚠ Missing ')+hm(-s.after)+X(' ولا يغطيه الرصيد',' – not covered by the balance')}</div>
 ${s.cov?`<div class="kv"><span>${X('عُوِّض من الساعات المتراكمة','Covered from overtime')}</span><b class="wt">${hm(s.cov)}</b></div>`:''}${s.lost?`<div class="kv"><span>${X('خُصم بسبب أيام غير مغطاة','Lost to uncovered days')}</span><b class="er">${hm(-s.lost)}</b></div>`:''}
 <div class="kv"><span>${X('الساعات المتراكمة أول الشهر','Overtime at month start')}</span><b>${sg(s.before)}</b></div>${s.comp?`<div class="kv"><span>${X('إجازة تعويضية في هذا الشهر','Comp. leave this month')}</span><b class="wt">${hm(-s.comp)}</b></div>`:''}<div class="kv"><span>${X('الرصيد بعد الشهر','Balance after month')}</span><b class="${s.after<0?'er':'ok'}">${sg(s.after)}</b></div>
 <div class="kv"><span>${X('الإجازة السنوية المتبقية','Annual leave left')}</span><b>${iso(alLeft(id))} ${X('يوم','d')}</b></div><div class="kv"><span>${X('المرضية هذه السنة','Sick days this year')}</span><b>${sickUsed(id)}${p.sickMax?' / '+p.sickMax:''}</b></div>
 <div class="mu" style="margin-top:6px">${Object.keys(s.n).filter(k=>s.n[k]).map(k=>kn(k)+' '+s.n[k]).join(' · ')}</div></div>`}
function vCal(){if(!prof(who))return setupCard();
 const pb=pick?`<div class="card pbar"><div class="row"><b style="flex:1">${X('اختيار عدة أيام','Select several days')}: ${pick.size}</b><button id="pkX" class="ib" aria-label="cancel">✕</button></div><p class="mu">${X('اضغط على الأيام في التقويم لتحديدها ثم سجّلها بنفس التوقيت.','Tap days on the calendar, then log them with the same times.')}</p>
 <div class="g2 btn2"><button id="pkWk">${ic('\u2705')}<span>${X('أيام العمل حتى اليوم','Workdays up to today')}</span></button><button class="p" id="pkGo" ${pick.size?'':'disabled'}>${ic('\u23F1')}<span>${X('تسجيل المحدد','Log selected')}</span></button></div></div>`:'';
 return`${pb}<div class="card">${calGrid(ym,d=>{const x=dayInfo(who,d);return{cls:x.k+(pick&&pick.has(d)?' sel':''),html:x.k==='work'||x.k==='short'?hm(x.min):(CELL[x.k]||'')}})}${legend()}</div>
 ${canEdit(who)?`<div class="g3 btn3"><button class="p" id="tsTable">${ic('📝')}<span>${X('الشهر كجدول','Month table')}</span></button><button id="tsPick" class="${pick?'on':''}">${ic('☑️')}<span>${X('عدة أيام','Several days')}</span></button><button id="tsLv">${ic('🌴')}<span>${X('تسجيل إجازة','Record leave')}</span></button></div>`:''}${statCard(who,ym)}`}
function vLv(){if(!prof(who))return setupCard();const L2=TS.leaves.filter(l=>l.emp===who).sort((a,b)=>a.from<b.from?1:-1),b=bankNow(who),p=prof(who);
 return`<div class="card"><div class="g3"><div class="kpi">${ic('🌴')}<b>${iso(alLeft(who))}</b><span>${X('السنوية المتبقية','Annual left')}</span></div><div class="kpi">${ic('⏱')}<b>${hm(b)}</b><span>${X('المتراكم','Overtime')}</span></div><div class="kpi">${ic('🤒')}<b>${sickUsed(who)}${p.sickMax?'/'+p.sickMax:''}</b><span>${X('المرضية','Sick')}</span></div></div>
 <div class="mu" style="margin-top:8px">${X('ترتيب الاستقطاع','Deduction order')}: <b>${X(...DED[C().ded])}</b> · ${X('الإضافة السنوية القادمة','Next annual addition')}: <b>${(n=>n?dfull(n)+' (+'+p.alYear+')':'—')(accr(p).next)}</b></div>
 ${canEdit(who)?`<button class="p wide" id="tsLv" style="margin-top:10px">${ic('🌴')}${X('تسجيل إجازة','Record leave')}</button>`:''}</div>
 ${L2.map(l=>{const n={annual:0,comp:0,unpaid:0,sick:0};Object.values(l.kinds||{}).forEach(v=>n[v]++);return`<div class="card"><div class="row">${ic(LVI[l.type]||'🗓')}<b style="flex:1">${X(...(LTY[l.type]||LTY.regular))}</b><b>${rng(l.from,l.to)}</b></div>
 <div class="kv"><span>${l.list.length} ${X('يوم عمل','workdays')}</span><b>${['annual','comp','unpaid','sick'].filter(k=>n[k]).map(k=>`<span style="color:${KC[k]}">${LVI[k]} ${n[k]}</span>`).join(' + ')}</b></div>${l.note?`<div class="mu">${esc(l.note)}</div>`:''}
 ${canEdit(who)?`<button class="e wide" data-lvdel="${l.id}" style="margin-top:6px">${X('حذف الإجازة (يعيد الرصيد)','Delete leave (restores balance)')}</button>`:''}</div>`}).join('')||`<p class="mu">${X('لا توجد إجازات مسجلة.','No leave recorded.')}</p>`}`}
function vRep(){if(!prof(who))return setupCard();let h=statCard(who,ym)+`<div class="g2 btn2"><button class="p" id="tsPdf">${ic('🖨')}<span>${X('التقرير الشهري PDF','Monthly report PDF')}</span></button><button id="tsWa">${ic('💬')}<span>${X('مشاركة','Share')}</span></button></div>`;
 if(adm()){const R=(F.members||[]).filter(m=>prof(m.email)).map(m=>({m,s:stat(m.email,ym)})).filter(r=>!r.s.pre);if(R.length>1)h+=`<div class="card"><b>${X('ملخص الجميع','Everyone')}</b><div class="tw"><table class="t"><tr><th>${X('الاسم','Name')}</th><th>${X('المحتسب','Credited')}</th><th>${X('المطلوب','Req.')}</th><th>${X('الفرق','Diff.')}</th><th>${X('الرصيد','Balance')}</th><th>${X('سنوية','Annual')}</th></tr>${R.map(({m,s})=>`<tr><td translate="no">${esc(m.name)}</td><td>${hm(s.cr)}</td><td>${hm(s.req)}</td><td class="${s.diff<0?'er':'ok'}">${sg(s.diff)}</td><td>${sg(s.after)}</td><td>${iso(alLeft(m.email))}</td></tr>`).join('')}</table></div></div>`}
 return h}
const calcNote=()=>X(`القاعدة: ${hm(DAY())} يومياً × 5 أيام + ${C().brk} دقيقة استراحة (${C().start}–${C().end}). المطلوب شهرياً ${C().monthly} ساعة. الإجازة المغطاة والعطل الرسمية تُحسب يوماً كاملاً، وغير المغطاة = 0. الفائض يتراكم ويُرحَّل، والنقص يُعوَّض من الرصيد.`,`Rule: ${hm(DAY())} a day × 5 days + ${C().brk} min break (${C().start}–${C().end}). Monthly target ${C().monthly} h. Covered leave and public holidays count a full day; uncovered = 0. Surplus carries over; shortfalls are covered from the balance.`);
function vSim(){const p=prof(who);if(!SIM)SIM={a:'',b:'',bank:p?r2(bankNow(who)/60):16,al:p?alLeft(who):13,w:140,b2:42};
 return`<div class="card"><b>${X('محاكاة الإجازة (نفس حساب التايم شيت)','Leave simulation (same engine)')}</b><div class="kv"><span>${X('ترتيب الاستقطاع','Deduction order')}</span><b>${X(...DED[C().ded])}</b></div><div class="kv"><span>${X('الولاية','State')}</span><b>${STATES[C().state]}</b></div>
 <div class="card inner" id="srp"></div><div class="g2">${fld(X('الساعات المتراكمة (ساعة)','Overtime (h)'),`<input type="number" id="sb" value="${SIM.bank}" step="0.5" inputmode="decimal">`)}${fld(X('الإجازة المتبقية (يوم)','Annual left (days)'),`<input type="number" id="sa" value="${SIM.al}" step="0.5" inputmode="decimal">`)}</div>
 ${p?`<button id="sMine" class="wide">${X('استخدام بيانات ','Use data of ')}<span translate="no">${esc(nm(who))}</span></button>`:''}</div><div id="r1"></div>
 <div class="card"><b>${X('شهر بساعات ناقصة','Month with fewer hours')}</b><div class="g2">${fld(X('ساعات العمل الفعلية','Hours worked'),`<input type="number" id="sw" value="${SIM.w}" step="0.5" inputmode="decimal">`)}${fld(X('الساعات المتراكمة','Overtime balance'),`<input type="number" id="s2" value="${SIM.b2}" step="0.5" inputmode="decimal">`)}</div><div id="r2"></div></div>
 <p class="mu">${calcNote()}</p>`}
function vSet(){const p=prof(who)||{},A=adm(),ce=canEdit(who),c=C();
 return`${ce?`<div class="card"><b>${X('بيانات الحساب لـ ','Profile of ')}<span translate="no">${esc(nm(who))}</span></b>
 ${fld(X('تاريخ التعيين','Hire date'),dIn('date','pHire',p.hire||''))}${fld(X('بدء الحساب من شهر','Start tracking from'),dIn('month','pFrom',p.trackFrom||curM()))}
 <div class="g2">${fld(X('الساعات المتراكمة في البداية','Opening overtime (h)'),`<input type="number" id="pBank" value="${r2((+p.bank0||0)/60)}" step="0.25" inputmode="decimal">`)}${fld(X('الإجازات المتبقية في البداية','Opening annual leave'),`<input type="number" id="pAl" value="${p.al0??''}" step="0.5" inputmode="decimal">`)}</div>
 <div class="g2">${fld(X('الإجازة السنوية (يوم/سنة) *','Annual leave (days/year) *'),`<input type="number" id="pAy" value="${p.alYear??''}" step="0.5" min="0" inputmode="decimal">`)}${fld(X('حد المرضية السنوي','Yearly sick limit'),`<input type="number" id="pSm" value="${p.sickMax||''}" inputmode="numeric" placeholder="—">`)}</div>
 <div class="g2">${fld(X('الساعات المطلوبة أسبوعياً','Hours per week'),`<input type="number" id="pW" value="${p.wH||''}" step="0.5" min="0" inputmode="decimal" placeholder="—">`)}${fld(X('الساعات المطلوبة شهرياً','Hours per month'),`<input type="number" id="pM" value="${p.mH||''}" step="0.5" min="0" inputmode="decimal" placeholder="—">`)}</div><div class="hint" id="pHint"></div>
 ${fld(X('المرضية المستخدمة هذه السنة قبل البدء','Sick days used this year before start'),`<input type="number" id="pS0" value="${p.sick0||''}" inputmode="numeric" placeholder="0">`)}
 <p class="mu">${X('أدخل الرصيد الافتتاحي كما هو في أول يوم من شهر بدء الحساب. الأيام قبل هذا الشهر لا تُحسب، وتُضاف الإجازة السنوية تلقائياً في كل ذكرى تعيين بعده.','Enter the balances as of the first day of the start month. Earlier days are not counted; annual leave is added automatically on every hire anniversary after it.')}</p>
 <button class="p wide" id="pSave">${X('حفظ','Save')}</button></div>`:''}
 ${A?`<div class="card"><b>${X('إعدادات الدوام (تُطبَّق على الجميع)','Work settings (for everyone)')}</b>
 <div class="g2">${fld(X('بداية الدوام','Start'),tsel('cS',c.start))}${fld(X('نهاية الدوام','End'),tsel('cE',c.end))}</div>
 ${brkBox('cB',c.brk>0)}<div class="hint" id="cHint"></div>${fld(X('الساعات الشهرية','Monthly hours'),`<input type="number" id="cM" value="${c.monthly}" inputmode="decimal">`)}
 ${fld(X('الولاية (العطل الرسمية)','State (public holidays)'),`<select id="cSt">${Object.entries(STATES).map(([k,v])=>`<option value="${k}" ${c.state===k?'selected':''}>${v}</option>`).join('')}</select>`)}<button id="cLoc" class="wide" style="margin-bottom:10px">${ic('📍')}${X('الولاية من موقعي','State from my location')}</button>
 <div class="fld"><span>${X('ترتيب استقطاع الإجازة','Leave deduction order')}</span>${Object.keys(ORDER).map(k=>`<label class="opt ${c.ded===k?'on':''}"><input type="radio" name="tsded" value="${k}" ${c.ded===k?'checked':''}><span>${X(...DED[k])}</span></label>`).join('')}</div>
 <button class="p wide" id="cSave">${X('حفظ ونشر للجميع','Save & apply to everyone')}</button></div>`:`<div class="card"><p class="mu" style="margin:0">${calcNote()}</p></div>`}`}
/* ================= sheets ================= */
function dayOpen(d,id){id=id||who;const x=dayInfo(id,d),can=canEdit(id)&&x.k!=='pre',a0=attAt(id,d),a=a0||{s:C().start,e:C().end,b:C().brk};
 const o=tsSheet(dlong(d),`${hName(d)?`<p class="er">${esc(hName(d))}</p>`:''}<div class="card"><div class="kv"><span translate="no">${esc(nm(id))}</span><b>${kn(x.k)}</b></div><div class="kv"><span>${X('الساعات المحتسبة','Credited')}</span><b>${hm(x.min)}</b></div>
 ${x.lv?`<div class="kv"><span>${X(...(LTY[x.lv.type]||LTY.regular))}</span><b>${rng(x.lv.from,x.lv.to)}</b></div>`:''}</div>
 ${x.lv&&can?`<button class="e wide" id="dLv">${X('حذف هذه الإجازة كاملة','Delete this whole leave')}</button>`:''}
 ${can&&!x.lv?`<div class="card"><div class="g2">${fld(X('الحضور','Start'),tsel('s',a.s))}${fld(X('الانصراف','End'),tsel('e',a.e))}</div>${brkBox('b',(a.b??C().brk)>0)}<div class="box" id="pv"></div>
 <div class="g2 btn2"><button class="p" id="sv">${X('حفظ','Save')}</button><button id="full">${X('يوم كامل ','Full day ')}${iso(C().start+'–'+C().end)}</button></div>${a0?`<button class="e wide" id="cl" style="margin-top:8px">${X('مسح التسجيل','Clear entry')}</button>`:''}</div>`:''}`),q=s=>o.querySelector(s);
 const dl=q('#dLv');if(dl)dl.onclick=()=>{if(!confirm(X('حذف الإجازة؟','Delete leave?')))return;const lid=x.lv.id;o.remove();tsMut(S=>S.leaves=S.leaves.filter(l=>l.id!==lid))};
 if(!can||x.lv)return;const pv=()=>{q('#pv').innerHTML=X('الساعات: ','Hours: ')+'<b>'+hm(span(tval(o,'s'),tval(o,'e'),q('#b').checked?BRK:0))+'</b>'};o.querySelectorAll('select').forEach(i=>i.onchange=pv);brkWire(o,q('#b'),'s','e',pv);pv();
 const put=v=>{o.remove();tsMut(S=>{(S.att[id]=S.att[id]||{})[d]=v})};
 q('#sv').onclick=()=>put({s:tval(o,'s'),e:tval(o,'e'),b:q('#b').checked?BRK:0});q('#full').onclick=()=>put({s:C().start,e:C().end,b:C().brk});
 const c=q('#cl');if(c)c.onclick=()=>{o.remove();tsMut(S=>{if(S.att[id])delete S.att[id][d]})}}
function multiSheet(L0){if(!L0.length)return;const id=who,a0=attAt(id,L0[0])||{s:C().start,e:C().end,b:C().brk},had=L0.some(d=>attAt(id,d));
 const o=tsSheet(X('تسجيل ','Log ')+L0.length+X(' يوم',' days'),`<div class="card"><div class="mu">${L0.map(d=>dshort(d)).join(' · ')}</div></div>
 <div class="card"><div class="g2">${fld(X('الحضور','Start'),tsel('s',a0.s))}${fld(X('الانصراف','End'),tsel('e',a0.e))}</div>${brkBox('b',(a0.b??C().brk)>0)}<div class="box" id="pv"></div>
 <button class="p wide" id="sv">${X('حفظ للأيام المحددة','Save for selected days')}</button>${had?`<button class="e wide" id="cl" style="margin-top:8px">${X('مسح تسجيل الأيام المحددة','Clear selected days')}</button>`:''}</div>`),q=s=>o.querySelector(s);
 const pv=()=>{const m=span(tval(o,'s'),tval(o,'e'),q('#b').checked?BRK:0);q('#pv').innerHTML=X('لكل يوم: ','Per day: ')+'<b>'+hm(m)+'</b> · '+X('المجموع: ','Total: ')+'<b>'+hm(m*L0.length)+'</b>'};
 o.querySelectorAll('select').forEach(i=>i.onchange=pv);brkWire(o,q('#b'),'s','e',pv);pv();
 q('#sv').onclick=()=>{const v={s:tval(o,'s'),e:tval(o,'e'),b:q('#b').checked?BRK:0};if(span(v.s,v.e,v.b)<=0)return toast(X('أوقات غير صحيحة','Invalid times'));o.remove();pick=null;tsMut(S=>{const A=S.att[id]=S.att[id]||{};L0.forEach(d=>A[d]=Object.assign({},v))},X('تم تسجيل ','Logged ')+L0.length+X(' يوم ✓',' days ✓'))};
 const c=q('#cl');if(c)c.onclick=()=>{if(!confirm(X('مسح تسجيل الأيام المحددة؟','Clear the selected days?')))return;o.remove();pick=null;tsMut(S=>{const A=S.att[id];if(A)L0.forEach(d=>delete A[d])})}}
function tableSheet(){const p=prof(who),st=tStart(p),T=today(),R=daysR(mFirst(ym),mLast(ym)).filter(d=>(!st||d>=st)&&!(leaveAt(who,d)&&isWork(d))&&(isWork(d)||attAt(who,d)));
 const o=tsSheet(mtitle(ym),`<p class="mu">${X('حدّد الأيام وأوقات الحضور والانصراف (نظام 24 ساعة). الأيام غير المحددة تُمسح. أيام الإجازة لا تظهر هنا.','Tick the days and set the times (24 h). Unticked days are cleared. Leave days are not listed.')}</p>
 <div class="g2 btn2"><button id="tAll">${X('تحديد حتى اليوم','Tick up to today')}</button><button id="tNone">${X('إلغاء التحديد','Untick all')}</button></div>
 <div class="card inner"><b>${X('توقيت موحّد للأيام المحددة','Same times for the ticked days')}</b><div class="g2">${fld(X('الحضور','Start'),tsel('uS',C().start))}${fld(X('الانصراف','End'),tsel('uE',C().end))}</div>${brkBox('uB',C().brk>0)}<button class="p wide" id="tApply">${X('تطبيق على الأيام المحددة','Apply to ticked days')}</button></div>
 <div class="tw"><table class="t"><tr><th></th><th>${X('اليوم','Day')}</th><th>${X('الحضور','Start')}</th><th>${X('الانصراف','End')}</th><th>${X('استراحة','Brk')}</th><th>${X('ساعات','Hours')}</th></tr>${R.map(d=>{const a=attAt(who,d);return`<tr data-r="${d}"><td><input type="checkbox" data-on ${a?'checked':''}></td><td style="white-space:nowrap">${+d.slice(8)} <span class="mu">${wdn(d)}</span></td><td>${tsel('s'+d,a?a.s:C().start)}</td><td>${tsel('e'+d,a?a.e:C().end)}</td><td>${brkBox('',(a?a.b??C().brk:C().brk)>0,1)}</td><td data-hrs></td></tr>`}).join('')}</table></div>
 <div class="box" id="tTot"></div><button class="p wide" id="tSave">${X('حفظ الشهر','Save month')}</button>`),q=s=>o.querySelector(s),rows=()=>[...o.querySelectorAll('tr[data-r]')];
 const up=()=>{let tot=0;rows().forEach(tr=>{const d=tr.dataset.r,on=tr.querySelector('[data-on]').checked,m=span(tval(tr,'s'+d),tval(tr,'e'+d),tr.querySelector('[data-b]').checked?BRK:0);tr.querySelector('[data-hrs]').innerHTML=on?hm(m):'—';tr.style.opacity=on?1:.55;if(on)tot+=m});q('#tTot').innerHTML=X('مجموع الأيام المحددة: ','Ticked total: ')+'<b>'+hm(tot)+'</b>'};
 rows().forEach(tr=>{const d=tr.dataset.r;tr.querySelectorAll('select,[data-on]').forEach(i=>i.onchange=up);brkWire(tr,tr.querySelector('[data-b]'),'s'+d,'e'+d,up)});brkWire(o,q('#uB'),'uS','uE');up();
 q('#tApply').onclick=()=>{const S0=tval(o,'uS'),E0=tval(o,'uE'),B0=q('#uB').checked;let n=0;rows().forEach(tr=>{if(!tr.querySelector('[data-on]').checked)return;const d=tr.dataset.r;tset(tr,'s'+d,S0);tset(tr,'e'+d,E0);tr.querySelector('[data-b]').checked=B0;n++});up();toast(n?X(`طُبّق على ${n} يوم – اضغط «حفظ الشهر»`,`Applied to ${n} days – press “Save month”`):X('حدّد الأيام أولاً','Tick the days first'))};
 q('#tAll').onclick=()=>{rows().forEach(tr=>{if(tr.dataset.r<=T&&isWork(tr.dataset.r))tr.querySelector('[data-on]').checked=true});up()};q('#tNone').onclick=()=>{rows().forEach(tr=>tr.querySelector('[data-on]').checked=false);up()};
 q('#tSave').onclick=()=>{const v={};rows().forEach(tr=>{const d=tr.dataset.r;v[d]=tr.querySelector('[data-on]').checked?{s:tval(tr,'s'+d),e:tval(tr,'e'+d),b:tr.querySelector('[data-b]').checked?BRK:0}:null});o.remove();
  tsMut(S=>{const A=S.att[who]=S.att[who]||{};Object.entries(v).forEach(([d,x])=>{if(x)A[d]=x;else delete A[d]})})}}
function leaveForm(type0){const p=prof(who);let typ=type0||'regular',A=null;
 const o=tsSheet(X('تسجيل إجازة','Record leave'),`<div class="fld"><span>${X('نوع الإجازة','Leave type')}</span>${['regular','annual','comp','sick'].map(k=>`<div class="opt ${k===typ?'on':''}" data-ty="${k}">${ic(LVI[k])}<div><b>${X(...LTY[k])}</b><div class="mu">${k==='regular'?X(...DED[C().ded]):k==='annual'?X('المتبقي: ','Left: ')+alLeft(who)+X(' يوم',' d'):k==='comp'?X('الرصيد: ','Balance: ')+hm(bankNow(who)):X('تُحسب دواماً كاملاً ولا تُخصم من أي رصيد','Counts as a full day, nothing is deducted')}</div></div></div>`).join('')}</div>
 <div class="card inner" id="rp"></div><div class="card" id="pv"></div>${fld(X('ملاحظة (اختياري)','Note (optional)'),'<input id="nt">')}<button class="p wide" id="sv">${X('حفظ الإجازة','Save leave')}</button>`),q=s=>o.querySelector(s);
 const calc=([a,b])=>{if(!a)return{err:X('اختر الفترة من التقويم','Pick the period on the calendar')};if(tStart(p)&&a<tStart(p))return{err:X('الفترة قبل بداية الحساب','Period is before tracking start')};const{list,hol}=leaveDays(a,b);if(!list.length)return{err:X('لا توجد أيام عمل في الفترة','No working days in this period'),list,hol};
  const clash=TS.leaves.some(l=>l.emp===who&&l.list.some(d=>list.includes(d)));A=allocate(typ,list,alLeft(who),bankNow(who),null,dayMin(p));
  return{list,hol,A,err:clash?X('تتداخل مع إجازة مسجلة','Overlaps a recorded leave'):'',warn:typ==='sick'&&p.sickMax&&sickUsed(who)+list.length>p.sickMax?X('يتجاوز حد المرضية','Exceeds the sick-day limit'):''}};
 const mark=d=>{const k=A&&A.kinds[d];if(k)return{cls:k,html:CELL[k]};return{cls:dow(d)>=5?'we':hName(d)?'hol':''}};
 const pv=()=>{A=null;const r=calc(P.get());let h='';if(r.list&&r.list.length){const dm=dayMin(p),al=alLeft(who),bk=bankNow(who);h+=`<div class="kv"><span>${X('أيام العمل المحتسبة','Workdays counted')}</span><b>${r.list.length}</b></div>`;
   if(r.hol.length)h+=`<div class="kv"><span>${X('عطل رسمية مستثناة','Public holidays excluded')}</span><b>${r.hol.length}</b></div>`;
   if(typ!=='sick')h+=`${r.A.annual?`<div class="kv"><span><i class="dot" style="background:var(--an)"></i>${X('من الإجازة السنوية','From annual leave')}</span><b>${r.A.annual} → ${iso(r2(al-r.A.annual))}</b></div>`:''}${r.A.comp?`<div class="kv"><span><i class="dot" style="background:var(--cp)"></i>${X('من الساعات المتراكمة','From overtime')}</span><b>${r.A.comp} (${hm(r.A.comp*dm)}) → ${hm(bk-r.A.comp*dm)}</b></div>`:''}${r.A.unpaid?`<div class="kv"><span><i class="dot" style="background:var(--er)"></i>${X('غير مغطاة — 0 ساعة','Not covered — 0 h')}</span><b class="er">${r.A.unpaid}</b></div><div class="box er">⚠ ${r.A.unpaid} ${X('يوم غير مغطى ولن يُحتسب ساعات عمل','day(s) not covered — they count 0 hours')}</div>`:''}`;
   else h+=`<div class="kv"><span>${X('مرضية','Sick')}</span><b>${r.A.sick}</b></div>`}
  if(r.err)h+=`<div class="box er">⚠ ${r.err}</div>`;if(r.warn)h+=`<div class="box wt">⚠ ${r.warn}</div>`;q('#pv').innerHTML=h+legend(['annual','comp','unpaid','sick','hol']);q('#sv').disabled=!!r.err;P.redraw()};
 const P=rangePicker(q('#rp'),{start:ym+'-01',mark,on:pv});o.querySelectorAll('[data-ty]').forEach(x=>x.onclick=()=>{typ=x.dataset.ty;o.querySelectorAll('[data-ty]').forEach(y=>y.classList.toggle('on',y===x));pv()});pv();
 q('#sv').onclick=()=>{const[a,b]=P.get(),r0=calc([a,b]);if(r0.err)return toast(r0.err);const note=q('#nt').value.trim();o.remove();
  tsMut(S=>{const r=calc([a,b]);if(r.err)throw new Error(r.err);S.leaves.push({id:uid(),emp:who,type:typ,from:r.list[0],to:r.list[r.list.length-1],list:r.list,kinds:r.A.kinds,dm:dayMin(prof(who)),note,at:Date.now(),by:me})})}}
/* ================= report ================= */
function report(){const p=prof(who),s=stat(who,ym);if(s.pre)return toast(X('هذا الشهر قبل بداية الحساب','This month is before tracking start'));const D=daysR(mFirst(ym),mLast(ym)),old=document.getElementById('tsRep');if(old)old.remove();
 const r=document.createElement('div');r.id='tsRep';r.dir=L.lang==='en'?'ltr':'rtl';const rows=D.map(d=>({d,x:dayInfo(who,d)}));
 r.innerHTML=`<div class="rbar np"><button id="rx">✕</button><button id="rp">🖨 ${X('طباعة / حفظ PDF','Print / Save PDF')}</button></div><div class="rpage">
 <div style="display:flex;justify-content:space-between;gap:10px;border-bottom:3px solid #12474a;padding-bottom:8px"><div><h1>${X('تقرير الدوام الشهري','Monthly timesheet report')}</h1><div style="font-size:16px;font-weight:700;margin-top:3px">${mtitle(ym)} · <span translate="no">${esc(nm(who))}</span></div></div><div class="sm" style="text-align:end"><b translate="no">${esc(typeof bname==='function'?bname():'AFS Family')}</b><br>${X('تاريخ الإصدار','Issued')}: ${new Date().toLocaleString(LOC(),{dateStyle:'medium',timeStyle:'short',hourCycle:'h23'})}</div></div>
 <div class="kpi"><div><b>${clean(hm(s.cr))}</b>${X('الساعات المحتسبة','Credited')}</div><div><b>${clean(hm(s.req))}</b>${X('المطلوب','Required')}</div><div><b>${clean(sg(s.diff))}</b>${X('الفرق','Difference')}</div></div>
 <table><tr><th>${X('الساعات المتراكمة أول الشهر','Overtime at month start')}</th><td class="num">${clean(sg(s.before))}</td><th>${X('الرصيد بعد الشهر','Balance after month')}</th><td class="num">${clean(sg(s.after))}</td></tr>
 <tr><th>${X('الإجازة السنوية المتبقية','Annual leave left')}</th><td class="num">${alLeft(who)}</td><th>${X('المرضية هذه السنة','Sick days this year')}</th><td class="num">${sickUsed(who)}${p.sickMax?' / '+p.sickMax:''}</td></tr>
 <tr><th>${X('النتيجة','Result')}</th><td colspan="3">${s.ok?X('تحقق المطلوب','Target reached'):X('لم يتحقق المطلوب','Target not reached')}${s.cov?' · '+X('عُوِّض من المتراكم ','covered from overtime ')+clean(hm(s.cov)):''}${s.comp?' · '+X('إجازة تعويضية ','comp. leave ')+clean(hm(s.comp)):''}</td></tr></table>
 <h3>${X('تفاصيل الأيام','Daily details')}</h3><table><thead><tr><th>${X('التاريخ','Date')}</th><th>${X('اليوم','Day')}</th><th>${X('الحالة','Status')}</th><th>${X('الحضور','In')}</th><th>${X('الانصراف','Out')}</th><th class="num">${X('الساعات','Hours')}</th></tr></thead>
 <tbody>${rows.filter(({x})=>x.k!=='pre'&&(x.k!=='we'||x.a)).map(({d,x})=>`<tr><td dir="ltr" style="text-align:start">${d}</td><td>${wdl(d)}</td><td>${kn(x.k)}${x.h?' · '+esc(x.h):''}</td><td>${x.a?x.a.s:''}</td><td>${x.a?x.a.e:''}</td><td class="num">${x.min?clean(hm(x.min)):''}</td></tr>`).join('')}</tbody>
 <tfoot><tr><td colspan="5">${X('المجموع','Total')}</td><td class="num">${clean(hm(s.cr))}</td></tr></tfoot></table>
 <p class="sm">${Object.keys(s.n).filter(k=>s.n[k]).map(k=>kn(k)+': '+s.n[k]).join(' · ')}</p><p class="sm">${calcNote()}</p></div>`;
 document.body.appendChild(r);r.querySelector('#rx').onclick=()=>r.remove();const ot=document.title;
 r.querySelector('#rp').onclick=()=>{document.title=X('دوام ','Timesheet ')+nm(who)+' '+ym;const bk=()=>{document.title=ot;removeEventListener('afterprint',bk)};addEventListener('afterprint',bk);window.print()}}
const repText=()=>{const s=stat(who,ym);return`⏱ ${X('الدوام','Timesheet')} – ${nm(who)} – ${mtitle(ym)}\n${X('المحتسب','Credited')}: ${clean(hm(s.cr))} / ${clean(hm(s.req))}\n${X('الفرق','Difference')}: ${clean(sg(s.diff))}\n${X('الرصيد بعد الشهر','Balance after month')}: ${clean(sg(s.after))}\n${X('الإجازة المتبقية','Annual left')}: ${alLeft(who)}`};
/* ================= simulator ================= */
function bSim(){const p=prof(who)||null;let P;const run=()=>{[SIM.a,SIM.b]=P.get();SIM.bank=+$('#sb').value||0;SIM.al=+$('#sa').value||0;SIM.w=+$('#sw').value||0;SIM.b2=+$('#s2').value||0;
  if(!SIM.a)$('#r1').innerHTML='';else{const ms=[...new Set(daysR(SIM.a,SIM.b).map(d=>d.slice(0,7)))];let chain=null,html='',A0=null;
   ms.forEach(m=>{const r=simulate(m,SIM.a,SIM.b,SIM.bank,SIM.al,p);if(!A0){A0=r;chain=SIM.bank*60-r.A.comp*dayMin(p)}const after=chain+r.diff,ok=r.diff>=0||after>=0,cov=r.diff<0?Math.min(-r.diff,Math.max(0,chain)):0;
    html+=`<div class="card"><div class="row" style="margin-bottom:8px"><b>${mtitle(m)}</b><span class="${ok?'ok':'er'}">${ok?'✓':'⚠'}</span></div>${calGrid(m,d=>{const k=r.A.kinds[d];if(k&&d.startsWith(m))return{cls:k,html:CELL[k]};if(dow(d)>=5)return{cls:'we'};if(hName(d))return{cls:'hol',html:CELL.hol};return{cls:'work',html:hm(dayMin(p))}})}
    <div class="kv"><span>${kn('work')}</span><b>${r.outside.length} × ${hm(dayMin(p))}</b></div>${r.hd?`<div class="kv"><span>${kn('hol')}</span><b>${r.hd}</b></div>`:''}${r.inM.annual?`<div class="kv"><span>${kn('annual')}</span><b>${r.inM.annual}</b></div>`:''}${r.inM.comp?`<div class="kv"><span>${kn('comp')}</span><b>${r.inM.comp}</b></div>`:''}${r.inM.unpaid?`<div class="kv"><span>${kn('unpaid')}</span><b class="er">${r.inM.unpaid} × 0</b></div>`:''}
    <div class="g3" style="margin:8px 0"><div class="kpi"><b>${hm(r.cr)}</b><span>${X('المحتسب','Credited')}</span></div><div class="kpi"><b>${hm(r.req)}</b><span>${X('المطلوب','Required')}</span></div><div class="kpi"><b class="${r.diff<0?'er':'ok'}">${sg(r.diff)}</b><span>${X('الفرق','Diff.')}</span></div></div>
    ${cov?`<div class="kv"><span>${X('عُوِّض من المتراكم','Covered from overtime')}</span><b class="wt">${hm(cov)}</b></div>`:''}<div class="kv"><span>${X('المتراكم بعد الشهر','Overtime after month')}</span><b class="${after<0?'er':'ok'}">${sg(after)}</b></div></div>`;chain=after});
   $('#r1').innerHTML=`<div class="card"><div class="kv"><span>${X('أيام العمل في الفترة','Workdays in period')}</span><b>${A0.all.length}</b></div><div class="kv"><span><i class="dot" style="background:var(--an)"></i>${X('من السنوية','From annual')}</span><b>${A0.A.annual}</b></div><div class="kv"><span><i class="dot" style="background:var(--cp)"></i>${X('من المتراكم','From overtime')}</span><b>${A0.A.comp}</b></div>${A0.A.unpaid?`<div class="kv"><span><i class="dot" style="background:var(--er)"></i>${X('غير مغطاة','Not covered')}</span><b class="er">${A0.A.unpaid}</b></div>`:''}<div class="kv"><span>${X('السنوية بعدها','Annual left after')}</span><b>${iso(r2(A0.alAfter))}</b></div>${A0.hol.length?`<div class="mu">${A0.hol.map(d=>dshort(d)+' '+esc(hName(d))).join(' · ')}</div>`:''}${legend(['work','annual','comp','unpaid','hol'])}</div>${html}
   ${p&&canEdit(who)?`<button class="p wide" id="sApply" style="margin-bottom:8px">${X('تنفيذ: تسجيل هذه الإجازة لـ ','Apply: record this leave for ')}<span translate="no">${esc(nm(who))}</span></button><p class="mu">${X('التنفيذ يستخدم الرصيد الحقيقي الحالي، لذلك قد يختلف التوزيع إذا غيّرت الأرقام أعلاه.','Applying uses the real current balance, so the split can differ if you changed the numbers above.')}</p>`:''}`;
   const ap=$('#sApply');if(ap)ap.onclick=()=>{const{list}=leaveDays(SIM.a,SIM.b);if(!list.length)return toast(X('لا توجد أيام عمل','No workdays'));if(tStart(p)&&list[0]<tStart(p))return toast(X('الفترة قبل بداية الحساب','Before tracking start'));
    tsMut(S=>{if(S.leaves.some(l=>l.emp===who&&l.list.some(d=>list.includes(d))))throw new Error(X('تتداخل مع إجازة مسجلة','Overlaps a recorded leave'));const A=allocate('regular',list,alLeft(who),bankNow(who),null,dayMin(prof(who)));S.leaves.push({id:uid(),emp:who,type:'regular',from:list[0],to:list[list.length-1],list,kinds:A.kinds,dm:dayMin(prof(who)),note:X('من المحاكاة','From simulator'),at:Date.now(),by:me})},X('تم تسجيل الإجازة ✓','Leave recorded ✓')).then(ok=>{if(ok){sub='lv';tsDraw()}})}}
  const diff=(SIM.w-reqM(p))*60,bank=SIM.b2*60,cov=diff<0?Math.min(-diff,Math.max(0,bank)):0,after=bank+diff,ok=diff>=0||after>=0;
  $('#r2').innerHTML=`<div class="kv"><span>${X('الفرق','Difference')}</span><b class="${diff<0?'er':'ok'}">${sg(diff)}</b></div>${cov?`<div class="kv"><span>${X('عُوِّض من المتراكم','Covered from overtime')}</span><b class="wt">${hm(cov)}</b></div>`:''}<div class="kv"><span>${X('الرصيد بعد الشهر','Balance after month')}</span><b class="${after<0?'er':'ok'}">${sg(after)}</b></div><div class="box ${ok?'ok':'er'}">${ok?X('✓ يُحتسب الشهر ','✓ Month counts as ')+reqM(p)+X(' ساعة كاملة',' h'):X('⚠ ينقص ','⚠ Missing ')+hm(-after)}</div>`};
 P=rangePicker($('#srp'),{a:SIM.a,b:SIM.b,start:SIM.a||addM(curM(),1)+'-01',on:run});let deb;document.querySelectorAll('#tsx input').forEach(i=>i.oninput=()=>{clearTimeout(deb);deb=setTimeout(run,180)});
 const mn=$('#sMine');if(mn)mn.onclick=()=>{$('#sb').value=r2(bankNow(who)/60);$('#sa').value=alLeft(who);run()};run()}
/* ================= overlay (sits above the content, below the bottom tab bar) ================= */
const tabsH=()=>{const t=document.querySelector('.tabs');return t?t.offsetHeight:0};
function markTab(open){document.querySelectorAll('.tabs [data-t]').forEach(b=>{if(open)b.classList.toggle('on',b.dataset.t==='ts');else if(b.dataset.t==='ts')b.classList.remove('on')})}
function tsDraw(){const v=document.getElementById('tsx');if(!v)return;const st=v.scrollTop;v.dir=L.lang==='en'?'ltr':'rtl';v.style.bottom=tabsH()+'px';
 if(!TS){v.innerHTML=`<div class="tbar">${ic('⏱','lg2')}<b class="ttl" style="flex:1">${X('التايم شيت','Timesheet')}</b><button id="tsClose" class="ib">✕</button></div><div class="card">${tsErr?`<p class="er">${esc(tsErr)}</p><button class="p wide" id="tsRetry">${X('إعادة المحاولة','Try again')}</button>`:`<p class="mu">${X('جارٍ التحميل…','Loading…')}</p>`}</div>`;
  v.querySelector('#tsClose').onclick=closeTS;const rt=v.querySelector('#tsRetry');if(rt)rt.onclick=()=>{tsErr='';tsDraw();tsLoad(true).then(tsDraw,tsDraw)};return}
 if(!people().some(m=>m.email===who))who=me;
 v.innerHTML=header()+`<div id="tsBody">${{cal:vCal,lv:vLv,rep:vRep,sim:vSim,set:vSet}[sub]()}</div><p class="mu" style="text-align:center">AM_Timesheet.json · v44</p>`;
 v.scrollTop=st;bindTS()}
function bindTS(){const v=document.getElementById('tsx'),q=s=>v.querySelector(s),on=(s,f)=>{const e=q(s);if(e)e.onclick=f};
 on('#tsClose',closeTS);on('#tsRs',()=>{toast(X('جارٍ التحديث…','Refreshing…'));tsLoad(true).then(tsDraw,tsDraw)});
 const w=q('#tsWho');if(w)w.onchange=e=>{who=e.target.value;SIM=null;pick=null;tsDraw()};
 v.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>{sub=b.dataset.sub;pick=null;tsDraw();v.scrollTop=0});
 v.querySelectorAll('[data-tm]').forEach(b=>b.onclick=()=>{ym=addM(ym,+b.dataset.tm);tsDraw()});
 if(sub==='cal'){v.querySelectorAll('#tsBody .cal [data-tsd]').forEach(c=>c.onclick=()=>{const d=c.dataset.tsd;if(!pick)return dayOpen(d);if(!pickable(d))return toast(X('لا يمكن اختيار هذا اليوم','This day cannot be selected'));pick.has(d)?pick.delete(d):pick.add(d);tsDraw()});on('#tsTable',tableSheet);
  on('#tsPick',()=>{pick=pick?null:new Set();tsDraw()});on('#pkX',()=>{pick=null;tsDraw()});on('#pkGo',()=>multiSheet([...pick].sort()));
  on('#pkWk',()=>{const T=today();daysR(mFirst(ym),mLast(ym)).forEach(d=>{if(d<=T&&isWork(d)&&pickable(d))pick.add(d)});tsDraw()})}
 on('#tsLv',()=>leaveForm());v.querySelectorAll('[data-lvdel]').forEach(b=>b.onclick=()=>{if(!confirm(X('حذف الإجازة؟ يعود رصيدها تلقائياً.','Delete this leave? Its balance is restored.')))return;const id=b.dataset.lvdel;tsMut(S=>S.leaves=S.leaves.filter(l=>l.id!==id))});
 on('#tsPdf',report);on('#tsWa',()=>{const t=repText();if(navigator.share)navigator.share({text:t}).catch(()=>{});else window.open('https://wa.me/?text='+encodeURIComponent(t),'_blank')});
 if(sub==='sim')bSim();
 if(sub==='set'){const hh=()=>{const x=q('#pHint');if(!x)return;const W=+q('#pW').value||0,M=+q('#pM').value||0;if(hConflict(W,M)){x.className='hint er';x.textContent=X(`⚠ تعارض: ${W} ساعة أسبوعياً تسمح شهرياً بين ${W} و${W*4} ساعة فقط.`,`⚠ Conflict: ${W} h/week allows only ${W}–${W*4} h per month.`);return}
   x.className='hint';const f={wH:W,mH:M};x.textContent=X(`المطلوب شهرياً ${reqM(f)} ساعة · يوم الإجازة/العطلة = ${clean(hm(dayMin(f)))}`,`Monthly ${reqM(f)} h · leave/holiday day = ${clean(hm(dayMin(f)))}`)};
  if(q('#pW')){q('#pW').oninput=hh;q('#pM').oninput=hh;hh()}
  on('#pSave',()=>{const W=+q('#pW').value||0,M=+q('#pM').value||0,ay=q('#pAy').value,fr=q('#pFrom').value;if(ay===''||+ay<0)return toast(X('أدخل عدد أيام الإجازة السنوية','Enter the annual leave days'));if(!/^\d{4}-\d{2}$/.test(fr))return toast(X('اختر شهر بدء الحساب','Choose the start month'));if(hConflict(W,M))return toast(X('تعارض بين الساعات الأسبوعية والشهرية','Weekly and monthly hours conflict'));
   const v2={hire:q('#pHire').value,trackFrom:fr,bank0:Math.round((+q('#pBank').value||0)*60),al0:q('#pAl').value===''?+ay:+q('#pAl').value,alYear:+ay,sickMax:+q('#pSm').value||0,wH:W,mH:M,sick0:+q('#pS0').value||0};tsMut(S=>{S.people[who]=Object.assign(S.people[who]||{},v2)})});
  v.querySelectorAll('[name=tsded]').forEach(r=>r.onchange=()=>v.querySelectorAll('label.opt').forEach(x=>x.classList.toggle('on',x.querySelector('input').checked)));
  on('#cLoc',()=>{if(!navigator.geolocation)return toast(X('تعذّر تحديد الموقع','Location unavailable'));navigator.geolocation.getCurrentPosition(async p=>{try{const a=(await(await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${p.coords.latitude}&lon=${p.coords.longitude}&accept-language=de`)).json()).address||{};if(a.country_code!=='de')return toast(X('الموقع خارج ألمانيا','Location is outside Germany'));const k=Object.keys(STATES).find(c=>String(a.state||'').includes(STATES[c]));if(!k)return toast(X('تعذّر تحديد الولاية','State not found'));q('#cSt').value=k;toast(STATES[k])}catch(_){toast(X('تعذّر تحديد الموقع','Location unavailable'))}},()=>toast(X('تعذّر تحديد الموقع','Location unavailable')),{timeout:12000})});
  if(q('#cB')){const ch=()=>{const b=q('#cB').checked?BRK:0,m=tmn(tval(v,'cE'))-tmn(tval(v,'cS'))-b;q('#cHint').className='hint'+(m>0?'':' er');q('#cHint').textContent=X(`الدوام ${tval(v,'cS')}–${tval(v,'cE')}، الاستراحة ${b} دقيقة = ${clean(hm(Math.max(0,m)))} يومياً`,`Work ${tval(v,'cS')}–${tval(v,'cE')}, break ${b} min = ${clean(hm(Math.max(0,m)))} a day`)};
   brkWire(v,q('#cB'),'cS','cE',ch);v.querySelectorAll('#cS select,#cE select').forEach(x=>x.onchange=ch);ch()}
  on('#cSave',()=>{if(!adm())return;const c={start:tval(v,'cS'),end:tval(v,'cE'),brk:q('#cB').checked?BRK:0,monthly:+q('#cM').value||160,state:q('#cSt').value,ded:(v.querySelector('[name=tsded]:checked')||{}).value||'bank_first'};if(tmn(c.end)-tmn(c.start)-c.brk<=0)return toast(X('أوقات الدوام غير صحيحة','Invalid work times'));tsMut(S=>Object.assign(S.cfg,c),X('تم النشر للجميع ✓','Applied to everyone ✓'))})}}
function openTS(sub0){if(!F||!me)return;who=who||me;if(sub0)sub=sub0;let v=document.getElementById('tsx');if(!v){v=document.createElement('div');v.id='tsx';v.className='vw tsw';document.body.appendChild(v)}markTab(true);tsDraw();
 tsLoad(true).then(()=>{if(!TS.people[me]&&!adm())sub='set';tsDraw()},()=>tsDraw())}
function closeTS(){const v=document.getElementById('tsx');if(v)v.remove();markTab(false);if(typeof render==='function')render()}
window.afsTimesheet=openTS;
window.afsTsTest={get TS(){return TS},set TS(x){TS=tsNorm(x);tsVER++},stat,dayInfo,bankAt,bankNow,alLeft,allocate,simulate,hols,monthStat,sickUsed};
/* ================= AFS Family hooks ================= */
const tsOn=()=>!!(F&&typeof mem==='function'&&mem()&&!mem().tsOff);
let tsTried=false;
/* home banner with quick "register today" */
function banner(){const T=today();let line1=X('اضغط لفتح التايم شيت','Tap to open the timesheet'),line2='',quick='';
 if(TS&&prof(me)){const s=stat(me,curM()),x=dayInfo(me,T),a=attAt(me,T);line1=X('هذا الشهر ','This month ')+clean(hm(s.cr))+' / '+clean(hm(s.req));line2=X('المتراكم ','Overtime ')+clean(sg(bankNow(me)))+' · '+X('السنوية ','Annual ')+alLeft(me);
  const st=a?X('اليوم مسجّل: ','Today logged: ')+a.s+'–'+a.e+' ('+clean(hm(x.min))+')':x.lv?X('اليوم: ','Today: ')+kn(x.k):x.k==='pre'?'':(x.k==='hol'?X('اليوم عطلة رسمية','Today is a public holiday'):x.k==='we'?X('اليوم عطلة نهاية الأسبوع','Today is the weekend'):X('اليوم غير مسجّل بعد','Today not logged yet'));
  if(x.k!=='pre'&&!x.lv)quick=`<div class="tsq"><span>${st}</span><div class="tsqb">${a?'':`<button type="button" data-tsquick>✓ ${X('تسجيل اليوم','Log today')} ${C().start}–${C().end}</button>`}<button type="button" data-tsday>${a?X('تعديل','Edit'):X('وقت آخر','Other time')}</button></div></div>`;else if(st)quick=`<div class="tsq"><span>${st}</span></div>`}
 else if(TS)line2=X('ابدأ بضبط بياناتك','Start by setting up your data');
 return`<div class="bn tsbn" data-tsgo><div class="tsbt"><i>⏱</i><div><b>${X('التايم شيت','Timesheet')}</b><span>${line1}</span>${line2?`<br><span>${line2}</span>`:''}</div></div>${quick}</div>`}
try{const _home=home;home=function(){const h=_home.apply(this,arguments);return tsOn()?h+banner():h}}catch(_){}
try{const _bw=bindWeather;bindWeather=function(){const r=_bw.apply(this,arguments);document.querySelectorAll('[data-tsgo]').forEach(b=>b.onclick=e=>{if(e.target.closest('button'))return;openTS()});
  const qk=document.querySelector('[data-tsquick]');if(qk)qk.onclick=e=>{e.stopPropagation();qk.disabled=true;qk.textContent='…';const d=today();tsMut(S=>{const A=S.att[me]=S.att[me]||{};if(!A[d])A[d]={s:S.cfg.start,e:S.cfg.end,b:S.cfg.brk}},X('تم تسجيل اليوم ✓','Today logged ✓'))};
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
.tsw .d.pre{opacity:.4}.tsw .d.today{outline:2px solid var(--pr);outline-offset:1px}.tsw .d.sel{box-shadow:inset 0 0 0 2px var(--pr)}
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
