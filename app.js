import {checkPhoto,compress} from './quality.js';
const $=id=>document.getElementById(id),mode=()=>document.querySelector('[name=mode]:checked').value;
const status=t=>$('status').textContent=t;
let tt;const toast=(t,err)=>{const e=$('toast');e.textContent=t;e.className='toast show'+(err?' err':'');clearTimeout(tt);tt=setTimeout(()=>e.className='toast',err?5000:2200)};
const fail=(where,e)=>{console.error(where,e);toast(`${where} failed: ${e?.message||e}`,true)};

const dbp=new Promise((res,rej)=>{const r=indexedDB.open('chad-move',1);r.onupgradeneeded=()=>r.result.createObjectStore('e',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=async(m,f)=>{const d=await dbp;return new Promise((res,rej)=>{const t=d.transaction('e',m),q=f(t.objectStore('e'));t.oncomplete=()=>res(q.result);t.onerror=t.onabort=()=>rej(t.error||q.error)})};
const put=e=>tx('readwrite',s=>s.put(e)),all=()=>tx('readonly',s=>s.getAll()),del=id=>tx('readwrite',s=>s.delete(id));
const uuid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(16).slice(2);
const imgURL=e=>e.photo?URL.createObjectURL(new Blob([e.photo],{type:e.photoType||'image/jpeg'})):'';

let worker,rec,photo=null,qc=null,summary=null,grounding=null,asrMs=null,tick;

['key','gmodel','asrModel'].forEach(k=>{const e=$(k),v=localStorage.getItem(k);if(v)e.value=v;e.onchange=()=>{localStorage.setItem(k,e.value);if(k==='asrModel')load()}});
$('openSettings').onclick=()=>$('settings').showModal();
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>show(b.dataset.v));
function show(v){document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('on',b.dataset.v===v));$('view-capture').hidden=v!=='capture';$('view-log').hidden=v!=='log';if(v==='log')render()}
const clock=()=>$('now').textContent=new Date().toLocaleString([], {weekday:'short',hour:'numeric',minute:'2-digit'});clock();setInterval(clock,30000);

function load(){worker?.terminate();$('rec').disabled=true;status('Preparing on-device speech model…');
worker=new Worker('asr-worker.js',{type:'module'});
worker.onerror=e=>status('Speech model failed to load. Check connection and reopen.');
worker.onmessage=({data:m})=>{const pg=document.querySelector('.progress');
if(m.type==='ready'){pg.hidden=true;$('rec').disabled=false;status('Tap to record')}
else if(m.type==='progress'){pg.hidden=false;$('prog').style.width=m.pct+'%';status(`Downloading speech model · ${m.pct}%`)}
else if(m.type==='result')onText(m.text,m.ms);else{$('rec').disabled=false;status('Ready');fail('Transcription',m.msg)}};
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
const pairs=o=>Object.entries(o).filter(([,v])=>v&&v.length).map(([k,v])=>[k.replace('_',' '),[].concat(v).join('; ')]);
const fmt=o=>pairs(o).map(([k,v])=>`${k}: ${v}`).join('\n');
async function summarize(){const k=$('key').value;if(!k)return toast('Add a Gemini API key in Settings to use Summary',true);status('Summarizing…');
try{const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${$('gmodel').value}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':k},
body:JSON.stringify({contents:[{parts:[{text:PROMPT+$('text').value}]}],generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:SCHEMA}})});
if(!r.ok)throw Error(`${r.status} ${(await r.text()).slice(0,100)}`);
summary=JSON.parse((await r.json()).candidates[0].content.parts[0].text);grounding=ground(summary,$('text').value);
$('sumList').replaceChildren(...pairs(summary).flatMap(([k,v])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;return[dt,dd]}));
const g=$('groundChip');g.textContent=`Grounding ${grounding}%`;g.className='chip '+(grounding<80?'warn':'ok');$('summary').hidden=false;status('Tap to record')}
catch(e){status('Tap to record');fail('Summary (transcript kept)',e)}}

$('photo').onchange=async e=>{const f=e.target.files[0];if(!f)return;
try{qc=await checkPhoto(f);const b=await compress(f);photo={buf:await b.arrayBuffer(),type:b.type};
$('preview').src=URL.createObjectURL(b);$('shot').hidden=false;$('drop').hidden=true;
const c=$('qcChip');c.hidden=false;c.className='chip '+(qc.ok?'ok':'warn');c.textContent=qc.ok?'Quality OK':'Check photo';
$('qcText').textContent=qc.ok?`Sharpness ${qc.sharp} · brightness ${qc.bright}`:`${qc.issues.join(', ')}. Retake recommended, or save anyway.`}
catch(err){fail('Photo',err)}};

const upd=()=>$('save').disabled=!$('text').value.trim();$('text').oninput=upd;
$('save').onclick=async()=>{const b=$('save');b.disabled=true;
try{await put({id:uuid(),ts:new Date().toISOString(),mode:mode(),text:$('text').value.trim(),summary,grounding,photo:photo?.buf||null,photoType:photo?.type||null,qc,asr:$('asrModel').value,asrMs,synced:false});
$('text').value='';$('photo').value='';$('shot').hidden=true;$('drop').hidden=false;$('qcChip').hidden=true;$('asrChip').hidden=true;$('qcText').textContent='';$('timer').textContent='0:00';
photo=qc=asrMs=null;clearSum();toast('Entry saved');render()}
catch(e){fail('Save',e)}finally{upd()}};

async function render(){try{const es=(await all()).sort((a,b)=>b.ts.localeCompare(a.ts));$('count').textContent=es.length?`(${es.length})`:'';$('empty').hidden=!!es.length;
$('list').replaceChildren(...es.map(e=>{const li=document.createElement('li');li.className='entry';
li.innerHTML=`<div class="meta"><b></b><span class="chip"></span>${e.qc&&!e.qc.ok?'<span class="chip warn">Photo check</span>':''}</div><p></p>${e.photo?'<img alt="Work photo">':''}<button class="del"><svg><use href="#i-trash"/></svg>Delete</button>`;
li.querySelector('b').textContent=new Date(e.ts).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
li.querySelector('.chip').textContent=e.summary?'Summary':'Word-for-word';
if(e.summary){const dl=document.createElement('dl');pairs(e.summary).forEach(([k,v])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd)});li.querySelector('p').replaceWith(dl)}else li.querySelector('p').textContent=e.text;
if(e.photo)li.querySelector('img').src=imgURL(e);
li.querySelector('.del').onclick=async()=>{if(confirm('Delete this entry?')){await del(e.id);render()}};return li}))}
catch(e){fail('Loading entries',e)}}

$('csv').onclick=async()=>{const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
const rows=[['timestamp','mode','transcript','summary','grounding_pct','photo','photo_ok','photo_issues','asr_model','asr_ms'],...(await all()).map(e=>[e.ts,e.mode,e.text,e.summary?fmt(e.summary):'',e.grounding??'',e.photo?'yes':'no',e.qc?.ok??'',e.qc?.issues?.join('; ')??'',e.asr,e.asrMs??''])];
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));a.download=`chad-move-${new Date().toISOString().slice(0,10)}.csv`;a.click()};
$('pdf').onclick=()=>{show('log');setTimeout(print,300)};

if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
load();render();
