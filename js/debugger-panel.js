// Écran du débogueur : marques dans la marge, suivi à côté du code (#debugDock) et réglages des arrêts.
// Le moteur est dans debugger.js. Tout texte affiché vient d'un projet, peut-être reçu : esc() partout.
let dbgPinned=false,dbgRank=0,dbgSeen=new Map(),dbgWas=new Map(),dbgFolds={},dbgEdit=''
const debugStoppedRun=()=>debugRuns().find(r=>r.stopped)||null
const debugBoards=()=>parts.filter(p=>isBoard(p)&&p!==controller()&&p.enabled)
const debugWhere=(file,line,board='')=>(board?partLabel(part(board)||{})+', ':'')+(file==='sketch.ino'||file==='main.py'?'':file+', ')+'ligne '+line
const debugText2=(file,board)=>board?part(board)?.source||'':file===activeFile?code.value:files[file]||''

// ── Marge du code ──────────────────────────────────────────────────────
function drawBreakpoints(){
 const mine=new Map(debugData().stops.filter(s=>!s.board&&s.file===activeFile).map(s=>[s.line,s]))
 Array.from($('lines').children).forEach((el,i)=>{
  const s=mine.get(i+1),kind=!s?'':s.off?'arrêt en pause':s.log?'message':s.when||s.after?'arrêt avec condition':'arrêt'
  el.classList.toggle('bp',!!s&&!s.off);el.classList.toggle('bpIf',!!s&&!s.off&&!!(s.when||s.after||s.log));el.classList.toggle('bpOff',!!s?.off)
  if(s)el.title='Ligne '+(i+1)+' · '+kind+(s.when?' · si '+s.when:'')+' · clic droit : régler';else if(/^Ligne \d+ · /.test(el.title))el.title=''
 })
}
function debugChanged(){syncStops();drawBreakpoints();save();debugDock()}

// ── Avance ─────────────────────────────────────────────────────────────
// Avance jusqu'à l'arrêt suivant. Une longue attente passe vite : dix secondes simulées au plus, puis la lecture normale reprend.
function debugMove(kind){
 enableAudio();cancelAnimationFrame(frame);running=false
 try{
  if(!vm)prepareRun()
  if(!vm.canStop){state('Pas à pas');start=performance.now()-vm.now;tick(performance.now(),true);controls();return}
  const run=debugStoppedRun()||vm
  for(const r of debugRuns())if(r!==run)debugFree(r)
  dbgWas=new Map(dbgSeen);debugStep(run,kind);state('Pas à pas')
  const from=vm.now,real=performance.now()
  while(!debugStoppedRun()&&vm&&vm.now<from+10000&&performance.now()-real<700)runTo(vm.now+250,false)
  showFrame()
  if(!debugStoppedRun()){running=true;state('En cours');start=performance.now()-vm.now;frame=requestAnimationFrame(tick)}
 }catch(e){failure(e)}
 controls();debugDock()
}
// La lecture reprend : l'arrêt en cours est oublié, les autres restent.
function debugResume(){dbgWas=new Map(dbgSeen);for(const r of debugRuns())if(r.stopped||r.stepping)debugFree(r);debugDock()}
// Montre un fichier du projet sans arrêter le programme.
function lookFile(name){
 if(files[name]==null||name===activeFile)return
 saveFile();activeFile=name;code.value=files[name];$('editor').scrollTop=0;syntax();fileLabels();lint()
}
function debugShow(run){
 const s=run.stopped;dbgRank=0
 if(!debugBoard(run))lookFile(s.file)
 if(typeof announce==='function')announce(s.why+', '+debugWhere(s.file,s.line,debugBoard(run)))
 debugDock()
 if(debugBoard(run))markStep();else markStep(s.line,s.file)
}
// Fichier et ligne d'une erreur. Le C++ assemble plusieurs fichiers avant de les lire.
function errorPlace(e){
 if(e.place)return e.place
 if(!e.line||isPy()||typeof firmware7!=='undefined'&&firmware7)return {line:e.line}
 try{return placeOf(executable(),e.line)}catch(x){return x.place||{line:e.line}}
}

// ── Suivi à côté du code ───────────────────────────────────────────────
function debugRow(item,path,edit){
 const old=dbgWas.get(path),changed=old!==undefined&&old!==item.text;dbgSeen.set(path,item.text)
 const name='<span class="dbgName">'+esc(item.name)+'</span>',mark=changed?'<small class="dbgNew">changé</small>':''
 const editable=edit&&!item.kids?.length&&['nombre','logique','texte'].includes(item.kind)
 const value=dbgEdit===path?'<form class="dbgForm" data-path="'+esc(path)+'"><input value="'+esc(item.text.replace(/ · '.'$/,''))+'" aria-label="Nouvelle valeur de '+esc(item.name)+'" autocapitalize="off" autocomplete="off" spellcheck="false"><button class="action">Changer</button></form>'
  :editable?'<button class="dbgValue" data-edit="'+esc(path)+'" title="Changer la valeur de '+esc(item.name)+'">'+esc(item.text)+'</button>':'<code class="dbgValue">'+esc(item.text)+'</code>'
 if(item.kids?.length)return '<details class="dbgItem" data-fold="'+esc(path)+'" '+(dbgFolds[path]?'open':'')+'><summary>'+name+value+mark+'</summary>'+item.kids.map(k=>debugRow(k,path+(k.name[0]==='['?'':'.')+k.name,edit)).join('')+'</details>'
 return '<div class="dbgItem">'+name+value+mark+'</div>'
}
function debugExcerpt(run,s){
 const board=debugBoard(run);if(!board)return ''
 const rows=debugText2(s.file,board).split('\n'),from=Math.max(0,s.line-3)
 return '<pre class="dbgCode" aria-label="Programme de '+esc(partLabel(part(board)))+'">'+rows.slice(from,s.line+2).map((r,i)=>'<div class="'+(from+i+1===s.line?'executed':'')+'"><span>'+(from+i+1)+'</span>'+esc(r||' ')+'</div>').join('')+'</pre>'
}
const debugFold=(key,title,body,open=true)=>'<details class="dbgPart" data-fold="'+key+'" '+(dbgFolds[key]??open?'open':'')+'><summary>'+esc(title)+'</summary>'+body+'</details>'
function debugDock(){
 let el=$('debugDock')
 const run=debugStoppedRun(),on=!!vm&&(run||dbgPinned&&vm.canStop)||dbgPinned
 document.body.classList.toggle('debugging',!!on)
 if(!on){el?.remove();return}
 if(!el){$('editor').insertAdjacentHTML('afterend','<section id="debugDock" aria-label="Débogueur"></section>');el=$('debugDock');debugListen(el)}
 el.hidden=tool!=='program'
 const top=el.scrollTop,focus=document.activeElement?.closest?.('#debugDock')&&document.activeElement.id
 const s=run?.stopped,frames=s?.frames||[];if(dbgRank>=frames.length)dbgRank=0
 const f=frames[dbgRank],tools='<div class="dbgBar">'+button('dbgGo',run?'Continuer':running?'Mettre en pause':'Lancer',running&&!run?'pause':'play')+button('dbgOver','Ligne suivante','stepOver')+button('dbgInto','Entrer dans la fonction','stepInto')+button('dbgOut','Sortir de la fonction','stepOut')+
  '<p id="dbgWhy" role="status">'+(s?'<b>'+esc(s.why)+'</b> '+esc(debugWhere(s.file,s.line,debugBoard(run))):running?'En cours':vm?'En pause':'Programme arrêté')+'</p>'+button('dbgSet','Arrêts et surveillances','bug')+button('dbgClose','Fermer le suivi','close')+'</div>'
 let body=''
 if(s){
  dbgSeen=new Map()
  body+=debugExcerpt(run,s)
  if(s.late)body+='<p class="dbgHint">Arrêt demandé pendant une interruption : cette fonction est allée jusqu’au bout.</p>'
  if(!run.symbols&&!s.late)for(const v of f?.vars||[]){try{Object.assign(v,debugTree(run,run.evaluate(v.name,f)))}catch{}}
  body+=debugFold('locales',f?.name==='programme'||run.symbols?'Variables de cette fonction':'Variables de '+f?.name+'()',f?.vars.length?f.vars.map(v=>debugRow(v,'L:'+f.name+':'+v.name,true)).join(''):'<p class="dbgHint">'+(run.symbols?'Le programme compilé ne garde que les variables globales.':'Aucune variable ici.')+'</p>')
 }
 const watches=vm&&vm.canStop&&debugData().watch.length?debugWatch(run||vm,f):debugData().watch.map(w=>({...w,ok:true,text:'—',kind:''}))
 body+=debugFold('surveillances','Surveillances',watches.map((w,i)=>'<div class="dbgWatch'+(w.ok?'':' dbgBad')+'">'+debugRow({...w,name:w.text===undefined?'':debugData().watch[i].text,text:w.text},'W:'+debugData().watch[i].text,false)+button('dbgDrop'+i,'Ne plus surveiller '+debugData().watch[i].text,'close')+'</div>').join('')+
  '<form id="dbgAdd" class="dbgForm"><input id="dbgNew" placeholder="'+(isPy()?'liste[0]':'compteur * 2')+'" aria-label="Expression à surveiller" maxlength="160" autocapitalize="off" autocomplete="off" spellcheck="false"><button class="action">Surveiller</button></form>')
 if(s){
  if(frames.length>1)body+=debugFold('appels','Appels',frames.map((x,i)=>'<button class="dbgCall" data-rank="'+i+'" aria-pressed="'+(i===dbgRank)+'"><span>'+esc(x.name)+(x.name==='programme'?'':'()')+'</span><small>'+esc(x.line?debugWhere(x.file,x.line):'')+'</small></button>').join(''))
  const g=debugGlobals(run);if(g.length)body+=debugFold('globales','Variables globales',g.map(v=>debugRow(v,'G:'+v.name,!v.fixed&&!run.symbols)).join(''),g.length<13)
 }
 el.innerHTML=tools+'<div class="dbgBody">'+body+'</div>'
 for(const id of ['dbgOver','dbgInto','dbgOut'])$(id).disabled=running
 if(vm&&!vm.canStop)$('dbgOver').hidden=$('dbgOut').hidden=true
 if(focus&&$(focus))$(focus).focus({preventScroll:true})
 const editing=el.querySelector('.dbgItem .dbgForm input');if(editing){editing.focus();editing.select()}
 el.scrollTop=top
}
function debugListen(el){
 el.addEventListener('toggle',e=>{const k=e.target.dataset?.fold;if(k)dbgFolds[k]=e.target.open},true)
 el.onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  if(b.id==='dbgGo')$('run').click()
  else if(b.id==='dbgOver')debugMove('over')
  else if(b.id==='dbgInto')debugMove('into')
  else if(b.id==='dbgOut')debugMove('out')
  else if(b.id==='dbgSet')debugPanel()
  else if(b.id==='dbgClose'){dbgPinned=false;const r=debugStoppedRun();if(r)debugResume();state(vm?'En pause':'Prêt');debugDock();controls()}
  else if(b.id.startsWith('dbgDrop')){lab.debug.watch.splice(+b.id.slice(7),1);debugChanged()}
  else if(b.dataset.edit){e.preventDefault();dbgEdit=b.dataset.edit;debugDock()}
  else if(b.dataset.rank){dbgRank=+b.dataset.rank;const run=debugStoppedRun(),f=run.stopped.frames[dbgRank];if(!debugBoard(run)&&f.line&&files[f.file]!=null){lookFile(f.file);markStep(f.line,f.file)}debugDock()}
 }
 el.onkeydown=e=>{if(e.key==='Escape'&&dbgEdit){dbgEdit='';debugDock()}}
 el.onsubmit=e=>{
  e.preventDefault();const form=e.target,text=form.querySelector('input').value.trim()
  if(form.id==='dbgAdd'){if(debugWatchAdd(text))$('dbgNew')?.focus();return}
  const run=debugStoppedRun(),path=form.dataset.path;dbgEdit=''
  if(run&&text)try{debugSet(run,path.replace(/^G:/,'').replace(/^L:[^:]*:/,''),text,run.stopped.frames[dbgRank])}catch(x){toast(x.message)}
  debugDock()
 }
}
// Une expression est relue avant d'être gardée : l'erreur se voit tout de suite.
function debugCheck(text){
 if(!text)throw Error('Écris une expression, par exemple compteur ou t[2].')
 if(!isPy())cppOnlyReads(cppExpression(text))
 else if(vm?.py)try{vm.evaluate(text)}catch(e){if(/pourrait agir|non comprise/.test(e.message))throw e}
}
function debugWatchAdd(text,stop=false){
 try{debugCheck(text)}catch(e){toast(e.message);return false}
 lab.debug=cleanDebug(lab.debug);lab.debug.watch=lab.debug.watch.filter(w=>w.text!==text);lab.debug.watch.push({text,...(stop&&{stop:true})});lab.debug=cleanDebug(lab.debug);debugChanged();return true
}

// ── Réglages ───────────────────────────────────────────────────────────
function debugPanel(){
 const d=lab.debug=cleanDebug(lab.debug),boards=debugBoards()
 const line=s=>debugText2(s.file,s.board).split('\n')[s.line-1]?.trim()||'ligne vide'
 const rules=s=>[s.when&&'si '+s.when,s.after&&'après '+s.after+' passage'+(s.after>1?'s':''),s.log&&'écrit « '+s.log+' »'].filter(Boolean).join(' · ')
 panel('Débogueur',note('Clique sur un numéro de ligne pour poser un arrêt. Le programme s’arrête juste avant cette ligne.')+
  (typeof firmware7!=='undefined'&&firmware7?'<p class="warn">Programme compilé : seuls les arrêts simples de sketch.ino comptent. Conditions et surveillances demandent le programme source.</p>':'')+
  '<h3>Arrêts</h3>'+(d.stops.map((s,i)=>'<div class="dbgStop"><label class="tick"><input type="checkbox" id="dbgOn'+i+'" '+(s.off?'':'checked')+'><span><b>'+esc(debugWhere(s.file,s.line,s.board))+'</b><code>'+esc(line(s).slice(0,80))+'</code>'+(rules(s)?'<small>'+esc(rules(s))+'</small>':'')+'</span></label>'+pair(action('dbgFix'+i,'Régler','pen'),action('dbgCut'+i,'Retirer','trash'))+'</div>').join('')||note('Aucun arrêt posé.'))+
  '<form id="dbgPut" class="pair">'+pick('dbgFile','Programme',[...Object.keys(files).filter(f=>f.endsWith('.py')===isPy()).map(f=>['|'+f,f]),...boards.map(p=>[p.id+'|'+(p.python?'main.py':'sketch.ino'),partLabel(p)])],'|'+activeFile)+input('dbgLine','Ligne',code.value.slice(0,code.selectionStart).split('\n').length,'number','min="1" max="20000" required')+'<button class="action">Ajouter un arrêt</button></form>'+
  '<h3>Surveillances</h3>'+note('Une surveillance lit une variable ou un calcul. Elle peut aussi arrêter le programme quand la valeur change.')+
  d.watch.map((w,i)=>'<div class="dbgStop"><label class="tick"><input type="checkbox" id="dbgEye'+i+'" '+(w.stop?'checked':'')+'><span><b>'+esc(w.text)+'</b><small>Arrêter quand elle change</small></span></label>'+action('dbgBlind'+i,'Retirer','trash')+'</div>').join('')+
  '<form id="dbgWatch" class="pair">'+input('dbgText','Variable ou calcul','','text','maxlength="160" autocapitalize="off" autocomplete="off" spellcheck="false"')+'<button class="action">Surveiller</button></form>'+
  pair(action('dbgSide',dbgPinned?'Fermer le suivi':'Ouvrir le suivi à côté du code','code'),d.stops.length?action('clearBreak','Retirer tous les arrêts','trash'):''))
 const redo=()=>{debugChanged();debugPanel()}
 d.stops.forEach((s,i)=>{$('dbgOn'+i).onchange=e=>{if(e.target.checked)delete s.off;else s.off=true;debugChanged()};$('dbgFix'+i).onclick=()=>stopPanel(s);$('dbgCut'+i).onclick=()=>{d.stops.splice(i,1);redo()}})
 d.watch.forEach((w,i)=>{$('dbgEye'+i).onchange=e=>{if(e.target.checked)w.stop=true;else delete w.stop;debugChanged()};$('dbgBlind'+i).onclick=()=>{d.watch.splice(i,1);redo()}})
 $('dbgPut').onsubmit=e=>{
  e.preventDefault();const [board,file]=val('dbgFile').split('|'),n=+val('dbgLine'),rows=debugText2(file,board).split('\n').length
  if(!(n>=1&&n<=rows))return notice('Ce programme a '+rows+' lignes.')
  if(d.stops.some(s=>s.file===file&&s.line===n&&(s.board||'')===board))return notice('Un arrêt existe déjà sur cette ligne.')
  toggleStop(file,n,board);redo()
 }
 $('dbgWatch').onsubmit=e=>{e.preventDefault();try{debugCheck(val('dbgText').trim())}catch(x){return notice(x.message)}debugWatchAdd(val('dbgText').trim());debugPanel()}
 $('dbgSide').onclick=()=>{dbgPinned=!dbgPinned;closePanel();openTool('program');if(innerWidth<=1010&&dbgPinned)mobileView('edit');debugDock()}
 if($('clearBreak'))$('clearBreak').onclick=()=>{d.stops=[];redo()}
}
function stopPanel(s){
 panel('Arrêt · '+debugWhere(s.file,s.line,s.board),'<form id="dbgRule">'+input('dbgWhen','Condition (facultative)',s.when||'','text','maxlength="160" placeholder="'+(s.file.endsWith('.py')?'n &gt; 10':'i == 10')+'" autocapitalize="off" autocomplete="off" spellcheck="false"')+
  note('L’arrêt compte seulement quand cette condition est vraie.')+
  input('dbgAfter','Passages à laisser passer',s.after||0,'number','min="0" max="999999"')+
  input('dbgLog','Message à écrire au lieu d’arrêter (facultatif)',s.log||'','text','maxlength="160" placeholder="i vaut {i}" autocapitalize="off" autocomplete="off" spellcheck="false"')+
  note('Le message part dans le moniteur série. Entre accolades, il donne une valeur.')+
  pair('<button class="action">'+icon('check')+'<span>Enregistrer</span></button>',action('dbgBack','Annuler'),action('dbgGone','Retirer cet arrêt','trash'))+'</form>')
 $('dbgBack').onclick=debugPanel
 $('dbgGone').onclick=()=>{lab.debug.stops=lab.debug.stops.filter(x=>x!==s);debugChanged();debugPanel()}
 $('dbgRule').onsubmit=e=>{
  e.preventDefault();const when=val('dbgWhen').trim(),log=val('dbgLog').trim()
  if(!s.file.endsWith('.py'))try{if(when)cppOnlyReads(cppExpression(when));for(const m of log.matchAll(/\{([^{}]+)\}/g))cppOnlyReads(cppExpression(m[1]))}catch(x){return notice(x.message)}
  for(const [k,v] of [['when',when],['after',Math.max(0,Math.floor(+val('dbgAfter')||0))],['log',log]])if(v)s[k]=v;else delete s[k]
  debugChanged();debugPanel()
 }
}
function installDebugger(){
 const at=e=>[...$('lines').children].indexOf(e.target)+1
 $('lines').onclick=e=>{const n=at(e);if(n){toggleStop(activeFile,n);debugChanged()}}
 $('lines').oncontextmenu=e=>{
  const n=at(e);if(!n)return
  e.preventDefault();const find=()=>lab.debug?.stops.find(s=>!s.board&&s.file===activeFile&&s.line===n)
  if(!find()){toggleStop(activeFile,n);debugChanged()}
  stopPanel(find())
 }
 // Avant toute autre écoute : files garde encore l'ancien texte.
 $('editor').addEventListener('input',e=>{if(e.target===code)moveStops(activeFile,files[activeFile]??'',code.value)},true)
 // Pendant la lecture, les surveillances suivent le programme, quatre fois par seconde.
 setInterval(()=>{if(running&&dbgPinned&&!dbgEdit&&$('debugDock')&&!$('debugDock').hidden&&!$('debugDock').contains(document.activeElement?.closest('input')))debugDock()},250)
}
