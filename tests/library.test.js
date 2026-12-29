import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {catalog} from '../public/catalog.js';
import {youtubeId} from '../public/youtube.js';
import {MIN_SONGS,presets,facets,noFilter,cleanFilter,matching,counts,songKey} from '../public/filters.js';

const store=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}});
let n=0;const open=()=>import('../public/library.js?'+n++); // Like opening the app again.
const text=await readFile(new URL('../public/catalog.json',import.meta.url),'utf8'),data=JSON.parse(text);
const serve=body=>{globalThis.fetch=async()=>({ok:true,json:async()=>structuredClone(body)})};
const {parse,FIELDS}=await open(),{songs}=parse(data);

test('the database is valid, without duplicates, and keeps the hand-picked songs',()=>{
 assert.equal(songs.length,data.songs.length,'some rows are invalid');
 assert.equal(new Set(songs.map(songKey)).size,songs.length,'repeated song');
 assert.equal(new Set(songs.map(t=>t.youtube)).size,songs.length,'repeated video');
 const keys=new Map(songs.map(t=>[songKey(t),t]));
 const kept=catalog.filter(t=>keys.get(songKey(t))?.year===t.year);
 assert.ok(kept.length>=catalog.length-5,'hand-picked songs are missing');
});
test('every song has a region, genre and level, and every ready-made game type is playable',()=>{
 for(const k of ['regions','genres','levels'])assert.equal(Object.values(counts(songs,noFilter(),k)).reduce((a,b)=>a+b,0),songs.length,k);
 for(const p of presets.filter(p=>p.id!=='exyu'))assert.ok(matching(songs,p.filter).length>=20,p.id);
 assert.ok(matching(songs,presets.find(p=>p.id==='exyu').filter).length>=MIN_SONGS);
});
test('a saved game type cannot bring unknown criteria',()=>{
 assert.deepEqual(cleanFilter({from:1980,to:'x',genres:['rock','<b>'],regions:'uk',evil:['1']}),{...noFilter(),from:1980,genres:['rock']});
 assert.deepEqual(cleanFilter(null),noFilter());
 assert.deepEqual(Object.keys(noFilter()).slice(2),Object.keys(facets));
});
test('refresh brings newer songs, survives reopening, and ignores a broken or missing file',async()=>{
 store.clear();let lib=await open();
 assert.equal(lib.songs().length,catalog.length);assert.equal(lib.updated(),null);
 serve(data);assert.equal(await lib.refresh(),true);assert.equal(lib.songs().length,songs.length);
 assert.equal(await lib.refresh(),false,'the same version is not news');
 lib=await open();assert.equal(lib.songs().length,songs.length,'saved on the device');
 for(const bad of [{},{format:2,updated:data.updated,songs:data.songs},{...data,updated:'2099-01-01T00:00:00Z',songs:data.songs.slice(0,3)}]){serve(bad);assert.equal(await lib.refresh(),false)}
 globalThis.fetch=async()=>{throw Error('offline')};assert.equal(await lib.refresh(),false);
 assert.equal(lib.songs().length,songs.length);
 store.set('soundera-library','{"broken');lib=await open();assert.equal(lib.songs().length,catalog.length);
});
test('a refresh does not change the game in progress, even after reopening the app',async()=>{
 store.clear();let lib=await open();
 const game=catalog.slice(0,5).map(t=>({...t,youtube:youtubeId(t)})),video=FIELDS.indexOf('youtube');
 lib.saveGame('123456',game);
 // The new version replaces every video and drops the songs of this game.
 const gone=new Set(game.map(songKey));
 serve({...data,updated:'2099-01-01T00:00:00Z',songs:data.songs.filter(r=>!gone.has(r[0]+' – '+r[1])).map((r,i)=>r.with(video,String(i).padStart(11,'x')))});
 assert.equal(await lib.refresh(),true);
 for(let again=0;again<2;again++){
  for(const t of game)assert.equal(lib.videoFor({title:t.title,artist:t.artist},'123456'),t.youtube);
  assert.equal(lib.videoFor(game[0],'999999'),null,'another room uses the new database');
  lib=await open();
 }
});
test('songs from an own list use the video from the database when they have none',async()=>{
 store.clear();const lib=await open(),{title,artist,year}=catalog[0],own={title:'Moja',artist:'Pjesma',year:2000};
 lib.saveGame('123456',[{title,artist,year},own]);
 assert.equal(lib.videoFor({title,artist},'123456'),youtubeId(catalog[0]));
 assert.equal(lib.videoFor(own,'123456'),null);
});
