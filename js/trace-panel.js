// Analyseur logique (points 61, 62, 64, 65, 66, 67 et 68) : capture, affichage et commandes.
// Le calcul est dans trace.js.
let analyser={armed:false,open:false,scanned:0,hit:null,segments:[],shown:-1,from:0,to:0,follow:true,cursors:[null,null],active:0,found:null,compare:null}
let lastRun={log:[],calls:[],stats:new Map(),vars:{}}
const scopeDefault={keys:null,analog:'',span:100,pre:25,mode:'once',stop:true,trig:{kind:'edge',key:'',dir:'up'},bus:{kind:''}}
const scopeOf=()=>lab.scope??=structuredClone(scopeDefault)

// ── Réglages enregistrés avec le projet ────────────────────────────────
function cleanScope(source){
 const out={},key=/^[\w:+.-]{1,90}$/,num=(v,a,b,d)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):d,byte=v=>Number.isInteger(v)&&v>=0&&v<256?v:null
 if(source.names&&typeof source.names==='object'){
  const list=Object.entries(source.names).filter(([k,v])=>/^[a-zA-Z][\w-]{0,80}:[\w+.-]{1,48}$/.test(k)&&cleanName(v)).slice(0,60)
  if(list.length)out.names=Object.fromEntries(list.map(([k,v])=>[k,cleanName(v)]))
 }
 const pins=(o,names)=>Object.fromEntries(names.filter(n=>key.test(o?.[n]??'')).map(n=>[n,String(o[n])]))
 const serial=o=>({baud:num(o?.baud,50,4e6,115200),bits:num(o?.bits,5,8,8),parity:['N','E','O'].includes(o?.parity)?o.parity:'N',stop:o?.stop===2?2:1})
 const s=source.scope
 if(s&&typeof s==='object'){
  const t=s.trig||{},kinds=['edge','pattern','i2c','spi','uart','serial','error'],trig={kind:kinds.includes(t.kind)?t.kind:'edge'}
  Object.assign(trig,pins(t,['key','sda','scl','mosi','sck','miso','cs']),{dir:['up','down','both'].includes(t.dir)?t.dir:'up',way:['','read','write','nack'].includes(t.way)?t.way:'',address:byte(t.address),value:byte(t.value),error:!!t.error,text:String(t.text||'').slice(0,80),hold:num(+t.hold,0,1e6,0),...serial(t)})
  trig.bits=Object.fromEntries(Object.entries(t.bits||{}).filter(([k,v])=>key.test(k)&&['0','1'].includes(v)).slice(0,8))
  out.scope={keys:Array.isArray(s.keys)?s.keys.map(String).filter(k=>key.test(k)).slice(0,8):null,analog:key.test(s.analog||'')?String(s.analog):'',span:num(s.span,.01,60000,100),pre:num(s.pre,0,95,25),mode:s.mode==='each'?'each':'once',stop:s.stop!==false,trig,
   bus:{kind:['uart','i2c','spi'].includes(s.bus?.kind)?s.bus.kind:'',...pins(s.bus,['key','sda','scl','mosi','sck','miso','cs']),...serial(s.bus)}}
 }
 const faults=cleanFaults(source.faults)
 if(faults.length)out.faults=faults
 const c=source.curve
 if(c&&typeof c==='object'&&['flat','points','square','rc','reference'].includes(c.kind)){
  out.curve={kind:c.kind,text:String(c.text||'').slice(0,20000),dv:num(c.dv,0,100,.1),dt:num(c.dt,0,1e5,0)}
  for(const [n,d] of [['v',3.3],['v0',0],['high',3.3],['low',0],['period',1000],['duty',50],['start',0],['tau',100]])out.curve[n]=num(c[n],n==='period'||n==='tau'?1e-3:-1e4,1e7,d)
  if(key.test(c.key||''))out.curve.key=String(c.key)
 }
 return out
}

// ── Pendant la simulation ──────────────────────────────────────────────
function refreshLabels(){
 try{traceLabels=Object.keys(lab.names||{}).length?traceNames(typeof io!=='undefined'&&io?.root&&vm?io:network(new Set())).labels:{}}catch{traceLabels={}}
}
function beginTrace(){
 refreshLabels()
 startTrace(io)
 Object.assign(analyser,{scanned:-1e-9,hit:null,shown:-1,compare:null,found:null,cursors:[null,null]})
 if(analyser.armed)analyser.segments=[]
 lastRun={log:vm.log,calls:vm.calls||[],stats:vm.stats,vars:vm.vars}
}
function traceTick(values){
 traceSample(io.trace,io,vm,values)
 Object.assign(lastRun,{log:vm.log,calls:vm.calls||[],stats:vm.stats})
 if(analyser.armed)watchTrigger(vm.now)
}
// Cherche le déclenchement dans ce qui est nouveau, puis attend la fin de la fenêtre.
function watchTrigger(now){
 const s=scopeOf(),after=s.span*(1-s.pre/100)
 for(let guard=0;guard<25;guard++){
  if(!analyser.hit){
   let r
   if(s.trig.kind==='error'){
    const m=io.trace.marks.find(m=>m.t>analyser.scanned&&(m.kind==='reboot'||m.kind==='fault'))
    r=m?{hit:m.t,why:m.text,resume:m.t}:{hit:null,resume:now}
   }else r=findTrigger(io.trace,s.trig,analyser.scanned,now,vm.log)
   // Une interruption peut encore écrire à cet instant même : la prochaine recherche le reprend.
   analyser.scanned=Math.max(analyser.scanned,r.hit==null?r.resume-1e-6:r.resume)
   if(r.hit==null)return
   analyser.hit=r
  }
  if(now<analyser.hit.hit+after)return
  closeCapture(analyser.hit.hit+after)
  if(!analyser.armed)return
 }
}
function closeCapture(end){
 const s=scopeOf(),{hit,why}=analyser.hit,from=Math.max(0,hit-s.span*s.pre/100)
 const live=traceSource(-1),cut={why,hit,from,to:end,trace:traceSlice(live.trace,from,end),samples:live.samples.filter(p=>p.t>=from&&p.t<=end),log:live.log.filter(m=>m.t>=from&&m.t<=end).map(m=>({...m})),calls:live.calls.filter(c=>c.from<=end&&(c.to??end)>=from),short:hit-from<s.span*s.pre/100-1e-9}
 analyser.segments.push(cut);analyser.hit=null;analyser.scanned=Math.max(analyser.scanned,end)
 if(s.mode==='once'||analyser.segments.length>=20){
  analyser.armed=false
  if(s.stop&&vm&&running){vm.paused=true;vm.pauseText='Capture terminée'}
 }
 if(analyser.segments.length===1||s.mode==='once')showCapture(analyser.segments.length-1)
 toastCapture(cut)
}
function toastCapture(cut){if(!analyser.open)toast('Capture à '+traceTime(cut.hit)+' · '+cut.why.replace(/\.$/,'')+'. Ouvre l’analyseur logique pour la lire.')}
function failTrace(e){
 if(!io?.trace||!vm)return
 const text='Arrêt · '+e.message
 io.trace.marks.push({t:vm.now,kind:'error',text})
 if(analyser.armed&&!analyser.hit&&scopeOf().trig.kind==='error')analyser.hit={hit:vm.now,why:text}
}
// Arrêt : une capture commencée se termine avec ce qui a été vu.
function endTrace(){
 if(!vm||!io?.trace)return
 if(analyser.hit)closeCapture(Math.max(vm.now,analyser.hit.hit))
}
function receiveTrace(text){if(io?.trace&&vm)traceUART(io.trace,vm.now,serialKey(controller()?.type,true),utf8(text),vm.baud,vm.format||serialFormat8)}
// Ce que l'on regarde : la simulation en cours (−1) ou une capture.
function traceSource(index=analyser.shown){
 if(index>=0&&analyser.segments[index])return analyser.segments[index]
 const tr=typeof io!=='undefined'&&io?.trace||newTrace()
 return {trace:tr,from:0,to:Math.max(tr.last,1e-6),samples:signals,log:lastRun.log,calls:lastRun.calls,hit:null}
}

// ── Voies ──────────────────────────────────────────────────────────────
function traceKeys(){
 const src=traceSource(),keys=new Set(src.trace.ch.keys()),board=controller()
 if(board){
  const linked=new Set(wires.flatMap(w=>w.slice(0,2)))
  for(const p of pins[board.type])if(p.num!=null&&linked.has(board.id+':'+p.id))keys.add(String(p.num))
  keys.add(serialKey(board.type));for(const n of wirePins[board.type]||[])if(src.trace.ch.has(String(n)))keys.add(String(n))
 }
 for(const k of Object.keys(traceLabels))keys.add(k)
 for(const p of parts)if(p.type==='probe8')for(let j=0;j<8;j++)keys.add(p.id+'_D'+j)
 return [...keys].sort((a,b)=>(isNaN(a)-isNaN(b))||a-b||String(a).localeCompare(b))
}
// Sans choix : les voies nommées, puis celles qui bougent le plus.
function shownKeys(){
 const s=scopeOf()
 if(s.keys?.length)return s.keys
 const tr=traceSource().trace,score=k=>(traceLabels[k]?1e6:0)+Math.min(1e5,tr.ch.get(k)?.t.length||0)
 return traceKeys().sort((a,b)=>score(b)-score(a)).slice(0,6).sort((a,b)=>(isNaN(a)-isNaN(b))||a-b)
}
const keyOptions=(empty)=>[...(empty?[['',empty]]:[]),...traceKeys().map(k=>[k,traceLabel(k)])]
function busDefaults(kind){
 const t=controller()?.type,w=vm?.wire||wirePins[t]||[],s=spiPins[t]||[]
 if(kind==='uart')return {key:serialKey(t),baud:vm?.baud||(isPy()?115200:+(code.value.match(/Serial\.begin\s*\(\s*(\d+)/)?.[1]||9600)),...(vm?.format||serialFormat8)}
 if(kind==='i2c')return {sda:String(w[0]??''),scl:String(w[1]??'')}
 if(kind==='spi')return {mosi:String(s[0]??''),sck:String(s[1]??''),miso:String(s[2]??''),cs:''}
 return {}
}

// ── Dessin ─────────────────────────────────────────────────────────────
function drawTrace(canvas,src,{from,to,keys,analog,bus,calls=true,cursors=[],found,compare}){
 const w=canvas.clientWidth||320,narrow=w<560,gut=narrow?0:118,css=getComputedStyle(document.documentElement),C=n=>css.getPropertyValue('--'+n).trim(),tr=src.trace
 const lanes=keys.map(key=>({key,h:narrow?46:36}))
 if(analog)lanes.push({analog,h:86})
 if(bus?.kind)lanes.push({bus,h:narrow?44:30})
 const seen=calls?src.calls.filter(c=>c.from<to&&(c.to??src.to)>from&&(c.to??src.to)-c.from>0):[],deep=Math.min(5,Math.max(0,...seen.map(c=>c.depth+1)))
 if(calls&&deep)lanes.push({calls:seen,h:deep*18+(narrow?18:8)})
 const top=8,H=lanes.reduce((n,l)=>n+l.h,top)+26,dpr=Math.min(3,devicePixelRatio||1)
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(H*dpr);canvas.style.height=H+'px'}
 const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,H)
 const span=Math.max(1e-6,to-from),X=t=>gut+(t-from)/span*(w-gut),font='11px -apple-system,"Segoe UI",sans-serif'
 g.font=font;g.textBaseline='middle'
 // Repères de temps.
 const step=elTicks(from,to,narrow?4:8)
 for(const t of step){g.strokeStyle=C('line');g.lineWidth=1;g.beginPath();g.moveTo(X(t),0);g.lineTo(X(t),H-22);g.stroke();g.fillStyle=C('dim');const s=traceTime(t),m=g.measureText(s).width;g.fillText(s,Math.max(gut,Math.min(w-m-2,X(t)-m/2)),H-10)}
 g.save();g.beginPath();g.rect(gut,0,w-gut,H-22);g.clip()
 const colors=[C('green'),C('fn'),C('lit'),C('accent'),C('str'),C('kw')]
 let y=top,spots=[]
 lanes.forEach((lane,n)=>{
  const a=y+(narrow&&!lane.analog?17:6),b=y+lane.h-6;lane.y=y;y+=lane.h
  if(lane.key!=null){
   const c=tr.ch.get(String(lane.key)),lv=v=>v===2?(a+b)/2:v?a:b
   const ghost=compare?.ref?.ch[lane.key]
   if(ghost){ // Relevé de référence, en pointillé.
    g.strokeStyle=C('dim');g.lineWidth=1;g.setLineDash([3,3]);g.beginPath();let on=false
    ghost.t.forEach((t,i)=>{const x=X(t+compare.shift+src.from),v=lv(ghost.v[i])-2;if(on)g.lineTo(x,lv(ghost.v[i-1])-2);on?g.lineTo(x,v):g.moveTo(x,v);on=true})
    if(on)g.lineTo(X(compare.shift+src.from+compare.ref.dur),lv(ghost.v.at(-1))-2)
    g.stroke();g.setLineDash([])
   }
   if(c){
    g.strokeStyle=colors[n%colors.length];g.lineWidth=1.8;g.beginPath()
    let i=Math.max(0,traceIndex(c,from)),v=c.v[i],px=X(Math.max(from,c.t[i])),x=px;g.moveTo(px,lv(v))
    for(i++;i<c.t.length&&c.t[i]<=to;i++){x=X(c.t[i]);if(x-px>.35){g.lineTo(x,lv(v));px=x;g.lineTo(x,lv(c.v[i]))}else if(c.v[i]!==v){g.moveTo(px,a);g.lineTo(px,b);g.moveTo(px,lv(c.v[i]))}v=c.v[i]}
    g.lineTo(X(Math.min(to,src.to)),lv(v));g.stroke()
   }
   for(const d of compare?.diffs||[])if(d.key===String(lane.key)){const x=X(d.t+compare.shift+src.from);g.fillStyle=C('danger');g.globalAlpha=.8;g.fillRect(x-1.5,a-4,3,b-a+8);g.globalAlpha=1}
  }else if(lane.analog){
   const p=src.samples.filter(s=>s.t>=from-20&&s.t<=to+20),max=Math.max(logicVoltage(),...p.map(s=>s.values[lane.analog]||0))
   g.strokeStyle=colors[n%colors.length];g.lineWidth=1.6;g.beginPath();let on=false
   for(const s of p){const v=s.values[lane.analog];if(!Number.isFinite(v)){on=false;continue}const yy=b-(b-a-8)*v/max;on?g.lineTo(X(s.t),yy):g.moveTo(X(s.t),yy);on=true}
   g.stroke();g.fillStyle=C('dim');g.fillText(max.toFixed(1).replace('.',',')+' V',gut+4,a+2)
  }else if(lane.bus){
   let last=-1
   for(const f of decodeBus(tr,lane.bus,src.from,src.to)){
    if(f.to<from||f.from>to)continue
    const x=X(f.from),x2=Math.max(x+1.5,X(f.to)),bad=!!f.error
    if(x2<last+.7&&!bad)continue
    last=x2;g.fillStyle=bad?C('danger'):f.head?C('accent'):C('fn');g.globalAlpha=bad?.4:.24;g.fillRect(x,a,x2-x,b-a);g.globalAlpha=1
    if(x2-x>g.measureText(f.short).width+5){g.fillStyle=C('fg');g.fillText(f.short,x+3,(a+b)/2)}
   }
  }else if(lane.calls){
   for(const c of lane.calls){
    if(c.depth>4)continue
    const x=X(c.from),x2=Math.max(x+1,X(c.to??src.to)),yy=a+c.depth*18-2
    g.fillStyle=c.kind==='wait'?C('lit'):C('accent');g.globalAlpha=c.kind==='wait'?.3:.2;g.fillRect(x,yy,x2-x,15);g.globalAlpha=1
    g.strokeStyle=C('base');g.lineWidth=1;g.strokeRect(x,yy,x2-x,15)
    const from0=Math.max(gut,x),label=c.name+(c.kind==='wait'?' · l. '+c.line:'()'),room=Math.min(w,x2)-from0
    if(room>34){g.save();g.beginPath();g.rect(from0,yy,room-2,15);g.clip();g.fillStyle=C('fg');g.fillText(label,from0+4,yy+8);g.restore()}
   }
  }
 })
 // Événements : pannes, redémarrages, déclenchement, curseurs.
 const mark=(t,color,label,dash,low)=>{if(t<from||t>to)return;const x=X(t);g.strokeStyle=color;g.lineWidth=1.5;g.setLineDash(dash||[]);g.beginPath();g.moveTo(x,0);g.lineTo(x,H-22);g.stroke();g.setLineDash([]);const m=g.measureText(label).width+8,xx=Math.min(w-m,x),yy=low?H-38:0;g.fillStyle=color;g.fillRect(xx,yy,m,15);g.fillStyle=C('base');g.fillText(label,xx+4,yy+8)}
 for(const m of tr.marks)mark(m.t,C(m.kind==='sleep'||m.kind==='wake'?'soft':'danger'),{fault:'Panne',back:'Rétabli',reboot:'Redémarrage',error:'Arrêt',sleep:'Veille',wake:'Réveil'}[m.kind]||'',[2,3],true)
 if(src.hit!=null)mark(src.hit,C('lit'),'Déclenchement',[6,3])
 if(found){const x=X(found.t),x2=Math.max(x+2,X(found.to));g.fillStyle=C('green');g.globalAlpha=.25;g.fillRect(x-2,0,x2-x+4,H-22);g.globalAlpha=1}
 cursors.forEach((t,i)=>{if(t!=null)mark(t,C('fg'),'AB'[i])})
 if(narrow)for(const lane of lanes){const s=laneName(lane);g.fillStyle=C('editor');g.globalAlpha=.85;g.fillRect(0,lane.y,g.measureText(s).width+8,14);g.globalAlpha=1;g.fillStyle=C('soft');g.fillText(s,4,lane.y+7)}
 g.restore()
 if(!narrow)for(const lane of lanes){g.fillStyle=C('soft');const s=laneName(lane);let cut=s;while(cut.length>3&&g.measureText(cut).width>gut-10)cut=cut.slice(0,-2);g.fillText(cut===s?s:cut+'…',2,lane.y+lane.h/2)}
 return {lanes,X,T:x=>from+(x-gut)/(w-gut)*span,gut}
}
const laneName=l=>l.key!=null?traceLabel(l.key):l.analog?traceLabel(l.analog)+' · volts':l.bus?{uart:'UART',i2c:'I²C',spi:'SPI'}[l.bus.kind]:'Fonctions'

// ── Écran ──────────────────────────────────────────────────────────────
function showCapture(i){
 analyser.shown=i
 const src=traceSource(i);analyser.from=src.from;analyser.to=src.to;analyser.follow=i<0;analyser.found=null;analyser.compare=null
 if(analyser.open)analyserPanel.refresh?.()
}
function viewWindow(src){
 if(!analyser.follow&&analyser.to>analyser.from)return [analyser.from,analyser.to]
 const span=analyser.to-analyser.from>0?analyser.to-analyser.from:Math.max(scopeOf().span*2,200),to=Math.max(src.to,span)
 return [analyser.from,analyser.to]=[to-span,to]
}
const levelText=v=>v==null?'?':v===2?'Z':v
function analyserPanel(){
 const s=scopeOf();refreshLabels()
 const fold=(id,title,body,open)=>`<details id="${id}" ${open?'open':''}><summary>${title}</summary><div class="anBody">${body}</div></details>`
 const d=panel('Analyseur logique',
  '<div class="anBar">'+action('anRun','Lecture / pause','play')+action('anArm','Armer','enclose','primary')+pick('anView','Affichage',[[-1,'En direct']])+'</div><p id="anState" role="status"></p>'+
  '<canvas id="anCanvas" tabindex="0" role="img" aria-label="Chronogramme des voies"></canvas>'+
  '<div class="anBar anZoom">'+b('anLeft','Vers la gauche','left')+b('anOut','Dézoomer','minus')+b('anIn','Zoomer','plus')+b('anRight','Vers la droite','right')+action('anAll','Tout voir')+action('anFollow','Suivre')+'<span class="anGap"></span>'+action('anA','Curseur A')+action('anB','Curseur B')+'</div><output id="anRead"></output>'+
  fold('anTrigBox','Déclenchement','<div id="anTrig"></div>',true)+
  fold('anKeysBox','Voies et noms','<div id="anKeys"></div>')+
  fold('anBusBox','Décoder un bus (UART, I²C, SPI)','<div id="anBus"></div><div id="anFrames"></div>',!!s.bus.kind)+
  fold('anFindBox','Rechercher un événement','<div id="anFind"></div>')+
  fold('anTimeBox','Durée des fonctions et retards','<div id="anTime"></div>')+
  fold('anRefBox','Relevé de référence','<div id="anRef"></div>')+
  fold('anOutBox','Exporter',pair(action('anVcd','VCD · fronts exacts','download'),action('anCsv','CSV · fronts exacts','download'))+note('L’export reprend la fenêtre affichée et les voies choisies, avec leurs noms. Les heures partent du début de la fenêtre.')),true)
 d.classList.add('xl');d.scrollTop=0;analyser.open=true
 let layout=null,drawn=''
 const redraw=()=>{
  const canvas=$('anCanvas');if(!canvas)return
  const src=traceSource(),[from,to]=viewWindow(src),keys=shownKeys()
  layout=drawTrace(canvas,src,{from,to,keys,analog:s.analog,bus:s.bus,cursors:analyser.cursors,found:analyser.found,compare:analyser.compare?.src===analyser.shown?analyser.compare:null})
  $('anFollow').classList.toggle('chosen',analyser.follow);$('anA').classList.toggle('chosen',analyser.active===0);$('anB').classList.toggle('chosen',analyser.active===1)
  $('anAll').disabled=!src.trace.ch.size;$('anFollow').disabled=analyser.shown>=0
  $('anArm').querySelector('span').textContent=analyser.armed?'Désarmer':'Armer';$('anArm').classList.toggle('primary',!analyser.armed)
  const play=running?'Pause':vm?'Reprendre':'Démarrer'
  if($('anRun').dataset.play!==play){$('anRun').dataset.play=play;$('anRun').innerHTML=icon(running?'pause':'play')+'<span>'+play+'</span>';$('anRun').title=play;$('anRun').setAttribute('aria-label',play)}
  const lost=src.trace.lost,n=analyser.segments.length
  $('anState').textContent=(analyser.armed?analyser.hit?'Déclenché à '+traceTime(analyser.hit.hit)+' : '+analyser.hit.why+'. La fenêtre se remplit.':'Armé. J’attends : '+trigText(s.trig)+(s.mode==='each'?' · '+n+' capture'+(n>1?'s':'')+' sur 20':'')+'.':src.hit!=null?'Capture à '+traceTime(src.hit)+' : '+src.why.replace(/\.$/,'')+'.'+(src.short?' La simulation a commencé trop tard pour garder tout l’avant.':''):src.trace.ch.size?running?'En direct. Arme un déclenchement pour figer un instant précis.':'Simulation en pause ou arrêtée : tu lis le dernier essai.':'Lance la simulation pour voir les signaux.')+
   (lost?' '+lost+' trame'+(lost>1?'s':'')+' non dessinée'+(lost>1?'s':'')+' : le programme envoie plus que le bus ne transporte. Coche « Compter la durée des bus ».':'')
  const [a,z]=analyser.cursors,delta=a!=null&&z!=null?z-a:null
  $('anRead').textContent=[a!=null?'A '+traceTime(a):'',z!=null?'B '+traceTime(z):'',delta!=null?'Δt '+traceTime(Math.abs(delta))+(delta?' · '+Number((1000/Math.abs(delta)).toPrecision(4)).toLocaleString('fr-FR')+' Hz':''):''].filter(Boolean).join('   ')||'Touche le chronogramme pour poser le curseur '+'AB'[analyser.active]+'. Glisse pour te déplacer.'
  const cursor=analyser.cursors[analyser.active]
  if(cursor!=null)$('anRead').textContent+='   Niveaux en '+'AB'[analyser.active]+' : '+keys.map(k=>traceLabel(k)+' '+levelText(traceLevel(src.trace,k,cursor))).join(', ')
 }
 const views=()=>{const list=[[-1,'En direct'],...analyser.segments.map((c,i)=>[i,'Capture '+(i+1)+' · '+traceTime(c.hit)])];$('anView').innerHTML=options(list,analyser.shown)}
 const frames=()=>{
  const box=$('anFrames');if(!box||!s.bus.kind)return box&&(box.innerHTML='')
  const src=traceSource(),[from,to]=[analyser.from,analyser.to],all=decodeBus(src.trace,s.bus,src.from,src.to),bad=all.filter(f=>f.error),list=all.filter(f=>f.to>=from&&f.from<=to)
  let html=note(all.length?all.length+' trame'+(all.length>1?'s':'')+' en tout, '+list.length+' dans la fenêtre'+(bad.length?', '+bad.length+' en erreur':'')+'.':'Aucune trame sur ces voies.')
  if(s.bus.kind==='uart'){
   const g=guessBaud(src.trace,s.bus.key,src.from,src.to)
   if(g&&(bad.length||g.baud!==s.bus.baud)&&Math.abs(g.measured/s.bus.baud-1)>.04)html+='<p class="warn">Le plus court niveau dure '+traceTime(1000/g.measured)+' : la voie semble être à '+g.baud.toLocaleString('fr-FR')+' bauds, pas '+s.bus.baud.toLocaleString('fr-FR')+'.</p>'
  }
  if(list.length)html+=elTable(['Heure','Trame'],list.slice(0,40).map(f=>['<button class="link" data-at="'+f.from+'" data-to="'+f.to+'">'+esc(traceTime(f.from))+'</button>','<span class="'+(f.error?'warn':'')+'">'+esc(f.text)+'</span>']))+(list.length>40?note('Les 40 premières. Zoome pour voir les autres.'):'')
  if(box.dataset.html!==html){box.dataset.html=html;box.innerHTML=html}
 }
 const goto=(t,to=t)=>{const now=analyser.to-analyser.from,span=to>t?Math.min(now,(to-t)*25):now;analyser.follow=false;analyser.from=t-span*.3;analyser.to=t+span*.7;analyser.found={t,to};redraw();frames()}
 const zoomAt=(k,at)=>{const src=traceSource(),seen=t=>t!=null&&t>=analyser.from&&t<=analyser.to?t:null,mid=at??seen(analyser.found?.t)??seen(analyser.cursors[analyser.active])??(analyser.from+analyser.to)/2,span=Math.max(.002,Math.min(Math.max(src.to-src.from,10)*1.5,(analyser.to-analyser.from)*k)),f=(mid-analyser.from)/(analyser.to-analyser.from);analyser.follow=analyser.follow&&k>1;analyser.from=mid-span*f;analyser.to=analyser.from+span;redraw();frames()}
 const pan=k=>{const n=(analyser.to-analyser.from)*k;analyser.follow=false;analyser.from+=n;analyser.to+=n;redraw();frames()}
 analyserPanel.refresh=()=>{views();redraw();frames();times()}
 // Commandes principales.
 $('anRun').onclick=()=>{$('run').click();redraw()}
 $('anArm').onclick=()=>{
  if(analyser.armed){analyser.armed=false;analyser.hit=null;redraw();return}
  const problem=trigProblem(s.trig)
  if(problem)return notice(problem)
  Object.assign(analyser,{armed:true,hit:null,segments:[],scanned:vm?vm.now:-1e-9});showCapture(-1);notice('')
  if(!running)$('run').click()
  redraw()
 }
 $('anView').onchange=()=>showCapture(+val('anView'))
 $('anLeft').onclick=()=>pan(-.4);$('anRight').onclick=()=>pan(.4);$('anIn').onclick=()=>zoomAt(.5);$('anOut').onclick=()=>zoomAt(2)
 $('anAll').onclick=()=>{const src=traceSource();analyser.follow=false;analyser.from=src.from;analyser.to=src.to;redraw();frames()}
 $('anFollow').onclick=()=>{analyser.follow=!analyser.follow;redraw()}
 $('anA').onclick=()=>{analyser.active=0;redraw()};$('anB').onclick=()=>{analyser.active=1;redraw()}
 const canvas=$('anCanvas');let grab=null
 canvas.onpointerdown=e=>{grab={x:e.clientX,from:analyser.from,to:analyser.to,moved:false};canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(!grab)return;const move=e.clientX-grab.x;if(Math.abs(move)>5)grab.moved=true;if(grab.moved){const k=(grab.to-grab.from)/(canvas.clientWidth-(layout?.gut||0))*move;analyser.follow=false;analyser.from=grab.from-k;analyser.to=grab.to-k;redraw()}}
 canvas.onpointercancel=()=>grab=null
 canvas.onpointerup=e=>{
  if(!grab)return
  if(grab.moved)frames()
  else if(layout){
   // Le curseur s'accroche au front le plus proche, à moins de 8 points.
   const src=traceSource(),t=layout.T(e.offsetX),near=8*(analyser.to-analyser.from)/canvas.clientWidth
   let best=t,gap=near
   for(const k of shownKeys())for(const v of traceEdges(src.trace,k,t-near,t+near))if(Math.abs(v.t-t)<gap){gap=Math.abs(v.t-t);best=v.t}
   analyser.follow=analyser.follow&&running;analyser.cursors[analyser.active]=Math.max(0,best);redraw();times()
  }
  grab=null
 }
 canvas.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoomAt(e.deltaY>0?1.25:.8,layout?.T(e.offsetX))}else if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();pan(e.deltaX/canvas.clientWidth)}},{passive:false})
 canvas.onkeydown=e=>{const k={ArrowLeft:()=>pan(-.1),ArrowRight:()=>pan(.1),'+':()=>zoomAt(.5),'=':()=>zoomAt(.5),'-':()=>zoomAt(2),Home:()=>$('anAll').click()}[e.key];if(k){e.preventDefault();k()}}
 // Déclenchement.
 const bytesField=(id,label,v,extra='')=>input(id,label,v==null?'':hex2(v),'text','placeholder="tous" autocapitalize="off" autocorrect="off" spellcheck="false" '+extra)
 const uartFields=(p,o)=>pick(p+'Key','Voie',keyOptions(),o.key)+input(p+'Baud','Débit (bauds)',o.baud||115200,'number','min="50" max="4000000"')+pick(p+'Format','Format',['8N1','8E1','8O1','7N1','7E1','7O1','8N2'],(o.bits||8)+(o.parity||'N')+(o.stop||1))
 const readUart=(p,o)=>{const f=val(p+'Format');Object.assign(o,{key:val(p+'Key'),baud:Math.max(50,+val(p+'Baud')||115200),bits:+f[0],parity:f[1],stop:+f[2]})}
 const trigger=()=>{
  const t=s.trig,k=t.kind
  if(['i2c','spi','uart'].includes(k)&&!(k==='uart'?t.key:k==='i2c'?t.sda:t.mosi))Object.assign(t,busDefaults(k))
  let fields=''
  if(k==='edge')fields=pick('trKey','Voie',keyOptions(),t.key||(t.key=shownKeys()[0]||''))+pick('trDir','Front',[['up','Montant'],['down','Descendant'],['both','Les deux']],t.dir)
  if(k==='pattern')fields='<div class="anBits">'+shownKeys().map(key=>pick('trBit'+key.replace(/\W/g,'_'),traceLabel(key),[['x','Sans effet'],['0','0'],['1','1']],t.bits?.[key]||'x')).join('')+'</div>'+input('trHold','Tenu au moins (ms, 0 = tout de suite)',t.hold||0,'number','min="0" step="any"')
  if(k==='i2c')fields=pick('trSda','SDA',keyOptions(),t.sda)+pick('trScl','SCL',keyOptions(),t.scl)+bytesField('trAddress','Adresse',t.address)+pick('trWay','Sens',[['','Lecture ou écriture'],['write','Écriture'],['read','Lecture'],['nack','Sans réponse']],t.way)+bytesField('trValue','Avec cet octet',t.value)
  if(k==='spi')fields=pick('trMosi','MOSI',keyOptions(),t.mosi)+pick('trSck','SCK',keyOptions(),t.sck)+pick('trMiso','MISO',keyOptions('Aucune'),t.miso)+pick('trCs','CS',keyOptions('Aucune'),t.cs)+bytesField('trValue','Octet',t.value)
  if(k==='uart')fields=uartFields('tr',t)+input('trText','Octets ou texte',t.text||'','text','placeholder="0x41 0x0D ou OK" autocapitalize="off" autocorrect="off" spellcheck="false"')+check('trError','Seulement une erreur de parité ou de débit',t.error)
  if(k==='serial')fields=input('trText','Texte du message',t.text||'','text','autocapitalize="off" autocorrect="off" spellcheck="false"')
  $('anTrig').innerHTML=pick('trKind','Condition',[['edge','Front sur une voie'],['pattern','Motif sur plusieurs voies'],['i2c','Adresse ou octet I²C'],['spi','Octet SPI'],['uart','Octet ou erreur UART'],['serial','Message du moniteur série'],['error','Panne, erreur ou redémarrage']],k)+(fields?'<div class="pair">'+fields+'</div>':'')+
   '<div class="pair">'+input('trSpan','Durée gardée (ms)',s.span,'number','min="0.01" max="60000" step="any"')+'<label>Part gardée avant : <output id="trPreOut"></output><input type="range" id="trPre" min="0" max="95" step="5" value="'+s.pre+'"></label></div>'+
   '<div class="pair">'+pick('trMode','Nombre de captures',[['once','Une seule'],['each','À chaque fois, 20 au plus']],s.mode)+check('trStop','Mettre en pause à la fin',s.stop)+check('trBus','Compter la durée des bus dans le programme',!!lab.busTime)+'</div>'
  const pre=()=>{$('trPreOut').textContent=s.pre+' % ('+traceTime(s.span*s.pre/100)+')'};pre()
  const read=()=>{
   if(t.kind!==val('trKind')){t.kind=val('trKind');save();trigger();return}
   if($('trDir'))t.dir=val('trDir')
   if(k==='edge')t.key=val('trKey')
   if(k==='pattern'){t.bits=Object.fromEntries(shownKeys().map(key=>[key,val('trBit'+key.replace(/\W/g,'_'))]).filter(([,v])=>v!=='x'));t.hold=Math.max(0,+val('trHold')||0)}
   const one=id=>{const v=parseBytes(val(id));if(v&&v.length!==1){notice('Écris un seul octet, par exemple 0x3C ou 60.');return null}return v?.[0]??null}
   if(k==='i2c'){Object.assign(t,{sda:val('trSda'),scl:val('trScl'),way:val('trWay'),address:one('trAddress'),value:one('trValue')});if(t.address>127){t.address=null;notice('Une adresse I²C va de 0x00 à 0x7F.')}}
   if(k==='spi')Object.assign(t,{mosi:val('trMosi'),sck:val('trSck'),miso:val('trMiso'),cs:val('trCs'),value:one('trValue')})
   if(k==='uart'){readUart('tr',t);t.text=val('trText');t.error=$('trError').checked;t.bytes=parseBytes(t.text)}
   if(k==='serial')t.text=val('trText')
   s.span=Math.max(.01,Math.min(60000,+val('trSpan')||100));s.mode=val('trMode');s.stop=$('trStop').checked
   if(!!lab.busTime!==$('trBus').checked){lab.busTime=+$('trBus').checked;if(vm)halt();notice(lab.busTime?'Les échanges sur les bus font maintenant attendre le programme, comme sur une vraie carte.':'Les échanges sur les bus sont de nouveau instantanés pour le programme.')}
   pre();save();redraw()
  }
  $('anTrig').onchange=read
  $('trPre').oninput=()=>{s.pre=+val('trPre');pre()}
 }
 trigger()
 // Voies et noms.
 const channels=()=>{
  const keys=traceKeys(),shown=shownKeys()
  $('anKeys').innerHTML=note('Choisis jusqu’à huit voies. Un nom reste le même sur le schéma, à l’écran et dans les fichiers CSV et VCD.')+'<div class="traceChoices">'+keys.map(k=>check('anKey_'+k.replace(/\W/g,'_'),traceLabel(k)+(traceLabels[k]&&/^\d+$/.test(k)?' ('+k+')':''),shown.includes(k))).join('')+'</div>'+pick('anAnalog','Voie dessinée aussi en volts',keyOptions('Aucune'),s.analog)+action('anNames','Nommer une mesure sur le schéma','pen')
  for(const k of keys)$('anKey_'+k.replace(/\W/g,'_')).onchange=e=>{
   const next=keys.filter(q=>$('anKey_'+q.replace(/\W/g,'_')).checked)
   if(next.length>8){e.target.checked=false;return notice('Huit voies au plus. Décoche-en une autre d’abord.')}
   s.keys=next;save();redraw();if(s.trig.kind==='pattern')trigger()
  }
  $('anAnalog').onchange=()=>{s.analog=val('anAnalog');save();redraw()}
  $('anNames').onclick=()=>namesPanel()
 }
 channels()
 // Décodeur.
 const busFields=()=>{
  const u=s.bus
  if(u.kind&&!(u.key||u.sda||u.mosi))Object.assign(u,busDefaults(u.kind))
  $('anBus').innerHTML='<div class="pair">'+pick('bsKind','Bus',[['','Aucun'],['uart','UART (série)'],['i2c','I²C'],['spi','SPI']],u.kind)+(u.kind==='uart'?uartFields('bs',u):u.kind==='i2c'?pick('bsSda','SDA',keyOptions(),u.sda)+pick('bsScl','SCL',keyOptions(),u.scl):u.kind==='spi'?pick('bsMosi','MOSI',keyOptions(),u.mosi)+pick('bsSck','SCK',keyOptions(),u.sck)+pick('bsMiso','MISO',keyOptions('Aucune'),u.miso)+pick('bsCs','CS',keyOptions('Aucune'),u.cs):'')+'</div>'
  $('anBus').onchange=()=>{
   if(val('bsKind')!==u.kind){for(const k of Object.keys(u))delete u[k];u.kind=val('bsKind');Object.assign(u,busDefaults(u.kind));busFields();finder()}
   else if(u.kind==='uart')readUart('bs',u)
   else if(u.kind==='i2c')Object.assign(u,{sda:val('bsSda'),scl:val('bsScl')})
   else if(u.kind==='spi')Object.assign(u,{mosi:val('bsMosi'),sck:val('bsSck'),miso:val('bsMiso'),cs:val('bsCs')})
   save();redraw();frames()
  }
 }
 busFields()
 $('anFrames').onclick=e=>{const t=e.target.closest('[data-at]');if(t)goto(+t.dataset.at,+t.dataset.to)}
 // Recherche.
 let find={kind:'both',key:'',text:'',ms:1},hits=[],place=-1
 const finder=()=>{
  const k=find.kind,edge=['up','down','both','short','long'].includes(k)
  $('anFind').innerHTML='<div class="pair">'+pick('fdKind','Chercher',[['both','Un front'],['up','Un front montant'],['down','Un front descendant'],['short','Un niveau plus court que…'],['long','Un niveau plus long que…'],['byte','Un octet ou une adresse du bus'],['error','Une erreur du bus'],['serial','Un message série'],['call','L’appel d’une fonction']],k)+
   (edge?pick('fdKey','Voie',keyOptions(),find.key||(find.key=shownKeys()[0]||'')):'')+(['short','long'].includes(k)?input('fdMs','Durée (ms)',find.ms,'number','min="0" step="any"'):'')+(['byte','serial','call'].includes(k)?input('fdText',k==='byte'?'Octet, adresse ou mot':k==='serial'?'Texte':'Nom de la fonction',find.text,'search','placeholder="vide : tous" autocapitalize="off" autocorrect="off" spellcheck="false"'):'')+'</div>'+
   '<div class="pair">'+action('fdFirst','Premier')+action('fdPrev','Précédent')+action('fdNext','Suivant','','primary')+'</div><p id="fdState" role="status"></p>'
  const look=()=>{
   find={kind:val('fdKind'),key:$('fdKey')?val('fdKey'):find.key,text:$('fdText')?val('fdText'):find.text,ms:$('fdMs')?+val('fdMs'):find.ms}
   if(['byte','error'].includes(find.kind)&&!s.bus.kind){$('fdState').textContent='Choisis d’abord un bus dans « Décoder un bus ».';hits=[];return}
   hits=searchTrace(traceSource(),{...find,bus:s.bus})
  }
  const show=()=>{$('fdState').textContent=hits.length?(place+1)+' sur '+hits.length+(hits.length>=2000?' ou plus':'')+' · '+traceTime(hits[place].t)+' · '+hits[place].text:'Rien de tel dans '+(analyser.shown<0?'la simulation':'cette capture')+'.';if(hits.length)goto(hits[place].t,hits[place].to)}
  $('fdKind').onchange=()=>{find.kind=val('fdKind');place=-1;finder()}
  $('fdFirst').onclick=()=>{look();place=0;show()}
  const from=()=>analyser.found?.t??analyser.cursors[analyser.active]??-Infinity
  $('fdNext').onclick=()=>{look();const t=from();place=hits.findIndex(h=>h.t>t+1e-9);if(place<0)place=0;show()}
  $('fdPrev').onclick=()=>{look();const t=from();place=hits.findLastIndex(h=>h.t<t-1e-9);if(place<0)place=hits.length-1;show()}
  if($('fdText'))$('fdText').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('fdNext').click()}}
 }
 finder()
 // Durée des fonctions, et ce qui retarde un signal.
 let late={cause:'',effect:'',dir:'both',result:''}
 const times=()=>{
  const box=$('anTime');if(!box||!$('anTimeBox').open)return
  const src=traceSource(),rows=new Map()
  for(const c of src.calls){if(c.kind!=='fn'||c.name==='setup'||c.name==='loop'||c.to==null)continue;const ms=c.to-c.from,r=rows.get(c.name)||{n:0,sum:0,min:Infinity,max:0};r.n++;r.sum+=ms;r.min=Math.min(r.min,ms);r.max=Math.max(r.max,ms);rows.set(c.name,r)}
  const instant=[...lastRun.stats||[]].filter(([n])=>!rows.has(n)),keys=keyOptions()
  const table=rows.size?elTable(['Fonction','Appels','Durée','Total'],[...rows].sort((a,b)=>b[1].sum-a[1].sum).slice(0,20).map(([n,r])=>['<b>'+esc(n)+'()</b>',r.n,esc(r.max-r.min<1e-6?traceTime(r.max):'de '+traceTime(r.min)+' à '+traceTime(r.max)),esc(traceTime(r.sum))])):note('Aucune fonction du programme n’a pris de temps simulé.')
  const html=table+(instant.length?note('Sans durée simulée : '+instant.slice(0,12).map(([n,x])=>n+'() × '+x.calls).join(', ')+'.'):'')
  if(!box.querySelector('#anLate')){
   box.innerHTML='<div id="anStats"></div><h3>Qu’est-ce qui retarde un signal ?</h3>'+note('Compare un signal à sa cause. Le studio montre l’attente la plus longue et les appels qui l’ont remplie.')+'<div class="pair" id="anLate">'+pick('ltCause','Cause',[['','Son front précédent'],...keys],late.cause)+pick('ltDir','Front de la cause',[['both','Montant ou descendant'],['up','Montant'],['down','Descendant']],late.dir)+pick('ltEffect','Signal retardé',keys,late.effect||shownKeys()[0])+action('ltGo','Trouver le plus grand retard','search','primary')+'</div><div id="ltOut"></div>'+note('Le calcul du processeur ne compte pas : seules les attentes prennent du temps ici.')
   $('ltGo').onclick=()=>{
    late={cause:val('ltCause'),effect:val('ltEffect'),dir:val('ltDir')}
    const now=traceSource(),list=late.cause?latencies(now.trace,late.cause,late.effect,late.dir,now.from,now.to):edgeGaps(now,late.effect)
    if(!list.length){$('ltOut').innerHTML=note('Pas assez de fronts sur ces voies.');return}
    const worst=list.reduce((a,b)=>b.ms>a.ms?b:a),causes=delayCauses(now.calls,worst.from,worst.to)
    Object.assign(analyser,{follow:false,from:worst.from-worst.ms*.15,to:worst.to+worst.ms*.15,found:null,cursors:[worst.from,worst.to]});if(!worst.ms)analyser.to=analyser.from+1
    $('ltOut').innerHTML='<p><b>'+esc(traceTime(worst.ms))+'</b> au pire'+(list.length>1?', sur '+list.length+' mesures (au mieux '+esc(traceTime(Math.min(...list.map(l=>l.ms))))+')':'')+'. Curseurs A et B posés à cet endroit.</p>'+
     (worst.ms>0?elTable(['Ce qui a pris le temps','Durée','Part'],causes.slice(0,8).map(c=>[(c.kind==='wait'?esc(c.name)+'()':'<b>'+esc(c.name)+(c.kind==='fn'?'()':'')+'</b>')+(c.line?' · <button class="link" data-line="'+c.line+'">ligne '+c.line+'</button>':'')+(c.where?'<br><small>dans '+esc(c.where)+'</small>':''),esc(traceTime(c.ms)),Math.round(100*c.ms/worst.ms)+' %'])):note('Aucun retard : les deux fronts tombent au même instant simulé.'))
    redraw();frames()
   }
   box.onclick=e=>{const l=e.target.closest('[data-line]');if(l)gotoLine(+l.dataset.line)}
  }
  const st=$('anStats');if(st.dataset.html!==html){st.dataset.html=html;st.innerHTML=html}
 }
 $('anTimeBox').ontoggle=times
 // Relevé de référence.
 const reference=()=>{
  const ref=readReference()
  $('anRef').innerHTML=ref?note('« '+ref.name+' » · '+Object.values(ref.ch).map(c=>c.n).join(', ')+' · '+traceTime(ref.dur)+'.')+'<div class="pair">'+pick('rfAlign','Caler sur le premier front de',[['','La première voie qui bouge'],...Object.entries(ref.ch).map(([k,c])=>[k,c.n])])+input('rfTol','Écart accepté (ms)',referenceGap(ref),'number','min="0" step="any"')+action('rfGo','Comparer','check','primary')+'</div><div id="rfOut"></div><div class="pair">'+action('rfNew','Remplacer par cet essai','save')+action('rfDrop','Supprimer la référence','trash')+'</div>':
   note('Garde l’essai affiché comme modèle. Plus tard, compare un nouvel essai à ce modèle : l’heure de démarrage ne compte pas.')+input('rfName','Nom de la référence','Montage qui marche','text','maxlength="32"')+action('rfNew','Garder cet essai','save','primary')
  $('rfNew').onclick=()=>{
   const src=traceSource(),made=makeReference(src,shownKeys(),$('rfName')?val('rfName'):ref.name)
   if(!Object.keys(made.ch).length)return notice('Lance d’abord la simulation : il n’y a aucun signal à garder.')
   if(persist(referenceKey(),made)){analyser.compare=null;reference();notice('Référence gardée : '+Object.keys(made.ch).length+' voie(s).')}
  }
  if(!ref)return
  $('rfDrop').onclick=()=>{localStorage.removeItem(referenceKey());analyser.compare=null;reference();redraw();notice('Référence supprimée.')}
  $('rfGo').onclick=()=>{
   const src=traceSource(),r=compareReference(ref,src,{align:val('rfAlign'),tol:Math.max(0,+val('rfTol')||0)})
   if(r.error){$('rfOut').innerHTML='<p class="warn">'+esc(r.error)+'</p>';return}
   analyser.compare={...r,ref,src:analyser.shown}
   const n=r.diffs.length
   $('rfOut').innerHTML='<p class="'+(r.ok?'ok':'warn')+'">'+(r.ok?'Identique à la référence, à '+esc(traceTime(r.tol))+' près.':n?n+' différence'+(n>1?'s':'')+'.':'Les signaux sont identiques, mais pas les messages.')+'</p>'+
    note('Calage sur '+(ref.ch[r.key].n||r.key)+' : décalage de '+traceTime(r.shift)+'. Durée comparée : '+traceTime(Math.max(0,r.end-r.begin))+'.')+
    elTable(['Voie','Fronts identiques','Absents','En trop','Plus grand écart'],r.rows.map(x=>[esc(x.name),x.same,x.missing,x.extra,x.absent?'voie absente':esc(traceTime(x.drift))]))+
    (n?'<ul class="anList">'+r.diffs.slice(0,8).map(d=>'<li><button class="link" data-at="'+(d.t+r.shift+src.from)+'">'+esc(traceTime(d.t))+'</button> '+esc(d.text)+'</li>').join('')+'</ul>':'')+
    (r.log?'<p class="warn">Message n° '+r.log.line+' différent. Attendu : « '+esc(r.log.want)+' ». Reçu : « '+esc(r.log.got)+' ».</p>':r.lines?note(r.lines+' message'+(r.lines>1?'s':'')+' série identique'+(r.lines>1?'s':'')+'.'):'')
   redraw()
  }
  $('anRef').onclick=e=>{const t=e.target.closest('[data-at]');if(t)goto(+t.dataset.at)}
 }
 reference()
 $('anVcd').onclick=()=>{const src=traceSource();if(!src.trace.ch.size)return notice('Lance d’abord la simulation.');download(new Blob([traceVCD(src.trace,shownKeys(),Math.max(0,analyser.from),Math.min(src.to,analyser.to))]),'vcd')}
 $('anCsv').onclick=()=>{const src=traceSource();if(!src.trace.ch.size)return notice('Lance d’abord la simulation.');download(new Blob([traceCSV(src.trace,shownKeys(),Math.max(0,analyser.from),Math.min(src.to,analyser.to))]),'csv')}
 if(analyser.shown>=analyser.segments.length)analyser.shown=-1
 views();redraw();frames()
 // Pendant la simulation, l'écran se met à jour tout seul.
 let count=0
 const timer=setInterval(()=>{
  if(!canvas.isConnected||!$('popup').open){clearInterval(timer);analyser.open=false;return}
  const stamp=[vm?.now,running,analyser.armed,analyser.segments.length].join()
  if(stamp===drawn)return
  drawn=stamp;redraw()
  if(count++%4===0||!running){frames();times();if(analyser.shown<0&&document.activeElement!==$('anView'))views()}
 },120)
}
function gotoLine(line){closePanel();openTool('program');if(innerWidth<=1010)mobileView('edit');const rows=code.value.split('\n'),at=rows.slice(0,line-1).reduce((n,r)=>n+r.length+1,0);code.focus();code.setSelectionRange(at,at+(rows[line-1]||'').length);const row=$('highlight').children[line-1];if(row)$('editor').scrollTop=Math.max(0,row.offsetTop-65)}
const referenceKey=()=>'ocs-releve-'+storageKey
const readReference=()=>cleanReference(readStore(referenceKey(),null))
function trigText(t){
 return {edge:()=>'un front '+({up:'montant',down:'descendant'}[t.dir]||'')+' sur '+traceLabel(t.key),pattern:()=>'le motif '+Object.entries(t.bits||{}).map(([k,v])=>traceLabel(k)+' = '+v).join(', '),i2c:()=>'l’adresse I²C '+(t.address==null?'quelconque':hex2(t.address))+({read:' en lecture',write:' en écriture',nack:' sans réponse'}[t.way]||'')+(t.value!=null?' avec l’octet '+hex2(t.value):''),
  spi:()=>'l’octet SPI '+(t.value==null?'quelconque':hex2(t.value)),uart:()=>t.error?'une erreur UART':'l’UART '+(t.text?'« '+t.text+' »':'(premier octet)'),serial:()=>'le message « '+t.text+' »',error:()=>'une panne, une erreur ou un redémarrage'}[t.kind]().replace('  ',' ')
}
function trigProblem(t){
 if(t.kind==='edge'&&!t.key)return 'Choisis une voie.'
 if(t.kind==='pattern'&&!Object.keys(t.bits||{}).length)return 'Mets au moins une voie à 0 ou à 1.'
 if(t.kind==='i2c'&&(!t.sda||!t.scl||t.sda===t.scl))return 'Choisis deux voies différentes pour SDA et SCL.'
 if(t.kind==='spi'&&(!t.mosi||!t.sck))return 'Choisis les voies MOSI et SCK.'
 if(t.kind==='uart'){if(!t.key)return 'Choisis une voie.';t.bytes=parseBytes(t.text)}
 if(t.kind==='serial'&&!t.text)return 'Écris le texte à attendre.'
 return ''
}

// ── Noms des mesures (66) ──────────────────────────────────────────────
function setName(ref,name){
 const clean=cleanName(name),names={...lab.names}
 if(clean)names[ref]=clean;else delete names[ref]
 if(Object.keys(names).length)lab.names=names;else delete lab.names
 refreshLabels();probeOptions();save();render()
 // Le nouveau point est mesuré tout de suite, même si la simulation tourne.
 if(vm&&io?.trace){const root=io.root;io.root=k=>root(k);io.trace.group()}
}
function namesPanel(ref=''){
 const rows=Object.entries(lab.names||{}).filter(([k])=>part(k.split(':')[0]))
 panel('Noms des mesures',(ref?'<h3>'+esc(pinLabel(ref))+'</h3>'+input('nmText','Nom de cette mesure',lab.names?.[ref]||'','text','maxlength="32" autocorrect="off" spellcheck="false" placeholder="Commande de la LED"')+action('nmSave','Enregistrer','check','primary'):note('Un nom suit la mesure partout : schéma, câblage, oscilloscope, analyseur, CSV et VCD.')+action('nmPick','Choisir une borne sur le montage','cursor','primary'))+
  (rows.length?'<h3>Noms déjà donnés</h3>'+rows.map(([k,n],i)=>'<div class="pair anName">'+input('nm'+i,pinLabel(k),n,'text','maxlength="32"')+action('nmDel'+i,'Retirer','trash')+'</div>').join(''):''))
 if(ref){$('nmSave').onclick=()=>{setName(ref,val('nmText'));namesPanel();notice('Nom enregistré.')};$('nmText').focus();$('nmText').onkeydown=e=>{if(e.key==='Enter')$('nmSave').click()}}
 else $('nmPick').onclick=()=>tapPrompt('Touche la borne à nommer.',e=>{const k=e.target.closest('[data-terminal]')?.dataset.terminal||e.target.closest('[data-key]')?.dataset.key;if(!k)return false;namesPanel(k)})
 rows.forEach(([k],i)=>{$('nm'+i).onchange=()=>{setName(k,val('nm'+i));notice('Nom enregistré.')};$('nmDel'+i).onclick=()=>{setName(k,'');namesPanel();notice('Nom retiré.')}})
}
// Étiquettes sur la vue de câblage.
function nameTags(){
 if(typeof stage==='undefined'||schematic||!$('world'))return
 $('world').querySelector('#nameTags')?.remove()
 const list=Object.entries(lab.names||{}).filter(([k])=>part(k.split(':')[0]))
 if(!list.length)return
 $('world').insertAdjacentHTML('beforeend','<g id="nameTags" pointer-events="none">'+list.map(([ref,name])=>{const [x,y]=endpoint(ref)||[],w=name.length*6.3+12;return x==null?'':`<g transform="translate(${x} ${y})"><path d="M0 0l6-9h-12z"/><rect x="${-w/2}" y="-27" width="${w}" height="18" rx="5"/><text y="-14" text-anchor="middle">${esc(name)}</text></g>`}).join('')+'</g>')
}
if(typeof decorate==='function'){const before=decorate;decorate=function(){before();nameTags();faultMarks()}}

// ── Courbe attendue (63) ───────────────────────────────────────────────
function tolerancePanel(){
 refreshLabels()
 const c=lab.curve??={kind:'flat',text:'0 0\n100 3,3',dv:.2,dt:0,v:logicVoltage(),v0:0,high:logicVoltage(),low:0,period:1000,duty:50,start:0,tau:100,key:''},ref=readReference(),n=(id,label,v,extra='')=>input(id,label,v,'number','step="any" '+extra)
 const fields={flat:n('cvV','Tension attendue (V)',c.v),points:'<label>Points : temps en ms, puis volts. Un point par ligne.<textarea id="cvText" rows="5">'+esc(c.text)+'</textarea></label>',square:n('cvHigh','Haut (V)',c.high)+n('cvLow','Bas (V)',c.low)+n('cvPeriod','Période (ms)',c.period,'min="0.001"')+n('cvDuty','Temps haut (%)',c.duty,'min="0" max="100"')+n('cvStart','Départ (ms)',c.start),rc:n('cvV0','Départ (V)',c.v0)+n('cvV','Arrivée (V)',c.v)+n('cvTau','τ (ms)',c.tau,'min="0.001"')+n('cvStart','Début de la charge (ms)',c.start),reference:note(ref?'Courbe du relevé « '+ref.name+' ».':'Garde d’abord un relevé de référence dans l’analyseur logique.')}[c.kind]
 const keys=traceKeys()
 if(!keys.includes(c.key))c.key=shownKeys()[0]||keys[0]||''
 panel('Courbe attendue et tolérance',note('Compare une mesure à la courbe que tu attends. Les zones hors de la plage sont en rouge.')+'<div class="pair">'+pick('cvKey','Mesure',keys.map(k=>[k,traceLabel(k)]),c.key)+pick('cvKind','Courbe attendue',[['flat','Tension fixe'],['points','Points à relier'],['square','Créneaux'],['rc','Charge d’un condensateur'],['reference','Relevé de référence']],c.kind)+'</div><div class="pair" id="cvFields">'+fields+'</div>'+
  '<div class="pair">'+n('cvDv','Écart accepté (± V)',c.dv,'min="0"')+n('cvDt','Décalage accepté (± ms)',c.dt,'min="0"')+n('cvFrom','De (ms)',tolerancePanel.from??0,'min="0"')+n('cvTo','À (ms, 0 = fin)',tolerancePanel.to??0,'min="0"')+'</div>'+pair(action('cvGo','Comparer','check','primary'),action('cvRun','Démarrer ou mettre en pause','play'))+'<div id="cvOut"></div>',true)
 const read=()=>{
  for(const [id,k] of [['cvV','v'],['cvV0','v0'],['cvHigh','high'],['cvLow','low'],['cvPeriod','period'],['cvDuty','duty'],['cvStart','start'],['cvTau','tau'],['cvDv','dv'],['cvDt','dt']])if($(id)&&Number.isFinite(+val(id)))c[k]=+val(id)
  if($('cvText'))c.text=val('cvText')
  c.key=val('cvKey');tolerancePanel.from=+val('cvFrom')||0;tolerancePanel.to=+val('cvTo')||0;save()
 }
 $('cvKind').onchange=()=>{read();c.kind=val('cvKind');save();tolerancePanel()}
 $('cvRun').onclick=()=>$('run').click()
 $('cvGo').onclick=()=>{
  read()
  const src=traceSource(-1),a=tolerancePanel.from,z=tolerancePanel.to>a?tolerancePanel.to:src.to
  let curve={...c,duty:Math.max(0,Math.min(100,c.duty)),period:Math.max(1e-3,c.period),tau:Math.max(1e-3,c.tau)}
  if(c.kind==='points'){const pts=parseCurve(c.text);if(!pts)return notice('Écris chaque point ainsi : 100 3,3');curve={kind:'points',pts}}
  if(c.kind==='reference'){const pts=ref?.an[c.key];if(!pts)return notice(ref?'Ce relevé ne contient pas cette mesure.':'Aucun relevé de référence dans ce projet.');curve={kind:'points',pts}}
  const rows=src.samples.filter(p=>p.t>=a&&p.t<=z).map(p=>[p.t,p.values[c.key]??null])
  if(rows.length<2)return notice('Lance la simulation, puis compare.')
  notice('')
  const r=checkTolerance(rows,curve,c)
  $('cvOut').innerHTML='<p class="'+(r.zones.length?'warn':'ok')+'">'+(r.zones.length?'Hors plage pendant '+esc(fmtNum(100-r.share,1))+' % du temps, en '+r.zones.length+' zone'+(r.zones.length>1?'s':'')+'. Première sortie à '+esc(traceTime(r.first))+'.':'La mesure reste dans la plage du début à la fin.')+'</p>'+toleranceChart(r,curve,traceLabel(c.key))+
   (r.worst?note('Plus grand écart : '+fmtNum(Math.abs(r.worst.gap),3)+' V '+(r.worst.gap>0?'au-dessus':'en dessous')+' de la plage, à '+traceTime(r.worst.t)+'.'):'')+
   (r.zones.length?'<details><summary>Zones hors plage</summary>'+elTable(['De','À','Durée'],r.zones.slice(0,40).map(q=>[q.from,q.to,q.to-q.from].map(t=>esc(traceTime(t)))))+'</details>':'')
 }
 if(signals.length>1&&c.key)$('cvGo').click()
}
function toleranceChart(r,curve,label){
 const narrow=innerWidth<560,W=narrow?340:600,H=narrow?230:240,L=44,R=12,T=22,B=30,rows=r.rows,step=Math.max(1,Math.ceil(rows.length/1500)),pts=rows.filter((q,i)=>i%step===0||q.out!==rows[i-1]?.out)
 const x0=rows[0].t,x1=rows.at(-1).t,fin=pts.flatMap(q=>[q.lo,q.hi,q.v]).filter(Number.isFinite),y0=Math.min(0,...fin),y1=Math.max(...fin,.1)*1.06
 const X=t=>(L+(t-x0)/(x1-x0||1)*(W-L-R)).toFixed(1),Y=v=>(T+(1-(v-y0)/(y1-y0))*(H-T-B)).toFixed(1)
 let g=elTicks(y0,y1,4).map(v=>`<line class="grid" x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-6}" y="${+Y(v)+4}" text-anchor="end">${fmtNum(v)}</text>`).join('')+elTicks(x0,x1,narrow?3:6).map(v=>`<line class="grid" y1="${T}" y2="${H-B}" x1="${X(v)}" x2="${X(v)}"/><text x="${X(v)}" y="${H-B+16}" text-anchor="middle">${esc(traceTime(v))}</text>`).join('')
 g+=`<path class="tolBand" d="M${pts.map(q=>X(q.t)+' '+Y(q.hi)).join('L')}L${pts.slice().reverse().map(q=>X(q.t)+' '+Y(q.lo)).join('L')}Z"/>`
 g+=r.zones.map(z=>`<rect class="tolOut" x="${X(z.from)}" y="${T}" width="${Math.max(1.5,X(z.to)-X(z.from)).toFixed(1)}" height="${H-T-B}"/>`).join('')
 let d='',on=false;for(const q of pts){if(q.v==null){on=false;continue}d+=(on?'L':'M')+X(q.t)+' '+Y(q.v);on=true}
 const at=[...new Set([...pts.map(q=>q.t),...curveKnots(curve,x0,x1)])].sort((a,b)=>a-b)
 return `<figure class="elChart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mesure ${esc(label)} et plage attendue">${g}<path class="tolWant" d="M${at.map(t=>X(t)+' '+Y(curveValue(curve,t))).join('L')}"/><path class="tolGot" d="${d}"/><text x="${L}" y="13" class="unit">volts</text></svg><ul class="legend"><li><i class="tolGotKey"></i>${esc(label)}</li><li><i class="tolWantKey"></i>Attendu</li><li><i class="tolBandKey"></i>Plage acceptée</li><li><i class="tolOutKey"></i>Hors plage</li></ul></figure>`
}
register('Simulation','Analyseur logique',()=>analyserPanel(),'search','déclenchement trigger UART I²C SPI motif trame décoder recherche VCD CSV front capture référence fonction durée retard')
register('Simulation','Courbe attendue et tolérance',()=>tolerancePanel(),'wave','comparer mesure plage tension modèle créneau')
register('Simulation','Nommer une mesure',()=>namesPanel(),'pen','étiquette schéma nom CSV VCD')
