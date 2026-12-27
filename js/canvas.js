const stage=$('stage')
let scale=1,zoom=1,dx=0,dy=0,grid=true,snap=true,selected='',drawing=null,drag=null,mode='select',space=false
const previous=[],next=[]
// Chaque état garde aussi la sélection : annuler une action de groupe rend le groupe sélectionné.
const snapshot=()=>JSON.stringify({parts,wires,contacts:lab.contacts||{},sel:{selected,multi:[...multi],wires:[...multiWires].map(w=>wires.indexOf(w))}})
function remember(before=snapshot()){
 previous.push(before)
 if(previous.length>80)previous.shift()
 next.length=0
}
function undo(from,to){
 if(!from.length)return
 placement=null
 if(rotation)cancelRotation()
 to.push(snapshot())
 const state=JSON.parse(from.pop())
 ;({parts,wires}=state)
 if(state.contacts)lab.contacts=state.contacts
 selected='';clearGroup()
 for(const id of state.sel?.multi||[])if(part(id))multi.add(id)
 for(const i of state.sel?.wires||[])if(wires[i])multiWires.add(wires[i])
 const one=state.sel?.selected||''
 if(!groupSize()&&(part(one)||one.startsWith('w')&&wires[+one.slice(1)]))selected=one
 drawing=null
 changed()
 const n=multi.size,w=multiWires.size
 if(n+w>1)toast((from===previous?'Annulé':'Rétabli')+' · groupe sélectionné : '+[n?n+' composant'+(n>1?'s':''):'',w?w+' fil'+(w>1?'s':''):''].filter(Boolean).join(', '))
}
// Outils en colonnes le long des bords (canevas bas et large, voir css/adaptive.css).
const strips=()=>getComputedStyle($('zoom')).display==='grid'
// Place laissée au montage par les outils, mesurée à chaque cadrage.
let freeArea=[0,0]
// Hauteur prise en bas par la palette d'un fil sur téléphone, 0 sinon.
let wireRoom=0
function adjust(){
 let w=stage.clientWidth,h=stage.clientHeight
 if(!w||!h||!$('world'))return
 // Disposition téléphone : petit écran, ou canevas étroit à côté d'un panneau (voir css/adaptive.css).
 let phone=w<=540||w<=660&&innerWidth<=660
 // Place libre : barres d'outils en haut, zoom en bas. La barre d'un exemple est mesurée.
 const guided=document.body.classList.contains("guided"),bar=$('exampleBar'),box=bar?.offsetHeight?bar.getBoundingClientRect():null
 // Barre d'exercice : une place fixe, quelle que soit la longueur de la consigne. Le montage ne saute pas d'une étape à l'autre.
 const exo=typeof exoReserve==='function'?exoReserve():0
 // En bas, la place du message affiché pendant la pose d'un fil.
 const base=phone&&innerWidth<=1010?85:102.5
 const bottom=box?Math.max(base,stage.getBoundingClientRect().bottom-box.top+8):exo?Math.max(base,exo+8):guided?(phone?170:187.5):base
 // En haut, la place d'une barre de pièce sur une ligne.
 let left=13,right=13,high=phone?68:76,low=bottom
 // Téléphone : la place se mesure sous la rangée d'outils, quelle que soit la taille du texte.
 if(phone&&!strips()){
  const s=stage.getBoundingClientRect(),tools=$('tools')
  if(tools.offsetWidth)high=tools.getBoundingClientRect().bottom-s.top+8
  if(!box&&!exo&&!guided&&innerWidth<=1010)low=68
  low=Math.max(low,wireRoom)
 }else if(!strips()&&$('tools').offsetWidth){
  // Ordinateur et tablette : le montage commence après la colonne d'outils.
  left=$('tools').getBoundingClientRect().right-stage.getBoundingClientRect().left+8
 }
 // Canevas bas et large : les outils longent les bords, le montage tient entre eux sur toute la hauteur.
 if(strips()){
  const s=stage.getBoundingClientRect(),edge=(ids,f)=>Math.max(13,...ids.map($).filter(e=>e&&e.offsetWidth).map(e=>f(e.getBoundingClientRect())+8))
  left=edge(['tools'],r=>r.right-s.left);right=edge(['snaps','zoom'],r=>s.right-r.left)
  high=8;low=box?s.bottom-box.top+8:exo?exo+8:edge(['zoom'],r=>s.bottom-r.bottom)-8
 }
 const room=h-high-low,across=w-left-right
 freeArea=[across,room]
 scale=Math.max(.12,Math.min(across/600,room/610,1.55))*zoom
 const x=left+(across-600*scale)/2+dx,y=high+(room-608*scale)/2+dy
 $('world').setAttribute('transform',`translate(${x} ${y}) scale(${scale})`)
 stage.style.backgroundImage=grid?'radial-gradient(circle,#c8cfdc 1px,transparent 1.15px)':'none'
 let spacing=20*scale
 while(spacing<12)spacing*=2
 stage.style.backgroundSize=spacing+'px '+spacing+'px'
 stage.style.backgroundPosition=x-spacing/2+'px '+(y-spacing/2)+'px'
 $('percent').querySelector('span').textContent=Math.round(zoom*100)+' %'
}
function zoomBy(value,x=stage.clientWidth/2,y=stage.clientHeight/2){
 const n=Math.max(.25,Math.min(5,value)),ratio=n/zoom
 dx=dx*ratio+(x-stage.clientWidth/2)*(1-ratio)
 dy=dy*ratio+(y-stage.clientHeight/2-(innerWidth<=660?30:0))*(1-ratio)
 zoom=n
 adjust()
}
function point(e,magnetic=false){
 const m=$('world').getScreenCTM().inverse(),pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m)
 return [pt.x,pt.y].map(n=>magnetic&&snap?Math.round(n/8)*8:Math.round(n))
}
function wireD(points){
 let d='M'+points[0].join(' ')
 for(let i=1;i<points.length-1;i++){
 let a=points[i-1],m=points[i],z=points[i+1]
 function bend(p){
 const r=Math.min(.48,7/(Math.hypot(p[0]-m[0],p[1]-m[1])||1))
 return m.map((v,k)=>v+(p[k]-v)*r).join(' ')
 }
 d+='L'+bend(a)+' Q'+m.join(' ')+' '+bend(z)
 }
 return d+'L'+points.at(-1).join(' ')
}
function cable([a,z,c],index,pts){
 const d=wireD(pts),active=selected==='w'+index
 return `<g data-wire="${index}" class="${multiWires.has(wires[index])?'marked':''}" style="cursor:pointer;${wires[index][8]&&!active?'display:none':''}">${path(d,'transparent',12)}${path(d,active?'#ba9bff':'#f8fafc',active?8:5.4,'pointer-events="none"')}${path(d,palette[c],3.7)}${[pts[0],pts.at(-1)].map(([x,y])=>dot(x,y,3.8,palette[c],'stroke="#162231" stroke-width=".8"')).join('')}</g>`
}
function component(p){
 let art=p.type==='jonction'?dot(0,0,4.5,'#232638'):extras[p.type]?extraArt(p):connector[p.type]?moduleArt(p):isBoard(p)?boardShape(p.type):p.type==='led'?led(p.color,false,!!p.anodeRight):p.type==='res'?resistor(p.value,lab.tolerance||5):mini(p.type)
 if(p.type==='led')art+=ledSigns(p)
 const plate=['half','full','miniBB'].includes(p.type)
 if(plate)art+=plateHoles(p.type)
 const contacts=(layoutPins(p)||[]).map(pin=>{
 let shape=plate?'':isBoard(p)&&p.type!=='esp'?headerArt(pin):pin.label?pinArt(pin):''
 return shape+dot(pin.x,pin.y,7,'transparent',`class="pin" data-key="${p.id}:${pin.id}" data-net="${pin.net||pin.id}" data-name="${esc(typeof pinTitle==='function'?pinTitle(p,pin):pin.name||pin.id)}"`)
 }).join('')
 return `<g data-id="${p.id}" transform="translate(${p.x} ${p.y}) rotate(${p.rot||0})" class="device ${selected===p.id?'selected':''} ${['smallButton','button','touchPad'].includes(p.type)?'switch':''}">${art}${contacts}</g>`
}
function render(){
 pruneGroup()
 showController()
 if(schematic){stage.innerHTML=defs+'<g id="world"></g>';planPaint()}
 else stage.innerHTML=defs+'<g id="world">'+ruleArt()+parts.map(component).join('')+'<g id="wires">'+cables()+'</g><g id="draft" pointer-events="none"></g></g>'
 if(!schematic){
 // Les extrémités restent cliquables même après la pose d’un premier fil.
 const hits=document.createElementNS(stage.namespaceURI,'g')
 hits.id='contacts'
 const attached=new Set(wires.flatMap(w=>w.slice(0,2)))
 for(const el of stage.querySelectorAll('.device')){
 const g=document.createElementNS(stage.namespaceURI,'g')
 g.setAttribute('transform',el.getAttribute('transform'))
 const plate=['half','full','miniBB'].includes(part(el.dataset.id).type)
 for(const pin of el.querySelectorAll('.pin'))if(!plate||attached.has(pin.dataset.key))g.append(pin)
 hits.append(g)
 }
 $('world').append(hits)
 }
 $('counts').innerHTML=icon('box')+countText(parts.length,'composant')+' '+icon('wire')+countText(wires.length,'fil')
 $('undo').disabled=!previous.length
 $('redo').disabled=!next.length
 adjust()
 properties()
 decorate()
 updateModules()
 updateWelcome()
}
function properties(){
 // Aperçu de rotation sans groupe (sélection changée) : on revient à l'état d'avant.
 if(rotation&&groupSize()<2&&!part(selected)){restoreRotationBase();rotation=null;requestAnimationFrame(render)}
 if(groupSize()>1||rotation)return groupProperties()
 let p=part(selected),w=selected.startsWith('w')?wires[+selected.slice(1)]:null
 $('props').hidden=!p&&!w
 if(!p&&!w)return schematic&&planProperties()
 let fields=''
 if(p)fields=moduleFields(p)
 if(isBoard(p))fields=b('activate','Carte qui exécute le code','chip',controller()===p?'Active':'Activer',controller()===p?'chosen':'')
 if(p?.type==='led')fields=`<input id="color" aria-label="Couleur" type="color" value="${p.color}">`+b('flipLed','Inverser les pattes de la LED','wire','±')
 if(p?.type==='res')fields=`<label class="ohms"><input id="value" aria-label="Résistance en ohms" type="number" min="1" max="99000000" value="${p.value}"> Ω</label>`
 $('props').innerHTML='<b>'+(p?catalog[p.type].name:'Fil · 1 à 9')+'</b>'+fields+(p?b('moveTo','Déplacer par clic','hand','Déplacer')+b('rotate','Tourner de 90°','rotate'):'')+b('remove','Supprimer','trash')+b('deselect','Fermer','close')
 extraProperties(p,w)
 readProperties(p,w)
 if(typeof contactProperties==='function')contactProperties(w)
 if(typeof exoProperties==='function')exoProperties(p,w)
 touchProperties(p)
 moduleControls(p)
 if(isBoard(p))$('activate').onclick=()=>{
 remember()
 for(const board of parts.filter(isBoard))board.active=p===board
 changed()
 toast('Programme exécuté sur '+catalog[p.type].name)
 }
 if(p)$('moveTo').onclick=()=>moveByClick(p)
 if(p)$('rotate').onclick=()=>{
 remember()
 const [x,y,w,h]=catalog[p.type].box.split(' ').map(Number)
 const cx=x+w/2,cy=y+h/2
 const before=position(p,cx,cy)
 p.rot=((p.rot||0)+90)%360
 const after=position(p,cx,cy)
 p.x+=before[0]-after[0];p.y+=before[1]-after[1]
 alignLegs(p);straightenTurned(new Set([p.id]));changed()
 }
 if($('flipLed'))$('flipLed').onclick=()=>{remember();flipLed(p);changed()}
 if($('color'))$('color').onchange=e=>{remember();p.color=e.target.value;changed()}
 if($('value'))resistorControls(p)
 $('remove').onclick=removeSelection
 $('deselect').onclick=()=>{selected='';render()}
 if(schematic)planProperties()
}
function removeSelection(){
 if(groupSize()>1)return removeGroup()
 if(!selected)return
 if(part(selected)?.locked)return toast('Déverrouille cette pièce avant de la retirer.')
 remember()
 if(selected.startsWith('w'))wires.splice(+selected.slice(1),1)
 else{
 parts=parts.filter(p=>p.id!==selected)
 wires=wires.filter(w=>!w.slice(0,2).some(ref=>ref.split(':')[0]===selected))
 }
 selected='';clearGroup()
 changed()
}
// Sans position donnée, une pièce ajoutée ne recouvre pas les autres :
// on cherche la place libre la plus proche, en tournant autour du centre de la vue.
function freeSpot(p){
 const box=q=>{const c=partBounds(q),xs=c.map(a=>a[0]),ys=c.map(a=>a[1]);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]}
 const others=parts.filter(q=>q!==p&&catalog[q.type]).map(box)
 const hit=()=>{const [x1,y1,x2,y2]=box(p);return others.some(([a1,b1,a2,b2])=>x1<a2+10&&a1<x2+10&&y1<b2+10&&b1<y2+10)}
 if(!hit())return
 const x0=p.x,y0=p.y
 for(let r=30;r<=900;r+=30)for(let k=0;k<12;k++){
  p.x=Math.round(x0+r*Math.cos(k*Math.PI/6));p.y=Math.round(y0+r*Math.sin(k*Math.PI/6))
  if(!hit())return
 }
 p.x=x0;p.y=y0
}
function add(type,xy){
 // Une plaque ou une borne d'alimentation ne se voit pas sur le schéma : retour au câblage.
 if(schematic&&planSkip.has(type))switchView(false)
 if(!pins[type]){toast('Aperçu du composant · modèle électrique à venir');return}
 const spot=schematic?xy:null;if(schematic)xy=undefined
 let [x,y,w,h]=catalog[type].box.split(' ').map(Number)
 const first=!parts.length&&!xy
 remember()
 clearGroup()
 selected=idFor()
 const [cx,cy]=xy||[300-dx/scale,300-dy/scale]
 parts.push({type,id:selected,x:Math.round(cx-x-w/2),y:Math.round(cy-y-h/2),color:'#f3262c',value:type==='pot'?50:220})
 if(['rgb','seven','quad'].includes(type))parts.at(-1).common='anode'
 if(type==='button'||type==='smallButton')parts.at(-1).rowContacts=true
 if(type==='led')parts.at(-1).anodeRight=true
 defaultPose(parts.at(-1));initializeExtra(parts.at(-1));alignLegs(parts.at(-1))
 if(!xy&&parts.length>1)freeSpot(parts.at(-1))
 if(!xy&&(models.includes(type)||type==='full'||type==='half'||type==='miniBB')&&parts.length>1){
 const last=parts.at(-1)
 last.x=Math.round(Math.max(...parts.slice(0,-1).map(p=>p.x+Number(catalog[p.type].box.split(' ')[2])))+42)
 last.y=0
 }
 if(schematic){
  const last=parts.at(-1);last.sheet=sheet||last.sheet
  if(spot){parts.pop();planFreeze();parts.push(last);last.plan=[...spot.map(n=>Math.round(n/10)*10),0]}
 }
 showCanvas()
 changed()
 if(schematic)return planReveal(parts.at(-1).id)
 if(models.includes(type)||type==='full'||type==='half'||type==='miniBB')centerAll()
 if(first)moveByClick(parts.at(-1),'Clique sur le canevas pour poser '+catalog[type].name+'.')
}
function setMode(m){
 mode=m
 for(let id of ['select','pan'])$(id).classList.toggle('active',id===mode)
 stage.classList.toggle('move',m==='pan')
}
function clearTip(){
 $('tip').hidden=true
 stage.querySelectorAll('.linked').forEach(el=>el.classList.remove('linked'))
}
stage.onpointerover=e=>{
 const el=e.target.closest('.pin')
 if(!el||drag||placement)return
 $('tip').hidden=false
 $('tip').textContent=el.dataset.name
 $('tip').style.left=Math.min(e.clientX+12,innerWidth-$('tip').offsetWidth-6)+'px'
 $('tip').style.top=Math.max(5,e.clientY-39)+'px'
 const net=vm?io:network(pressed)
 const target=net.root(el.dataset.key)
 if(vm){
 const v=net.voltage(el.dataset.key)
 if(v!==undefined)$('tip').textContent+=' · '+v.toLocaleString('fr-FR',{maximumFractionDigits:2})+' V'
 }
 stage.querySelectorAll('.pin').forEach(p=>p.classList.toggle('linked',net.root(p.dataset.key)===target))
 stage.querySelectorAll('[data-wire]').forEach(p=>p.classList.toggle('linked',net.root(wires[+p.dataset.wire][0])===target))
}
stage.onpointerout=clearTip
stage.onpointerdown=e=>{
 if(e.button===2)return
 clearTip()
 // Au doigt, touch.js a déjà trouvé la pièce : une broche sous le doigt n'empêche pas de la déplacer.
 const hold=touchTap?.id===e.pointerId&&touchTap.part?touchTap:null
 const item=hold?stage.querySelector('#world > [data-id="'+CSS.escape(hold.part)+'"]'):e.target.closest('[data-id]'),wire=hold?null:e.target.closest('[data-wire]'),pin=hold?null:e.target.closest('[data-key]')
 if(placement){placeHere(e);return}
 if(planDown(e))return
 const p=part(item?.dataset.id)
 if(!schematic&&p&&mode==='select'&&!pin&&!drawing&&modulePress(e,p))return
 if(typeof viewOnly!=='undefined'&&viewOnly&&!(running&&!schematic&&['pot','button','smallButton','touchPad'].includes(p?.type))){
 drag={pan:true,x:e.clientX-dx,y:e.clientY-dy,from:[e.clientX,e.clientY],tap:p?.id||''}
 stage.setPointerCapture(e.pointerId);return
 }
 if((mode==='pan'||space||e.button===1)&&!(typeof viewOnly!=='undefined'&&viewOnly)){
 drag={pan:true,x:e.clientX-dx,y:e.clientY-dy}
 }else if(pin&&!(typeof viewOnly!=='undefined'&&viewOnly)){
 let key=pin.dataset.key
 if(drawing){
 if(key!==drawing.key&&!alreadyWired(drawing.key,key)){remember();wires.push([drawing.key,key,drawing.c,drawing.via,"","",prefs.orthogonal])}
 drawing=null
 changed()
 }else{
 selected=''
 drawing={key,c:wireColor(key),via:[]}
 render()
 wiringHelp(pin)
 }
 return
 }else if(drawing){
 drawing.via.push(point(e,true))
 return
 }else if(p?.type==='pot'&&running){
 selected=p.id;properties();drag={knob:p}
 }else if(['smallButton','button','touchPad'].includes(p?.type)&&running){
 clearTimeout(pulseTimer)
 drag={press:p.id,started:performance.now()}
 pressed.add(p.id)
 item.classList.add('pushed')
 }else if(p){
 if(e.shiftKey){toggleMember(p.id);return}
 if(multi.has(p.id)&&groupSize()>1){if(!startGroupDrag(e,p))return}
 else{
 clearGroup()
 if(p.locked){selected=p.id;render();toast('Pièce verrouillée');return}
 drag={p,at:point(e),x:p.x,y:p.y,before:snapshot(),item,from:[e.clientX,e.clientY],slop:e.pointerType==='touch'?8:0}
 }
 }else if(wire){
 if(e.shiftKey){toggleMember(wires[+wire.dataset.wire]);return}
 clearGroup()
 selected='w'+wire.dataset.wire
 render()
 return
 }else if(e.pointerType==='touch'&&!touchBox){
 // Un doigt sur le vide fait défiler le montage. Le rectangle de sélection a son bouton.
 drag={pan:true,blank:true,x:e.clientX-dx,y:e.clientY-dy,from:[e.clientX,e.clientY],slop:8}
 }else{
 startMarquee(e)
 }
 stage.setPointerCapture(e.pointerId)
}
stage.onpointermove=e=>{
 if(planMove(e))return
 if(drawing){
 drawing.target=e.target.closest('.pin')?.dataset.key
 drawing.end=drawing.target?endpoint(drawing.target):point(e,true)
 previewCable()
 }
 if(!drag)return
 if(drag.box)return moveMarquee(e)
 if(drag.group)return moveGroupDrag(e)
 if(drag.knob){
 const [x,y]=point(e),p=drag.knob
 const [cx,cy]=position(p,60,40)
 p.value=Math.min(100,Math.max(0,Math.round((Math.atan2(x-cx,cy-y)*180/Math.PI+135)/2.7)))
 updateModules()
 const input=$('props').querySelector('[data-range]')
 if(input){input.value=p.value;input.nextElementSibling.textContent=p.value+' %'}
 return
 }
 // Le doigt tremble : rien ne bouge avant 8 pixels.
 if(drag.slop){if(Math.hypot(e.clientX-drag.from[0],e.clientY-drag.from[1])<drag.slop)return;drag.slop=0}
 if(drag.pan){
 dx=e.clientX-drag.x;dy=e.clientY-drag.y;adjust()
 }else if(drag.p){
 const d=drag,[x,y]=point(e)
 if(!d.moved&&Math.hypot(x-d.at[0],y-d.at[1])<4)return
 d.moved=true
 function offset(n){return snap?Math.round(n/16)*16:n}
 d.p.x=d.x+offset(x-d.at[0])
 d.p.y=d.y+offset(y-d.at[1])
 alignLegs(d.p)
 d.item.setAttribute('transform',`translate(${d.p.x} ${d.p.y}) rotate(${d.p.rot||0})`)
 $('contacts').children[parts.indexOf(d.p)].setAttribute('transform',d.item.getAttribute('transform'))
 followCables(new Set([d.p.id]))
 }
}
stage.onpointercancel=stage.onpointerup=e=>{
 if(planUp(e))return
 if(drag?.box){endMarquee(e);if(touchBox)armBox(false)}
 if(drag?.group)endGroupDrag()
 if(drag?.knob)save()
 if(drag?.blank&&drag.slop&&(selected||groupSize())){clearGroup();selected='';render()}
 // Lecture seule : un toucher sans glisser montre les réglages de la pièce.
 if(drag?.tap!==undefined&&Math.hypot(e.clientX-drag.from[0],e.clientY-drag.from[1])<6&&selected!==drag.tap){selected=drag.tap;render()}
 if(drag?.press){
 // Un clic très court peut tomber entre deux lectures espacées de 100 ms.
 if(performance.now()-drag.started<100&&drag.press===testButton()?.id&&lab.exercise!==3){
 pulseTimer=setTimeout(trialEnd,350)
 }else{
 pressed.delete(drag.press)
 stage.querySelector('.pushed')?.classList.remove('pushed')
 }
 }
 if(drag?.p){
 selected=drag.p.id
 stage.focus({preventScroll:true})
 if(drag.moved){remember(drag.before);changed()}else render()
 }
 drag=null
}
stage.onwheel=e=>{
 e.preventDefault()
 let r=stage.getBoundingClientRect()
 zoomBy(zoom*Math.exp(-e.deltaY*.0018),e.clientX-r.left,e.clientY-r.top)
}
// Téléphone tourné ou fenêtre redimensionnée : un montage que personne n'a déplacé ni zoomé se recadre.
let lastFit=null
const fitted=()=>!!lastFit&&lastFit.view.every((v,i)=>Math.abs(v-[zoom,dx,dy][i])<.5)
function keepFit(){
 if(fitted()&&innerWidth!==lastFit.width&&!schematic&&!drawing&&!drag)centerAll();else adjust()
}
// Téléphone : pendant la pose d'un fil, le montage monte au-dessus de la palette, qui cachait la pièce d'arrivée. Une vue choisie à la main ne bouge pas.
function roomForWire(on){
 const before=wireRoom,s=stage.getBoundingClientRect(),el=$('guide')
 const need=on&&fitted()&&!schematic&&innerWidth<=660&&!strips()&&el?Math.max(0,s.bottom-el.getBoundingClientRect().top+8):0
 if(need===before)return
 const m=$('world').getAttribute('transform')?.match(/-?[\d.]+/g)?.map(Number),fit=fitted()
 wireRoom=need
 if(fit)return centerAll()
 // Vue déplacée pendant la pose : elle garde sa place exacte.
 adjust();if(!m)return
 zoom*=m[2]/scale;adjust()
 const now=$('world').getAttribute('transform').match(/-?[\d.]+/g).map(Number)
 dx+=m[0]-now[0];dy+=m[1]-now[1];adjust()
}
const stageObserver=new ResizeObserver(keepFit)
// Approcher la première patte d'un trou et garder les autres alignées.
function alignLegs(p){
 if(!snap||!socketTypes.includes(p.type))return
 const leg=layoutPins(p)[0]
 const [x,y]=position(p,leg.x,leg.y)
 let best=12,shift
 for(const board of parts.filter(p=>['full','half','miniBB'].includes(p.type))){
 for(const hole of pins[board.type]){
 const [u,v]=position(board,hole.x,hole.y)
 const distance=Math.hypot(x-u,y-v)
 if(distance<best){
 best=distance;shift=[u-x,v-y]
 }
 }
 }
 if(shift){p.x+=shift[0];p.y+=shift[1]}
}
function centerAll(){
 dx=dy=0;zoom=1
 adjust()
 if(!parts.length)return
 const bounds=$('world').getBBox()
 // Le montage remplit la place laissée par les outils, sans dépasser sa taille réelle : sur un petit écran, il ne reste plus minuscule.
 const [fw,fh]=[freeArea[0]-16,freeArea[1]-8]
 zoom=Math.max(.25,Math.min(5,Math.max(1,1/scale),fw/(bounds.width*scale),fh/(bounds.height*scale)))
 dx=(300-bounds.x-bounds.width/2)*scale*zoom
 dy=(304-bounds.y-bounds.height/2)*scale*zoom
 adjust()
 lastFit={view:[zoom,dx,dy],width:innerWidth}
}
function resistorControls(p){
 if(lab.lockRes){$("value").disabled=true;$("value").title="Valeur verrouillée dans Atelier";return}
 const el=$('value')
 $('props').insertAdjacentHTML('beforeend','<div id="bands"><output id="bandReadout" aria-live="polite"></output><div class="presets"></div></div>')
 function preview(v){
 const info=bandInfo(v,lab.tolerance||5)
 const art=stage.querySelector('[data-id="'+p.id+'"]')
 if(art)art.innerHTML=resistor(v,lab.tolerance||5)
 $('bandReadout').innerHTML=info?'<span>'+info.names.map((name,i)=>'<span><i style="background:'+bandColors[info.bands[i]]+'"></i>'+name+'</span>').join('')+'</span>'+
 '<strong>'+info.digits+' × '+info.factor.toLocaleString('fr-FR')+' = '+v.toLocaleString('fr-FR')+' Ω · ±'+info.tolerance+' %</strong>':
 'Marquage en chiffres · cette valeur ou tolérance ne se code pas en 4 ou 5 anneaux.'
 }
 function commit(v){
 if(v===p.value)return preview(v)
 remember();p.value=v;changed()
 }
 for(const v of [220,330,1000,4700,10000]){
 const btn=document.createElement('button')
 btn.textContent=v>=1000?(v/1000).toLocaleString('fr-FR')+' kΩ':v+' Ω'
 btn.classList.toggle('chosen',p.value===v)
 btn.onclick=()=>commit(v)
 $('bands').querySelector('.presets').append(btn)
 }
 el.oninput=()=>{if(el.value&&el.validity.valid)preview(+el.value)}
 el.onchange=()=>{const v=Math.min(99000000,Math.max(1,Math.round(+el.value)||p.value));el.value=v;commit(v)}
 el.onkeydown=e=>{if(e.key==='Enter')el.blur()}
 preview(p.value)
}
