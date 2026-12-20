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
// Loupe de choix : la zone touchée, agrandie jusqu'à 48 pixels entre deux bornes, et un bouton de 44 pixels sur chacune.
function pinChooser(near,x,y,done){
 $('pinChooser')?.remove()
 const r=stage.getBoundingClientRect(),size=Math.min(300,innerWidth-16,innerHeight*.6)
 const zoom=Math.max(2,Math.min(8,48/Math.max(1,closestGap(near))))
 const vx=x-r.left-size/2/zoom,vy=y-r.top-size/2/zoom
 // Toutes les bornes visibles dans la loupe se touchent, pas seulement les deux plus proches.
 const shown=pinsNear(x,y,size/zoom*.71).filter(c=>{const px=(c.x-r.left-vx)*zoom,py=(c.y-r.top-vy)*zoom;return px>22&&py>22&&px<size-22&&py<size-22}).slice(0,16)
 const box=document.createElement('div')
 box.id='pinChooser';box.setAttribute('role','dialog');box.setAttribute('aria-label','Choisir une borne')
 box.innerHTML='<header><b>Quelle borne ?</b>'+b('chooserClose','Fermer','close')+'</header><div class="lens" style="width:'+size+'px;height:'+size+'px"><svg viewBox="'+[vx,vy,size/zoom,size/zoom].join(' ')+'" aria-hidden="true"><use href="#world"/></svg>'+
  shown.map(c=>{const [id,k]=c.key.split(':'),p=part(id),pin=layoutPins(p).find(q=>q.id===k);return '<button data-key="'+esc(c.key)+'" aria-label="'+esc(pinLabel(c.key))+'" style="left:'+((c.x-r.left-vx)*zoom-22)+'px;top:'+((c.y-r.top-vy)*zoom-22)+'px"><span>'+esc((pin.label||pin.id).slice(0,6))+'</span></button>'}).join('')+'</div><p id="chooserName" aria-live="polite">'+esc(pinLabel(shown[0]?.key||near[0].key))+'</p>'
 document.body.append(box)
 box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-8,x-box.offsetWidth/2))+'px'
 box.style.top=Math.max(8,Math.min(innerHeight-box.offsetHeight-8,y-box.offsetHeight-28))+'px'
 const close=key=>{box.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);if(key!==undefined)done(key)}
 const outside=e=>{if(!box.contains(e.target)){e.stopPropagation();e.preventDefault();close()}}
 const escape=e=>{if(e.key==='Escape'){e.stopPropagation();close()}}
 setTimeout(()=>document.addEventListener('pointerdown',outside,true))
 document.addEventListener('keydown',escape,true)
 box.querySelector('#chooserClose').onclick=()=>close()
 box.querySelectorAll('[data-key]').forEach(btn=>{
  btn.onpointerenter=btn.onfocus=()=>$('chooserName').textContent=btn.getAttribute('aria-label')
  btn.onclick=()=>close(btn.dataset.key)
 })
 box.querySelector('[data-key]')?.focus({preventScroll:true})
}
// Le même geste que toucher une broche sur le canevas : commencer un fil, ou le terminer.
function wireFromTouch(key){
 if(!key||!part(key.split(':')[0]))return
 if(drawing){
  if(key!==drawing.key){remember();wires.push([drawing.key,key,drawing.c,drawing.via,'','',prefs.orthogonal])}
  drawing=null;changed()
 }else{
  selected='';clearGroup();drawing={key,c:wireColor(key),via:[]};render()
  const el=stage.querySelector('.pin[data-key="'+CSS.escape(key)+'"]')
  if(el)wiringHelp(el)
 }
}
let touchTap=null
function installTouch(){
 // Au doigt, la décision attend le relâchement : un deuxième doigt (pincement) annule.
 stage.addEventListener('pointerdown',e=>{
  if(touchTap&&e.pointerId!==touchTap.id){touchTap=null;return}
  if(!touchAssist(e)||e.button>0||schematic||placement||pendingTap||(typeof probe!=='undefined'&&probe)||(typeof junctionPick!=='undefined'&&junctionPick)||(typeof meterMode!=='undefined'&&meterMode)||viewOnly&&!drawing)return
  const onPin=e.target.closest('.pin'),near=pinsNear(e.clientX,e.clientY)
  // Une broche visée à moins de 12 px compte comme touchée ; pendant un fil, tout le cercle de 44 px compte.
  if(!onPin&&!drawing&&!(near[0]?.d<=12))return
  if(!near.length||near.length===1&&onPin&&near[0].key===onPin.dataset.key)return
  e.stopImmediatePropagation();e.preventDefault()
  touchTap={id:e.pointerId,x:e.clientX,y:e.clientY,near}
 },true)
 stage.addEventListener('pointerup',e=>{
  if(!touchTap||e.pointerId!==touchTap.id)return
  const t=touchTap;touchTap=null
  if(Math.hypot(e.clientX-t.x,e.clientY-t.y)>12)return
  e.stopImmediatePropagation()
  if(t.near.length===1)return wireFromTouch(t.near[0].key)
  pinChooser(t.near,t.x,t.y,wireFromTouch)
 },true)
 stage.addEventListener('pointercancel',()=>{touchTap=null},true)
}
