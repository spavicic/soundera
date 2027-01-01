import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newRoom,apply,view,points,score,speedPercent,normArtist,sameArtist} from '../public/engine.js';
import {filterNames} from '../public/combobox.js';
const deck=Array.from({length:5},(_,i)=>({title:'Song '+i,artist:'Artist '+i,year:1980+i}));
test('scoring tiers',()=>{assert.deepEqual([0,1,2,3,4,5,6,10,11].map(n=>points(1980+n,1980)),[100,80,60,60,40,40,20,20,0])});
test('multiplayer flow with hidden guesses and authoritative scoring',()=>{
 let r=newRoom('123456','host','Host','clue',3,deck);
 r=apply(r,'other','join',{name:'Other'});
 assert.equal(view(r,'other').players.length,2);
 assert.throws(()=>apply(r,'other','start'));
 r=apply(r,'host','start');
 assert.equal(view(r,'host').track.year,undefined);
 assert.equal(view(r,'other').track,null,'the song is hidden from the players');
 assert.throws(()=>apply(r,'late','join',{name:'Late'}));
 for(let i=0;i<3;i++){
  const year=r.deck[i].year;
  r=apply(r,'host','guess',{year,artist:r.deck[i].artist,round:i});
  assert.equal(view(r,'other').players[0].guess,null);
  assert.equal(view(r,'other').players[0].artist,null);
  assert.equal(view(r,'other').players[0].submitted,true);
  assert.throws(()=>apply(r,'host','guess',{year,round:i}));
  assert.throws(()=>apply(r,'other','guess',{year,round:i+1}));
  r=apply(r,'other','guess',{year:year+4,round:i});
  assert.equal(r.phase,'reveal','the last answer shows the results');
  assert.equal(apply(r,'host','reveal').players[0].score,r.players[0].score,'revealing twice changes nothing');
  assert.equal(view(r,'other').track.year,year);
  assert.equal(view(r,'other').players[0].score,300*(i+1));
  assert.equal(view(r,'other').players[1].score,60*(i+1));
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
test('speed adds up to half of what was earned, and nothing to a wrong answer',()=>{
 assert.deepEqual([0,5,6,32,59,60,500].map(speedPercent),[50,50,49,25,0,0,0]);
 const track={year:1980,artist:'Bijelo dugme'};
 assert.deepEqual(score({guess:1980,artist:'bijelo  DUGME',seconds:3},track),{year:100,artist:100,speed:100});
 assert.deepEqual(score({guess:1981,artist:null,seconds:32},track),{year:80,artist:0,speed:20});
 assert.deepEqual(score({guess:1950,artist:'Azra',seconds:0},track),{year:0,artist:0,speed:0});
});
test('the clock starts when the host plays the song and restarts every round',()=>{
 let r=apply(apply(newRoom('123456','host','Host','clue',3,deck),'other','join',{name:'Other'}),'host','start');
 assert.throws(()=>apply(r,'other','play',{round:0}));
 r=apply(r,'host','play',{round:0},1000);r=apply(r,'host','play',{round:0},50000);
 r=apply(r,'other','guess',{year:r.deck[0].year,round:0},33000);
 assert.equal(r.players[1].seconds,32);
 r=apply(apply(r,'host','reveal'),'host','next');
 assert.equal(r.started,null);assert.equal(apply(r,'host','play',{round:0}).started,null,'late start of the previous round');
});
test('artists match without accents, case and punctuation',()=>{
 for(const [a,b] of [['Đorđe Balašević','djordje balasevic'.replaceAll('dj','d')],['AC/DC','acdc'],["Guns N' Roses",'guns n’ roses'],['Beyoncé','BEYONCE']])assert.equal(normArtist(a),normArtist(b));
 assert.ok(sameArtist('beatles','The Beatles'));assert.ok(sameArtist('Dino Merlin','Vesna Zmijanac & Dino Merlin'));assert.ok(!sameArtist('Dino','Vesna Zmijanac & Dino Merlin'));assert.ok(!sameArtist(null,'X'));
 assert.notEqual(normArtist('Azra'),normArtist('Zana'));assert.notEqual(normArtist('!!!'),normArtist('?'));
});
test('the artist list is filtered by what is typed',()=>{
 const names=['Azra','Bijelo dugme','Đorđe Balašević','Riblja čorba','The Beatles','The Verve'];
 const shown=t=>filterNames(names,t).shown;
 assert.deepEqual(shown(''),names);assert.deepEqual(shown('dor'),['Đorđe Balašević']);assert.deepEqual(shown('corba'),['Riblja čorba']);
 assert.deepEqual(shown('the'),['The Beatles','The Verve']);assert.equal(shown('the v')[0],'The Verve');assert.deepEqual(shown('balasevic dor'),['Đorđe Balašević']);
 assert.deepEqual(filterNames(names,'xyz'),{shown:[],total:0});assert.equal(shown('be')[0],'The Beatles');
});
