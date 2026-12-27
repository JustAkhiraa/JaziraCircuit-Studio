// Écran des essais automatiques : gestes, vérifications, essai rapide et essai rejoué à l'écran. Le moteur est dans scenario.js.
let scenarioAt=0,scenarioSeen=new Map()
const actPins=()=>parts.filter(isBoard).flatMap(p=>(pins[p.type]||[]).filter(q=>q.num!=null).map(q=>[p.id+':'+q.id,pinLabel(p.id+':'+q.id)]))
const ledChoices=()=>parts.filter(p=>p.type==='led').map(p=>[p.id,partLabel(p)])
const screenChoices=()=>parts.filter(p=>['lcd','lcd20','lcdParallel','lcdWide','tm','tmDP','oled','grove'].includes(p.type)).map(p=>[p.id,partLabel(p)])
const flowChoices=()=>parts.filter(p=>['led','res','diode','motor','inductor'].includes(p.type)).map(p=>[p.id,partLabel(p)])
function scenarioNow(){const list=scenarioList();scenarioAt=Math.max(0,Math.min(scenarioAt,list.length-1));return list[scenarioAt]}
function scenarioChange(){lab.scenarios=cleanScenarios(lab.scenarios);delete lab.events;delete lab.assertions;save();scenarioPanel()}
function scenarioReport(r){
 return '<p class="scnSum '+(r.ok?'good':'bad')+'" role="status">'+icon(r.ok?'check':'close')+'<span>'+(r.error?esc(r.error):r.list.length?r.passed+' vérification'+(r.passed>1?'s':'')+' sur '+r.list.length+(r.passed>1?' réussies':' réussie'):'Essai joué sans erreur')+'</span></p>'
}
function scenarioPanel(){
 const from=$('popup')?.open&&$('scnFast')?$('popup').querySelector('section').scrollTop:0
 const s=scenarioNow(),list=scenarioList(),seen=s&&scenarioSeen.get(s.name)
 if(recording)return panel('Scénarios et tests',note('Enregistrement en cours. Termine-le d’abord.')+action('scnEnd','Terminer l’enregistrement','stop','primary')),$('scnEnd').onclick=()=>{closePanel();recordEnd()}
 panel('Scénarios et tests',note('Un essai rejoue des gestes sur le montage, puis vérifie le résultat. Il aide à retrouver une panne.')+
  (s?'<div class="scnTop">'+pick('scnPick','Essai',list.map((x,i)=>[i,x.name]),scenarioAt)+'<div class="scnTools">'+action('scnNew','Nouvel essai','addHome')+button('scnName','Renommer cet essai','pen')+button('scnDel','Supprimer cet essai','trash')+'</div></div>'+
   '<h3>1 · Gestes</h3>'+(s.events.length?'<ol class="scnList">'+s.events.slice(0,60).map((g,i)=>'<li><label class="scnTime"><input type="number" id="scnT'+i+'" value="'+g.t+'" min="0" max="3600000" aria-label="Instant du geste '+(i+1)+', en millisecondes"> ms</label><span>'+esc(gestureText(g))+'</span>'+button('scnG'+i,'Retirer le geste '+(i+1),'close')+'</li>').join('')+'</ol>'+(s.events.length>60?note('Et '+(s.events.length-60)+' autres gestes.'):''):note('Aucun geste : l’essai regarde seulement le programme.'))+
   pair(action('scnRec','Enregistrer mes gestes','save'),action('scnAddG','Ajouter un geste','addHome'))+
   '<details class="scnText"><summary>Écrire les gestes en texte</summary>'+note('Une ligne par geste : temps en ms, identifiant, paramètre, valeur. Identifiants : '+parts.filter(p=>gestureFields(p).length).map(p=>p.id+' = '+partLabel(p)+' ('+gestureFields(p).map(f=>f[0]).join(', ')+')').concat('serie texte').join(' · '))+'<textarea id="scnLines" rows="5" aria-label="Gestes en texte" spellcheck="false">'+esc(writeSteps(s.events))+'</textarea>'+action('scnKeep','Appliquer ce texte','check')+'</details>'+
   '<h3>2 · Vérifications</h3>'+(s.tests.length?'<ul class="scnList">'+s.tests.map((x,i)=>{const r=seen?.list[i];return '<li class="'+(r?r.ok?'good':'bad':'')+'">'+(r?'<b class="scnMark">'+(r.ok?'Réussi':'Raté')+'</b>':'')+'<span>'+esc(testText(x))+(r?'<small>'+esc(r.text)+'</small>':'')+'</span>'+button('scnE'+i,'Modifier cette vérification','pen')+button('scnX'+i,'Retirer cette vérification','close')+'</li>'}).join('')+'</ul>':note('Par exemple : la LED s’allume en moins de 100 ms après un appui.'))+
   pair(action('scnAddT','Ajouter une vérification','addHome'),check('scnAuto','Refaire à chaque lancement',!!s.auto))+
   (seen?scenarioReport(seen):'')+
   '<div class="pair scnGo">'+action('scnFast','Vérifier maintenant','check','primary')+action('scnShow','Regarder à l’écran','play')+(list.length>1?action('scnAll','Vérifier tous les essais','layers'):'')+'</div>'
  :pair(action('scnRec','Enregistrer mes gestes','save','primary'),action('scnNew','Écrire un essai','pen'))),true)
 if(from)$('popup').querySelector('section').scrollTop=from
 const add=(o={})=>{lab.scenarios=scenarioList();const names=new Set(lab.scenarios.map(x=>x.name));let n=lab.scenarios.length+1;while(names.has('Essai '+n))n++;lab.scenarios=cleanScenarios([...lab.scenarios,{name:'Essai '+n,events:[],tests:[],...o}]);scenarioAt=lab.scenarios.length-1}
 $('scnNew').onclick=()=>{if(list.length>=20)return notice('Un projet garde 20 essais au plus.');add();scenarioChange()}
 $('scnRec').onclick=()=>{if(!parts.length)return notice('Ajoute d’abord des composants.');if(!s)add();recordStart_()}
 if(!s)return
 const drop=()=>scenarioSeen.delete(s.name)
 $('scnPick').onchange=e=>{scenarioAt=+e.target.value;scenarioPanel()}
 $('scnName').onclick=()=>{
  panel('Renommer l’essai','<form id="scnForm">'+input('scnNewName','Nom de l’essai',s.name,'text','maxlength="60" required')+pair('<button class="action primary">'+icon('check')+'<span>Enregistrer</span></button>',action('scnBack','Annuler'))+'</form>')
  $('scnBack').onclick=scenarioPanel;$('scnForm').onsubmit=e=>{e.preventDefault();drop();s.name=val('scnNewName').trim()||s.name;scenarioChange()}
 }
 $('scnDel').onclick=()=>{
  panel('Supprimer l’essai ?',note('« '+s.name+' » : '+s.events.length+' geste'+(s.events.length>1?'s':'')+' et '+s.tests.length+' vérification'+(s.tests.length>1?'s':'')+'. Cette suppression est définitive.')+pair(action('scnYes','Supprimer','trash'),action('scnBack','Garder cet essai')))
  $('scnBack').onclick=scenarioPanel;$('scnYes').onclick=()=>{drop();lab.scenarios.splice(scenarioAt,1);scenarioChange()}
 }
 s.events.slice(0,60).forEach((g,i)=>{
  $('scnT'+i).onchange=e=>{const t=Math.round(+e.target.value);if(!(t>=0&&t<=3600000))return notice('Choisis un temps entre 0 et 3 600 000 ms.');drop();moveGestures(s,()=>{g.t=t});scenarioChange()}
  $('scnG'+i).onclick=()=>{drop();moveGestures(s,()=>{s.events.splice(i,1)});scenarioChange()}
 })
 s.tests.forEach((x,i)=>{$('scnE'+i).onclick=()=>testPanel(s,i);$('scnX'+i).onclick=()=>{drop();s.tests.splice(i,1);scenarioChange()}})
 $('scnKeep').onclick=()=>{
  const text=val('scnLines'),events=parseSteps(text),wanted=text.split('\n').filter(l=>l.trim()).length
  if(events.length!==wanted)return notice((wanted-events.length)+' ligne'+(wanted-events.length>1?'s':'')+' à revoir : vérifie l’identifiant et le paramètre.')
  drop();s.events=events;for(const x of s.tests)if(x.from>=events.length)delete x.from;scenarioChange()
 }
 $('scnAddG').onclick=()=>gesturePanel(s)
 $('scnAddT').onclick=()=>testPanel(s)
 $('scnAuto').onchange=e=>{if(e.target.checked)s.auto=true;else delete s.auto;lab.scenarios=cleanScenarios(lab.scenarios);save()}
 const ready=()=>{if(!parts.length){notice('Ajoute d’abord des composants.');return false}if(typeof firmware7!=='undefined'&&firmware7&&s.tests.some(x=>x.what==='calcul'&&!firmware7.symbols)){notice('Ce programme compilé ne donne pas ses variables.');return false}return true}
 $('scnFast').onclick=()=>{if(!ready())return;notice('Calcul en cours…');setTimeout(()=>{scenarioSeen.set(s.name,runScenario(s));scenarioPanel();announce?.(scenarioWords(scenarioSeen.get(s.name)))},30)}
 $('scnShow').onclick=()=>{if(ready())watchScenario(s)}
 if($('scnAll'))$('scnAll').onclick=()=>{if(!ready())return;notice('Calcul en cours…');setTimeout(()=>{for(const x of list)scenarioSeen.set(x.name,runScenario(x,{budget:5000}));allPanel()},30)}
}
const scenarioWords=r=>r.error||r.passed+' vérifications réussies sur '+r.list.length
// Les vérifications suivent leur geste quand la liste change d'ordre ou perd un geste.
function moveGestures(s,change){
 const linked=s.tests.map(x=>x.from!=null?s.events[x.from]:null);change()
 s.events.sort((a,b)=>a.t-b.t);s.tests.forEach((x,i)=>{if(!linked[i])return;const at=s.events.indexOf(linked[i]);if(at>=0)x.from=at;else delete x.from})
}
function allPanel(){
 const list=scenarioList()
 panel('Résultat de tous les essais',list.map((s,i)=>{const r=scenarioSeen.get(s.name);return '<h3>'+esc(s.name)+'</h3>'+scenarioReport(r)+'<ul class="scnList">'+r.list.filter(x=>!x.ok).map(x=>'<li class="bad"><b class="scnMark">Raté</b><span>'+esc(x.what)+'<small>'+esc(x.text)+'</small></span></li>').join('')+'</ul>'+action('scnOpen'+i,'Ouvrir cet essai','pen')}).join('')+action('scnBack','Retour','undo'),true)
 list.forEach((s,i)=>{$('scnOpen'+i).onclick=()=>{scenarioAt=i;scenarioPanel()}});$('scnBack').onclick=scenarioPanel
}
function gesturePanel(s){
 const who=[...parts.filter(p=>gestureFields(p).length).map(p=>[p.id,partLabel(p)]),['serie','Moniteur série']]
 panel('Ajouter un geste','<form id="scnForm">'+pick('scnWho','Pièce',who)+'<div id="scnWhat"></div>'+input('scnWhen','Instant (ms après le départ)',(s.events.at(-1)?.t||0)+(s.events.length?250:500),'number','min="0" max="3600000" required')+pair('<button class="action primary">'+icon('check')+'<span>Ajouter</span></button>',action('scnBack','Annuler'))+'</form>')
 const show=()=>{
  const id=val('scnWho'),p=part(id),fields=p?gestureFields(p):[['texte','Texte envoyé','']]
  $('scnWhat').innerHTML=fields.length>1?pick('scnKey','Réglage',fields.map(f=>[f[0],f[1]])):'<input type="hidden" id="scnKey" value="'+fields[0][0]+'">'
  $('scnWhat').insertAdjacentHTML('beforeend','<div id="scnValue"></div>')
  const value=()=>{
   const key=val('scnKey'),range=(ranges[p?.type]||[]).find(r=>r[0]===key)
   $('scnValue').innerHTML=key==='press'?pick('scnV','Geste',[['pulse','Appuyer puis relâcher'],['1','Appuyer et garder'],['0','Relâcher']])+input('scnHold','Durée de l’appui (ms)',150,'number','min="1" max="60000"'):key==='down'||key==='badge'?pick('scnV','Geste',[['pulse',key==='badge'?'Présenter puis retirer':'Appuyer puis relâcher'],['1',key==='badge'?'Présenter':'Appuyer'],['0',key==='badge'?'Retirer':'Relâcher']])+input('scnHold','Durée (ms)',key==='badge'?1000:150,'number','min="1" max="60000"')
    :key==='key'?pick('scnV','Touche',[...'123A456B789C*0#D'].map(k=>[k,k])):key==='texte'?input('scnV','Texte','','text','maxlength="200" required'):input('scnV','Valeur',p?.[key]??range?.[4]??0,'number','step="any" required '+(range?'min="'+range[2]+'" max="'+range[3]+'"':''))
   if($('scnHold'))$('scnV').onchange=()=>{$('scnHold').closest('label').hidden=val('scnV')!=='pulse'}
  }
  $('scnKey').onchange=value;value()
 }
 $('scnWho').onchange=show;show();$('scnBack').onclick=scenarioPanel
 $('scnForm').onsubmit=e=>{
  e.preventDefault();const id=val('scnWho'),key=val('scnKey'),v=val('scnV'),t=Math.round(+val('scnWhen')),list=[]
  if(v==='pulse')list.push({t,id,key,value:1},{t:t+Math.max(1,Math.round(+val('scnHold')||150)),id,key,value:0})
  else if(key==='key')list.push({t,id,key,value:v},{t:t+150,id,key,value:''})
  else list.push({t,id,key,value:textKeys.includes(key)?v:+v})
  if(!list.every(gestureOk))return notice('Vérifie le temps et la valeur.')
  scenarioSeen.delete(s.name);moveGestures(s,()=>s.events.push(...list));scenarioChange()
 }
}
function testPanel(s,index=-1){
 const old=s.tests[index]||{what:ledChoices().length?'led':'serie',mode:'avant',from:s.events.length?0:undefined,t:0,span:100},moments=[['','le départ'],...s.events.slice(0,60).map((g,i)=>[i,'le geste '+(i+1)+' · '+gestureText(g)])]
 panel(index<0?'Ajouter une vérification':'Modifier la vérification','<form id="scnForm">'+pick('scnW','Que faut-il vérifier ?',Object.entries(testWhats),old.what)+'<div id="scnWhat"></div><div id="scnTimes"></div><p id="scnPhrase" class="scnPhrase" role="status"></p>'+pair('<button class="action primary">'+icon('check')+'<span>Enregistrer</span></button>',action('scnBack','Annuler'))+'</form>')
 const range=(unit,a,b)=>'<div class="pair">'+input('scnMin','Au moins ('+unit+')',old.min??a,'number','step="any"')+input('scnMax','Au plus ('+unit+')',old.max??b,'number','step="any"')+'</div>'
 const read=()=>{
  const what=val('scnW'),x={what,mode:$('scnMode')?val('scnMode'):'toujours',t:Math.max(0,Math.round(+val('scnAt')||0)),span:Math.max(1,Math.round(+($('scnSpan')?.value||1000)))}
  if($('scnRef'))x.at=val('scnRef');if($('scnIs'))x.is=val('scnIs')==='1';if($('scnText'))x.text=val('scnText').trim()
  for(const [id,k] of [['scnMin','min'],['scnMax','max']])if($(id)&&$(id).value!=='')x[k]=+$(id).value
  if($('scnFrom')&&val('scnFrom')!=='')x.from=+val('scnFrom');return x
 }
 const phrase=()=>{const x=read();$('scnPhrase').textContent=testText(x)+'.';if($('scnSpan'))$('scnSpan').closest('label').hidden=x.mode==='a'}
 const show=()=>{
  const what=val('scnW'),refs={led:ledChoices(),niveau:actPins(),tension:actPins(),courant:flowChoices(),ecran:screenChoices(),rythme:[...ledChoices(),...actPins()]}[what],keep=old.what===what
  $('scnWhat').innerHTML=(refs?refs.length?pick('scnRef',{led:'LED',courant:'Pièce traversée',ecran:'Écran',rythme:'LED ou broche'}[what]||'Broche',refs,old.at):'<p class="warn">'+({led:'Pose d’abord une LED.',ecran:'Pose d’abord un écran.'}[what]||'Pose d’abord une pièce adaptée.')+'</p>':'')+
   ({led:()=>pick('scnIs','Doit être',[['1','allumée'],['0','éteinte']],old.is===false?'0':'1'),niveau:()=>pick('scnIs','Doit être',[['1','à l’état haut'],['0','à l’état bas']],old.is===false?'0':'1'),tension:()=>range('V',keep?'':1,keep?'':3.3),courant:()=>range('mA',keep?'':1,keep?'':20),rythme:()=>range('Hz',keep?'':.9,keep?'':1.1),
    serie:()=>input('scnText','Texte attendu',keep?old.text||'':'','text','maxlength="160" required'),ecran:()=>input('scnText','Texte attendu',keep?old.text||'':'','text','maxlength="160" required'),calcul:()=>input('scnText','Condition',keep?old.text||'':'','text','maxlength="160" required placeholder="compteur == 3" autocapitalize="off" autocomplete="off" spellcheck="false"')}[what]())
  const modes=modesOf(what)
  $('scnTimes').innerHTML=(modes.length>1?pick('scnMode','Quand',modes.map(m=>[m,{a:'À un instant précis',avant:'Avant un délai',toujours:'Pendant tout un moment',jamais:'Jamais pendant un moment'}[m]]),modes.includes(old.mode)?old.mode:modes[0]):'')+
   input('scnSpan',what==='rythme'?'Durée mesurée (ms)':'Durée ou délai (ms)',old.span||100,'number','min="1" max="600000"')+(moments.length>1?pick('scnFrom','À partir de',moments,old.from??''):'')+input('scnAt',moments.length>1?'Attente en plus (ms)':'Instant de début (ms)',old.t||0,'number','min="0" max="3600000"')
  phrase()
 }
 $('scnForm').addEventListener('input',e=>{if(e.target.id!=='scnW')phrase()});$('scnW').onchange=show;show();$('scnBack').onclick=scenarioPanel
 $('scnForm').onsubmit=e=>{
  e.preventDefault();const x=read()
  if(['led','niveau','tension','courant','ecran','rythme'].includes(x.what)&&!x.at)return notice('Il manque une pièce pour cette vérification.')
  if(['tension','courant','rythme'].includes(x.what)&&(x.min==null&&x.max==null||x.min>x.max))return notice('Donne une valeur basse, une valeur haute, ou les deux dans l’ordre.')
  if(x.what==='calcul')try{debugCheck(x.text)}catch(err){return notice(err.message)}
  scenarioSeen.delete(s.name);if(index<0)s.tests.push(x);else s.tests[index]=x;scenarioChange()
 }
}

// ── À l'écran ──────────────────────────────────────────────────────────
function recordStart_(){
 closePanel();backToCanvas();halt();recording=true;$('run').click()
 if(!running){recording=false;return}
 const tell=()=>{if(!recording)return;guide('Enregistrement · '+gestures.length+' geste'+(gestures.length>1?'s':'')+'. Utilise le montage normalement.','Terminer',recordEnd);$('dismiss').hidden=true}
 tell();const timer=setInterval(()=>{if(!recording)return clearInterval(timer);if(!vm){clearInterval(timer);recordEnd();return}tell()},400)
}
function recordEnd(){
 if(!recording)return
 recording=false;const s=scenarioNow(),list=gestures.slice();hideGuide();halt()
 if(!list.length){toast('Aucun geste enregistré.');return scenarioPanel()}
 scenarioSeen.delete(s.name);s.events=list.sort((a,b)=>a.t-b.t);for(const x of s.tests)if(x.from>=list.length)delete x.from
 scenarioChange()
}
function watchScenario(s){
 closePanel();backToCanvas();halt();pendingTrial=newTrial(s,true);$('run').click()
 const mine=liveTrial;if(!mine)return
 const total=s.events.length,timer=setInterval(()=>{
  if(liveTrial!==mine||!vm){clearInterval(timer);hideGuide();return}
  for(const p of parts)if(['smallButton','button','touchPad'].includes(p.type))stage.querySelector('[data-id="'+CSS.escape(p.id)+'"]')?.classList.toggle('pushed',pressed.has(p.id))
  if(mine.done){clearInterval(timer);hideGuide();scenarioSeen.set(s.name,trialResult(mine));halt();scenarioPanel();return}
  const n=total-exercises.length
  guide('Essai « '+s.name+' » · '+(total?'geste '+n+' sur '+total:'vérifications')+(n?' · '+gestureText(s.events[n-1]):''),'Arrêter',()=>{clearInterval(timer);hideGuide();halt()});$('dismiss').hidden=true
 },120)
}
