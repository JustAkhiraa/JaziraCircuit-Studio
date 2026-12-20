// Lecture du circuit (points 21 à 30) : contacts de la plaque, rails coupés, loupe des bornes,
// jonctions, isolement d'une pièce, longueur des fils, continuité, valeurs communes,
// comparaison à un schéma de référence, fils superposés.

// ── Calculs sans interface ─────────────────────────────────────────────
const breadboardTypes=['half','full','miniBB']
const wireNames=['Rouge','Noir','Vert','Bleu','Orange','Violet','Rose','Turquoise','Gris']
// Réseaux conducteurs hors tension : boutons relâchés, relais dans leur état.
// Un fil à mauvais contact reste un chemin conducteur pour l'ohmmètre.
function conductiveNets(){
 const io=network(new Set()),nets=new Map(),link=new Map(),config=typeof lab==='undefined'?{}:lab
 const top=k=>{k=io.root(k);while(link.has(k))k=link.get(k);return k}
 for(const w of wires)if(contactOhm(w,config)){const a=top(w[0]),b=top(w[1]);if(a!==b)link.set(a,b)}
 for(const p of parts)for(const pin of layoutPins(p)||[]){
  const k=p.id+':'+pin.id,r=top(k)
  if(!nets.has(r))nets.set(r,[])
  nets.get(r).push(k)
 }
 return {root:top,nets}
}
// Deux bornes partagent-elles un chemin conducteur ? Rend aussi la taille du réseau.
function continuity(a,b){
 const {root,nets}=conductiveNets(),same=root(a)===root(b)
 return {same,members:same?(nets.get(root(a))||[a]).length:0,wires:same?wires.filter(w=>root(w[0])===root(a)).length:0}
}
// Bornes reliées à une borne donnée (les trous d'une rangée, un rail, ce qu'un fil prolonge).
function peersOf(key){
 const {root,nets}=conductiveNets()
 return nets.get(root(key))||[key]
}
// Les quatre cavaliers qui relient les deux moitiés des rails d'une plaque de 830 points.
const railJumpers=p=>['+','-','P','N'].map(r=>[p.id+':'+r+'24',p.id+':'+r+'25'])

// Jonction : un point où deux fils qui se croisent se touchent vraiment.
catalog.jonction={name:'Jonction',box:'-9 -9 18 18'}
pins.jonction=[{x:0,y:0,id:'J',name:'Jonction'}]
const junctionId=()=>'J'+(1+Math.max(0,...parts.filter(p=>p.type==='jonction').map(p=>+p.id.slice(1)||0)))
function addJunction(i,j,[x,y]){
 const a=wires[i],b=wires[j],id=junctionId()
 parts.push({type:'jonction',id,x:Math.round(x),y:Math.round(y),joined:[a,b].map(w=>JSON.parse(JSON.stringify(w)))})
 wires=wires.filter((w,k)=>k!==i&&k!==j)
 for(const w of [a,b])wires.push([w[0],id+':J',w[2],[],w[4]||''],[id+':J',w[1],w[2],[],w[4]||''])
 return id
}
// Retirer une jonction rend les deux fils d'origine : ils se croisent de nouveau sans contact.
function removeJunction(id){
 const p=part(id)
 if(!p||p.type!=='jonction')return false
 wires=wires.filter(w=>!w.slice(0,2).some(r=>r.split(':')[0]===id))
 for(const w of p.joined||[])wires.push(w)
 parts=parts.filter(q=>q!==p)
 return true
}
// Points où deux tracés (suites de points) se croisent.
function crossings(a,b){
 const out=[]
 for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++){
  const [p,q]=[a[i-1],a[i]],[r,s]=[b[j-1],b[j]]
  const d=(q[0]-p[0])*(s[1]-r[1])-(q[1]-p[1])*(s[0]-r[0])
  if(!d)continue
  const t=((r[0]-p[0])*(s[1]-r[1])-(r[1]-p[1])*(s[0]-r[0]))/d,u=((r[0]-p[0])*(q[1]-p[1])-(r[1]-p[1])*(q[0]-p[0]))/d
  if(t>0&&t<1&&u>0&&u<1)out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])
 }
 return out
}
// Tracé d'un fil en coordonnées du montage : celui du rendu, ou la ligne directe à défaut.
function wireTrace(w){
 try{if(typeof wirePoints==='function'&&typeof wireScene==='function')return wirePoints(w,wireScene())}catch(e){}
 return [endpoint(w[0]),...(w[3]||[]),endpoint(w[1])]
}
// Longueur à couper, en millimètres : le tracé (16 unités = 2,54 mm), plus 5 mm à chaque bout.
function wireLength(w){
 const pts=wireTrace(w)
 let d=0
 for(let i=1;i<pts.length;i++)d+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])
 return Math.ceil((d*2.54/16+10)/5)*5
}
// Liaisons entre bornes de composants, sans les trous de plaque ni les jonctions.
function componentPairs(){
 const {nets}=conductiveNets(),pairs=new Set()
 for(const keys of nets.values()){
  const comp=keys.filter(k=>{const p=part(k.split(':')[0]);return p&&!breadboardTypes.includes(p.type)&&p.type!=='jonction'}).sort()
  for(let i=0;i<comp.length;i++)for(let j=i+1;j<comp.length;j++)pairs.add(comp[i]+' ↔ '+comp[j])
 }
 return [...pairs].sort()
}
function compareToReference(ref,current=componentPairs()){
 const a=new Set(ref),b=new Set(current)
 return {missing:ref.filter(x=>!b.has(x)),extra:current.filter(x=>!a.has(x))}
}
// Même valeur pour toutes les résistances, même couleur pour toutes les LED d'un groupe.
function applyCommon(ids,{value,color}){
 let n=0
 for(const id of ids){
  const p=part(id)
  if(p?.type==='res'&&value>0&&p.value!==value){p.value=value;n++}
  if(p?.type==='led'&&color&&p.color!==color){p.color=color;n++}
 }
 return n
}

// ── Interface ──────────────────────────────────────────────────────────
let isolated='',probe=null,junctionPick=false,jumperPreview=null
const pinEl=key=>stage.querySelector('.pin[data-key="'+CSS.escape(key)+'"]')
function flashNet(keys,ms=2600){
 const set=new Set(keys)
 for(const el of stage.querySelectorAll('.pin.netShown'))el.classList.remove('netShown')
 for(const el of stage.querySelectorAll('.pin'))if(set.has(el.dataset.key))el.classList.add('netShown')
 clearTimeout(flashNet.timer)
 flashNet.timer=setTimeout(()=>stage.querySelectorAll('.pin.netShown').forEach(el=>el.classList.remove('netShown')),ms)
}
// 21. Survol d'un trou de plaque : tous les trous qui lui sont vraiment reliés s'allument.
let lastHole=''
function installCircuitRead(){
stage.addEventListener('pointerover',e=>{
 const pin=e.target.closest?.('.pin')
 if(!pin||drawing||probe){lastHole='';return}
 const owner=part(pin.dataset.key.split(':')[0])
 if(!owner||!breadboardTypes.includes(owner.type)||pin.dataset.key===lastHole)return
 lastHole=pin.dataset.key
 try{flashNet(peersOf(lastHole),1800)}catch(err){}
})
// 23. Pose d'un fil au zoom éloigné : une loupe montre les bornes autour du pointeur.
stage.addEventListener('pointermove',e=>{
 const lens=$('pinZoom')
 if(!drawing||scale>=.9){if(lens&&!prefs.zoom6)lens.remove();return}
 let el=lens
 if(!el){
  el=document.createElementNS(stage.namespaceURI,'svg');el.id='pinZoom'
  el.style='background:#f8fafc;pointer-events:none;position:fixed;z-index:90;width:145px;height:145px;border:3px solid #7356ca;border-radius:50%;box-shadow:0 6px 15px #16172642'
  el.innerHTML='<use href="#world"/>'
  document.body.append(el)
 }
 const r=stage.getBoundingClientRect(),touch=e.pointerType==='touch'
 el.style.left=Math.min(innerWidth-155,Math.max(6,e.clientX+(touch?-72:18)))+'px'
 el.style.top=Math.max(6,e.clientY-(touch?190:155))+'px'
 el.setAttribute('viewBox',[e.clientX-r.left-25,e.clientY-r.top-25,50,50].join(' '))
})
stage.addEventListener('pointerup',()=>{if(!drawing&&!prefs.zoom6)$('pinZoom')?.remove()})
// 27, 24, 30 : prises avant le canevas (capture), pour la continuité, les jonctions et les fils superposés.
stage.addEventListener('pointerdown',e=>{
 $('wirePick')?.remove()
 if(probe){
  e.stopPropagation();e.preventDefault()
  // Au doigt, la loupe de choix départage deux bornes voisines (point 96).
  if(typeof touchPin==='function')return touchPin(e,key=>key?probeTap(key):toast('Touche une borne, ou Échap pour arrêter.'))
  const pin=e.target.closest('.pin')
  if(!pin)return toast('Touche une borne, ou Échap pour arrêter.')
  probeTap(pin.dataset.key)
  return
 }
 function probeTap(key){
  if(!probe)return
  const pin=pinEl(key)
  probe.push(key);pin?.classList.add('probed')
  if(probe.length<2)return toast('Première borne : '+pinLabel(probe[0])+'. Touche la seconde.')
  const [a,b]=probe,r=continuity(a,b)
  probe=null;stage.querySelectorAll('.probed').forEach(el=>el.classList.remove('probed'))
  flashNet(r.same?peersOf(a):[a,b],4000)
  toast(r.same?'Continuité : oui. '+pinLabel(a)+' et '+pinLabel(b)+' sont reliées, réseau de '+r.members+' bornes et '+r.wires+' fil'+(r.wires>1?'s':'')+'.'
   :'Continuité : non. Aucun chemin conducteur entre '+pinLabel(a)+' et '+pinLabel(b)+' (hors tension).')
  return
 }
 if(junctionPick){
  e.stopPropagation();e.preventDefault()
  junctionPick=false
  const at=point(e),near=nearWires(e.clientX,e.clientY,10)
  if(near.length<2)return toast('Aucun croisement de deux fils ici. Relance « Ajouter une jonction » et touche le croisement.')
  const [i,j]=near,spots=crossings(wireTrace(wires[i]),wireTrace(wires[j]))
  if(!spots.length)return toast('Ces deux fils se touchent sans se croiser : rien à joindre.')
  spots.sort((m,n)=>Math.hypot(m[0]-at[0],m[1]-at[1])-Math.hypot(n[0]-at[0],n[1]-at[1]))
  const before=conductiveNets().nets.size
  remember()
  const id=addJunction(i,j,spots[0])
  changed()
  const after=conductiveNets().nets.size
  requestAnimationFrame(()=>flashNet(peersOf(id+':J'),4000))
  toast('Jonction ajoutée : les deux fils forment un seul réseau ('+before+' réseaux avant, '+after+' après).')
  return
 }
 const wire=e.target.closest('[data-wire]')
 if(!wire||e.shiftKey||drawing||e.button===2||schematic)return
 const near=nearWires(e.clientX,e.clientY,8)
 if(near.length<2)return
 e.stopPropagation();e.preventDefault()
 wireChooser(near,e.clientX,e.clientY)
},true)
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return
 if(probe){probe=null;stage.querySelectorAll('.probed').forEach(el=>el.classList.remove('probed'));toast('Continuité arrêtée.')}
 junctionPick=false;$('wirePick')?.remove()
 if(jumperPreview){jumperPreview=null;render()}
 if(isolated){isolated='';render()}
},true)
}
// Fils dont le tracé passe à moins de tol pixels du point (coordonnées de l'écran).
function nearWires(x,y,tol){
 const out=[]
 for(const g of stage.querySelectorAll('#wires [data-wire]')){
  if(g.style.display==='none')continue
  const el=g.querySelector('path');if(!el)continue
  const box=el.getBoundingClientRect()
  if(x<box.left-tol||x>box.right+tol||y<box.top-tol||y>box.bottom+tol)continue
  const m=el.getScreenCTM(),len=el.getTotalLength(),n=Math.max(4,Math.ceil(len*m.a/4))
  for(let k=0;k<=n;k++){
   const pt=el.getPointAtLength(len*k/n).matrixTransform(m)
   if(Math.hypot(pt.x-x,pt.y-y)<=tol){out.push(+g.dataset.wire);break}
  }
 }
 return out
}
// 30. Plusieurs fils sous le doigt : une liste pour choisir le bon.
function wireChooser(list,x,y){
 const box=document.createElement('div')
 box.id='wirePick';box.setAttribute('role','menu')
 box.innerHTML='<b>'+list.length+' fils à cet endroit</b>'+list.map(i=>{
  const w=wires[i]
  return '<button role="menuitem" data-pick="'+i+'"><i style="background:'+palette[w[2]]+'"></i>'+esc((wireNames[w[2]]||'Fil')+' · '+pinLabel(w[0])+' → '+pinLabel(w[1]))+'</button>'
 }).join('')
 document.body.append(box)
 box.style.left=Math.min(innerWidth-box.offsetWidth-8,x+10)+'px'
 box.style.top=Math.min(innerHeight-box.offsetHeight-8,y+10)+'px'
 box.onclick=ev=>{
  const b=ev.target.closest('[data-pick]');if(!b)return
  clearGroup();selected='w'+b.dataset.pick;box.remove();render()
 }
 box.querySelector('button')?.focus()
}
// 25. Isoler les fils d'une pièce ; un bouton réaffiche tout le circuit.
function isolatePart(id){isolated=id;render()}
function readDecorate(){
 $('showAll')?.remove()
 if(!isolated)return
 if(!part(isolated)){isolated='';return}
 const {root}=conductiveNets(),roots=new Set(layoutPins(part(isolated)).map(pin=>root(isolated+':'+pin.id)))
 wires.forEach((w,i)=>stage.querySelector('#wires [data-wire="'+i+'"]')?.classList.toggle('dimmed',!roots.has(root(w[0]))))
 for(const g of stage.querySelectorAll('#world > .device')){
  const p=part(g.dataset.id)
  g.classList.toggle('dimmed',!!p&&p.id!==isolated&&!layoutPins(p).some(pin=>roots.has(root(p.id+':'+pin.id))))
 }
 $('canvas').insertAdjacentHTML('beforeend','<button id="showAll" class="float">'+icon('layers')+'Circuit entier</button>')
 $('showAll').onclick=()=>{isolated='';render()}
}
if(typeof decorate==='function'){const baseDecorate=decorate;decorate=function(){baseDecorate();readDecorate()}}
// Réglages ajoutés à la barre d'une pièce : isolement, rails coupés, jonction.
function readProperties(p){
 if(!p)return
 const add=html=>$('props').querySelector('#remove').insertAdjacentHTML('beforebegin',html)
 add(b('isolate','Isoler les fils de cette pièce','layers'))
 $('isolate').onclick=()=>isolatePart(p.id)
 if(p.type==='full'){
  add(`<label class="tick" title="Rails d'alimentation coupés au milieu"><input id="splitRails" type="checkbox" ${p.splitRails?'checked':''}>Rails coupés</label>`)
  $('splitRails').onchange=()=>{remember();p.splitRails=$('splitRails').checked;changed();toast(p.splitRails?'Rails coupés : chaque moitié forme son propre réseau. Survole un trou de rail pour le voir.':'Rails continus sur toute la longueur.')}
  if(p.splitRails){add(b('joinRails','Relier les deux moitiés des rails','wire','Relier'));$('joinRails').onclick=()=>previewJumpers(p)}
 }
 if(p.type==='jonction'){
  add(b('dropJunction','Retirer la jonction : les fils se croisent sans contact','close','Sans contact'))
  $('dropJunction').onclick=()=>{
   const keys=peersOf(p.id+':J');remember();removeJunction(p.id);selected='';changed()
   toast('Jonction retirée : les deux fils se croisent sans contact ('+keys.length+' bornes séparées en deux réseaux).')
  }
 }
}
// 22. Aperçu des cavaliers entre les deux moitiés des rails, puis Appliquer ou Annuler.
function previewJumpers(p){
 const missing=railJumpers(p).filter(([a,b])=>!continuity(a,b).same)
 if(!missing.length)return toast('Les deux moitiés des rails sont déjà reliées.')
 jumperPreview={p,missing}
 const lines=missing.map(([a,b])=>{const [x1,y1]=endpoint(a),[x2,y2]=endpoint(b);return `<path d="M${x1} ${y1-10}Q${(x1+x2)/2} ${y1-24} ${x2} ${y2-10}" stroke="#6845c2" stroke-width="3" stroke-dasharray="5 4" fill="none"/>`}).join('')
 $('world').insertAdjacentHTML('beforeend','<g id="jumperPreview" pointer-events="none">'+lines+'</g>')
 $('props').innerHTML='<b>Aperçu · '+missing.length+' cavalier'+(missing.length>1?'s':'')+' entre les deux moitiés</b>'+action('jumpApply','Appliquer','','primary')+action('jumpCancel','Annuler')
 $('jumpApply').onclick=()=>{
  remember()
  for(const [a,b] of missing)wires.push([a,b,wireColor(a),[],''])
  jumperPreview=null;changed()
  toast(missing.length+' cavalier'+(missing.length>1?'s':'')+' posé'+(missing.length>1?'s':'')+' : les rails sont continus.')
 }
 $('jumpCancel').onclick=()=>{jumperPreview=null;render()}
}
// 28. Valeur commune pour un groupe : résistances et LED.
function commonPanel(){
 const ids=new Set(multi),list=[...ids].map(part).filter(Boolean)
 const res=list.filter(p=>p.type==='res'),leds=list.filter(p=>p.type==='led')
 panel('Valeur commune',note(res.length+' résistance'+(res.length>1?'s':'')+' et '+leds.length+' LED dans la sélection.')+
  (res.length?input('commonValue','Résistance en ohms',res[0].value,'number','min="1" max="99000000"'):'')+
  (leds.length?'<label>Couleur des LED<input id="commonColor" type="color" value="'+esc(leds[0].color)+'"></label>':'')+
  action('commonApply','Appliquer à toute la sélection','','primary'))
 $('commonApply').onclick=()=>{
  const value=res.length?+val('commonValue'):0,color=leds.length?val('commonColor'):''
  if(res.length&&!(value>0))return notice('Indique une résistance positive, en ohms.')
  const before=snapshot(),n=applyCommon(ids,{value,color})
  if(!n)return notice('Toutes les pièces ont déjà cette valeur.')
  remember(before);changed();closePanel()
  toast(n+' pièce'+(n>1?'s':'')+' modifiée'+(n>1?'s':'')+' · Ctrl ou Cmd + Z pour annuler')
 }
}
// 26. Longueur des fils, par fil et par couleur.
function lengthPanel(){
 if(!wires.length)return toast('Aucun fil à mesurer.')
 const rows=wires.map((w,i)=>({i,w,mm:wireLength(w)})),byColor=new Map()
 for(const r of rows){const c=byColor.get(r.w[2])||{n:0,mm:0};c.n++;c.mm+=r.mm;byColor.set(r.w[2],c)}
 const cm=mm=>(mm/10).toFixed(1).replace('.',',')+' cm'
 panel('Longueur des fils',note('Estimation pour couper les fils : le tracé, plus 5 mm à chaque bout pour l\'insertion.')+
  '<table class="lengths"><thead><tr><th>Couleur</th><th>Fils</th><th>Total</th></tr></thead><tbody>'+
  [...byColor].map(([c,v])=>'<tr><td><i style="background:'+palette[c]+'"></i>'+esc(wireNames[c]||'Couleur '+(c+1))+'</td><td>'+v.n+'</td><td>'+cm(v.mm)+'</td></tr>').join('')+
  '</tbody></table><h3>Par fil</h3><table class="lengths"><tbody>'+
  rows.map(r=>'<tr><td><i style="background:'+palette[r.w[2]]+'"></i>'+esc(pinLabel(r.w[0])+' → '+pinLabel(r.w[1]))+'</td><td>'+cm(r.mm)+'</td></tr>').join('')+'</tbody></table>',true)
}
// 29. Schéma de référence : le garder, puis comparer le câblage à ce schéma.
// lab.reference est la référence de l'ADC : le schéma garde son propre nom.
function keepReference(){lab.schemaRef=componentPairs();return lab.schemaRef}
function referencePanel(){
 if(Array.isArray(lab.reference)){lab.schemaRef=lab.reference;delete lab.reference}
 let body=note('Le schéma de référence retient quelles bornes de composants sont reliées. La comparaison signale les liaisons manquantes et celles en trop.')+
  pair(action('refKeep','Garder le câblage actuel comme référence','save'),action('refCompare','Comparer au schéma de référence','schema'))+'<div id="refResult"></div>'
 panel('Comparer au schéma',body,true)
 $('refKeep').onclick=()=>{keepReference();save();notice('Référence gardée : '+lab.schemaRef.length+' liaisons.')}
 $('refCompare').onclick=()=>{
  if(!lab.schemaRef)return notice('Garde d\'abord une référence : un schéma juste, avant de câbler.')
  const {missing,extra}=compareToReference(lab.schemaRef),label=s=>s.split(' ↔ ').map(pinLabel).join(' ↔ ')
  const list=(title,items)=>'<h3>'+esc(title)+' · '+items.length+'</h3>'+(items.length?'<ul>'+items.slice(0,40).map(x=>'<li>'+esc(label(x))+'</li>').join('')+'</ul>':'')
  $('refResult').innerHTML=!missing.length&&!extra.length?'<p class="ok">Le câblage correspond au schéma de référence.</p>':list('Liaisons manquantes',missing)+list('Liaisons en trop',extra)
 }
}
register('Montage','Continuité entre deux bornes',()=>{closePanel();probe=[];toast('Continuité : touche la première borne.')},'wire','continuité testeur ohmmètre court-circuit hors tension')
register('Montage','Ajouter une jonction au croisement de deux fils',()=>{closePanel();junctionPick=true;toast('Touche le croisement des deux fils à relier.')},'wire','jonction croisement nœud')
register('Montage','Longueur des fils',()=>{closePanel();lengthPanel()},'wire','longueur couper fils montage réel')
register('Montage','Comparer au schéma de référence',referencePanel,'schema','schéma référence liaisons manquantes');
