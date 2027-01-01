// Runs supabase/schema.sql in an in-process PostgreSQL and checks it against the local engine.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {newRoom,apply,view,normArtist,score} from '../public/engine.js';

const deck=Array.from({length:8},(_,i)=>({title:'Song '+i,artist:'Artist '+i,year:1980+i}));
const token=c=>c.repeat(48);
const host=token('a'),other=token('b'),late=token('c');
let db;
const call=async(fn,params)=>{
 const keys=Object.keys(params);
 const {rows}=await db.query(`select public.${fn}(${keys.map((k,i)=>`${k}=>$${i+1}`).join(',')}) as r`,Object.values(params));
 return rows[0].r;
};
const create=(mode='clue',rounds=3,d=deck)=>call('era_create',{p_token:host,p_name:' Host ',p_mode:mode,p_rounds:rounds,p_deck:JSON.stringify(d)});
const act=(code,tok,action,payload={})=>call('era_action',{p_code:code,p_token:tok,p_action:action,p_payload:JSON.stringify(payload)});
const state=(code,tok)=>call('era_state',{p_code:code,p_token:tok});

before(async()=>{
 db=new PGlite();
 await db.exec('create role anon; create role authenticated;');
 const sql=await readFile(new URL('../supabase/schema.sql',import.meta.url),'utf8');
 await db.exec(sql);
 await db.exec(sql); // The file promises to be safe to re-run.
 await db.exec('set role anon'); // Everything below runs with the browser's privileges.
});
after(()=>db?.close());

test('anon cannot reach private tables or helpers',async()=>{
 await assert.rejects(db.query('select * from soundera_private.rooms'),/permission denied/);
 await assert.rejects(db.query("select soundera_private.score(1,1)"),/permission denied/);
});

for(const mode of ['clue','dj'])test(`SQL and local engine return identical views (${mode})`,async()=>{
 const created=await create(mode),code=created.code;
 assert.match(code,/^\d{6}$/);
 let local=newRoom(code,host,'Host',mode,3,deck);
 const same=async()=>{for(const t of [host,other])assert.deepEqual(await state(code,t),JSON.parse(JSON.stringify(view(local,t))))};
 const both=async(tok,action,payload)=>{await act(code,tok,action,payload);local=apply(local,tok,action,payload)};
 await both(other,'join',{name:'Other'});
 await same();
 // Shuffles differ, so adopt the server's private song order.
 await db.exec('reset role');
 local.deck=(await db.query('select state from soundera_private.rooms where code=$1',[code])).rows[0].state.deck;
 await db.exec('set role anon');
 await assert.rejects(act(code,other,'start'),/voditelj/);
 await both(host,'start');
 await assert.rejects(act(code,late,'join',{name:'Late'}),/započela/);
 for(let round=0;round<3;round++){
  await same();
  await both(host,'play',{round});await same();
  if(mode==='clue')await both(host,'guess',{year:local.deck[round].year,artist:local.deck[round].artist.toUpperCase(),round});
  else await assert.rejects(act(code,host,'guess',{year:1980,round}),/nije dostupno/);
  await assert.rejects(act(code,other,'guess',{year:1980,round:round+1}),/nije dostupno/);
  await assert.rejects(act(code,other,'guess',{year:1800,round}),/ispravnu godinu/);
  await same();
  await assert.rejects(act(code,other,'guess',{year:1980,round,artist:'x'.repeat(121)}),/izvođač/);
  await assert.rejects(act(code,other,'guess',{year:1980,round,artist:{a:1}}),/izvođač/);
  if(round!==1)await both(other,'guess',{year:local.deck[round].year+4,artist:round?'Krivi':' ',round});
  assert.equal((await state(code,host)).phase,round===1?'guess':'reveal','the last answer shows the results');
  await same();
  await both(host,'reveal');
  await same();
  await both(host,'next');
 }
 await same();
 assert.equal((await state(code,other)).phase,'finished');
 await assert.rejects(state(code,late),/Niste član/);
});

test('invalid input is rejected and rooms are capped at 12 players',async()=>{
 await assert.rejects(create('clue',5,deck.slice(0,4)),/veličina liste/);
 await assert.rejects(create('clue',3,[...deck.slice(0,3),{title:'x',artist:'y',year:'abcd'}]),/pjesma/);
 await assert.rejects(state('000000',host),/ne postoji/);
 const {code}=await create();
 for(let i=1;i<12;i++)await act(code,i.toString(16).padStart(48,'0'),'join',{name:'P'+i});
 await assert.rejects(act(code,other,'join',{name:'Too many'}),/puna/);
});

test('SQL and the local engine agree on artists and speed',async()=>{
 await db.exec('reset role');
 const names=['Đorđe Balašević','AC/DC','Guns N’ Roses','Beyoncé','Måneskin','!!!','The Beatles','The The','the','Mötley  Crüe','t.A.T.u.','Ana „Ane” B–C','[x]_`y`{z}~^\\'];
 for(const n of names)assert.equal((await db.query('select soundera_private.norm_artist($1) n',[n])).rows[0].n,normArtist(n));
 const track={year:1980,artist:'Đorđe Balašević'};
 for(const artist of ['Vesna Zmijanac & Dino Merlin','The Beatles','A feat. B'])for(const g of ['dino merlin','Vesna Zmijanac','Dino','beatles','a','b',artist]){
  const p={guess:1980,artist:g,seconds:9},t={year:1980,artist};
  assert.deepEqual((await db.query('select soundera_private.score_parts($1,$2) s',[JSON.stringify(p),JSON.stringify(t)])).rows[0].s,score(p,t),g+' / '+artist);
 }
 for(const seconds of [0,5,6,7,20,32,45,58,59,60,900])for(const [guess,artist] of [[1980,'dorde balasevic'],[1983,null],[1981,'Azra'],[1900,'ĐORĐE BALAŠEVIĆ'],[null,null]]){
  const p={guess,artist,seconds};
  assert.deepEqual((await db.query('select soundera_private.score_parts($1,$2) s',[JSON.stringify(p),JSON.stringify(track)])).rows[0].s,score(p,track),JSON.stringify(p));
 }
 await db.exec('set role anon');
});
test('a slow answer earns a smaller bonus, and a room from the previous version can be finished',async()=>{
 const {code}=await create('clue');await act(code,other,'join',{name:'Other'});await act(code,host,'start');await act(code,host,'play',{round:0});
 await db.exec('reset role');
 await db.query("update soundera_private.rooms set state=jsonb_set(state,'{started}',to_jsonb((state->>'started')::bigint-32000)) where code=$1",[code]);
 const year=(await db.query('select state from soundera_private.rooms where code=$1',[code])).rows[0].state.deck[0].year;
 await db.exec('set role anon');
 await act(code,other,'guess',{year,round:0});const shown=await act(code,host,'guess',{year:1900,round:0});
 assert.deepEqual(shown.players[1].parts,{year:100,artist:0,speed:25});assert.equal(shown.players[1].score,125);
 await act(code,host,'next');
 await db.exec('reset role');
 await db.query("update soundera_private.rooms set state=(state-'started')||jsonb_build_object('players',(select jsonb_agg(value-'artist'-'seconds') from jsonb_array_elements(state->'players'))) where code=$1",[code]);
 await db.exec('set role anon');
 await act(code,host,'guess',{year:1980,round:1});const end=await act(code,other,'guess',{year:1980,round:1});
 assert.equal(end.phase,'reveal');
});
