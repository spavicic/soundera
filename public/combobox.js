// An accessible text field with a list filtered by what is typed. Any text may be entered,
// because the host's own list can contain artists this device does not know.
import {normArtist} from './engine.js';
const LIMIT=40;
// key ignores a leading "The"; full keeps it, so that typing "the" finds The Beatles too.
let prepared={from:null,items:[]};
const prepare=names=>{if(prepared.from!==names)prepared={from:names,items:names.map(name=>({name,key:normArtist(name),full:normArtist('-'+name)}))};return prepared.items};
export function filterNames(names,text){
 const q=text.trim()?normArtist(text):'',items=prepare(names);
 if(!q)return {shown:names.slice(0,LIMIT),total:names.length};
 const words=text.trim().split(/\s+/).map(normArtist);
 const first=[],rest=[];for(const i of items)if(i.key.startsWith(q))first.push(i.name);else if(i.full.includes(q)||words.every(w=>i.full.includes(w)))rest.push(i.name);
 const all=[...first,...rest];return {shown:all.slice(0,LIMIT),total:all.length};
}
export function combobox(input,list,names,onChange){
 let shown=[],active=-1;
 const close=()=>{list.hidden=true;active=-1;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')};
 const mark=i=>{
  active=i;[...list.querySelectorAll('[role=option]')].forEach((o,n)=>{o.setAttribute('aria-selected',n===i);if(n===i)o.scrollIntoView({block:'nearest'})});
  if(i>=0)input.setAttribute('aria-activedescendant','artist-'+i);else input.removeAttribute('aria-activedescendant');
 };
 const open=()=>{
  const {shown:found,total}=filterNames(names(),input.value);shown=found;active=-1;list.textContent='';
  const line=(text,cls)=>{const d=document.createElement('div');d.className=cls;d.textContent=text;list.append(d);return d};
  shown.forEach((name,i)=>{const o=line(name,'option');o.id='artist-'+i;o.setAttribute('role','option');o.setAttribute('aria-selected','false')});
  if(!total)line('Nema na popisu. Vrijedit će kako je upisano.','option-note');
  else if(total>shown.length)line('… još '+(total-shown.length)+'. Nastavi pisati.','option-note');
  list.hidden=false;list.scrollTop=0;input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant');
 };
 const pick=i=>{input.value=shown[i];onChange(input.value);close()};
 input.addEventListener('focus',open);
 input.addEventListener('click',()=>{if(list.hidden)open()});
 input.addEventListener('input',()=>{onChange(input.value);open()});
 input.addEventListener('blur',close);
 input.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden)open();if(shown.length)mark(e.key==='ArrowDown'?(active+1)%shown.length:(active<=0?shown.length:active)-1)}
  else if(e.key==='Enter'&&!list.hidden){e.preventDefault();if(active>=0)pick(active);else if(shown.length===1)pick(0);else close()}
  else if(e.key==='Escape')close();
 });
 // Keep the focus in the field, so that a tap on an option is not lost to blur.
 list.addEventListener('mousedown',e=>e.preventDefault());
 list.addEventListener('click',e=>{const o=e.target.closest('[role=option]');if(o){pick(Number(o.id.slice(7)));input.blur()}});
}
