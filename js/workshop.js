// Commandes communes. Chaque outil peut aussi s'ouvrir au clavier.
const esc=v=>escapeText(String(v)).replaceAll('"','&quot;').replaceAll("'",'&#39;')
const readStore=(key,backup)=>{try{return JSON.parse(localStorage.getItem(key))??backup}catch{return backup}}
function persist(key,value){
 try{localStorage.setItem(key,JSON.stringify(value));return true}
 catch{toast('Espace local insuffisant. Exporte le projet.');return false}
}
const prefs={orthogonal:true,...readStore('ocs-prefs',{})}
let lab={},sheet='',multi=new Set(),pendingTap=null
const idFor=()=> 'p'+crypto.randomUUID().replaceAll('-','')
const val=id=>$(id).value
const options=(items,chosen)=>items.map(item=>{
 const [key,name]=Array.isArray(item)?item:[item,item]
 return `<option value="${esc(key)}" ${String(key)===String(chosen)?'selected':''}>${esc(name)}</option>`
}).join('')
const pick=(id,label,items,chosen)=>`<label>${esc(label)}<select id="${id}">${options(items,chosen)}</select></label>`
const input=(id,label,value='',type='text',extra='')=>`<label>${esc(label)}<input type="${type}" id="${id}" value="${esc(value)}" ${extra}></label>`
const check=(id,label,on=false)=>`<label class="tick"><input id="${id}" type="checkbox" ${on?'checked':''}>${esc(label)}</label>`
const action=(id,label,symbol='',css='')=>b(id,label,symbol,esc(label),css)
const pair=(...items)=>'<div class="pair">'+items.join('')+'</div>'
const note=text=>'<p>'+esc(text)+'</p>'
function panel(title,body,wide=false){
 const dialog=popup(title,body+'<p class="notice" role="status" id="notice"></p>')
 dialog.classList.toggle('wide',wide)
 dialog.querySelector('section').classList.add('panel')
 return dialog
}
function notice(text){if($('notice'))$('notice').textContent=text;else toast(text)}
function closePanel(){$('popup')?.close()}
const tag=p=>{
 if(!p)return '?'
 const prefix=({led:'D',res:'R',button:'SW',half:'BB',full:'BB',capacitor:'C',diode:'DR',inductor:'L',touchPad:'TS'})[p.type]||(isBoard(p)?'U':p.type.toUpperCase())
 const same=parts.filter(o=>isBoard(p)?isBoard(o):o.type===p.type)
 return prefix+(same.indexOf(p)+1)
}
const partLabel=p=>tag(p)+' · '+catalog[p.type].name
function pinLabel(ref){
 const [id,key]=ref.split(':'),p=part(id)
 const pin=p&&layoutPins(p).find(a=>a.id===key)
 return pin?tag(p)+' · '+(typeof pinTitle==='function'?pinTitle(p,pin):pin.name||key):ref
}
function backToCanvas(){
 document.body.classList.remove('focusCode','hideLib')
 mobileView('work')
 if(schematic)switchView(false)
}
function navigate(id){
 closePanel();backToCanvas();selected=id;render()
 const p=part(id)
 if(p){
 const [x,y,w,h]=catalog[p.type].box.split(' ').map(Number)
 const [cx,cy]=position(p,x+w/2,y+h/2)
 dx=(300-cx)*scale;dy=(304-cy)*scale;adjust()
 }
}
const actions=[]
function register(group,title,handler,symbol='layers',help=''){
 actions.push({group,title,handler,symbol,help})
}
function workshop(){
 const dialog=panel('Atelier',`<input id="lookup" type="search" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Chercher une commande…" aria-label="Commande"><div id="actions"></div>`,true)
 function filter(){
 const q=val('lookup').trim()
 let group=''
 $('actions').innerHTML=findActions(actions,q).map(({place:i,group:g,action:{title,symbol}})=>{
 if(typeof viewOnly!=='undefined'&&viewOnly&&!viewActions.has(title))return ''
 // Une recherche donne une liste courte, sans titres de groupe.
 const head=!q&&group!==g?'<h3>'+esc(g)+'</h3>':''
 group=g
 return head+`<button data-action="${i}">${icon(symbol)}<span>${esc(title)}</span></button>`
 }).join('')||note('Aucun outil trouvé.')
 }
 $('lookup').oninput=filter;filter()
 // Au doigt, pas de clavier qui surgit et cache la liste : la recherche reste à un geste.
 if(!matchMedia('(pointer:coarse)').matches)$('lookup').focus()
 $('actions').onclick=e=>{
 const btn=e.target.closest('button')
 if(btn){closePanel();actions[btn.dataset.action].handler()}
 }
 dialog.querySelector('section').onkeydown=e=>{
 const items=[...$('actions').querySelectorAll('button')]
 const idx=items.indexOf(e.target)
 if(e.key==='Enter'&&idx<0)items[0]?.click()
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
 e.preventDefault()
 const n=idx+(e.key==='ArrowDown'?1:-1)
 ;(n<0?$('lookup'):items[n])?.focus()
 }
 }
}
function initWorkshop(){
 installLabTools()
 $('top').querySelector('.grow').insertAdjacentHTML('afterend',action('workshop','Atelier','layers'))
 $('workshop').title='Atelier · ⌘K ou Ctrl K'
 $('workshop').onclick=workshop
 document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
 e.preventDefault();workshop()
 }
 // Pendant l'aperçu d'une rotation, Échap annule l'aperçu et garde le groupe.
 if(e.key==='Escape'&&!rotation){pendingTap=null;multi.clear()}
 },true)
 stage.addEventListener('pointerdown',e=>{
 if(!pendingTap||e.button!==0)return
 e.stopImmediatePropagation()
 const cb=pendingTap
 if(cb(e)!==false){pendingTap=null;hideGuide()}
 },true)
 register('Projet','Nouveau projet · carte et langage',()=>newDesign(),'plus','Arduino MicroPython')
 register('Projet','Échange Wokwi · diagram.json',exchangePanel,'wire')
 register('Projet','Exemples Uno et essais comparés',()=>window.open('Exemples-Uno.html','_blank','noopener'),'book','Arduino Wokwi dé')
 register('Projet','Modèles manquants et améliorations',()=>window.open('Feuille-de-route.html','_blank','noopener'),'book')
 register('Projet','Mes projets',()=>openProjects(),'box','étiquettes filtres cours statut')
 register('Projet','Exemples de montages',exampleGallery,'book','galerie démarrer')
 register('Projet','Corbeille des projets',trashPanel,'trash','supprimés restaurer')
 register('Projet','Brouillons à récupérer',()=>draftPanel(),'save','récupération fermeture')
 register('Projet','Importer un projet JSON',importDialog,'download')
 register('Projet','Dupliquer ce projet',()=>copyProject(project()),'layers')
 register('Projet','Versions et modèles',historyTool,'save','restaurer comparer instantané')
 register('Montage','Banc d’essai des composants',()=>window.open('Banc-essai.html','_blank','noopener'),'wave','tester exemples Wokwi compatibilité')
 register('Montage','Vérifier le montage',checkPanel,'check','diagnostic led')
 register('Montage','Explorer les cartes',()=>boardBrowser(),'chip','comparer remplacer importer')
 register('Montage','Programmer plusieurs cartes',multiPanel,'code')
 register('Montage','Brochage des composants',()=>pinGuide(part(selected)),'chip','Wokwi connecteurs polarité LED contacts')
 register('Montage','Câbler au clavier',()=>wirePanel(),'wire','broches')
 register('Montage','Ranger les fils',()=>tidyWires(),'wire','redresser angles câbles')
 register('Montage','Gérer les fils',wireList,'wire','angles couleurs faisceau')
 register('Montage','Sélection et duplication',groupPanel,'box','dupliquer déplacer verrouiller')
 register('Montage','Annotations et feuilles',()=>annotationPanel(),'pen')
 register('Montage','Nomenclature et câblage',reportPanel,'download','imprimer svg schéma')
 register('Simulation','État des broches',pinStatePanel,'chip','GPIO HIGH LOW pause')
 register('Simulation','Redémarrer',()=>{halt();$('run').click()},'play')
 register('Simulation','Réglages électriques',electroPanel,'bolt','tolérances rebonds courant')
 register('Simulation','Mesures et chronologie',measurePanel,'wave','capture CSV sondes signaux SPI I2C')
 register('Programme','Gérer ou importer des fichiers',manageFiles,'code','renommer archiver')
 register('Programme','Recherche et renommage',replacePanel,'search','remplacer variable')
 register('Programme','Débogueur',debugPanel,'bug','débogage arrêt point condition variables surveillance pile appels pas à pas')
 register('Programme','Exemples de code',examplesPanel,'book','bibliothèques')
 register('Programme','Exporter les sources ZIP',zipCode,'download')
 register('Apprentissage','Exercices et pannes',lessonPanel,'book','aide exercice guidé étape vérifier indice progression diagnostic carte multimètre panne reprendre bilan premier montage points de contrôle')
 register('Apprentissage','Scénarios et tests',scenarioPanel,'play','enregistrer gestes capteurs')
 register('Apprentissage','Bilan de séance',summaryPanel,'check')
 register('Affichage','Confort et accessibilité',settingsPanel,'sun','lisibilité main gauche loupe zoom animations mouvement réduit doigt tactile allégé')
 applyPrefs()
 installInteractions()
}
function tapPrompt(label,fn){
 closePanel();mobileView('work');document.body.classList.remove('focusCode')
 pendingTap=fn;guide(label,'Annuler',()=>{pendingTap=null})
 $('dismiss').onclick=()=>{pendingTap=null;hideGuide()}
}
