// The host's YouTube player, out of sight unless the host wants to see it, because the video gives the
// song away. It lives outside #app so that re-rendering the room never reloads
// the iframe: music keeps playing through the reveal, and iOS keeps its permission to play sound.
let api,player,ready=false,current=null,wantPlay=false,state='loading',watchdog,notify=()=>{};
const box=document.querySelector('#player');
let wanted=false;
// Hidden with CSS and never with display:none, which would stop the music. When a phone demands a tap
// inside the player, it has to appear.
const sync=()=>{if(!box)return;const visible=wanted||state==='blocked';box.classList.toggle('offstage',!visible);box.inert=!visible};
export const visible=()=>wanted;
export function setVisible(v){wanted=v;sync()}
sync();
const set=s=>{if(s!==state){state=s;sync();notify(s)}};
export const status=()=>state;
export const onStatus=fn=>{notify=fn};
export function prepare(){
 return api??=new Promise((resolve,reject)=>{
  window.onYouTubeIframeAPIReady=resolve;
  const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';
  s.onerror=()=>{api=undefined;s.remove();reject(Error('YouTube nije dostupan.'))};
  document.head.append(s);
 });
}
function changed({data}){
 if(!current)return;
 if(data===1){clearTimeout(watchdog);set('playing')}
 else if(data===3){clearTimeout(watchdog);if(state!=='playing')set('loading')}
 else if(data===2)set('paused');
 else if(data===0||data===5)set('ready');
}
export async function show(id){
 if(id===current)return;
 if(!box){set('error');return} // A cached older index.html.
 clearTimeout(watchdog);current=id;wantPlay=false;box.hidden=false;set('loading');
 try{await prepare()}catch{if(current===id){set('error');current=null;box.hidden=true}return}
 if(current!==id)return;
 if(ready){player.cueVideoById(id);return}
 if(player)return; // Still starting; onReady cues whatever is current by then.
 player=new window.YT.Player('yt',{host:'https://www.youtube-nocookie.com',width:'100%',height:'100%',videoId:id,
  playerVars:{playsinline:1,rel:0},events:{
   onReady(){ready=true;if(!current)return;if(current!==id)player.cueVideoById(current);set('ready');if(wantPlay)play()},
   onStateChange:changed,
   onError(){clearTimeout(watchdog);if(current)set('error')}}});
}
export function hide(){
 clearTimeout(watchdog);current=null;wantPlay=false;if(box)box.hidden=true;
 if(ready)player.stopVideo();
}
function play(){
 wantPlay=false;player.playVideo();
 // Some phones only allow sound after a tap inside the player itself.
 clearTimeout(watchdog);watchdog=setTimeout(()=>{if(state!=='playing')set('blocked')},4000);
}
export const pause=()=>{if(ready)player.pauseVideo()};
export function toggle(){
 if(state==='playing')pause();
 else if(ready)play();
 else wantPlay=true;
}
