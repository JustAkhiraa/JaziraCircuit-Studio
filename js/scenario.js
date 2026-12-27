// Essais automatiques d'un montage : gestes enregistrés et rejoués, vérifications datées. Sans écran (scenario-panel.js).
// lab.scenarios = [{name, auto, events:[{t,id,key,value}], tests:[{what,at,is,text,min,max,mode,from,t,span}]}]
// Temps en millisecondes simulées. « from » est le rang d'un geste : le temps part alors de lui.
let exercises=[],gestures=[],testsRun=[],recording=false,recordStart=0,previousHands='',runs=0,liveTrial=null,pendingTrial=null
const testWhats={led:'Une LED',niveau:'L’état d’une broche',tension:'Une tension',courant:'Un courant',serie:'Le moniteur série',ecran:'Un écran',calcul:'Une variable du programme',rythme:'Un clignotement'}
const testModes={a:'à un instant précis',avant:'en moins de',toujours:'pendant tout',jamais:'jamais pendant'}
const modesOf=what=>what==='rythme'?['toujours']:what==='serie'?['avant','a','jamais']:['avant','a','toujours','jamais']

// ── Gestes ─────────────────────────────────────────────────────────────
// Ce que la main peut changer pendant la simulation : [clé, nom, unité].
function gestureFields(p){
 const t=p?.type
 if(['smallButton','button','touchPad'].includes(t))return [['press','Appui','']]
 if(t==='keypad')return [['key','Touche','']]
 if(t==='rfid')return [['badge','Badge','']]
 if(t==='encoder')return [['position','Position','pas'],['down','Appui','']]
 if(t==='stick')return [['xAxis','Axe X','%'],['yAxis','Axe Y','%'],['down','Appui','']]
 if(t==='touch')return [['xAxis','Doigt X','px'],['yAxis','Doigt Y','px']]
 return (ranges[t]||[]).filter(([key])=>!['rows','columns','turns','inductance','ohms','capacitance'].includes(key)).map(([key,name,,,,unit])=>[key,name,unit||''])
}
const onOffKeys=['press','down','badge'],textKeys=['key','texte']
const gestureNow=(p,key)=>key==='press'?+pressed.has(p.id):onOffKeys.includes(key)?+!!p[key]:p[key]
const gestureOk=g=>g&&Number.isFinite(g.t)&&g.t>=0&&g.t<=3600000&&typeof g.id==='string'&&/^\S{1,60}$/.test(g.id)&&typeof g.key==='string'&&/^\w{1,20}$/.test(g.key)&&(textKeys.includes(g.key)?typeof g.value==='string'&&g.value.length<=200:Number.isFinite(g.value))
function applyGesture(g){
 if(g.key==='texte'){
  vm.rx+=g.value+'\n';if(typeof receiveTrace==='function')receiveTrace(g.value+'\n')
  vm.log.push({t:vm.now,text:'› '+g.value+'\n'});return
 }
 const p=part(g.id);if(!p||!gestureFields(p).some(([k])=>k===g.key))return
 if(g.key==='press'){if(g.value)pressed.add(p.id);else pressed.delete(p.id)}
 else p[g.key]=onOffKeys.includes(g.key)?!!g.value:g.value
}
// Un réglage continu garde un point toutes les 50 ms, et toujours sa dernière valeur.
function keepGesture(g){
 const same=gestures.filter(x=>x.id===g.id&&x.key===g.key),last=same.at(-1),old=same.at(-2)
 if(last&&old&&!onOffKeys.includes(g.key)&&!textKeys.includes(g.key)&&last.t-old.t<50&&g.t-last.t<50)gestures.splice(gestures.indexOf(last),1)
 if(gestures.length<2000)gestures.push(g)
}
function processTimeline(t){
 while(exercises[0]?.t<=t)applyGesture(exercises.shift())
 if(!recording)return
 const rows=parts.flatMap(p=>gestureFields(p).map(([key])=>[p.id,key,gestureNow(p,key)])),current=JSON.stringify(rows)
 if(current===previousHands)return
 const before=previousHands?new Map(JSON.parse(previousHands).map(([id,key,v])=>[id+' '+key,v])):null
 for(const [id,key,value] of rows){
  // Au départ, seuls les réglages comptent : un bouton relâché n'est pas un geste.
  if(value==null||before&&before.get(id+' '+key)===value||!before&&(!value&&(onOffKeys.includes(key)||key==='key')||value===-1))continue
  keepGesture({t:Math.max(0,Math.round(t-recordStart)),id,key,value})
 }
 previousHands=current
}
function recordText(text){if(recording&&vm)gestures.push({t:Math.max(0,Math.round(vm.now-recordStart)),id:'serie',key:'texte',value:text.slice(0,200)})}
const seconds=t=>(t/1000).toFixed(t%1000?t%100?3:1:0).replace('.',',')+' s'
const shortPart=id=>{const p=part(id);return p?tag(p)+(p.label||p.note?' ('+(p.label||p.note)+')':''):id==='serie'?'Moniteur série':'pièce retirée'}
function gestureText(g){
 if(g.key==='texte')return 'Envoie « '+g.value+' » dans le moniteur série'
 const who=shortPart(g.id),field=gestureFields(part(g.id)).find(([k])=>k===g.key)
 if(g.key==='press'||g.key==='down')return (g.value?'Appuie sur ':'Relâche ')+who
 if(g.key==='badge')return (g.value?'Présente le badge à ':'Retire le badge de ')+who
 if(g.key==='key')return g.value?'Appuie sur la touche '+g.value+' de '+who:'Relâche la touche de '+who
 return who+' · '+(field?.[1]||g.key)+' à '+String(Math.round(g.value*100)/100).replace('.',',')+(field?.[2]?' '+field[2]:'')
}
// Ancienne écriture, une ligne par geste : temps, identifiant, paramètre, valeur.
function parseSteps(s,test=false){
 const list=[]
 for(const line of String(s).split('\n')){
  if(!line.trim())continue
  const [,t,id,key,rest='']=line.trim().match(/^(\S+)\s+(\S+)\s+(\S+)\s*(.*)$/)||[]
  if(!Number.isFinite(+t)||+t<0)continue
  if(test){if(part(id)&&['on','off'].includes(key))list.push({t:+t,id,key});continue}
  const g={t:+t,id,key,value:textKeys.includes(key)?rest:+rest}
  if(gestureOk(g)&&(id==='serie'?key==='texte':gestureFields(part(id)).some(([k])=>k===key)))list.push(g)
 }
 return list.sort((a,b)=>a.t-b.t)
}
const writeSteps=events=>events.map(g=>[g.t,g.id,g.key,g.value].join(' ')).join('\n')

// ── Scénarios du projet ────────────────────────────────────────────────
function cleanScenarios(list){
 const txt=(v,n)=>typeof v==='string'?v.slice(0,n):'',num=(v,min,max)=>Number.isFinite(v)?Math.min(max,Math.max(min,v)):undefined
 return (Array.isArray(list)?list:[]).slice(0,20).filter(s=>s&&typeof s==='object').map((s,i)=>{
  const events=(Array.isArray(s.events)?s.events:[]).slice(0,2000).filter(gestureOk).map(({t,id,key,value})=>({t:Math.round(t),id,key,value})).sort((a,b)=>a.t-b.t)
  const tests=(Array.isArray(s.tests)?s.tests:[]).slice(0,60).filter(x=>x&&testWhats[x.what]).map(x=>{
   const out={what:x.what,mode:modesOf(x.what).includes(x.mode)?x.mode:modesOf(x.what)[0],t:num(x.t,0,3600000)??0,span:num(x.span,1,600000)??1000}
   if(txt(x.at,80))out.at=txt(x.at,80)
   if(['led','niveau'].includes(x.what))out.is=x.is!==false
   if(txt(x.text,160))out.text=txt(x.text,160)
   for(const k of ['min','max'])if(num(x[k],-1e6,1e6)!==undefined)out[k]=num(x[k],-1e6,1e6)
   if(Number.isInteger(x.from)&&x.from>=0&&x.from<events.length)out.from=x.from
   return out
  })
  return {name:txt(s.name,60).trim()||'Essai '+(i+1),...(s.auto===true&&{auto:true}),events,tests}
 })
}
// Les anciens projets gardaient un seul essai, en texte.
function scenarioList(){
 if(!lab.scenarios){
  const events=parseSteps(lab.events||''),tests=parseSteps(lab.assertions||'',true).map(a=>({what:'led',at:a.id,is:a.key==='on',mode:'a',t:a.t,span:1000}))
  if(!events.length&&!tests.length)return []
  lab.scenarios=cleanScenarios([{name:'Essai 1',auto:!!tests.length,events,tests}])
 }
 return lab.scenarios
}
function rangeWords(x,unit){
 const n=v=>String(v).replace('.',',')+' '+unit
 return x.min!=null&&x.max!=null?'entre '+n(x.min)+' et '+n(x.max):x.min!=null?'au moins '+n(x.min):x.max!=null?'au plus '+n(x.max):'…'
}
function testWhat(x){
 const who=x.at?.includes(':')?pinLabel(x.at):x.at?shortPart(x.at):''
 return {led:()=>who+(x.is===false?' est éteinte':' est allumée'),niveau:()=>who+(x.is===false?' est à l’état bas':' est à l’état haut'),tension:()=>who+' est '+rangeWords(x,'V'),courant:()=>'Le courant dans '+who+' est '+rangeWords(x,'mA'),
  serie:()=>'Le moniteur série écrit « '+(x.text||'')+' »',ecran:()=>who+' affiche « '+(x.text||'')+' »',calcul:()=>(x.text||'')+' est vrai',rythme:()=>who+' clignote '+rangeWords(x,'Hz')}[x.what]()
}
function testWhen(x){
 const from=x.from!=null?'le geste '+(x.from+1):x.t?seconds(x.t):'le départ',more=x.from!=null&&x.t?', '+x.t+' ms plus tard':''
 if(x.mode==='a')return x.from!=null?x.t+' ms après le geste '+(x.from+1):'à '+seconds(x.t)
 return {avant:'en moins de '+x.span+' ms après ',toujours:'pendant '+x.span+' ms dès ',jamais:'(à ne jamais voir) pendant '+x.span+' ms dès '}[x.mode]+from+more
}
const testText=x=>testWhat(x)+', '+testWhen(x)

// ── Vérifications ──────────────────────────────────────────────────────
const inRange=(v,x)=>Number.isFinite(v)&&(x.min==null||v>=x.min-1e-9)&&(x.max==null||v<=x.max+1e-9)
function screenLines(id){
 const p=part(id);if(!p)return ''
 const v=vm.screens?.get(p.id)
 return (v?.length?v:p.type==='lcd'&&vm.lcd!=null?[String(vm.lcd)]:vm.screenLines||[String(vm.screen??'')]).join('\n')
}
// État d'une vérification à cet instant : {ok, text}.
function testNow(x,start){
 const comma=(v,n)=>v.toFixed(n).replace('.',',')
 if(x.what==='led'||x.what==='rythme'&&!x.at?.includes(':')){
  const p=part(x.at);if(!p)return {ok:false,text:'LED retirée du montage'}
  const all=(Object.keys(io.pwm).length&&io.mean?.()?.out)||liveTrial.light||io.lights(),v=Math.max(0,...Object.entries(all).filter(([k])=>k===p.id||k.startsWith(p.id+':')||k.startsWith(p.id+'_')).map(([,n])=>+n||0)),on=v>.02
  return {ok:on===(x.is!==false),on,text:on?'allumée'+(v<.98?' à '+Math.round(v*100)+' %':''):'éteinte'}
 }
 if(['niveau','tension','rythme'].includes(x.what)){
  const [id]=String(x.at).split(':');if(!part(id))return {ok:false,text:'pièce retirée du montage'}
  const v=io.voltage(x.at)
  if(x.what==='tension')return {ok:inRange(v,x),text:Number.isFinite(v)?comma(v,2)+' V':'broche en l’air'}
  const on=v>logicVoltage()/2
  return {ok:v!=null&&on===(x.is!==false),on,text:v==null?'broche en l’air':on?'état haut':'état bas'}
 }
 if(x.what==='courant'){const v=Math.abs(io.currents?.[x.at])*1000;return {ok:inRange(v,x),text:Number.isFinite(v)?comma(v,1)+' mA':'courant inconnu'}}
 if(x.what==='serie'){
  const all=vm.log.filter(l=>x.mode==='a'||l.t>=start).map(l=>l.text).filter(t=>!t.startsWith('› ')).join('')
  return {ok:!!x.text&&all.includes(x.text),text:all.trim()?'dernière ligne « '+all.trim().split('\n').at(-1).slice(0,60)+' »':'rien d’écrit'}
 }
 if(x.what==='ecran'){const s=screenLines(x.at);return {ok:!!x.text&&s.includes(x.text),text:s.trim()?'affiche « '+s.trim().replace(/\s*\n\s*/g,' / ').slice(0,60)+' »':'écran vide'}}
 if(!vm.evaluate)return {ok:false,text:'variables illisibles dans ce mode'}
 try{const r=vm.evaluate(x.text||''),sides=String(x.text).split(/==|!=|<=|>=|<|>/);let seen='';if(sides.length===2)try{seen=sides[0].trim()+' = '+debugText(vm,vm.evaluate(sides[0]))}catch{};return {ok:!!vm.truth(r.v),text:seen||debugText(vm,r)}}
 catch(e){return {ok:false,text:e.message}}
}
function newTrial(s,visible=false){
 const tests=s.tests.map(x=>{const start=(x.from!=null&&s.events[x.from]?s.events[x.from].t:0)+(x.t||0);return {x,start,end:x.mode==='a'?start:start+x.span,done:false,ok:false,text:'',edges:[]}})
 return {name:s.name,scenario:s,events:s.events.map(g=>({...g})),tests,visible,done:false,end:Math.max(0,...tests.map(t=>t.end),(s.events.at(-1)?.t||0)+(s.tests.length?0:500))}
}
// Une vérification rapide se fait à la milliseconde. Entre deux, l'avance reste large.
function trialPace(now){
 if(!liveTrial||liveTrial.done)return 10
 const next=exercises[0]?Math.max(1,exercises[0].t-now):10
 return Math.min(next,liveTrial.tests.some(k=>!k.done&&now>=k.start-12&&now<=k.end+2)?1:10)
}
function checkExercise(t,brightness){
 if(!liveTrial||liveTrial.done)return
 liveTrial.light=brightness
 for(const k of liveTrial.tests){
  if(k.done)continue
  const {x,start,end}=k,finish=(ok,text)=>{k.done=true;k.ok=ok;k.text=text;k.at=t;testsRun.push({t:Math.round(start),id:x.at||x.what,success:ok,what:testText(x),text})}
  if(t<start){if(x.mode==='avant'&&t>=start-2)k.was=testNow(x,start).ok;continue}
  const now=testNow(x,start)
  if(x.what==='rythme'){
   if(now.on&&k.last===false)k.edges.push(t);k.last=!!now.on
   if(t>=end){const n=k.edges.length-1,hz=n>0?n*1000/(k.edges[n]-k.edges[0]):0;finish(inRange(hz,x),hz?hz.toFixed(hz<10?2:1).replace('.',',')+' Hz':'aucun clignotement')}
  }else if(x.mode==='a')finish(now.ok,now.text)
  else if(x.mode==='avant'){
   if(k.was)finish(false,'déjà le cas avant : ce geste n’y change rien')
   else if(now.ok)finish(true,'au bout de '+Math.round(t-start)+' ms')
   else if(t>=end)finish(false,'toujours pas après '+x.span+' ms · '+now.text)
  }else if(now.ok===(x.mode==='jamais'))finish(false,(x.mode==='jamais'?'vu':'plus le cas')+' au bout de '+Math.round(t-start)+' ms · '+now.text)
  else if(t>=end)finish(true,now.text)
 }
 if(t>=liveTrial.end&&liveTrial.tests.every(k=>k.done)&&!exercises.length)liveTrial.done=true
}
// Au lancement (bench.js) : l'essai demandé, ou les vérifications à refaire chaque fois.
function beginExercise(){
 runs++;gestures=[];recordStart=0;previousHands='';testsRun=[]
 const auto=pendingTrial||viewOnlyRun()?[]:scenarioList().filter(s=>s.auto).flatMap(s=>s.tests.filter(x=>x.from==null))
 liveTrial=pendingTrial||(auto.length?{...newTrial({name:'Vérifications du lancement',events:[],tests:auto}),auto:true}:null);pendingTrial=null
 exercises=liveTrial?liveTrial.events.slice():[]
}
const viewOnlyRun=()=>typeof viewOnly!=='undefined'&&viewOnly
function trialResult(t,error=''){
 const list=t.tests.map(k=>({ok:k.done&&k.ok,what:testText(k.x),text:k.done?k.text:error||'pas atteint'}))
 return {name:t.name,ok:!error&&list.every(r=>r.ok),error,list,passed:list.filter(r=>r.ok).length}
}
// Joue un scénario d'un trait sur une copie du montage. Le montage à l'écran et le projet enregistré ne bougent pas.
function runScenario(s,{budget=8000}={}){
 halt()
 const was=[parts,wires,lab,save,toast,running],gate=typeof gateState==='undefined'?null:gateState,open=gate?.on
 let error='',t
 try{
  parts=structuredClone(parts);wires=structuredClone(wires);lab=structuredClone(lab);save=()=>{};toast=()=>{}
  // Ni arrêt du débogueur ni service extérieur pendant un essai.
  if(gate)gate.on=false
  delete lab.debug;pressed.clear();running=true
  pendingTrial=newTrial(s);t=pendingTrial
  prepareRun()
  const real=performance.now()
  while(!t.done){
   runTo(vm.now+250,false)
   if(performance.now()-real>budget){error='Calcul trop long : utilise « Regarder ».';break}
  }
 }catch(e){error='Le programme s’est arrêté'+(e.line?' ligne '+e.line:'')+' : '+e.message}
 finally{if(gate)gate.on=open;[parts,wires,lab,save,toast,running]=was;pressed.clear();liveTrial=null;pendingTrial=null;exercises=[];vm=null;halt()}
 return trialResult(t,error)
}
