// Moteurs sous charge (point 50) : mise en vitesse et blocage du moteur CC, pas perdus du pilote STEP/DIR.

// ── Moteur CC ──────────────────────────────────────────────────────────
// u : rapport cyclique signé (−1 à 1). load : couple résistant, en part du couple de blocage (0 à 1).
// Vitesse à vide : 180 tr/min. La vitesse rejoint sa valeur finale en cfg.inertia ms (constante de temps).
const motorNoLoadRpm=180
function dcMotorStep(p,u,load,dt,cfg={}){
 const tau=Math.max(1,+cfg.inertia||120),d=Math.min(1,Math.abs(u)),target=Math.sign(u)*motorNoLoadRpm*Math.max(0,d-load)
 p.speed=target+((p.speed||0)-target)*Math.exp(-Math.max(0,dt)/tau)
 p.stalled=d>0&&load>=d
 return p.speed
}
// Courant : maximal à l'arrêt (cfg.stall mA), réduit par la force contre-électromotrice quand le moteur tourne.
// À vide et en régime, il reste 12 % du courant de blocage.
function dcMotorCurrent(p,u,cfg={}){
 const d=Math.min(1,Math.abs(u))
 if(!d)return 0
 return (+cfg.stall||700)*Math.max(.12*d,d-.88*Math.abs(p.speed||0)/motorNoLoadRpm)
}
// Démarrage complet, pour le banc : vitesse et courant au fil du temps.
function dcMotorRun({duty=100,load=0,inertia=120,stall=700,span}={}){
 const p={speed:0},u=duty/100,l=load/100,end=span||Math.max(10,5*inertia),dt=end/200,samples=[]
 for(let k=0;k<=200;k++){
  if(k)dcMotorStep(p,u,l,dt,{inertia})
  samples.push({t:k*dt,rpm:p.speed,ma:dcMotorCurrent(p,u,{stall})})
 }
 const final=motorNoLoadRpm*Math.max(0,u-l),reach=samples.find(s=>final>0&&s.rpm>=.9*final)
 return {samples,final,t90:reach?.t??null,stalled:u>0&&l>=u,start:dcMotorCurrent({speed:0},u,{stall}),steady:samples.at(-1).ma}
}

// ── Pilote STEP/DIR ────────────────────────────────────────────────────
// Vitesse maximale en marche : cfg.stepMax pas/s (800), réduite par la charge.
// Depuis l'arrêt (aucun pas depuis 50 ms), le moteur n'accroche que la moitié de cette vitesse.
// Un pas trop rapproché est perdu : le moteur décroche et repart de l'arrêt.
function stepAccepted(p,t,cfg={}){
 const load=Math.min(1,Math.max(0,(+cfg.load||0)/100)),max=(+cfg.stepMax||800)*(1-load)
 const gap=p.lastStep==null?Infinity:t-p.lastStep
 p.lastStep=t;p.commanded=(p.commanded||0)+1
 let ok
 if(load>=1)ok=false
 else if(gap>=50)ok=true
 else ok=gap>0&&1000/gap<=(p.moving?max:max/2)
 p.moving=ok&&gap<50
 p.lost=(p.lost||0)+(ok?0:1)
 return ok
}
// Durée des niveaux de STEP, comptée sur les pauses du programme. Rend false si ce front ne donne aucun pas.
// Le front montant fait avancer le moteur ; si le niveau 1 se révèle trop court, le pas est repris.
const stepMin=.001
function stepWidth(p,high,t,run){
 const s=p.stepTime??={up:null,down:null,was:null}
 const short=what=>{p.lost=(p.lost||0)+1;p.short=(p.short||0)+1;if(run)partTip(run,p.id,'Impulsion STEP trop courte : '+what+' moins d’une microseconde, et le pilote A4988 en demande une au moins. Ajoute delayMicroseconds(2) après chaque digitalWrite(STEP, …).')}
 if(high&&!p.prevStep){
  s.up=t;s.was={angle:p.angle,lastStep:p.lastStep,moving:p.moving,lost:p.lost}
  if(s.down!=null&&t-s.down<stepMin-1e-9){p.commanded=(p.commanded||0)+1;s.was=null;short('STEP reste à 0');return false}
 }else if(!high&&p.prevStep){
  s.down=t
  if(s.was&&t-s.up<stepMin-1e-9){Object.assign(p,s.was);if(s.was.lastStep==null)delete p.lastStep;short('STEP reste à 1')}
 }
 return true
}
// Déplacement de steps pas à rate pas/s, avec une rampe linéaire de ramp ms depuis rate / 10.
function stepperMove({steps=200,rate=400,ramp=0,load=0,stepMax=800}={}){
 const p={},cfg={load,stepMax},trace=[]
 let t=0,done=0
 for(let k=0;k<steps;k++){
  const r=ramp>0&&t<ramp?rate/10+(rate-rate/10)*t/ramp:rate
  t+=k?1000/r:0
  if(stepAccepted(p,t,cfg))done++
  trace.push({t,commanded:k+1,done})
 }
 return {trace,lost:p.lost||0,done,time:t,limit:stepMax*(1-Math.min(1,load/100))}
}

// ── Banc ───────────────────────────────────────────────────────────────
const motorBench={duty:100,load:30,inertia:120,stall:700,steps:200,rate:500,ramp:0,stepLoad:30,stepMax:800}
function motorPanel(){
 const m=motorBench,dc=dcMotorRun(m),st=stepperMove({steps:m.steps,rate:m.rate,ramp:m.ramp,load:m.stepLoad,stepMax:m.stepMax})
 let body='<h3>Moteur CC</h3>'+pair(input('mDuty','Commande PWM (%)',m.duty,'number','min="0" max="100" step="any"'),input('mLoad','Charge (% du couple de blocage)',m.load,'number','min="0" max="100" step="any"'))+
  pair(input('mInertia','Mise en vitesse (ms)',m.inertia,'number','min="1" step="any"'),input('mStall','Courant de blocage (mA)',m.stall,'number','min="1" step="any"'))+action('mGo','Calculer','play','primary')
 body+=elTable(['Grandeur','Valeur'],[['Vitesse finale',fmtNum(dc.final,0)+' tr/min'],['Temps pour 90 % de la vitesse',dc.t90==null?'—':fmtMs(dc.t90)],['Courant au démarrage',fmtNum(dc.start,0)+' mA'],['Courant en régime',fmtNum(dc.steady,0)+' mA'],['Bloqué',dc.stalled?'Oui : la charge dépasse la commande':'Non']].map(r=>r.map(esc)))
 body+=elChart([{pts:dc.samples.map(s=>[s.t,s.rpm]),color:'var(--fn)',label:'Vitesse (tr/min)'},{pts:dc.samples.map(s=>[s.t,s.ma/10]),color:'var(--lit)',dash:1,label:'Courant (mA ÷ 10)'}],{x:'temps (ms)',y:'tr/min',title:'Démarrage du moteur CC'})
 body+='<h3>Pas à pas</h3>'+pair(input('sSteps','Pas demandés',m.steps,'number','min="1" max="5000"'),input('sRate','Vitesse demandée (pas/s)',m.rate,'number','min="1" step="any"'))+
  pair(input('sRamp','Rampe d’accélération (ms, 0 = aucune)',m.ramp,'number','min="0" step="any"'),input('sLoad','Charge (%)',m.stepLoad,'number','min="0" max="100" step="any"'))+
  pair(input('sMax','Vitesse maximale à vide (pas/s)',m.stepMax,'number','min="1" step="any"'),action('sGo','Calculer','play'))
 body+=elTable(['Grandeur','Valeur'],[['Vitesse maximale avec cette charge',fmtNum(st.limit,0)+' pas/s'],['Vitesse de démarrage sans rampe',fmtNum(st.limit/2,0)+' pas/s au plus'],['Pas effectués',st.done+' sur '+m.steps],['Pas perdus',String(st.lost)],['Angle perdu',fmtNum(st.lost*1.8,1)+'°']].map(r=>r.map(esc)))
 body+=elChart([{pts:st.trace.map(s=>[s.t,s.commanded]),color:'var(--dim)',dash:1,label:'Pas demandés'},{pts:st.trace.map(s=>[s.t,s.done]),color:'var(--fn)',label:'Pas effectués'}],{x:'temps (ms)',y:'pas',title:'Pas demandés et effectués'})
 body+=note('Un pas trop rapproché du précédent est perdu. Une rampe d’accélération ou une charge plus faible évite les pertes. Dans la simulation, la charge et les vitesses se règlent dans Atelier, Paramètres physiques.')
 panel('Moteurs sous charge',body,true)
 $('mGo').onclick=$('sGo').onclick=()=>{
  const get=(k,min,max=Infinity)=>Math.min(max,Math.max(min,+val(k)||0))
  Object.assign(m,{duty:get('mDuty',0,100),load:get('mLoad',0,100),inertia:get('mInertia',1),stall:get('mStall',1),steps:Math.round(get('sSteps',1,5000)),rate:get('sRate',1),ramp:get('sRamp',0),stepLoad:get('sLoad',0,100),stepMax:get('sMax',1)})
  motorPanel()
 }
}
register('Électricité','Moteurs sous charge',motorPanel,'wave','moteur cc accélération blocage pas à pas pas perdus charge couple');
