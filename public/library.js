// The song database. It starts from the last saved copy (or the built-in songs), and refreshes in the
// background. A refresh never touches a room: its songs were copied to the room when it was created,
// and the videos the host needs are saved with the game.
import {catalog} from './catalog.js';
import {youtubeId as builtIn} from './youtube.js';
export const FIELDS=['title','artist','year','country','genre','language','level','youtube','contest','spoiler','links','wikidata'];
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=120;
export const validSong=t=>text(t.title)&&text(t.artist)&&Number.isInteger(t.year)&&t.year>=1900&&t.year<=2100
 &&/^[A-Z]{2}$/.test(t.country??'')&&text(t.genre)&&[1,2,3].includes(t.level)&&/^[\w-]{11}$/.test(t.youtube??'');
export function parse(data){
 if(data?.format!==1||!Array.isArray(data.songs)||Number.isNaN(Date.parse(data.updated)))throw Error('Neispravna baza pjesama.');
 const songs=data.songs.map(row=>Object.fromEntries(FIELDS.map((f,i)=>[f,row[i]]))).filter(validSong);
 if(songs.length<catalog.length)throw Error('Baza pjesama je nepotpuna.');
 return {updated:data.updated,songs};
}
const storageKey='soundera-library',gameKey='soundera-videos',songKey=t=>t.title+' – '+t.artist;
const store=globalThis.localStorage,read=k=>{try{return JSON.parse(store.getItem(k))}catch{return null}},write=(k,v)=>{try{store.setItem(k,JSON.stringify(v))}catch{}};
let current={updated:null,songs:catalog.map(t=>({...t,level:1,youtube:builtIn(t)}))},videos=new Map(),busy=null;
const use=lib=>{current=lib;videos=new Map(lib.songs.map(t=>[songKey(t),t.youtube]))};
use(current);
try{const saved=read(storageKey);if(saved)use(parse(saved))}catch{}
export const songs=()=>current.songs;
let names=null,namesOf=null;
// Every artist in the database, for guessing.
export function artists(){
 if(namesOf!==current){namesOf=current;names=[...new Set(current.songs.map(t=>t.artist))].sort((a,b)=>a.localeCompare(b,'hr'))}
 return names;
}
export const updated=()=>current.updated;
// Resolves to true when newer songs arrived.
export const refresh=()=>busy??=(async()=>{
 try{
  const res=await fetch('./catalog.json',{cache:'no-cache',signal:AbortSignal.timeout?.(20000)});
  if(!res.ok)return false;
  const data=await res.json(),next=parse(data);
  if(next.updated===current.updated)return false;
  write(storageKey,data);use(next);return true;
 }catch{return false}finally{busy=null}
})();
// The videos of the room this device hosts, fixed at the moment of creation. Songs from the player's own
// list may have no video, so the database is asked for it.
export const saveGame=(code,chosen)=>write(gameKey,{code,videos:Object.fromEntries(chosen.map(t=>[songKey(t),t.youtube??videos.get(songKey(t))]).filter(([,id])=>id))});
export function videoFor(track,code){
 const game=read(gameKey);
 if(game?.code===code)return game.videos[songKey(track)]??null;
 return videos.get(songKey(track))??null;
}
