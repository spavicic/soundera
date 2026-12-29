// Chooses the songs for a game: criteria first, then songs that have not been played yet.
import {shuffle} from './engine.js';
export const MIN_SONGS=5;
const regionOf={HR:'exyu',BA:'exyu',RS:'exyu',SI:'exyu',ME:'exyu',MK:'exyu',XK:'exyu',GB:'uk',IE:'uk',US:'na',CA:'na',
 ...Object.fromEntries('SE NO DK FI IS FR DE AT CH IT ES PT NL BE LU PL CZ SK HU RO BG GR CY MT TR UA RU EE LV LT AL'.split(' ').map(c=>[c,'eu'])),
 ...Object.fromEntries('MX BR AR CO CL PE VE CU PR DO UY PA'.split(' ').map(c=>[c,'latin']))};
const genreOf={rock:'rock',pop:'pop',soul:'soul',disco:'soul',rnb:'soul',hiphop:'beat',electronic:'beat'};
export const regions={exyu:'Hrvatska i ex-Yu',uk:'UK i Irska',na:'SAD i Kanada',eu:'Ostatak Europe',latin:'Latino',other:'Ostatak svijeta'};
export const genres={pop:'Pop',rock:'Rock',soul:'Soul, disco i R&B',beat:'Hip-hop i elektronika'};
const facet={
 regions:t=>t.country?regionOf[t.country]??'other':null,
 genres:t=>t.genre?genreOf[t.genre]??null:null
};
export const noFilter=()=>({from:null,to:null,regions:[],genres:[]});
export const presets=[
 {id:'all',name:'Sve pjesme'},
 {id:'exyu',name:'Domaći hitovi',regions:['exyu']},
 {id:'oldies',name:'Zlatni hitovi (do 1979.)',to:1979},
 {id:'80s',name:'Osamdesete',from:1980,to:1989},
 {id:'90s',name:'Devedesete',from:1990,to:1999},
 {id:'00s',name:'Dvijetisućite',from:2000,to:2009},
 {id:'new',name:'Novi hitovi (od 2010.)',from:2010},
 {id:'rock',name:'Rock',genres:['rock']},
 {id:'pop',name:'Pop',genres:['pop']},
 {id:'soul',name:'Soul, disco i R&B',genres:['soul']}
].map(({id,name,...f})=>({id,name,filter:{...noFilter(),...f}}));

export const matching=(songs,f)=>songs.filter(t=>(f.from===null||t.year>=f.from)&&(f.to===null||t.year<=f.to)
 &&(!f.regions.length||f.regions.includes(facet.regions(t)))&&(!f.genres.length||f.genres.includes(facet.genres(t))));
// How many songs each choice would offer, given the other criteria.
export function counts(songs,f,name){
 const out={};for(const t of matching(songs,{...f,[name]:[]})){const v=facet[name](t);if(v)out[v]=(out[v]??0)+1}return out;
}
export const has=(songs,name)=>songs.some(t=>facet[name](t));
export const songKey=t=>t.title+' – '+t.artist;
// Unplayed songs come first, in random order; after that those played longest ago.
export function pickSongs(songs,count,played){
 const age=new Map(played.map((k,i)=>[k,i]));
 return shuffle(songs).sort((a,b)=>(age.get(songKey(a))??-1)-(age.get(songKey(b))??-1)).slice(0,count);
}
export const addPlayed=(played,songs)=>{
 const keys=songs.map(songKey);return [...played.filter(k=>!keys.includes(k)),...keys].slice(-2000);
};
