import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/catalog.js';
import {MIN_SONGS,presets,noFilter,matching,counts,pickSongs,addPlayed,songKey} from '../public/filters.js';
const years=a=>a.map(t=>t.year);
test('year range includes both ends and combines with region and genre',()=>{
 const f={...noFilter(),from:1976,to:1978};
 assert.ok(years(matching(catalog,f)).every(y=>y>=1976&&y<=1978));
 assert.ok(years(matching(catalog,f)).includes(1976)&&years(matching(catalog,f)).includes(1978));
 const both=matching(catalog,{...noFilter(),from:1960,to:1999,regions:['uk'],genres:['rock']});
 assert.ok(both.length>0&&both.every(t=>['GB','IE'].includes(t.country)&&t.genre==='rock'&&t.year<2000));
 assert.equal(matching(catalog,noFilter()).length,catalog.length);
});
test('every catalogue song belongs to a region and a genre group',()=>{
 for(const name of ['regions','genres'])assert.equal(Object.values(counts(catalog,noFilter(),name)).reduce((a,b)=>a+b,0),catalog.length,name);
});
test('counts ignore their own criterion, so more choices can be added',()=>{
 assert.deepEqual(counts(catalog,{...noFilter(),regions:['uk']},'regions'),counts(catalog,noFilter(),'regions'));
});
test('songs without tags are only found when no tag is required',()=>{
 const own=[{title:'A',artist:'B',year:1990}];
 assert.equal(matching(own,noFilter()).length,1);
 assert.equal(matching(own,{...noFilter(),regions:['uk']}).length,0);
});
test('decade presets split the catalogue without gaps or overlaps',()=>{
 const n=['oldies','80s','90s','00s','new'].map(id=>matching(catalog,presets.find(p=>p.id===id).filter).length);
 assert.equal(n.reduce((a,b)=>a+b,0),catalog.length);
 assert.ok(n.every(x=>x>=MIN_SONGS));
});
test('consecutive games do not repeat songs until all have been played, then the oldest return',()=>{
 let played=[];const seen=[];
 for(let g=0;g<6;g++){const s=pickSongs(catalog,8,played);seen.push(...s.map(songKey));played=addPlayed(played,s)}
 assert.equal(new Set(seen).size,48);
 assert.deepEqual(new Set(pickSongs(catalog,8,played).map(songKey)),new Set(seen.slice(0,8)));
 assert.equal(played.length,48);
});
