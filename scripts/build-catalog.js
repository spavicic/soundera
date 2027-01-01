// Builds public/catalog.json, the classified song database. Usage: node scripts/build-catalog.js [max new songs] [max slow lookups] [home]
// "home" looks only for songs by performers from the former Yugoslavia.
// Songs, years, countries, genres and languages come from Wikidata (CC0). A song is accepted only when
//  - YouTube confirms the video exists, may be embedded and names both the song and its artist, and
//  - MusicBrainz independently confirms the year of first release by that artist (at most one year apart).
// Domestic hits, which Wikidata covers poorly, are hand-picked in domestic.json.
// Videos in excluded.json exist but do not play inside other pages.
// corrections.json fixes individual facts ("Title – Artist": changed fields, or remove).
// With 0 new songs it only merges those lists and checks the videos.
// Accepted songs are kept between runs; only their videos are checked again.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {catalog as curated} from '../public/catalog.js';
import {youtubeId} from '../public/youtube.js';
import {validSong,FIELDS} from '../public/library.js';

const maxNew=Number(process.argv[2]??300),homeOnly=process.argv[4]==='home',AGENT='music-metadata-lookup/1.0';
const root=new URL('../',import.meta.url),out=new URL('public/catalog.json',root),cacheDir=new URL('.cache/',root),cacheFile=new URL('musicbrainz.json',cacheDir);
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),json=async(f,d)=>{try{return JSON.parse(await readFile(f,'utf8'))}catch{return d}};
const chunks=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,i*n+n));
const pool=async(items,size,fn)=>{const res=[];let i=0;await Promise.all(Array.from({length:size},async()=>{while(i<items.length){const j=i++;res[j]=await fn(items[j])}}));return res};
export const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/ø/g,'o').replace(/ł/g,'l').replace(/ß/g,'ss').replace(/&/g,'and').replace(/\$/g,'s').replace(/[^\p{L}\p{N}]/gu,'');
const bare=s=>s.replace(/\s*\([^)]*\)/g,'').trim()||s;
const key=t=>norm(bare(t.title))+'|'+norm(t.artist);

async function sparql(query){
 for(let attempt=0;attempt<4;attempt++){
  const r=await fetch('https://query.wikidata.org/sparql',{method:'POST',headers:{Accept:'application/sparql-results+json','Content-Type':'application/x-www-form-urlencoded','User-Agent':AGENT},body:'query='+encodeURIComponent(query),signal:AbortSignal.timeout(60000)}).catch(()=>null);
  if(r?.ok)return (await r.json()).results.bindings.map(b=>Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.value.replace('http://www.wikidata.org/entity/','')])));
  await sleep((Number(r?.headers.get('retry-after'))||5)*1000);
 }
 throw Error('Wikidata is unavailable');
}
const LABEL='SERVICE wikibase:label{bd:serviceParam wikibase:language "en,mul,hr,bs,sr-el,sl,es,fr,de,it,pt".}';
const ids=list=>list.map(x=>'wd:'+x).join(' ');
const YU='wd:Q224 wd:Q225 wd:Q403 wd:Q215 wd:Q236 wd:Q221 wd:Q36704 wd:Q83286';

// Existence, permission to embed, title and channel. null: cannot be used. undefined: could not be checked.
async function video(id){
 for(let attempt=0;attempt<3;attempt++){
  try{
   const r=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+id),{signal:AbortSignal.timeout(12000)});
   if(r.ok){const o=await r.json();return {title:o.title,by:o.author_name}}
   if([400,401,403,404].includes(r.status))return null;
  }catch{}
  await sleep(1500*(attempt+1));
 }
}
// MusicBrainz allows one request a second and answers 503 when it is busy.
let lastCall=0;
async function musicbrainz(path){
 for(let attempt=0;attempt<10;attempt++){
  await sleep(Math.max(0,lastCall+1100-Date.now()));lastCall=Date.now();
  try{
   const r=await fetch('https://musicbrainz.org/ws/2/'+path,{headers:{'User-Agent':AGENT},signal:AbortSignal.timeout(20000)});
   if(r.ok)return await r.json();
   if(r.status!==503&&r.status!==429)return null;
   await sleep((Number(r.headers.get('retry-after'))||1)*1000*(1+attempt/3));
  }catch{await sleep(2000)}
 }
 return null;
}
const credits=x=>(x['artist-credit']??[]).flatMap(a=>[norm(a.name),norm(a.artist?.name??'')]);
// Singles whose MusicBrainz ID is known are looked up a hundred at a time.
async function releaseGroups(list,cache){
 const missing=list.filter(id=>!(id in cache));
 for(const c of chunks(missing,100)){
  const data=await musicbrainz('release-group?fmt=json&limit=100&query='+encodeURIComponent('rgid:('+c.join(' OR ')+')'));
  if(!data)continue;
  for(const id of c)cache[id]=null;
  for(const g of data['release-groups'])cache[g.id]={year:Number(g['first-release-date']?.slice(0,4))||null,by:credits(g)};
 }
}
async function firstRelease(title,artist,cache){
 const k=norm(title)+'|'+norm(artist);if(k in cache)return cache[k];
 const q=`recording:"${bare(title).replace(/["\\]/g,' ')}" AND artist:"${artist.replace(/["\\]/g,' ')}"`;
 const data=await musicbrainz('recording?fmt=json&limit=100&query='+encodeURIComponent(q));
 if(!data)return;
 const years=data.recordings.filter(x=>norm(bare(x.title))===norm(bare(title))&&x['first-release-date']&&credits(x).includes(norm(artist))).map(x=>Number(x['first-release-date'].slice(0,4))).filter(y=>y>=1900);
 return cache[k]=years.length?Math.min(...years):null;
}

// First matching rule names the group; on a tie the earlier group in genreOrder wins.
const genreRules=[['pop',/^(pop rock|dance-pop|electropop|synth-?pop|teen pop|europop|k-pop|power pop|indie pop|art pop|folk-pop|pop music|popular music|schlager)$/i],['rock',/rap rock|hard rock|glam metal|rap metal|nu metal|funk rock|folk rock|country rock|blues rock|dance-rock|rockabilly/i],['metal',/metal/i],['hiphop',/hip.?hop|\brap\b|\btrap\b|\bdrill\b/i],['pop',/reggae$|\bska\b|dancehall/i],['latin',/latin|reggaeton|salsa|bachata|bossa|cumbia|bolero|mambo|son cubano/i],['dance',/disco|house|eurodance|hi-nrg|techno|trance|electronic|electro|dance music|drum and bass|dubstep|synthwave|trip hop|big beat/i],['soul',/soul|funk|r&b|rhythm and blues|motown|gospel|new jack|blues$/i],['folk',/folk|country|chanson|traditional|bluegrass|americana|sevdah|world/i],['rock',/rock|punk|grunge|new wave|britpop|neue deutsche/i],['pop',/pop|ballad/i]];
const genreOrder=['metal','hiphop','dance','rock','soul','latin','folk','pop'];
function genre(names){
 const votes={};for(const n of names){const g=genreRules.find(([,re])=>re.test(n))?.[0];if(g)votes[g]=(votes[g]??0)+1}
 return Object.entries(votes).sort((a,b)=>b[1]-a[1]||genreOrder.indexOf(a[0])-genreOrder.indexOf(b[0]))[0]?.[0];
}
const artistNames={Miley:'Miley Cyrus'};
const yuCountries=['HR','BA','RS','SI','ME','MK','XK','YU'];
const language=n=>({English:'en','American English':'en',Croatian:'exyu',Serbian:'exyu',Bosnian:'exyu',Slovene:'exyu',Montenegrin:'exyu',Macedonian:'exyu','Serbo-Croatian':'exyu',Spanish:'es',Italian:'it',French:'fr',German:'de'})[n]??'other';
// Unsuitable for a party game: war and hate propaganda.
const blocked=/karad[zž]i[cć]|vodi srbe|jugend|horst.?wessel|erika$|marsch/i;

async function candidates(known){
 const classes='VALUES ?cls {wd:Q7366 wd:Q134556 wd:Q105543609 wd:Q7302866} ?s wdt:P31 ?cls; wdt:P1651 ?yt; wdt:P577 ?d; wikibase:sitelinks ?links.';
 const [world,yu]=await Promise.all([
  sparql(`SELECT ?s ?yt ?links (MIN(YEAR(?d)) AS ?year) WHERE {${classes} FILTER(?links>=8) MINUS{?s wdt:P31/wdt:P279* wd:Q11424}} GROUP BY ?s ?yt ?links`),
  sparql(`SELECT ?s ?yt ?links (MIN(YEAR(?d)) AS ?year) WHERE {VALUES ?c {${YU}} ?p wdt:P27|wdt:P495 ?c. ?s wdt:P175 ?p. ${classes}} GROUP BY ?s ?yt ?links`)]);
 const songs=new Map();
 for(const [rows,home] of [[yu,true],[world,false]])for(const r of rows){
  const o=songs.get(r.s)??{id:r.s,year:Number(r.year),links:Number(r.links),videos:new Set(),home};
  o.year=Math.min(o.year,Number(r.year));o.videos.add(r.yt);songs.set(r.s,o);
 }
 const caps={1950:60,1960:220,1970:260,1980:330,1990:330,2000:330,2010:330,2020:200},all=[...songs.values()].filter(o=>o.year>=1950&&!known.has(o.id));
 return all.filter(o=>o.home).concat(homeOnly?[]:Object.entries(caps).flatMap(([d,n])=>all.filter(o=>!o.home&&Math.floor(o.year/10)*10===Number(d)).sort((a,b)=>b.links-a.links).slice(0,n)));
}
async function describe(list){
 const names=(await pool(chunks(list.map(o=>o.id),150),4,c=>sparql(`SELECT DISTINCT ?s ?sLabel ?p ?pLabel WHERE{VALUES ?s{${ids(c)}} ?s wdt:P175 ?p. ${LABEL}}`))).flat();
 const facts=(await pool(chunks(list.map(o=>o.id),150),4,c=>sparql(`SELECT DISTINCT ?s ?k ?vLabel WHERE{VALUES ?s{${ids(c)}} {?s wdt:P436 ?v BIND("mbid" AS ?k)}UNION{?s wdt:P136 ?v BIND("genre" AS ?k)}UNION{?s wdt:P407 ?v BIND("language" AS ?k)}UNION{?s wdt:P1344 ?v BIND("event" AS ?k)} ${LABEL}}`))).flat();
 const group=(rows,k)=>rows.reduce((m,r)=>m.set(r[k],[...(m.get(r[k])??[]),r]),new Map());
 return {names:group(names,'s'),facts:group(facts,'s')};
}
async function performers(list){
 return (await pool(chunks(list,200),4,c=>sparql(`SELECT DISTINCT ?p ?k ?v ?vLabel WHERE{VALUES ?p{${ids(c)}} {?p wdt:P495/wdt:P297 ?v BIND("origin" AS ?k)}UNION{?p wdt:P27/wdt:P297 ?v BIND("citizen" AS ?k)}UNION{?p wdt:P136 ?v BIND("genre" AS ?k)} ${LABEL}}`))).flat().reduce((m,r)=>m.set(r.p,[...(m.get(r.p)??[]),r]),new Map());
}

async function main(){
 const cache=await json(cacheFile,{});await mkdir(cacheDir,{recursive:true});
 const before=await json(out,{songs:[],rejected:[]}),old=before.songs.map(row=>Object.fromEntries(FIELDS.map((f,i)=>[f,row[i]])));
 const domestic=await json(new URL('domestic.json',import.meta.url),[]),corrections=await json(new URL('corrections.json',import.meta.url),{}),excluded=new Set(await json(new URL('excluded.json',import.meta.url),[]));
 const songs=new Map();
 for(const t of domestic)songs.set(key(t),t);
 for(const t of curated)songs.set(key(t),{...t,genre:{disco:'dance',electronic:'dance',rnb:'soul'}[t.genre]??t.genre,language:'en',youtube:youtubeId(t),level:1});
 for(const t of old)if(!songs.has(key(t))&&!excluded.has(t.youtube))songs.set(key(t),t);
 const existing=[...songs.values()];let dropped=0,unknown=0;
 await pool(existing,6,async t=>{const v=await video(t.youtube);if(v===undefined)unknown++;else if(v===null){songs.delete(key(t));dropped++}});
 if(unknown>existing.length/10||dropped>Math.max(10,existing.length/10))throw Error(`Refusing to update: ${dropped} videos gone, ${unknown} unchecked of ${existing.length}`);
 console.log(`Existing ${existing.length}, removed ${dropped}`);

 const known=new Set([...songs.values()].map(t=>t.wikidata).filter(Boolean)),list=maxNew?await candidates(known):[],{names,facts}=await describe(list);
 console.log(`Candidates ${list.length}`);
 const stats={},no=why=>{stats[why]=(stats[why]??0)+1};
 const matched=(await pool(list,6,async o=>{
  const rows=names.get(o.id)??[],title=(rows[0]?.sLabel??'').replace(/\s*\((?:[^)]*\b)?(pjesma|skladba|song|pesem|pesma|single)\b[^)]*\)/i,'').trim();
  if(!title||/^Q\d+$/.test(title)||blocked.test(title))return no('title');
  for(const id of o.videos){
   if(excluded.has(id))continue;
   const v=await video(id);if(!v)continue;
   const text=norm(v.title.replace(/p!nk/i,'Pink')),channel=norm(v.by.replace(/vevo$| - topic$/i,''));
   if(!text.includes(norm(bare(title))))continue;
   const contest=/eurovision|esc \d{4}|eurosong/i.test(v.title+v.by);
   if(/\b(live|cover|karaoke|remix|reaction|trailer|teaser|instrumental|tribute|medley|acoustic|rehearsal)\b/i.test(v.title)&&!contest)continue;
   const acts=rows.filter(r=>!/^Q\d+$/.test(r.pLabel)&&norm(r.pLabel).length>1&&(text.includes(norm(r.pLabel))||channel===norm(r.pLabel)));
   if(!acts.length)continue;
   // The act named first in the video title is the main artist.
   const place=a=>{const i=text.indexOf(norm(a.pLabel));return i<0?1e3:i};
   acts.sort((a,b)=>place(a)-place(b)||b.pLabel.length-a.pLabel.length);
   return {...o,title,artist:artistNames[acts[0].pLabel]??acts[0].pLabel,performer:acts[0].p,youtube:id,contest,spoiler:new RegExp(`\\b(${o.year-1}|${o.year}|${o.year+1})\\b`).test(v.title)};
  }
  no('video');
 })).filter(Boolean);
 console.log(`Videos matched ${matched.length}`);
 const info=await performers([...new Set(matched.map(o=>o.performer))]);
 const mbids=o=>(facts.get(o.id)??[]).filter(r=>r.k==='mbid').map(r=>r.vLabel);
 await releaseGroups([...new Set(matched.flatMap(mbids))],cache);await writeFile(cacheFile,JSON.stringify(cache));
 // Yearly checks one by one are slow, so songs already confirmed by ID go first.
 const confirmed=o=>{const g=mbids(o).map(id=>cache[id]).filter(g=>g?.year&&g.by.includes(norm(o.artist)));return g.length?Math.min(...g.map(x=>x.year)):null};
 const rank=o=>confirmed(o)?0:o.home?1:o.year<1980?2:3;
 matched.sort((a,b)=>rank(a)-rank(b));
 console.log(`Confirmed by ID ${matched.filter(confirmed).length}`);
 const perArtist={},perDecade={};for(const t of songs.values())perArtist[norm(t.artist)]=(perArtist[norm(t.artist)]??0)+1;
 // Take decades in turn, so an interrupted or limited run still stays balanced.
 const queues=[matched.filter(o=>rank(o)===0),matched.filter(o=>rank(o)>0)].map(part=>Object.values(Object.groupBy(part,o=>o.home?'home':Math.floor(o.year/10)))),order=[];
 for(const part of queues)for(let i=0;part.some(q=>q[i]);i++)for(const q of part)if(q[i])order.push(q[i]);
 let added=0,done=0,slow=0;const maxSlow=Number(process.argv[3]??100);
 for(const o of order){
  if(added>=maxNew)break;
  if(songs.has(key(o))||(perArtist[norm(o.artist)]??0)>=6){no('duplicate or artist limit');continue}
  const about=info.get(o.performer)??[],origin=about.filter(r=>r.k==='origin').map(r=>r.v),citizen=about.filter(r=>r.k==='citizen').map(r=>r.v);
  const places=origin.length?origin:citizen,country=places.find(c=>!yuCountries.includes(c)&&c!=='AL')??places[0];
  const own=(facts.get(o.id)??[]).filter(r=>r.k==='genre').map(r=>r.vLabel),g=genre(own)??genre(about.filter(r=>r.k==='genre').map(r=>r.vLabel));
  if(homeOnly&&!yuCountries.includes(country)){no('not from the region');continue}
  if(!country||!g){no('no country or genre');continue}
  const year=confirmed(o)??(slow<maxSlow||norm(o.title)+'|'+norm(o.artist) in cache?(slow++,await firstRelease(o.title,o.artist,cache)):null);
  if(++done%50===0){await writeFile(cacheFile,JSON.stringify(cache));console.log(`Years checked ${done}, added ${added}`)}
  if(!year||Math.abs(year-o.year)>1){no(year?'year disagrees':'year unconfirmed');continue}
  const langs=(facts.get(o.id)??[]).filter(r=>r.k==='language').map(r=>language(r.vLabel));
  const t={title:o.title,artist:o.artist,year:Math.min(year,o.year),country,genre:g,language:langs.length?(langs.includes('exyu')?'exyu':langs[0]):['US','GB','AU','CA','IE','NZ'].includes(country)?'en':null,links:o.links,youtube:o.youtube,contest:o.contest||(facts.get(o.id)??[]).some(r=>r.k==='event'&&/Eurovision/.test(r.vLabel))?1:0,spoiler:o.spoiler?1:0,wikidata:o.id};
  if(!validSong({...t,level:3})){no('invalid');continue}
  songs.set(key(t),t);perArtist[norm(t.artist)]=(perArtist[norm(t.artist)]??0)+1;added++;
 }
 await writeFile(cacheFile,JSON.stringify(cache));
 // Fame is relative to the decade, because Wikipedia covers recent songs more widely.
 const result=[...songs.values()].map(t=>({...t,...corrections[t.title+' – '+t.artist]})).filter(t=>!t.remove&&!excluded.has(t.youtube));
 for(const d of new Set(result.map(t=>Math.floor(t.year/10)))){
  const rated=result.filter(t=>Math.floor(t.year/10)===d&&Number.isInteger(t.links)).sort((a,b)=>b.links-a.links);
  rated.forEach((t,i)=>{t.level=i<rated.length*.3?1:i<rated.length*.65?2:3});
 }
 result.sort((a,b)=>a.year-b.year||a.title.localeCompare(b.title,'en'));
 const rows=result.map(t=>FIELDS.map(f=>t[f]??null)),same=JSON.stringify(rows)===JSON.stringify(before.songs);
 console.log(`Added ${added}. Total ${rows.length}. Rejected:`,stats);
 if(same){console.log('No changes');return}
 await writeFile(out,`{"format":1,"updated":"${new Date().toISOString()}","songs":[\n${rows.map(r=>JSON.stringify(r)).join(',\n')}\n]}\n`);
}
await main();
