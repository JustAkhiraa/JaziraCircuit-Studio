function favoriteCards(q){
 const types=readStore('ocs-fav',[]).filter(t=>catalog[t]&&normalize(catalog[t].name).includes(q))
 return types.length?'<details open><summary>'+icon('down')+'Favoris</summary><div class="cards">'+types.map(t=>`<button class="part" data-type="${t}">${thumbnail(t)}<span>${esc(catalog[t].name)}</span></button>`).join('')+'</div></details>':''
}
function settingsPanel(){
 panel('Confort et accessibilité',pair(input('fontCode','Code (px)',prefs.fontCode||13,'number'),input('fontUI','Libellés (px)',prefs.fontUI||12,'number'))+
 input('inter','Interligne',prefs.inter||1.82,'number','step=".1"')+
 pick('motionPref','Animations',[['auto','Comme l’appareil'],['reduce','Réduites : aucun mouvement, état toujours visible'],['full','Complètes']],prefs.motion||'auto')+
 pick('touchPref','Loupe de choix des bornes',[['auto','Au doigt seulement'],['always','Aussi à la souris'],['never','Jamais']],prefs.touchAssist||'auto')+
 pick('litePref','Affichage allégé (sans ombres)',[['auto','Au-delà de 60 pièces'],['on','Toujours'],['off','Jamais']],prefs.lite||'auto')+
 [['starter','Mode débutant'],['leftHand','Commandes pour la main gauche'],['magnify','Loupe sur les broches'],['patterns','Motifs et numéros sur les fils'],['tags','Repères sur les composants'],['orthogonal','Fils à angles droits'],['autoColor','Couleur selon le rôle de la broche']].map(([id,label])=>check(id,label,prefs[id])).join('')+
 action('applyPrefs','Appliquer','check','primary')+action('resetSizes','Largeur initiale des panneaux'))
 $('applyPrefs').onclick=()=>{
 for(const checkbox of $('popup').querySelectorAll('input[type="checkbox"]'))prefs[checkbox.id]=checkbox.checked
 prefs.fontCode=Math.min(24,Math.max(11,+val('fontCode')))
 prefs.fontUI=Math.min(17,Math.max(12,+val('fontUI')))
 prefs.inter=Math.min(2.6,Math.max(1.3,+val('inter')))
 prefs.motion=val('motionPref');prefs.touchAssist=val('touchPref');prefs.lite=val('litePref')
 persist('ocs-prefs',prefs);closePanel();applyPrefs();render()
 }
 $('resetSizes').onclick=()=>{delete prefs.librarySize;delete prefs.codeSize;applyPrefs();persist('ocs-prefs',prefs)}
}
function applyPrefs(){
 const style=document.body.style
 for(const name of ['starter','leftHand'])document.body.classList.toggle(name,!!prefs[name])
 for(const key of ['librarySize','codeSize'])style.setProperty('--'+key,prefs[key]?prefs[key]+'px':'')
 style.setProperty('--textLabel',(prefs.fontUI||12)+'px')
 style.setProperty('--textCode',(prefs.fontCode||13)+'px')
 style.setProperty('--leading',prefs.inter||1.82)
 if(typeof applyMotion==='function')applyMotion()
 if(typeof applyLite==='function')applyLite()
 alignCode()
}
function installInteractions(){
 code.addEventListener('click',followCode)
 code.addEventListener('keyup',followCode)
 $('canvas').insertAdjacentHTML('beforeend','<div id="glassPane" hidden></div>')
 stage.addEventListener('pointerover',e=>{
 const glass=$('glassPane')
 if(!prefs.magnify||!e.target.matches('.pin')||drag){glass.hidden=true;return}
 const [x,y]=point(e)
 glass.innerHTML=`<svg viewBox="${x-23} ${y-23} 46 46"><g>${$('world').innerHTML.replaceAll(/ id="[^"]+"/g,'')}</g>${dot(x,y,5,'none','stroke="#7952ef" stroke-width="1"')}</svg>`
 glass.hidden=false
 glass.style.left=(e.clientX>innerWidth-165?e.clientX-150:e.clientX+18)+'px'
 glass.style.top=Math.max(0,Math.min(innerHeight-140,e.clientY+18))+'px'
 })
 stage.addEventListener('pointerout',()=>$('glassPane').hidden=true)
 stage.addEventListener('pointerdown',e=>{
 if(e.target.closest('[data-bus]')){prefs.fold=false;render();e.stopImmediatePropagation()}
 if(schematic&&e.target.closest('[data-terminal]')){
 const ref=e.target.closest('[data-terminal]').dataset.terminal
 if(schematicStart){wirePanel(undefined,[schematicStart,ref]);schematicStart='';hideGuide()}
 else{schematicStart=ref;guide('Sélectionne la seconde borne.','Annuler',()=>{schematicStart=''})}
 e.stopImmediatePropagation()
 }
 },true)
 const fingers=new Map()
 let distance=0
 stage.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch')return
 fingers.set(e.pointerId,[e.clientX,e.clientY])
 if(fingers.size>1){
 if(drag?.p){drag.p.x=drag.x;drag.p.y=drag.y}
 // Le second doigt annule aussi un rectangle de sélection commencé.
 $('marquee')?.remove()
 // Le fil commencé reste : on peut agrandir le montage pour viser sa deuxième borne.
 drag=null;pressed.clear();render()
 const [a,b]=[...fingers.values()]
 distance=Math.hypot(a[0]-b[0],a[1]-b[1])
 e.stopImmediatePropagation()
 }
 },true)
 stage.addEventListener('pointermove',e=>{
 if(!fingers.has(e.pointerId))return
 const old=fingers.get(e.pointerId)
 fingers.set(e.pointerId,[e.clientX,e.clientY])
 if(fingers.size!==2)return
 const [a,b]=[...fingers.values()],r=stage.getBoundingClientRect()
 const d=Math.hypot(a[0]-b[0],a[1]-b[1])
 dx+=(e.clientX-old[0])/2;dy+=(e.clientY-old[1])/2
 if(distance>5)zoomBy(zoom*d/distance,(a[0]+b[0])/2-r.x,(a[1]+b[1])/2-r.y)
 distance=d;e.stopImmediatePropagation()
 },true)
 for(const evt of ['pointerup','pointercancel'])stage.addEventListener(evt,e=>fingers.delete(e.pointerId),true)
 for(const [id,key] of [['library','librarySize'],['right','codeSize']]){
 const handle=document.createElement('div')
 handle.className='handle';handle.title='Glisser pour redimensionner'
 $(id).append(handle)
 handle.onpointerdown=e=>{
 handle.setPointerCapture(e.pointerId)
 const from=$(id).offsetWidth
 handle.onpointermove=event=>{
 const minimum=id==='library'?220:321
 prefs[key]=Math.max(minimum,Math.min(innerWidth*(id==='library'?.26:.4),from+(event.clientX-e.clientX)*(id==='library'?1:-1)))
 applyPrefs()
 }
 handle.onpointerup=handle.onpointercancel=()=>{handle.onpointermove=null;persist('ocs-prefs',prefs)}
 }
 }
 $('stage').addEventListener('drop',e=>{
 const wire=e.target.closest('[data-wire]')
 if(wire&&e.dataTransfer.getData('component')==='res'){
 e.stopImmediatePropagation();e.preventDefault();insertResistor(+wire.dataset.wire,point(e,true))
 }
 },true)
 const reasons={stop:'Lance la simulation pour pouvoir l’arrêter.',step:'Mets la simulation en pause pour avancer d’une instruction.',undo:'Aucune modification à annuler.',redo:'Aucune modification à rétablir.',select:'Reviens à la vue Câblage pour déplacer une pièce.'}
 for(const [id,text] of Object.entries(reasons)){
 const btn=$(id),normal=btn.title
 const update=()=>btn.title=btn.disabled?text:normal
 new MutationObserver(update).observe(btn,{attributes:true,attributeFilter:['disabled']});update()
 }
 installEditorTools();installBench();installTraining()
}
let schematicStart=''
