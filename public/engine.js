// The rules of the game for the local demo. supabase/schema.sql implements the same rules on the server.
export const points = (guess,year) => {const d=Math.abs(guess-year);return d===0?100:d<=1?80:d<=3?60:d<=5?40:d<=10?20:0};
// Artists match regardless of case, accents, spaces, punctuation and a leading "The".
const letters={đ:'d',ø:'o',ł:'l',ß:'s',Đ:'d',Ø:'o',Ł:'l'};
export const normArtist=s=>{
 const plain=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đøłßĐØŁ]/g,c=>letters[c]).toLowerCase().replace(/^\s*the\s+(?=\S)/,'');
 return plain.replace(/[\s!-\/:-@\[-`{-~‘’“”„–—]/g,'')||plain.trim();
};
// Naming one artist of a duet is enough.
export const sameArtist=(guess,artist)=>!!guess&&[artist,...artist.split(/ (?:&|feat\.|ft\.) /)].some(a=>normArtist(a)===normArtist(guess));
// Speed adds up to 50 % to what the answer earned: all of it in the first 5 seconds, nothing after a minute.
export const speedPercent=seconds=>seconds<=5?50:seconds>=60?0:Math.floor(50*(60-seconds)/55);
export function score(p,track){
 const year=p.guess===null?0:points(p.guess,track.year),artist=sameArtist(p.artist,track.artist)?100:0;
 return {year,artist,speed:Math.floor((year+artist)*speedPercent(p.seconds??0)/100)};
}
export const shuffle = a => {a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
export const makePlayer=(id,name)=>({id,name,score:0,guess:null,artist:null,seconds:null,results:[]});
export function newRoom(code,token,name,mode,rounds,deck){
 if(!name.trim()||name.length>24)throw Error("Unesite ime do 24 znaka.");
 if(!["clue","dj"].includes(mode)||!Number.isInteger(rounds)||rounds<3||rounds>20||deck.length<rounds)throw Error("Neispravne postavke igre.");
 return {code,host:token,mode,rounds,deck:shuffle(deck).slice(0,rounds),phase:"lobby",round:0,started:null,players:[makePlayer(token,name)],timeline:[]};
}
const guesses=(r,p)=>!(r.mode==="dj"&&p.id===r.host);
function reveal(r){
 const t=r.deck[r.round];
 for(const q of r.players){
  const s=score(q,t),earned=s.year+s.artist+s.speed;
  q.score+=earned;q.results.push({round:r.round,guess:q.guess,artist:q.artist,points:earned,parts:s});
 }
 r.timeline.push({...t,round:r.round});r.phase="reveal";return r;
}
export function apply(room,token,action,payload={},now=Date.now()){
 const r=structuredClone(room);let p=r.players.find(p=>p.id===token);
 if(action==="join"){if(p)return r;if(r.phase!=="lobby")throw Error("Igra je već započela.");if(r.players.length>=12)throw Error("Soba je puna.");if(typeof payload.name!=="string"||!payload.name.trim()||payload.name.length>24)throw Error("Neispravno ime.");r.players.push(makePlayer(token,payload.name.trim()));return r}
 if(!p)throw Error("Niste član sobe.");
 const host=token===r.host;
 if(action==="guess"){
  if(r.phase!=="guess"||p.guess!==null||!guesses(r,p)||payload.round!==r.round)throw Error("Pogađanje nije dostupno.");
  const g=Number(payload.year);if(!Number.isInteger(g)||g<1900||g>2100)throw Error("Unesite ispravnu godinu.");
  const a=payload.artist??"";if(typeof a!=="string"||a.length>120)throw Error("Neispravan izvođač.");
  p.guess=g;p.artist=a.trim()||null;p.seconds=r.started?Math.max(0,Math.floor((now-r.started)/1000)):0;
  // The last answer shows the results to everyone.
  return r.players.every(q=>!guesses(r,q)||q.guess!==null)?reveal(r):r;
 }
 if(!host)throw Error("Samo voditelj može izvršiti ovu akciju.");
 if(action==="start"&&r.phase==="lobby"){if(r.players.length<(r.mode==="dj"?2:1))throw Error("Pričekajte barem jednog igrača.");r.phase="guess";return r;}
 // The clock for the speed bonus starts when the host first plays the song of this round.
 if(action==="play"){if(r.phase==="guess"&&payload.round===r.round)r.started??=now;return r}
 if(action==="reveal"&&r.phase==="guess")return reveal(r);
 if(action==="reveal"&&r.phase==="reveal")return r; // The last answer came first.
 if(action==="next"&&r.phase==="reveal"){
  if(r.round+1>=r.rounds){r.phase="finished";return r;}r.round++;r.phase="guess";r.started=null;r.players.forEach(q=>{q.guess=q.artist=q.seconds=null});return r;
 }
 throw Error("Akcija nije dostupna.");
}
export function view(r,token){
 const idx=r.players.findIndex(p=>p.id===token);if(idx<0)throw Error("Niste član sobe.");
 const host=r.host===token,show=r.phase==="reveal"||r.phase==="finished";
 // Only the host's device learns the song during the round, because it plays the music.
 const t=r.deck[r.round],track=r.phase==="lobby"?null:show?{...t}:host?{title:t.title,artist:t.artist}:null;
 return {rules:2,code:r.code,mode:r.mode,rounds:r.rounds,round:r.round,phase:r.phase,isHost:host,me:idx,track,timeline:r.timeline,players:r.players.map((p,i)=>{
  const last=show?p.results.at(-1):null,own=show||i===idx;
  return {name:p.name,score:p.score,submitted:p.guess!==null,isHost:p.id===r.host,guess:own?p.guess:null,artist:own?p.artist??null:null,earned:show?(last?.points??0):null,parts:last?.parts??null};
 })};
}
