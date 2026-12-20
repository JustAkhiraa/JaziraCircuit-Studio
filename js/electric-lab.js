// Simulation électrique (points 31 à 40) : charge RC, pont diviseur chargé, mauvais contacts,
// coupure d'une bobine, creux au démarrage, effet de l'instrument, point de repos,
// balayage d'un paramètre, calcul instable, seuils logiques des entrées.

// ── Mise en forme ──────────────────────────────────────────────────────
const fmtNum=(n,d=2)=>Number.isFinite(n)?(+n.toFixed(d)).toLocaleString('fr-FR',{maximumFractionDigits:d}):'—'
function fmtOhm(r){
 if(!Number.isFinite(r))return '—'
 const a=Math.abs(r)
 return a>=1e6?fmtNum(r/1e6,2)+' MΩ':a>=1e3?fmtNum(r/1e3,2)+' kΩ':fmtNum(r,a<10?2:1)+' Ω'
}
const fmtVolt=v=>Number.isFinite(v)?fmtNum(v,Math.abs(v)<.1&&v?3:2)+' V':'—'
function fmtAmp(i){
 if(i==null||!Number.isFinite(i))return '—'
 const a=Math.abs(i)
 if(a<1e-9)return '0 mA'
 return a<1e-5?fmtNum(i*1e6,1)+' µA':fmtNum(i*1000,2)+' mA'
}
const fmtMs=t=>Number.isFinite(t)?(t>=1000?fmtNum(t/1000,3)+' s':fmtNum(t,t<10?2:1)+' ms'):'—'

// ── Réseaux et masse ───────────────────────────────────────────────────
// Réseaux du montage, nommés par les bornes des pièces. Les trous de plaque sont omis,
// les réseaux formés seulement de broches de carte aussi (broches libres).
function namedNets(io){
 const nets=new Map(),ground=groundOf(io)
 for(const p of parts){
  if(breadboardTypes.includes(p.type)||p.type==='jonction')continue
  for(const pin of layoutPins(p)||[]){
   const k=p.id+':'+pin.id,r=io.root(k)
   if(!nets.has(r))nets.set(r,{net:r,refs:[],boardOnly:true})
   const n=nets.get(r);n.refs.push(k)
   if(!isBoard(p))n.boardOnly=false
  }
 }
 return [...nets.values()].filter(n=>!n.boardOnly).map(n=>{
  const own=n.refs.filter(k=>!isBoard(part(k.split(':')[0]))),board=n.refs.filter(k=>isBoard(part(k.split(':')[0])))
  const names=[...board.slice(0,1),...own].slice(0,3).map(pinLabel),hidden=own.length-names.length+Math.min(1,board.length)
  return {...n,ground:n.net===ground,label:names.join(', ')+(hidden>0?' et '+hidden+' autre'+(hidden>1?'s':''):'')}
 })
}
// Masse de référence : le GND d'une carte, sinon une pièce « masse ».
function groundOf(io){
 for(const p of parts.filter(isBoard))for(const pin of pins[p.type]||[])if(pin.label==='GND')return io.root(p.id+':'+pin.id)
 const g=parts.find(p=>p.type==='ground')
 return g?io.root(g.id+':GND'):null
}
// Réseau de mesure : l'état des sorties si la simulation tourne, sinon le repos (condensateurs chargés).
function benchNet(){
 if(typeof vm!=='undefined'&&vm&&typeof io!=='undefined'&&io?.states){
  const down=typeof pressed==='undefined'?new Set():new Set(pressed)
  return network(down,-1,{states:io.states,memory:new Map(io.memory),capState:{...io.capState},now:io.now})
 }
 const n=network(new Set());n.setTime(1e9);return n
}

// ── 37. Point de repos ─────────────────────────────────────────────────
// Circuit continu avant le programme : seules les broches d'alimentation fournissent une tension.
function operatingPoint(){
 const net=network(new Set());net.setTime(1e9)
 let r
 try{r=net.probe()}catch(e){return {error:e.message}}
 const nets=namedNets(net).map(n=>({...n,v:r.volts.get(n.net)}))
 const list=[]
 for(const p of parts){
  const i=r.currents[p.id]
  if(p.type==='res')list.push({id:p.id,i,text:fmtAmp(i)+' · '+fmtNum((i||0)**2*p.value*1000,1)+' mW'})
  if(p.type==='led')list.push({id:p.id,i,text:i===null?'Reliée à deux sorties, sans résistance':i>1e-6?'Allumée · '+fmtAmp(i):'Éteinte'})
  if(p.type==='diode')list.push({id:p.id,i,text:i===null?'Reliée à deux sorties, sans résistance':Math.abs(i)>1e-6?'Passante · '+fmtAmp(i):'Bloquée'})
  if(p.type==='inductor')list.push({id:p.id,i,text:fmtAmp(i)+' · '+(p.inductance||100)+' mH'})
  if(p.type==='capacitor'){
   const v=r.volts.get(net.root(p.id+':1'))-r.volts.get(net.root(p.id+':2'))
   list.push({id:p.id,v,text:Number.isFinite(v)?'Chargé à '+fmtVolt(v):'Non relié'})
  }
 }
 wires.forEach((w,i)=>{if(r.currents['w'+i]!=null)list.push({id:'w'+i,i:r.currents['w'+i],text:'Mauvais contact · '+fmtAmp(r.currents['w'+i])+' · chute '+fmtVolt(r.currents['w'+i]*contactOhm(w,lab))})})
 return {nets,parts:list,total:r.total,doubt:[...(r.unstable||[]),...(r.bad||[])]}
}

// ── 32 et 36. Charge branchée sur un point ─────────────────────────────
// Tension d'un point avec une résistance r vers la masse (charge ou instrument).
function loadedVoltage(net,point,r,ground=groundOf(net)){
 return net.probe([{id:'charge',a:point,b:ground,r}]).volts.get(point)
}
// Tension à vide, résistance de sortie vue du point (Thévenin) et courbe selon la charge.
function loadAnalysis(net,point,loads=[]){
 const ground=groundOf(net)
 if(!ground)return {error:'Aucune masse : relie le GND de la carte au circuit.'}
 if(point===ground)return {error:'Ce point est la masse : choisis un autre point.'}
 const v0=net.probe().volts.get(point)
 if(!Number.isFinite(v0))return {error:'Ce point est en l’air : aucune tension ne l’atteint.'}
 const test=1e4,v1=loadedVoltage(net,point,test,ground)
 const rth=Math.abs(v1)>1e-9?test*(v0/v1-1):NaN
 return {v0,rth:Math.max(0,rth),ground,points:loads.map(r=>({r,v:loadedVoltage(net,point,r,ground)}))}
}
const meterList=[['Multimètre numérique',10e6],['Oscilloscope, sonde ×10',10e6],['Oscilloscope, sonde ×1',1e6],['Voltmètre à aiguille, 20 kΩ/V sur 10 V',2e5]]
function probeEffect(net,point,extra=[]){
 const a=loadAnalysis(net,point)
 if(a.error)return a
 const rows=[...meterList,...extra].map(([name,r])=>{
  const v=loadedVoltage(net,point,r,a.ground)
  return {name,r,v,error:a.v0?100*(v-a.v0)/a.v0:0}
 })
 return {...a,rows}
}
const logSpace=(a,b,n)=>Array.from({length:n},(_,i)=>a*(b/a)**(i/(n-1)))

// ── 31. Charge RC ──────────────────────────────────────────────────────
// Thévenin vu du condensateur, puis charge simulée pas à pas par le même calcul que la simulation.
function rcStep(net,capId,steps=100){
 const cap=part(capId),a=net.root(capId+':1'),b=net.root(capId+':2'),skip=new Set([capId])
 const open=net.probe([],skip),vth=open.volts.get(a)-open.volts.get(b)
 if(!Number.isFinite(vth))return {error:'Une borne du condensateur est en l’air. Relie-le à une résistance et à la masse.'}
 if(Math.abs(vth)<1e-6)return {error:'Aucune tension ne charge ce condensateur. Relie la résistance à 3V3 ou 5V, ou lance la simulation si une sortie du programme le charge.'}
 const short=net.probe([{id:'court',a,b,r:1e-3}],skip),isc=(short.volts.get(a)-short.volts.get(b))/1e-3
 const rth=Math.abs(isc)>1e-12?vth/isc-1e-3:Infinity
 if(!(rth>.01)||!Number.isFinite(rth))return {error:'Aucune résistance ne limite la charge : ajoute une résistance en série.'}
 const C=(cap.capacitance||100)*1e-6,tau=rth*C*1000,dt=tau/steps
 const {fixed,extra}=net.prepared(),state={[capId]:{v:0,t:0}},samples=[{t:0,v:0}]
 for(let k=1;k<=5*steps;k++){
  const r=calculateCircuit(fixed,net.root,k*dt,state,{extra})
  samples.push({t:k*dt,v:r.volts.get(a)-r.volts.get(b)})
 }
 const expect=t=>vth*(1-Math.exp(-t/tau))
 return {vth,rth,tau,C,samples,expect,atTau:{sim:samples[steps].v,exp:expect(tau)}}
}

// ── 34. Coupure d'une bobine ───────────────────────────────────────────
// Bobine (l en mH, r en Ω) alimentée sous v par un transistor qui s'ouvre à t = 0.
// Sans diode, la tension du transistor monte jusqu'à son claquage (clamp).
// Avec diode de roue libre, elle reste à v + vd et le courant décroît lentement.
function coilSwitchOff({v=5,l=100,r=70,clamp=40,vd=.7}={}){
 const L=l/1000,i0=v/r,tau=L/r*1000,energy=.5*L*i0*i0
 const one=diode=>{
  const stop=diode?vd:Math.max(.1,clamp-v),peak=diode?v+vd:Math.max(v,clamp)
  const tOff=tau*Math.log(1+i0*r/stop)
  const current=t=>t<0?i0:t>=tOff?0:(i0+stop/r)*Math.exp(-t/tau)-stop/r
  const collector=t=>t<0?0:t<tOff?peak:v
  return {diode,peak,tOff,current,collector,where:diode?'la diode et la bobine':'le transistor, en claquage'}
 }
 return {i0,tau,energy,without:one(false),with:one(true)}
}

// ── 35. Creux au démarrage ─────────────────────────────────────────────
// Alimentation v, résistance interne et des fils rs (Ω), carte qui consomme board (mA).
// Moteur : résistance v / stall, force contre-électromotrice qui monte en tm (ms) vers son régime (run, mA).
// Condensateur : c (µF) avec sa résistance série esr (Ω), déchargé au départ.
function startupDip({kind='motor',v=5,rs=.5,board=80,stall=700,run=120,tm=60,c=470,esr=.1,threshold=2.7}={}){
 const base=board/1000
 let rail,load,span
 if(kind==='motor'){
  const rm=v/Math.max(1,stall)*1000,eRun=Math.max(0,v-run/1000*rm)
  const emf=t=>eRun*(1-Math.exp(-t/tm))
  rail=t=>t<0?v-rs*base:(v-rs*base+rs*emf(t)/rm)/(1+rs/rm)
  load=t=>t<0?0:(rail(t)-emf(t))/rm
  span=6*tm
 }else{
  const steady=v-rs*base,R=rs+esr,tc=R*c*1e-6*1000
  load=t=>t<0?0:steady/R*Math.exp(-t/tc)
  rail=t=>t<0?steady:steady-rs*load(t)
  span=Math.max(.01,6*tc)
 }
 // L'instant 0 fait partie des points : le creux le plus profond s'y trouve.
 const step=span/216,times=[...Array.from({length:24},(_,k)=>-span*.1+k*span*.1/24),...Array.from({length:217},(_,k)=>k*step)]
 const samples=times.map(t=>({t,v:rail(t),i:load(t)}))
 const min=Math.min(...samples.map(s=>s.v)),under=samples.filter(s=>s.t>=0&&s.v<threshold)
 return {samples,min,peak:Math.max(...samples.map(s=>s.i)),threshold,below:under.length?under.at(-1).t-under[0].t+step:0,reset:min<threshold}
}

// ── 38. Balayage d'un paramètre ────────────────────────────────────────
// Champs réglables d'une pièce : [champ, nom, min, max, unité].
function sweepFields(p){
 if(!p)return []
 if(p.type==='res')return [['value','Résistance',1,1e7,'Ω']]
 return (typeof ranges!=='undefined'&&ranges[p.type]||[]).map(([k,name,min,max,,unit])=>[k,name,min,max,unit||''])
}
function sweepValues(a,b,n,log){
 n=Math.max(2,Math.min(60,Math.round(n)||2))
 if(log&&a>0&&b>0)return logSpace(a,b,n)
 return Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1))
}
// Mesure : {kind:'v', ref} (tension d'une borne) ou {kind:'i', id} (courant d'une pièce, en mA).
function sweep(id,field,values,measure){
 const p=part(id),old=p[field],out=[]
 try{
  for(const x of values){
   p[field]=x
   const net=benchNet(),r=net.probe()
   const y=measure.kind==='v'?r.volts.get(net.root(measure.ref)):r.currents[measure.id]==null?NaN:r.currents[measure.id]*1000
   out.push({x,y})
  }
 }finally{p[field]=old}
 return out
}

// ── 40. Seuils logiques ────────────────────────────────────────────────
// Lecture d'une même tension par chaque famille, et par le simulateur (moitié de la tension de la carte).
function thresholdRows(v){
 const rows=Object.entries(logicLevels).map(([key,f])=>({key,name:f.name,low:f.low,high:f.high,vcc:f.vcc,rule:f.rule,read:logicRead(v,key)}))
 for(const vcc of [3.3,5])rows.push({key:'sim'+vcc,name:'Simulateur · carte '+fmtNum(vcc,1)+' V',low:vcc/2,high:vcc/2,vcc,rule:'moitié de la tension',read:+(v>vcc/2)})
 return rows
}

// ── 33. Mauvais contacts ───────────────────────────────────────────────
function contactSet(w,r){
 const list={...(lab.contacts||{})}
 delete list[contactKey(w)];delete list[w[1]+'|'+w[0]]
 if(r>0)list[contactKey(w)]=Math.min(1e7,r)
 lab.contacts=list
}
// Contacts dont le fil n'existe plus : retirés, pour qu'un fil reposé entre les mêmes bornes soit neuf.
function contactPrune(){
 const keep=new Set(wires.flatMap(w=>[contactKey(w),w[1]+'|'+w[0]]))
 const list=Object.entries(lab.contacts||{}).filter(([k])=>keep.has(k))
 if(list.length<Object.keys(lab.contacts||{}).length)lab.contacts=Object.fromEntries(list)
}
function contactList(){
 return wires.map((w,i)=>({w,i,r:contactOhm(w,lab)})).filter(c=>c.r>0)
}

// ── Courbes ────────────────────────────────────────────────────────────
function elTicks(a,b,n=5){
 const span=b-a||1,raw=span/n,mag=10**Math.floor(Math.log10(raw))
 const step=[1,2,2.5,5,10].map(m=>m*mag).find(s=>span/s<=n)||mag*10,out=[]
 for(let v=Math.ceil(a/step-1e-9)*step;v<=b+step*1e-9;v+=step)out.push(+v.toPrecision(10))
 return out
}
// series : [{pts:[[x,y]], color, dash, label}]. Options : x, y (unités), xLog, marks, title.
function elChart(series,o={}){
 // Écran étroit : dessin plus petit, donc texte plus grand une fois mis à l'échelle.
 const narrow=typeof innerWidth!=='undefined'&&innerWidth<560,W=narrow?340:560,H=narrow?250:240,L=narrow?44:54,R=16,T=24,B=34
 const ok=([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&(!o.xLog||x>0)
 const all=series.flatMap(s=>s.pts.filter(ok))
 if(!all.length)return note(o.empty||'Aucune valeur à tracer.')
 const lx=v=>o.xLog?Math.log10(v):v
 let x0=Math.min(...all.map(p=>lx(p[0]))),x1=Math.max(...all.map(p=>lx(p[0])))
 let y0=Math.min(0,...all.map(p=>p[1])),y1=Math.max(...all.map(p=>p[1]))
 if(x1===x0)x1=x0+1
 if(y1===y0)y1=y0+1
 y1+=(y1-y0)*.08
 const X=v=>L+(lx(v)-x0)/(x1-x0)*(W-L-R),Y=v=>T+(1-(v-y0)/(y1-y0))*(H-T-B)
 const xt=o.xLog?Array.from({length:Math.max(0,Math.floor(x1+1e-9)-Math.ceil(x0-1e-9)+1)},(_,i)=>10**(Math.ceil(x0-1e-9)+i)):elTicks(x0,x1)
 const xf=o.xFmt||fmtNum,yf=o.yFmt||fmtNum
 let g=''
 for(const v of elTicks(y0,y1,narrow?4:5))g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end">${esc(yf(v))}</text>`
 for(const [k,v] of xt.entries())if(!narrow||xt.length<=5||k%2===0)g+=`<line class="grid" y1="${T}" y2="${H-B}" x1="${X(v)}" x2="${X(v)}"/><text x="${Math.min(W-2,X(v))}" y="${H-B+17}" text-anchor="${X(v)>W-R-26?'end':'middle'}">${esc(xf(v))}</text>`
 const lines=series.map(s=>`<polyline fill="none" style="stroke:${s.color}" stroke-width="2.4" stroke-linejoin="round" ${s.dash?'stroke-dasharray="6 5"':''} points="${s.pts.filter(ok).map(([x,y])=>X(x).toFixed(1)+','+Y(y).toFixed(1)).join(' ')}"/>`).join('')
 const marks=(o.marks||[]).map(m=>`<line class="mark" x1="${X(m.x)}" x2="${X(m.x)}" y1="${T}" y2="${H-B}"/>`+
  (m.y!=null?`<circle cx="${X(m.x)}" cy="${Y(m.y)}" r="4.5" style="fill:${m.color||'var(--accent)'}"/>`:'')+
  (m.label?`<text x="${Math.min(W-R-60,X(m.x)+6)}" y="${T+12}" class="markText">${esc(m.label)}</text>`:'')).join('')
 const units=`<text x="${L}" y="14" class="unit">${esc(o.y||'')}</text><text x="${W-R}" y="${H-3}" text-anchor="end" class="unit">${esc(o.x||'')}</text>`
 const legend=series.some(s=>s.label)?'<ul class="legend">'+series.filter(s=>s.label).map(s=>`<li><i style="border-top:3px ${s.dash?'dashed':'solid'} ${s.color}"></i>${esc(s.label)}</li>`).join('')+'</ul>':''
 return `<figure class="elChart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title||'Courbe')}">${g}<line class="axis" x1="${L}" x2="${L}" y1="${T}" y2="${H-B}"/><line class="axis" x1="${L}" x2="${W-R}" y1="${Y(Math.max(y0,0))}" y2="${Y(Math.max(y0,0))}"/>${lines}${marks}${units}</svg>${legend}</figure>`
}
const elTable=(head,rows)=>'<table class="elTable"><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</table>'

// ── Choix d'un point du montage ────────────────────────────────────────
let benchRef='',terminalPick=null
function netChooser(net,label='Point mesuré'){
 const list=namedNets(net).filter(n=>!n.ground)
 if(!list.some(n=>n.refs.includes(benchRef)))benchRef=list[0]?.refs[0]||''
 const chosen=list.find(n=>n.refs.includes(benchRef))
 return {list,html:pair(pick('benchNet',label,list.map(n=>[n.refs[0],n.label]),chosen?.refs[0]),action('benchTouch','Toucher une borne','hand'))}
}
function bindChooser(reopen){
 if($('benchNet'))$('benchNet').onchange=()=>{benchRef=val('benchNet');reopen()}
 if($('benchTouch'))$('benchTouch').onclick=()=>pickTerminal(ref=>{benchRef=ref;reopen()})
}
function pickTerminal(done){
 closePanel();backToCanvas()
 terminalPick=done
 toast('Touche une borne du montage. Échap pour annuler.')
}

// ── Panneaux ───────────────────────────────────────────────────────────
function restPanel(){
 const r=operatingPoint()
 if(r.error)return panel('Point de repos avant le programme',note(r.error))
 const nets=r.nets.filter(n=>!n.ground)
 let body=note('Calcul en continu, programme arrêté. Seules les broches d’alimentation fournissent une tension. Les condensateurs sont chargés.')
 if(r.doubt.length)body+='<p class="warn">Calcul instable sur '+esc(r.doubt.map(id=>part(id)?tag(part(id)):id).join(', '))+'. Vérifie ces pièces.</p>'
 body+='<h3>Tension de chaque point, par rapport à la masse</h3>'+(nets.length?elTable(['Point','Tension'],nets.map((n,i)=>[`<button class="link" data-net="${i}">${esc(n.label)}</button>`,n.v==null||!Number.isFinite(n.v)?'En l’air':fmtVolt(n.v)])):note('Aucun point relié.'))
 if(r.parts.length)body+='<h3>Composants</h3>'+elTable(['Pièce','État'],r.parts.map(p=>[esc(part(p.id)?partLabel(part(p.id)):p.id),esc(p.text)]))
 body+=note('Courant total fourni par les alimentations : '+fmtAmp(r.total)+'. Touche un point pour le voir sur le montage.')
 panel('Point de repos avant le programme',body,true)
 $('popup').querySelectorAll('[data-net]').forEach(el=>el.onclick=()=>{closePanel();backToCanvas();flashNet(nets[+el.dataset.net].refs,4000)})
}
let rcChoice=''
function rcPanel(){
 const caps=parts.filter(p=>p.type==='capacitor')
 if(!caps.length)return panel('Charge d’un condensateur (RC)',note('Ajoute un condensateur (Modules supplémentaires) en série avec une résistance, puis relie l’ensemble à 3V3 ou 5V et à la masse.'))
 if(!caps.some(c=>c.id===rcChoice))rcChoice=caps[0].id
 const r=rcStep(benchNet(),rcChoice)
 let body=caps.length>1?pick('rcCap','Condensateur',caps.map(c=>[c.id,partLabel(c)+' · '+(c.capacitance||100)+' µF']),rcChoice):''
 if(r.error)body+=note(r.error)
 else{
  const gap=r.atTau.exp?100*(r.atTau.sim-r.atTau.exp)/r.atTau.exp:0
  body+=elTable(['Grandeur','Valeur'],[
   ['Capacité',fmtNum(r.C*1e6,1)+' µF'],['Résistance vue par le condensateur',fmtOhm(r.rth)],['Tension finale',fmtVolt(r.vth)],
   ['Constante de temps τ = R × C',fmtMs(r.tau)],['Attendu à τ (63,2 %)',fmtVolt(r.atTau.exp)],['Simulé à τ',fmtVolt(r.atTau.sim)],['Écart',fmtNum(gap,2)+' %']].map(([a,b])=>[esc(a),esc(b)]))
  body+=elChart([{pts:r.samples.map(s=>[s.t,s.v]),color:'var(--fn)',label:'Tension simulée (pas de τ / 100)'},{pts:r.samples.map(s=>[s.t,r.expect(s.t)]),color:'var(--lit)',dash:1,label:'Attendu : V × (1 − e^(−t / τ))'}],
   {x:'temps (ms)',y:'tension (V)',marks:[{x:r.tau,y:r.atTau.sim,label:'τ'}],title:'Charge du condensateur'})
  body+=note('Au bout d’une constante de temps, le condensateur atteint 63,2 % de sa tension finale. Au bout de 5 τ, plus de 99 %. L’écart vient du pas de calcul.')
 }
 panel('Charge d’un condensateur (RC)',body,true)
 if($('rcCap'))$('rcCap').onchange=()=>{rcChoice=val('rcCap');rcPanel()}
}
let dividerLoad=10000
function dividerPanel(){
 const net=benchNet(),{list,html}=netChooser(net,'Sortie du pont')
 if(!list.length)return panel('Pont diviseur avec une charge',note('Monte d’abord un pont diviseur : deux résistances en série entre l’alimentation et la masse.'))
 let body=html+pair(input('loadR','Charge branchée sur la sortie (Ω)',dividerLoad,'number','min="1" step="any" inputmode="decimal"'),action('loadGo','Calculer','play'))
 const point=net.root(benchRef),a=loadAnalysis(net,point,logSpace(10,1e7,49))
 if(a.error)body+=note(a.error)
 else{
  const v=loadedVoltage(net,point,dividerLoad,a.ground)
  body+=elTable(['Grandeur','Valeur'],[['Sortie sans charge',fmtVolt(a.v0)],['Sortie avec '+fmtOhm(dividerLoad),fmtVolt(v)],['Baisse',fmtNum(a.v0?100*(a.v0-v)/a.v0:0,1)+' %'],['Résistance de sortie du pont',fmtOhm(a.rth)]].map(([x,y])=>[esc(x),esc(y)]))
  body+=elChart([{pts:a.points.map(p=>[p.r,p.v]),color:'var(--fn)',label:'Sortie avec la charge'},{pts:a.points.map(p=>[p.r,a.v0]),color:'var(--dim)',dash:1,label:'Sortie sans charge'}],
   {x:'charge (Ω)',y:'tension (V)',xLog:true,xFmt:fmtOhm,marks:[{x:dividerLoad,y:v,label:fmtOhm(dividerLoad)}],title:'Tension de sortie selon la charge'})
  body+=note('La charge forme un second pont avec la résistance de sortie : V = V₀ × Rc ÷ (Rc + Rs). Pour garder la tension, la charge doit valoir au moins 10 fois Rs.')
 }
 panel('Pont diviseur avec une charge',body,true)
 bindChooser(dividerPanel)
 $('loadGo').onclick=()=>{const r=+val('loadR');if(!(r>0))return notice('Indique une charge positive, en ohms.');dividerLoad=r;dividerPanel()}
}
let meterCustom=''
function meterPanel(){
 const net=benchNet(),{list,html}=netChooser(net)
 if(!list.length)return panel('Effet de l’instrument de mesure',note('Monte d’abord un circuit.'))
 let body=html+pair(input('meterR','Autre instrument : résistance d’entrée (Ω)',meterCustom,'number','min="1" step="any" inputmode="decimal"'),action('meterGo','Comparer','play'))
 const extra=+meterCustom>0?[['Autre instrument',+meterCustom]]:[]
 const r=probeEffect(net,net.root(benchRef),extra)
 if(r.error)body+=note(r.error)
 else{
  body+=note('Sans instrument : '+fmtVolt(r.v0)+'. Résistance de sortie du point : '+fmtOhm(r.rth)+'.')
  body+=elTable(['Instrument','Entrée','Lecture','Erreur'],r.rows.map(x=>[esc(x.name),esc(fmtOhm(x.r)),esc(fmtVolt(x.v)),esc(fmtNum(x.error,2)+' %')]))
  body+=note('L’instrument se branche en parallèle : il forme un pont avec la résistance de sortie. Pour une erreur sous 1 %, sa résistance d’entrée doit valoir au moins 100 fois celle du point.')
 }
 panel('Effet de l’instrument de mesure',body,true)
 bindChooser(meterPanel)
 $('meterGo').onclick=()=>{meterCustom=val('meterR');meterPanel()}
}
function contactsPanel(){
 const list=contactList(),live=typeof vm!=='undefined'&&vm&&io?.currents
 let body=note('Un fil oxydé ou un trou de plaque usé ajoute une résistance. Sélectionne un fil, puis règle « Contact » dans sa barre. 0 Ω rend le contact parfait.')
 if(list.length)body+=elTable(['Fil','Contact','Courant','Chute'],list.map(({w,i,r})=>{
  const cur=live?io.currents['w'+i]:null
  return [`<button class="link" data-wire="${i}">${esc(pinLabel(w[0])+' ↔ '+pinLabel(w[1]))}</button>`,esc(fmtOhm(r)),esc(live?fmtAmp(cur):'Lance la simulation'),esc(live&&cur!=null?fmtVolt(cur*r):'—')]
 }))+action('contactsFix','Réparer tous les contacts','check')
 else body+=note('Aucun mauvais contact dans ce montage.')
 body+=note('Les tensions et les courants tiennent compte du contact. Un bus (I²C, SPI, série) le voit comme coupé.')
 panel('Mauvais contacts',body,true)
 $('popup').querySelectorAll('[data-wire]').forEach(el=>el.onclick=()=>{closePanel();backToCanvas();selected='w'+el.dataset.wire;render()})
 if($('contactsFix'))$('contactsFix').onclick=()=>{remember();lab.contacts={};changed();closePanel();toast('Contacts parfaits sur tous les fils.')}
}
function contactProperties(w){
 if(!w||!$('props')?.querySelector('#remove'))return
 const r=contactOhm(w,lab)
 $('props').querySelector('#remove').insertAdjacentHTML('beforebegin',`<label class="ohm" title="Mauvais contact : résistance ajoutée par ce fil (0 = parfait)">Contact<input id="contactOhm" type="number" min="0" max="10000000" step="any" inputmode="decimal" value="${r}">Ω</label>`)
 $('contactOhm').onchange=()=>{
  const r=Math.max(0,+val('contactOhm')||0)
  remember();contactSet(w,r);changed()
  toast(r>0?'Mauvais contact de '+fmtOhm(r)+' sur ce fil. Lance la simulation pour voir l’effet.':'Contact parfait rétabli.')
 }
}
const coilInput={v:5,l:100,r:70,clamp:40}
function coilPanel(){
 const c=coilSwitchOff(coilInput),span=Math.max(c.with.tOff,c.without.tOff)*1.4
 const ts=Array.from({length:281},(_,k)=>-span*.12+k*span*1.12/280)
 let body=pair(input('coilV','Alimentation (V)',coilInput.v,'number','min="1" max="48" step="any"'),input('coilL','Bobine (mH)',coilInput.l,'number','min="0.1" step="any"'))+
  pair(input('coilR','Résistance de la bobine (Ω)',coilInput.r,'number','min="1" step="any"'),input('coilClamp','Claquage du transistor (V)',coilInput.clamp,'number','min="1" step="any"'))+action('coilGo','Calculer','play')
 body+=elTable(['','Sans diode','Avec diode de roue libre'],[
  ['Courant établi',fmtAmp(c.i0),fmtAmp(c.i0)],['Tension sur le transistor',fmtVolt(c.without.peak),fmtVolt(c.with.peak)],
  ['Durée de la décroissance',fmtMs(c.without.tOff),fmtMs(c.with.tOff)],['Énergie de la bobine dissipée dans',c.without.where,c.with.where]].map(r=>r.map(esc)))
 body+=elChart([{pts:ts.map(t=>[t,c.without.collector(t)]),color:'var(--lit)',label:'Sans diode'},{pts:ts.map(t=>[t,c.with.collector(t)]),color:'var(--fn)',label:'Avec diode'}],
  {x:'temps après l’ouverture (ms)',y:'tension sur le transistor (V)',marks:[{x:0,label:'ouverture'}],title:'Tension à la coupure de la bobine'})
 body+=elChart([{pts:ts.map(t=>[t,1000*c.without.current(t)]),color:'var(--lit)',label:'Sans diode'},{pts:ts.map(t=>[t,1000*c.with.current(t)]),color:'var(--fn)',label:'Avec diode'}],
  {x:'temps après l’ouverture (ms)',y:'courant dans la bobine (mA)',title:'Courant dans la bobine'})
 body+=note('Une bobine refuse un arrêt brusque de son courant. Sans diode, la tension monte jusqu’au claquage du transistor : '+fmtNum(c.energy*1000,2)+' mJ y sont dissipés à chaque coupure. La diode, montée à l’envers sur la bobine, offre un chemin au courant.')
 panel('Coupure d’une bobine et diode de roue libre',body,true)
 $('coilGo').onclick=()=>{
  const get=(k,min)=>Math.max(min,+val(k)||min)
  Object.assign(coilInput,{v:get('coilV',1),l:get('coilL',.1),r:get('coilR',1),clamp:get('coilClamp',1)})
  coilPanel()
 }
}
const dipInput={kind:'motor',rs:.5,board:80,stall:700,run:120,tm:60,c:470,esr:.1}
function dipPanel(){
 const five=logicVoltage()===5,v=dipInput.v??(five?5:3.3),threshold=dipInput.threshold??(five?2.7:2.43)
 const d=startupDip({...dipInput,v,threshold}),motor=dipInput.kind==='motor'
 let body=pair(pick('dipKind','Charge qui démarre',[['motor','Moteur'],['cap','Condensateur']],dipInput.kind),input('dipV','Alimentation (V)',v,'number','min="1" step="any"'))+
  pair(input('dipRs','Résistance de la source et des fils (Ω)',dipInput.rs,'number','min="0" step="any"'),input('dipBoard','Consommation de la carte (mA)',dipInput.board,'number','min="0" step="any"'))+
  (motor?pair(input('dipStall','Courant de démarrage du moteur (mA)',dipInput.stall,'number','min="1" step="any"'),input('dipRun','Courant en marche (mA)',dipInput.run,'number','min="0" step="any"'))+input('dipTm','Durée de mise en vitesse (ms)',dipInput.tm,'number','min="1" step="any"')
   :pair(input('dipC','Capacité (µF)',dipInput.c,'number','min="1" step="any"'),input('dipEsr','Résistance série du condensateur (Ω)',dipInput.esr,'number','min="0" step="any"')))+
  pair(input('dipTh','Seuil de redémarrage de la carte (V)',threshold,'number','min="0" step="any"'),action('dipGo','Calculer','play'))
 body+=elTable(['Grandeur','Valeur'],[['Tension la plus basse',fmtVolt(d.min)],['Courant le plus fort',fmtAmp(d.peak)],['Temps sous le seuil',d.below?fmtMs(d.below):'Jamais'],['Risque de redémarrage',d.reset?'Oui':'Non']].map(r=>r.map(esc)))
 body+=elChart([{pts:d.samples.map(s=>[s.t,s.v]),color:'var(--fn)',label:'Tension de l’alimentation'},{pts:d.samples.map(s=>[s.t,threshold]),color:'var(--lit)',dash:1,label:'Seuil de redémarrage'}],
  {x:'temps (ms)',y:'tension (V)',marks:[{x:0,label:'démarrage'}],title:'Creux de tension au démarrage'})
 body+=note((d.reset?'Le creux passe sous le seuil : la carte peut redémarrer. ':'La carte reste au-dessus du seuil. ')+'Pour réduire le creux : une source moins résistante, des fils courts, un condensateur de réserve près de la carte, ou un démarrage progressif en PWM. Le seuil par défaut vaut 2,7 V sur 5 V (Uno) et 2,43 V sur 3,3 V (ESP32) : vérifie la fiche de ta carte.')
 panel('Creux de tension au démarrage',body,true)
 $('dipKind').onchange=()=>{dipInput.kind=val('dipKind');dipPanel()}
 $('dipGo').onclick=()=>{
  const get=(k,min)=>$(k)?Math.max(min,+val(k)||0):undefined
  const next={v:get('dipV',.1),rs:get('dipRs',0),board:get('dipBoard',0),threshold:get('dipTh',0)}
  if(motor)Object.assign(next,{stall:get('dipStall',1),run:get('dipRun',0),tm:get('dipTm',1)})
  else Object.assign(next,{c:get('dipC',1),esr:get('dipEsr',0)})
  Object.assign(dipInput,next);dipPanel()
 }
}
const sweepInput={id:'',field:'',from:'',to:'',n:12,log:true,measure:''}
function sweepPanel(){
 const able=parts.filter(p=>sweepFields(p).length)
 if(!able.length)return panel('Balayer la valeur d’un composant',note('Ajoute une résistance, un potentiomètre ou une photorésistance.'))
 if(!able.some(p=>p.id===sweepInput.id)){sweepInput.id=able[0].id;sweepInput.field=''}
 const p=part(sweepInput.id),fields=sweepFields(p)
 if(!fields.some(f=>f[0]===sweepInput.field)){const f=fields[0];Object.assign(sweepInput,{field:f[0],from:f[0]==='value'?100:f[2],to:f[0]==='value'?1e5:f[3],log:f[0]==='value'})}
 const field=fields.find(f=>f[0]===sweepInput.field),net=benchNet()
 const measures=[...namedNets(net).filter(n=>!n.ground).map(n=>['v:'+n.refs[0],'Tension · '+n.label]),...parts.filter(q=>['res','led'].includes(q.type)).map(q=>['i:'+q.id,'Courant · '+partLabel(q)])]
 if(!measures.some(m=>m[0]===sweepInput.measure))sweepInput.measure=measures[0]?.[0]||''
 let body=pair(pick('swPart','Composant',able.map(q=>[q.id,partLabel(q)]),sweepInput.id),pick('swField','Grandeur',fields.map(f=>[f[0],f[1]+(f[4]?' ('+f[4]+')':'')]),sweepInput.field))+
  pair(input('swFrom','De',sweepInput.from,'number','step="any"'),input('swTo','À',sweepInput.to,'number','step="any"'))+
  pair(input('swN','Nombre de valeurs',sweepInput.n,'number','min="2" max="60"'),check('swLog','Échelle logarithmique',sweepInput.log))+
  pick('swMeasure','Mesure tracée',measures,sweepInput.measure)+action('swGo','Tracer','play','primary')
 if(sweepInput.done&&sweepInput.measure){
  const [kind,key]=[sweepInput.measure.slice(0,1),sweepInput.measure.slice(2)]
  const xs=sweepValues(+sweepInput.from,+sweepInput.to,sweepInput.n,sweepInput.log)
  const pts=sweep(p.id,field[0],xs,kind==='v'?{kind:'v',ref:key}:{kind:'i',id:key}),unit=kind==='v'?'V':'mA'
  const xf=field[0]==='value'?fmtOhm:v=>fmtNum(v,2)
  body+=elChart([{pts:pts.map(q=>[q.x,q.y]),color:'var(--fn)',label:measures.find(m=>m[0]===sweepInput.measure)[1]}],{x:field[1]+(field[4]?' ('+field[4]+')':''),y:kind==='v'?'tension (V)':'courant (mA)',xLog:sweepInput.log,xFmt:xf,title:'Balayage'})
  body+='<details><summary>Valeurs</summary>'+elTable([field[1],kind==='v'?'Tension':'Courant'],pts.map(q=>[esc(xf(q.x)+(field[0]==='value'?'':' '+field[4])),esc(fmtNum(q.y,3)+' '+unit)]))+'</details>'
 }
 body+=note('Chaque valeur relance le calcul. La pièce reprend sa valeur ensuite. Hors simulation, le calcul se fait au repos : seules les alimentations fournissent une tension.')
 panel('Balayer la valeur d’un composant',body,true)
 const keep=()=>Object.assign(sweepInput,{from:val('swFrom'),to:val('swTo'),n:+val('swN')||12,log:$('swLog').checked,measure:val('swMeasure')})
 $('swPart').onchange=()=>{keep();sweepInput.id=val('swPart');sweepInput.field='';sweepInput.done=false;sweepPanel()}
 $('swField').onchange=()=>{keep();sweepInput.field=val('swField');sweepInput.from='';sweepInput.done=false;const f=fields.find(f=>f[0]===sweepInput.field);Object.assign(sweepInput,{from:f[2],to:f[3],log:false});sweepPanel()}
 $('swGo').onclick=()=>{keep();if(sweepInput.log&&!(+sweepInput.from>0&&+sweepInput.to>0))return notice('L’échelle logarithmique demande des bornes positives.');sweepInput.done=true;sweepPanel()}
}
let thresholdV=2
const thresholdText=r=>r.read===1?'1 (haut)':r.read===0?'0 (bas)':'Indéterminé'
function thresholdPanel(){
 const rows=thresholdRows(thresholdV),mine=new Set(parts.filter(isBoard).map(p=>logicFamily(p.type)))
 const s=v=>(v/5*100).toFixed(1)
 const bar=r=>`<svg class="levels" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect x="0" width="${s(r.low)}" height="10" class="lo"/><rect x="${s(r.low)}" width="${s(r.high-r.low)}" height="10" class="mid"/><rect x="${s(r.high)}" width="${s(r.vcc-r.high)}" height="10" class="hi"/><line x1="${s(thresholdV)}" x2="${s(thresholdV)}" y1="0" y2="10" class="now"/></svg>`
 let body=`<label>Tension sur l’entrée : <b id="thV">${esc(fmtVolt(thresholdV))}</b><input id="thRange" type="range" min="0" max="5" step="0.05" value="${thresholdV}"></label>`
 body+=elTable(['Entrée','Seuils bas et haut','Zones de 0 à 5 V','Lecture'],rows.map(r=>[esc(r.name)+(mine.has(r.key)?' <small>(dans ce projet)</small>':''),esc(r.low===r.high?fmtVolt(r.low):fmtVolt(r.low)+' et '+fmtVolt(r.high))+'<br><small>'+esc(r.rule)+'</small>',bar(r),'<b data-read="'+r.key+'" class="'+(r.read==null?'fuzzy':'')+'">'+esc(thresholdText(r))+'</b>']))
 body+=note('Sous le seuil bas, l’entrée lit 0. Au-dessus du seuil haut, elle lit 1. Entre les deux, la fiche technique ne garantit rien : deux cartes peuvent lire différemment la même tension.')
 body+=check('datasheet','Lire les entrées de la simulation avec les seuils de la fiche technique',!!lab.datasheet)+note('Dans la zone indéterminée, l’entrée garde alors sa lecture précédente. Sinon, le simulateur coupe à la moitié de la tension de la carte.')
 panel('Seuils logiques des entrées',body,true)
 // Le curseur met à jour les lectures sur place : le panneau n'est pas reconstruit pendant le glissement.
 $('thRange').oninput=()=>{
  thresholdV=+val('thRange')
  $('thV').textContent=fmtVolt(thresholdV)
  $('popup').querySelectorAll('.levels .now').forEach(l=>{l.setAttribute('x1',s(thresholdV));l.setAttribute('x2',s(thresholdV))})
  for(const r of thresholdRows(thresholdV)){
   const cell=$('popup').querySelector('[data-read="'+r.key+'"]')
   if(cell){cell.textContent=thresholdText(r);cell.classList.toggle('fuzzy',r.read==null)}
  }
 }
 $('datasheet').onchange=()=>{lab.datasheet=+$('datasheet').checked;changed();toast(lab.datasheet?'Entrées lues avec les seuils de la fiche technique.':'Entrées lues à la moitié de la tension de la carte.')}
}

// ── 39. Calcul instable pendant la simulation ──────────────────────────
let solverAlert=''
function solverMarks(u){
 stage.querySelectorAll('.unstable').forEach(el=>el.classList.remove('unstable'))
 for(const id of u?.ids||[]){
  if(/^w\d+$/.test(id))stage.querySelector('#wires [data-wire="'+id.slice(1)+'"]')?.classList.add('unstable')
  else stage.querySelector('[data-id="'+id+'"]')?.classList.add('unstable')
 }
}
function watchSolver(){
 const u=typeof io!=='undefined'&&io?.physical?.unstable,key=u?u.since+'|'+u.ids.join():''
 if(key===solverAlert)return
 solverAlert=key
 solverMarks(u)
 if(!u)return
 const names=u.ids.map(id=>part(id)?tag(part(id)):/^w\d+$/.test(id)?'fil '+(+id.slice(1)+1):'rappel interne').join(', ')
 toast('Calcul électrique instable à '+fmtMs(u.since)+' : '+names+'. '+(u.lastGood!=null?'Mesures gardées de '+fmtMs(u.lastGood)+'.':'Aucune mesure valable avant.')+' Cherche deux sources opposées ou une LED sans résistance.')
}

// ── Installation ───────────────────────────────────────────────────────
function contactDecorate(){
 if(typeof stage==='undefined')return
 // Pendant un diagnostic de carte, un mauvais contact ne se voit pas : il se trouve au multimètre.
 const hide=typeof exoHides==='function'&&exoHides(),lines=$('wires')?.children||[]
 wires.forEach((w,i)=>{
  const g=lines[i],r=hide?0:contactOhm(w,lab)
  if(!g)return
  g.classList.toggle('badContact',r>0)
  g.querySelector('.ohmTag')?.remove()
  const core=g.querySelectorAll('path')[2]
  if(r>0&&core?.getTotalLength){
   const pt=core.getPointAtLength(core.getTotalLength()/2)
   g.insertAdjacentHTML('beforeend',`<g class="ohmTag" pointer-events="none"><circle cx="${pt.x}" cy="${pt.y}" r="9"/><text x="${pt.x}" y="${pt.y+4}" text-anchor="middle">Ω</text></g>`)
  }
 })
 // Les marques d'un calcul instable ne valent que pendant la simulation.
 if(typeof vm!=='undefined'&&vm&&io?.physical?.unstable)solverMarks(io.physical.unstable)
 else solverAlert=''
}
if(typeof decorate==='function'){const baseDecorate=decorate;decorate=function(){baseDecorate();contactDecorate()}}
function installElectricLab(){
 stage.addEventListener('pointerdown',e=>{
  if(!terminalPick)return
  const pin=e.target.closest('.pin')
  e.stopPropagation();e.preventDefault()
  if(!pin)return toast('Touche une borne, ou Échap pour annuler.')
  const done=terminalPick;terminalPick=null
  done(pin.dataset.key)
 },true)
 addEventListener('keydown',e=>{if(e.key==='Escape'&&terminalPick){terminalPick=null;toast('Choix de la borne annulé.')}})
}
register('Électricité','Point de repos avant le programme',restPanel,'bolt','tension repos continu point de fonctionnement avant lancement')
register('Électricité','Charge d’un condensateur (RC)',rcPanel,'wave','constante de temps tau courbe charge')
register('Électricité','Pont diviseur avec une charge',dividerPanel,'wave','diviseur tension sortie charge résistance thévenin')
register('Électricité','Mauvais contacts',contactsPanel,'wire','contact résistif oxydé plaque fil résistance')
register('Électricité','Coupure d’une bobine et diode de roue libre',coilPanel,'wave','inductance relais transitoire surtension diode')
register('Électricité','Creux de tension au démarrage',dipPanel,'wave','moteur appel de courant chute alimentation redémarrage condensateur')
register('Électricité','Effet de l’instrument de mesure',meterPanel,'wave','sonde impédance multimètre oscilloscope erreur')
register('Électricité','Balayer la valeur d’un composant',sweepPanel,'wave','paramètre balayage courbe résistance potentiomètre')
register('Électricité','Seuils logiques des entrées',thresholdPanel,'wave','niveau logique seuil VIL VIH ESP32 Uno 3,3 V 5 V');
