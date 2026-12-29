// Chooses the songs for a game: criteria first, then songs that have not been played yet.
import {shuffle} from './engine.js';
export const MIN_SONGS=5;
const regionOf={HR:'exyu',BA:'exyu',RS:'exyu',SI:'exyu',ME:'exyu',MK:'exyu',XK:'exyu',GB:'uk',IE:'uk',US:'na',CA:'na',
 ...Object.fromEntries('SE NO DK FI IS FR DE AT CH IT ES PT NL BE LU PL CZ SK HU RO BG GR CY MT TR UA RU EE LV LT AL'.split(' ').map(c=>[c,'eu'])),
 ...Object.fromEntries('MX BR AR CO CL PE VE CU PR DO UY PA'.split(' ').map(c=>[c,'latin']))};
const genreOf={rock:'rock',pop:'pop',metal:'metal',soul:'soul',rnb:'soul',disco:'dance',electronic:'dance',dance:'dance',hiphop:'hiphop',latin:'latin',folk:'folk'};
export const facets={
 regions:{title:'Regija izvođača',labels:{exyu:'Hrvatska i ex-Yu',uk:'UK i Irska',na:'SAD i Kanada',eu:'Ostatak Europe',latin:'Latinska Amerika',other:'Ostatak svijeta'},of:t=>t.country?regionOf[t.country]??'other':null},
 genres:{title:'Žanr',labels:{pop:'Pop',rock:'Rock',metal:'Metal',dance:'Dance i disco',soul:'Soul, funk i R&B',hiphop:'Hip-hop',latin:'Latino',folk:'Folk i country'},of:t=>genreOf[t.genre]??null},
 languages:{title:'Jezik',labels:{exyu:'Hrvatski i srodni',en:'Engleski',it:'Talijanski',es:'Španjolski',fr:'Francuski',de:'Njemački',other:'Ostali'},of:t=>t.language??null},
 levels:{title:'Poznatost',labels:{1:'Veliki hitovi',2:'Poznate pjesme',3:'Za znalce'},of:t=>t.level?String(t.level):null},
 events:{title:'Natjecanje',labels:{eurovision:'Eurovizija'},of:t=>t.contest?'eurovision':null}
};
export const noFilter=()=>({from:null,to:null,...Object.fromEntries(Object.keys(facets).map(k=>[k,[]]))});
export const presets=[
 {id:'all',name:'Sve pjesme'},
 {id:'hits',name:'Najveći hitovi',levels:['1']},
 {id:'experts',name:'Za znalce',levels:['3']},
 {id:'exyu',name:'Domaći hitovi',regions:['exyu']},
 {id:'oldies',name:'Zlatni hitovi (do 1979.)',to:1979},
 {id:'80s',name:'Osamdesete',from:1980,to:1989},
 {id:'90s',name:'Devedesete',from:1990,to:1999},
 {id:'00s',name:'Dvijetisućite',from:2000,to:2009},
 {id:'new',name:'Novi hitovi (od 2010.)',from:2010},
 {id:'rock',name:'Rock i metal',genres:['rock','metal']},
 {id:'pop',name:'Pop',genres:['pop']},
 {id:'dance',name:'Dance i disco',genres:['dance']},
 {id:'soul',name:'Soul, funk i R&B',genres:['soul']},
 {id:'hiphop',name:'Hip-hop',genres:['hiphop']},
 {id:'eurovision',name:'Eurovizija',events:['eurovision']}
].map(({id,name,...f})=>({id,name,filter:{...noFilter(),...f}}));

export const matching=(songs,f)=>songs.filter(t=>(f.from===null||t.year>=f.from)&&(f.to===null||t.year<=f.to)
 &&Object.keys(facets).every(k=>!f[k].length||f[k].includes(facets[k].of(t))));
// How many songs each choice would offer, given the other criteria.
export function counts(songs,f,name){
 const out={};for(const t of matching(songs,{...f,[name]:[]})){const v=facets[name].of(t);if(v)out[v]=(out[v]??0)+1}return out;
}
// Only known criteria survive, so a saved game type cannot break the form.
export function cleanFilter(f){
 const year=v=>Number.isInteger(v)?v:null,out={...noFilter(),from:year(f?.from),to:year(f?.to)};
 for(const k of Object.keys(facets))if(Array.isArray(f?.[k]))out[k]=f[k].filter(v=>v in facets[k].labels);
 return out;
}
export const songKey=t=>t.title+' – '+t.artist;
// Unplayed songs come first, in random order; after that those played longest ago.
export function pickSongs(songs,count,played){
 const age=new Map(played.map((k,i)=>[k,i]));
 return shuffle(songs).sort((a,b)=>(age.get(songKey(a))??-1)-(age.get(songKey(b))??-1)).slice(0,count);
}
export const addPlayed=(played,songs)=>{
 const keys=songs.map(songKey);return [...played.filter(k=>!keys.includes(k)),...keys].slice(-2000);
};
