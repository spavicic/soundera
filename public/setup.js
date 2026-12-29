// The "which songs" part of the create-room form: game type, criteria, matching count and rounds.
import {MIN_SONGS,presets,noFilter,matching,counts,has,regions,genres,songKey,pickSongs,addPlayed} from './filters.js';
const roundOptions=[5,8,12,20],storageKey='soundera-played';
let preset='all',filter=noFilter(),open=false,wanted=8;
const readPlayed=()=>{try{const v=JSON.parse(localStorage.getItem(storageKey));return Array.isArray(v)?v:[]}catch{return []}};
const writePlayed=v=>{try{localStorage.setItem(storageKey,JSON.stringify(v))}catch{}};
export const remember=songs=>writePlayed(addPlayed(readPlayed(),songs));
export function reset(){preset='all';filter=noFilter()}
const roundsFor=n=>roundOptions.filter(r=>r<=Math.min(wanted,n)).at(-1)??roundOptions[0];
export function choose(deck){
 const songs=matching(deck,filter),rounds=roundsFor(songs.length);
 if(songs.length<MIN_SONGS)throw Error('Premalo pjesama za ove kriterije.');
 return {rounds,songs:pickSongs(songs,rounds,readPlayed())};
}
const option=(value,text,selected,disabled=false)=>'<option value="'+value+'"'+(selected?' selected':'')+(disabled?' disabled':'')+'>'+text+'</option>';
function chips(deck,name,labels,title){
 if(!has(deck,name))return '';
 const all=counts(deck,noFilter(),name),now=counts(deck,filter,name);
 return '<fieldset class="chips"><legend class="label">'+title+'</legend>'+Object.keys(labels).filter(k=>all[k]).map(k=>{
  const on=filter[name].includes(k);
  return '<button type="button" class="chip" data-key="'+name+'-'+k+'" data-facet="'+name+'" data-value="'+k+'" aria-pressed="'+on+'"'+(!on&&!now[k]?' disabled':'')+'>'+labels[k]+' <span class="muted">'+(now[k]??0)+'</span></button>';
 }).join('')+'</fieldset>';
}
function html(deck){
 const songs=matching(deck,filter),n=songs.length,rounds=roundsFor(n),played=new Set(readPlayed()),fresh=songs.filter(t=>!played.has(songKey(t))).length;
 const years=deck.map(t=>t.year),min=Math.min(...years),max=Math.max(...years),list=Array.from({length:max-min+1},(_,i)=>min+i);
 const from=Math.max(min,Math.min(max,filter.from??min)),to=Math.max(min,Math.min(max,filter.to??max));
 return '<div><label for="preset" class="label">Tip igre</label><select id="preset" data-key="preset">'
  +presets.map(p=>[p,matching(deck,p.filter).length]).filter(([p,c])=>p.id==='all'||c>=MIN_SONGS).map(([p,c])=>option(p.id,p.name+' ('+c+')',preset===p.id)).join('')
  +(preset==='custom'?option('custom','Vlastiti izbor ('+n+')',true):'')+'</select></div>'
  +'<details id="criteria" class="details"'+(open?' open':'')+'><summary>Prilagodi godine, regiju i žanr</summary>'
  +'<div class="form-row"><div><label for="from" class="label">Od godine</label><select id="from" data-key="from">'+list.map(y=>option(y,y,y===from)).join('')+'</select></div>'
  +'<div><label for="to" class="label">Do godine</label><select id="to" data-key="to">'+list.map(y=>option(y,y,y===to)).join('')+'</select></div></div>'
  +chips(deck,'regions',regions,'Regija izvođača')+chips(deck,'genres',genres,'Žanr')
  +'<p class="small muted">Možeš odabrati više njih. Bez odabira vrijede svi.</p></details>'
  +'<p id="match" class="small'+(n<MIN_SONGS?' error':' muted')+'" role="status">Pjesama: <strong>'+n+'</strong> · još neodigranih: <strong>'+fresh+'</strong>'
  +(n<MIN_SONGS?'<br>Za igru treba barem '+MIN_SONGS+'. Proširi kriterije.':fresh<rounds?'<br>Neke će se pjesme ponoviti.':'')
  +(fresh<n?' <button type="button" class="linkish" data-key="forget" id="forget">Zaboravi odigrane</button>':'')+'</p>'
  +'<div><label for="rounds" class="label">Broj rundi</label><select id="rounds" data-key="rounds">'+roundOptions.map(r=>option(r,r+' rundi',r===rounds,r>n)).join('')+'</select></div>';
}
export function mount(root,deck,submit){
 const draw=()=>{
  const focus=root.contains(document.activeElement)?document.activeElement.dataset.key:null;
  open=root.querySelector('#criteria')?.open??open;
  root.innerHTML=html(deck);submit.disabled=matching(deck,filter).length<MIN_SONGS;
  if(focus)root.querySelector('[data-key="'+focus+'"]')?.focus({preventScroll:true});
 };
 root.addEventListener('change',({target:t})=>{
  if(t.id==='preset'){preset=t.value;filter=structuredClone(presets.find(p=>p.id===t.value)?.filter??filter)}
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
  else if(target.closest('#forget')){writePlayed([]);draw()}
 });
 root.addEventListener('toggle',e=>{if(e.target.id==='criteria')open=e.target.open},true);
 draw();
}
