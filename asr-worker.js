import {pipeline,env} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';
env.allowLocalModels=false;
let asr;
self.onmessage=async({data:m})=>{try{
if(m.type==='load'){asr=await pipeline('automatic-speech-recognition',m.model,{dtype:'q8',device:'wasm',progress_callback:p=>p.status==='progress'&&postMessage({type:'progress',pct:Math.round(p.progress)})});postMessage({type:'ready'})}
else if(m.type==='asr'){const t=performance.now();const r=await asr(m.audio,{chunk_length_s:30,stride_length_s:5});postMessage({type:'result',text:r.text,ms:performance.now()-t})}
}catch(e){postMessage({type:'error',msg:String(e.message||e)})}};
