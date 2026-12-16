import {checkPhoto,compress} from './quality.js';
const $=id=>document.getElementById(id),status=t=>$('status').textContent=t,mode=()=>document.querySelector('[name=mode]:checked').value;
const dbp=new Promise((res,rej)=>{const r=indexedDB.open('chad',1);r.onupgradeneeded=()=>r.result.createObjectStore('e',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=async(m,f)=>{const d=await dbp;return new Promise((res,rej)=>{const q=f(d.transaction('e',m).objectStore('e'));q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})};
const put=e=>tx('readwrite',s=>s.put(e)),all=()=>tx('readonly',s=>s.getAll()),del=id=>tx('readwrite',s=>s.delete(id));
let worker,rec,photo=null,qc=null,summary=null,grounding=null;

['key','gmodel','asrModel'].forEach(k=>{const e=$(k),v=localStorage.getItem(k);if(v)e.value=v;e.onchange=()=>{localStorage.setItem(k,e.value);if(k==='asrModel')load()}});

function load(){worker?.terminate();$('rec').disabled=true;status('Loading speech model (first time only)…');
worker=new Worker('asr-worker.js',{type:'module'});
worker.onmessage=({data:m})=>{if(m.type==='ready'){$('rec').disabled=false;status('Ready. Tap to record.')}
else if(m.type==='progress')status(`Downloading speech model ${m.pct}%`);
else if(m.type==='result')onText(m.text,m.ms);else status('Error: '+m.msg)};
worker.onerror=e=>status('Speech model failed to load: '+(e.message||'check connection'));worker.postMessage({type:'load',model:$('asrModel').value})}

$('rec').onclick=async()=>{if(rec?.state==='recording')return rec.stop();
const s=await navigator.mediaDevices.getUserMedia({audio:true}),chunks=[];rec=new MediaRecorder(s);rec.ondataavailable=e=>chunks.push(e.data);
rec.onstop=async()=>{s.getTracks().forEach(t=>t.stop());$('rec').textContent='🎙 Tap to record';$('rec').disabled=true;status('Transcribing on device…');
const ac=new AudioContext({sampleRate:16000}),pcm=(await ac.decodeAudioData(await new Blob(chunks).arrayBuffer())).getChannelData(0);ac.close();
worker.postMessage({type:'asr',audio:pcm},[pcm.buffer])};
rec.start();$('rec').textContent='⏹ Tap to stop';status('Recording…')};

async function onText(t,ms){$('rec').disabled=false;$('text').value=t.trim();status(`Transcribed on device in ${(ms/1000).toFixed(1)}s`);clearSum();if(mode()==='summary')await summarize();upd()}
function clearSum(){summary=grounding=null;$('summary').hidden=true}
document.querySelectorAll('[name=mode]').forEach(r=>r.onchange=()=>mode()==='summary'&&$('text').value.trim()?summarize():clearSum());

const SCHEMA={type:'OBJECT',properties:{task:{type:'STRING'},asset_location:{type:'STRING'},actions:{type:'ARRAY',items:{type:'STRING'}},parts:{type:'ARRAY',items:{type:'STRING'}},duration:{type:'STRING'},follow_ups:{type:'ARRAY',items:{type:'STRING'}}},required:['task','actions']};
const PROMPT='Convert this field technician voice note into a timecard entry. Use ONLY facts stated in the note. Leave a field empty if not stated. Never guess.\n\nNote:\n';
const words=s=>(s.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(w=>w.length>2);
const ground=(o,t)=>{const T=new Set(words(t)),W=words(JSON.stringify(Object.values(o)));return W.length?Math.round(100*W.filter(w=>T.has(w)).length/W.length):100};
const fmt=o=>Object.entries(o).filter(([,v])=>v&&v.length).map(([k,v])=>`${k.replace('_',' ')}: ${[].concat(v).join('; ')}`).join('\n');
async function summarize(){const k=$('key').value;if(!k)return status('Add a Gemini API key in Settings to use Summary.');status('Summarizing…');
try{const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${$('gmodel').value}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':k},
body:JSON.stringify({contents:[{parts:[{text:PROMPT+$('text').value}]}],generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:SCHEMA}})});
if(!r.ok)throw Error(`${r.status} ${(await r.text()).slice(0,120)}`);
summary=JSON.parse((await r.json()).candidates[0].content.parts[0].text);grounding=ground(summary,$('text').value);
$('summary').textContent=`${fmt(summary)}\n\nGrounding: ${grounding}% of summary words come from the transcript${grounding<80?' ⚠️ review':''}`;$('summary').hidden=false;status('Summary ready. Review before saving.')}
catch(e){status('Summary failed (transcript kept): '+e.message)}}

$('photo').onchange=async e=>{const f=e.target.files[0];if(!f)return;qc=await checkPhoto(f);photo=await compress(f);
$('preview').src=URL.createObjectURL(photo);$('preview').hidden=false;
$('qc').textContent=qc.ok?`✅ Photo OK (sharpness ${qc.sharp}, brightness ${qc.bright})`:`⚠️ ${qc.issues.join(', ')}: retake recommended (you can still save)`;upd()};

const upd=()=>$('save').disabled=!$('text').value.trim();$('text').oninput=upd;
$('save').onclick=async()=>{await put({id:Date.now(),ts:new Date().toISOString(),mode:mode(),text:$('text').value.trim(),summary,grounding,photo,qc,asr:$('asrModel').value});
$('text').value='';$('photo').value='';$('preview').hidden=true;$('qc').textContent='';photo=qc=null;clearSum();upd();status('Saved. Tap to record.');render()};

async function render(){const es=(await all()).reverse();$('list').replaceChildren(...es.map(e=>{const li=document.createElement('li');
li.innerHTML=`<b>${new Date(e.ts).toLocaleString()}</b> · ${e.mode}${e.qc&&!e.qc.ok?' · ⚠️ photo':''}<p></p>${e.photo?'<img alt="work photo">':''}<button>Delete</button>`;
li.querySelector('p').textContent=e.summary?fmt(e.summary):e.text;if(e.photo)li.querySelector('img').src=URL.createObjectURL(e.photo);
li.querySelector('button').onclick=async()=>{if(confirm('Delete this entry?')){await del(e.id);render()}};return li}))}

$('csv').onclick=async()=>{const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
const rows=[['timestamp','mode','transcript','summary','grounding_pct','photo','photo_ok','photo_issues','asr_model'],...(await all()).map(e=>[e.ts,e.mode,e.text,e.summary?fmt(e.summary):'',e.grounding??'',e.photo?'yes':'no',e.qc?.ok??'',e.qc?.issues?.join('; ')??'',e.asr])];
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));a.download=`chad-move-${new Date().toISOString().slice(0,10)}.csv`;a.click()};
$('pdf').onclick=()=>print();

if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
load();render();
