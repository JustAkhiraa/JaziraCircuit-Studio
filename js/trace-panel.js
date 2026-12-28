// Analyseur logique (points 61, 62, 64, 65, 66, 67 et 68) : capture, affichage et commandes.
// Le calcul est dans trace.js.
let analyser={armed:false,open:false,scanned:0,hit:null,segments:[],shown:-1,from:0,to:0,follow:true,cursors:[null,null],active:0,found:null,compare:null}
let lastRun={log:[],calls:[],stats:new Map(),vars:{}}
const scopeDefault={keys:null,analog:'',span:100,pre:25,mode:'once',stop:true,trig:{kind:'edge',key:'',dir:'up'},bus:{kind:''}}
const scopeOf=()=>lab.scope??=structuredClone(scopeDefault)


// ── Pendant la simulation ──────────────────────────────────────────────
onStep('start',()=>{
 refreshLabels()
 startTrace(io)
 Object.assign(analyser,{scanned:-1e-9,hit:null,shown:-1,compare:null,found:null,cursors:[null,null]})
 if(analyser.armed)analyser.segments=[]
 lastRun={log:vm.log,calls:vm.calls||[],stats:vm.stats,vars:vm.vars}
})
onStep('sample',values=>{
 if(!io.trace)return
 traceSample(io.trace,io,vm,values)
 Object.assign(lastRun,{log:vm.log,calls:vm.calls||[],stats:vm.stats})
 if(analyser.armed)watchTrigger(vm.now)
})
onStep('fine',()=>analyser.armed||analyser.open)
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
// Ce que l'on regarde : la simulation en cours (−1) ou une capture.
function traceSource(index=analyser.shown){
 if(index>=0&&analyser.segments[index])return analyser.segments[index]
 const tr=io?.trace||newTrace()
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
 let y=top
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
 const cx={}
 traceView(cx);traceSettings(cx);traceResults(cx)
 const {views,redraw,frames,canvas,times}=cx
 if(analyser.shown>=analyser.segments.length)analyser.shown=-1
 views();redraw();frames()
 // Pendant la simulation, l'écran se met à jour tout seul.
 let count=0
 const timer=setInterval(()=>{
  if(!canvas.isConnected||!$('popup').open){clearInterval(timer);analyser.open=false;return}
  const stamp=[vm?.now,running,analyser.armed,analyser.segments.length].join()
  if(stamp===cx.drawn)return
  cx.drawn=stamp;redraw()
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
 if(schematic||!$('world'))return
 $('world').querySelector('#nameTags')?.remove()
 const list=Object.entries(lab.names||{}).filter(([k])=>part(k.split(':')[0]))
 if(!list.length)return
 $('world').insertAdjacentHTML('beforeend','<g id="nameTags" pointer-events="none">'+list.map(([ref,name])=>{const [x,y]=endpoint(ref)||[],w=name.length*6.3+12;return x==null?'':`<g transform="translate(${x} ${y})"><path d="M0 0l6-9h-12z"/><rect x="${-w/2}" y="-27" width="${w}" height="18" rx="5"/><text y="-14" text-anchor="middle">${esc(name)}</text></g>`}).join('')+'</g>')
}
onStep('decorate',nameTags)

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
