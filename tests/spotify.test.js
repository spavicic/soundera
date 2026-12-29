import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/catalog.js';
import {spotifyUrl,spotifyAppUrl} from '../public/spotify.js';
test('every built-in song has its own Spotify track link',()=>{
 const urls=catalog.map(spotifyUrl);
 for(const [i,u] of urls.entries())assert.match(u,/^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/,catalog[i].title);
 assert.equal(new Set(urls).size,catalog.length);
});
test('custom songs fall back to an escaped Spotify search',()=>{
 assert.equal(spotifyUrl({title:'A/B?',artist:'C&D'}),'https://open.spotify.com/search/A%2FB%3F%20C%26D');
});
test('app links use the Spotify URI, and an Android intent with a web fallback',()=>{
 const t={title:'Imagine',artist:'John Lennon'},id='7pKfPomDEeI4TPT6EOYjn9';
 assert.equal(spotifyAppUrl(t,'Windows NT 10.0'),'spotify:track:'+id);
 assert.equal(spotifyAppUrl({title:'A B',artist:'C'},'iPhone'),'spotify:search:A%20B%20C');
 assert.equal(spotifyAppUrl(t,'Linux; Android 16'),'intent://open.spotify.com/track/'+id+'#Intent;scheme=https;package=com.spotify.music;S.browser_fallback_url=https%3A%2F%2Fopen.spotify.com%2Ftrack%2F'+id+';end');
});
