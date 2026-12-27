// Écran des exercices (points 91 à 94 et 100) : barre d'étape sur le montage, indices, multimètre, bilan, points de contrôle.
// Les vérifications sont dans exercises.js ; ce fichier ne fait qu'afficher et écouter.
let exoLast=0,exoHint={key:'',level:-1},meterMode=null,exoDrawn='',exoHold=false,lastFail=null
const exoActive=()=>!viewOnly&&!!lab.exo&&!!currentExo()
// Pendant un diagnostic, les réglages qui trahiraient la panne restent cachés.
const exoHides=()=>exoActive()&&!!currentExo().faults&&lab.exo.step<currentExo().steps.length
const levelNames=['Débutant','Intermédiaire']
const exoSay=t=>{if(typeof announce==='function')announce(t)}

// ── Barre d'étape ──────────────────────────────────────────────────────
function exoBar(force=false){
 let el=$('exoBar')
 if(!exoActive()){el?.remove();document.body.classList.remove('exo');return}
 // Sur grand écran, la barre se range dans le panneau de droite, au-dessus du code : le montage reste entier.
 // Sur tablette et téléphone, elle flotte sur le montage, qui lui garde une place fixe.
 const dock=innerWidth>1010
 if(el&&dock!==(el.parentElement===$('right'))){if(dock)$('right').insertBefore(el,$('tabs'));else $('canvas').append(el);force=true}
 const ex=currentExo(),e=lab.exo,n=ex.steps.length,done=e.step>=n,s=ex.steps[Math.min(e.step,n-1)]
 const key=[ex.id,e.step,done,e.fault,meterMode?1:0,exoHold].join('|')
 if(el&&!force&&key===exoDrawn)return exoState()
 exoDrawn=key
 document.body.classList.add('exo')
 if(!el){
  $('canvas').insertAdjacentHTML('beforeend','<section id="exoBar" aria-labelledby="exoTitle"></section>');el=$('exoBar')
  if(prefs.exoFold||innerWidth<=1010&&$('canvas').clientHeight<420)el.classList.add('folded')
  // La hauteur réelle sert à placer les messages au-dessus de la barre ; le montage, lui, garde sa place fixe.
  new ResizeObserver(()=>$('canvas').style.setProperty('--exoH',el.offsetHeight+'px')).observe(el)
 }
 const dots='<ol class="exoDots" aria-hidden="true">'+ex.steps.map((_,i)=>'<li class="'+(i<e.step?'done':i===e.step?'now':'')+'"></li>').join('')+'</ol>'
 const head='<header><span class="exoCount">'+(done?'Terminé':'Étape '+(e.step+1)+' sur '+n)+'</span>'+dots+b('exoSteps','Toutes les étapes et le bilan','layers')+b('exoFold',el.classList.contains('folded')?'Déplier la consigne':'Replier la consigne',el.classList.contains('folded')?'expand':'minus')+'</header>'
 if(done){
  const r=exoReport()
  el.innerHTML=head+'<h2 id="exoTitle">'+esc(ex.name)+' · terminé</h2><p class="exoText">'+esc(minutes(r.seconds)+', '+r.hints+' indice'+(r.hints>1?'s':'')+', '+r.tries+' vérification'+(r.tries>1?'s':'')+' à revoir.')+'</p><div class="exoActs">'+action('exoBilan','Voir le bilan','check','primary')+action('exoOther','Autre exercice','book')+'</div>'
  $('exoBilan').onclick=exoReportPanel;$('exoOther').onclick=exercisePanel
 }else{
  let extra=''
  if(s.do==='programme'&&s.fill)extra=action('exoFill','Mettre le programme','code')
  if(s.do==='choix')extra='<div class="exoChoices" role="group" aria-label="Réponses">'+s.options.map((o,i)=>'<button data-choice="'+i+'" aria-pressed="'+(exoMark().answer===i)+'">'+esc(o)+'</button>').join('')+'</div>'
  if(s.do==='mesure')extra=meterBox(s)
  if(s.when==='appui'&&testButton())extra+='<button id="exoHold" class="hold" aria-pressed="'+exoHold+'">'+icon('hand')+'<span>'+(exoHold?'Bouton bloqué appuyé':'Bloquer le bouton appuyé')+'</span></button>'
  el.innerHTML=head+'<h2 id="exoTitle">'+esc(s.title)+'</h2><p class="exoText">'+esc(s.text)+'</p>'+(extra?'<div class="exoExtra">'+extra+'</div>':'')+'<p id="exoState" class="exoState"></p><p id="exoHintText" class="exoHint" hidden></p><div class="exoActs">'+action('exoHintBtn','Indice','book')+(['mesure','choix'].includes(s.do)?'':action('exoCheck','Vérifier','check','primary'))+'</div>'
  $('exoHintBtn').onclick=exoHintNext
  if($('exoCheck'))$('exoCheck').onclick=()=>exoVerify(true)
  if($('exoFill'))$('exoFill').onclick=()=>{
   const text=isPy()?s.fill.py:s.fill.ino
   if(!text)return
   if(!checkpoint('Avant le programme de l’exercice'))return
   code.value=text;code.dispatchEvent(new Event('input'));syntax()
   toast('Programme mis dans '+activeFile+'. Ton ancienne version est dans « Versions et modèles ».')
  }
  el.querySelectorAll('[data-choice]').forEach(btn=>btn.onclick=()=>{
   const m=exoMark(),i=+btn.dataset.choice;m.answer=i
   if(i!==s.answer){m.tries++;exoState('Ce n’est pas ça. Relis tes observations, ou demande un indice.','warn');el.querySelectorAll('[data-choice]').forEach(x=>x.setAttribute('aria-pressed',x===btn));save();return}
   exoTick()
  })
  if($('exoHold'))$('exoHold').onclick=()=>{exoHold=!exoHold;if(!exoHold&&testButton())pressed.delete(testButton().id);exoTick();exoBar(true)}
  if(s.do==='mesure')bindMeter(s)
 }
 $('exoSteps').onclick=exoStepsPanel
 $('exoFold').onclick=()=>{el.classList.toggle('folded');prefs.exoFold=el.classList.contains('folded');persist('ocs-prefs',prefs);exoBar(true);adjust()}
 exoState()
 if(dock&&el.parentElement!==$('right'))$('right').insertBefore(el,$('tabs'))
 el.classList.toggle('docked',dock)
 adjust()
}
// Place gardée sous le montage, depuis le bas du canevas : marge de la barre, puis sa hauteur repliée ou une hauteur fixe.
// Barre masquée un instant (réglages d'une pièce sur téléphone) : la dernière place connue reste gardée.
let exoEdge=null
function exoReserve(){
 const el=$('exoBar')
 if(!el||el.parentElement!==$('canvas'))return exoEdge=null,0
 if(el.offsetHeight){
  const s=stage.getBoundingClientRect(),r=el.getBoundingClientRect(),folded=el.classList.contains('folded')
  exoEdge=Math.max(0,s.bottom-r.bottom)+(folded?r.height:innerWidth<=660?Math.round(stage.clientHeight*.38):Math.min(250,Math.round(stage.clientHeight*.4)))
 }
 return exoEdge||0
}
const minutes=s=>s<60?s+' s':Math.round(s/60)+' min'
// Ce que le studio voit pour l'étape en cours. Pas de région vivante ici : seules les étapes validées sont annoncées.
function exoState(text,kind=''){
 const el=$('exoState');if(!el)return
 if(text==null){const ex=currentExo(),s=ex?.steps[lab.exo.step];if(!s||['mesure','choix'].includes(s.do))return;text=checkStep(s,exoMark()).text;kind=''}
 if(el.textContent!==text)el.textContent=text
 el.className='exoState'+(kind?' '+kind:'')
}

// ── Vérification ───────────────────────────────────────────────────────
// Toutes les demi-secondes : le temps passé compte (page visible seulement), puis l'étape se vérifie seule.
function exoTick(){
 if(!exoActive())return
 const now=Date.now(),e=lab.exo,ex=currentExo()
 if(exoHold&&vm&&testButton())pressed.add(testButton().id)
 if(e.step>=ex.steps.length)return exoBar()
 if(!document.hidden&&exoLast)exoMark().ms+=Math.min(2000,now-exoLast)
 exoLast=now
 const r=advanceExo()
 if(r){
  exoHint={key:'',level:-1};meterMode=null
  if(ex.steps[e.step]?.when!=='appui'&&exoHold){exoHold=false;if(testButton())pressed.delete(testButton().id)}
  if(r.done){exoHold=false;toast('Exercice terminé. Bravo !');exoSay('Exercice terminé.')}
  else{const next=ex.steps[e.step];toast('Étape validée · '+r.step.title);exoSay('Étape '+(r.index+1)+' validée. Étape suivante : '+next.title+'. '+next.text)}
  save();exoBar(true)
 }else exoBar()
}
// Vérifier à la demande : un échec compte, et les erreurs rencontrées sont notées pour le bilan.
function exoVerify(asked){
 const s=currentExo().steps[lab.exo.step],m=exoMark(),r=checkStep(s,m)
 if(r.ok)return exoTick()
 if(asked){
  m.tries++
  for(const err of findErrors(network(new Set()),lastFail))if(!m.errors.includes(err.code)&&m.errors.length<20)m.errors.push(err.code)
  save()
 }
 exoState(r.text,'warn')
}

// ── Indices (point 92) ─────────────────────────────────────────────────
const globalSteps=['propre','led','tension','courant','serie','repare','choix']
function exoHintNext(){
 const ex=currentExo(),s=ex.steps[lab.exo.step],m=exoMark()
 if(!s)return
 const keys=['a','b','at'].flatMap(k=>s[k]?refKeys(s[k]):[]),ids=new Set(keys.map(k=>k.split(':')[0]))
 const errs=['piece','programme','marche','groupe','mesure'].includes(s.do)?[]:findErrors(network(new Set()),lastFail).filter(err=>globalSteps.includes(s.do)||(err.ref?keys.includes(err.ref):ids.has(err.id)))
 const err=errs[0],key=err?err.code+'|'+err.id:'étape|'+lab.exo.step
 exoHint.level=exoHint.key===key?Math.min(2,exoHint.level+1):0;exoHint.key=key
 const levels=err?err.levels:stepHints(s),text=levels[exoHint.level]
 m.hints++
 if(err&&!m.errors.includes(err.code))m.errors.push(err.code)
 lab.exo.help=(lab.exo.help||0)+1
 save()
 const el=$('exoHintText');el.hidden=false
 el.innerHTML='<b>Indice '+(exoHint.level+1)+' sur 3</b> '+esc(text)
 $('exoHintBtn').querySelector('span').textContent=exoHint.level<2?'Indice suivant':'Indice'
 exoSay('Indice '+(exoHint.level+1)+'. '+text)
 // Dès le deuxième indice, la pièce ou la borne concernée est montrée sur le montage.
 if(exoHint.level>0)exoLocate(err?err.ref||err.id:keys)
}
function stepHints(s){
 const goal=checkStep(s,exoMark()).text,name=roleNames[s.kind]||catalog[s.kind]?.name||'la pièce'
 const two=s.a&&s.b?refText(s.a)+' et '+refText(s.b):''
 const map={
  piece:[s.text,'Ouvre la liste des composants : à gauche, ou l’onglet « Composants » en bas sur téléphone.','Tape « '+(name.replace(/^(la|le|l’) /,''))+' » dans la recherche, puis touche la pièce et le canevas.'],
  liaison:[goal,'Les deux bornes à relier : '+two+'. Elles brillent sur le montage.','Touche la première borne, puis la seconde : le fil se pose.'+(s.via?' Passe par une patte de la résistance, puis par l’autre.':'')],
  separation:[goal,two+' ne doivent pas se toucher.','Retire le fil qui les relie, ou déplace la pièce.'],
  programme:[s.text,goal,s.fill?'Touche « Mettre le programme » dans cette barre.':'Écris pinMode('+s.pin+', OUTPUT) dans setup().'],
  marche:[s.text,'Le bouton vert « Démarrer la simulation » est en haut.','Touche ce bouton, ou Ctrl + Entrée.'],
  groupe:[s.text,'Glisse sur une zone vide du canevas : un rectangle apparaît. Il doit entourer les deux pièces.','Puis fais glisser une des pièces : tout le groupe suit. Au clavier : Maj + clic, puis les flèches.'],
  mesure:[s.text,s.unit==='ohms'?'L’ohmmètre se branche simulation arrêtée. Touche « Placer les pointes ».':'La tension se mesure simulation lancée'+(s.when==='appui'?', bouton bloqué appuyé':'')+'.','Référence : '+(s.unit==='ohms'?ohmsText(s.ref):voltsText(s.ref))+'. Une mesure qui s’en écarte de plus de '+(s.unit==='ohms'?ohmsText(s.tol):voltsText(s.tol))+' n’est pas conforme.'],
  choix:[s.text,'Quelle mesure s’écarte de la référence ? Ouvre « Étapes » pour les relire.','Une sortie juste et une LED sans tension désignent le trajet entre les deux.'],
  repare:[s.text,'Sélectionne le fil ou la pièce suspect : une commande « Refaire » ou « Remplacer » apparaît.','Ta conclusion désigne la pièce. Répare-la, puis vérifie.']
 }
 return map[s.do]||[s.text,goal,'Relis la consigne : « '+s.text+' »']
}
function exoLocate(target){
 const list=Array.isArray(target)?target:[target].filter(Boolean)
 if(!list.length||schematic)return
 if(typeof showCanvas==='function')showCanvas()
 const keys=list.filter(k=>k.includes(':')),ids=list.filter(k=>!k.includes(':'))
 if(keys.length)try{flashNet(keys.flatMap(peersOf),4000)}catch{}
 for(const id of ids){const el=stage.querySelector('[data-id="'+CSS.escape(id)+'"]');if(el){el.classList.add('exoFlash');setTimeout(()=>el.classList.remove('exoFlash'),4000)}}
}

// ── Multimètre (point 94) ──────────────────────────────────────────────
function meterBox(s){
 const m=exoMark(),has=m.reading!=null,value=m.reading==='ouvert'?Infinity:m.reading
 const show=v=>s.unit==='ohms'?ohmsText(v):voltsText(v)
 return '<div class="meter" role="group" aria-label="Multimètre"><p><span class="probe red"></span>'+esc(refText(s.a))+'<br><span class="probe black"></span>'+esc(refText(s.b))+'</p>'+
  '<output id="meterValue" aria-live="polite">'+(has?esc(show(value)):'—')+'</output><small>'+(s.unit==='ohms'?'Ohmmètre · hors tension':'Voltmètre · simulation lancée')+' · référence '+esc(show(s.ref))+'</small></div>'+
  '<div class="meterActs">'+action('meterGo',meterMode?'Touche une borne…':has?'Mesurer de nouveau':'Placer les pointes','wire',has?'':'primary')+
  (has?action('meterSame','Conforme','check','primary')+action('meterDiff','Différente','close','primary'):'')+'</div>'
}
function bindMeter(s){
 $('meterGo').onclick=()=>{
  if(s.unit==='ohms'&&vm)return exoState('Arrête la simulation : l’ohmmètre se branche hors tension.','warn')
  if(s.unit==='volts'&&!vm)return exoState('Lance la simulation pour mesurer une tension.','warn')
  meterMode={points:[]};exoBar(true);showCanvas()
  guide('Pointe rouge : touche la première borne.','Annuler',()=>{meterMode=null;exoBar(true)})
 }
 for(const [id,same] of [['meterSame',true],['meterDiff',false]])if($(id))$(id).onclick=()=>{
  const m=exoMark(),v=m.reading==='ouvert'?Infinity:m.reading,truth=Math.abs(v-s.ref)<=s.tol
  if(same===truth){m.judged='juste';return exoTick()}
  m.tries++;save()
  exoState('Regarde l’écart : '+(s.unit==='ohms'?ohmsText(v):voltsText(v))+' mesurés, '+(s.unit==='ohms'?ohmsText(s.ref):voltsText(s.ref))+' sur la référence, à '+(s.unit==='ohms'?ohmsText(s.tol):voltsText(s.tol))+' près.','warn')
 }
}
// Une borne touchée correspond à celle demandée si elle est dans le même réseau, ou à la même place (patte dans un trou de plaque).
function sameSpot(key,ref,net){
 const at=endpoint(key).join()
 return refKeys(ref).some(k=>net.root(k)===net.root(key)||endpoint(k).join()===at)
}
function meterTap(key){
 const s=currentExo().steps[lab.exo.step]
 meterMode.points.push(key)
 if(meterMode.points.length<2)return guide('Pointe noire : touche la seconde borne.','Annuler',()=>{meterMode=null;exoBar(true)})
 hideGuide()
 const [a,b]=meterMode.points;meterMode=null
 const net=vm?io:network(new Set()),right=sameSpot(a,s.a,net)&&sameSpot(b,s.b,net),swapped=!right&&sameSpot(b,s.a,net)&&sameSpot(a,s.b,net)
 const v=s.unit==='ohms'?ohmsBetween(a,b):voltsBetween(a,b),shown=s.unit==='ohms'?ohmsText(v):voltsText(v)
 exoBar(true)
 if(!right&&!(swapped&&s.unit==='ohms'))return exoState(swapped?'Pointes inversées : le multimètre affiche '+shown+'. Mets la rouge sur '+refText(s.a)+'.':'Le multimètre affiche '+shown+' entre '+pinLabel(a)+' et '+pinLabel(b)+'. Cette étape demande '+refText(s.a)+' et '+refText(s.b)+'.','warn')
 if(s.when==='appui'&&!pressed.size)return exoState('Le bouton n’est pas appuyé. Bloque-le appuyé, puis mesure de nouveau.','warn')
 if(s.when==='repos'&&pressed.size)return exoState('Relâche le bouton pour cette mesure.','warn')
 const m=exoMark();m.reading=Number.isFinite(v)?Math.round(v*1000)/1000:'ouvert';delete m.judged;save()
 exoBar(true);exoSay('Mesure : '+shown+'. Référence : '+(s.unit==='ohms'?ohmsText(s.ref):voltsText(s.ref))+'.')
 exoState('Compare à la référence, puis choisis.')
}

// ── Liste des étapes et bilan (points 93 et 100) ───────────────────────
function exoStepsPanel(){
 const ex=currentExo(),e=lab.exo,broken=new Set(brokenSteps())
 panel(ex.name,note(ex.about||'Chaque étape se vérifie sur le montage avant de passer à la suivante.')+'<ol class="exoList">'+ex.steps.map((s,i)=>{
  const m=e.marks[i]||{},state=i<e.step?(broken.has(i)?'Validée · plus vraie maintenant':'Validée'+(m.ms?' en '+minutes(Math.round(m.ms/1000)):'')):i===e.step?'En cours':'À venir'
  return '<li class="'+(i<e.step?'done':i===e.step?'now':'')+'"><b>'+esc(s.title)+'</b><span>'+esc(s.text)+'</span><small>'+esc(state)+(m.reading!=null?' · mesure '+(s.unit==='ohms'?ohmsText(m.reading==='ouvert'?Infinity:m.reading):voltsText(m.reading)):'')+'</small></li>'
 }).join('')+'</ol>'+pair(action('exoBilan2','Bilan','check'),action('exoRestart','Recommencer','undo'),action('exoQuit','Quitter l’exercice','close')),true)
 $('exoBilan2').onclick=exoReportPanel
 $('exoRestart').onclick=e2=>confirmTwice(e2.currentTarget,'Confirmer : nouveau départ',()=>{const d=exerciseProject(ex.id,e.fault);copyProject(d,'')})
 $('exoQuit').onclick=e2=>confirmTwice(e2.currentTarget,'Confirmer : garder le montage seul',()=>{delete lab.exo;save();closePanel();exoBar();toast('Exercice quitté. Le montage reste.')})
}
function exoReportPanel(){
 const r=exoReport();if(!r)return
 const extra=lab.exo.swaps?note(lab.exo.swaps+' pièce'+(lab.exo.swaps>1?'s ou fils remplacés':' ou fil remplacé')+'. Sur une vraie carte, chaque remplacement inutile coûte du temps et des pièces.'):''
 panel('Bilan · '+r.name,note('Temps actif, vérifications ratées, indices demandés et erreurs rencontrées à chaque étape. Rien ne quitte cet ordinateur, aucun nom n’est enregistré.')+
  elTable(['Étape','Temps','Ratées','Indices','Erreurs'],r.rows.map(x=>[esc((x.ok?'✓ ':'')+x.title),minutes(x.seconds),x.tries,x.hints,esc(x.errors.map(c=>errorNames[c]||c).join(', ')||'—')]))+
  note('Total : '+minutes(r.seconds)+', '+r.tries+' vérification'+(r.tries>1?'s':'')+' ratée'+(r.tries>1?'s':'')+', '+r.hints+' indice'+(r.hints>1?'s':'')+', '+r.undo+' annulation'+(r.undo>1?'s':'')+'.')+extra+
  action('exoCsv','Télécharger le bilan (CSV)','download'),true)
 $('exoCsv').onclick=()=>download(new Blob([reportCsv(r)+'\n'],{type:'text/csv'}),'csv','bilan-'+currentExo().id)
}

// ── Galerie ────────────────────────────────────────────────────────────
// Dernier projet de chaque exercice, pour reprendre où l'on s'était arrêté.
function exoSaved(){
 const out={}
 for(const p of savedProjects()){const e=p.data.lab?.exo;if(e&&!out[e.id])out[e.id]={...p,exo:e,total:exoOf(p.data.lab)?.steps.length||0}}
 return out
}
function exercisePanel(){
 const saved=exoSaved()
 panel('Exercices',note('Chaque exercice s’ouvre dans un nouveau projet. Chaque étape est vérifiée sur le montage avant la suivante. La progression est enregistrée avec le projet : tu reprends là où tu t’es arrêté.')+
  '<div class="exoCards">'+exerciseList.map(e=>{
   const s=saved[e.id],steps=exerciseOf(e.id).steps.length,state=s?(s.exo.step>=s.total?'Terminé':'Étape '+(s.exo.step+1)+' sur '+s.total):''
   return '<article class="exoCard"><h3>'+esc(e.name)+'</h3><p>'+esc(e.about)+'</p><small>'+esc(levelNames[e.level]+' · '+steps+' étapes · '+e.minutes+' min environ'+(e.faults?' · panne au hasard':''))+'</small>'+
    (state?'<p class="exoProgress">'+esc(state)+'</p>':'')+'<div class="pair">'+(s?action('exoResume'+e.id,s.exo.step>=s.total?'Revoir':'Reprendre','play','primary').replace('<button','<button aria-label="'+esc((s.exo.step>=s.total?'Revoir':'Reprendre')+' · '+e.name)+'"'):'')+action('exoNew'+e.id,s?'Recommencer':'Commencer',s?'undo':'play',s?'':'primary').replace('<button','<button aria-label="'+esc((s?'Recommencer':'Commencer')+' · '+e.name)+'"')+'</div></article>'
  }).join('')+'</div>'+
  '<h3>Sur ce montage</h3>'+note('Crée une panne dans une copie, puis répare-la. Ou écris tes propres points de contrôle pour quelqu’un d’autre.')+
  '<div class="pair">'+action('faultWire','Débrancher un fil','wire')+action('faultLED','Inverser la LED','rotate')+action('faultPin','Décaler d’une broche','chip')+'</div>'+
  action('openCheckpoints','Écrire des points de contrôle','check')+(lab.exo?action('exoCurrent','Exercice de ce projet','layers'):''),true)
 for(const e of exerciseList){
  if($('exoResume'+e.id))$('exoResume'+e.id).onclick=()=>openProject(saved[e.id].key)
  $('exoNew'+e.id).onclick=()=>{try{copyProject(exerciseProject(e.id),'')}catch(err){notice(err.message)}}
 }
 for(const id of ['faultWire','faultLED','faultPin'])$(id).onclick=()=>faultCopy(id)
 $('openCheckpoints').onclick=()=>checkpointPanel()
 if($('exoCurrent'))$('exoCurrent').onclick=exoStepsPanel
}
// Une panne dans une copie : la personne doit la trouver, la réparer, puis vérifier.
function faultCopy(kind){
 const data=structuredClone(project()),led=data.parts.find(p=>p.type==='led'),board=controller()
 if(kind==='faultWire'){
  if(!data.wires.length)return notice('Aucun fil à débrancher.')
  data.wires.splice(Math.floor(Math.random()*data.wires.length),1)
 }else{
  if(!led)return notice('Ajoute une LED au montage.')
  if(kind==='faultLED'){
   const direct=data.wires.filter(w=>w.slice(0,2).some(k=>k.startsWith(led.id+':')))
   for(const w of direct)for(const k of [0,1])if(w[k].startsWith(led.id+':'))w[k]=led.id+(w[k].endsWith('A')?':K':':A')
   if(!direct.length)led.anodeRight=!led.anodeRight
  }else{
   const net=network(new Set()),out=board&&pins[board.type].filter(q=>q.num!=null),near=new Set(reachFrom(net,net.root(led.id+':A')).nets)
   const w=data.wires.find(w=>w.slice(0,2).some(k=>k.startsWith(board?.id+':')&&near.has(net.root(k))))
   if(!w)return notice('La LED n’est reliée à aucune broche de la carte.')
   const i=w[0].startsWith(board.id+':')?0:1,pin=out.findIndex(q=>board.id+':'+q.id===w[i]),other=out[pin+1]||out[pin-1]
   w[i]=board.id+':'+other.id
  }
 }
 const button=testButton()
 data.lab={...data.lab,task:'Réparer · '+data.name,exo:{id:'perso',step:0},steps:[
  {do:'marche',title:'Observe',text:'Lance la simulation'+(button?' et appuie sur le bouton':'')+'. Quelque chose ne va pas.'},
  {do:'propre',title:'Répare',text:'Trouve et corrige la panne. Les indices suivent l’erreur réelle.'},
  ...(led?[{do:'led',who:led.id,...(button?{when:'appui'}:{}),title:'Vérifie',text:'La LED doit s’allumer'+(button?' bouton appuyé':'')+'.'}]:[])]}
 copyProject(data,' · panne à trouver')
}

// ── Points de contrôle écrits à la main (point 91) ─────────────────────
let draftStep={do:'liaison'}
function exoTerminals(){
 return parts.filter(p=>!breadboardTypes.includes(p.type)&&p.type!=='jonction').map(p=>'<optgroup label="'+esc(partLabel(p))+'">'+(layoutPins(p)||[]).map(k=>'<option value="'+esc(p.id+':'+k.id)+'">'+esc(tag(p)+' · '+(k.name||k.id))+'</option>').join('')+'</optgroup>').join('')
}
const exoTerminal=(id,label,value)=>'<label>'+esc(label)+'<select id="'+id+'">'+exoTerminals().replace('value="'+esc(value||'')+'"','value="'+esc(value||'')+'" selected')+'</select></label>'
function checkpointPanel(){
 const steps=lab.steps||[],d=draftStep,leds=parts.filter(p=>p.type==='led')
 const fields={
  liaison:exoTerminal('cpA','Borne A',d.a)+exoTerminal('cpB','Borne B',d.b)+check('cpVia','À travers une résistance',d.via==='resistance'),
  separation:exoTerminal('cpA','Borne A',d.a)+exoTerminal('cpB','Borne B',d.b),
  tension:exoTerminal('cpAt','Point mesuré (par rapport à la masse)',d.at)+'<div class="pair">'+input('cpMin','Minimum (V)',d.min??'','number','step="any"')+input('cpMax','Maximum (V)',d.max??'','number','step="any"')+'</div>'+pick('cpWhen','Bouton',[['','Peu importe'],['repos','Relâché'],['appui','Appuyé']],d.when||'')+action('cpNow','Relever la valeur actuelle ± 0,1 V','wave'),
  led:pick('cpWho','LED',leds.map(p=>[p.id,partLabel(p)]),d.who)+pick('cpOn','État',[['1','Allumée'],['0','Éteinte']],d.on===false?'0':'1')+pick('cpWhen','Bouton',[['','Peu importe'],['repos','Relâché'],['appui','Appuyé']],d.when||''),
  programme:input('cpPin','Numéro de broche commandée',d.pin??'','number','min="0" max="99"'),
  serie:input('cpFind','Texte attendu dans le moniteur série',d.find||''),
  mesure:exoTerminal('cpA','Pointe rouge',d.a)+exoTerminal('cpB','Pointe noire',d.b)+'<div class="pair">'+pick('cpUnit','Mesure',[['volts','Tension (simulation lancée)'],['ohms','Résistance (hors tension)']],d.unit||'volts')+input('cpRef','Référence',d.ref??'','number','step="any"')+input('cpTol','Écart admis',d.tol??.2,'number','step="any" min="0"')+'</div>'+action('cpMeasure','Mesurer sur ce montage','wave'),
  choix:'<label>Réponses, une par ligne<textarea id="cpOptions" rows="4">'+esc((d.options||[]).join('\n'))+'</textarea></label>'+input('cpAnswer','Numéro de la bonne réponse',(d.answer??0)+1,'number','min="1" max="8"'),
  marche:'',propre:''
 }
 panel('Points de contrôle',note('Chaque point est vérifié sur le montage avant le suivant. La personne qui ouvre la copie suit les étapes dans l’ordre.')+
  (steps.length?'<ol class="exoList">'+steps.map((s,i)=>'<li><b>'+esc(s.title)+'</b><span>'+esc(stepKinds[s.do]+(s.text?' · '+s.text:''))+'</span><span class="anTools">'+b('cpUp'+i,'Monter','undo')+b('cpDel'+i,'Retirer','trash')+'</span></li>').join('')+'</ol>':note('Aucun point pour l’instant.'))+
  '<h3>Ajouter un point</h3>'+pick('cpKind','Ce qui est vérifié',Object.entries(stepKinds).filter(([k])=>!['piece','courant','groupe','repare'].includes(k)),d.do)+input('cpTitle','Titre',d.title||'')+input('cpText','Consigne',d.text||'')+(fields[d.do]??'')+action('cpAdd','Ajouter ce point','plus','primary')+
  '<h3>Exercice</h3>'+input('instruction','Consigne générale',lab.task||'Répare le voyant et teste la commande.')+check('cpBare','Retirer les fils dans la copie',false)+'<div class="pair">'+action('cpTry','Essayer dans une copie','play','primary')+action('packExercise','Exporter l’exercice','download')+'</div>',true)
 const read=()=>{
  const v=id=>$(id)?val(id):undefined,num=id=>v(id)===''||v(id)==null?undefined:+v(id)
  return {do:val('cpKind'),title:val('cpTitle'),text:val('cpText'),a:v('cpA'),b:v('cpB'),at:v('cpAt'),min:num('cpMin'),max:num('cpMax'),when:v('cpWhen')||undefined,who:v('cpWho'),on:v('cpOn')==='0'?false:undefined,pin:num('cpPin'),find:v('cpFind'),unit:v('cpUnit'),ref:num('cpRef'),tol:num('cpTol'),via:$('cpVia')?.checked?'resistance':undefined,options:v('cpOptions')?.split('\n').map(t=>t.trim()).filter(Boolean),answer:num('cpAnswer')!=null?num('cpAnswer')-1:undefined}
 }
 $('cpKind').onchange=()=>{draftStep={...read(),do:val('cpKind')};checkpointPanel()}
 if($('cpNow'))$('cpNow').onclick=()=>{const v=vm?io.voltage(val('cpAt')):NaN;if(!Number.isFinite(v))return notice('Lance la simulation pour relever une tension.');$('cpMin').value=(v-.1).toFixed(2);$('cpMax').value=(v+.1).toFixed(2)}
 if($('cpMeasure'))$('cpMeasure').onclick=()=>{const ohms=val('cpUnit')==='ohms',v=ohms?ohmsBetween(val('cpA'),val('cpB')):voltsBetween(val('cpA'),val('cpB'));if(!ohms&&!Number.isFinite(v))return notice('Lance la simulation pour mesurer une tension.');$('cpRef').value=Number.isFinite(v)?Math.round(v*1000)/1000:1e7;if(ohms&&!+val('cpTol'))$('cpTol').value=Math.max(2,Math.round(v*.1))}
 $('cpAdd').onclick=()=>{
  const [s]=cleanSteps([read()])
  if(!s)return notice('Complète les champs de ce point.')
  lab.steps=[...steps,s].slice(0,40);draftStep={do:s.do};save();checkpointPanel();notice('Point ajouté.')
 }
 steps.forEach((s,i)=>{
  $('cpUp'+i).onclick=()=>{if(!i)return;const l=steps.slice();[l[i-1],l[i]]=[l[i],l[i-1]];lab.steps=l;save();checkpointPanel()}
  $('cpDel'+i).onclick=()=>{lab.steps=steps.filter((_,k)=>k!==i);if(!lab.steps.length)delete lab.steps;save();checkpointPanel()}
 })
 const packed=()=>{
  const data=structuredClone(project());data.lab.task=val('instruction')
  if(!lab.steps?.length)throw Error('Ajoute au moins un point de contrôle.')
  data.lab.exo={id:'perso',step:0};if($('cpBare').checked)data.wires=[]
  return data
 }
 $('cpTry').onclick=()=>{try{copyProject(packed(),' · exercice')}catch(err){notice(err.message)}}
 $('packExercise').onclick=()=>{try{download(new Blob([JSON.stringify(exportable(shareCopy(packed())),null,2)]),'json',(val('title')||'exercice')+'-exercice')}catch(err){notice(err.message)}}
}

// ── Réparer pendant un diagnostic ──────────────────────────────────────
// Un fil se refait, une pièce se remplace par une neuve. Chaque geste compte dans le bilan.
function exoProperties(p,w){
 if(!exoHides())return
 $('contactOhm')?.closest('label')?.remove()
 const add=html=>$('props').querySelector('#remove')?.insertAdjacentHTML('beforebegin',html)
 if(w){add(b('exoRewire','Refaire ce fil','wire','Refaire'));$('exoRewire').onclick=()=>{remember();contactSet(w,0);lab.exo.swaps=(lab.exo.swaps||0)+1;changed();toast('Fil refait : contact neuf.')}}
 if(p&&!breadboardTypes.includes(p.type)&&p.type!=='jonction'){
  add(b('exoSwap','Remplacer par une pièce neuve','layers','Remplacer'))
  $('exoSwap').onclick=()=>{
   remember()
   lab.faults=(lab.faults||[]).filter(f=>f.part!==p.id&&(f.end||'').split(':')[0]!==p.id)
   if(!lab.faults.length)delete lab.faults
   if(p.type==='res')p.value=220
   lab.exo.swaps=(lab.exo.swaps||0)+1;changed();toast(partLabel(p)+' remplacé par une pièce neuve.')
  }
 }
}
// Un groupe déplacé ensemble (souris, doigt ou clavier) valide l'étape « groupe ».
function exoMoved(n){
 if(!exoActive())return
 const s=currentExo().steps[lab.exo.step]
 if(s?.do==='groupe'){exoMark().moved=Math.max(exoMark().moved||0,n);exoTick()}
}

function installExercises(){
 register('Apprentissage','Bilan de l’exercice',()=>exoActive()?exoReportPanel():exercisePanel(),'check','temps erreurs indices parcours')
 // Ce que le bilan compte : annulations et aide demandée. Rien d'autre n'est observé.
 $('undo').addEventListener('click',()=>{if(exoActive()){lab.exo.undo=(lab.exo.undo||0)+1}})
 $('workshop').addEventListener('click',()=>{if(exoActive())lab.exo.help=(lab.exo.help||0)+1})
 const baseFailure=failure
 failure=function(e){lastFail=e.short?null:e;return baseFailure(e)}
 const baseRun=$('run').onclick
 $('run').onclick=e=>{lastFail=null;return baseRun(e)}
 // Pointes du multimètre : prises avant le canevas, comme le testeur de continuité.
 stage.addEventListener('pointerdown',e=>{
  if(!meterMode)return
  e.stopPropagation();e.preventDefault()
  const pick=key=>key?meterTap(key):exoState('Touche une borne : une broche, une patte ou un trou de plaque.','warn')
  if(typeof touchPin==='function')touchPin(e,pick);else pick(e.target.closest('.pin')?.dataset.key)
 },true)
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&meterMode){meterMode=null;hideGuide();exoBar(true)}})
 if(viewOnly)return
 setInterval(exoTick,500)
 addEventListener('resize',()=>{if($('exoBar'))exoBar()})
 exoBar(true)
}
