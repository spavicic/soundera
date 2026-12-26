export const points = (guess,year) => {const d=Math.abs(guess-year);return d===0?100:d<=1?80:d<=3?60:d<=5?40:d<=10?20:0};
export const shuffle = a => {a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
export const makePlayer=(id,name)=>({id,name,score:0,guess:null,results:[]});
export function newRoom(code,token,name,mode,rounds,deck){
 if(!name.trim()||name.length>24)throw Error("Unesite ime do 24 znaka.");
 if(!["clue","dj"].includes(mode)||!Number.isInteger(rounds)||rounds<3||rounds>20||deck.length<rounds)throw Error("Neispravne postavke igre.");
 return {code,host:token,mode,rounds,deck:shuffle(deck).slice(0,rounds),phase:"lobby",round:0,players:[makePlayer(token,name)],timeline:[]};
}
export function apply(room,token,action,payload={}){
 const r=structuredClone(room);let p=r.players.find(p=>p.id===token);
 if(action==="join"){if(p)return r;if(r.phase!=="lobby")throw Error("Igra je već započela.");if(r.players.length>=12)throw Error("Soba je puna.");if(typeof payload.name!=="string"||!payload.name.trim()||payload.name.length>24)throw Error("Neispravno ime.");r.players.push(makePlayer(token,payload.name.trim()));return r}
 if(!p)throw Error("Niste član sobe.");
 const host=token===r.host;
 if(action==="guess"){
  if(r.phase!=="guess"||p.guess!==null||(r.mode==="dj"&&host)||payload.round!==r.round)throw Error("Pogađanje nije dostupno.");
  const g=Number(payload.year);if(!Number.isInteger(g)||g<1900||g>2100)throw Error("Unesite ispravnu godinu.");
  p.guess=g;return r;
 }
 if(!host)throw Error("Samo voditelj može izvršiti ovu akciju.");
 if(action==="start"&&r.phase==="lobby"){if(r.players.length<(r.mode==="dj"?2:1))throw Error("Pričekajte barem jednog igrača.");r.phase="guess";return r;}
 if(action==="reveal"&&r.phase==="guess"){
  const t=r.deck[r.round];for(const q of r.players){const earned=q.guess===null?0:points(q.guess,t.year);q.score+=earned;q.results.push({round:r.round,guess:q.guess,points:earned});}r.timeline.push({...t,round:r.round});r.phase="reveal";return r;
 }
 if(action==="next"&&r.phase==="reveal"){
  if(r.round+1>=r.rounds){r.phase="finished";return r;}r.round++;r.phase="guess";r.players.forEach(q=>q.guess=null);return r;
 }
 throw Error("Akcija nije dostupna.");
}
export function view(r,token){
 const idx=r.players.findIndex(p=>p.id===token);if(idx<0)throw Error("Niste član sobe.");
 const own=r.players[idx],host=r.host===token,show=r.phase==="reveal"||r.phase==="finished";
 const t=r.deck[r.round],track=r.phase==="lobby"?null:show?{...t}:(r.mode==="clue"||host)?{title:t.title,artist:t.artist}:null;
 return {code:r.code,mode:r.mode,rounds:r.rounds,round:r.round,phase:r.phase,isHost:host,me:idx,track,timeline:r.timeline,players:r.players.map((p,i)=>({name:p.name,score:p.score,submitted:p.guess!==null,isHost:p.id===r.host,guess:show||i===idx?p.guess:null,earned:show?(p.results.at(-1)?.points??0):null}))};
}
