import {checkPhoto,compress} from './quality.js';
import * as L from './local.js';
import * as C from './cloud.js';
if(!C.configured){document.querySelector('main').innerHTML='<div class="card"><h2>Setup required</h2><p class="muted">This copy is not connected to a database yet. Add your Supabase project URL and publishable key to <b>config.js</b>, then reload. See <b>docs/SETUP.md</b>.</p></div>';throw new Error('chad-move: config.js is empty')}
const $=id=>document.getElementById(id),mode=()=>document.querySelector('[name=mode]:checked').value,status=t=>$('status').textContent=t;
let tt;const toast=(t,err)=>{const e=$('toast');e.textContent=t;e.className='toast show'+(err?' err':'');clearTimeout(tt);tt=setTimeout(()=>e.className='toast',err?5000:2200)};
const fail=(w,e)=>{console.error(w,e);toast(`${w} failed: ${e?.message||e}`,true)};
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const ROLES={electrician:'Electrician',controls_tech:'Controls technician',service_tech:'Service technician',other:'Other'};
const TASKS=Object.fromEntries([...$('task').options].filter(o=>o.value).map(o=>[o.value,o.text]));
let me=null,profile=null,worker,rec,photo=null,qc=null,summary=null,grounding=null,asrMs=null,tick,rows=[],shown=[],syncing=false;

const VIEWS=['auth','profile','capture','log'];
function show(v){VIEWS.forEach(x=>$('view-'+x).hidden=x!==v);$('tabs').hidden=!['capture','log'].includes(v);document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('on',b.dataset.v===v));if(v==='log')render()}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>show(b.dataset.v));
['key','gmodel','asrModel'].forEach(k=>{const e=$(k),v=localStorage.getItem(k);if(v)e.value=v;e.onchange=()=>{localStorage.setItem(k,e.value);if(k==='asrModel')load()}});
$('openSettings').onclick=()=>$('settings').showModal();
const clock=()=>$('now').textContent=new Date().toLocaleString([], {weekday:'short',hour:'numeric',minute:'2-digit'});clock();setInterval(clock,30000);

$('sendCode').onclick=async()=>{const email=$('email').value.trim();if(!email)return toast('Enter your email',true);const b=$('sendCode');b.disabled=true;
const {error}=await C.sendCode(email);b.disabled=false;if(error)return fail('Sign-in',error);$('codeRow').hidden=false;$('code').focus();toast('Sign-in link sent. Check your email.')};
$('verifyCode').onclick=async()=>{const {data,error}=await C.verify($('email').value.trim(),$('code').value.trim());if(error)return fail('Code',error);boot(data.session)};
$('signOut').onclick=async()=>{await C.signOut();location.reload()};
C.sb.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_IN'&&s)boot(s)});

async function boot(s){if(!s)return show('auth');if(me?.id===s.user.id)return;me=s.user;
try{profile=await C.getProfile(me.id)}catch(e){profile=JSON.parse(localStorage.getItem('profile:'+me.id)||'null');if(!profile)return fail('Profile',e)}
profile?ready():show('profile')}
$('saveProfile').onclick=async()=>{const p={id:me.id,full_name:$('pName').value.trim(),role:$('pRole').value};if(!p.full_name)return toast('Enter your name',true);
try{await C.createProfile(p);profile=await C.getProfile(me.id);ready()}catch(e){fail('Profile',e)}};
function ready(){localStorage.setItem('profile:'+me.id,JSON.stringify(profile));document.body.classList.toggle('admin',!!profile.is_admin);
$('acctName').textContent=`${profile.full_name} · ${ROLES[profile.role]}${profile.is_admin?' · Admin':''}`;$('acctEmail').textContent=me.email;
if(profile.orgs?.logo_path)C.logoUrl(profile.orgs.logo_path).then(u=>{const i=document.querySelector('.brand img');i.src=u;i.alt=profile.orgs.name;i.classList.add('org')}).catch(()=>{});
$('job').value=localStorage.getItem('job')||'';show('capture');if(!worker)load();sync()}

function load(){worker?.terminate();$('rec').disabled=true;status('Preparing on-device speech model…');
worker=new Worker('asr-worker.js',{type:'module'});worker.onerror=()=>status('Speech model failed to load. Check connection and reopen.');
worker.onmessage=({data:m})=>{const pg=document.querySelector('.progress');
if(m.type==='ready'){pg.hidden=true;$('rec').disabled=false;status('Tap to record')}
else if(m.type==='progress'){pg.hidden=false;$('prog').style.width=m.pct+'%';status(`Downloading speech model · ${m.pct}%`)}
else if(m.type==='result')onText(m.text,m.ms);else{$('rec').disabled=false;status('Tap to record');fail('Transcription',m.msg)}};
worker.postMessage({type:'load',model:$('asrModel').value})}

const mmss=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
$('rec').onclick=async()=>{if(rec?.state==='recording')return rec.stop();
try{const s=await navigator.mediaDevices.getUserMedia({audio:true}),chunks=[];rec=new MediaRecorder(s);rec.ondataavailable=e=>chunks.push(e.data);
rec.onstop=async()=>{clearInterval(tick);s.getTracks().forEach(t=>t.stop());const b=$('rec');b.classList.remove('live');b.innerHTML='<svg><use href="#i-mic"/></svg>';b.disabled=true;status('Transcribing on device…');
try{const ac=new AudioContext({sampleRate:16000}),pcm=(await ac.decodeAudioData(await new Blob(chunks).arrayBuffer())).getChannelData(0);ac.close();worker.postMessage({type:'asr',audio:pcm},[pcm.buffer])}
catch(e){b.disabled=false;status('Tap to record');fail('Audio decode',e)}};
rec.start();const b=$('rec'),t0=Date.now();b.classList.add('live');b.innerHTML='<svg><use href="#i-stop"/></svg>';status('Recording · tap to stop');$('timer').textContent='0:00';
tick=setInterval(()=>{const s=Math.floor((Date.now()-t0)/1000);$('timer').textContent=mmss(s);if(s>=180)rec.stop()},250)}
catch(e){fail('Microphone',e)}};

async function onText(t,ms){$('rec').disabled=false;$('text').value=t.trim();asrMs=Math.round(ms);status('Tap to record');
$('asrChip').hidden=false;$('asrChip').textContent=`On-device · ${(ms/1000).toFixed(1)}s`;clearSum();if(mode()==='summary')await summarize();upd()}
function clearSum(){summary=grounding=null;$('summary').hidden=true}
document.querySelectorAll('[name=mode]').forEach(r=>r.onchange=()=>mode()==='summary'&&$('text').value.trim()?summarize():clearSum());

const SCHEMA={type:'OBJECT',properties:{task:{type:'STRING'},asset_location:{type:'STRING'},actions:{type:'ARRAY',items:{type:'STRING'}},parts:{type:'ARRAY',items:{type:'STRING'}},duration:{type:'STRING'},follow_ups:{type:'ARRAY',items:{type:'STRING'}}},required:['task','actions']};
const PROMPT='Convert this field technician voice note into a timecard entry. Use ONLY facts stated in the note. Leave a field empty if not stated. Never guess.\n\nNote:\n';
const words=s=>(s.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(w=>w.length>2);
const ground=(o,t)=>{const T=new Set(words(t)),W=words(JSON.stringify(Object.values(o)));return W.length?Math.round(100*W.filter(w=>T.has(w)).length/W.length):100};
const pairs=o=>Object.entries(o||{}).filter(([,v])=>v&&v.length).map(([k,v])=>[k.replace('_',' '),[].concat(v).join('; ')]);
const fmt=o=>pairs(o).map(([k,v])=>`${k}: ${v}`).join('\n');
const dl=o=>{const d=document.createElement('dl');pairs(o).forEach(([k,v])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;d.append(dt,dd)});return d};
async function summarize(){const k=$('key').value;if(!k)return toast('Add a Gemini API key in Settings to use Summary',true);status('Summarizing…');
try{const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${$('gmodel').value}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':k},
body:JSON.stringify({contents:[{parts:[{text:PROMPT+$('text').value}]}],generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:SCHEMA}})});
if(!r.ok)throw Error(`${r.status} ${(await r.text()).slice(0,100)}`);
summary=JSON.parse((await r.json()).candidates[0].content.parts[0].text);grounding=ground(summary,$('text').value);$('sumList').replaceChildren(...dl(summary).childNodes);
const g=$('groundChip');g.textContent=`Grounding ${grounding}%`;g.className='chip '+(grounding<80?'warn':'ok');$('summary').hidden=false;status('Tap to record')}
catch(e){status('Tap to record');fail('Summary (transcript kept)',e)}}

$('photo').onchange=async e=>{const f=e.target.files[0];if(!f)return;
try{qc=await checkPhoto(f);const b=await compress(f);photo={buf:await b.arrayBuffer()};$('preview').src=URL.createObjectURL(b);$('shot').hidden=false;$('drop').hidden=true;
const c=$('qcChip');c.hidden=false;c.className='chip '+(qc.ok?'ok':'warn');c.textContent=qc.ok?'Quality OK':'Check photo';
$('qcText').textContent=qc.ok?`Sharpness ${qc.sharp} · brightness ${qc.bright}`:`${qc.issues.join(', ')}. Retake recommended, or save anyway.`}
catch(err){fail('Photo',err)}};

const upd=()=>$('save').disabled=!$('text').value.trim();$('text').oninput=upd;
$('save').onclick=async()=>{const b=$('save');b.disabled=true;
try{const job=$('job').value.trim();await L.put({id:uuid(),uid:me.id,ts:new Date().toISOString(),project_no:job||null,task_category:$('task').value||null,site:$('site').value.trim()||null,
mode:mode(),text:$('text').value.trim(),summary,grounding,photo:photo?.buf||null,qc,asr:$('asrModel').value,asrMs});localStorage.setItem('job',job);
$('text').value='';$('photo').value='';$('site').value='';$('task').value='';$('shot').hidden=true;$('drop').hidden=false;$('qcChip').hidden=true;$('asrChip').hidden=true;$('qcText').textContent='';$('timer').textContent='0:00';
photo=qc=asrMs=null;clearSum();toast('Entry saved');await pill();sync()}
catch(e){fail('Save',e)}finally{upd()}};

const pending=async()=>(await L.all()).filter(e=>e.uid===me?.id);
async function pill(){const n=(await pending()).length,p=$('syncPill');p.hidden=false;p.className='pill '+(n?'warn':'ok');p.textContent=n?`${n} pending`:'Synced'}
async function sync(){if(syncing||!me)return;syncing=true;let err;
try{for(const e of await pending()){try{await C.push(e);await L.del(e.id)}catch(x){err=x;if(!navigator.onLine)break}}}
finally{syncing=false;await pill();if(err&&navigator.onLine)fail('Cloud sync (will retry)',err);if(!$('view-log').hidden)render()}}
addEventListener('online',sync);setInterval(sync,60000);

const fromLocal=e=>({id:e.id,created_at:e.ts,project_no:e.project_no,task_category:e.task_category,site:e.site,mode:e.mode,transcript:e.text,summary:e.summary,grounding:e.grounding,photo_ok:e.qc?.ok??null,photo_issues:e.qc?.issues,asr_model:e.asr,asr_ms:e.asrMs,pending:true,img:e.photo?URL.createObjectURL(new Blob([e.photo],{type:'image/jpeg'})):'',profiles:{full_name:profile.full_name}});
async function render(){const loc=(await pending()).map(fromLocal);let rem=[];
try{rem=await C.fetchEntries();$('offlineNote').hidden=true;const u=await C.photoUrls(rem.filter(r=>r.photo_path).map(r=>r.photo_path));rem.forEach(r=>r.img=u[r.photo_path]||'')}
catch(e){$('offlineNote').hidden=false}
rows=[...loc,...rem.filter(r=>!loc.some(l=>l.id===r.id))].sort((a,b)=>b.created_at.localeCompare(a.created_at));
if(profile.is_admin){const ws=[...new Set(rows.map(r=>r.profiles?.full_name).filter(Boolean))].sort(),f=$('fWorker'),v=f.value;
f.replaceChildren(new Option('All workers',''),...ws.map(w=>new Option(w,w)));f.value=v}draw()}
['fWorker','fJob','fFrom','fTo'].forEach(id=>$(id).oninput=draw);
function draw(){const w=$('fWorker').value,j=$('fJob').value.trim().toLowerCase(),fr=$('fFrom').value,to=$('fTo').value;
shown=rows.filter(r=>(!w||r.profiles?.full_name===w)&&(!j||(r.project_no||'').toLowerCase().includes(j))&&(!fr||r.created_at.slice(0,10)>=fr)&&(!to||r.created_at.slice(0,10)<=to));
$('count').textContent=shown.length?`(${shown.length})`:'';$('empty').hidden=!!shown.length;
$('list').replaceChildren(...shown.map(r=>{const li=document.createElement('li');li.className='entry';
li.innerHTML=`<div class="meta"><b></b><span class="chip m"></span><span class="chip j" hidden></span><span class="chip t" hidden></span>${r.photo_ok===false?'<span class="chip warn">Photo check</span>':''}<span class="chip ${r.pending?'warn':'ok'}">${r.pending?'Pending':'Synced'}</span></div><div class="body"></div>${r.img?'<img alt="Work photo">':''}`;
const t=new Date(r.created_at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});li.querySelector('b').textContent=profile.is_admin?`${r.profiles?.full_name||'?'} · ${t}`:t;
li.querySelector('.m').textContent=r.summary?'Summary':'Word-for-word';
if(r.project_no){const c=li.querySelector('.j');c.hidden=false;c.textContent='#'+r.project_no}
if(r.task_category){const c=li.querySelector('.t');c.hidden=false;c.textContent=TASKS[r.task_category]||r.task_category}
const body=li.querySelector('.body');if(r.summary)body.append(dl(r.summary));else{const p=document.createElement('p');p.textContent=r.transcript;body.append(p)}
if(r.site){const p=document.createElement('p');p.className='hint';p.textContent='Site: '+r.site;body.append(p)}
if(r.img)li.querySelector('img').src=r.img;
if(r.pending||profile.is_admin){const d=document.createElement('button');d.className='del';d.innerHTML='<svg><use href="#i-trash"/></svg>Delete';
d.onclick=async()=>{if(!confirm('Delete this entry permanently?'))return;try{r.pending?await L.del(r.id):await C.remove(r);render();pill()}catch(e){fail('Delete',e)}};li.append(d)}
return li}))}

const file=(name,body,type)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download=name;a.click()};
const today=()=>new Date().toISOString().slice(0,10);
$('csv').onclick=()=>{const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
const out=[['timestamp','worker','project_no','task','site','mode','transcript','summary','grounding_pct','photo_ok','photo_issues','synced','asr_model','asr_ms'],
...shown.map(r=>[r.created_at,r.profiles?.full_name,r.project_no,TASKS[r.task_category]||r.task_category,r.site,r.mode,r.transcript,r.summary?fmt(r.summary):'',r.grounding,r.photo_ok,(r.photo_issues||[]).join('; '),!r.pending,r.asr_model,r.asr_ms])];
file(`chad-move-${today()}.csv`,out.map(r=>r.map(q).join(',')).join('\n'),'text/csv')};
$('pdf').onclick=()=>{show('log');setTimeout(print,500)};
$('backup').onclick=()=>file(`chad-move-backup-${today()}.json`,JSON.stringify(rows.map(({img,...r})=>r),null,1),'application/json');

if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
C.session().then(boot).catch(()=>show('auth'));
