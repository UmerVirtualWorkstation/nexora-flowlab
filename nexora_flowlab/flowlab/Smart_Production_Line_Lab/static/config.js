/* Frontend input defaults and bounds only. Simulation runs in simulation.py. */
(function(root){
'use strict';
const DEFAULTS={times:[35,70,40],arrival:72,buffer:6,duration:60,variation:false,fixture:false,parallel:false,pull:false,limit:5};
function normalize(raw={}){
 const c={...DEFAULTS,...raw};
 const bound=(v,a,b,d)=>Number.isFinite(+v)?Math.min(b,Math.max(a,+v)):d;
 c.times=(Array.isArray(c.times)?c.times:DEFAULTS.times).slice(0,3).map((v,i)=>bound(v,10,180,DEFAULTS.times[i]));
 while(c.times.length<3)c.times.push(DEFAULTS.times[c.times.length]);
 c.arrival=bound(c.arrival,10,180,72);c.buffer=Math.round(bound(c.buffer,0,20,6));
 c.duration=bound(c.duration,15,120,60);c.limit=Math.round(bound(c.limit,1,20,5));
 ['variation','fixture','parallel','pull'].forEach(k=>c[k]=!!c[k]);return c;
}
root.LineConfig={DEFAULTS,normalize};
})(window);
