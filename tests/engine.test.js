import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newRoom,apply,view,points} from '../public/engine.js';
const deck=Array.from({length:5},(_,i)=>({title:'Song '+i,artist:'Artist',year:1980+i}));
test('scoring tiers',()=>{assert.deepEqual([0,1,2,3,4,5,6,10,11].map(n=>points(1980+n,1980)),[100,80,60,60,40,40,20,20,0])});
test('multiplayer flow with hidden guesses and authoritative scoring',()=>{
 let r=newRoom('123456','host','Host','clue',3,deck);
 r=apply(r,'other','join',{name:'Other'});
 assert.equal(view(r,'other').players.length,2);
 assert.throws(()=>apply(r,'other','start'));
 r=apply(r,'host','start');
 assert.equal(view(r,'host').track.year,undefined);
 assert.throws(()=>apply(r,'late','join',{name:'Late'}));
 for(let i=0;i<3;i++){
  const year=r.deck[i].year;
  r=apply(r,'host','guess',{year,round:i});
  assert.equal(view(r,'other').players[0].guess,null);
  assert.equal(view(r,'other').players[0].submitted,true);
  assert.throws(()=>apply(r,'host','guess',{year,round:i}));
  assert.throws(()=>apply(r,'other','guess',{year,round:i+1}));
  r=apply(r,'other','guess',{year:year+4,round:i});
  r=apply(r,'host','reveal');
  assert.equal(view(r,'other').track.year,year);
  assert.equal(view(r,'other').players[0].score,100*(i+1));
  assert.equal(view(r,'other').players[1].score,40*(i+1));
  assert.equal(view(r,'other').timeline.length,i+1);
  r=apply(r,'host','next');
 }
 assert.equal(view(r,'other').phase,'finished');
 assert.ok(!JSON.stringify(view(r,'other')).includes('"deck"'));
 assert.throws(()=>view(r,'outsider'));
});
test('DJ knows title but not year; guesses reserved for others',()=>{
 let r=newRoom('123456','host','DJ','dj',3,deck);
 assert.throws(()=>apply(r,'host','start'));
 r=apply(r,'other','join',{name:'Other'});r=apply(r,'host','start');
 assert.equal(view(r,'other').track,null);
 assert.equal(view(r,'host').track.year,undefined);
 assert.throws(()=>apply(r,'host','guess',{year:1980,round:0}));
});
