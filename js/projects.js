// Chaque projet reste dans un emplacement local séparé.
const projectPrefix='opencircuit-studio-'
const activeStorage='ocs-current'
const trashKey='ocs-corbeille',trashDays=30
const projectStates=[['','Sans statut'],['todo','À faire'],['doing','En cours'],['done','Terminé']]
let projectTags=[],projectStatus=''
function activeKey(){
 try{return localStorage.getItem(activeStorage)||'opencircuit-prototype-2'}
 catch{return 'opencircuit-prototype-2'}
}
const isProjectKey=key=>key.startsWith(projectPrefix)||key==='opencircuit-prototype-2'
const plainText=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
// Carte, langage et statut servent de filtres. Ils sont déduits du projet enregistré.
function projectInfo(key,data){
 const items=Array.isArray(data.parts)?data.parts:[]
 const board=items.find(p=>isBoard(p)&&p.active)||items.find(isBoard)
 return {key,data,name:data.name||'Sans titre',size:items.length,savedAt:data.savedAt||0,tags:cleanTags(data.tags),status:projectStates.some(s=>s[0]===data.status)?data.status:'',
  board:board?(families.find(f=>f.includes(board.type))?.[0]||catalog[board.type]?.name||board.type):'Sans carte',
  lang:String(data.activeFile||'').endsWith('.py')?'MicroPython':'C++'}
}
function savedProjects(){
 const list=[]
 try{
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i)
   if(!isProjectKey(key))continue
   try{list.push(projectInfo(key,JSON.parse(localStorage.getItem(key))))}catch{}
  }
 }catch{}
 return list.sort((a,b)=>b.savedAt-a.savedAt||a.name.localeCompare(b.name,'fr'))
}
// Un projet vide reste rangé, mais ne s'affiche pas. Celui qui garde une ancienne version remplie reste visible.
const emptyProject=p=>isBlankProject(p.data)&&readStore('ocs-history-'+p.key,[]).every(v=>isBlankProject(v?.data))
function filterProjects(list,f={}){
 const q=plainText(f.q||'')
 return list.filter(p=>(!f.tag||p.tags.includes(f.tag))&&(!f.board||p.board===f.board)&&(!f.lang||p.lang===f.lang)&&(f.status==null||f.status==='*'||p.status===f.status)&&(!q||plainText(p.name+' '+p.tags.join(' ')).includes(q)))
}
function openProject(key){
 try{
  if(typeof leaveProject==='function')leaveProject()
  localStorage.setItem(activeStorage,key)
  if(typeof leaveView==='function')leaveView()
  location.reload()
 }catch{toast('Ouverture impossible. Vérifie le stockage local.')}
}
// La corbeille garde le projet entier pendant 30 jours.
function trashItems(){
 const now=Date.now()
 return readStore(trashKey,[]).filter(t=>t&&t.data&&typeof t.key==='string'&&now-t.deletedAt<trashDays*864e5)
}
function trashProject(key){
 let data
 try{data=JSON.parse(localStorage.getItem(key))}catch{return false}
 if(!data)return false
 if(!persist(trashKey,[{key,deletedAt:Date.now(),data},...trashItems()].slice(0,25)))return false
 localStorage.removeItem(key)
 return true
}
function restoreTrash(index){
 const items=trashItems(),item=items[index]
 if(!item)return ''
 const key=localStorage.getItem(item.key)==null?item.key:projectPrefix+idFor()
 if(!persist(key,item.data))return ''
 items.splice(index,1)
 persist(trashKey,items)
 return key
}
function eraseTrash(index){
 const items=trashItems()
 if(index==null)items.length=0;else items.splice(index,1)
 return persist(trashKey,items)
}
function installProjects(){
 const logo=document.querySelector('.brand')
 logo.setAttribute('role','button');logo.tabIndex=0
 logo.title='Mes projets'
 logo.insertAdjacentHTML('beforeend',icon('down'))
 logo.onclick=()=>openProjects()
 logo.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();openProjects()}}
}
function openProjects(filters={status:'*'}){
 let all,empty
 try{localStorage.length;all=savedProjects();empty=new Set(all.filter(emptyProject).map(p=>p.key))}catch{toast('Sauvegarde locale indisponible. Utilise Exporter.');return}
 const filled=all.filter(p=>!empty.has(p.key)),facet=field=>[...new Set(filled.flatMap(p=>field==='tag'?p.tags:[p[field]]))].sort((a,b)=>a.localeCompare(b,'fr'))
 const drafts=pendingDrafts(),bin=trashItems()
 const d=panel('Mes projets',`<div class="startRow">${action('newDesign','Carte et langage','plus','primary')}${action('blankStart','Projet vide','box')}${action('loadJSON','Importer','download')}${action('showExamples','Exemples','book')}${action('copy','Dupliquer','layers')}${action('versions','Versions','save')}</div>
 <details class="tagBox"><summary>${icon('pen')}Étiquettes de ce projet</summary>${input('tagsInput','Cours ou étiquettes, séparés par des virgules',projectTags.join(', '),'text','maxlength="200" placeholder="Physique, Groupe B"')}${pick('statusInput','Statut',projectStates,projectStatus)}${action('saveTags','Enregistrer les étiquettes','check')}</details>
 ${drafts.length?`<button class="draftNote" id="draftList">${icon('save')}<span>${drafts.length} brouillon${drafts.length>1?'s':''} à récupérer · le plus récent ${esc(whenText(drafts[0].savedAt))}</span></button>`:''}
 <div class="filters"><label class="find6">${icon('search')}<input id="projectSearch" type="search" placeholder="Rechercher un projet…" aria-label="Rechercher un projet" value="${esc(filters.q||'')}"></label>
 ${pick('filterTag','Cours',[['','Tous'],...facet('tag')],filters.tag||'')}${pick('filterBoard','Carte',[['','Toutes'],...facet('board')],filters.board||'')}${pick('filterLang','Langage',[['','Tous'],'C++','MicroPython'],filters.lang||'')}${pick('filterStatus','Statut',[['*','Tous'],...projectStates],filters.status??'*')}</div>
 <p id="projectCount" role="status"></p><div id="projectList" class="projectList"></div>
 ${empty.size?`<button class="filePick" id="emptyToggle">${icon('eye')}<span></span></button>`:''}
 <button class="filePick" id="openTrash">${icon('trash')}Corbeille · ${bin.length} projet${bin.length>1?'s':''}</button><p>Enregistrés dans ce navigateur. Exporte le JSON pour garder une copie du montage et des programmes.</p>`,true)
 d.classList.add('projects10')
 const current=()=>({q:val('projectSearch'),tag:val('filterTag'),board:val('filterBoard'),lang:val('filterLang'),status:val('filterStatus'),empty:showEmpty})
 let showEmpty=!!filters.empty
 function fill(){
  const pool=showEmpty?all:filled,shown=filterProjects(pool,current())
  $('projectCount').textContent=pool.length?shown.length+' sur '+pool.length+' projet'+(pool.length>1?'s':''):''
  if(empty.size)$('emptyToggle').querySelector('span').textContent=(showEmpty?'Cacher ':'Montrer ')+(empty.size>1?'les '+empty.size+' projets vides':'le projet vide')
  $('projectList').innerHTML=shown.map(p=>`<div class="projectRow"><button class="filePick" data-open="${esc(p.key)}">${icon('box')}<span><b>${esc(p.name)}</b><small>${esc([p.board,p.lang,projectStates.find(s=>s[0]===p.status)[1],...p.tags].join(' · '))} · ${esc(whenText(p.savedAt))}</small></span>${p.key===storageKey?icon('check'):''}</button>${b('trash'+esc(p.key),'Mettre « '+esc(p.name)+' » à la corbeille','trash','','trashRow')}</div>`).join('')||note(pool.length?'Aucun projet ne correspond. Modifie les filtres.':'Aucun projet pour l’instant. Pose une première pièce : ton projet apparaîtra ici.')
 }
 if(empty.size)$('emptyToggle').onclick=()=>{showEmpty=!showEmpty;fill()}
 for(const id of ['projectSearch','filterTag','filterBoard','filterLang','filterStatus'])$(id).oninput=fill
 $('projectList').onclick=e=>{
  const open=e.target.closest('[data-open]'),bin=e.target.closest('.trashRow')
  if(open)return openProject(open.dataset.open)
  if(!bin)return
  const key=bin.id.slice(5)
  if(!trashProject(key))return notice('Corbeille pleine ou stockage bloqué. Exporte le projet avant de le supprimer.')
  if(key===storageKey){openProject(projectPrefix+idFor());return}
  all=all.filter(p=>p.key!==key)
  openProjects(current())
  notice('Projet placé dans la corbeille. Tu peux le restaurer pendant 30 jours.')
 }
 $('saveTags').onclick=()=>{
  projectTags=cleanTags(val('tagsInput'));projectStatus=val('statusInput')
  save()
  openProjects(current())
  notice('Étiquettes enregistrées.')
 }
 $('blankStart').onclick=()=>openProject(projectPrefix+idFor())
 $('newDesign').onclick=()=>newDesign()
 $('showExamples').onclick=exampleGallery
 $('loadJSON').onclick=importDialog;$('copy').onclick=()=>copyProject(project());$('versions').onclick=historyTool
 $('openTrash').onclick=trashPanel
 if($('draftList'))$('draftList').onclick=()=>draftPanel(drafts[0])
 fill()
}
function trashPanel(){
 const items=trashItems()
 panel('Corbeille',(items.length?items.map((t,i)=>`<div class="trashItem">${projectPreview(t.data,t.data.name)}<div><b>${esc(t.data.name||'Sans titre')}</b><small>Supprimé ${esc(whenText(t.deletedAt))} · ${(t.data.parts||[]).length} composants · ${(t.data.wires||[]).length} fils</small>${pair(action('restore'+i,'Restaurer','undo','primary'),action('erase'+i,'Supprimer définitivement','trash'))}</div></div>`).join('')+action('emptyTrash','Vider la corbeille','trash'):note('La corbeille est vide.'))+
  note('Les projets restent ici 30 jours, avec leur code et leur câblage. La suppression définitive ne peut pas être annulée.')+action('backProjects','Mes projets','box'),true)
 $('backProjects').onclick=()=>openProjects()
 items.forEach((t,i)=>{
  $('restore'+i).onclick=()=>{
   const key=restoreTrash(i)
   if(!key)return notice('Restauration impossible. Le stockage local est plein ou bloqué.')
   trashPanel();notice('« '+(t.data.name||'Sans titre')+' » est de retour dans Mes projets.')
  }
  $('erase'+i).onclick=e=>confirmTwice(e.currentTarget,'Confirmer la suppression',()=>{eraseTrash(i);trashPanel();notice('Projet supprimé définitivement.')})
 })
 if($('emptyTrash'))$('emptyTrash').onclick=e=>confirmTwice(e.currentTarget,'Confirmer : vider la corbeille',()=>{eraseTrash();trashPanel();notice('Corbeille vidée.')})
}
// Une action irréversible demande un second clic sur le même bouton.
function confirmTwice(btn,label,done){
 if(btn.dataset.armed)return done()
 btn.dataset.armed='1'
 btn.classList.add('danger')
 btn.querySelector('span').textContent=label
 setTimeout(()=>{if(btn.isConnected){delete btn.dataset.armed;btn.classList.remove('danger');btn.querySelector('span').textContent=btn.title}},4000)
}
