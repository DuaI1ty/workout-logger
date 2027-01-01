{
const SESS=window.SESS||{},ALT=window.ALT||{},MUS=window.MUS||{},BASE=window.BASE||{};
const BUILTIN=[...new Set([...Object.keys(MUS),...Object.keys(BASE)])];
const custom=()=>(S.settings&&S.settings.custom)||{};
const libKeys=()=>[...new Set([...BUILTIN,...Object.keys(custom())])];
// Plate-loaded exercises (machines and barbells) Eric counted as 2 sides in his 2026 tracker: he logs the plates on one side
const PERSIDE=['Squat|Hack|Machine','Calf Raise|Hack|Machine','Leg Press|Standard|Machine','Leg Press|Incline|Machine','Bench Press|Incline|Machine','Overhead Press|Seated|Machine','Row|Seated|Machine','Hip Thrust|Standard|Machine','Bench Press|Flat|Barbell','Bench Press|Incline|Barbell','Deadlift|Romanian|Barbell','Deadlift|Trap Bar|Barbell','Deadlift|Other|Barbell','Hip Thrust|Standard|Barbell','Overhead Press|Standing|Barbell','Row|Bent-Over|Barbell','Squat|Back|Barbell'];
const perSide=k=>{const o=S.settings&&S.settings.perSide;return o&&k in o?!!o[k]:PERSIDE.includes(k);};
// Single arm/leg: its own exercise key (Variation "Single-leg ..." or "Single-arm ..."), so it keeps its own history and
// bests, and program targets (written for two legs/arms) never apply to it. Weight and reps are per leg/arm.
const LEGS=['Quads','Hamstrings','Glutes','Calves'];
const isUni=k=>/^Single-(leg|arm)\b/.test(parts(k).v||'');
const uniBase=k=>{if(!isUni(k))return k;const p=parts(k),v=p.v.replace(/^Single-(leg|arm) ?/,'')||'Standard';return p.m+'|'+v+'|'+p.e;};
const uniWord=k=>LEGS.includes(grp(uniBase(k)))?'leg':'arm';
const uniKey=k=>{const p=parts(k);return p.m+'|Single-'+uniWord(k)+(p.v&&p.v!=='Standard'?' '+p.v:'')+'|'+p.e;};
const uniOk=k=>['Machine','Cable'].includes(parts(k).e);
const grp=k=>(custom()[k]&&custom()[k].g)||MUS[k]||(isUni(k)&&MUS[uniBase(k)])||(isUni(k)&&custom()[uniBase(k)]&&custom()[uniBase(k)].g)||'Other';
const ON_CLAUDE=!!(window.claude&&window.claude.use);
// ---------- constants
const WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const LONG=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const SPLITS=[
 {id:'ul',name:'Upper / Lower',rot:['Upper A','Lower A','Upper B','Lower B'],best:'Best at 4 days'},
 {id:'ppl',name:'Push / Pull / Legs',rot:['Push','Pull','Legs'],best:'Best at 3 or 6 days'},
 {id:'fb',name:'Full body',rot:['Full body A','Full body B'],best:'Best at 2 or 3 days'}];
const PATTERNS={1:[0],2:[0,3],3:[0,2,4],4:[0,1,3,4],5:[0,1,2,4,5],6:[0,1,2,3,4,5],7:[0,1,2,3,4,5,6]};
const SHORT={'Upper A':'Up A','Upper B':'Up B','Lower A':'Lo A','Lower B':'Lo B','Push':'Push','Pull':'Pull','Legs':'Legs','Full body A':'FB A','Full body B':'FB B'};
const CTYPES=['Treadmill','Stationary bike','Rower','Elliptical','Stair climber','Outdoor run','Walk'];
const EFFORT=['','Very easy','Easy','Easy','Moderate','Moderate','Somewhat hard','Hard','Very hard','Near max','Max'];
const ZONES=['Zone 1: very light, warm-up or recovery pace','Zone 2: easy, you can still hold a conversation','Zone 3: moderate, talking in short sentences','Zone 4: hard, only a few words at a time','Zone 5: all-out, short intervals only'];
const NOLIFT=['Cardio','Rest','Missed'];
const MISS=['Sick','Work','Travel','Other'];
const TAGS=['Slept badly','Sore','Pain','Felt strong','Short on time'];
const ICON={today:'M6 4v16M18 4v16M3 8h6M15 8h6M3 16h6M15 16h6M9 12h6',history:'M4 19V5M4 19h16M8 15l4-4 3 3 5-6',plan:'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',export:'M12 4v11M7 10l5 5 5-5M5 20h14'};
const LS='wlog.v1';
let drag=null; // reorder drag in progress
// ---------- helpers
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parseD=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);};
const wdOf=s=>(parseD(s).getDay()+6)%7;
const dfmt=s=>{const d=parseD(s);return d.getDate()+' '+MON[d.getMonth()];};
const dlong=s=>WD[wdOf(s)]+' '+dfmt(s);
const parts=k=>{const [m,v,e]=k.split('|');return {m,v,e};};
const title=k=>{const p=parts(k);return (p.v==='Standard'||!p.v?'':p.v+' ')+p.m;};
const range=k=>{if(isUni(k))k=uniBase(k);const c=custom()[k];if(c&&c.r)return c.r.split('-').map(Number);const m=parts(k).m;if(m==='Split Squat')return[8,12];if(m==='Calf Raise')return[15,25];if(m==='Abs'||m==='Bicep Curl')return[8,12];if(['Lateral Raise','Chest Fly','Tricep Extension','Leg Extension','Leg Curl'].includes(m))return[10,15];return[6,10];};
const defInc=k=>{const e=parts(k).e;return(e==='Cable'||e==='Machine')?5:2.5;};
// Program (settings.prog = {from, sess:{<session>:{<exercise>:{s:[[start kg,lo,hi],...], p:<superset partner>}}}}): sets, rep ranges and starting weights per session
const progOf=(k,sess,d)=>{const p=S.settings.prog;return(p&&p.sess&&p.sess[sess]&&(!d||d>=p.from)&&p.sess[sess][k])||null;};
const progReps=pr=>{const g=[];pr.s.forEach(([w,lo,hi])=>{const t=lo+'–'+hi,l=g[g.length-1];if(l&&l.t===t)l.n++;else g.push({n:1,t});});return g.map(x=>x.n+' × '+x.t).join(', then ');};
const progStart=(k,pr)=>[...new Set(pr.s.map(x=>fw(k,x[0])))].join(' then ');
const newEx=(sess,d)=>sessList(sess).map(o=>{const k=S.settings.uni&&S.settings.uni[o]&&uniOk(o)?uniKey(o):o,pr=progOf(k,sess,d);return {o,k,x:0,s:[],...(pr&&pr.p?{m:'U',p:pr.p}:{})};});
const inc=k=>(S.settings.inc&&S.settings.inc[k])||defInc(k);
const METH={S:'Straight',D:'Dropset',U:'Superset',R:'Rest-pause',M:'Myo-reps',P:'Pyramid'};
const MDESC={S:'',D:'Drop the weight each set, no rest',U:'Paired with another exercise, back to back',R:'Short rests inside a set to squeeze out more reps',M:'One activation set, then short mini-sets',P:'Weight goes up or down each set'};
const mOf=(e,t)=>e.m||(t&&t.start?'S':t&&t.last?t.last[1]:'S')||'S';
const STEPS=[0.5,1,1.25,2,2.5,5];
const GROUPS=['Chest','Back','Shoulders','Biceps','Triceps','Quads','Hamstrings','Glutes','Calves','Abdominal','Other'];
const grouped=(keys,label)=>{const by={};keys.forEach(k=>{const g=grp(k);(by[g]=by[g]||[]).push(k);});return GROUPS.filter(g=>by[g]).map(g=>`<optgroup label="${g==='Abdominal'?'Abs':g}">${by[g].sort((a,b)=>title(a)<title(b)?-1:1).map(k=>`<option value="${esc(k)}">${esc(title(k))} · ${esc(parts(k).e)}</option>`).join('')}</optgroup>`).join('');};
const fw=(k,w)=>{w=+w||0;if(parts(k).e==='Bodyweight')return w>0?'BW+'+(+w.toFixed(2)):'BW';return String(+w.toFixed(2));};
const svg=(d,sz=22)=>`<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const csvq=t=>{t=String(t??'');return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};

// ---------- state
const DEF={inc:{},split:'ul',days:[true,true,false,true,true,false,false],cardio:[false,false,false,false,false,false,false],lastLoc:'AF VIIO',bw:[{d:'2026-07-14',kg:72}],sess:{},lastExport:'',xsync:{on:false}};
let S={settings:JSON.parse(JSON.stringify(DEF)),workouts:{},pending:{},srv:{},fresh:false,behind:false,act:Date.now(),tab:'today',date:ymd(new Date()),day:ymd(new Date()),ui:{},db:null,col:null,mode:'local',loaded:false,online:navigator.onLine};
try{const raw=localStorage.getItem(LS);if(raw){const o=JSON.parse(raw);if(o.settings)S.settings={...DEF,...o.settings};if(o.workouts)S.workouts=o.workouts;if(o.pending)S.pending=o.pending;if(o.srv)S.srv=o.srv;else if(o.settings&&!S.pending.settings)S.srv.settings=o.settings;}}catch(e){}
const persistLocal=()=>{try{localStorage.setItem(LS,JSON.stringify({settings:S.settings,workouts:S.workouts,pending:S.pending,srv:S.srv}));}catch(e){}};

// ---------- plan & history
const sessList=n=>S.settings.sess[n]||SESS[n]||[];
const schedule=()=>{const st=S.settings,rot=SPLITS.find(s=>s.id===st.split).rot,out={};let j=0;st.days.forEach((on,i)=>{if(on){out[i]=rot[j%rot.length];j++;}});return out;};
const wid=d=>'w-'+d;
function workoutFor(d){return S.workouts[wid(d)]||null;}
function plannedSession(d){const w=workoutFor(d);if(w&&w.session)return w.session;const sch=schedule(),i=wdOf(d);if(i in sch)return sch[i];if(S.settings.cardio[i])return 'Cardio';return 'Rest';}
function hist(k,before){ // list of [date,method,sets,deload]
 const out=(BASE[k]||[]).filter(h=>h[0]<before).map(h=>[h[0],h[1],h[2],false]);
 for(const w of Object.values(S.workouts)){if(!w||w.date>=before)continue;for(const e of (w.ex||[])){if(e.k!==k)continue;const sets=(e.s||[]).filter(Boolean);if(sets.length)out.push([w.date,e.m||'S',sets,!!w.deload]);}}
 return out.sort((a,b)=>a[0]<b[0]?-1:1);}
// per-exercise remarks (e.rm): the one on a given day, and the latest before a day
const remarkOn=(k,d)=>{const w=workoutFor(d);const e=w&&(w.ex||[]).find(x=>x.k===k&&x.rm);return e?e.rm:'';};
const lastRemark=(k,before)=>{let best=null;for(const w of Object.values(S.workouts)){if(!w||w.date>=before)continue;const e=(w.ex||[]).find(x=>x.k===k&&x.rm);if(e&&(!best||w.date>best[0]))best=[w.date,e.rm];}return best;};
function allHist(k){return hist(k,'9999');}
function target(k,d,deload,n0,sess=W.session){
 let h=hist(k,d).filter(x=>!x[3]);const [lo,hi]=range(k);const pr=progOf(k,sess,d);
 if(pr){ // inside a program each session keeps its own numbers, so Monday and Friday versions of a lift don't mix
  const mine=Object.values(S.workouts).filter(w=>w&&w.session===sess&&w.date>=S.settings.prog.from&&w.date<d&&!w.deload).flatMap(w=>(w.ex||[]).filter(e=>e.k===k&&(e.s||[]).some(Boolean)).map(e=>[w.date,e.m||'S',e.s.filter(Boolean),false])).sort((a,b)=>a[0]<b[0]?-1:1);
  const at=i=>pr.s[Math.min(i,pr.s.length-1)];
  if(!mine.length||deload){const base=mine.length?mine[mine.length-1][2]:pr.s,last=mine[mine.length-1]||h[h.length-1]||null,st=inc(k);
   if(!deload)return {start:true,last,sets:base.map(x=>({w:x[0],r:x[1]}))};
   return {dl:true,last,start:!mine.length,sets:base.slice(0,Math.max(2,base.length-1)).map((x,i)=>({w:Math.max(0,Math.floor(x[0]*0.9/st)*st),r:Math.max(at(i)[1],Math.min(x[1],at(i)[2]))}))};}
  const last=mine[mine.length-1];return {last,up:last[2].length>=pr.s.length&&last[2].every((x,i)=>x[1]>=at(i)[2]),sets:last[2].map(x=>({w:+x[0],r:+x[1]})).concat(pr.s.slice(last[2].length).map(x=>({w:+last[2][last[2].length-1][0],r:x[1]})))};}
 if(!h.length&&isUni(k)){const bh=hist(uniBase(k),d).filter(x=>!x[3]);if(bh.length){const bl=bh[bh.length-1][2],top=Math.max(...bl.map(x=>+x[0])),st=inc(k),bp=progOf(uniBase(k),sess,d),ns=bp?bp.s.length:bl.length;
  return {none:true,uniStart:true,last:null,sets:Array.from({length:ns},()=>({w:Math.max(0,Math.floor(top*0.45/st)*st),r:lo}))};}}
 if(!h.length)return {none:true,sets:Array.from({length:n0||3},()=>({w:0,r:lo})),last:null};
 const last=h[h.length-1],sets=last[2];
 if(deload){const n=Math.max(2,sets.length-1),st=inc(k);return {dl:true,last,sets:sets.slice(0,n).map(s=>({w:Math.max(0,Math.floor(s[0]*0.9/st)*st),r:Math.max(lo,Math.min(s[1],hi))}))};}
 const same=sets.map(s=>({w:+s[0],r:+s[1]}));
 if(sets.every(s=>s[1]>=hi))return {up:true,last,sets:same};
 return {last,sets:same};}
function draft(d){ // working copy for date (not saved until changed)
 const w=workoutFor(d);if(w)return JSON.parse(JSON.stringify(w));
 const sess=plannedSession(d);
 return {date:d,session:sess,loc:S.settings.lastLoc||'',deload:false,notes:'',tags:[],ex:NOLIFT.includes(sess)?[]:newEx(sess,d),cardio:[]};}
// W is the copy on screen; W0 is what it looked like when loaded, so commit() can tell your edits from changes synced in meanwhile
let W,W0;function load(){W=draft(S.date);W0=clone(W);}
load();
// what switching to another session would delete, in words ('' when nothing logged would go)
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const nLogged=e=>(e.s||[]).filter(Boolean).length;
function sessLoss(name){const ex=W.ex||[],n=ex.reduce((a,e)=>a+nLogged(e),0),rm=ex.filter(e=>e.rm).length,c=name==='Missed'?(W.cardio||[]).length:0;
 return [n&&plural(n,'logged set'),rm&&plural(rm,'remark'),c&&plural(c,'cardio entry').replace('entrys','entries')].filter(Boolean).join(' and ');}
function setSession(name){if(sessLoss(name)&&S.ui.confirmSess!==name){S.ui.confirmSess=name;render();return;}S.ui.confirmSess=null;W.session=name;if(name!=='Missed')delete W.missed;else W.cardio=[];W.ex=NOLIFT.includes(name)?[]:newEx(name,W.date);commit();}

// ---------- saving & sync
// Nothing is uploaded blind: every save first reads the account's current copy and merges into it, using S.srv
// (the account's copy as this phone last knew it) to tell this phone's edits from edits made elsewhere.
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const canon=x=>JSON.stringify(x===undefined?null:x,(k,v)=>isObj(v)?Object.fromEntries(Object.keys(v).sort().map(q=>[q,v[q]])):v);
const same=(a,b)=>canon(a)===canon(b);
const pick=(b,l,r,mine)=>same(l,b)?r:same(r,b)?l:l===undefined?r:r===undefined?l:mine?l:r; // both changed: an edit beats a delete, then the newer copy wins
function joinText(b,l,r,mine){if(same(l,b)||same(r,b)||!l||!r)return pick(b,l,r,mine);return l.includes(r)?l:r.includes(l)?r:r+'\n'+l;}
function mergeBag(b,l,r){ // lists without ids (cardio, tags): keep what either side added, drop what either side removed
 const cnt=a=>{const m={};(a||[]).forEach(x=>{const c=canon(x);m[c]=(m[c]||0)+1;});return m;},B=cnt(b),L=cnt(l),R=cnt(r),out=[],seen={};
 for(const x of [...(r||[]),...(l||[])]){const c=canon(x);if(seen[c])continue;seen[c]=1;const bn=B[c]||0,ln=L[c]||0,rn=R[c]||0;for(let n=ln===bn?rn:rn===bn?ln:Math.max(ln,rn);n>0;n--)out.push(x);}
 return out;}
function mergeEx(b,l,r,mine){ // exercises, matched on their planned slot (o)
 const index=a=>{const m=new Map(),n={};(a||[]).forEach(e=>{n[e.o]=(n[e.o]||0)+1;m.set(e.o+'#'+n[e.o],e);});return m;},B=index(b),L=index(l),R=index(r),out=new Map(),extra=[];
 const moved=!same([...L.keys()],[...B.keys()]);
 for(const id of new Set(moved?[...L.keys(),...R.keys()]:[...R.keys(),...L.keys()])){const be=B.get(id),le=L.get(id),re=R.get(id);
  if(!le||!re||same(le,be)||same(re,be)){const e=pick(be,le,re,mine);if(e)out.set(id,e);continue;}
  if(le.k!==re.k){ // swapped on one side: never move sets from one exercise to another, keep both if both have sets
   const a=mine?le:re,c=mine?re:le,keep=nLogged(a)||!nLogged(c)?a:c,other=keep===a?c:a;out.set(id,keep);if(nLogged(other))extra.push({...other,o:other.k});continue;}
  const bs=be&&be.k===le.k?be:undefined,e={};
  for(const f of new Set([...Object.keys(re),...Object.keys(le)])){if(f==='s')continue;const v=(f==='rm'?joinText:pick)(bs&&bs[f],le[f],re[f],mine);if(v!==undefined)e[f]=v;}
  const g=(x,i)=>(x&&x.s&&x.s[i])||null;e.s=[];for(let i=0;i<Math.max((le.s||[]).length,(re.s||[]).length);i++){const bv=g(bs,i),lv=g(le,i),rv=g(re,i);e.s.push(same(lv,bv)?rv:same(rv,bv)?lv:!lv?rv:!rv?lv:mine?lv:rv);}
  while(e.s.length&&!e.s[e.s.length-1])e.s.pop();
  out.set(id,e);}
 return [...out.values(),...extra];}
function mergeWorkout(b,l,r){
 if(!l||!r||same(l,r))return l||r;if(b&&same(l,b))return r;if(b&&same(r,b))return l;
 const mine=(+l.t||0)>=(+r.t||0)||!r.t,B=b||{},o={};
 for(const f of new Set([...Object.keys(r),...Object.keys(l)])){if(['ex','cardio','tags','t'].includes(f))continue;const v=(f==='notes'?joinText:pick)(B[f],l[f],r[f],mine);if(v!==undefined)o[f]=v;}
 o.ex=mergeEx(B.ex,l.ex,r.ex,mine);o.cardio=mergeBag(B.cardio,l.cardio,r.cardio);o.tags=mergeBag(B.tags,l.tags,r.tags);o.t=Math.max(+l.t||0,+r.t||0);
 if(NOLIFT.includes(o.session)&&o.ex.some(nLogged))o.session=[l.session,r.session].find(x=>!NOLIFT.includes(x))||'Custom';
 if(o.session==='Missed'&&o.cardio.length)o.session='Cardio';
 if(o.session!=='Missed')delete o.missed;
 return o;}
function mergeObj(b,l,r,mine){const o={};for(const f of new Set([...Object.keys(r),...Object.keys(l)])){const bv=isObj(b)?b[f]:undefined,v=isObj(l[f])&&isObj(r[f])?mergeObj(bv,l[f],r[f],mine):pick(bv,l[f],r[f],mine);if(v!==undefined)o[f]=v;}return o;}
function mergeSettings(b,l,r){ // no known account copy: start from the defaults and let the account win any clash
 const known=!!b;b={...DEF,...(b||{})};r={...DEF,...r};const mine=known&&((+l.t||0)>=(+r.t||0)||!r.t),byDay=a=>Object.fromEntries((a||[]).map(x=>[x.d,x]));
 const o=mergeObj({...b,bw:byDay(b.bw)},{...l,bw:byDay(l.bw)},{...r,bw:byDay(r.bw)},mine);o.bw=Object.values(o.bw).sort((x,y)=>x.d<y.d?-1:1);o.t=Math.max(+l.t||0,+r.t||0);return o;}
// take in the account's copy of one document; a document with unsent edits is merged, any other is replaced
function absorb(id,remote){
 if(id==='settings'){const was=S.settings;S.settings=S.pending[id]?mergeSettings(S.srv[id],was,remote):{...DEF,...clone(remote)};S.srv[id]=clone(remote);if(!same(was,S.settings))S.behind=true;}
 else if(id.startsWith('w-')){const was=S.workouts[id];S.workouts[id]=S.pending[id]?mergeWorkout(S.srv[id],was,remote):clone(remote);if(S.pending[id])S.srv[id]=clone(remote);if(!same(was,S.workouts[id]))S.behind=true;}
 else if(id==='sync'&&!same(S.syncStatus,remote)){S.syncStatus=clone(remote);S.behind=true;}}

let syncing=false,again=false,retryT=null;
function commitSettings(){S.settings.t=Date.now();S.pending['settings']=1;persistLocal();flush();render();}
function commit(){const id=wid(W.date),cur=S.workouts[id];W.t=Date.now();
 if(ON_CLAUDE&&!S.pending[id])S.srv[id]=clone(cur||W0);
 S.workouts[id]=clone(cur?mergeWorkout(W0,W,cur):W);W=clone(S.workouts[id]);W0=clone(W);S.pending[id]=1;persistLocal();flush();render();}
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r({code:'timeout'}),ms))]);
const cached=s=>!!(s.metadata&&s.metadata.fromCache); // a saved copy, not the account's answer
async function pull(){
 const snap=await withTimeout(S.col.get(),12000);if(cached(snap))return;
 for(const d of snap.docs)absorb(d.id,clone(d.data()));
 S.fresh=true;}
async function push(id){
 const local=()=>id==='settings'?S.settings:S.workouts[id];
 if(!local()){delete S.pending[id];delete S.srv[id];return;}
 const ref=S.col.doc(id),snap=await withTimeout(ref.get(),12000);if(cached(snap))throw {code:'unavailable'};
 if(snap.exists)absorb(id,clone(snap.data()));
 const str=JSON.stringify(local()),sent=JSON.parse(str);
 if(!snap.exists||!same(sent,snap.data()))await withTimeout(ref.set(sent),15000);
 if(JSON.stringify(local())===str)delete S.pending[id];
 if(S.pending[id]||id==='settings')S.srv[id]=JSON.parse(str);else delete S.srv[id];}
async function flush(){
 if(!S.col)return syncBadge();
 if(syncing){again=true;return;}
 if(!navigator.onLine){S.online=false;return syncBadge();}
 syncing=true;again=false;syncBadge();
 try{
  if(!S.fresh)await pull();
  for(const id of Object.keys(S.pending))await push(id);
  S.online=true;
 }catch(e){S.online=false;if(e&&(e.code==='quota_exceeded'||e.code==='invalid_argument'))toast('Could not save to your account ('+e.code+'). It is kept on this phone.');}
 finally{syncing=false;persistLocal();if(S.behind&&!busy())render();else syncBadge();
  clearTimeout(retryT);if(again)flush();else if(Object.keys(S.pending).length||!S.fresh)retryT=setTimeout(flush,20000);}
}
const typing=()=>{const a=document.activeElement;return !!a&&(a.tagName==='TEXTAREA'||a.tagName==='SELECT'||(a.tagName==='INPUT'&&a.type!=='checkbox'));};
const busy=()=>!!(S.ui.edit||S.ui.ask||S.ui.confirmSess||S.ui.nx||S.ui.reorder||S.ui.rm!=null||drag||typing());
// ---------- day rollover: left open from an earlier day and untouched for 2 hours, the app moves to today.
// The 2 hours keep a workout that runs past midnight on the day it started.
const IDLE=2*3600e3;let swallow=0;
function rollDay(){const t=ymd(new Date());if(t===S.day||Date.now()-S.act<IDLE)return false;
 if(typing())document.activeElement.blur(); // saves what was typed, on the day it was typed
 S.day=t;if(S.date===t)return false;S.act=Date.now();S.tab='today';setDate(t);toast('New day: now showing '+dlong(t)+'.');return true;}
const touched=()=>{if(rollDay())swallow=Date.now()+600; // that tap was aimed at the old day
 S.act=Date.now();};
addEventListener('pointerdown',touched,true);addEventListener('keydown',touched,true);
setInterval(rollDay,60000);
const reopened=()=>{if(document.hidden)return;rollDay();S.fresh=false;flush();};
addEventListener('online',()=>{S.online=true;S.fresh=false;flush();});
addEventListener('offline',()=>{S.online=false;syncBadge();});
document.addEventListener('visibilitychange',reopened);
addEventListener('pageshow',e=>{if(e.persisted)reopened();});
function syncBadge(){const el=$('sync');if(!el)return;const n=Object.keys(S.pending).length;let t,c='';
 if(S.mode==='local'){t=S.loaded?(ON_CLAUDE?'This phone only':'Saved on this phone'):'Loading…';c=ON_CLAUDE?'warn':'ok';}
 else if(n&&(!navigator.onLine||!S.online)){t='Offline · '+n+' to sync';c='warn';}
 else if(n){t='Syncing…';}else if(!S.fresh){t=S.online&&navigator.onLine?'Checking…':'Offline';c=S.online&&navigator.onLine?'':'warn';}else{t='Synced';c='ok';}
 el.textContent=t;el.className='sync '+c;}

async function connect(){
 let db=null,user=null,uid=null;
 if(ON_CLAUDE){try{db=await window.claude.use('db');user=await window.claude.use('user');uid=user?await user.id():null;}catch(e){}}
 if(!db||!uid){S.mode='local';S.loaded=true;syncBadge();return;}
 S.db=db;S.col=db.collection('data/users/'+uid);S.mode='cloud';
 await flush();S.loaded=true;syncBadge();}

// ---------- UI actions
let toastT;function toast(m){const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2800);}
function setDate(d){if(!d)return;S.date=d;S.ui={};load();render();}

async function saveFile(name,data,type){
 if(ON_CLAUDE){try{const d=await window.claude.use('downloads');if(d){await d.save({filename:name,data});return;}}catch(e){toast('Download was cancelled or blocked.');return;}}
 try{const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);}catch(e){toast('Download failed. Use Copy rows instead.');}}
async function restoreFrom(file){try{const o=JSON.parse(await file.text());if(o.app!=='workout-logger'||!o.workouts)throw 0;
 const n=Object.keys(o.workouts).length;S.workouts={...o.workouts,...S.workouts};if(o.settings)S.settings={...DEF,...o.settings};
 Object.keys(o.workouts).forEach(id=>S.pending[id]=1);S.pending.settings=1;persistLocal();flush();load();render();toast('Restored '+n+' workouts from the backup.');}
 catch(e){toast('That file is not a workout logger backup.');}}
// ---------- render
function render(){if(S.behind&&!busy()){S.behind=false;load();}renderTop();renderMain();renderTabs();syncBadge();}
function renderTabs(){$('tabs').innerHTML=[['today','Today'],['history','History'],['plan','Plan'],['export','Export']].map(([id,l])=>`<button type="button" data-act="tab" data-v="${id}" ${S.tab===id?'aria-current="page"':''}>${svg(ICON[id])}${l}</button>`).join('');}
function renderTop(){
 const titles={history:['Your progress','History and bests'],plan:['Change it any week','Split and schedule'],export:['For your Excel workbook','Export']};
 if(S.tab!=='today'){const [a,b]=titles[S.tab];$('top').innerHTML=`<div class="row sp"><span class="mut sm">${a}</span><button type="button" class="sync" id="sync" data-act="sync"></button></div><h1>${b}</h1>`;return;}
 let done=0,total=0;for(const e of W.ex){const n=nSets(e);total+=n;for(let i=0;i<n;i++)if(e.s[i])done++;}
 const sess=W.session;const isLift=!NOLIFT.includes(sess);
 const cMin=(W.cardio||[]).reduce((a,c)=>a+c.min,0);
 const prog=isLift?`${done} / ${total} sets`:sess==='Missed'?(W.missed?esc(W.missed):''):(cMin?cMin+' min cardio':'');
 const rot=SPLITS.find(s=>s.id===S.settings.split).rot;
 const opts=rot.concat(NOLIFT);
 const today=ymd(new Date());
 $('top').innerHTML=`
 <div class="row sp"><label class="row mut sm" style="gap:6px">${svg('M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',16)}<span>${S.date===today?'Today · ':''}${LONG[wdOf(S.date)]}</span><input type="date" id="dt" value="${esc(S.date)}" aria-label="Workout date" style="border:0;background:transparent;font-size:14px;font-weight:600;color:var(--ink);width:8.6em"></label>${S.date===today?'':'<button type="button" class="link" data-act="today" style="min-height:32px">Go to today</button>'}<button type="button" class="sync" id="sync" data-act="sync"></button></div>
 <div class="row sp"><h1>${esc(sess==='Rest'?'Rest day':sess==='Missed'?'Missed day':sess)}</h1><span class="sm b" style="color:var(--acc)">${prog}</span></div>
 ${isLift?`<div class="bar"><b style="width:${total?done/total*100:0}%"></b></div>`:''}
 <div class="scroll" role="group" aria-label="Session">${opts.map(o=>`<button type="button" class="pill" data-act="sess" data-v="${esc(o)}" aria-pressed="${o===sess}">${esc(o)}</button>`).join('')}</div>
 ${S.ui.confirmSess?`<div class="card" style="margin:0"><span class="sm">Switch to ${esc(S.ui.confirmSess)}? This deletes ${sessLoss(S.ui.confirmSess)} from ${S.date===today?'today':dlong(S.date)}.</span><div class="row"><button type="button" class="btn" data-act="sessYes">Switch</button><button type="button" class="btn2" data-act="sessNo">Keep ${esc(sess)}</button></div></div>`:''}
 <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px">
  <label class="field">${svg('M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',18)}<input id="loc" type="text" value="${esc(W.loc)}" placeholder="Where are you training?" aria-label="Workout location"></label>
  <button type="button" class="sw" role="switch" aria-checked="${!!W.deload}" data-act="deload">Deload<i></i></button>
 </div>
 ${W.deload?'<span class="xs mut">Deload: targets are about 10% lighter with one set fewer, and this session stays out of your progression.</span>':''}`;}
function nSets(e){const t=target(e.k,W.date,W.deload);return Math.max(1,Math.min(6,t.sets.length+(e.x||0)));}
function renderMain(){const m=$('main');m.innerHTML=S.tab==='today'?viewToday():S.tab==='history'?viewHistory():S.tab==='plan'?viewPlan():viewExport();}

const askCard=where=>{const q=S.ui.ask;return q&&q.where===where?`<div class="card" role="alertdialog" aria-label="Confirm" style="margin:0;background:var(--accSoft)"><span class="sm">${esc(q.text)}</span><div class="row"><button type="button" class="btn" data-act="askYes">${q.yes}</button><button type="button" class="btn2" data-act="askNo">Keep</button></div></div>`:'';};
function viewToday(){
 let h='';
 if(W.session==='Missed'){
  h+=`<section class="card"><h2>Why did you miss it?</h2><div class="row wrapx" style="gap:6px" role="group" aria-label="Reason">${MISS.map(r=>`<button type="button" class="chip" data-act="miss" data-v="${r}" aria-pressed="${W.missed===r}">${r}</button>`).join('')}</div>
  <span class="xs mut">${W.missed?'Saved. Add details in Session notes below if you like.':'Pick a reason. Missed days show in History and export to Excel, and don\'t change your "last time" numbers.'}</span></section>`;
  h+=`<section class="card"><h2>Session notes</h2><label for="notes" class="xs mut">Details, e.g. fever, late meeting, flight</label><textarea id="notes" rows="3" placeholder="e.g. fever, back Monday">${esc(W.notes)}</textarea></section>`;
  return h;}
 if(S.ui.reorder){
  return `<section class="card"><div class="row sp"><h2>Reorder today</h2><button type="button" class="btn" style="height:40px" data-act="reoff">Done</button></div><span class="xs mut">Drag the handle to change the order for today. Arrow keys also move the focused one.</span>
  <div class="dlist" data-today="1">${W.ex.map((e,i)=>`<div class="exl" data-i="${i}"><button type="button" class="x grip" data-grip="${i}" aria-label="Drag to reorder ${esc(title(e.k))}">${svg('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',18)}</button><span>${esc(title(e.k))} <span class="xs mut">· ${esc(parts(e.k).e)}${(e.s||[]).some(Boolean)?' · started':''}</span></span></div>`).join('')}</div>
  ${SESS[W.session]||S.settings.sess[W.session]?`<button type="button" class="btn2" data-act="replan">Also use this order in ${esc(W.session)} from now on</button>`:''}</section>`;}
 if(W.ex.length>1)h+=`<div class="row" style="justify-content:flex-end;margin:-4px 0 4px"><button type="button" class="link" data-act="reon">${svg('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',16)}Reorder exercises</button></div>`;
 W.ex.forEach((e,ei)=>{
  const k=e.k,t=target(k,W.date,W.deload),pr=progOf(k,W.session,W.date),[lo,hi]=range(k),n=nSets(e);
  const tg=t.sets.slice(0,n);while(tg.length<n)tg.push({...tg[tg.length-1]});
  const ls=t.last?t.last[2]:[];
  const tag=t.start&&!t.dl?'<span class="tag t-rep">Plan start</span>':t.none?'<span class="tag t-rep">New</span>':t.dl?'<span class="tag t-dl">Deload</span>':t.up?'<span class="tag t-up">Try more weight</span>':'<span class="tag t-rep">Try more reps</span>';
  const note=t.start?(t.dl?'About 10% lighter than your plan\'s starting weight.':'Your plan\'s starting weight. Work up through the rep range before adding weight.'):t.uniStart?'First single-'+uniWord(k)+' session: about 45% of your two-'+uniWord(k)+' top weight. Start with your weaker '+uniWord(k)+', then match the reps on the other.':t.none?'No history yet: log what you do and targets start next time.':t.dl?'Lighter than '+dfmt(t.last[0])+'.':t.up?'Suggestion: you hit '+(pr?'the top of the range':hi+' reps')+' on every set on '+dfmt(t.last[0])+'. Try about +'+inc(k)+' kg if you feel good.':'Suggestion: last time was '+dfmt(t.last[0])+'. Aim for one more rep per set.';
  let rows='';
  for(let i=0;i<n;i++){const lg=e.s[i],ed=S.ui.edit&&S.ui.edit.ei===ei&&S.ui.edit.i===i?S.ui.edit:null;const l=ls[i];
   rows+=`<div class="set ${ed?'open':lg?'done':''}"><button type="button" class="grid4" data-act="set" data-e="${ei}" data-i="${i}" aria-expanded="${!!ed}"><span class="b mut">${i+1}</span><span class="mut">${l?fw(k,l[0])+' × '+l[1]:'–'}</span><span class="today">${lg?fw(k,lg[0])+' × '+lg[1]:fw(k,tg[i].w)+' × '+tg[i].r}</span><span>${lg?'<span style="color:var(--ok)">'+svg('M5 12l5 5L20 7',20)+'</span>':''}</span></button>
   ${ed?`<div class="ed"><div class="two"><div><label class="lab" for="wt">Weight (kg${parts(k).e==='Bodyweight'?' added':isUni(k)?' per '+uniWord(k):perSide(k)?' per side':''})</label><div class="step"><button type="button" data-act="w-" aria-label="Less weight">−</button><input id="wt" type="number" inputmode="decimal" step="any" min="0" value="${+ed.w}" style="width:4.2em;border:0;background:transparent;text-align:center;font-size:17px;font-weight:700"><button type="button" data-act="w+" aria-label="More weight">+</button></div></div><div><span class="lab">Reps</span><div class="step"><button type="button" data-act="r-" aria-label="Fewer reps">−</button><span>${ed.r}</span><button type="button" data-act="r+" aria-label="More reps">+</button></div></div></div>
   <div class="row wrapx" style="gap:6px" role="group" aria-label="Weight step for ${esc(title(k))}"><span class="xs mut">+/− step:</span>${STEPS.map(x=>`<button type="button" class="chip" style="height:32px;padding:0 10px" data-act="step" data-v="${x}" aria-pressed="${inc(k)===x}">${x} kg</button>`).join('')}</div>
   <div class="row"><button type="button" class="btn" style="flex:1" data-act="save">Save set</button>${lg?'<button type="button" class="btn2" data-act="clear">Clear</button>':''}</div></div>`:''}</div>`;}
  const alts=(ALT[e.o]||[]).filter(a=>a!==k);if(k!==e.o)alts.unshift(e.o);
  h+=`<section class="card"><div class="row sp" style="align-items:flex-start"><div><h2>${esc(title(k))}</h2><div class="xs mut">${esc(parts(k).e)} · ${pr?progReps(pr):lo+'–'+hi} reps${isUni(k)?' per '+uniWord(k):''}${perSide(k)?' · <b>per side</b>':''}${mOf(e,t)!=='S'?' · <b style="color:var(--acc)">'+METH[mOf(e,t)].toLowerCase()+'</b>'+(mOf(e,t)==='U'&&e.p?' with '+esc(title(e.p)):''):''}</div>${k!==e.o&&uniBase(k)!==e.o?`<div class="xs b" style="color:var(--up)">Swapped today for ${esc(title(e.o))} (${esc(parts(e.o).e.toLowerCase())})</div>`:''}</div>${tag}</div>
  <div class="grid4 hd"><span>Set</span><span>Last time</span><span>Today</span><span></span></div>${rows}
  <div class="two"><button type="button" class="ghost" data-act="add" data-e="${ei}" ${n>=6?'disabled':''}>+ Add set</button><button type="button" class="ghost" data-act="rem" data-e="${ei}" ${n<=1?'disabled':''}>− Remove set</button></div>
  ${(()=>{const lr=lastRemark(k,W.date);return lr&&lr[1]!==e.rm?`<div class="xs" style="padding:0 4px"><span class="mut">Last remark, ${dfmt(lr[0])}:</span> ${esc(lr[1])}</div>`:'';})()}
  ${S.ui.rm===ei?`<div><label class="lab" for="rm-${ei}">Remark for ${esc(title(k))}</label><textarea id="rm-${ei}" data-rm="${ei}" rows="2" placeholder="e.g. seat on 4, left shoulder twinge">${esc(e.rm||'')}</textarea></div>`:e.rm?`<button type="button" class="alt" data-act="rm" data-e="${ei}" style="text-align:left"><span class="sm"><span class="mut">Remark:</span> ${esc(e.rm)}</span><span class="xs b" style="color:var(--acc)">Edit</span></button>`:''}
  <div class="row wrapx" style="justify-content:flex-end;gap:4px 12px"><span class="xs mut" style="flex:1 1 180px;padding-left:4px">${note}</span>${!e.rm&&S.ui.rm!==ei?`<button type="button" class="link" data-act="rm" data-e="${ei}">${svg('M4 20h4L19 9l-4-4L4 16v4z',16)}Remark</button>`:''}${uniOk(uniBase(k))?`<button type="button" class="link" data-act="uni" data-e="${ei}" aria-pressed="${isUni(k)}">${isUni(k)?'Two '+uniWord(k)+'s':'Single '+uniWord(k)}</button>`:''}<button type="button" class="link" data-act="meth" data-e="${ei}" aria-expanded="${S.ui.meth===ei}">${svg('M4 6h16M4 12h10M4 18h6',16)}Method</button>${alts.length?`<button type="button" class="link" data-act="swap" data-e="${ei}" aria-expanded="${S.ui.swap===ei}">${svg('M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',16)}Swap</button>`:''}<button type="button" class="link" data-act="drop" data-e="${ei}" aria-label="Remove ${esc(title(k))} from today">${svg('M6 6l12 12M18 6L6 18',16)}</button></div>
  ${askCard('ex'+ei)}
  ${S.ui.swap===ei?`<div style="display:flex;flex-direction:column;gap:6px"><span class="xs mut">Machine taken or another gym? Log a variation instead. It keeps its own history.</span>${alts.map(a=>{const hh=allHist(a);return `<button type="button" class="alt" data-act="swapTo" data-e="${ei}" data-v="${esc(a)}"><span><span class="b">${esc(title(a))}</span><br><span class="xs mut">${esc(parts(a).e)}${hh.length?' · last '+dfmt(hh[hh.length-1][0]):''}${a===e.o?' · original':''}</span></span><span class="xs b" style="color:var(--acc)">${a===e.o?'Switch back':'Use this'}</span></button>`;}).join('')}</div>`:''}
  ${S.ui.meth===ei?`<div style="display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--line);padding-top:10px"><div class="row wrapx" style="gap:6px" role="group" aria-label="Method for ${esc(title(k))}">${Object.keys(METH).map(c=>`<button type="button" class="chip" data-act="setm" data-e="${ei}" data-v="${c}" aria-pressed="${mOf(e,t)===c}">${METH[c]}</button>`).join('')}</div>
  ${MDESC[mOf(e,t)]?`<span class="xs mut">${MDESC[mOf(e,t)]}. Applies to today; next time starts with the same method.</span>`:''}
  ${mOf(e,t)==='U'?`<label class="row sm"><span style="flex:none">Paired with</span><select data-pair="${ei}"><option value="">Choose…</option>${W.ex.filter((x,j)=>j!==ei).map(x=>`<option value="${esc(x.k)}" ${e.p===x.k?'selected':''}>${esc(title(x.k))}</option>`).join('')}</select></label>`:''}</div>`:''}
  </section>`;});
 if(W.session!=='Cardio'&&W.session!=='Rest'||W.ex.length){
  const lib=libKeys().filter(k=>!W.ex.some(e=>e.k===k)).sort((a,b)=>title(a)<title(b)?-1:1);
  h+=`<div class="card"><label for="addex" class="lab">Add an exercise to today</label><div class="row"><select id="addex"><option value="">Choose…</option><option value="__new">+ New exercise…</option>${grouped(lib)}</select><button type="button" class="btn2" data-act="addex">Add</button></div>${S.ui.nx&&S.ui.nx.to==='today'?nxForm():''}</div>`;}
 // cardio
 const cf=S.ui.cf||(S.ui.cf={type:'Treadmill',min:30,effort:5,zone:2,km:0,hr:0});
 h+=`<section class="card"><div class="row sp"><h2>${W.session==='Cardio'?'Cardio':'Cardio (optional)'}</h2><span class="xs mut">${W.session==='Cardio'?'Cardio day':'Add after lifting'}</span></div>
 ${(W.cardio||[]).map((c,i)=>`<div class="done-row"><span style="color:var(--ok)">${svg('M5 12l5 5L20 7',18)}</span><span>${esc(c.type)} · ${c.min} min · effort ${c.effort}/10 · zone ${c.zone}${c.km?' · '+c.km+' km':''}${c.hr?' · avg '+c.hr+' bpm':''}</span><button type="button" class="link" data-act="cdel" data-i="${i}">Remove</button></div>`).join('')}${askCard('cardio')}
 <div><span class="lab">Type</span><div class="row wrapx" role="group" aria-label="Cardio type" style="gap:6px">${CTYPES.map(t=>`<button type="button" class="chip" data-act="ctype" data-v="${t}" aria-pressed="${cf.type===t}">${t}</button>`).join('')}</div></div>
 <div class="two">${[['min','Duration',cf.min+' min',''],['effort','Effort',cf.effort+' / 10',EFFORT[cf.effort]],['km','Distance',cf.km?cf.km.toFixed(1)+' km':'–','Optional'],['hr','Avg heart rate',cf.hr?cf.hr+' bpm':'–','Optional, from a watch']].map(([f,l,v,hint])=>`<div><span class="lab">${l}</span><div class="step"><button type="button" data-act="c-" data-v="${f}" aria-label="Lower ${l}">−</button><span style="font-size:15px">${v}</span><button type="button" data-act="c+" data-v="${f}" aria-label="Raise ${l}">+</button></div><span class="xs mut">${hint||'&nbsp;'}</span></div>`).join('')}</div>
 <div><span class="lab">Heart rate zone</span><div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px" role="group" aria-label="Heart rate zone">${[1,2,3,4,5].map(z=>`<button type="button" class="chip" style="border-radius:10px;height:40px" data-act="zone" data-v="${z}" aria-pressed="${cf.zone===z}">Z${z}</button>`).join('')}</div><span class="xs mut">${ZONES[cf.zone-1]}</span></div>
 <button type="button" class="btn" data-act="csave">Save cardio</button></section>`;
 // notes
 h+=`<section class="card"><h2>Session notes</h2><div class="row wrapx" style="gap:6px" role="group" aria-label="Quick tags">${TAGS.map(t=>`<button type="button" class="chip" data-act="tag" data-v="${t}" aria-pressed="${(W.tags||[]).includes(t)}">${t}</button>`).join('')}</div>
 <label for="notes" class="xs mut">Anything that explains today: sleep, soreness, pain, a busy gym</label><textarea id="notes" rows="3" placeholder="e.g. left shoulder twinge on overhead press">${esc(W.notes)}</textarea></section>`;
 return h;}

function viewHistory(){
 const bw=[...S.settings.bw].sort((a,b)=>a.d<b.d?1:-1);const bwv=S.ui.bw??(bw[0]?bw[0].kg:70);
 let h=`<section class="card"><div class="row sp"><h2>Bodyweight</h2><span class="xs mut">${bw[0]?'Last: '+bw[0].kg.toFixed(1)+' kg on '+dfmt(bw[0].d):'No weigh-ins yet'}</span></div>
 <div style="display:grid;grid-template-columns:44px minmax(0,1fr) 44px 88px;gap:8px;align-items:center"><button type="button" class="step" style="justify-content:center;width:44px;height:44px;color:var(--acc);font-size:18px" data-act="bw-" aria-label="Less">−</button><span class="big" style="text-align:center">${(+bwv).toFixed(1)} kg</span><button type="button" class="step" style="justify-content:center;width:44px;height:44px;color:var(--acc);font-size:18px" data-act="bw+" aria-label="More">+</button><button type="button" class="btn" data-act="bwsave">Save</button></div>
 ${bw.length>1?`<div class="xs mut">${bw.slice(0,6).map(b=>dfmt(b.d)+': '+b.kg.toFixed(1)).join(' · ')}</div>`:''}</section>`;
 // cardio week
 const now=parseD(ymd(new Date())),mon=new Date(now);mon.setDate(now.getDate()-((now.getDay()+6)%7));const ms=ymd(mon);
 const cs=[];for(const w of Object.values(S.workouts))for(const c of (w.cardio||[]))cs.push({...c,d:w.date});
 cs.sort((a,b)=>a.d<b.d?1:-1);const wk=cs.filter(c=>c.d>=ms);const zm=[0,0,0,0,0];wk.forEach(c=>zm[c.zone-1]+=c.min);
 h+=`<section class="card"><div class="row sp"><h2>Cardio this week</h2><span class="b" style="color:var(--acc)">${wk.reduce((a,c)=>a+c.min,0)} min</span></div><span class="xs mut">${wk.length?zm.map((m,i)=>m?'Zone '+(i+1)+': '+m+' min':'').filter(Boolean).join(' · '):'Nothing logged this week yet.'}</span>${cs.slice(0,6).map(c=>`<div class="hl" style="padding:7px 0"><span class="mut">${dfmt(c.d)}</span><span>${esc(c.type)} · ${c.min} min · zone ${c.zone}</span></div>`).join('')}</section>`;
 // missed
 const md=Object.values(S.workouts).filter(w=>w.session==='Missed').sort((a,b)=>a.date<b.date?1:-1);
 const since=new Date(now);since.setDate(now.getDate()-56);const ss=ymd(since);const recent=md.filter(w=>w.date>=ss);
 const byR={};recent.forEach(w=>{const r=w.missed||'No reason';byR[r]=(byR[r]||0)+1;});
 h+=`<section class="card"><div class="row sp"><h2>Missed days</h2><span class="b" style="color:var(--acc)">${recent.length} in 8 weeks</span></div><span class="xs mut">${recent.length?Object.entries(byR).map(([r,n])=>r+': '+n).join(' · '):'None in the last 8 weeks.'}</span>${md.slice(0,5).map(w=>`<div class="hl" style="padding:7px 0"><span class="mut">${dfmt(w.date)}</span><span>${esc(w.missed||'No reason')}${w.notes?' · '+esc(w.notes):''}</span></div>`).join('')}</section>`;
 // lifts
 const keys=new Set();for(const w of Object.values(S.workouts))for(const e of (w.ex||[]))if((e.s||[]).some(Boolean))keys.add(e.k);
 Object.values(SESS).flat().forEach(k=>keys.add(k));Object.values(S.settings.sess).flat().forEach(k=>keys.add(k));
 const list=[...keys].map(k=>({k,h:allHist(k).filter(x=>!x[3])})).filter(x=>x.h.length>1).sort((a,b)=>a.h[a.h.length-1][0]<b.h[b.h.length-1][0]?1:-1);
 h+=`<h2 class="mut sm" style="margin:6px 4px 8px">Lifts · last 8 sessions each</h2>`;
 for(const {k,h:hh} of list){const r=hh.slice(-8);const tops=r.map(x=>x[2].reduce((b,s)=>s[0]>b[0]||(s[0]===b[0]&&s[1]>b[1])?s:b,x[2][0]));const ws=tops.map(t=>+t[0]);
  const mn=Math.min(...ws),mx=Math.max(...ws),n=ws.length;const pts=ws.map((w,i)=>[4+i*(72/Math.max(1,n-1)),24-(mx===mn?10:(w-mn)/(mx-mn)*20)]);
  const best=tops.reduce((b,s)=>s[0]>b[0]||(s[0]===b[0]&&s[1]>b[1])?s:b,tops[0]);const diff=ws[n-1]-ws[0];const open=S.ui.hsel===k;
  h+=`<section class="card hcard"><button type="button" class="hrow" data-act="hsel" data-v="${esc(k)}" aria-expanded="${open}"><div style="flex:1;display:flex;flex-direction:column;gap:2px"><span class="b" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(title(k))}</span><span class="xs mut">${esc(parts(k).e)} · best ${fw(k,best[0])}${perSide(k)?' per side':''} × ${best[1]} · ${diff===0?'flat':(diff>0?'up ':'down ')+Math.abs(+diff.toFixed(2))+' kg'}</span></div>
  <svg class="spark" width="80" height="28" viewBox="0 0 80 28" aria-hidden="true"><polyline points="${pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ')}" fill="none" stroke="var(--acc)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${pts[n-1][0].toFixed(1)}" cy="${pts[n-1][1].toFixed(1)}" r="3" fill="var(--acc)"/></svg></button>
  ${open?r.slice().reverse().map(x=>`<div class="hl"><span class="mut">${dfmt(x[0])}</span><span>${x[2].map(s=>fw(k,s[0])+'×'+s[1]).join(', ')}${x[1]!=='S'&&METH[x[1]]?' ('+METH[x[1]].toLowerCase()+')':''}${remarkOn(k,x[0])?'<br><span class="xs mut">'+esc(remarkOn(k,x[0]))+'</span>':''}</span></div>`).join(''):''}</section>`;}
 h+='<p class="xs mut" style="padding:0 4px">History before this app comes from your Excel log (up to 10 sessions per exercise). Deload sessions are left out of trends.</p>';
 return h;}

function viewPlan(){
 const st=S.settings,sch=schedule(),rot=SPLITS.find(s=>s.id===st.split).rot,dpw=st.days.filter(Boolean).length;
 let h=`<section class="card"><h2>Split</h2>${SPLITS.map(sp=>`<button type="button" class="opt" data-act="split" data-v="${sp.id}" aria-pressed="${st.split===sp.id}"><span class="dot"></span><span><span class="b">${sp.name}</span><br><span class="xs mut">${sp.rot.join(', ')} · ${sp.best}</span></span></button>`).join('')}</section>
 <section class="card"><div class="row sp"><h2>Lifting days per week</h2><div class="row" style="gap:4px"><div class="step"><button type="button" data-act="dpw-" aria-label="Fewer days">−</button><span style="min-width:28px;text-align:center">${dpw}</span><button type="button" data-act="dpw+" aria-label="More days">+</button></div></div></div>
 <div class="week" role="group" aria-label="Week">${WD.map((d,i)=>{const lift=st.days[i],c=!lift&&st.cardio[i];return `<button type="button" data-act="day" data-v="${i}" class="${lift?'lift':c?'cardio':''}" aria-label="${LONG[i]}: ${lift?sch[i]:c?'cardio':'rest'}"><b>${d.slice(0,2)}</b><span>${lift?SHORT[sch[i]]:c?'Cardio':'Rest'}</span></button>`;}).join('')}</div>
 <span class="xs mut">Tap a day to cycle it: lifting, cardio, rest. Lifting sessions fill the lifting days in rotation. Each exercise keeps its own history, so switching split never resets your targets.</span></section>`;
 const lib=libKeys().sort((a,b)=>title(a)<title(b)?-1:1);
 for(const r of rot){const l=sessList(r);h+=`<section class="card" style="gap:4px"><div class="row sp"><h2>${esc(r)}</h2>${st.sess[r]?`<button type="button" class="link" data-act="sreset" data-v="${esc(r)}">Reset to default</button>`:''}</div>
 <div class="dlist" data-sess="${esc(r)}">${l.map((k,i)=>`<div class="exl" data-i="${i}"><button type="button" class="x grip" data-grip="${i}" aria-label="Drag to reorder ${esc(title(k))}. Arrow keys also move it.">${svg('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',18)}</button><span>${esc(title(k))} <span class="xs mut">· ${esc(parts(k).e)}</span>${(p=>p?`<br><span class="xs mut">${progReps(p)} reps · start ${esc(progStart(k,p))}${parts(k).e==='Bodyweight'?'':' kg'}${perSide(k)?' per side':''}${p.p?' · superset with '+esc(title(p.p)):''}</span>`:'')(progOf(k,r))}</span><button type="button" class="x" data-act="sdel" data-v="${esc(r)}" data-i="${i}" aria-label="Remove ${esc(title(k))}">×</button></div>`).join('')}</div>
 <div class="row" style="padding-top:6px"><select data-sess="${esc(r)}" aria-label="Add exercise to ${esc(r)}"><option value="">Add exercise…</option><option value="__new">+ New exercise…</option>${grouped(lib.filter(k=>!l.includes(k)))}</select></div>${S.ui.nx&&S.ui.nx.to===r?nxForm():''}</section>`;}
 const ck=Object.keys(custom()).sort((a,b)=>title(a)<title(b)?-1:1);
 h+=`<section class="card" style="gap:4px"><div class="row sp"><h2>Your exercises</h2><button type="button" class="link" data-act="nxnew">+ New exercise</button></div>
 ${ck.length?ck.map(k=>`<div class="exl"><span>${esc(title(k))} <span class="xs mut">· ${esc(parts(k).e)} · ${esc(grp(k)==='Abdominal'?'Abs':grp(k))} · ${esc(range(k).join('–'))} reps</span></span><button type="button" class="link" data-act="nxedit" data-v="${esc(k)}">Edit</button><button type="button" class="x" data-act="nxdel" data-v="${esc(k)}" aria-label="Remove ${esc(title(k))}">×</button></div>`).join(''):'<span class="xs mut">Exercises you add yourself show here. They sync to your account and the nightly Excel sync.</span>'}
 ${S.ui.nx&&S.ui.nx.to==='plan'?nxForm():''}
 <h2 style="margin-top:10px">Weight per side</h2><span class="xs mut">For anything loaded with plates: type the plates on one side only. The app and Excel mark these "per side".</span>
 ${libKeys().filter(perSide).sort((a,b)=>title(a)<title(b)?-1:1).map(k=>`<div class="exl"><span>${esc(title(k))} <span class="xs mut">· ${esc(parts(k).e)}</span></span><button type="button" class="link" data-act="pside" data-v="${esc(k)}" aria-label="Turn off per side for ${esc(title(k))}">Turn off</button></div>`).join('')}
 <div class="row" style="padding-top:6px"><select id="psadd" aria-label="Turn on per side for another exercise"><option value="">Turn on per side for…</option>${grouped(libKeys().filter(k=>!perSide(k)&&parts(k).e!=='Bodyweight'))}</select></div></section>`;
 return h;}
const EQUIP=['Barbell','Dumbbell','Cable','Machine','Smith Machine','Bodyweight','Kettlebell','Band','Other'];
const REPS=['6-10','8-12','10-15','15-25'];
function nxForm(){const n=S.ui.nx;const opt=(arr,v,lab)=>arr.map(x=>`<option value="${esc(x)}"${x===v?' selected':''}>${esc(lab?lab(x):x)}</option>`).join('');
 return `<div class="card" style="margin:6px 0 0;background:var(--bg)"><h2>${n.edit?'Edit exercise':'New exercise'}</h2>
 <label class="lab" for="nx-m">Movement</label><input id="nx-m" class="inp" type="text" value="${esc(n.m||'')}" placeholder="e.g. Split Squat" autocomplete="off">
 <label class="lab" for="nx-v">Variation (optional)</label><input id="nx-v" class="inp" type="text" value="${esc(n.v&&n.v!=='Standard'?n.v:'')}" placeholder="e.g. Bulgarian" autocomplete="off">
 <div class="two"><label class="lab">Equipment<select id="nx-e">${opt(EQUIP,n.e||'Dumbbell')}</select></label><label class="lab">Muscle group<select id="nx-g">${opt(GROUPS,n.g||'Quads',g=>g==='Abdominal'?'Abs':g)}</select></label></div>
 <label class="lab">Target reps<select id="nx-r">${opt(REPS,n.r||'8-12',r=>r.replace('-','–'))}</select></label>
 <label class="row sm" style="gap:8px"><input type="checkbox" id="nx-ps"${n.ps?' checked':''}> Plate-loaded: I log the weight on one side</label>
 ${n.edit?'<span class="xs mut">Renaming keeps past logs under the old name.</span>':'<span class="xs mut">Spell it the way you want it in Excel. Each exercise keeps its own history.</span>'}
 <div class="two"><button type="button" class="btn" data-act="nxsave">${n.edit?'Save':'Add exercise'}</button><button type="button" class="btn2" data-act="nxcancel">Cancel</button></div></div>`;}

const asTsv=r=>r.map(x=>String(x??'').replace(/[\t\r\n]+/g,' ')).join('\t');
function liftData(from){const rows=[];for(const w of Object.values(S.workouts).sort((a,b)=>a.date<b.date?-1:1)){if(w.date<from||w.imported)continue;
 const note=[w.deload?'Deload':'',...(w.tags||[]),w.notes||''].filter(Boolean);
 for(const e of (w.ex||[])){const s=(e.s||[]);if(!s.some(Boolean))continue;const p=parts(e.k);const cells=[];for(let i=0;i<6;i++){const x=s[i];cells.push(x?x[0]:'',x?x[1]:'');}
  const n=note.slice();if(perSide(e.k))n.unshift('Per side');if(isUni(e.k))n.push('Single '+uniWord(e.k)+': weight and reps per '+uniWord(e.k));if(e.k!==e.o&&uniBase(e.k)!==e.o)n.push('Swap for '+title(e.o)+' ('+parts(e.o).e+')');if(e.p)n.push('Superset with '+title(e.p));if(e.rm)n.push(e.rm.replace(/\s*\n\s*/g,' '));
  rows.push([w.date,w.loc||'',p.m,p.v,p.e,METH[e.m||mOf(e,target(e.k,w.date,false,3,w.session))]||'Straight',...cells,n.join('; ')]);}}
 return rows;}
function cardioData(from){const rows=[];for(const w of Object.values(S.workouts).sort((a,b)=>a.date<b.date?-1:1)){if(w.date<from||w.imported)continue;const note=[w.deload?'Deload':'',...(w.tags||[]),w.notes||''].filter(Boolean).join('; ');
 for(const c of (w.cardio||[]))rows.push([w.date,w.loc||'',c.type,c.min,c.effort,c.zone,c.km||'',c.hr||'',note]);}return rows;}
function liftRows(from){const rows=[];for(const w of Object.values(S.workouts).sort((a,b)=>a.date<b.date?-1:1)){if(w.date<from||w.imported)continue;
 const note=[w.deload?'Deload':'',...(w.tags||[]),w.notes||''].filter(Boolean);
 for(const e of (w.ex||[])){const s=(e.s||[]);if(!s.some(Boolean))continue;const p=parts(e.k);const cells=[];for(let i=0;i<6;i++){const x=s[i];cells.push(x?x[0]:'',x?x[1]:'');}
  const n=note.slice();if(perSide(e.k))n.unshift('Per side');if(isUni(e.k))n.push('Single '+uniWord(e.k)+': weight and reps per '+uniWord(e.k));if(e.k!==e.o&&uniBase(e.k)!==e.o)n.push('Swap for '+title(e.o)+' ('+parts(e.o).e+')');if(e.p)n.push('Superset with '+title(e.p));if(e.rm)n.push(e.rm.replace(/\s*\n\s*/g,' '));
  rows.push([w.date,w.loc||'',p.m,p.v,p.e,METH[e.m||mOf(e,target(e.k,w.date,false,3,w.session))]||'Straight',...cells,n.join('; ')].map(csvq).join(','));}}
 return rows;}
function cardioRows(from){const rows=[];for(const w of Object.values(S.workouts).sort((a,b)=>a.date<b.date?-1:1)){if(w.date<from||w.imported)continue;const note=[w.deload?'Deload':'',...(w.tags||[]),w.notes||''].filter(Boolean).join('; ');
 for(const c of (w.cardio||[]))rows.push([w.date,w.loc||'',c.type,c.min,c.effort,c.zone,c.km||'',c.hr||'',note].map(csvq).join(','));}return rows;}
const MH='Date,Reason,Notes';
function missedData(from){return Object.values(S.workouts).filter(w=>w.session==='Missed'&&w.date>=from).sort((a,b)=>a.date<b.date?-1:1).map(w=>[w.date,w.missed||'',w.notes||'']);}
const LH='Date,Location,Movement,Variation,Equipment,Method,W1,R1,W2,R2,W3,R3,W4,R4,W5,R5,W6,R6,Notes',CH='Date,Location,Type,Minutes,Effort,HR zone,Distance km,Avg HR,Notes';
function viewExport(){
 const from=S.ui.from??(S.settings.lastExport||'2000-01-01');const lr=liftRows(from),cr=cardioRows(from);
 return `<section class="card"><h2>What to export</h2><label class="row sp sm"><span>Sessions from</span><input type="date" id="from" class="inp" style="width:auto" value="${from>'2000'?esc(from):''}"></label>
 <span class="xs mut">${S.settings.lastExport?'Last marked as exported on '+dfmt(S.settings.lastExport)+'.':'Nothing exported yet, so everything logged in the app is included.'}</span></section>
 <section class="card"><div class="row sp"><h2>Lifts</h2><span class="xs mut">${lr.length} rows</span></div><p class="sm mut" style="margin:0">Same columns as your Log sheet. Copy rows, click the first empty cell in column A of Log, and paste. Each value goes into its own column.</p><pre>${esc([LH,...lr.slice(-12)].join('\n'))}${lr.length>12?'\n…':''}</pre>
 <div class="two"><button type="button" class="btn" data-act="dl" data-v="lift">Download CSV</button><button type="button" class="btn2" data-act="cp" data-v="lift">Copy rows</button></div></section>
 <section class="card"><div class="row sp"><h2>Cardio</h2><span class="xs mut">${cr.length} rows</span></div><p class="sm mut" style="margin:0">Goes to the Cardio sheet.</p><pre>${esc([CH,...cr.slice(-12)].join('\n'))}</pre>
 <div class="two"><button type="button" class="btn" data-act="dl" data-v="cardio">Download CSV</button><button type="button" class="btn2" data-act="cp" data-v="cardio">Copy rows</button></div></section>
 <section class="card"><div class="row sp"><h2>Missed days</h2><span class="xs mut">${missedData(from).length} rows</span></div><p class="sm mut" style="margin:0">Goes to the Missed sheet, so it never affects your lifting numbers.</p><pre>${esc([MH,...missedData(from).slice(-12).map(r=>r.map(csvq).join(','))].join('\n'))}</pre>
 <div class="two"><button type="button" class="btn" data-act="dl" data-v="missed">Download CSV</button><button type="button" class="btn2" data-act="cp" data-v="missed">Copy rows</button></div></section>
 ${ON_CLAUDE?`<section class="card"><div class="row sp"><h2>Nightly Excel sync</h2><button type="button" class="sw" role="switch" aria-checked="${!!(S.settings.xsync&&S.settings.xsync.on)}" data-act="xsync">${S.settings.xsync&&S.settings.xsync.on?'On':'Off'}</button></div>
 <p class="sm mut" style="margin:0">When on, a scheduled job runs every night around 11 PM and copies your lifts, cardio and missed days into OneDrive (Documents/Personal/Fitness): Workout_Tracker_Lite.xlsx up to 3 January 2027, Workout_Tracker_2027.xlsx from Monday 4 January. It replaces the rows for each date it copies, so nothing doubles up. Close the workbook in Excel by 10:30 PM so the save goes through.</p>
 <span class="xs mut">${S.syncStatus&&S.syncStatus.at?'Last run '+esc(new Date(S.syncStatus.at).toLocaleString([], {dateStyle:'medium',timeStyle:'short'}))+': '+esc(S.syncStatus.result||''):'Not run yet.'}</span></section>`:''}
 <section class="card"><h2>Done pasting?</h2><p class="sm mut" style="margin:0">Mark today as your last export, so next time only new sessions show up.</p><button type="button" class="btn2" data-act="markexp">Mark as exported today</button></section>
 <section class="card"><h2>Backup</h2><p class="sm mut" style="margin:0">${ON_CLAUDE?'Your log syncs to your Claude account. A backup file is still handy':'Your log lives in this browser on this phone only. Download a backup every week or two'}, and restore it on a new phone or browser.</p><div class="two"><button type="button" class="btn" data-act="backup">Download backup</button><button type="button" class="btn2" data-act="restore">Restore backup</button></div><input type="file" id="restoreFile" accept="application/json,.json" hidden></section>`;}

// ---------- events
document.addEventListener('click',async ev=>{if(Date.now()<swallow||rollDay())return;S.act=Date.now();const b=ev.target.closest('[data-act]');if(!b)return;
 const wi=$('wt');if(wi&&S.ui.edit){const n=parseFloat(wi.value);if(!isNaN(n)&&n>=0)S.ui.edit.w=+n.toFixed(2);}let a=b.dataset.act,v=b.dataset.v,ei=+b.dataset.e,i=+b.dataset.i;
 const st=S.settings,q=S.ui.ask,sure=a==='askYes'&&!!q;S.ui.ask=null;if(sure)({a,v,ei,i}=q);
 // deleting logged work asks first; tapping the card's button runs the same action again with sure=true
 const ask=(where,text,yes)=>{S.ui.ask={a,v,ei,i,where,text,yes};render();};
 switch(a){
 case 'tab':S.tab=v;S.ui.edit=null;S.ui.rm=null;S.ui.reorder=false;scrollTo(0,0);render();break;
 case 'sync':flush();toast(S.mode==='local'?(ON_CLAUDE?'Not connected to your account: saving on this phone only.':'Everything is saved on this phone. Download a backup from Export now and then.'):Object.keys(S.pending).length?'Trying to sync now.':'Everything is saved to your account.');break;
 case 'sess':S.ui.confirmSess=null;if(v!==W.session)setSession(v);else render();break;
 case 'askNo':case 'askYes':render();break;
 case 'today':setDate(ymd(new Date()));break;
 case 'sessYes':setSession(S.ui.confirmSess);break;
 case 'sessNo':S.ui.confirmSess=null;render();break;
 case 'deload':W.deload=!W.deload;S.ui.edit=null;commit();break;
 case 'set':{const e=W.ex[ei];if(S.ui.edit&&S.ui.edit.ei===ei&&S.ui.edit.i===i){S.ui.edit=null;render();break;}
  const t=target(e.k,W.date,W.deload);const tg=t.sets[Math.min(i,t.sets.length-1)];const src=e.s[i]?{w:e.s[i][0],r:e.s[i][1]}:tg;S.ui.edit={ei,i,w:+src.w,r:+src.r};render();break;}
 case 'w-':case 'w+':{const e=W.ex[S.ui.edit.ei];S.ui.edit.w=Math.max(0,+(S.ui.edit.w+(a==='w+'?1:-1)*inc(e.k)).toFixed(2));render();break;}
 case 'step':{const e=W.ex[S.ui.edit.ei];S.settings.inc={...(S.settings.inc||{}),[e.k]:+v};commitSettings();break;}
 case 'reon':S.ui.reorder=true;S.ui.edit=null;S.ui.swap=null;render();break;
 case 'reoff':S.ui.reorder=false;render();break;
 case 'replan':{const ks=W.ex.map(e=>e.o);S.settings.sess={...S.settings.sess,[W.session]:ks};toast('Saved as the order for '+W.session+'.');commitSettings();break;}
 case 'meth':S.ui.meth=S.ui.meth===ei?null:ei;S.ui.swap=null;render();break;
 case 'setm':{const e=W.ex[ei];e.m=v;if(v!=='U'){const p=e.p;delete e.p;const o=W.ex.find(x=>x.k===p&&x.p===e.k);if(o){delete o.p;}}commit();break;}
 case 'xsync':st.xsync={...(st.xsync||{}),on:!(st.xsync&&st.xsync.on)};commitSettings();toast(st.xsync.on?'Nightly sync is on. It runs around 11 PM.':'Nightly sync is off.');break;
 case 'pside':st.perSide={...(st.perSide||{}),[v]:!perSide(v)};commitSettings();toast(title(v)+(perSide(v)?': weight is per side.':': weight is the full load.'));break;
 case 'nxnew':S.ui.nx={to:'plan'};render();break;
 case 'nxcancel':S.ui.nx=null;render();break;
 case 'nxedit':{const c=custom()[v]||{},p=parts(v);S.ui.nx={to:'plan',edit:v,m:p.m,v:p.v,e:p.e,g:c.g,r:c.r,ps:perSide(v)};render();break;}
 case 'nxdel':{const c={...custom()};delete c[v];st.custom=c;const ss={};for(const r of Object.keys(st.sess||{}))ss[r]=st.sess[r].filter(k=>k!==v);st.sess=ss;commitSettings();toast(title(v)+' removed from your list. Past logs stay in History.');break;}
 case 'nxsave':{const n=S.ui.nx,cl=x=>($(x).value||'').replace(/[|,]/g,' ').replace(/\s+/g,' ').trim();const m=cl('nx-m');if(!m){toast('Give the exercise a name first.');$('nx-m').focus();break;}
  const k=m+'|'+(cl('nx-v')||'Standard')+'|'+$('nx-e').value;const c={...custom()};
  if(!n.edit&&BUILTIN.includes(k)&&!c[k]){S.ui.nx=null;}else{if(n.edit&&n.edit!==k){delete c[n.edit];const ss={};for(const r of Object.keys(st.sess||{}))ss[r]=st.sess[r].map(x=>x===n.edit?k:x);st.sess=ss;if(st.inc&&st.inc[n.edit]!=null){st.inc={...st.inc,[k]:st.inc[n.edit]};delete st.inc[n.edit];}}
   c[k]={g:$('nx-g').value,r:$('nx-r').value};st.custom=c;}
  {const ps={...(st.perSide||{})};if(n.edit&&n.edit!==k)delete ps[n.edit];ps[k]=$('nx-ps').checked;st.perSide=ps;}
  S.ui.nx=null;
  if(n.to==='today'){if(!W.ex.some(e=>e.k===k)){W.ex.push({o:k,k,x:0,s:[]});if(W.session==='Rest')W.session='Custom';}commit();}
  else if(n.to!=='plan'){const l=sessList(n.to);if(!l.includes(k))st.sess={...st.sess,[n.to]:l.concat([k])};}
  commitSettings();toast(n.edit?'Saved.':title(k)+' added.');break;}
 case 'miss':W.missed=v;commit();break;
 case 'r-':case 'r+':S.ui.edit.r=Math.max(0,S.ui.edit.r+(a==='r+'?1:-1));render();break;
 case 'save':{const ed=S.ui.edit,e=W.ex[ed.ei];if(!e.m)e.m=mOf(e,target(e.k,W.date,W.deload));e.s[ed.i]=[ed.w,ed.r];for(let j=0;j<e.s.length;j++)if(e.s[j]===undefined)e.s[j]=null;S.ui.edit=null;if(W.loc&&st.lastLoc!==W.loc){st.lastLoc=W.loc;S.pending.settings=1;}commit();break;}
 case 'clear':{const ed=S.ui.edit;W.ex[ed.ei].s[ed.i]=null;S.ui.edit=null;commit();break;}
 case 'add':W.ex[ei].x=(W.ex[ei].x||0)+1;S.ui.edit=null;commit();break;
 case 'rem':{const e=W.ex[ei];const n=nSets(e),gone=(e.s||[]).slice(n-1).filter(Boolean);if(gone.length&&!sure){ask('ex'+ei,'Delete '+(gone.length===1?'the logged set '+fw(e.k,gone[0][0])+' × '+gone[0][1]:plural(gone.length,'logged set'))+' from '+title(e.k)+'?','Delete');break;}e.x=(e.x||0)-1;if(e.s.length>=n)e.s.length=n-1;S.ui.edit=null;commit();break;}
 case 'swap':S.ui.swap=S.ui.swap===ei?null:ei;S.ui.meth=null;render();break;
 case 'rm':S.ui.rm=S.ui.rm===ei?null:ei;render();setTimeout(()=>{const t=$('rm-'+ei);if(t)t.focus();},0);break;
 case 'uni':{const e=W.ex[ei];if(e.s.some(Boolean)){toast('You have sets logged for this exercise today. Clear them first, then switch.');break;}
  const on=!isUni(e.k),b=uniBase(e.k);e.k=on?uniKey(b):b;e.x=0;S.ui.edit=null;S.ui.swap=null;
  if(e.o===b){st.uni={...(st.uni||{}),[b]:on};if(!on)delete st.uni[b];S.pending['settings']=1;st.t=Date.now();}
  commit();toast(on?'Single '+uniWord(b)+': log the weight and reps for one '+uniWord(b)+'. It stays single in future sessions until you switch back.':'Back to two '+uniWord(b)+'s.');break;}
 case 'swapTo':{const e=W.ex[ei];if(nLogged(e)&&e.k!==v&&!sure){ask('ex'+ei,'Swap '+title(e.k)+' for '+title(v)+'? This deletes '+plural(nLogged(e),'logged set')+' of '+title(e.k)+'.','Swap');break;}if(e.s.some(Boolean)&&e.k!==v){e.s=[];}e.k=v;e.x=0;S.ui.swap=null;S.ui.edit=null;commit();break;}
 case 'drop':{const e=W.ex[ei],l=[nLogged(e)&&plural(nLogged(e),'logged set'),e.rm&&'its remark'].filter(Boolean).join(' and ');if(l&&!sure){ask('ex'+ei,'Remove '+title(e.k)+'? This deletes '+l+'.','Remove');break;}}W.ex.splice(ei,1);S.ui.edit=null;S.ui.rm=null;S.ui.swap=null;commit();break;
 case 'addex':{const k=$('addex').value;if(!k)break;if(k==='__new'){S.ui.nx={to:'today'};render();break;}W.ex.push({o:k,k,x:0,s:[]});if(W.session==='Rest')W.session='Custom';commit();break;}
 case 'ctype':S.ui.cf.type=v;render();break;
 case 'zone':S.ui.cf.zone=+v;render();break;
 case 'c-':case 'c+':{const cf=S.ui.cf,d=a==='c+'?1:-1;if(v==='min')cf.min=Math.max(5,cf.min+5*d);if(v==='effort')cf.effort=Math.min(10,Math.max(1,cf.effort+d));if(v==='km')cf.km=Math.max(0,+(cf.km+0.5*d).toFixed(1));if(v==='hr')cf.hr=d>0?(cf.hr?cf.hr+5:120):(cf.hr<=90?0:cf.hr-5);render();break;}
 case 'csave':W.cardio=(W.cardio||[]).concat([{...S.ui.cf}]);if(W.loc)st.lastLoc=W.loc;toast('Cardio saved: '+S.ui.cf.type+', '+S.ui.cf.min+' min.');commit();break;
 case 'cdel':if(!sure){ask('cardio','Delete '+W.cardio[i].type+', '+W.cardio[i].min+' min?','Delete');break;}W.cardio.splice(i,1);commit();break;
 case 'tag':{W.tags=W.tags||[];const j=W.tags.indexOf(v);if(j<0)W.tags.push(v);else W.tags.splice(j,1);commit();break;}
 case 'bw-':case 'bw+':{const bw=[...st.bw].sort((x,y)=>x.d<y.d?1:-1);S.ui.bw=+((S.ui.bw??(bw[0]?bw[0].kg:70))+(a==='bw+'?0.1:-0.1)).toFixed(1);render();break;}
 case 'bwsave':{const d=ymd(new Date());const kg=S.ui.bw??(st.bw.length?[...st.bw].sort((x,y)=>x.d<y.d?1:-1)[0].kg:70);st.bw=st.bw.filter(x=>x.d!==d).concat([{d,kg:+kg}]);S.ui.bw=null;toast('Bodyweight saved: '+(+kg).toFixed(1)+' kg.');commitSettings();break;}
 case 'hsel':S.ui.hsel=S.ui.hsel===v?null:v;render();break;
 case 'split':st.split=v;commitSettings();refreshDraft();break;
 case 'dpw-':case 'dpw+':{const n=st.days.filter(Boolean).length+(a==='dpw+'?1:-1);if(n<1||n>7)break;st.days=WD.map((_,j)=>PATTERNS[n].includes(j));st.cardio=st.cardio.map((c,j)=>c&&!st.days[j]);commitSettings();refreshDraft();break;}
 case 'day':{const j=+v;if(st.days[j]){st.days[j]=false;st.cardio[j]=true;}else if(st.cardio[j])st.cardio[j]=false;else st.days[j]=true;commitSettings();refreshDraft();break;}
 case 'sdel':{const l=sessList(v).slice();l.splice(i,1);st.sess={...st.sess,[v]:l};commitSettings();break;}
 case 'sup_unused':{const l=sessList(v).slice();[l[i-1],l[i]]=[l[i],l[i-1]];st.sess={...st.sess,[v]:l};commitSettings();break;}
 case 'sreset':{const s={...st.sess};delete s[v];st.sess=s;if(st.prog&&st.prog.sess){const ps={...st.prog.sess};delete ps[v];st.prog={...st.prog,sess:ps};}commitSettings();break;}
 case 'markexp':st.lastExport=ymd(new Date());S.ui.from=null;commitSettings();toast('Marked as exported.');break;
 case 'dl':case 'cp':{const from=S.ui.from??(st.lastExport||'2000-01-01');const rows=v==='lift'?liftRows(from):v==='missed'?missedData(from).map(r=>r.map(csvq).join(',')):cardioRows(from);const head=v==='lift'?LH:v==='missed'?MH:CH;
  if(a==='cp'){const data=(v==='lift'?liftData(from):v==='missed'?missedData(from):cardioData(from)).map(asTsv);try{await navigator.clipboard.writeText(data.join('\r\n'));toast(rows.length+' rows copied. Click the first empty cell in column A and paste: each value lands in its own column.');}catch(e){toast('Copy was blocked. Use Download instead.');}break;}
  saveFile((v==='lift'?'lifts-':v==='missed'?'missed-':'cardio-')+ymd(new Date())+'.csv',[head,...rows].join('\n'),'text/csv');break;}
 case 'backup':saveFile('workout-backup-'+ymd(new Date())+'.json',JSON.stringify({app:'workout-logger',v:1,settings:S.settings,workouts:S.workouts}),'application/json');break;
 case 'restore':$('restoreFile').click();break;
 }});
function refreshDraft(){if(!workoutFor(S.date))load();render();}
document.addEventListener('change',ev=>{const t=ev.target;
 if(t.id==='dt')setDate(t.value);
 else if(t.id==='loc'){W.loc=t.value.trim();S.settings.lastLoc=W.loc;S.pending['settings']=1;commit();}
 else if(t.id==='wt'&&S.ui.edit){const n=parseFloat(t.value);if(!isNaN(n)&&n>=0)S.ui.edit.w=+n.toFixed(2);}
 else if(t.dataset.pair!==undefined){const e=W.ex[+t.dataset.pair];const old=e.p;e.p=t.value||undefined;const oo=W.ex.find(x=>x.k===old&&x.p===e.k);if(oo)delete oo.p;const o=W.ex.find(x=>x.k===e.p);if(o){o.m='U';o.p=e.k;}commit();}
 else if(t.id==='restoreFile'&&t.files&&t.files[0]){restoreFrom(t.files[0]);t.value='';}
 else if(t.id==='psadd'&&t.value){S.settings.perSide={...(S.settings.perSide||{}),[t.value]:true};commitSettings();toast(title(t.value)+': weight is per side.');}
 else if(t.id==='addex'&&t.value==='__new'){S.ui.nx={to:'today'};render();}
 else if(t.dataset.rm!==undefined){const e=W.ex[+t.dataset.rm];const v=t.value.trim();if(v)e.rm=v;else delete e.rm;S.ui.rm=null;commit();}
 else if(t.id==='notes'){W.notes=t.value;commit();}
 else if(t.id==='from'){S.ui.from=t.value||'2000-01-01';render();}
 else if(t.dataset.sess&&t.value==='__new'){S.ui.nx={to:t.dataset.sess};render();}
 else if(t.dataset.sess&&t.value){const r=t.dataset.sess;S.settings.sess={...S.settings.sess,[r]:sessList(r).concat([t.value])};commitSettings();}
});
// ---------- drag to reorder (touch + mouse)
function moveToday(from,to){const [x]=W.ex.splice(from,1);W.ex.splice(to,0,x);commit();}
function moveItem(r,from,to){const l=sessList(r).slice();const [x]=l.splice(from,1);l.splice(to,0,x);S.settings.sess={...S.settings.sess,[r]:l};commitSettings();}
document.addEventListener('pointerdown',ev=>{const g=ev.target.closest('[data-grip]');if(!g)return;const row=g.closest('.exl'),list=g.closest('.dlist');ev.preventDefault();
 const rows=[...list.children],r0=row.getBoundingClientRect();drag={list,row,rows,from:+g.dataset.grip,to:+g.dataset.grip,y0:ev.clientY,h:r0.height,id:ev.pointerId};
 try{g.setPointerCapture(ev.pointerId);}catch(e){}row.classList.add('dragging');});
document.addEventListener('pointermove',ev=>{if(!drag||ev.pointerId!==drag.id)return;ev.preventDefault();const dy=ev.clientY-drag.y0;drag.row.style.transform=`translateY(${dy}px)`;
 const to=Math.max(0,Math.min(drag.rows.length-1,drag.from+Math.round(dy/drag.h)));drag.to=to;
 drag.rows.forEach((el,i)=>{if(el===drag.row)return;let sh=0;if(drag.from<to&&i>drag.from&&i<=to)sh=-drag.h;if(drag.from>to&&i<drag.from&&i>=to)sh=drag.h;el.style.transform=sh?`translateY(${sh}px)`:'';});},{passive:false});
const endDrag=ev=>{if(!drag||ev.pointerId!==drag.id)return;const d=drag;drag=null;d.rows.forEach(el=>{el.style.transform='';el.classList.remove('dragging');});if(d.to!==d.from){if(d.list.dataset.today)moveToday(d.from,d.to);else moveItem(d.list.dataset.sess,d.from,d.to);}};
document.addEventListener('pointerup',endDrag);document.addEventListener('pointercancel',endDrag);
document.addEventListener('keydown',ev=>{const g=ev.target.closest&&ev.target.closest('[data-grip]');if(!g||!['ArrowUp','ArrowDown'].includes(ev.key))return;ev.preventDefault();const L=g.closest('.dlist'),i=+g.dataset.grip,j=i+(ev.key==='ArrowUp'?-1:1);if(L.dataset.today){if(j<0||j>=W.ex.length)return;moveToday(i,j);requestAnimationFrame(()=>document.querySelector(`.dlist[data-today] [data-grip="${j}"]`)?.focus());return;}const r=L.dataset.sess,n=sessList(r).length;if(j<0||j>=n)return;moveItem(r,i,j);requestAnimationFrame(()=>document.querySelector(`.dlist[data-sess="${CSS.escape(r)}"] [data-grip="${j}"]`)?.focus());});
render();connect();
if(!ON_CLAUDE&&'serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
// used by the nightly Excel sync (sync/export.js): rows exactly as Export shows them
window.wlogMerge={workout:mergeWorkout,settings:mergeSettings}; // for tests
window.wlogExport=()=>({lift:liftData('2000-01-01'),cardio:cardioData('2000-01-01'),missed:missedData('2000-01-01'),sessions:Object.values(S.workouts).filter(w=>!w.imported).map(w=>[w.date,w.session])});
}
