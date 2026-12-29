import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
const read=f=>readFile(new URL('../public/'+f,import.meta.url),'utf8');
test('the offline copy contains every published file',async()=>{
 const sw=await read('sw.js');
 for(const f of await readdir(new URL('../public/',import.meta.url)))if(f!=='sw.js')assert.ok(sw.includes(`'./${f}'`),f);
});
test('version.js has the format that stamping and the update check rely on',async()=>{
 assert.match(await read('version.js'),/version = "[^"]+"/);
});
