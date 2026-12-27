// Débogueur, sans écran : points d'arrêt avec condition, passages et message, surveillances,
// variables de chaque appel, avance ligne par ligne. L'écran est dans debugger-panel.js.
// lab.debug = {stops:[{file,line,board,when,after,log,off}], watch:[{text,stop}]}. Les lignes sont celles des fichiers du projet.
const debugNew=()=>({stops:[],watch:[]})
function cleanDebug(d){
 const out=debugNew(),short=(v,n)=>typeof v==='string'?v.slice(0,n):''
 for(const s of Array.isArray(d?.stops)?d.stops.slice(0,100):[]){
  if(!s||typeof s.file!=='string'||!/^[\w.\/-]{1,80}$/.test(s.file)||!Number.isInteger(s.line)||s.line<1||s.line>20000)continue
  const board=typeof s.board==='string'&&/^[\w-]{1,40}$/.test(s.board)?s.board:'',one={file:s.file,line:s.line,...(board&&{board}),...(s.when&&{when:short(s.when,160)}),...(Number.isInteger(s.after)&&s.after>0&&s.after<1e6&&{after:s.after}),...(s.log&&{log:short(s.log,160)}),...(s.off===true&&{off:true})}
  if(!out.stops.some(x=>x.file===one.file&&x.line===one.line&&(x.board||'')===board))out.stops.push(one)
 }
 for(const w of Array.isArray(d?.watch)?d.watch.slice(0,30):[])if(typeof w?.text==='string'&&w.text.trim()&&!out.watch.some(x=>x.text===w.text.trim().slice(0,160)))out.watch.push({text:w.text.trim().slice(0,160),...(w.stop===true&&{stop:true})})
 return out
}
const debugData=()=>typeof lab==='undefined'?debugNew():lab.debug||debugNew()
const debugMain=()=>typeof isPy==='function'&&isPy()?'main.py':'sketch.ino'
// Arrêts du fichier principal, sans condition : l'image AVR compilée ne connaît que ceux-là.
const breakpoints=new Set()
function syncStops(){
 breakpoints.clear()
 for(const s of debugData().stops)if(!s.board&&!s.off&&s.file===debugMain())breakpoints.add(s.line)
 for(const run of debugRuns())debugReady(run)
}
const debugRuns=()=>[...(typeof vm!=='undefined'&&vm?[vm]:[]),...(typeof others==='undefined'?[]:others.map(o=>o.run))]
function toggleStop(file,line,board=''){
 lab.debug=cleanDebug(lab.debug);const at=lab.debug.stops.findIndex(s=>s.file===file&&s.line===line&&(s.board||'')===board)
 if(at>=0)lab.debug.stops.splice(at,1);else lab.debug.stops.push({file,line,...(board&&{board})})
 syncStops();return at<0
}
// Une ligne ajoutée ou retirée dans un fichier déplace les arrêts qui la suivent.
function moveStops(file,before,after){
 const list=lab.debug?.stops?.filter(s=>s.file===file&&!s.board);if(!list?.length||before===after)return
 const a=before.split('\n'),b=after.split('\n'),gap=b.length-a.length;if(!gap)return
 let same=0;while(same<a.length&&same<b.length&&a[same]===b[same])same++
 let tail=0;while(tail<a.length-same&&tail<b.length-same&&a[a.length-1-tail]===b[b.length-1-tail])tail++
 lab.debug.stops=lab.debug.stops.filter(s=>{
  if(s.file!==file||s.board||s.line<=same)return true
  if(s.line>a.length-tail){s.line+=gap;return true}
  return s.line<=b.length-tail
 });lab.debug=cleanDebug(lab.debug);syncStops()
}
// La carte d'un programme : '' pour la carte active, sinon son identifiant.
const debugBoard=run=>{const id=run.port?.owner;return !id||typeof controller==='function'&&controller()?.id===id?'':id}
const debugFrom=(run,line)=>run.py?{file:run.file||run.mainFile||'main.py',line}:placeOf(run.source,line)
// Première ligne qui contient une instruction, à partir de la ligne demandée.
function stopRow(run,file,line){
 if(!run.codeLines)return null
 let best=null
 if(run.py){for(const l of run.codeLines.get(file)||[])if(l>=line&&(best===null||l<best))best=l;return best}
 for(const row of run.codeLines){const p=placeOf(run.source,row);if(p?.file===file&&p.line>=line&&(!best||p.line<best.line))best={row,line:p.line}}
 return best
}
// Prépare un programme. Sans arrêt, sans surveillance et sans pas en cours, rien n'est vérifié à chaque instruction.
function debugReady(run){
 if(!run?.canStop)return
 const board=debugBoard(run),data=debugData(),rows=new Map(),py=run.py,step=run.stepping
 for(const s of data.stops){
  if(s.off||(s.board||'')!==board)continue
  const at=stopRow(run,s.file,s.line);if(at!==null)rows.set(py?s.file+':'+at:at.row,s)
 }
 const eyes=data.watch.filter(w=>w.stop)
 if(!rows.size&&!eyes.length&&!step){run.dbg=null;return}
 const old=run.eyes||new Map(),hits=run.hits??=new Map(),log=text=>{run.log.push({t:Math.max(run.now,run.wake),text:text+'\n'});if(run.log.length>500)run.log.shift()}
 run.eyes=old
 run.dbg=(line,fr,sc,file)=>{
  if(run.paused){if(run.stopped)run.stopped.late=true;return false}
  const at={fr,sc},go=run.stepping,deep=run.depthOf(),first=py||fr.at.first
  let why='',stop=null
  if(go&&first&&(go.kind==='into'||go.kind==='over'&&deep<=go.deep||go.kind==='out'&&deep<go.deep))why='Pas à pas'
  for(const w of eyes){
   let now;try{now=debugText(run,run.evaluate(w.text,at))}catch{continue}
   const had=old.has(w.text),was=old.get(w.text);old.set(w.text,now)
   if(had&&was!==now){why=w.text+' : '+was+' → '+now;break}
  }
  const s=first&&rows.get(py?file+':'+line:line)
  if(s){
   const key=s.file+':'+s.line;let ok=true,bad=''
   if(s.when)try{const r=run.evaluate(s.when,at);ok=run.truth(r.v)}catch(e){bad=e.message}
   if(ok){const n=(hits.get(key)||0)+1;hits.set(key,n);if(n<=(s.after||0))ok=false}
   if(bad){why='Condition à revoir · '+bad;stop=s}
   else if(ok&&s.log)log('Ligne '+s.line+' · '+s.log.replace(/\{([^{}]+)\}/g,(m,x)=>{try{return debugText(run,run.evaluate(x,at))}catch(e){return '('+e.message+')'}}))
   else if(ok){why='Point d’arrêt';stop=s}
  }
  if(!why)return false
  run.stepping=null;run.paused=true
  const place=py?{file,line}:placeOf(run.source,line)
  run.stopped={why,...place,row:line,fr,sc,stop,frames:null}
  run.stopped.frames=debugFrames(run)
  run.pauseText=why+' · '+(place.file===debugMain()?'':place.file+', ')+'ligne '+place.line
  debugReady(run);return true
 }
}
// Repart d'un arrêt : « into » entre dans la fonction, « over » la traverse, « out » en sort.
function debugStep(run,kind){run.stepping={kind,deep:run.depthOf()};run.stopped=null;debugReady(run)}
function debugFree(run){run.stepping=null;run.stopped=null;debugReady(run)}

// ── Valeurs ────────────────────────────────────────────────────────────
// Une valeur devient {text, kind, kids}. Les tableaux et les structures gardent leurs morceaux, trois niveaux au plus.
function debugTree(run,{v,t},deep=0){
 if(run.py)return pyTree(run,v,deep)
 const kids=(list,text,kind)=>({text,kind,kids:deep<3?list.slice(0,64).map(([name,x,k])=>({name,...debugTree(run,{v:x,t:k},deep+1)})):[]})
 if(v===undefined)return {text:'pas encore de valeur',kind:'vide'}
 if(t?.k==='ptr'){
  if(!v)return {text:'nullptr',kind:'adresse'}
  if(t.of?.ch)return {text:JSON.stringify(cppText(v)),kind:'texte'}
  const x=Array.isArray(v)?v:v.get?v.get():v
  if(Array.isArray(x))return debugTree(run,{v:x,t:{k:'arr',of:t.of}},deep)
  if(x&&typeof x==='object'&&!x.$)return {text:'adresse',kind:'adresse'}
  const one=debugTree(run,{v:x,t:t.of},deep);return {...one,text:'→ '+one.text}
 }
 if(v===null)return {text:'nullptr',kind:'adresse'}
 if(t?.k==='net'||v?.net)return {text:t?.cls||'objet',kind:'objet'}
 if(Array.isArray(v)){
  if(t?.of?.ch&&!t.list){let end=v.indexOf(0);if(end<0)end=v.length;return kids(v.map((x,k)=>['['+k+']',x,t.of]),JSON.stringify(cppText(v.slice(0,end))),'texte')}
  const one=v.slice(0,6).map(x=>debugTree(run,{v:x,t:t?.of},3).text).join(', ')
  return kids(v.map((x,k)=>['['+k+']',x,t?.of]),v.length+' valeur'+(v.length>1?'s':'')+' · '+one+(v.length>6?'…':''),'liste')
 }
 if(typeof v==='object'){
  const s=run.structOf?.(v.$);if(!s)return {text:v.$||t?.cls||'objet',kind:'objet'}
  const list=s.fields.filter(f=>f.name in v).map(f=>[f.name,v[f.name],f.type])
  return kids(list,s.name+' · '+list.slice(0,4).map(([n,x,k])=>n+' = '+debugTree(run,{v:x,t:k},3).text).join(', ')+(list.length>4?'…':''),'objet')
 }
 if(typeof v==='string')return {text:JSON.stringify(v),kind:'texte'}
 if(typeof v==='boolean'||t?.bool)return {text:v?'true':'false',kind:'logique'}
 if(t?.k==='float'||typeof v==='number'&&!Number.isInteger(v))return {text:Number.isFinite(v)?String(+Number(v).toPrecision(t?.f32===false?12:7)):isNaN(v)?'nan':v>0?'inf':'-inf',kind:'nombre'}
 if(t?.ch){const c=Number(v)&255;return {text:Number(v)+(c>31&&c<127?" · '"+String.fromCharCode(c)+"'":''),kind:'nombre'}}
 return {text:String(v),kind:'nombre'}
}
function pyTree(run,x,deep=0){
 const V=PYMINI.valeurs,kids=list=>deep<3?list.slice(0,64).map(([name,v])=>({name,...pyTree(run,v,deep+1)})):[]
 let text;try{text=V.repr(x)}catch{text=x?.t||'?'}
 if(text.length>160)text=text.slice(0,160)+'…'
 if(x.t==='list'||x.t==='liste'||x.t==='tuple')return {text,kind:'liste',kids:kids((x.v||[]).map((v,k)=>['['+k+']',v]))}
 if(x.t==='objet'&&x.attrs)return {text,kind:'objet',kids:kids(Object.entries(x.attrs))}
 return {text,kind:x.t==='str'?'texte':x.t==='bool'?'logique':'nombre'}
}
const debugText=(run,x)=>debugTree(run,x,3).text

// ── Appels et variables ────────────────────────────────────────────────
// Du plus proche au plus lointain : la fonction en cours, puis celles qui l'ont appelée.
function debugFrames(run){
 if(run.symbols)return run.stack().map(p=>({name:p.fn||'?',file:p.own?'sketch.ino':p.file,line:p.line,own:p.own,vars:[]}))
 const out=[],now=run.stopped
 let line=now?now.row:run.line,rank=0
 for(let c=run.inside?.();c;c=c.up){
  const here=run.py?{file:rank?c.file||run.mainFile:now?.file||run.file||run.mainFile,line}:placeOf(run.source,line||1)
  const sc=rank===0&&now?now.sc:c.fr?.at?.sc||c.sc,fr=rank===0&&now?now.fr:c.fr
  let list=[];try{list=run.py?run.pyLocals(rank):fr?run.localsOf(fr,sc,line):[]}catch{}
  out.push({name:/^λ/.test(c.name)?'fonction anonyme':c.name,...here,fr,sc,rank,vars:list.map(x=>({name:x.name,kept:x.kept,...debugTree(run,x)}))})
  line=c.at;rank++
 }
 if(run.py)out.push({name:'programme',file:run.mainFile,line:out.length?line:now?.line||run.line,rank,vars:[]})
 return out
}
const debugGlobals=run=>run.symbols?Object.entries(run.vars).map(([name,v])=>({name,text:typeof v==='object'?JSON.stringify(v):String(v),kind:'nombre'})):run.globalsOf?run.globalsOf().map(x=>({name:x.name,fixed:x.fixed,...debugTree(run,x)})):[]
// Valeur de chaque surveillance dans l'appel choisi, et si elle a changé depuis l'arrêt précédent.
function debugWatch(run,frame,seen){
 return debugData().watch.map(w=>{
  let r;try{r={ok:true,...debugTree(run,run.evaluate(w.text,frame))}}catch(e){r={ok:false,text:e.message}}
  const old=seen?.get(w.text);seen?.set(w.text,r.text);return {...w,...r,changed:old!==undefined&&old!==r.text}
 })
}
// Change une variable simple pendant un arrêt.
function debugSet(run,name,text,frame){
 if(!/^[A-Za-z_]\w*(?:\[\w+\]|\.\w+)*$/.test(name))throw Error('Choisis une variable simple.')
 if(run.py)run.pyChange(name+' = ('+text+')',frame?.rank??0)
 else {cppOnlyReads(cppExpression(text));run.evaluate(name+'=('+text+')',frame,true)}
}

// ── Branchement sur la machine ─────────────────────────────────────────
// C++ : l'arbre du programme donne ses lignes et ses portées (cpp.js). Python : PyMini rend chaque instruction avant de l'exécuter.
function debugAttach(run,source){
 if(run.py){run.canStop=true;run.truth=v=>PYMINI.valeurs.vrai(v)}
 else if(run.evaluate){run.canStop=true;run.source=source;run.truth=v=>typeof v==='string'||Array.isArray(v)||v&&typeof v==='object'?true:!!v}
 else return
 run.depthOf=()=>{const c=run.inside();return c?c.depth+1:0}
 debugReady(run)
}
