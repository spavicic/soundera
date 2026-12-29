// Compares the running version with the published one and offers a one-tap update.
// Never reloads by itself: a player may be typing, or the DJ may be playing a song.
import {version} from './version.js';
let checking=false,lastCheck=0,dismissed=null;
const footer=document.querySelector('footer'),bar=document.createElement('div'),info=document.createElement('div');
bar.id='update';bar.setAttribute('role','status');bar.hidden=true;
bar.innerHTML='<span>Dostupna je nova verzija igre. Igra se nastavlja gdje je stala.</span><span class="update-actions"><button type="button" class="btn" data-update="now">Ažuriraj</button><button type="button" class="btn ghost" data-update="later">Kasnije</button></span>';
info.innerHTML='<span id="version">Verzija '+version+'</span> · <button type="button" class="linkish" data-update="check">Provjeri ažuriranje</button> <span id="update-result" role="status"></span>';
document.body.append(bar);footer?.append(info);

async function published(){
 // The service worker ignores ?check, so this answer never ends up in the offline copy.
 const res=await fetch('./version.js?check='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout?.(8000)});
 const found=res.ok&&/version = "([^"]+)"/.exec(await res.text())?.[1];
 if(!found)throw Error('Verzija nije dostupna.');
 return found;
}
export async function check(manual=false){
 if(checking||(!manual&&Date.now()-lastCheck<60000))return;
 checking=true;lastCheck=Date.now();
 const result=info.querySelector('#update-result');if(manual)result.textContent='Provjeravam…';
 try{
  const latest=await published(),isNew=latest!==version;
  if(manual)dismissed=null;
  bar.hidden=!isNew||dismissed===latest;bar.dataset.version=latest;
  if(manual)result.textContent=isNew?'':'Imaš najnoviju verziju.';
 }catch{if(manual)result.textContent='Provjera nije uspjela. Provjeri internetsku vezu.'}
 finally{checking=false}
}
async function update(button){
 button.disabled=true;button.textContent='Ažuriram…';
 // Refresh every file in the browser cache first, so old and new files are never mixed.
 const urls=new Set([location.href,...performance.getEntriesByType('resource').map(e=>e.name)].map(u=>u.split('#')[0]).filter(u=>u.startsWith(location.origin)&&!u.includes('?check=')));
 try{
  const all=await Promise.all([...urls].map(u=>fetch(u,{cache:'reload'})));
  if(!all.every(r=>r.ok))throw Error();
  location.reload();
 }catch{button.disabled=false;button.textContent='Pokušaj ponovno'}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-update]');if(!b)return;
 if(b.dataset.update==='check')check(true);
 else if(b.dataset.update==='later'){dismissed=bar.dataset.version;bar.hidden=true}
 else update(b);
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
setInterval(()=>{if(!document.hidden)check()},15*60000);
check();
