// Équations nodales. La tension d'une branche ouverte reste indéfinie.
function solveNodes(fixed,edges){
 const known=new Map(fixed),neighbors=new Map()
 for(const {a,b} of edges){
  if(!neighbors.has(a))neighbors.set(a,[])
  if(!neighbors.has(b))neighbors.set(b,[])
  neighbors.get(a).push(b);neighbors.get(b).push(a)
 }
 const queue=[...fixed.keys()],reached=new Set(queue)
 for(const node of queue)for(const peer of neighbors.get(node)||[])if(!reached.has(peer)){queue.push(peer);reached.add(peer)}
 const nodes=queue.filter(n=>!fixed.has(n)),index=new Map(nodes.map((n,i)=>[n,i])),N=nodes.length
 const A=nodes.map(()=>new Float64Array(N+1))
 for(const {a,b,r,drop=0} of edges){
  if(a===b||!reached.has(a))continue
  for(const [x,y,sign] of [[a,b,1],[b,a,-1]]){
   if(!index.has(x))continue
   const i=index.get(x),g=1/Math.max(.00001,r)
   A[i][i]+=g
   if(fixed.has(y))A[i][N]+=g*fixed.get(y)
   else A[i][index.get(y)]-=g
   A[i][N]+=sign*g*drop
  }
 }
 for(let i=0;i<N;i++){
  const pivot=A[i][i]
  if(Math.abs(pivot)<1e-14)continue
  for(let k=i;k<=N;k++)A[i][k]/=pivot
  for(let j=0;j<N;j++)if(j!==i&&A[j][i]){
   const m=A[j][i]
   for(let k=i;k<=N;k++)A[j][k]-=A[i][k]*m
  }
 }
 nodes.forEach((name,i)=>known.set(name,A[i][N]))
 return known
}
function forwardDrop(p){
 const c=p.color||'#f3262c'
 const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))
 return b>=Math.max(r,g)?3:g>r?2.2:r>g*1.6?1.9:2.05
}
// Mauvais contact (point 33) : résistance d'un fil, rangée dans lab.contacts sous « borne|borne ».
function contactKey(w){return w[0]+'|'+w[1]}
function contactOhm(w,config){
 const list=config?.contacts,o=list&&+(list[contactKey(w)]??list[w[1]+'|'+w[0]])
 return o>0?Math.min(1e7,o):0
}
// Seuils d'entrée des fiches techniques (point 40), en volts.
const logicLevels={
 esp32:{name:'ESP32 · 3,3 V',vcc:3.3,low:.825,high:2.475,rule:'0,25 et 0,75 × VDD'},
 avr:{name:'ATmega328P · 5 V',vcc:5,low:1.5,high:3,rule:'0,3 et 0,6 × VCC'},
 rp2040:{name:'RP2040 · 3,3 V',vcc:3.3,low:.8,high:2,rule:'0,8 V et 2,0 V'},
 hc:{name:'Logique 74HC · 4,5 V',vcc:4.5,low:1.35,high:3.15,rule:'1,35 V et 3,15 V'},
 hct:{name:'Logique 74HCT · 5 V',vcc:5,low:.8,high:2,rule:'0,8 V et 2,0 V (TTL)'}
}
function logicFamily(type){
 if(['uno','nano','mega','tiny'].includes(type))return 'avr'
 if(type==='pico')return 'rp2040'
 if(/^(esp|s2|s3|c3|c5|c6|h2|p4|c61|s31)/.test(String(type)))return 'esp32'
 return ''
}
// Lecture d'une entrée : 1, 0, ou null dans la zone indéterminée.
function logicRead(v,family){
 const f=logicLevels[family]
 if(!f||!Number.isFinite(v))return null
 return v>=f.high?1:v<=f.low?0:null
}
// Diodes du catalogue : tension dans le sens passant, et tension inverse des diodes Zener.
const diodeKinds={si:{name:'Silicium',drop:.7},schottky:{name:'Schottky',drop:.3},zener33:{name:'Zener 3,3 V',drop:.7,back:3.3},zener51:{name:'Zener 5,1 V',drop:.7,back:5.1}}
const diodeKind=p=>diodeKinds[p.kind]||diodeKinds.si
// Une bobine coupée sans diode fait monter la tension : au-delà, le contact ou le transistor qui s'ouvre laisse passer un arc.
const coilBreak=40
// opts.extra : branches ajoutées (charge, sonde, contact). opts.skip : pièces retirées.
// opts.maxIter : nombre d'essais de l'état des diodes.
function calculateCircuit(fixed,root,clock,capState,opts={}){
 const branch=(p,a,b,r,drop=0)=>({id:p.id,a:root(p.id+':'+a),b:root(p.id+':'+b),r,drop})
 const resist=(opts.extra||[]).map(e=>({drop:0,...e})),diodes=[],caps=[],coils=[],skip=opts.skip
 for(const p of parts){
  if(skip?.has(p.id))continue
  if(p.type==='res')resist.push(branch(p,'1','2',Math.max(.001,p.value*(1+(p.tolerance||0)/100))))
  if(p.type==='led')diodes.push({...branch(p,'A','K',.0001,forwardDrop(p)),light:true})
  if(p.type==='diode'){
   const kind=diodeKind(p)
   diodes.push(branch(p,'A','K',.0001,kind.drop))
   if(kind.back)diodes.push({...branch(p,'K','A',.0001,kind.back),sign:-1})
  }
  if(p.type==='inductor'){
   // Le courant d'avant continue : L / dt en série avec la résistance du fil.
   const old=capState[p.id]||{i:0,t:0},dt=opts.snap?.001:Math.max(.00001,clock-old.t),k=(p.inductance||100)/dt
   const item=branch(p,'1','2',k+Math.max(.01,p.ohms||70),-k*old.i)
   resist.push(item);coils.push({item,old,dt})
   diodes.push({...branch(p,'1','2',.0001,coilBreak),arc:true},{...branch(p,'2','1',.0001,coilBreak),arc:true})
  }
  if(p.type==='capacitor'){
   const old=capState[p.id]||{v:0,t:0}
   const dt=Math.max(.00001,clock-old.t)
   const item=branch(p,'1','2',dt*1000/(p.capacitance||100),old.v)
   resist.push(item);caps.push(item)
  }
 }
 // Les diodes partent bloquées. Une diode passante reste si son courant est direct ;
 // une diode bloquée passe si sa tension dépasse le seuil.
 const diff=e=>volts.get(e.a)-volts.get(e.b)
 const state=d=>{const f=diff(d)-d.drop;return on.has(d)?f>-1e-8:f>0}
 const same=(x,y)=>x.size===y.size&&[...x].every(d=>y.has(d))
 let on=new Set(),volts=solveNodes(fixed,resist),settled=!diodes.length,next=on,tried=false
 for(let j=0;j<(opts.maxIter??12)&&!settled;j++){
  next=new Set(diodes.filter(state))
  if(same(next,on)){
   // Une chaîne de LED en série n'a pas de tension entre deux diodes bloquées : on l'essaie passante une fois.
   const trial=tried?[]:diodes.filter(d=>!on.has(d)&&Number.isNaN(diff(d)))
   tried=true
   if(trial.length){
    const test=new Set([...on,...trial]),before=volts
    volts=solveNodes(fixed,[...resist,...test])
    const keep=trial.filter(d=>(diff(d)-d.drop)/d.r>=1e-9)
    if(keep.length){on=new Set([...on,...keep]);volts=solveNodes(fixed,[...resist,...on]);continue}
    volts=before
   }
   settled=true;break
  }
  on=next
  volts=solveNodes(fixed,[...resist,...on])
 }
 if(!settled){
  next=new Set(diodes.filter(state))
  settled=same(next,on)
 }
 const currents={},out={},flows=new Map(),coilsNow=[]
 let total=0
 for(const e of [...resist,...diodes]){
  // Deux sorties idéales n'imposent aucun courant physique calculable.
  if(diodes.includes(e)&&on.has(e)&&fixed.has(e.a)&&fixed.has(e.b)){
   if(!e.arc)currents[e.id]=null
   continue
  }
  const i=diodes.includes(e)&&!on.has(e)?0:(diff(e)-e.drop)/e.r||0
  if(!e.arc&&currents[e.id]!==null)currents[e.id]=(currents[e.id]||0)+(e.sign||1)*i
  flows.set(e.a,(flows.get(e.a)||0)+i);flows.set(e.b,(flows.get(e.b)||0)-i)
 }
 for(const [net,value] of fixed)if(value>0)total+=Math.max(0,flows.get(net)||0)
 for(const e of caps)if(Number.isFinite(diff(e)))capState[e.id]={v:diff(e),t:clock}
 for(const {item,old,dt} of coils){
  const i=currents[item.id]
  if(!Number.isFinite(i))continue
  // Pic à la coupure : la bobine pousse son courant, sa tension s'inverse. Mesuré avant que le courant ait eu le temps de baisser.
  const back=v=>Math.max(0,-Math.sign(old.i)*(v.get(item.a)-v.get(item.b)))||0
  const snap=!opts.snap&&dt>.01&&Math.abs(old.i)>1e-5?calculateCircuit(fixed,root,clock,{...capState,[item.id]:old},{...opts,snap:true}).volts:null
  const jump=snap?back(snap):dt<=.01?back(volts):0
  coilsNow.push([item.id,{i,t:clock,peak:Math.max(old.peak||0,jump)}])
 }
 for(const [id,state] of coilsNow)capState[id]=state
 for(const d of diodes)if(d.light)out[d.id]=currents[d.id]===null?1:Math.max(0,Math.min(1,currents[d.id]/.008))
 const result={volts,currents,out,total}
 // Point 39 : diodes qui changent encore d'état, ou tension impossible sur une borne.
 if(!settled)result.unstable=[...new Set(diodes.filter(d=>on.has(d)!==next.has(d)).map(d=>d.id))]
 const bad=[...resist,...diodes].filter(e=>e.id&&[e.a,e.b].some(n=>volts.has(n)&&!Number.isFinite(volts.get(n)))).map(e=>e.id)
 if(bad.length)result.bad=[...new Set(bad)]
 return result
}
function electroPanel(){
 panel('Réglages électriques',pair(input('bits','Résolution ADC (bits)',lab.bits||12,'number','min="1" max="16"'),input('reference','Référence ADC (V)',lab.reference||logicVoltage(),'number','step=".1"'))+
  pair(input('pwmHz','Fréquence PWM (Hz)',lab.pwmHz||50,'number'),input('bounce','Rebonds (ms)',lab.bounce||0,'number'))+
  pair(input('limit','Limite totale (mA, 0 = aucune)',lab.limit||0,'number'),input('tolerance','Tolérance des résistances (%)',lab.tolerance||0,'number'))+
  note('Limite et tolérances sont des approximations pédagogiques. Appliquer relance un tirage de chaque résistance.')+
  action('startCalc','Appliquer et simuler','play','primary')+'<div id="calcSummary"></div>')
 $('startCalc').onclick=()=>{
  const bound=(key,min,max)=>Math.max(min,Math.min(max,Number(val(key))||0))
  lab.bits=Math.round(bound('bits',1,16));lab.reference=bound('reference',.1,100);lab.pwmHz=bound('pwmHz',1,1000);lab.bounce=bound('bounce',0,200);lab.limit=bound('limit',0,10000);lab.tolerance=bound('tolerance',0,50)
  for(const p of parts.filter(p=>p.type==='res'))p.tolerance=(Math.random()*2-1)*lab.tolerance
  changed();closePanel();$('run').click()
 }
 $('calcSummary').innerHTML=parts.filter(p=>p.type==='res').map(p=>note(tag(p)+' · '+(p.value*(1+(p.tolerance||0)/100)).toFixed(2)+' Ω')).join('')
}
function multiPanel(){
 const boards=parts.filter(isBoard)
 panel('Programmes des cartes',note('La carte active utilise l’éditeur. Chaque autre carte a son propre programme, en C++ ou en MicroPython. Les cartes partagent les fils, le réseau et le temps simulé.')+
  boards.map(p=>p===controller()?note(partLabel(p)+' · active'):'<div class="pair">'+check('enable'+p.id,partLabel(p),p.enabled)+pick('lang'+p.id,'Langage',[['ino','C++ (Arduino)'],['py','MicroPython']],p.python?'py':'ino')+'</div><textarea aria-label="'+esc('Programme de '+partLabel(p))+'" class="boardCode" spellcheck="false" autocapitalize="off" autocorrect="off" id="src'+p.id+'">'+esc(p.source||'void setup() {\n}\n\nvoid loop() {\n  delay(10);\n}')+'</textarea>').join('')+
  pair(action('setMulti','Enregistrer','save','primary'),action('multiNet','Écran Réseau','wifi'))+note('Le moniteur série de chaque carte se lit dans l’écran Réseau.'),true)
 $('multiNet').onclick=()=>netPanel('cartes')
 $('setMulti').onclick=()=>{
  for(const p of boards)if(p!==controller()){p.enabled=$('enable'+p.id).checked;p.source=val('src'+p.id);p.python=val('lang'+p.id)==='py'}
  closePanel();changed()
 }
}
