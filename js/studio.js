let running=false,vm,io,start,frame,lastPress
const pressed=new Set()
function state(text,error=false){
 $('state').innerHTML='<span class="dot"></span>'+text
 $('state').style.color=error?'var(--danger)':''
}
function clock(ms){
 const time=new Date(ms).toISOString().slice(14,23)
 $('time').textContent=time
 if(vm?.avr)$('time').title='ATmega328P · PC 0x'+(vm.pc*2).toString(16)+' · '+vm.cycles+' cycles'
 else $('time').title='Temps simulé'
 if(innerWidth<=660&&ms)state(time)
}
function lights(values={}){
 updateReading(values);updateModules()
 planLive(values)
 stage.querySelectorAll('.shine').forEach(el=>{
 const p=part(el.closest('[data-id]').dataset.id)
 if(!p||p.type!=='led')return;let n=values[p.id]||0
 el.setAttribute('opacity',Math.pow(n,.42))
 el.parentElement.classList.toggle('illuminated',n>0)
 el.parentElement.style.filter=n?'drop-shadow(0 0 '+Math.round(10+16*Math.sqrt(n))+'px '+p.color+')':''
 })
}
function controls(){
 $('run').innerHTML=running?icon('pause')+'<span>Pause</span>':icon('play')+'<span>'+(vm?'Reprendre':'Démarrer la simulation')+'</span>'
 $('run').title=running?'Pause':vm?'Reprendre':'Démarrer la simulation'
 if(firmware7){$('run').title+=' · HEX';$('run').querySelector('span').textContent=running?'Pause HEX':vm?'Reprendre HEX':'Démarrer HEX'}
 $('run').setAttribute('aria-label',$('run').title)
 $('stop').disabled=!vm
 $('step').disabled=running
}
function halt(){
 releaseIr8(vm,Infinity)
 if(vm?.dirty)save()
 pendingRecord=null
 drawing=null;placement=null
 if($('draft'))$('draft').innerHTML=''
 markStep()
 cancelAnimationFrame(frame)
 if(typeof endTrace==='function')endTrace()
 running=false;vm=null;pressed.clear();clearFaults();faultMarks()
 solverMarks(null);solverAlert=''
 hostStop();stopChips()
 clearTimeout(pulseTimer);hideGuide();clearFault()
 $('counts').innerHTML=icon('box')+countText(parts.length,'composant')+' '+icon('wire')+countText(wires.length,'fil')
 stage.querySelector('.pushed')?.classList.remove('pushed')
 $('fault')?.remove()
 controls();state('Prêt');debugDock();lights();updateExampleBar();clock(0);if(tool==='scope')plot()
}
function failure(e){
 if(typeof failTrace==='function')failTrace(e)
 halt()
 state(e.short?'Court-circuit':'Erreur',true)
 if(e.short){
 if(schematic)switchView(false)
 const p=part(e.short)
 $('world').insertAdjacentHTML('beforeend',group(p.x+150,p.y+74,dot(0,0,29,'#e63346')+path('M4-19 -12 2H0L-4 19 13-3H2Z','white',4),'id="fault"'))
 }
 diagnose(e)
}
// Montre la ligne en cours, si son fichier est à l'écran.
function markStep(line,file=isPy()?'main.py':'sketch.ino'){
 $('highlight').querySelector('.executed')?.classList.remove('executed')
 if(activeFile!==file||!line)return
 const row=$('highlight').children[line-1]
 if(!row)return
 row.classList.add('executed')
 if(row.offsetTop<$('editor').scrollTop||row.offsetTop+50>$('editor').scrollTop+$('editor').clientHeight)$('editor').scrollTop=Math.max(0,row.offsetTop-70)
}
// Dessin après chaque avance de la simulation.
function showFrame(){lights(shownLights(io));updateExampleBar();clock(vm.now);updateProbes();watchSolver();hostFrame();faultMarks();sleepFrame()}
function tick(t,step=false){
 try{
 if(!vm){prepareRun();start=t}
 runTo(Math.max(0,Math.floor(t-start)),step)
 showFrame()
 if(running)frame=requestAnimationFrame(tick)
 }catch(e){failure(e)}
}
$('run').onclick=()=>{
 $('toast').hidden=true
 enableAudio()
 running=!running
 cancelAnimationFrame(frame)
 hideGuide();clearFault()
 if(running){
 debugResume()
 markStep()
 state('En cours')
 start=performance.now()-(vm?.now||0)
 tick(performance.now())
 if(vm)offerLedHelp()
 }else state('En pause')
 controls()
}
$('stop').onclick=halt
$('step').onclick=()=>debugMove('into')
// Lien « #voir » : le montage s'affiche sans toucher aux projets enregistrés (js/view-link.js).
const viewAsked=parseView(location.hash)
let viewData=null,viewProblem=''
if(viewAsked)try{viewData=viewProject(viewAsked)}catch(e){viewProblem=e.message;leaveView()}
const launch=exampleAnchor(location.hash)
if(launch){
 const key=exampleKey(launch[0],launch[1])
 if(!readStore(key,null))persist(key,exampleProject(launch[0],launch[1]))
 try{localStorage.setItem(activeStorage,key);history.replaceState(null,'',location.pathname)}catch{}
}
const showRed=location.hash==='#led-s3'
const adapted8=location.hash.match(/^#adaptation-([a-zA-Z0-9]+)$/)?.[1]
const useAdapter8=[...adaptedIds8,...fallback8].includes(adapted8)
const digitalMux=location.hash==='#comparaison-mux16-numerique'
const firstTrial=location.hash.match(/^#comparaison-(matrix|meter|gridLed)-initial$/)?.[1]
const trial=(useAdapter8&&adapted8)||firstTrial|| (digitalMux?'mux16':location.hash.match(/^#(?:essai|comparaison)-([a-zA-Z0-9]+)$/)?.[1])
const testType=Object.hasOwn(catalog,trial)&&Object.hasOwn(pins,trial)?trial:''
const startHex7=location.hash==='#avr-rouge'
const compiledExercise=location.hash.match(/^#binaire-(blink|rouge|bouton|inverse|suite|de|diagonale)$/)?.[1]
const exerciseKey=startHex7?'rouge':compiledExercise||location.hash.match(/^#atelier-([a-z]+)(?:-code|-cablage)?$/)?.[1]
const openAtelier=Object.hasOwn(ateliers,exerciseKey)
const storageKey=viewData?viewKey:openAtelier||testType?projectPrefix+idFor():showRed?projectPrefix+'rouge-s3-v3':launch?exampleKey(launch[0],launch[1]):activeKey()
if(testType||openAtelier){
 const data=validateProject(useAdapter8?(fallback8.includes(adapted8)?crossProject(adapted8):testProject(adapted8)):openAtelier?atelierProject(exerciseKey):location.hash.startsWith('#comparaison-')&&Object.hasOwn(crossTests(),testType)?crossProject(testType,digitalMux,!!firstTrial):testProject(testType))
 if(openAtelier&&location.hash.endsWith('-code')){
 data.files[data.activeFile]=data.activeFile.endsWith('.py')?'# Écris ton programme ici\n':'void setup() {\n  // Configure les broches\n}\n\nvoid loop() {\n  // Écris ta boucle\n}\n'
 data.name+=' · à programmer'
 }
 if(openAtelier&&location.hash.endsWith('-cablage')){data.wires=[];data.name+=' · à câbler'}
 if(persist(storageKey,data)){
 try{localStorage.setItem(activeStorage,storageKey);history.replaceState(null,'',location.pathname)}catch{}
 }
}
if(showRed){
 if(!readStore(storageKey,null))persist(storageKey,redExample())
 try{localStorage.setItem(activeStorage,storageKey);history.replaceState(null,'',location.pathname)}catch{}
}
profiles.forEach(registerProfile)
// « garde » : champs d'une version plus récente, rendus à l'export. « modeles » : révisions utilisées par ce montage.
let projectKept=null,revisionNews=[]
function project(){saveFile();return {format:projectFormat,lab,profiles,name:$('title').value,parts,wires,files,activeFile,enabledLibs,code:code.value,tags:projectTags,status:projectStatus,modeles:usedRevisions(parts),...(projectKept?{garde:projectKept}:{})}}
// Chaque modification est enregistrée. L'état reste visible dans la barre du bas.
function save(){
 if(viewOnly){if(viewGuard()){halt();render()}return}
 if(saveBlocked)return keepDraft()
 const data=project()
 data.savedAt=Date.now()
 try{localStorage.setItem(storageKey,JSON.stringify(data));savedOk(data.savedAt)}
 catch{savedFail()}
}
function changed(){viewGuard();if(lab.contacts&&typeof contactPrune==='function')contactPrune();halt();render();probeOptions();save();lastResult='';updateReading({})}
function mobileView(id){
 $('toast').hidden=true
 document.body.classList.toggle('showCode',id==='edit')
 document.body.classList.toggle('showLibrary',id==='components')
 markTabs(id)
}
// Sur téléphone, Câblage et Schéma ont chacun leur onglet en bas (css/adaptive.css).
function markTabs(id=document.body.classList.contains('showCode')?'edit':document.body.classList.contains('showLibrary')?'components':'work'){
 const at=id==='work'&&schematic&&$('schemaTab').offsetWidth?'schemaTab':id
 for(const el of $('mobile').children)el.classList.toggle('active',el.id===at)
}
function focusCode(){
 if(innerWidth<=1010){mobileView('edit');return}
 document.body.classList.toggle('focusCode')
 $('expand').title=document.body.classList.contains('focusCode')?'Retour au montage':'Agrandir le code'
}
// Sur tablette, le panneau s'ouvre à côté du montage ; toucher à nouveau son onglet le referme.
for(let id of ['work','components','edit'])$(id).onclick=()=>mobileView(id!=='work'&&$(id).classList.contains('active')&&$('canvas').offsetWidth?'work':id)
for(const [id,plan] of [['work',false],['schemaTab',true]]){
 const before=$(id).onclick
 $(id).onclick=()=>{if($('schemaTab').offsetWidth&&schematic!==plan)switchView(plan);before?before():mobileView('work');markTabs()}
}
$('expand').onclick=focusCode
$('program').onclick=()=>code.focus()
$('select').onclick=()=>setMode('select')
$('pan').onclick=()=>setMode('pan')
$('in').onclick=()=>zoomBy(zoom*1.2)
$('out').onclick=()=>zoomBy(zoom/1.2)
$('fit').onclick=centerAll
$('percent').onclick=()=>{dx=dy=0;zoom=1;adjust()}
$('undo').onclick=()=>undo(previous,next)
$('redo').onclick=()=>undo(next,previous)
$('grid').onclick=()=>{$('grid').classList.toggle('active',grid=!grid);adjust()}
$('magnet').onclick=()=>{$('magnet').classList.toggle('active',snap=!snap);toast(snap?'Grille magnétique activée':'Placement libre')}
$('collapse').onclick=()=>{
 document.body.classList.toggle('hideLib')
 if(!$('openLib'))$('tools').insertAdjacentHTML('afterbegin',b('openLib','Afficher les composants','side'))
 $('openLib').hidden=!document.body.classList.contains('hideLib')
 $('openLib').onclick=$('collapse').onclick
}
function showTheme(light){
 document.documentElement.classList.toggle('light',light)
 $('theme').innerHTML=icon(light?'moon':'sun')
 $('theme').title=light?'Thème sombre':'Thème clair'
 $('theme').setAttribute('aria-label',$('theme').title)
 // La barre d'état du téléphone prend la couleur de l'en-tête.
 document.querySelector('meta[name=theme-color]')?.setAttribute('content',light?'#f4f4fa':'#1b1c23')
}
$('theme').onclick=()=>{prefs.light=!document.documentElement.classList.contains('light');showTheme(prefs.light);persist('ocs-prefs',prefs)}
if(prefs.light)showTheme(true)
$('list').onclick=e=>{let t=e.target.closest('.part');if(t?.dataset.family)return chooseModel(t.dataset.family);if(t)add(t.dataset.type)}
$('list').ondragstart=e=>e.dataTransfer.setData('component',e.target.closest('.part').dataset.type)
stage.ondragover=e=>e.preventDefault()
stage.ondrop=e=>{e.preventDefault();let type=e.dataTransfer.getData('component');if(catalog[type])add(type,point(e,true))}
function download(blob,ext,stem){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob)
 a.download=(stem||$('title').value.trim()||'montage')+'.'+ext
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function picture(){
 if(!stage.clientWidth){
 document.body.classList.remove('focusCode');mobileView('work');adjust()
 }
 
 const svg=stage.cloneNode(true)
 svg.setAttribute('width',stage.clientWidth);svg.setAttribute('height',stage.clientHeight)
 const img=new Image()
 img.onload=()=>{
 let c=document.createElement('canvas'),ctx=c.getContext('2d')
 c.width=img.width*2;c.height=img.height*2
 ctx.fillStyle='#f8fafc';ctx.fillRect(0,0,c.width,c.height)
 ctx.drawImage(img,0,0,c.width,c.height)
 c.toBlob(blob=>download(blob,'png'))
 }
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
}
$('export').onclick=()=>{
 $('menu').hidden=!$('menu').hidden
 $('menu').innerHTML=b('json','Projet JSON','box','Projet JSON')+b('ino','Fichier actif','code',escapeText(activeFile))+b('png','Capture PNG','download','Capture PNG')
 $('json').onclick=exportProject
 $('ino').onclick=()=>download(new Blob([code.value]),activeFile.split('.').at(-1))
 $('menu').insertAdjacentHTML('beforeend',action('zipped','Sources ZIP','code')+action('vector','Schéma SVG','schema'))
 $('zipped').onclick=zipCode;$('vector').onclick=exportSchema
 $('png').onclick=picture
 $('menu').insertAdjacentHTML('beforeend',action('diagramFiles','Wokwi · diagram.json','wire')+action('shareView','Lien · lecture seule','eye'))
 $('diagramFiles').onclick=exchangePanel;$('shareView').onclick=()=>viewPanel()
}
document.addEventListener('click',e=>{if(!e.target.closest('#export'))$('menu').hidden=true})
function resizeTitle(){
 // Largeur mesurée : un nom court ne doit pas être coupé. Le style limite les noms longs.
 const el=$('title');el.style.width='0';el.style.width=Math.max(55,el.scrollWidth+14)+'px'
}
$('title').oninput=()=>{resizeTitle();save()}
// La taille du texte change avec la fenêtre : la largeur du nom aussi.
addEventListener('resize',resizeTitle)
$('title').onkeydown=e=>{if(e.key==='Enter')$('title').blur()}
// Un nom fait d'espaces laisserait un projet introuvable dans la liste.
$('title').onchange=()=>{if(!$('title').value.trim()){$('title').value='Sans titre';resizeTitle();save()}}
code.addEventListener('input',()=>{const stopped=!!vm;halt();save();if(stopped)toast('Programme modifié : simulation arrêtée. Relance-la pour l’essayer.')})
window.onkeydown=e=>{
 if($('popup')?.open)return
 if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();$('run').click();return}
 if(e.key==='Escape'){
 if(rotation){cancelRotation();return}
 pendingTap=null;clearGroup()
 drawing=null;selected='';planStart='';planNet='';$('menu').hidden=true;document.body.classList.remove('focusCode')
 mobileView('work');render();return
 }
 if(e.target.matches('input,textarea,select')||e.defaultPrevented)return
 let cmd=e.metaKey||e.ctrlKey
 if(e.key==='/'||cmd&&e.key==='f'){
 e.preventDefault()
 if(innerWidth<=1010)mobileView('components')
 document.body.classList.remove('hideLib','focusCode')
 $('search').focus()
 }
 if(e.key===' '&&!e.target.closest('button')){space=true;e.preventDefault()}
 if(!cmd&&!e.altKey&&['f','g','+','=','-','?'].includes(e.key.toLowerCase())){
 e.preventDefault()
 const k=e.key.toLowerCase()
 if(k==='?')workshop()
 else $(({f:'fit',g:'grid','+':'in','=':'in','-':'out'})[k]).click()
 }
 if(e.altKey&&e.key==='Enter'){
 e.preventDefault()
 if(document.fullscreenElement)document.exitFullscreen()
 else document.documentElement.requestFullscreen?.().catch(()=>toast('Plein écran indisponible.'))
 }
 if(e.key==='v')setMode('select')
 if(schematic&&e.key.startsWith('Arrow')&&!cmd){if(planNudge(e))e.preventDefault();return}
 if(schematic&&e.key==='r'&&!cmd&&part(selected)&&!viewOnly){planTurnPart(part(selected));return}
 // La même touche dans le câblage, par le bouton de la pièce : un verrou ou la lecture seule comptent aussi.
 if(e.key==='r'&&!cmd&&!e.altKey&&part(selected)&&$('rotate')&&!$('rotate').disabled&&!viewOnly){$('rotate').click();return}
 if(e.key==='Delete'||e.key==='Backspace')removeSelection()
 // Flèches : déplacer la sélection par pas de grille (Maj : quatre pas, Alt : une unité).
 if(e.key.startsWith('Arrow')&&!cmd&&!rotation&&nudgeSelection(e.key,e.shiftKey,e.altKey))e.preventDefault()
 if(cmd&&e.key.toLowerCase()==='d'&&!schematic&&!viewOnly&&duplicateSelection()){e.preventDefault();return}
 if(cmd&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
 if(cmd&&['+','=','-','0'].includes(e.key)){e.preventDefault();$(e.key==='0'?'fit':e.key==='-'?'out':'in').click()}
 if(/^[1-9]$/.test(e.key)){
 if(drawing)chooseColor(Number(e.key)-1)
 else if(selected.startsWith('w')){remember();wires[+selected.slice(1)][2]=Number(e.key)-1;changed()}
 }
}
window.onkeyup=e=>{if(e.key===' ')space=false}
window.onblur=()=>{space=false;pressed.clear()}
try{
 let stored=viewData||JSON.parse(localStorage.getItem(storageKey))
 if(stored){
 // Ancien format : une version d'avant la mise à niveau reste dans « Versions et modèles ».
 const level=migrateProject(stored)
 if(!viewData&&level.log.some(e=>e.what!=='Ajouté'))persist('ocs-history-'+storageKey,[{label:'Avant la mise à niveau · format '+level.from,data:stored},...readStore('ocs-history-'+storageKey,[])])
 stored=level.data
 revisionNews=revisionChanges(stored.modeles)
 projectKept=stored.garde||null
 lab=stored.lab||{}
 for(const d of stored.profiles||[])if(!models.includes(d.type)){registerProfile(d);profiles.push(d)}
 parts=stored.parts;wires=stored.wires;files=stored.files||{...files,'sketch.ino':stored.code};activeFile=stored.activeFile||'sketch.ino';enabledLibs=stored.enabledLibs||enabledLibs;code.value=files[activeFile];$('title').value=stored.name
 projectTags=cleanTags(stored.tags);projectStatus=projectStates.some(s=>s[0]===stored.status)?stored.status:''
 }else{
 // Premier accès ou nouveau projet : canevas vide, aucun exemple chargé.
 const blank=blankProject()
 parts=blank.parts;wires=blank.wires;files=blank.files;activeFile=blank.activeFile;code.value=files[activeFile];$('title').value=blank.name
 }
}catch{}
installSelection()
installCircuitRead();installElectricLab();refreshLabels()
if(viewData)viewStart(viewAsked)
render();stageObserver.observe(stage);list();syntax();controls();resizeTitle();save();installFeedback()
if((openAtelier||testType||lab.origin&&!readStore(layoutKey,{})[storageKey])&&parts.length)requestAnimationFrame(centerAll)
diagnosticTools();programs();installProjects();initWorkshop();initExampleBar();installExercises()
// Points 95 à 99 : lecteur d'écran, cibles au doigt, animations réduites, fluidité, disposition retrouvée.
installReader();installTouch();installPlan();installMotion();installFluidity()
installWorkspace(!viewData&&!launch&&!openAtelier&&!testType&&!showRed&&!startHex7)
if(viewData)installView(viewAsked)
else{
 offerLedHelp()
 watchSaves()
 if(viewProblem)guide(viewProblem,'',null,true)
 else if(revisionNews.length)guide(revisionNews.length+' modèle'+(revisionNews.length>1?'s ont':' a')+' changé depuis ton dernier enregistrement.','Voir',()=>revisionPanel(revisionNews))
 installHomeTip()
}
if(showRed)requestAnimationFrame(()=>{if(innerWidth>1010&&stage.clientHeight<700)zoomBy(1.25);pulse();clearTimeout(pulseTimer);pulseTimer=setTimeout(trialEnd,3000)})
if(startHex7){firmwarePanel();$('demoHex').click()}
else if(compiledExercise&&openAtelier)firmwarePanel(compiledExercise)
if(location.hash==='#brochages')pinGuide()
if(location.hash==='#nouveau'){
 try{history.replaceState(null,'',location.pathname)}catch{}
 newDesign()
}
$('schema').onclick=()=>switchView(!schematic)
