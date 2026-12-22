// Sélection de groupe : rectangle, Maj, déplacement et suppression en bloc.
// Les pièces sont repérées par identifiant, les fils par référence au tableau.
let multiWires=new Set()
const groupSize=()=>multi.size+multiWires.size
function clearGroup(){multi.clear();multiWires.clear()}
function pruneGroup(){
 for(const id of multi)if(!part(id))multi.delete(id)
 for(const w of multiWires)if(!wires.includes(w))multiWires.delete(w)
}
const wireEnds=w=>w.slice(0,2).map(ref=>ref.split(':')[0])
// Un fil interne relie deux pièces du groupe et se déplace avec lui.
function groupOrigin(ids){
 return {parts:new Map([...ids].map(id=>[id,[part(id).x,part(id).y]])),
  wires:new Map(wires.filter(w=>wireEnds(w).every(id=>ids.has(id))).map(w=>[w,w[3].map(pt=>[...pt])]))}
}
function moveGroup(origin,dx,dy){
 for(const [id,[x,y]] of origin.parts){const p=part(id);p.x=x+dx;p.y=y+dy}
 for(const [w,via] of origin.wires)w[3]=via.map(([x,y])=>[x+dx,y+dy])
}
function deleteGroup(ids,chosen){
 const before=[parts.length,wires.length]
 parts=parts.filter(p=>!ids.has(p.id))
 wires=wires.filter(w=>!chosen.has(w)&&!wireEnds(w).some(id=>ids.has(id)))
 return [before[0]-parts.length,before[1]-wires.length]
}
// box et rect : [gauche, haut, droite, bas]. Les fils sont des suites de points.
function segmentInBox([x0,y0],[x1,y1],box){
 let t0=0,t1=1
 const dx=x1-x0,dy=y1-y0
 for(const [p,q] of [[-dx,x0-box[0]],[dx,box[2]-x0],[-dy,y0-box[1]],[dy,box[3]-y0]]){
  if(p===0){if(q<0)return false;continue}
  const r=q/p
  if(p<0){if(r>t1)return false;if(r>t0)t0=r}
  else{if(r<t0)return false;if(r<t1)t1=r}
 }
 return true
}
function boxHits(box,items,inclusion){
 const inside=([x,y])=>x>=box[0]&&x<=box[2]&&y>=box[1]&&y<=box[3]
 return items.filter(it=>{
  if(it.rect){
   const [a,b,c,d]=it.rect
   return inclusion?a>=box[0]&&b>=box[1]&&c<=box[2]&&d<=box[3]:a<=box[2]&&c>=box[0]&&b<=box[3]&&d>=box[1]
  }
  if(!it.points.length)return false
  if(inclusion)return it.points.every(inside)
  return it.points.length===1?inside(it.points[0]):it.points.slice(1).some((pt,i)=>segmentInBox(it.points[i],pt,box))
 }).map(it=>it.item)
}
// Partie liée au canevas.
function selectionTargets(){
 const devices=[...stage.querySelectorAll('#world > .device')].map(el=>{
  const r=el.getBoundingClientRect()
  return {item:el.dataset.id,rect:[r.left,r.top,r.right,r.bottom]}
 })
 const lines=[...stage.querySelectorAll('#wires [data-wire]')].filter(g=>g.style.display!=='none').map(g=>{
  const el=g.querySelector('path'),m=el.getScreenCTM(),len=el.getTotalLength()
  const n=Math.max(2,Math.min(160,Math.ceil(len*m.a/6)))
  const points=Array.from({length:n+1},(_,i)=>{const pt=el.getPointAtLength(len*i/n).matrixTransform(m);return [pt.x,pt.y]})
  return {item:wires[+g.dataset.wire],points}
 })
 return {devices,lines}
}
const inclusionMode=()=>prefs.selectBy!=='contact'
function startMarquee(e){
 drag={box:true,start:[e.clientX,e.clientY],add:e.shiftKey,targets:selectionTargets()}
 $('canvas').insertAdjacentHTML('beforeend','<div id="marquee" aria-hidden="true"><span></span></div>')
 $('marquee').classList.toggle('touch',!inclusionMode())
 $('marquee').hidden=true
}
function marqueeHits(e){
 const [x0,y0]=drag.start,box=[Math.min(x0,e.clientX),Math.min(y0,e.clientY),Math.max(x0,e.clientX),Math.max(y0,e.clientY)]
 const inclusion=inclusionMode()
 return {box,ids:boxHits(box,drag.targets.devices,inclusion),lines:boxHits(box,drag.targets.lines,inclusion)}
}
function moveMarquee(e){
 if(!drag.moved&&Math.hypot(e.clientX-drag.start[0],e.clientY-drag.start[1])<5)return
 drag.moved=true
 const {box,ids,lines}=marqueeHits(e),frame=$('canvas').getBoundingClientRect(),el=$('marquee')
 el.hidden=false
 Object.assign(el.style,{left:box[0]-frame.left+'px',top:box[1]-frame.top+'px',width:box[2]-box[0]+'px',height:box[3]-box[1]+'px'})
 const chosen=new Set([...ids,...(drag.add?multi:[])]),chosenWires=new Set([...lines,...(drag.add?multiWires:[])])
 const n=chosen.size+chosenWires.size
 el.firstChild.textContent=(inclusionMode()?'Inclusion':'Recouvrement')+' · '+n+' élément'+(n>1?'s':'')
 // Surlignage avant le relâchement.
 for(const g of stage.querySelectorAll('#world > .device'))g.classList.toggle('marked',chosen.has(g.dataset.id))
 for(const g of stage.querySelectorAll('#wires [data-wire]'))g.classList.toggle('marked',chosenWires.has(wires[+g.dataset.wire]))
}
function endMarquee(e){
 $('marquee')?.remove()
 if(!drag.moved){
  if(!drag.add){clearGroup();selected=''}
  render();return
 }
 const {ids,lines}=marqueeHits(e)
 if(!drag.add)clearGroup()
 ids.forEach(id=>multi.add(id));lines.forEach(w=>multiWires.add(w))
 settleGroup()
}
// Un seul élément retenu redevient une sélection simple, avec ses réglages.
function settleGroup(){
 pruneGroup()
 if(groupSize()===1)selected=multi.size?[...multi][0]:'w'+wires.indexOf([...multiWires][0])
 else selected=''
 render()
}
// Maj + clic ajoute ou retire une pièce (id) ou un fil (tableau du fil).
function toggleMember(item){
 if(!groupSize()&&selected){
  if(part(selected))multi.add(selected)
  else if(wires[+selected.slice(1)])multiWires.add(wires[+selected.slice(1)])
 }
 const set=Array.isArray(item)?multiWires:multi
 set.has(item)?set.delete(item):set.add(item)
 settleGroup()
}
function startGroupDrag(e,p){
 const ids=new Set(multi)
 if(parts.some(q=>ids.has(q.id)&&q.locked)){toast('Une pièce sélectionnée est verrouillée. Déverrouille-la pour déplacer le groupe.');return false}
 drag={group:true,lead:p.id,at:point(e),origin:groupOrigin(ids),before:snapshot()}
 return true
}
function moveGroupDrag(e){
 const [x,y]=point(e)
 if(!drag.moved&&Math.hypot(x-drag.at[0],y-drag.at[1])<4)return
 drag.moved=true
 const step=n=>snap?Math.round(n/16)*16:n
 moveGroup(drag.origin,step(x-drag.at[0]),step(y-drag.at[1]))
 for(const id of drag.origin.parts.keys()){
  const p=part(id),el=stage.querySelector('#world > [data-id="'+id+'"]'),t=`translate(${p.x} ${p.y}) rotate(${p.rot||0})`
  el?.setAttribute('transform',t)
  $('contacts').children[parts.indexOf(p)]?.setAttribute('transform',t)
 }
 followCables(new Set(drag.origin.parts.keys()))
}
function endGroupDrag(){
 if(drag.moved){remember(drag.before);if(typeof exoMoved==='function')exoMoved(drag.origin.parts.size);changed();return}
 // Un clic sans glisser isole la pièce visée.
 clearGroup();selected=drag.lead;render()
}
function groupProperties(){
 if(rotation)return rotationBar()
 const n=multi.size,w=multiWires.size
 $('props').hidden=false
 $('props').innerHTML='<b>'+[n?n+' composant'+(n>1?'s':''):'',w?w+' fil'+(w>1?'s':''):''].filter(Boolean).join(' · ')+'</b>'+
  (list=>list.some(p=>p.type==='res'||p.type==='led')?b('groupValues','Valeur commune pour les résistances et les LED','pen'):'')([...multi].map(part).filter(Boolean))+
  b('groupAlign','Aligner et répartir','grid')+b('groupTurn','Tourner le groupe, avec aperçu','rotate')+
  b('groupTools','Déplacer ou dupliquer avec un décalage précis','layers')+b('groupRemove','Supprimer la sélection (Suppr)','trash')+b('groupClear','Tout désélectionner (Échap)','close')
 $('groupAlign').onclick=alignPanel
 if($('groupValues'))$('groupValues').onclick=commonPanel
 $('groupTurn').onclick=startRotation
 $('groupTools').onclick=groupPanel
 $('groupRemove').onclick=removeGroup
 $('groupClear').onclick=()=>{clearGroup();selected='';render()}
}
function removeGroup(){
 const ids=new Set(multi)
 if(parts.some(p=>ids.has(p.id)&&p.locked))return toast('Une pièce sélectionnée est verrouillée. Déverrouille-la avant de la retirer.')
 remember()
 const [n,w]=deleteGroup(ids,new Set(multiWires))
 clearGroup();selected=''
 changed()
 toast(n+' composant'+(n>1?'s':'')+' et '+w+' fil'+(w>1?'s':'')+' retirés · Ctrl ou Cmd + Z pour annuler')
}
function selectByButton(){
 const contact=!inclusionMode()
 $('selectBy').innerHTML=icon(contact?'touch':'enclose')
 $('selectBy').title=contact?'Rectangle de sélection · recouvrement. Il suffit de toucher un élément.':'Rectangle de sélection · inclusion. L’élément doit être entouré.'
 $('selectBy').setAttribute('aria-label',$('selectBy').title)
}
function installSelection(){
 $('tools').insertAdjacentHTML('beforeend',b('selectBy','','enclose'))
 selectByButton()
 $('selectBy').onclick=()=>{
  // Au doigt, le bouton arme le rectangle : sans lui, un doigt sur le vide fait défiler le montage.
  if(matchMedia('(pointer:coarse)').matches){armBox(!touchBox);return}
  prefs.selectBy=inclusionMode()?'contact':'inclusion'
  persist('ocs-prefs',prefs);selectByButton()
  toast(inclusionMode()?'Inclusion : le rectangle doit entourer chaque élément.':'Recouvrement : le rectangle doit toucher chaque élément.')
 }
}

// ── Manipulations de groupe (points 18 à 20) ─────────────────────────
// Calculs sans interface : contour, alignement, répartition, rotation, déplacement.
// Contour d'une pièce : [gauche, haut, droite, bas], rotation comprise.
function partBox(p){
 const c=partBounds(p),xs=c.map(a=>a[0]),ys=c.map(a=>a[1])
 return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
}
function groupBounds(ids){
 const boxes=[...ids].map(part).filter(Boolean).map(partBox)
 if(!boxes.length)return null
 return [Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))]
}
// Déplace chaque pièce de son propre décalage. Un fil interne suit si ses deux bouts
// bougent ensemble ; les connexions ne changent jamais.
function shiftParts(moves){
 for(const [id,[dx,dy]] of moves){const p=part(id);p.x=Math.round(p.x+dx);p.y=Math.round(p.y+dy)}
 for(const w of wires){
  const [a,b]=wireEnds(w).map(id=>moves.get(id))
  if(a&&b&&a[0]===b[0]&&a[1]===b[1]&&(a[0]||a[1]))w[3]=w[3].map(([x,y])=>[x+a[0],y+a[1]])
 }
 return [...moves.values()].filter(([dx,dy])=>dx||dy).length
}
// how : left, centerX, right, top, centerY, bottom. Rend le nombre de pièces déplacées.
function alignGroup(ids,how){
 const all=groupBounds(ids),moves=new Map()
 if(!all)return 0
 for(const id of ids){
  const p=part(id);if(!p)continue
  const [l,t,r,b]=partBox(p)
  const dx={left:all[0]-l,right:all[2]-r,centerX:(all[0]+all[2])/2-(l+r)/2}[how]||0
  const dy={top:all[1]-t,bottom:all[3]-b,centerY:(all[1]+all[3])/2-(t+b)/2}[how]||0
  moves.set(id,[Math.round(dx),Math.round(dy)])
 }
 return shiftParts(moves)
}
// Espaces égaux entre les pièces, les deux pièces extrêmes restant en place.
function distributeGroup(ids,axis){
 const list=[...ids].map(part).filter(Boolean).map(p=>({p,box:partBox(p)}))
 if(list.length<3)return 0
 const lo=axis==='x'?0:1,hi=lo+2
 list.sort((a,b)=>a.box[lo]-b.box[lo])
 const span=list.at(-1).box[hi]-list[0].box[lo],sizes=list.reduce((s,it)=>s+it.box[hi]-it.box[lo],0)
 const gap=(span-sizes)/(list.length-1),moves=new Map()
 let at=list[0].box[lo]
 for(const it of list){
  const d=Math.round(at-it.box[lo])
  moves.set(it.p.id,axis==='x'?[d,0]:[0,d])
  at+=it.box[hi]-it.box[lo]+gap
 }
 return shiftParts(moves)
}
// Rotation par quarts de tour autour du centre du groupe (1 : sens horaire, -1, 2).
function rotateGroup(ids,quarter){
 const all=groupBounds(ids)
 if(!all)return
 const gx=(all[0]+all[2])/2,gy=(all[1]+all[3])/2,turn=((quarter%4)+4)%4
 const spin=([x,y])=>{let u=x-gx,v=y-gy;for(let k=0;k<turn;k++)[u,v]=[-v,u];return [gx+u,gy+v]}
 for(const id of ids){
  const p=part(id);if(!p)continue
  const [x,y,w,h]=catalog[p.type].box.split(' ').map(Number)
  const target=spin(position(p,x+w/2,y+h/2))
  p.rot=(((p.rot||0)+90*turn)%360+360)%360
  const now=position(p,x+w/2,y+h/2)
  p.x=Math.round(p.x+target[0]-now[0]);p.y=Math.round(p.y+target[1]-now[1])
 }
 for(const w of wires)if(wireEnds(w).every(id=>ids.has(id)))w[3]=w[3].map(pt=>spin(pt).map(Math.round))
}
// Pièces visées par le clavier : le groupe, ou la pièce seule.
function moveTargets(){
 if(multi.size)return new Set(multi)
 return part(selected)?new Set([selected]):new Set()
}

// ── Interface ──────────────────────────────────────────────────────────
let nudging=null
// Flèches : un pas de grille, Maj : quatre pas, Alt : une unité. Une suite d'appuis
// rapprochés ne compte que pour une annulation, et le déplacement total s'affiche.
function nudgeSelection(key,shift,alt){
 const ids=moveTargets()
 if(!ids.size)return false
 if([...ids].some(id=>part(id).locked)){toast('Une pièce sélectionnée est verrouillée. Déverrouille-la pour la déplacer.');return true}
 const step=alt?1:(snap?16:4)*(shift?4:1)
 const [dx,dy]={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[key]
 const sign=[...ids].sort().join(' ')
 if(!nudging||nudging.sign!==sign||Date.now()-nudging.at>1500||previous.at(-1)!==nudging.mark){
  remember();nudging={sign,total:[0,0],mark:previous.at(-1)}
 }
 moveGroup(groupOrigin(ids),dx,dy)
 if(typeof exoMoved==='function')exoMoved(ids.size)
 nudging.total[0]+=dx;nudging.total[1]+=dy;nudging.at=Date.now()
 changed()
 const f=n=>(n>0?'+':n<0?'−':'')+Math.abs(n)
 toast('Déplacement total · x '+f(nudging.total[0])+' · y '+f(nudging.total[1])+' · Ctrl ou Cmd + Z pour revenir')
 return true
}
function alignPanel(){
 const ids=moveTargets()
 const row=(title,items)=>'<h3>'+esc(title)+'</h3><div class="alignRow">'+items.map(([id,label])=>action(id,label)).join('')+'</div>'
 panel('Aligner et répartir',note('Les pièces bougent, les fils restent branchés.')+
  row('Aligner',[['alignLeft','À gauche'],['alignCenterX','Au centre'],['alignRight','À droite'],['alignTop','En haut'],['alignCenterY','Au milieu'],['alignBottom','En bas']])+
  row('Répartir les espaces',[['spreadX','Horizontalement'],['spreadY','Verticalement']]))
 const run=(fn,done)=>{
  if(ids.size<2)return notice('Sélectionne au moins deux pièces.')
  if([...ids].some(id=>part(id).locked))return notice('Une pièce sélectionnée est verrouillée.')
  const before=snapshot(),n=fn()
  if(!n)return notice(done)
  remember(before);changed();closePanel()
  toast(n+' pièce'+(n>1?'s':'')+' déplacée'+(n>1?'s':'')+' · Ctrl ou Cmd + Z pour annuler')
 }
 for(const [id,how] of [['alignLeft','left'],['alignCenterX','centerX'],['alignRight','right'],['alignTop','top'],['alignCenterY','centerY'],['alignBottom','bottom']])
  $(id).onclick=()=>run(()=>alignGroup(ids,how),'Les pièces sont déjà alignées.')
 for(const [id,axis] of [['spreadX','x'],['spreadY','y']])
  $(id).onclick=()=>ids.size<3?notice('Il faut au moins trois pièces pour répartir.'):run(()=>distributeGroup(ids,axis),'Les espaces sont déjà égaux.')
}
// Rotation avec aperçu : le montage tourne pour de vrai, puis Appliquer garde, Annuler rétablit.
let rotation=null
function startRotation(){
 const ids=moveTargets()
 if(!ids.size)return
 if([...ids].some(id=>part(id).locked))return toast('Une pièce sélectionnée est verrouillée.')
 rotation={ids,quarter:1,before:snapshot(),wireIndex:[...multiWires].map(w=>wires.indexOf(w))}
 showRotation()
}
function restoreRotationBase(){
 ;({parts,wires}=JSON.parse(rotation.before))
 multiWires=new Set(rotation.wireIndex.map(i=>wires[i]).filter(Boolean))
}
function showRotation(){
 restoreRotationBase()
 rotateGroup(rotation.ids,rotation.quarter)
 render()
}
function rotationBar(){
 const label={1:'90° à droite',2:'180°',3:'90° à gauche'}[((rotation.quarter%4)+4)%4]||'aucune'
 $('props').hidden=false
 $('props').innerHTML='<b>Aperçu · '+label+'</b>'+b('turnLeft','Tourner de 90° à gauche','rotate')+b('turnRight','Tourner de 90° à droite','rotate','','mirror')+
  action('turnApply','Appliquer','','primary')+action('turnCancel','Annuler')
 $('turnLeft').onclick=()=>{rotation.quarter--;showRotation()}
 $('turnRight').onclick=()=>{rotation.quarter++;showRotation()}
 $('turnApply').onclick=()=>{const before=rotation.before;rotation=null;remember(before);straightenTurned(multi);changed()}
 $('turnCancel').onclick=cancelRotation
}
function cancelRotation(){
 if(!rotation)return
 restoreRotationBase();rotation=null;render()
}
