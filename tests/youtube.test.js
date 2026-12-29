import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/catalog.js';
import {youtubeId} from '../public/youtube.js';
test('every built-in song has its own video, country and genre',()=>{
 const ids=catalog.map(youtubeId);
 for(const [i,t] of catalog.entries()){
  assert.match(ids[i]??'',/^[\w-]{11}$/,t.title);
  assert.match(t.country,/^[A-Z]{2}$/,t.title);
  assert.ok(['pop','rock','soul','disco','electronic','hiphop','rnb'].includes(t.genre),t.title);
 }
 assert.equal(new Set(ids).size,catalog.length);
 assert.equal(youtubeId({title:'Unknown',artist:'X'}),null);
});
