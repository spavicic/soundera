import * as api from './backend.js';
import {spotifyUrl,spotifyAppUrl} from './spotify.js';
import * as library from './library.js';
import * as music from './player.js';
import './update.js';
import * as setup from './setup.js';
import {MIN_SONGS} from './filters.js';
const app=document.querySelector('#app'),conn=document.querySelector('#connection');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const query=new URLSearchParams(location.search);
let tab=query.has('room')?'join':'create',name='',joinCode=query.get('room')||'',mode='clue',ownDeck=null,redrawSongs=null,room=null,token=null,guess=1985,guessRound=-1,busy=false,polling=false,lastJSON='',audioURL=null,renderedKey='',epoch=0,pollId,toastId;
const maxYear=new Date().getFullYear();
// Online, the seat must survive iOS closing the installed app, so it is also kept in localStorage.
// The local demo uses only sessionStorage because each tab is a separate player.
const sessionKey='soundera-session',stores=api.online?[sessionStorage,localStorage]:[sessionStorage];
const saveSession=v=>stores.forEach(s=>{try{s.setItem(sessionKey,v)}catch{}});
const dropSession=()=>stores.forEach(s=>s.removeItem(sessionKey));
const loadSession=()=>{for(const s of stores){try{const v=JSON.parse(s.getItem(sessionKey));if(v?.code&&v?.token)return v}catch{}}return null};
// In the title-and-artist mode the host guesses too, so skip videos whose title gives away the year.
const deckNow=()=>({songs:(ownDeck??library.songs()).filter(t=>mode==='dj'||!t.spoiler),updated:ownDeck?null:library.updated()});
const videoId=t=>library.videoFor(t,room?.code);
const labels={lobby:'Čekaonica',guess:'Pogađanje',reveal:'Rezultati runde',finished:'Kraj igre'};
conn.classList.toggle('online',api.online);conn.innerHTML='<span class="dot"></span> '+(api.online?'Multiplayer':'Lokalni demo');
const msg=(s)=>{const t=document.querySelector('#toast');t.textContent=s;t.classList.add('show');clearTimeout(toastId);toastId=setTimeout(()=>t.classList.remove('show'),3500)};
const err=e=>{const box=document.querySelector('#error');if(box)box.textContent=e.message||String(e);else msg(e.message||String(e))};
function btn(text,action,kind='',disabled=false){return '<button type="button" class="btn '+kind+'" data-action="'+action+'" '+(disabled?'disabled':'')+'>'+text+'</button>'}
function remember(){saveSession(JSON.stringify({code:room.code,token}));const url=new URL(location.href);url.searchParams.set('room',room.code);history.replaceState(null,'',url)}
function leave(){if(room?.phase!=='finished'&&!confirm('Napustiti ovu sobu na ovom uređaju?'))return;clearInterval(pollId);dropSession();epoch++;room=null;token=null;lastJSON='';const url=new URL(location.href);url.searchParams.delete('room');history.replaceState(null,'',url);joinCode='';tab='create';renderHome()}
function renderHome(){
 renderedKey='';music.hide();
 app.innerHTML='<section class="hero"><div class="hero-copy"><span class="eyebrow">Glazbeni party kviz</span><h1>Uhvati ritam.<br>Pogodi <span class="accent">godinu.</span></h1><p>Od prvih rock hitova do današnjih zvijezda. Okupi društvo, pogađaj godine i otkrij tko najbolje poznaje glazbu.</p><div class="mini-ruler"><span>1976</span><span>1989</span><span>2013</span></div></div><section class="panel setup"><div class="tabs"><button type="button" data-action="tab-create" class="'+(tab==='create'?'selected':'')+'">Kreiraj sobu</button><button type="button" data-action="tab-join" class="'+(tab==='join'?'selected':'')+'">Pridruži se</button></div><form id="entry" class="fields"><div><label for="name" class="label">Tvoje ime</label><input id="name" maxlength="24" autocomplete="nickname" required placeholder="npr. Alex" value="'+esc(name)+'"></div>'+(tab==='create'?'<div><label for="mode" class="label">Način igre</label><select id="mode"><option value="clue" '+(mode==='clue'?'selected':'')+'>Naslov i izvođač</option><option value="dj" '+(mode==='dj'?'selected':'')+'>DJ — slušanje pjesama</option></select><p class="muted small" style="margin:7px 0 0">'+(mode==='dj'?'DJ (voditelj) pušta i zaustavlja pjesme u igri. Ostali slušaju i pogađaju godinu.':'Svi vide naslov i izvođača te pogađaju godinu. Voditelj može pustiti pjesmu.')+'</p></div><div id="songs" class="fields"></div><details class="details"><summary>Vlastita lista pjesama</summary><p>Učitaj JSON listu objekata s poljima title, artist, year. Trenutno: '+(ownDeck?ownDeck.length+' tvojih pjesama':'baza igre')+'.</p><input type="file" id="deck" accept=".json,application/json"><p style="margin:8px 0 0"><a href="./example-deck.json" download>Preuzmi primjer</a></p></details>':'<div><label for="code" class="label">Kod sobe</label><input id="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="000000" value="'+esc(joinCode)+'"></div>')+'<div id="error" class="error" role="alert"></div><button class="btn full" type="submit">'+(tab==='create'?'Kreiraj igru':'Uđi u sobu')+' <span aria-hidden="true">→</span></button></form>'+(api.online?'<p class="muted small">Do 12 igrača · svatko na svom uređaju.</p>':'<div class="notice">Demo radi u karticama istog preglednika. Za različite uređaje potrebno je konfigurirati besplatni Supabase projekt.</div>')+'</section></section>';
 const input=app.querySelector('#name');input.addEventListener('input',()=>name=input.value);
 const c=app.querySelector('#code');if(c)c.addEventListener('input',()=>{joinCode=c.value.replace(/\D/g,'').slice(0,6);c.value=joinCode});
 const m=app.querySelector('#mode');if(m)m.addEventListener('change',()=>{mode=m.value;renderHome()});
 const songs=app.querySelector('#songs');redrawSongs=songs&&setup.mount(songs,deckNow,app.querySelector('#entry button[type=submit]'));
 const d=app.querySelector('#deck');if(d)d.addEventListener('change',async()=>{try{const f=d.files[0];if(!f||f.size>150000)throw Error('Datoteka mora biti manja od 150 KB.');const parsed=JSON.parse(await f.text());if(!Array.isArray(parsed)||parsed.length<MIN_SONGS||parsed.length>200||!parsed.every(t=>typeof t.title==='string'&&t.title.trim()&&t.title.length<=120&&typeof t.artist==='string'&&t.artist.trim()&&t.artist.length<=120&&Number.isInteger(t.year)&&t.year>=1900&&t.year<=2100))throw Error('Neispravna lista (5–200 pjesama, title, artist, year).');ownDeck=parsed.map(({title,artist,year,country,genre,youtube})=>({youtube:/^[\w-]{11}$/.test(youtube)?youtube:undefined,title,artist,year,country:typeof country==='string'?country.toUpperCase():undefined,genre:typeof genre==='string'?genre.toLowerCase():undefined}));setup.reset();renderHome();msg('Lista učitana: '+ownDeck.length+' pjesama.')}catch(e){err(e)}});
 app.querySelector('#entry').addEventListener('submit',async ev=>{ev.preventDefault();if(busy)return;busy=true;ev.target.querySelector('button[type=submit]').disabled=true;try{token=api.id();const game=tab==='create'?setup.choose(deckNow().songs):null;const result=game?await api.create(token,name.trim(),mode,game.rounds,game.songs.map(({title,artist,year})=>({title,artist,year}))):await api.join(joinCode,token,name.trim());if(game){library.saveGame(result.code,game.songs);library.refresh()}setRoom(result);remember();startPoll()}catch(e){err(e);ev.target.querySelector('button[type=submit]').disabled=false}finally{busy=false}});
}
const spotifyApp=(t,cls,label,content)=>'<a class="'+cls+'" href="'+esc(spotifyAppUrl(t))+'" aria-label="'+label+'">'+content+'</a>';
const spotifyWeb=t=>'<a class="weblink" href="'+esc(spotifyUrl(t))+'" target="_blank" rel="noopener">Otvori u pregledniku</a>';
// The host plays the music in both modes; Spotify appears only when YouTube has no playable video.
const playsHere=t=>room.isHost&&!!videoId(t);
const musicText={loading:['…','Učitavam pjesmu…',''],ready:['▶','▶ Pusti pjesmu',''],playing:['❚❚','❚❚ Zaustavi pjesmu',''],paused:['▶','▶ Nastavi pjesmu',''],blocked:['▶','▶ Pusti pjesmu','Mobitel traži da prvi put dodirneš ▶ u YouTube playeru na vrhu.'],error:['▶','▶ Pokušaj ponovno','YouTube ne može pustiti ovu pjesmu. Koristi Spotify ispod.']};
const musicVinyl=()=>'<button type="button" class="vinyl" data-action="music" aria-label="Pusti ili zaustavi pjesmu"><span class="vinyl-center music-icon">'+musicText[music.status()][0]+'</span></button>';
const musicButton=t=>btn('<span class="music-label">'+musicText[music.status()][1]+'</span>','music','secondary full')+'<p class="music-note center small muted">'+musicText[music.status()][2]+'</p><p class="music-fallback center small"'+(music.status()==='error'?'':' hidden')+'>'+spotifyApp(t,'weblink','Otvori pjesmu u aplikaciji Spotify','Otvori u Spotifyju')+spotifyWeb(t)+'</p>';
function syncMusic(){const [icon,label,note]=musicText[music.status()];for(const [s,v] of [['.music-icon',icon],['.music-label',label],['.music-note',note]]){const el=app.querySelector(s);if(el)el.textContent=v}const f=app.querySelector('.music-fallback');if(f)f.hidden=music.status()!=='error'}
function syncPlayer(){
 if(room.isHost&&room.phase==='lobby')music.prepare().catch(()=>{}); // Ready by the time the first song starts.
 if(['guess','reveal'].includes(room.phase)&&room.track&&playsHere(room.track))music.show(videoId(room.track));else music.hide();
}
music.onStatus(syncMusic);
const guessers=()=>room.players.filter(p=>!(room.mode==='dj'&&p.isHost));
const answerCount=()=>guessers().filter(p=>p.submitted).length+'/'+guessers().length+' odgovora';
const revealButton=()=>btn(guessers().every(p=>p.submitted)?'Otkrij godinu →':'Otkrij godinu prije svih odgovora','reveal','secondary full');
function playerList(){const indexed=room.players.map((p,i)=>({...p,i})).sort((a,b)=>b.score-a.score||a.i-b.i);
 return '<aside id="players" class="panel"><div class="score-head"><h3>Igrači</h3><span class="muted small">'+room.players.length+'/12</span></div><div class="players">'+indexed.map(p=>'<div class="player"><div class="avatar">'+esc(p.name.slice(0,2).toUpperCase())+'</div><div><div class="player-name">'+esc(p.name)+(p.i===room.me?' <span class="tag">· ti</span>':'')+'</div><div class="tag">'+(room.mode==='dj'&&p.isHost?'DJ':room.phase==='lobby'?(p.isHost?'Voditelj':'Spreman'):room.phase==='guess'?(p.submitted?'<span class="check">✓ Odgovorio</span>':'Pogađa…'):'')+'</div></div><span class="points">'+p.score+'</span></div>').join('')+'</div></aside>';
}
function timeline(){if(!room.timeline.length)return '';return '<section class="panel timeline"><h3>Vremenska crta pjesama</h3><div class="timeline-track">'+[...room.timeline].sort((a,b)=>a.year-b.year).map(t=>'<div class="era-card"><span class="era-year">'+t.year+'</span><strong>'+esc(t.title)+'</strong><span class="small muted">'+esc(t.artist)+'</span></div>').join('')+'</div></section>'}
function gameCard(){
 const me=room.players[room.me],dj=room.mode==='dj'&&room.isHost;
 if(room.phase==='lobby')return '<section class="panel game-card"><div class="center"><span class="eyebrow">Soba za igru</span><div class="share-code">'+room.code+'</div><p class="muted">Pošalji kod prijateljima ili podijeli poveznicu.</p></div><div class="actions" style="justify-content:center">'+btn('Kopiraj poveznicu','share','secondary')+btn('Kopiraj kod','copy-code','ghost')+'</div><div class="divider"></div><p class="center muted small">'+room.rounds+' rundi · '+(room.mode==='dj'?'DJ način':'Naslov i izvođač')+'</p>'+(room.isHost?btn('Započni igru →','start','full',room.mode==='dj'&&room.players.length<2):'<p class="center">Čekamo voditelja da započne igru.</p>')+'</section>';
 if(room.phase==='finished'){
 const eligible=room.players.filter(p=>!(room.mode==='dj'&&p.isHost));const max=Math.max(...eligible.map(p=>p.score));const winners=eligible.filter(p=>p.score===max);
 return '<section class="panel game-card center"><span class="eyebrow">Konačni rezultat</span><div class="vinyl"><div class="vinyl-center">★</div></div><div class="winner">'+esc(winners.map(p=>p.name).join(' & '))+'</div><div class="giant">'+max+'</div><p class="muted">bodova · '+room.rounds+' rundi</p>'+btn('Nova igra','leave','full')+'</section>'}
 if(room.phase==='reveal'){
 const t=room.track;return '<section class="panel game-card"><span class="eyebrow center">Runda '+(room.round+1)+' / '+room.rounds+'</span><div class="giant">'+t.year+'</div><div><h2 class="track-title">'+esc(t.title)+'</h2><p class="track-artist">'+esc(t.artist)+'</p>'+(videoId(t)?'':'<p class="center small">'+spotifyApp(t,'listen','Poslušaj pjesmu u aplikaciji Spotify','▶ Poslušaj na Spotifyju')+'<br>'+spotifyWeb(t)+'</p>')+'</div><div class="divider"></div><div class="results-list">'+room.players.filter(p=>!(room.mode==='dj'&&p.isHost)).map(p=>'<div class="result-row"><span>'+esc(p.name)+' <span class="muted small">'+(p.guess==null?'—':p.guess)+'</span></span><strong class="accent">+'+p.earned+'</strong></div>').join('')+'</div>'+(playsHere(t)?musicButton(t):'')+(room.isHost?btn(room.round+1>=room.rounds?'Konačni rezultat →':'Sljedeća runda →','next','full'):'<p class="muted center small">Čekamo sljedeću rundu.</p>')+'</section>';
 }
 const t=room.track;
 return '<section class="panel game-card"><div><div class="score-head"><span class="eyebrow">Runda '+(room.round+1)+' / '+room.rounds+'</span><span id="answers" class="small muted">'+answerCount()+'</span></div><div class="progress"><div style="width:'+((room.round+1)/room.rounds*100)+'%"></div></div></div>'+(t&&playsHere(t)?'<div class="center">'+musicVinyl()+'</div>'+musicButton(t):t&&!videoId(t)?'<div class="center">'+spotifyApp(t,'vinyl','Pusti pjesmu u aplikaciji Spotify','<span class="vinyl-center">▶</span>')+'<span class="small muted">Dodirni ploču za slušanje u aplikaciji Spotify.'+(dj?'':' Pazi, ondje može pisati godina!')+'<br>Nemaš aplikaciju? '+spotifyWeb(t)+'</span></div>':'<div class="vinyl"><div class="vinyl-center">♫</div></div>'+(t?'<p class="center small muted">Pjesmu pušta voditelj.</p>':''))+'<div><h2 class="track-title">'+esc(t?t.title:'Koja je godina?')+'</h2><p class="track-artist">'+esc(t?t.artist:'Poslušaj pjesmu koju pušta DJ.')+'</p></div>'+(dj?'<div class="audio-box"><strong>DJ — pusti ovu pjesmu svima</strong><span class="muted small">Zvuk ide samo s tvog uređaja. Ne pokazuj drugima svoj zaslon.</span><details class="details"><summary>Pusti svoju datoteku</summary><input type="file" id="audiofile" accept="audio/*"><audio id="audio" controls preload="none"></audio></details></div>':me.submitted?'<div class="notice center">✓ Tvoj odgovor: <strong>'+me.guess+'</strong>. Čekamo ostale igrače.</div>':'<div><label class="label center" for="year">Koje je godine pjesma objavljena?</label><div class="guess-grid">'+btn('−','minus','secondary')+'<input id="year" type="number" inputmode="numeric" min="1900" max="2100" value="'+guess+'">'+btn('+','plus','secondary')+'</div><input id="slider" type="range" min="1950" max="'+Math.max(maxYear,guess)+'" value="'+Math.max(1950,guess)+'"><div class="range-label"><span>1950</span><span>'+Math.max(maxYear,guess)+'</span></div></div>'+btn('Potvrdi '+guess+'.','guess','full'))+(room.isHost?'<div class="divider"></div><div id="reveal">'+revealButton()+'</div>':'')+'<div id="error" class="error" role="alert"></div></section>';
}
function renderRoom(){
 // While a round is open, other players' answers only touch the counters. Rebuilding the card
 // would close the on-screen keyboard of someone typing and interrupt the DJ's audio.
 const key=[room.code,room.phase,room.round,room.players[room.me].submitted].join();
 if(room.phase==='guess'&&key===renderedKey){
  app.querySelector('#players').outerHTML=playerList();app.querySelector('#answers').textContent=answerCount();
  const reveal=app.querySelector('#reveal');if(reveal)reveal.innerHTML=revealButton();return;
 }
 renderedKey=key;
 if(audioURL){URL.revokeObjectURL(audioURL);audioURL=null}
 app.innerHTML='<div class="room-top"><div><span class="eyebrow">'+esc(labels[room.phase])+'</span><h1>Soba <span class="room-code">'+room.code+'</span></h1></div>'+btn('Napusti','leave','ghost')+'</div><div class="room-layout">'+gameCard()+playerList()+'</div>'+timeline();
 if(room.phase==='guess'&&room.round!==guessRound){guessRound=room.round;guess=1985;syncGuess()}
 const y=app.querySelector('#year'),s=app.querySelector('#slider');if(y)y.addEventListener('input',()=>{guess=Number(y.value);syncGuess(false)});if(s)s.addEventListener('input',()=>{guess=Number(s.value);syncGuess()});
 const f=app.querySelector('#audiofile');if(f)f.addEventListener('change',()=>{const file=f.files[0];if(!file)return;music.pause();const player=document.querySelector('#audio');if(audioURL)URL.revokeObjectURL(audioURL);audioURL=URL.createObjectURL(file);player.src=audioURL;player.play().catch(()=>{})});
}
function syncGuess(updateInput=true){const y=app.querySelector('#year'),s=app.querySelector('#slider'),b=app.querySelector('[data-action=guess]');if(y&&updateInput)y.value=guess;if(s)s.value=Math.max(1950,Math.min(Number(s.max),guess));if(b){b.textContent='Potvrdi '+guess+'.';b.disabled=!Number.isInteger(guess)||guess<1900||guess>2100;}}
function setRoom(result){const next=JSON.stringify(result);if(next===lastJSON)return;lastJSON=next;room=result;if(guessRound!==room.round){guess=1985;guessRound=room.round}renderRoom();syncPlayer();if(room.phase==='reveal')setup.remember(room.timeline)}
async function refresh(){if(polling||busy||!room)return;polling=true;const code=room.code,started=epoch;try{const r=await api.state(code,token);if(started===epoch&&room?.code===code){ // Ignore a response older than the player's own action.
  conn.classList.toggle('online',api.online);conn.innerHTML='<span class="dot"></span> '+(api.online?'Multiplayer':'Lokalni demo');setRoom(r)}}catch(e){conn.classList.remove('online');conn.innerHTML='<span class="dot"></span> Veza prekinuta'}finally{polling=false}}
function startPoll(){clearInterval(pollId);pollId=setInterval(refresh,api.online?2000:700)}
async function doAction(act,payload={}){if(busy||!room)return;busy=true;const started=++epoch;const b=app.querySelector('[data-action="'+act+'"]');if(b)b.disabled=true;try{let r=await api.action(room.code,token,act,payload);if(started===epoch)setRoom(r)}catch(e){err(e);if(b)b.disabled=false}finally{busy=false}}
async function copy(v){try{await navigator.clipboard.writeText(v);msg('Kopirano!')}catch{prompt('Kopiraj:',v)}}
app.addEventListener('click',async ev=>{const b=ev.target.closest('[data-action]');if(!b)return;const act=b.dataset.action;
 if(act==='tab-create'||act==='tab-join'){tab=act.slice(4);renderHome();return}if(act==='leave'){leave();return}if(!room)return;
 if(act==='share'){const u=new URL(location.href);u.searchParams.set('room',room.code);if(navigator.share){try{await navigator.share({title:'SoundEra',text:'Pridruži se sobi '+room.code,url:u.href});return}catch(e){if(e.name==='AbortError')return}}copy(u.href);return}
 if(act==='music'){if(music.status()==='error'){music.hide();syncPlayer()}else music.toggle();return}
 if(act==='copy-code'){copy(room.code);return}
 if(act==='minus'||act==='plus'){guess=Math.max(1900,Math.min(2100,guess+(act==='plus'?1:-1)));syncGuess();return}
 if(act==='guess'){doAction('guess',{year:guess,round:room.round});return}
 if(act==='reveal'&&!guessers().every(p=>p.submitted)&&!confirm('Nisu svi odgovorili. Otkriti godinu?'))return;
 doAction(act);
});
window.addEventListener('storage',()=>{if(!api.online)refresh()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
renderHome();
// Keep the song database fresh in the background. Only the create-room form reacts to it.
let refreshed=0;
async function refreshLibrary(){
 if(Date.now()-refreshed<10*60000)return;
 refreshed=Date.now();if(await library.refresh()&&!room&&!ownDeck)redrawSongs?.();
}
refreshLibrary();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLibrary()});
async function resume(session){
 if(room||busy)return;
 try{const r=await api.state(session.code,session.token);if(room||busy)return;token=session.token;setRoom(r);remember();startPoll()}
 catch(e){if(!e.transient)dropSession();else if(!room&&!busy){msg('Veza nije uspjela. Pokušavam vratiti sobu '+session.code+'…');setTimeout(resume,3000,session)}}
}
const session=loadSession();if(session&&(!joinCode||joinCode===session.code))resume(session);
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
