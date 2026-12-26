import {newRoom,apply,view} from './engine.js';
const c=window.SOUNDERA_CONFIG||{};
export const online=!!(c.url&&c.key);
const storageKey=code=>'soundera-room-'+code;
const load=code=>{const s=localStorage.getItem(storageKey(code));if(!s)throw Error("Soba ne postoji.");return JSON.parse(s)};
const save=r=>localStorage.setItem(storageKey(r.code),JSON.stringify(r));
export const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,'0')).join('');
async function rpc(fn,params){
 let res;
 // e.transient separates "try again" problems from a definitive answer by the server (HTTP 400).
 try{res=await fetch(c.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json',apikey:c.key,...(c.key.startsWith('eyJ')?{Authorization:'Bearer '+c.key}:{})},body:JSON.stringify(params),cache:'no-store',signal:AbortSignal.timeout?.(10000)})}
 catch{throw Object.assign(Error('Veza sa serverom nije uspjela.'),{transient:true})}
 const out=await res.json().catch(()=>null);
 if(!res.ok||!out)throw Object.assign(Error(out?.message||'Veza sa serverom nije uspjela.'),{transient:res.status!==400});
 return out;
}
export async function create(token,name,mode,rounds,deck){
 if(online)return rpc('era_create',{p_token:token,p_name:name,p_mode:mode,p_rounds:rounds,p_deck:deck});
 let code;do{code=String(100000+Math.floor(Math.random()*900000))}while(localStorage.getItem(storageKey(code)));
 let r=newRoom(code,token,name,mode,rounds,deck);save(r);return view(r,token);
}
export async function join(code,token,name){if(online)return rpc('era_action',{p_code:code,p_token:token,p_action:'join',p_payload:{name}});let r=apply(load(code),token,'join',{name});save(r);return view(r,token)}
export async function state(code,token){if(online)return rpc('era_state',{p_code:code,p_token:token});return view(load(code),token)}
export async function action(code,token,act,payload={}){if(online)return rpc('era_action',{p_code:code,p_token:token,p_action:act,p_payload:payload});let r=apply(load(code),token,act,payload);save(r);return view(r,token)}
