// Le même fil deux fois ne sert à rien et se cache sous le premier : on le dit au lieu de l'ajouter.
const sameWire=(a,b,except=-1)=>wires.some((w,i)=>i!==except&&(w[0]===a&&w[1]===b||w[0]===b&&w[1]===a))
function alreadyWired(a,b){if(!sameWire(a,b))return false;toast('Ces deux bornes sont déjà reliées par un fil.');return true}
function wireColor(key){
 const [id,k]=key.split(':'),pin=pins[part(id).type].find(p=>p.id===k)
 if(!prefs.autoColor)return 2
 return ({GND:1,AGND:1,VCC:0,'3V3':0,'5V':0,VIN:0,SCL:3,SDA:4})[pin.label||k]??2
}
function wireList(){
 panel('Connexions',action('newLink','Nouvelle liaison','plus','primary')+wires.map((w,i)=>action('link'+i,(w[8]?'Masqué · ':'')+(w[4]?w[4]+' · ':'')+pinLabel(w[0])+' → '+pinLabel(w[1]),'wire')).join('')+
  [...new Set(wires.map(w=>w[5]).filter(Boolean))].map((n,i)=>action('bun'+i,'Faisceau « '+n+' »','layers')).join('')+action('bundles','Regrouper un faisceau','layers'))
 for(const [i,n] of [...new Set(wires.map(w=>w[5]).filter(Boolean))].entries())$('bun'+i).onclick=()=>bundlePanel(n)
 $('newLink').onclick=()=>wirePanel()
 wires.forEach((w,i)=>$('link'+i).onclick=()=>wirePanel(i))
 $('bundles').onclick=()=>{
  const groups=busGroups()
  panel('Faisceau',input('bundleName','Nom du faisceau','BUS')+wires.map((w,i)=>check('cb'+i,pinLabel(w[0])+' → '+pinLabel(w[1]),w[5])).join('')+check('fold','Regrouper visuellement',prefs.fold)+(groups.length?note('Bus reconnus : '+groups.map(g=>g.name+' ('+g.list.length+' fils)').join(', ')+'.')+pair(action('bundle','Appliquer','check','primary'),action('bundleAuto','Regrouper ces bus','layers')):action('bundle','Appliquer','check','primary')))
  if($('bundleAuto'))$('bundleAuto').onclick=()=>{remember();for(const g of groups)for(const i of g.list)wires[i][5]=g.name;prefs.fold=true;openBundles.clear();persist('ocs-prefs',prefs);closePanel();changed()}
  $('bundle').onclick=()=>{
   remember()
   wires.forEach((w,i)=>{w[5]=$('cb'+i).checked?val('bundleName').slice(0,20):''})
   prefs.fold=$('fold').checked;persist('ocs-prefs',prefs);closePanel();changed()
  }
 }
}
function wirePanel(index,initial=[]){
 if(!parts.length)return toast('Ajoute un composant avant de câbler.')
 const w=wires[index],data=w||initial,all=parts.map(p=>[p.id,partLabel(p)])
 const fields=[0,1].map(i=>pair(pick('owner'+i,i?'Arrivée':'Départ',all,data[i]?.split(':')[0]||all[i]?.[0]),pick('leg'+i,'Broche',[]))).join('')
 panel(w?'Modifier le fil':'Nouvelle liaison',fields+pair(input('netName','Nom du réseau',data[4]),pick('wireTint','Couleur',[['auto','Automatique'],...['Rouge','Noir','Vert','Bleu','Orange','Violet','Rose','Turquoise','Gris'].map((s,i)=>[i,s])],w?w[2]:'auto'))+
  (w?.[8]?check('hiddenLink','Contact invisible',true):'')+check('holdElbows','Conserver les coudes lors du rangement',w?.[9])+check('autoPath','Angles droits automatiques',w?.[6]??prefs.orthogonal)+action('wireOK','Appliquer','wire','primary')+(w?
   action('elbow','Ajouter un coude')+pair(pick('insertType','Insérer sur ce fil',Object.keys(seriesPins).map(k=>[k,k==='res'?'Résistance 220 Ω':catalog[k].name])),action('insertRes','Insérer','plus'))+w[3].map((pt,i)=>pair(action('via'+i,'Déplacer le coude '+(i+1)),action('del'+i,'Retirer','trash'))).join(''):''))
 for(let i=0;i<2;i++){
  const owner=$('owner'+i)
  owner.onchange=()=>{
   const p=part(owner.value)
   $('leg'+i).innerHTML=options(layoutPins(p).map(pin=>[p.id+':'+pin.id,pin.name||pin.id]),data[i])
  }
  owner.onchange()
 }
 $('wireOK').onclick=()=>{
  const a=val('leg0'),z=val('leg1')
  if(!a||!z||a===z)return notice('Choisis deux broches différentes.')
  if(sameWire(a,z,index??-1))return notice('Ces deux bornes sont déjà reliées par un fil.')
  remember()
  wires[index??wires.length]=[a,z,val('wireTint')==='auto'?wireColor(a):+val('wireTint'),w?.[3]||[],val('netName').slice(0,22),w?.[5]||'',$('autoPath').checked,...(Number.isInteger(w?.[7])?[w[7],!!$('hiddenLink')?.checked]:[undefined,false]),$('holdElbows').checked]
  const saved=wires[index??wires.length-1]
  if(saved[9]&&!saved[3].length)saved[3]=wirePoints(saved,wireScene()).slice(1,-1)
  selected='';closePanel();changed()
 }
 if(!w)return
 const elbow=i=>{backToCanvas();tapPrompt('Clique à la nouvelle position du coude.',e=>{
  remember();w[3][i]=point(e,true);changed()
 })}
 $('elbow').onclick=()=>elbow(w[3].length)
 w[3].forEach((pt,i)=>{
  $('via'+i).onclick=()=>elbow(i)
  $('del'+i).onclick=()=>{remember();w[3].splice(i,1);closePanel();changed()}
 })
 $('insertRes').onclick=()=>{const type=val('insertType');closePanel();placeOnWire(type,index)
 }
}
// Insertion annoncée : le fil est coupé, la pièce est raccordée des deux côtés. Annuler revient en arrière.
function placeOnWire(type,index,xy,moved){
 remember()
 if(moved)parts=parts.filter(p=>p!==moved)
 const p=insertOnWire(type,index,xy,moved||{});if(!p)return
 selected=p.id;changed();toast(catalog[type].name+' insérée sur le fil. « Annuler » remet le fil entier.'.replace('insérée',/^(?:Résistance|LED|Diode|Bobine)/.test(catalog[type].name)?'insérée':'inséré'))
 return p
}
// Déplace ou copie des pièces, avec les fils qui les relient entre elles. Rend la table ancien → nouveau repère.
function carryParts(set,x,y,clone){
 remember()
 const map=new Map()
 for(const p of set){
  const q=clone?copyPart(p,idFor()):p
  if(clone)parts.push(q)
  q.x+=x;q.y+=y;map.set(p.id,q.id)
 }
 for(const w of [...wires]){
  const ids=w.slice(0,2).map(ref=>ref.split(':')[0])
  if(!ids.every(n=>map.has(n)))continue
  const q=clone?structuredClone(w):w
  for(let k=0;k<2;k++)q[k]=map.get(ids[k])+':'+q[k].split(':')[1]
  q[3]=q[3].map(pt=>[pt[0]+x,pt[1]+y])
  if(clone)wires.push(q)
 }
 return map
}
// Cmd D ou Ctrl D : copie la sélection juste à côté et la sélectionne.
function duplicateSelection(){
 const set=parts.filter(p=>multi.has(p.id)||p.id===selected);if(!set.length)return false
 const map=carryParts(set,32,32,true);clearGroup()
 if(set.length===1)selected=map.get(set[0].id);else for(const id of map.values())multi.add(id)
 changed();toast(countText(set.length,'pièce')+(set.length>1?' copiées.':' copiée.')+' Glisse pour la placer.'.replace('la',set.length>1?'les':'la'));return true
}
function groupPanel(){
 const choose=parts.map((p,i)=>check('group'+i,partLabel(p),multi.has(p.id)||p.id===selected))
 panel('Grouper des composants',note('Maj + clic sur le canevas ajoute une pièce à la sélection.')+pair(input('shiftX','Décalage X',64,'number'),input('shiftY','Décalage Y',64,'number'))+pair(action('shift','Déplacer'),action('clone','Dupliquer','layers','primary'))+choose.join(''))
 for(const id of ['shift','clone'])$(id).onclick=()=>{
  const set=parts.filter((p,i)=>$('group'+i).checked)
  if(!set.length)return notice('Sélectionne au moins une pièce.')
  const x=+val('shiftX'),y=+val('shiftY')
  if(id==='shift'&&set.some(p=>p.locked))return notice('Une pièce sélectionnée est verrouillée.')
  carryParts(set,x,y,id==='clone')
  if(id==='shift')exoMoved(set.length)
  multi.clear();selected='';closePanel();changed();centerAll()
 }
}
function annotationPanel(p=part(selected)||parts[0]){
 if(!p)return toast('Ajoute une pièce pour l’annoter.')
 const sheets=[...new Set(parts.map(p=>p.sheet).filter(Boolean))]
 panel('Annotations et feuilles',pick('annotated','Composant',parts.map(p=>[p.id,partLabel(p)]),p.id)+input('noteText','Annotation',p.note)+input('sheetName','Feuille',p.sheet)+action('saveNote','Enregistrer','save','primary')+
  pick('filterSheet','Vue schématique',[['','Toutes les feuilles'],...sheets],sheet)+action('showSheet','Afficher le schéma','schema'))
 $('annotated').onchange=()=>annotationPanel(part(val('annotated')))
 $('saveNote').onclick=()=>{
  remember();const old=p.sheet||'';p.note=val('noteText').slice(0,50);p.sheet=val('sheetName').slice(0,40);if(old!==p.sheet)delete p.plan;closePanel();changed()
 }
 $('showSheet').onclick=()=>{sheet=val('filterSheet');closePanel();mobileView('work');switchView(true)}
}
function decorate(){
 if(schematic)return
 for(const el of stage.querySelectorAll('[data-id]')){
  const p=part(el.dataset.id)
  if(multi.has(p.id))el.classList.add('marked')
  if(p.note||prefs.tags||p.locked){
   const [x,y,w]=catalog[p.type].box.split(' ').map(Number)
   const s=tag(p)+(p.locked?' · fixe':'')+(p.note?' · '+p.note:'')
   el.insertAdjacentHTML('beforeend',group(x+w/2,y-19,rect(-s.length*4-7,-11,s.length*8+14,21,'#28283b',4)+txt(0,4,esc(s),13)+path('M0 10v9l-3-4m3 4 3-4','#43358e',2),'pointer-events="none"'))
  }
 }
 const bundles=new Map(),lines=$('wires')?.children||[]
 wires.forEach((w,i)=>{
  const el=lines[i]
  if(w[8]&&selected!=='w'+i)return
  const label=w[4]||(prefs.patterns?'F'+(i+1):'')
  if(prefs.patterns)el.querySelectorAll('path')[2].setAttribute('stroke-dasharray',['8 3','3 3','10 3 2 3','14 2'][w[2]%4])
  if(label)for(const ref of w.slice(0,2)){
   const [x,y]=endpoint(ref)
   el.insertAdjacentHTML('beforeend',group(x,y-16,rect(-label.length*3.7-4,-10,label.length*7.4+8,18,'#252637',3)+txt(0,3,esc(label),11),'pointer-events="none"'))
  }
  if(prefs.fold&&w[5]&&!openBundles.has(w[5])){
   const prev=bundles.get(w[5])||[]
   prev.push([w,el]);bundles.set(w[5],prev)
  }
 })
 // Deux faisceaux voisins ne se recouvrent pas : le second se décale.
 const lanes=[]
 for(const [name,list] of bundles){
  const [x,y]=endpoint(list[0][0][0]),[u,v]=endpoint(list[0][0][1])
  let lane=(y+v)/2;while(lanes.some(l=>Math.abs(l.y-lane)<34&&l.from<Math.max(x,u)&&l.to>Math.min(x,u)))lane+=36
  lanes.push({y:lane,from:Math.min(x,u),to:Math.max(x,u)})
  const a=[x+20,lane],b=[u-20,lane]
  for(const [w,el] of list)el.innerHTML=path(wireD(manualPath([endpoint(w[0]),a,b,endpoint(w[1])])),palette[w[2]],3)
  $('world').insertAdjacentHTML('beforeend','<g data-bus="'+esc(name)+'" style="cursor:pointer">'+path('M'+a.join(' ')+'L'+b.join(' '),'#55439e',12)+rect((x+u)/2-(name.length+4)*4.2,a[1]-11,(name.length+4)*8.4,22,'#55439e',6)+txt((x+u)/2,a[1]+4.5,esc(name)+' × '+list.length,13,'#fff')+'</g>')
 }
}
function extraProperties(p,w){
 const el=$('props')
 if(w){
  el.insertAdjacentHTML('afterbegin',action('modify','Modifier','pen','extra')+action('tidyOne','Redresser','wire'))
  $('tidyOne').onclick=()=>tidyWires([w])
  $('modify').onclick=()=>wirePanel(wires.indexOf(w))
  return
 }
 el.insertAdjacentHTML('beforeend',b('morePart','Options du composant','layers','','extra'))
 $('morePart').onclick=()=>{
  panel(partLabel(p),action('showPinout','Voir le brochage','chip','primary')+pair(action('pinLock',p.locked?'Déverrouiller':'Verrouiller'),action('labelPiece','Annoter','pen'))+
   pair(action('duplicate','Dupliquer','layers'),action('inspect','Diagnostic','check'))+
   (p.type==='led'?action('partFlip','Inverser les pattes','rotate'):'')+
   pair(action('partMove','Déplacer par clic','hand'),action('partAlone','Isoler ses fils','layers'))+
   (action('modelInfo','Modèle · révision '+modelRevision(p.type),'book'))+
   (isBoard(p)?action('swap','Remplacer la carte','chip','primary')+action('secondary','Programmes des cartes','code'):'')+moduleSettings(p))
  $('showPinout').onclick=()=>pinGuide(p)
  $('pinLock').onclick=()=>{remember();p.locked=!p.locked;closePanel();changed()}
  $('labelPiece').onclick=()=>annotationPanel(p)
  $('duplicate').onclick=groupPanel
  $('inspect').onclick=checkPanel
  if($('partFlip'))$('partFlip').onclick=()=>{closePanel();remember();flipLed(p);changed()}
  $('partMove').onclick=()=>{closePanel();moveByClick(p)}
  $('partAlone').onclick=()=>{closePanel();isolatePart(p.id)}
  if($('modelInfo'))$('modelInfo').onclick=()=>modelPanel(p.type)
  if(isBoard(p)){
   $('swap').onclick=()=>boardBrowser(p.type,p.id)
   $('secondary').onclick=multiPanel
  }
  bindModuleSettings(p)
 }
 for(const id of ['remove','moveTo','rotate'])$(id).disabled=!!p.locked
}
function reportPanel(){
 const bom={}
 for(const p of parts){
  const key=catalog[p.type].name+(p.type==='res'?' '+p.value+' Ω':'')
  ;(bom[key]??=[]).push(tag(p))
 }
 const table=rows=>'<table>'+rows.map(r=>'<tr>'+r.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</table>'
 panel('Fiche de montage',pair(action('print','Imprimer','book'),action('vectorFile','Schéma SVG','schema'))+
  '<h3>'+esc(val('title'))+'</h3>'+schemaSVG()+
  '<h3>Composants</h3>'+table(Object.entries(bom).map(([k,v])=>[k,v.length,v.join(', ')]))+
  '<h3>Étapes de câblage</h3>'+table(wires.map((w,i)=>[i+1,pinLabel(w[0]),pinLabel(w[1]),w[4]||''])),true)
 $('print').onclick=()=>window.print();$('vectorFile').onclick=exportSchema
}
const schemaSVG=()=>planSVG(sheet)
function exportSchema(){download(new Blob([schemaSVG()],{type:'image/svg+xml'}),'svg')}
