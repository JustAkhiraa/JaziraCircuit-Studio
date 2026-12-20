// Sauvegarde visible, brouillons de secours et modifications venues d'un autre onglet.
const draftKey='ocs-brouillons'
let saveBlocked=false,leavingProject=false,saveFailed=false,draftTimer=0
// Deux enregistrements identiques ne diffèrent que par leur date.
const bareProject=data=>{const {savedAt,...rest}=data||{};return JSON.stringify(rest)}
function leaveProject(){leavingProject=true}
function hourText(ms){return new Date(ms).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}
// Après une panne, la version enregistrée remplace le brouillon de secours.
function saveRecovered(){
 if(saveFailed){clearTimeout(draftTimer);dropDraft(storageKey)}
 saveFailed=false
}
function savedOk(at){
 saveRecovered()
 const el=$('saved')
 el.innerHTML=icon('save')+'Enregistré à '+hourText(at)
 el.title='Enregistré dans ce navigateur '+whenText(at)
 el.classList.remove('failed');el.removeAttribute('role');el.removeAttribute('tabindex');el.onclick=null
 $('saveAlert')?.remove()
}
function exportProject(){
 const data=project();download(new Blob([JSON.stringify(exportable(data),null,2)]),'json')
 // Ce fichier est une sauvegarde complète, clés comprises : prévenir avant un partage.
 const keys=typeof findSecrets==='function'?findSecrets(data).filter(s=>s.kind==='cle').length:0
 if(keys)toast('Ce fichier contient '+keys+' clé'+(keys>1?'s':'')+'. Pour le donner à quelqu’un : Atelier, « Partager sans les clés ».')
}
function savedFail(){
 const el=$('saved')
 el.innerHTML=icon('close')+'Échec de l’enregistrement · Exporter'
 el.title='Le navigateur refuse l’enregistrement. Clique pour exporter le projet.'
 el.classList.add('failed');el.setAttribute('role','button');el.tabIndex=0;el.onclick=exportProject
 if(!saveFailed&&!$('saveAlert')){
  $('canvas').insertAdjacentHTML('beforeend',`<div id="saveAlert" role="alert">${icon('bolt')}<span>Enregistrement impossible : stockage plein ou bloqué. Exporte le projet pour ne rien perdre.</span>${action('saveExport','Exporter le JSON','download')}</div>`)
  $('saveExport').onclick=exportProject
 }
 saveFailed=true
 keepDraft()
}
// Un brouillon n'est gardé que s'il diffère de la version enregistrée.
function readDrafts(){
 let session={}
 try{session=JSON.parse(sessionStorage.getItem(draftKey))||{}}catch{}
 return {...session,...readStore(draftKey,{})}
}
function writeDrafts(drafts){
 const text=JSON.stringify(drafts)
 try{localStorage.setItem(draftKey,text);try{sessionStorage.removeItem(draftKey)}catch{}}
 catch{try{sessionStorage.setItem(draftKey,text)}catch{}}
}
function keepDraft(now=false){
 clearTimeout(draftTimer)
 if(typeof viewOnly!=='undefined'&&viewOnly)return
 if(!now){draftTimer=setTimeout(()=>keepDraft(true),800);return}
 if(leavingProject)return
 const data=project(),drafts=readDrafts(),stored=readStore(storageKey,null)
 if(stored&&bareProject(stored)===bareProject(data)){
  if(drafts[storageKey]){delete drafts[storageKey];writeDrafts(drafts)}
  return
 }
 drafts[storageKey]={savedAt:Date.now(),data}
 const recent=Object.entries(drafts).sort((a,b)=>b[1].savedAt-a[1].savedAt).slice(0,5)
 writeDrafts(Object.fromEntries(recent))
}
function pendingDrafts(){
 return Object.entries(readDrafts()).map(([key,d])=>({key,...d})).filter(d=>{
  if(!d.data||!Array.isArray(d.data.parts))return false
  const stored=readStore(d.key,null)
  return !stored||bareProject(stored)!==bareProject(d.data)
 }).sort((a,b)=>b.savedAt-a.savedAt)
}
function dropDraft(key){const drafts=readDrafts();delete drafts[key];writeDrafts(drafts)}
function draftPanel(draft){
 const all=pendingDrafts(),list=all.length?all:draft?[draft]:[]
 const d=list.find(x=>x.key===draft?.key)||list[0]
 if(!d)return toast('Aucun brouillon à récupérer.')
 panel('Brouillon récupéré',`<div class="draftView">${projectPreview(d.data,d.data.name)}</div>`+
  note((d.data.name||'Sans titre')+' · modifié '+whenText(d.savedAt)+' · '+d.data.parts.length+' composants · '+d.data.wires.length+' fils.')+
  note(readStore(d.key,null)?'Ces changements n’ont pas été enregistrés dans le projet. La restauration crée une copie, la version enregistrée reste intacte.':'Le projet d’origine n’existe plus. La restauration crée un nouveau projet.')+
  pair(action('restoreDraft','Restaurer dans une copie','undo','primary'),action('dropDraft','Ignorer ce brouillon','close'))+
  (list.length>1?pick('otherDraft','Autres brouillons',list.map((x,i)=>[i,(x.data.name||'Sans titre')+' · '+whenText(x.savedAt)]),list.indexOf(d)):''),true)
 $('restoreDraft').onclick=()=>{
  try{leaveProject();dropDraft(d.key);copyProject(d.data,' · brouillon')}
  catch(err){leavingProject=false;notice(err.message)}
 }
 $('dropDraft').onclick=()=>{
  dropDraft(d.key);closePanel();hideGuide();toast('Brouillon ignoré.')
  if($('welcome')){$('welcome').dataset.ready='';updateWelcome()}
 }
 if($('otherDraft'))$('otherDraft').onchange=()=>draftPanel(list[+val('otherDraft')])
}
// Un autre onglet qui enregistre ce projet suspend les enregistrements ici.
function conflictBanner(deleted){
 saveBlocked=true
 $('conflict')?.remove()
 $('canvas').insertAdjacentHTML('beforeend',`<div id="conflict" role="alertdialog" aria-labelledby="conflictText">${icon('layers')}<span id="conflictText">${deleted?'Ce projet a été supprimé dans un autre onglet.':'Ce projet a été modifié dans un autre onglet.'} Les changements faits ici ne sont plus enregistrés.</span>${deleted?'':action('takeRecent','Reprendre la version récente','undo','primary')}${action('keepMine','Enregistrer ma version comme copie','layers')}</div>`)
 const el=$('saved')
 el.innerHTML=icon('layers')+'Enregistrement suspendu';el.title='Ce projet a changé dans un autre onglet.'
 if($('takeRecent'))$('takeRecent').onclick=()=>{leaveProject();location.reload()}
 $('keepMine').onclick=()=>{
  try{leaveProject();copyProject(project(),' · copie')}
  catch(err){leavingProject=false;toast(err.message)}
 }
 keepDraft()
}
function watchSaves(){
 addEventListener('storage',e=>{
  if(e.storageArea!==localStorage||e.key!==storageKey||leavingProject)return
  if(e.newValue==null)return conflictBanner(true)
  try{if(bareProject(JSON.parse(e.newValue))===bareProject(project()))return}catch{}
  conflictBanner(false)
 })
 addEventListener('pagehide',()=>keepDraft(true))
 document.addEventListener('visibilitychange',()=>{if(document.hidden)keepDraft(true)})
 const mine=pendingDrafts().find(d=>d.key===storageKey)
 if(mine)guide('Brouillon non enregistré de ce projet, '+whenText(mine.savedAt)+'.','Voir',()=>draftPanel(mine))
}
