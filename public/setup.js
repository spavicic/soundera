// The "which songs" part of the create-room form: game type, criteria, own game types and rounds.
import {MIN_SONGS,facets,presets,noFilter,cleanFilter,matching,counts,songKey,pickSongs,addPlayed} from './filters.js';
const roundOptions=[5,8,12,20],playedKey='soundera-played',typesKey='soundera-types';
let preset='all',filter=noFilter(),open=false,wanted=8,draft='',notice='';
const esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const readList=k=>{try{const v=JSON.parse(localStorage.getItem(k));return Array.isArray(v)?v:[]}catch{return []}};
const writeList=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
const ownTypes=()=>readList(typesKey).filter(t=>typeof t?.id==='string'&&/^own-[\w-]+$/.test(t.id)&&typeof t.name==='string').map(t=>({...t,filter:cleanFilter(t.filter)}));
const findType=id=>[...presets,...ownTypes()].find(p=>p.id===id);
export const remember=songs=>writeList(playedKey,addPlayed(readList(playedKey),songs));
export function reset(){preset='all';filter=noFilter()}
const roundsFor=n=>roundOptions.filter(r=>r<=Math.min(wanted,n)).at(-1)??roundOptions[0];
export function choose(deck){
 const songs=matching(deck,filter),rounds=roundsFor(songs.length);
 if(songs.length<MIN_SONGS)throw Error('Premalo pjesama za ove kriterije.');
 return {rounds,songs:pickSongs(songs,rounds,readList(playedKey))};
}
const option=(value,text,selected,disabled=false)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+(disabled?' disabled':'')+'>'+esc(text)+'</option>';
function chips(deck,name){
 const all=counts(deck,noFilter(),name),now=counts(deck,filter,name),{title,labels}=facets[name];
 if(!Object.keys(all).length)return '';
 return '<fieldset class="chips"><legend class="label">'+title+'</legend>'+Object.keys(labels).filter(k=>all[k]).map(k=>{
  const on=filter[name].includes(k);
  return '<button type="button" class="chip" data-key="'+name+'-'+k+'" data-facet="'+name+'" data-value="'+k+'" aria-pressed="'+on+'"'+(!on&&!now[k]?' disabled':'')+'>'+labels[k]+' <span class="muted">'+(now[k]??0)+'</span></button>';
 }).join('')+'</fieldset>';
}
function html(deck,updated){
 const songs=matching(deck,filter),n=songs.length,rounds=roundsFor(n),played=new Set(readList(playedKey)),fresh=songs.filter(t=>!played.has(songKey(t))).length;
 const years=deck.map(t=>t.year),min=Math.min(...years),max=Math.max(...years),list=Array.from({length:max-min+1},(_,i)=>min+i);
 const from=Math.max(min,Math.min(max,filter.from??min)),to=Math.max(min,Math.min(max,filter.to??max)),own=ownTypes();
 const typeOption=p=>{const c=matching(deck,p.filter).length;return c<MIN_SONGS&&!p.id.startsWith('own-')&&p.id!=='all'&&p.id!==preset?'':option(p.id,p.name+' ('+c+')',preset===p.id)};
 return '<div><label for="preset" class="label">Tip igre</label><select id="preset" data-key="preset">'
  +(preset==='custom'?option('custom','Vlastiti izbor ('+n+')',true):'')
  +(own.length?'<optgroup label="Moji tipovi igre">'+own.map(typeOption).join('')+'</optgroup>':'')
  +'<optgroup label="Gotovi tipovi igre">'+presets.map(typeOption).join('')+'</optgroup></select></div>'
  +'<details id="criteria" class="details"'+(open?' open':'')+'><summary>Prilagodi i spremi vlastiti tip igre</summary>'
  +'<div class="form-row"><div><label for="from" class="label">Od godine</label><select id="from" data-key="from">'+list.map(y=>option(y,y,y===from)).join('')+'</select></div>'
  +'<div><label for="to" class="label">Do godine</label><select id="to" data-key="to">'+list.map(y=>option(y,y,y===to)).join('')+'</select></div></div>'
  +Object.keys(facets).map(k=>chips(deck,k)).join('')
  +'<p class="small muted">Možeš odabrati više njih. Bez odabira vrijede svi.</p>'
  +(preset==='custom'?'<div class="save-type"><div><label for="type-name" class="label">Spremi kao vlastiti tip igre</label><input id="type-name" data-key="type-name" maxlength="30" placeholder="npr. Rock 80-ih" value="'+esc(draft)+'"></div><button type="button" class="btn secondary" id="save-type" data-key="save-type">Spremi</button></div>':'')
  +(preset.startsWith('own-')?'<button type="button" class="linkish" id="delete-type" data-key="delete-type">Obriši ovaj tip igre</button>':'')
  +'</details><p id="type-notice" class="small" role="status">'+esc(notice)+'</p>'
  +'<p id="match" class="small'+(n<MIN_SONGS?' error':' muted')+'" role="status">Pjesama: <strong>'+n+'</strong> · još neodigranih: <strong>'+fresh+'</strong>'
  +(n<MIN_SONGS?'<br>Za igru treba barem '+MIN_SONGS+'. Proširi kriterije.':fresh<rounds?'<br>Neke će se pjesme ponoviti.':'')
  +(fresh<n?' <button type="button" class="linkish" data-key="forget" id="forget">Zaboravi odigrane</button>':'')
  +(updated?'<br><span id="library-date">Baza osvježena '+new Date(updated).toLocaleDateString('hr-HR')+'</span>':'')+'</p>'
  +'<div><label for="rounds" class="label">Broj rundi</label><select id="rounds" data-key="rounds">'+roundOptions.map(r=>option(r,r+' rundi',r===rounds,r>n)).join('')+'</select></div>';
}
// getDeck returns {songs, updated}; the returned function redraws after the database was refreshed.
export function mount(root,getDeck,submit){
 const draw=()=>{
  const {songs,updated}=getDeck(),focus=root.contains(document.activeElement)?document.activeElement.dataset.key:null;
  open=root.querySelector('#criteria')?.open??open;
  root.innerHTML=html(songs,updated);notice='';submit.disabled=matching(songs,filter).length<MIN_SONGS;
  if(focus)root.querySelector('[data-key="'+focus+'"]')?.focus({preventScroll:true});
 };
 const save=()=>{
  const name=draft.trim(),own=ownTypes();
  if(!name){notice='Upiši naziv tipa igre.';draw();return}
  const same=own.find(t=>t.name.toLowerCase()===name.toLowerCase()),id=same?.id??'own-'+Date.now().toString(36);
  const ok=writeList(typesKey,[...own.filter(t=>t.id!==id),{id,name,filter}].slice(-50));
  if(ok){preset=id;draft='';notice='Tip igre „'+name+'” je spremljen na ovom uređaju.'}else notice='Spremanje nije uspjelo.';
  draw();
 };
 root.addEventListener('input',({target})=>{if(target.id==='type-name')draft=target.value});
 root.addEventListener('keydown',e=>{if(e.target.id==='type-name'&&e.key==='Enter'){e.preventDefault();save()}});
 root.addEventListener('change',({target:t})=>{
  if(t.id==='preset'){preset=t.value;filter=structuredClone(findType(t.value)?.filter??filter)}
  else if(t.id==='from'||t.id==='to'){
   preset='custom';filter[t.id]=Number(t.value);
   if(filter.from!==null&&filter.to!==null&&filter.from>filter.to)filter[t.id==='from'?'to':'from']=filter[t.id];
  }else if(t.id==='rounds')wanted=Number(t.value);
  else return;
  draw();
 });
 root.addEventListener('click',({target})=>{
  const chip=target.closest('[data-facet]');
  if(chip){const {facet,value}=chip.dataset,list=filter[facet];preset='custom';filter[facet]=list.includes(value)?list.filter(v=>v!==value):[...list,value];draw()}
  else if(target.closest('#save-type'))save();
  else if(target.closest('#delete-type')){const t=findType(preset);if(t&&confirm('Obrisati tip igre „'+t.name+'”?')){writeList(typesKey,ownTypes().filter(x=>x.id!==preset));preset='custom';notice='Tip igre je obrisan.';draw()}}
  else if(target.closest('#forget')){writeList(playedKey,[]);draw()}
 });
 root.addEventListener('toggle',e=>{if(e.target.id==='criteria')open=e.target.open},true);
 draw();
 return draw;
}
