// Accueil : canevas vide, exemples et aperçus. Aucun exemple n'est chargé sans demande.
const blankSources={'sketch.ino':'void setup() {\n  \n}\n\nvoid loop() {\n  delay(50);\n}','main.py':'from machine import Pin\nfrom time import sleep_ms\n\nwhile True:\n    sleep_ms(50)'}
function blankProject(name='Nouveau projet'){return {name,parts:[],wires:[],files:{...blankSources},activeFile:'sketch.ino'}}
// Vide : rien n'a été posé, écrit, nommé ni réglé. Au moindre doute, le projet compte comme rempli.
const hollow=v=>v==null||v===''||v===false||typeof v==='object'&&Object.values(v).every(hollow)
function isBlankProject(data){
 if(!data||!Array.isArray(data.parts)||!Array.isArray(data.wires)||!data.files||typeof data.files!=='object')return false
 if(!['','Nouveau projet','Sans titre'].includes(String(data.name??'').trim()))return false
 if(![data.parts,data.wires,data.tags,data.status,data.lab,data.profiles,data.params,data.garde].every(hollow))return false
 return Object.entries(data.files).every(([name,text])=>[String(blankSources[name]??'').trim(),''].includes(String(text??'').trim()))
}
const exampleLevels=['Débutant','Intermédiaire','Avancé']
// Chaque exemple est construit au clic, puis copié dans un projet séparé.
function exampleList(){
 const both='MicroPython et C++',esp=n=>()=>exampleProject(n)
 const uno=['blink','rouge','bouton','inverse','suite','de','diagonale'].map((key,i)=>({id:'uno-'+key,name:key==='blink'?ateliers[key]:'Uno · '+ateliers[key],level:i<4?0:1,lang:'C++',make:()=>atelierProject(key)}))
 return [
  {id:'esp-bouton',name:'ESP32 · LED et bouton',level:0,lang:'C++ et MicroPython',make:()=>({...JSON.parse(exampleCircuit),name:'LED et bouton',files:{'sketch.ino':initialCode,'main.py':pyExample},activeFile:'sketch.ino'})},
  {id:'s3-rouge',name:'ESP32-S3 · LED rouge et bouton',level:0,lang:both,make:redExample},
  {id:'s3-bouton',name:'ESP32-S3 · Bouton et LED',level:0,lang:both,make:esp(0)},
  {id:'s3-rebonds',name:'ESP32-S3 · Front et rebonds',level:1,lang:both,make:esp(3)},
  {id:'dht-alerte',name:'ESP32 · DHT22 et LED',level:1,lang:both,make:esp(1)},
  {id:'dht-hysteresis',name:'ESP32 · Hystérésis DHT22',level:1,lang:both,make:esp(2)},
  ...(typeof espProjects==='undefined'?[]:espProjects),
  ...(typeof piProjects==='undefined'?[]:piProjects),
  ...(typeof netExamples==='undefined'?[]:netExamples),
  ...(typeof bleExamples==='undefined'?[]:bleExamples),
  ...(typeof airExamples==='undefined'?[]:airExamples),
  ...(typeof tftExamples==='undefined'?[]:tftExamples),
  ...uno
 ]
}
// Contour de chaque pièce, rotation comprise.
function partBounds(p){
 const [x,y,w,h]=catalog[p.type].box.split(' ').map(Number)
 return [[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([u,v])=>position(p,u,v))
}
function projectPreview(data,label=''){
 const pts=(data.parts||[]).filter(p=>catalog[p.type])
 if(!pts.length)return `<div class="preview empty" role="img" aria-label="${esc(label||'Canevas vide')}">${icon('box')}<span>Canevas vide</span></div>`
 const corners=pts.flatMap(partBounds),xs=corners.map(c=>c[0]),ys=corners.map(c=>c[1])
 const x=Math.min(...xs)-20,y=Math.min(...ys)-20,w=Math.max(...xs)-x+20,h=Math.max(...ys)-y+20
 const pin=s=>{const [id,k]=s.split(':'),p=pts.find(a=>a.id===id),q=p&&layoutPins(p)?.find(a=>a.id===k);return q?position(p,q.x,q.y):null}
 const lines=(data.wires||[]).map(w=>{
  const a=pin(w[0]),z=pin(w[1])
  if(!a||!z)return ''
  const points=[a,...(w[3]||[]),z]
  return path(wireD((w[6]??prefs.orthogonal)?manualPath(points):points),palette[w[2]]||palette[8],3.7)
 }).join('')
 return `<svg class="preview" role="img" aria-label="${esc(label||'Aperçu du montage')}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid meet">${pts.map(component).join('')}${lines}</svg>`
}
function whenText(ms){
 if(!ms)return 'date inconnue'
 const d=new Date(ms),today=new Date().toDateString()===d.toDateString()
 const hour=d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})
 return today?'aujourd’hui à '+hour:d.toLocaleDateString('fr-FR',{day:'numeric',month:'short'})+' à '+hour
}
function exampleGallery(){
 const list=exampleList()
 panel('Exemples',pair(pick('exLevel','Niveau',[['','Tous les niveaux'],...exampleLevels.map((l,i)=>[i,l])],''),pick('exLang','Langage',[['','Tous les langages'],'C++','MicroPython'],''))+
  '<div id="exGrid" class="exGrid"></div>'+note('Chaque exemple s’ouvre dans un nouveau projet. Ton projet actuel reste enregistré.'),true)
 const made=list.map(item=>{try{return item.make()}catch{return null}})
 function fill(){
  const level=val('exLevel'),lang=val('exLang')
  $('exGrid').innerHTML=list.map((item,i)=>{
   if(!made[i]||level!==''&&item.level!==+level||lang&&!item.lang.includes(lang))return ''
   const board=made[i].parts.find(isBoard)
   return `<button class="exCard" data-example="${i}">${projectPreview(made[i],item.name)}<span><b>${esc(item.name)}</b><small>${esc(exampleLevels[item.level]+' · '+item.lang+(board?' · '+catalog[board.type].name:''))}</small></span></button>`
  }).join('')||note('Aucun exemple pour ces critères.')
 }
 $('exLevel').onchange=$('exLang').onchange=fill
 $('exGrid').onclick=e=>{
  const card=e.target.closest('[data-example]')
  if(!card)return
  const data=made[+card.dataset.example]
  data.tags=[...new Set([...(data.tags||[]),'Exemple'])]
  try{copyProject(data,'')}catch(err){notice(err.message)}
 }
 fill()
}
// Le canevas vide propose les points de départ dans la même fenêtre.
function updateWelcome(){
 let el=$('welcome')
 if(parts.length||schematic){if(el){el.hidden=true;el.dataset.ready=''}return}
 if(!el){$('canvas').insertAdjacentHTML('beforeend','<section id="welcome" aria-labelledby="welcomeTitle"></section>');el=$('welcome')}
 el.hidden=false
 if(el.dataset.ready)return
 el.dataset.ready='1'
 const recent=savedProjects().filter(p=>p.key!==storageKey&&p.size).slice(0,3)
 const drafts=pendingDrafts()
 el.innerHTML=`<h2 id="welcomeTitle">Canevas vide</h2><p>Pose une première pièce, ouvre un exemple ou reprends un projet.</p>
 <div class="starts">${action('firstPart','Ajouter un composant','plus','primary')}${action('welcomeBoard','Carte et langage','chip')}${action('welcomeExamples','Exemples','book')}${action('welcomeImport','Importer un fichier','download')}</div>
 ${drafts.length?`<button class="draftNote" id="welcomeDraft">${icon('save')}<span>Brouillon non enregistré · ${esc(drafts[0].data.name||'Sans titre')} · ${esc(whenText(drafts[0].savedAt))}</span></button>`:''}
 ${recent.length?'<h3>Reprendre un projet récent</h3><div class="recent">'+recent.map(p=>`<button class="recentCard" data-open="${esc(p.key)}">${projectPreview(p.data,p.name)}<span><b>${esc(p.name)}</b><small>${esc(whenText(p.savedAt))}</small></span></button>`).join('')+'</div>':''}`
 $('firstPart').onclick=openLibraryForFirstPart
 $('welcomeBoard').onclick=()=>newDesign()
 $('welcomeExamples').onclick=exampleGallery
 $('welcomeImport').onclick=importDialog
 if($('welcomeDraft'))$('welcomeDraft').onclick=()=>draftPanel(drafts[0])
 el.querySelectorAll('[data-open]').forEach(btn=>btn.onclick=()=>openProject(btn.dataset.open))
}
function openLibraryForFirstPart(){
 document.body.classList.remove('hideLib','focusCode')
 if(innerWidth<=1010)mobileView('components')
 else if(!matchMedia('(pointer:coarse)').matches)$('search').focus()
 toast('Choisis une pièce, puis clique sur le canevas pour la poser.')
}
