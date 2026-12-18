import {CFG} from './config.js';
export const sb=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit'}});
const ok=({data,error})=>{if(error)throw error;return data};
export const session=async()=>ok(await sb.auth.getSession()).session;
export const sendCode=email=>sb.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});
export const verify=(email,token)=>sb.auth.verifyOtp({email,token,type:'email'});
export const signOut=()=>sb.auth.signOut();
export const getProfile=async id=>ok(await sb.from('profiles').select('*,orgs(name,logo_path)').eq('id',id).maybeSingle());
export const createProfile=async p=>ok(await sb.from('profiles').insert(p));
export async function push(e){let photo_path=null;
if(e.photo){photo_path=`${e.uid}/${e.id}.jpg`;const {error}=await sb.storage.from('photos').upload(photo_path,new Blob([e.photo],{type:'image/jpeg'}),{contentType:'image/jpeg',upsert:false});
if(error&&!/exist|duplicate/i.test(error.message||'')&&String(error.statusCode)!=='409')throw error}
ok(await sb.from('entries').upsert({id:e.id,user_id:e.uid,created_at:e.ts,project_no:e.project_no,task_category:e.task_category,site:e.site,mode:e.mode,transcript:e.text,summary:e.summary,grounding:e.grounding,photo_path,photo_ok:e.qc?.ok??null,photo_issues:e.qc?.issues??null,asr_model:e.asr,asr_ms:e.asrMs},{onConflict:'id',ignoreDuplicates:true}))}
export const fetchEntries=async()=>ok(await sb.from('entries').select('*,profiles(full_name,role)').order('created_at',{ascending:false}).limit(1000));
export async function photoUrls(paths){if(!paths.length)return{};const d=ok(await sb.storage.from('photos').createSignedUrls(paths,3600));return Object.fromEntries(d.filter(x=>x.signedUrl).map(x=>[x.path,x.signedUrl]))}
export const logoUrl=async p=>ok(await sb.storage.from('branding').createSignedUrl(p,3600)).signedUrl;
export async function remove(row){if(row.photo_path)await sb.storage.from('photos').remove([row.photo_path]);ok(await sb.from('entries').delete().eq('id',row.id))}
export async function summarize(transcript){const {data,error}=await sb.functions.invoke('summarize',{body:{transcript}});
if(error){let m=error.message;try{m=(await error.context.json()).error||m}catch{}throw Error(m)}return data.summary}
