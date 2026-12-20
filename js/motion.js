// Animations réduites (point 97). Les changements d'état restent visibles : une LED s'allume, un servo prend son angle,
// un moteur affiche sa vitesse. Seuls les mouvements décoratifs et les clignotements rapides disparaissent.
const calmMode=()=>prefs.motion==='reduce'||prefs.motion!=='full'&&typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
function applyMotion(){
 document.body.classList.toggle('calm',calmMode())
 document.body.classList.toggle('fullMotion',prefs.motion==='full')
}
// Plus de trois éclats par seconde peuvent gêner, voire déclencher une crise. Une LED qui change d'état
// six fois en une seconde garde un éclairage fixe, à mi-puissance, tant qu'elle clignote aussi vite.
const flashWindow=1000,flashLimit=6
function steadyLight(log,id,on,now){
 const h=log.get(id)||{on,changes:[]}
 if(h.on!==on){h.changes.push(now);h.on=on}
 while(h.changes.length&&now-h.changes[0]>flashWindow)h.changes.shift()
 log.set(id,h)
 return h.changes.length>=flashLimit
}
const flashLog=new Map()
function calmLights(values,now=performance.now()){
 const out={...values}
 for(const p of parts)if(p.type==='led'&&steadyLight(flashLog,p.id,(values[p.id]||0)>.05,now))out[p.id]=.5
 return out
}
function installMotion(){
 applyMotion()
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',applyMotion)
 // lights() reçoit la luminosité calculée ; en mode calme, les clignotements rapides deviennent un éclairage fixe.
 const base=lights
 lights=function(values={}){return base(calmMode()&&vm?calmLights(values):values)}
}
