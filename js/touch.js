// Cibles au doigt (point 96). Une broche fait 8 à 20 pixels à l'écran : trop peu pour un doigt.
// Le toucher vise un cercle de 44 pixels. S'il contient une seule borne, elle est prise ; s'il en contient plusieurs,
// une loupe les montre assez grandes pour être touchées sans erreur.
const touchReach=22
const touchAssist=e=>prefs.touchAssist==='always'||prefs.touchAssist!=='never'&&e.pointerType==='touch'
// Bornes proches d'un point de l'écran, de la plus proche à la plus lointaine. Calcul sur le modèle, sans mesurer la page.
function pinsNear(x,y,reach=touchReach){
 const m=$('world')?.getScreenCTM()
 if(!m)return []
 const out=[]
 for(const p of parts){
  if(!catalog[p.type])continue
  for(const pin of layoutPins(p)||[]){
   const [u,v]=position(p,pin.x,pin.y),sx=m.a*u+m.c*v+m.e,sy=m.b*u+m.d*v+m.f,d=Math.hypot(sx-x,sy-y)
   if(d<=reach)out.push({key:p.id+':'+pin.id,d,x:sx,y:sy})
  }
 }
 return out.sort((a,b)=>a.d-b.d)
}
// Écart le plus petit entre deux bornes candidates, en pixels.
function closestGap(list){
 let gap=Infinity
 for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)gap=Math.min(gap,Math.hypot(list[i].x-list[j].x,list[i].y-list[j].y))
 return gap
}
// Pour le multimètre et les autres outils : rend la borne choisie, tout de suite ou après la loupe.
function touchPin(e,done){
 if(!touchAssist(e))return done(e.target.closest('.pin')?.dataset.key||'')
 const near=pinsNear(e.clientX,e.clientY)
 if(near.length<2)return done(near[0]?.key||e.target.closest('.pin')?.dataset.key||'')
 pinChooser(near,e.clientX,e.clientY,done)
}
// Fenêtre de choix d'une borne : la loupe ou la liste. Une seule à la fois ; un toucher dehors la ferme.
let closeChooser=()=>{}
function pinBox(title,body,name,done){
 closeChooser();$('toast').hidden=true
 const box=document.createElement('div')
 box.id='pinChooser';box.setAttribute('role','dialog');box.setAttribute('aria-label','Choisir une borne')
 box.innerHTML='<header><b>'+esc(title)+'</b>'+b('chooserClose','Fermer','close')+'</header>'+body+'<p id="chooserName" aria-live="polite">'+esc(name)+'</p>'
 document.body.append(box)
 const close=key=>{box.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);closeChooser=()=>{};if(key!==undefined)done(key)}
 const outside=e=>{if(!box.contains(e.target)){e.stopPropagation();e.preventDefault();close()}}
 const escape=e=>{if(e.key==='Escape'){e.stopPropagation();close()}}
 closeChooser=()=>close()
 setTimeout(()=>{if(box.isConnected)document.addEventListener('pointerdown',outside,true)})
 document.addEventListener('keydown',escape,true)
 // La fenêtre s'ouvre parfois sous le doigt : le clic de ce même toucher ne doit rien choisir.
 let ready=false
 box.addEventListener('pointerdown',()=>ready=true,true)
 const real=e=>ready||e.detail===0
 box.querySelector('#chooserClose').onclick=e=>{if(real(e))close()}
 box.querySelectorAll('[data-key]').forEach(btn=>{
  btn.onpointerenter=btn.onfocus=()=>{if($('chooserName'))$('chooserName').textContent=btn.getAttribute('aria-label')}
  btn.onclick=e=>{if(real(e))close(btn.dataset.key)}
 })
 return box
}
// Loupe de choix : la zone touchée, agrandie jusqu'à 48 pixels entre deux bornes, et un bouton de 44 pixels sur chacune.
function pinChooser(near,x,y,done){
 const r=stage.getBoundingClientRect(),W=Math.min(340,innerWidth-32),H=Math.max(120,Math.min(innerWidth<=660?210:300,innerHeight-(innerHeight<=500?84:120)))
 // Une patte enfoncée dans un trou est au même endroit que lui : un seul bouton pour les deux.
 const single=list=>list.filter((c,i)=>!list.slice(0,i).some(d=>Math.hypot(c.x-d.x,c.y-d.y)<1.5))
 const zoom=Math.max(2,Math.min(24,48/Math.max(1,closestGap(single(near)))))
 const vx=x-r.left-W/2/zoom,vy=y-r.top-H/2/zoom
 // Toutes les bornes visibles dans la loupe se touchent, pas seulement les deux plus proches.
 const shown=single(pinsNear(x,y,Math.hypot(W,H)/2/zoom)).filter(c=>{const px=(c.x-r.left-vx)*zoom,py=(c.y-r.top-vy)*zoom;return px>22&&py>22&&px<W-22&&py<H-22}).slice(0,48)
 const box=pinBox('Quelle borne ?','<div class="lens" style="width:'+W+'px;height:'+H+'px"><svg viewBox="'+[vx,vy,W/zoom,H/zoom].join(' ')+'" width="'+W+'" height="'+H+'" aria-hidden="true"><use href="#world"/></svg>'+
  shown.map(c=>{const [id,k]=c.key.split(':'),p=part(id),pin=layoutPins(p).find(q=>q.id===k);return '<button data-key="'+esc(c.key)+'" aria-label="'+esc(pinLabel(c.key))+'" style="left:'+((c.x-r.left-vx)*zoom-22)+'px;top:'+((c.y-r.top-vy)*zoom-22)+'px"><span>'+esc((pin.label||pin.id).slice(0,6))+'</span></button>'}).join('')+'</div>',pinLabel(shown[0]?.key||near[0].key),done)
 box.style.width=W+'px'
 box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-8,x-box.offsetWidth/2))+'px'
 box.style.top=Math.max(8,Math.min(innerHeight-box.offsetHeight-8,y-box.offsetHeight-28))+'px'
 box.querySelector('[data-key]')?.focus({preventScroll:true})
}
// Liste des bornes d'une pièce : aucun zoom à faire, chaque nom est un bouton. Une plaque a trop de trous : on y touche le trou.
const listLimit=80
function pinList(p,done){
 const list=layoutPins(p)||[]
 if(!list.length)return
 if(list.length>listLimit)return toast('Touche un trou de la plaque : une loupe s’ouvre.')
 const used=new Set(wires.flatMap(w=>[w[0],w[1]]))
 const box=pinBox('Quelle borne ? · '+tag(p),'<div class="pinList">'+list.map(pin=>{const key=p.id+':'+pin.id;return '<button data-key="'+esc(key)+'" class="'+(used.has(key)?'used':'')+'" aria-label="'+esc(pinLabel(key)+(used.has(key)?', déjà reliée':''))+'">'+esc(pin.label||pin.id)+'</button>'}).join('')+'</div>',partLabel(p),done)
 box.classList.add('sheet')
}
// Le même geste que toucher une broche sur le canevas : commencer un fil, ou le terminer.
function wireFromTouch(key){
 if(!key||!part(key.split(':')[0]))return
 if(drawing){
  if(key!==drawing.key&&!alreadyWired(drawing.key,key)){remember();wires.push([drawing.key,key,drawing.c,drawing.via,'','',prefs.orthogonal])}
  drawing=null;changed()
 }else{
  selected='';clearGroup();drawing={key,c:wireColor(key),via:[]};render()
  const el=stage.querySelector('.pin[data-key="'+CSS.escape(key)+'"]')
  if(el)wiringHelp(el)
 }
}
// Bouton « Relier » de la barre d'une pièce, affiché seulement sur un écran tactile (css/adaptive.css).
function touchProperties(p){
 if(!p||typeof viewOnly!=='undefined'&&viewOnly)return
 $('props').querySelector('b').insertAdjacentHTML('afterend',b('linkPart','Relier une borne de cette pièce','wire','Relier'))
 $('linkPart').onclick=()=>pinList(p,wireFromTouch)
}
// Gestes au doigt. Glisser déplace la pièce, même en partant d'une broche. Toucher la sélectionne.
// Toucher encore une broche de la pièce choisie commence un fil : la loupe ne s'ouvre qu'à ce moment.
let touchTap=null,touchBox=false,touchHints=0
// Rectangle de sélection au doigt : armé par son bouton, pour un seul tracé.
function armBox(on){
 touchBox=on
 $('selectBy').classList.toggle('active',on);$('selectBy').setAttribute('aria-pressed',on)
 if(on)toast('Trace un rectangle autour des pièces.')
}
const pressParts=['pot','button','smallButton','touchPad']
function installTouch(){
 stage.addEventListener('pointerdown',e=>{
  if(touchTap&&e.pointerId!==touchTap.id){touchTap=null;return}
  const finger=e.pointerType==='touch'
  if(!finger&&!touchAssist(e)||e.button>0||schematic||placement||pendingTap||(typeof probe!=='undefined'&&probe)||(typeof junctionPick!=='undefined'&&junctionPick)||(typeof meterMode!=='undefined'&&meterMode)||viewOnly)return
  // Le bouton de la main peut être caché sur téléphone : on n'y reste pas bloqué.
  if(mode==='pan'&&!$('pan').offsetWidth)$('select').click()
  if(mode!=='select'&&!drawing)return
  const onPin=e.target.closest('.pin')?.dataset.key||'',near=pinsNear(e.clientX,e.clientY),body=e.target.closest('[data-id]')?.dataset.id||''
  if(drawing){
   // Pendant un fil : toucher vise une borne, glisser fait défiler le montage.
   e.stopImmediatePropagation();e.preventDefault()
   touchTap={id:e.pointerId,x:e.clientX,y:e.clientY,near,draw:true,body}
   drag={pan:true,x:e.clientX-dx,y:e.clientY-dy,from:[e.clientX,e.clientY],slop:8}
   stage.setPointerCapture(e.pointerId)
   return
  }
  const close=near[0]?.d<=12?near[0].key:''
  if(e.target.closest('[data-wire]')&&!(near[0]?.d<=6))return
  const p=part(body||(onPin||close).split(':')[0])
  if(!p)return
  const press=running&&pressParts.includes(p.type),own=near.filter(c=>c.key.startsWith(p.id+':')||selected===p.id)
  touchTap={id:e.pointerId,x:e.clientX,y:e.clientY,part:p.id,near:press?[]:own,ready:selected===p.id||!finger&&!!onPin}
 },true)
 stage.addEventListener('pointerup',e=>{
  if(!touchTap||e.pointerId!==touchTap.id)return
  const t=touchTap;touchTap=null
  // Pas de geste en cours (pincement, pièce verrouillée) ou doigt qui a glissé : la suite normale s'en charge.
  if(!drag||drag.slop===0&&e.pointerType==='touch'||drag.moved||Math.hypot(e.clientX-t.x,e.clientY-t.y)>12)return
  const pickNear=()=>t.near.length===1||prefs.touchAssist==='never'?wireFromTouch(t.near[0].key):pinChooser(t.near,t.x,t.y,wireFromTouch)
  if(t.draw){
   e.stopImmediatePropagation();drag=null
   if(t.near.length)return pickNear()
   if(t.body&&part(t.body))return pinList(part(t.body),wireFromTouch)
   drawing.via.push(point(e,true));previewCable()
   return
  }
  if(!t.near.length)return
  if(t.ready){e.stopImmediatePropagation();drag=null;return pickNear()}
  if(touchHints++<2)toast('Glisse pour déplacer. Touche encore une broche pour tirer un fil.')
 },true)
 stage.addEventListener('pointercancel',()=>{touchTap=null},true)
}
