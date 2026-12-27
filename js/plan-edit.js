// Gestes du schéma : chaque action se reporte sur le montage. Un fil tracé ici est un vrai fil, une pièce retirée l'est partout.
let planNet='',planStart='',planBusy=false
const planTouch=e=>e.pointerType==='touch'
// Le dessin seul, sans refaire les barres ni recadrer : utilisé pendant un déplacement.
function planPaint(){
 if(schematic&&$('world')){$('world').innerHTML=planArt(sheet)+'<path id="planDraft" fill="none" stroke="#7c5cff" stroke-width="2.4" stroke-dasharray="6 5" pointer-events="none"/>';planParts=null}
}
// Dès qu'une pièce bouge, toutes gardent leur place : le reste du dessin ne saute pas.
function planFreeze(){
 const scene=planScene(sheet)
 for(const it of scene.items)if(!it.p.plan)it.p.plan=[it.x,it.y,it.rot]
}
const planPoint=e=>{const m=$('world').getScreenCTM().inverse(),q=new DOMPoint(e.clientX,e.clientY).matrixTransform(m);return [q.x,q.y]}
// Borne la plus proche du doigt, dans un cercle de 22 pixels.
function planNear(e){
 const m=$('world').getScreenCTM();let best='',size=22
 for(const it of planScene(sheet).items)for(const q of it.shape.pins){
  const d=Math.hypot((it.x+q.x)*m.a+m.e-e.clientX,(it.y+q.y)*m.d+m.f-e.clientY)
  if(d<size){size=d;best=q.ref}
 }
 return best
}
function planBegin(ref){
 planStart=ref;planNet='';selected='';render()
 guide('Départ : '+pinLabel(ref)+'. Touche la seconde borne ou un fil.','Annuler',planCancel)
 $('dismiss').onclick=()=>{hideGuide();planCancel()}
}
function planCancel(){if(planStart){planStart='';render()}}
// Relier deux bornes : un fil s'ajoute au montage, avec la couleur habituelle de la borne de départ.
function planConnect(a,b){
 planStart='';hideGuide()
 if(!a||!b||a===b)return render()
 const nets=planNets()
 if(nets.root(a)===nets.root(b)){render();return toast('Ces deux bornes sont déjà reliées.')}
 // Les symboles restent où ils sont : un schéma qui se réorganise à chaque fil fait perdre ses repères.
 remember();planFreeze();wires.push([a,b,wireColor(a),[],'','',prefs.orthogonal])
 changed();toast('Fil ajouté au montage : '+pinLabel(a)+' → '+pinLabel(b))
}
const planTerminal=ref=>planStart?planConnect(planStart,ref):planBegin(ref)
// Séparer une borne de sa liaison. Les fils qui passaient par elle sont repris entre les autres bornes,
// et une pièce enfoncée dans la plaque en sort en gardant ses autres contacts.
function planUnplug(ref){
 const p=part(ref.split(':')[0]),others=planNets()
 const peers=others.of(ref).pins.filter(r=>r!==ref)
 const near=wires.filter(w=>w[0]===ref||w[1]===ref).map(w=>[w[0]===ref?w[1]:w[0],w[2]])
 wires=wires.filter(w=>w[0]!==ref&&w[1]!==ref)
 for(let i=1;i<near.length;i++){const n=planNets();if(n.root(near[0][0])!==n.root(near[i][0]))wires.push([near[0][0],near[i][0],near[i][1],[],'','',prefs.orthogonal])}
 const stuck=planNets()
 if(!peers.some(r=>stuck.root(r)===stuck.root(ref))||!socketTypes.includes(p.type)||p.explicitOnly)return
 const holes=new Map()
 for(const b of parts)if(planPlates.includes(b.type)&&!b.explicitOnly)for(const h of pins[b.type])holes.set(position(b,h.x,h.y).join(),b.id+':'+h.id)
 const legs=layoutPins(p).map(q=>[p.id+':'+q.id,holes.get(position(p,q.x,q.y).join())]).filter(([leg,hole])=>hole&&leg!==ref)
 for(const [leg,hole] of legs)if(stuck.of(leg).pins.length>1||stuck.of(leg).kind)wires.push([leg,hole,wireColor(leg),[],'','',prefs.orthogonal])
 freeSpot(p)
}
function planCut(root){
 const n=planNets().info.get(root);if(!n)return
 planFreeze()
 for(const ref of n.pins.slice(1))planUnplug(ref)
}
// Nom d'une liaison : porté par ses fils, ou par une mesure quand elle n'a aucun fil.
function planRename(root,name){
 const nets=planNets(),n=nets.info.get(root);if(!n)return
 name=name.trim().slice(0,22);remember()
 const own=wires.filter(w=>nets.root(w[0])===root)
 for(const w of own)w[4]=name
 for(const k of Object.keys(lab.names||{}))if(part(k.split(':')[0])&&nets.root(k)===root)delete lab.names[k]
 if(!own.length&&name)lab.names={...lab.names,[n.pins[0]]:name}
 save();render()
}
function planTurnPart(p){
 remember();planFreeze()
 p.plan=[p.plan[0],p.plan[1],planTwo[p.type]?((p.plan[2]||0)+90)%360:p.plan[2]?0:180]
 save();render()
}
function planMovePart(p,x,y){p.plan=[Math.round(x/10)*10,Math.round(y/10)*10,p.plan[2]||0]}
// Flèches : 10 unités, Maj 40. Une suite de touches rapprochées ne fait qu'une annulation.
let planNudged=0
function planNudge(e){
 const p=part(selected),d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
 if(!p||!d||viewOnly)return false
 if(Date.now()-planNudged>1500)remember()
 planNudged=Date.now();planFreeze()
 const k=e.shiftKey?40:10;planMovePart(p,p.plan[0]+d[0]*k,p.plan[1]+d[1]*k)
 save();render();stage.querySelector('[data-plan="'+CSS.escape(p.id)+'"]')?.focus({preventScroll:true})
 return true
}

// ── Pointeur ────────────────────────────────────────────────────────────
function planDown(e){
 if(!schematic)return false
 if(mode==='pan'&&!$('pan').offsetWidth)setMode('select')
 const el=e.target.closest('[data-plan]'),line=e.target.closest('[data-plan-net]'),exact=e.target.closest('[data-terminal]')?.dataset.terminal||''
 const ref=exact||(planTouch(e)?planNear(e):''),p=part(el?.dataset.plan||ref.split(':')[0])
 const pan=more=>{drag={pan:true,x:e.clientX-dx,y:e.clientY-dy,from:[e.clientX,e.clientY],...more};stage.setPointerCapture(e.pointerId);return true}
 if(viewOnly)return pan({planTap:p?{part:p.id}:line?{net:line.dataset.planNet}:{}})
 if(mode==='pan'||space||e.button===1)return pan({})
 // À la souris, une borne se prend directement. Glisser jusqu'à l'autre borne relie aussi.
 if(ref&&!planTouch(e)){
  if(planStart)planConnect(planStart,ref)
  else{planBegin(ref);drag={planWire:true,from:[e.clientX,e.clientY]};stage.setPointerCapture(e.pointerId)}
  return true
 }
 if(planStart&&!planTouch(e)&&line){const n=planNets().info.get(line.dataset.planNet);planConnect(planStart,n?.pins.find(r=>isBoard(part(r.split(':')[0])))||n?.pins[0]);return true}
 if(p&&running&&['button','smallButton','touchPad'].includes(p.type)&&!planStart){
  clearTimeout(pulseTimer);drag={press:p.id,started:performance.now()};pressed.add(p.id);stage.setPointerCapture(e.pointerId);return true
 }
 if(p){
  drag={plan:p,ref,at:planPoint(e),before:snapshot(),from:[e.clientX,e.clientY],slop:planTouch(e)?8:4};stage.setPointerCapture(e.pointerId);return true
 }
 return pan({slop:planTouch(e)?8:0,planTap:line?{net:line.dataset.planNet}:{}})
}
function planMove(e){
 if(!schematic)return false
 if(planStart&&$('planDraft')){
  const it=planScene(sheet).items.flatMap(i=>i.shape.pins.map(q=>({ref:q.ref,x:i.x+q.x,y:i.y+q.y}))).find(q=>q.ref===planStart),[x,y]=planPoint(e)
  if(it)$('planDraft').setAttribute('d','M'+it.x+' '+it.y+'L'+x+' '+y)
 }
 if(drag?.planWire)return true
 if(!drag?.plan)return false
 if(drag.slop){if(Math.hypot(e.clientX-drag.from[0],e.clientY-drag.from[1])<drag.slop)return true;drag.slop=0;planFreeze();drag.start=[...drag.plan.plan]}
 const [x,y]=planPoint(e),old=drag.plan.plan.join()
 planMovePart(drag.plan,drag.start[0]+x-drag.at[0],drag.start[1]+y-drag.at[1])
 if(drag.plan.plan.join()!==old&&!planBusy){planBusy=true;requestAnimationFrame(()=>{planBusy=false;planPaint()})}
 drag.moved=true
 return true
}
function planUp(e){
 if(!schematic||!drag)return false
 const d=drag,tap=e.type==='pointerup'&&Math.hypot(e.clientX-d.from?.[0],e.clientY-d.from?.[1])<(planTouch(e)?12:4)
 if(d.planWire){
  drag=null
  const over=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('[data-terminal]')?.dataset.terminal
  if(!tap&&over&&over!==planStart)planConnect(planStart,over)
  return true
 }
 if(d.planTap&&tap){
  drag=null
  // Au doigt, toucher un fil pendant une liaison relie à ce fil.
  if(planStart&&d.planTap.net){const n=planNets().info.get(d.planTap.net);planConnect(planStart,n?.pins[0]);return true}
  selected=d.planTap.part||'';planNet=d.planTap.net||'';render();return true
 }
 if(!d.plan)return false
 drag=null;stage.focus({preventScroll:true})
 if(d.moved){remember(d.before);selected=d.plan.id;planNet='';save();render();return true}
 if(!tap){render();return true}
 if(planStart){if(d.ref)planConnect(planStart,d.ref);else pinList(d.plan,ref=>planConnect(planStart,ref));return true}
 if(d.ref&&selected===d.plan.id&&planTouch(e)){planBegin(d.ref);return true}
 selected=d.plan.id;planNet='';render()
 return true
}
// Second doigt posé : le déplacement commencé est annulé, le pincement prend la suite.
function planAbort(){
 if(!drag?.plan||!drag.moved)return
 const old=JSON.parse(drag.before).parts;for(const p of parts)p.plan=old.find(q=>q.id===p.id)?.plan
}

// Une pièce ajoutée hors de la vue : le schéma se recadre, sinon il ne bouge pas.
function planReveal(id){
 const r=stage.querySelector('[data-plan="'+CSS.escape(id)+'"]')?.getBoundingClientRect(),c=stage.getBoundingClientRect()
 if(!r||r.left<c.left+20||r.right>c.right-20||r.top<c.top+70||r.bottom>c.bottom-70)centerAll()
}

// ── Barre et écran ──────────────────────────────────────────────────────
function planProperties(){
 const p=part(selected),box=$('props')
 if(p&&!box.hidden){
  for(const id of ['moveTo','linkPart','isolate'])$(id)?.remove()
  if($('rotate')&&!viewOnly){$('rotate').title='Tourner le symbole';$('rotate').setAttribute('aria-label','Tourner le symbole');$('rotate').onclick=()=>planTurnPart(p)}
  if(!viewOnly){
   box.querySelector('b').insertAdjacentHTML('afterend',b('planLink','Relier une borne de cette pièce','wire','Relier')+b('planSheet','Ranger cette pièce sur une feuille','folder',p.sheet||'Feuille'))
   $('planLink').onclick=()=>pinList(p,planTerminal);$('planSheet').onclick=()=>planPanel(p)
  }
  return
 }
 const n=planNet&&planNets().info.get(planNet)
 if(!n)return
 const shown=n.given||(n.kind==='gnd'?'Masse':n.kind==='power'?n.volts||'Alimentation':n.name),live=vm&&n.pins.length?io.voltage(n.pins[0]):undefined
 box.hidden=false
 box.innerHTML='<b>Liaison '+esc(shown)+'</b><output id="planVolts">'+(live===undefined?n.pins.length+' bornes':live.toLocaleString('fr-FR',{maximumFractionDigits:2})+' V')+'</output>'+
  (viewOnly?'':'<label class="planName">Nom <input id="planName" maxlength="22" autocorrect="off" spellcheck="false" value="'+esc(n.given)+'" placeholder="'+esc(n.name||shown)+'"></label>'+b('planWires','Voir et modifier cette liaison','wire','Bornes')+b('planCutAll','Couper toute la liaison','trash'))+b('deselect','Fermer','close')
 $('deselect').onclick=()=>{planNet='';render()}
 if(viewOnly)return
 const root=planNet
 $('planName').onchange=()=>planRename(root,$('planName').value)
 $('planName').onkeydown=e=>{if(e.key==='Enter')$('planName').blur()}
 $('planWires').onclick=()=>planNetPanel(root)
 $('planCutAll').onclick=()=>{remember();planCut(root);planNet='';changed();toast('Liaison coupée. « Annuler » la remet.')}
}
// Une liaison en détail : ses bornes, qu'on débranche une par une, et ses vrais fils.
function planNetPanel(root){
 const nets=planNets(),n=nets.info.get(root);if(!n)return
 const own=wires.map((w,i)=>[w,i]).filter(([w])=>nets.root(w[0])===root)
 panel('Liaison '+(n.given||n.name||'sans nom'),'<h3>Bornes reliées</h3>'+n.pins.map((r,i)=>'<div class="pair">'+action('pnGo'+i,pinLabel(r),'cursor')+action('pnOff'+i,'Débrancher','trash')+'</div>').join('')+
  '<h3>Fils dans le montage</h3>'+(own.length?own.map(([w,i])=>action('pnWire'+i,pinLabel(w[0])+' → '+pinLabel(w[1]),'wire')).join(''):note('Aucun fil : ces bornes se touchent dans la plaque.')))
 n.pins.forEach((r,i)=>{
  $('pnGo'+i).onclick=()=>{closePanel();selected=r.split(':')[0];planNet='';render()}
  $('pnOff'+i).onclick=()=>{remember();planFreeze();planUnplug(r);planNet='';closePanel();changed();toast(pinLabel(r)+' débranchée.')}
 })
 for(const [,i] of own)$('pnWire'+i).onclick=()=>wirePanel(i)
}
// Feuilles, rangement et export du schéma.
function planPanel(p=null){
 const list=planSheets(),count=s=>parts.filter(q=>!planSkip.has(q.type)&&(!s||q.sheet===s)).length
 panel('Schéma et feuilles',
  (p?'<h3>'+esc(partLabel(p))+'</h3>'+pick('plWhere','Feuille de cette pièce',[['','Aucune feuille'],...list.map(s=>[s,s])],p.sheet||'')+input('plNew','Ou une nouvelle feuille','','text','maxlength="40" placeholder="Alimentation"')+action('plMove','Ranger sur cette feuille','check','primary'):'')+
  '<h3>Feuille affichée</h3>'+[['','Tout le montage'],...list.map(s=>[s,s])].map(([s,name],i)=>action('plShow'+i,name+' · '+count(s)+(count(s)>1?' pièces':' pièce')+(s===sheet?' · affichée':''),s===sheet?'check':'schema')).join('')+
  (viewOnly?'':note('Une liaison qui continue sur une autre feuille porte une étiquette avec le nom de cette feuille.')+
  '<h3>Dessin</h3>'+pair(action('plAuto','Ranger tout seul','grid'),action('plLink','Nouvelle liaison','wire')))+
  pair(action('plSvg','Exporter en SVG','download'),action('plList','Toutes les connexions','wire')))
 if(p)$('plMove').onclick=()=>{remember();p.sheet=(val('plNew').trim()||val('plWhere')).slice(0,40);delete p.plan;closePanel();save();render();toast(p.sheet?partLabel(p)+' est sur la feuille « '+p.sheet+' ».':'La pièce n’est plus sur une feuille.')}
 ;['',...list].forEach((s,i)=>$('plShow'+i).onclick=()=>{sheet=s;planNet='';selected='';closePanel();if(!schematic)switchView(true);else{render();centerAll()}})
 $('plSvg').onclick=()=>{closePanel();exportSchema()}
 $('plList').onclick=wireList
 if(viewOnly)return
 $('plLink').onclick=()=>wirePanel()
 $('plAuto').onclick=()=>{remember();for(const q of parts)if(!sheet||q.sheet===sheet)delete q.plan;closePanel();save();render();centerAll();toast('Schéma rangé. « Annuler » remet tes places.')}
}

// ── Simulation en direct ────────────────────────────────────────────────
// LED allumées, contacts fermés et liaisons au niveau haut, dix fois par seconde au plus.
let planParts=null,planLast=0
function planLive(values={}){
 if(!schematic||!$('world'))return
 const now=performance.now();if(vm&&now-planLast<100)return
 planLast=now
 planParts??={glow:[...stage.querySelectorAll('.planGlow')].map(el=>[el,el.closest('[data-plan]').dataset.plan]).filter(([,id])=>part(id)?.type==='led'),contact:[...stage.querySelectorAll('.planContact')].map(el=>[el,el.closest('[data-plan]').dataset.plan]),nets:[...stage.querySelectorAll('[data-plan-net]')].map(el=>[el,planScene(sheet).nets.info.get(el.dataset.planNet)?.pins[0]]).filter(([el,ref])=>ref&&el.querySelector('.planWire'))}
 for(const [el,id] of planParts.glow)el.setAttribute('fill-opacity',vm?.2+.8*Math.pow(values[id]||0,.42):.18)
 for(const [el,id] of planParts.contact)el.setAttribute('d',pressed.has(id)?'M-14 0L14 0':'M-14 0L12-14')
 for(const [el,ref] of planParts.nets){const v=vm?io.voltage(ref):undefined;el.classList.toggle('high',v>1.5)}
 if(planNet&&vm&&$('planVolts')){const n=planScene(sheet).nets.info.get(planNet),v=n?.pins.length?io.voltage(n.pins[0]):undefined;if(v!==undefined)$('planVolts').textContent=v.toLocaleString('fr-FR',{maximumFractionDigits:2})+' V'}
}
// Clavier : Entrée ou Espace sur une pièce ou un fil le choisit. Une pièce choisie se déplace aux flèches.
function installPlan(){
 stage.addEventListener('keydown',e=>{
  if(!schematic)return
  const el=e.target.closest?.('[data-plan],[data-plan-net]')
  if(el&&(e.key==='Enter'||e.key===' ')){
   e.preventDefault();e.stopPropagation()
   const id=el.dataset.plan,net=el.dataset.planNet
   if(planStart&&id)return pinList(part(id),ref=>planConnect(planStart,ref))
   if(planStart&&net)return planConnect(planStart,planNets().info.get(net)?.pins[0])
   selected=id||'';planNet=net||'';render()
   stage.querySelector(id?'[data-plan="'+CSS.escape(id)+'"]':'[data-plan-net="'+CSS.escape(net)+'"]')?.focus({preventScroll:true})
  }
 })
}
