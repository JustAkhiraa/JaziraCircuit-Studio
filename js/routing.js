// Les coudes calculés restent distincts des points imposés par l’utilisateur.
function boundsFor(p){
 const [x,y,w,h]=catalog[p.type].box.split(' ').map(Number)
 const [l,t]=position(p,x,y),[r,b]=position(p,x+w,y+h)
 return [Math.min(l,r),Math.min(t,b),Math.max(l,r),Math.max(t,b)]
}
function outlet(ref){
 const [id,key]=ref.split(':'),p=part(id),[x,y]=endpoint(ref)
 if(['full','half','miniBB'].includes(p.type))return [x,y]
 const box=boundsFor(p),pin=layoutPins(p).find(k=>k.id===key)
 const sides=['left','top','right','bottom']
 let side=pin.side||({led:'bottom',button:pin.x<0?'left':'right',res:pin.x<0?'left':'right',capacitor:pin.x<0?'left':'right',diode:pin.x<0?'left':'right',inductor:pin.x<0?'left':'right'})[p.type]
 const dist=box.map((n,i)=>Math.abs(n-(i%2?y:x)))
 const i=side?(sides.indexOf(side)+(p.rot||0)/90)%4:dist.indexOf(Math.min(...dist))
 const point=[x,y]
 point[i%2]=box[i]+(i<2?-12:12)
 return point
}
function simplifyPath(points){
 const out=[]
 for(const pt of points){
  const b=out.at(-1),a=out.at(-2)
  if(b&&pt[0]===b[0]&&pt[1]===b[1])continue
  if(a&&(a[0]===b[0]&&b[0]===pt[0]||a[1]===b[1]&&b[1]===pt[1]))out.pop()
  out.push(pt)
 }
 return out.length<2?[points[0],points.at(-1)]:out
}
function manualPath(points){
 const out=[points[0]]
 for(const [x,y] of points.slice(1)){
  const [a,b]=out.at(-1),prev=out.at(-2)
  if(a!==x&&b!==y)out.push((prev?prev[1]===b:Math.abs(x-a)>Math.abs(y-b))?[x,b]:[a,y])
  out.push([x,y])
 }
 return simplifyPath(out)
}
// Compare les couloirs aux bords des composants. Les croisements et les
// tronçons communs sont pénalisés séparément des traversées de composants.
function autoRoute(a,b,scene){
 const start=endpoint(a),end=endpoint(b),[x,y]=outlet(a),[u,v]=outlet(b)
 const {boxes,segments}=scene
 // Une patte de LED ou une broche de module peut aussi sortir latéralement.
 const simple=(start[0]===end[0]||start[1]===end[1])
 if(simple&&[a,b].every((ref,i)=>{
  const p=part(ref.split(':')[0]),pt=i?end:start,other=i?start:end,out=outlet(ref)
  if(p.type==='led'&&(p.rot||0)%180===0&&pt[1]===other[1])return true
  return pt.every((v,k)=>(out[k]-v)*(other[k]-v)>0||out[k]===v)
 })&&
    !boxes.some(([l,t,r,d,id])=>![a.split(':')[0],b.split(':')[0]].includes(id)&&Math.max(start[0],end[0])>l&&Math.min(start[0],end[0])<r&&Math.max(start[1],end[1])>t&&Math.min(start[1],end[1])<d))return [start,end]
 const lo=Math.min(x,u)-100,hi=Math.max(x,u)+100,top=Math.min(y,v)-100,bottom=Math.max(y,v)+100
 const near=boxes.filter(([l,t,r,d])=>r>=lo&&l<=hi&&d>=top&&t<=bottom)
 const xs=new Set([Math.round((u+x)/2),x,u]),ys=new Set([Math.round((y+v)/2),y,v])
 for(const [l,t,r,d] of near.slice(0,32)){xs.add(l-12);xs.add(r+12);ys.add(t-12);ys.add(d+12)}
 let best,score=Infinity,shared=false
 // Un tracé reste entre ces bords : les tronçons d'ailleurs ne peuvent pas compter.
 const edge=(list,i,more)=>Math[i](...list,...more),x0=edge(xs,'min',[start[0],end[0]]),x1=edge(xs,'max',[start[0],end[0]]),y0=edge(ys,'min',[start[1],end[1]]),y1=edge(ys,'max',[start[1],end[1]])
 const around=segments.filter(([l,t,r,d])=>r>x0-7&&l<x1+7&&d>y0-7&&t<y1+7)
 function consider(...mid){
  const route=simplifyPath([start,[x,y],...mid,[u,v],end])
  const exits=([a,b],[c,d],x,y)=>(c-a)*(x-a)+(d-b)*(y-b)>0||a===x&&b===y
  let cost=route.length*16
  if(!exits(start,route[1],x,y))cost+=5000
  if(!exits(end,route.at(-2),u,v))cost+=5000
  // Trop long avant même de compter les croisements : inutile d'aller plus loin.
  let least=cost,over=false
  for(let i=1;i<route.length;i++)least+=Math.abs(route[i][0]-route[i-1][0])+Math.abs(route[i][1]-route[i-1][1])
  if(least>=score)return
  for(let i=1;i<route.length;i++){
   const [px,py]=route[i-1],[qx,qy]=route[i],h=py===qy
   const left=Math.min(px,qx),right=Math.max(px,qx),up=Math.min(py,qy),down=Math.max(py,qy)
   cost+=right-left+down-up
   if(cost>=score)return
   for(const [l,t,r,d,id] of near){
    if(i===1&&a.startsWith(id+':')||i===route.length-1&&b.startsWith(id+':'))continue
    if(right>l&&left<r&&down>t&&up<d)cost+=10000
   }
   for(const [l,t,r,d] of around){
    if(h===(t===d)){
     if(h?Math.abs(py-t)<7&&right>l&&left<r:Math.abs(px-l)<7&&down>t&&up<d){cost+=750;over=true}
    }else if(right>l&&left<r&&down>t&&up<d)cost+=130
   }
  }
  if(cost<score){score=cost;best=route;shared=over}
 }
 for(const k of xs)consider([k,y],[k,v])
 for(const k of ys)consider([x,k],[u,k])
 if(score>=Math.abs(x-u)+Math.abs(y-v)+125&&segments.length<300){
  for(const k of [...xs].slice(0,14))for(const j of [...ys].slice(0,14)){
   consider([k,y],[k,j],[u,j]);consider([x,j],[k,j],[k,v])
  }
 }
 // Le meilleur tracé en recouvre un autre : on essaie les couloirs voisins, pour que chaque fil reste visible.
 if(shared&&segments.length<300)for(const d of [9,-9,18,-18,27,-27]){
  for(const k of [x+d,u+d])for(const j of [y,v,y+d,v+d])consider([k,y],[k,j],[u,j])
  for(const k of [y+d,v+d])for(const j of [x,u,x+d,u+d])consider([x,k],[j,k],[j,v])
 }
 return best
}
function wireScene(){
 return {boxes:parts.filter(p=>!['half','full','miniBB'].includes(p.type)).map(p=>[...boundsFor(p),p.id]),segments:[]}
}
function wirePoints(w,scene){
 const [a,b,,via]=w,pts=[endpoint(a),...via,endpoint(b)]
 if(!(w[6]??prefs.orthogonal))return pts
 return via.length?manualPath(pts):autoRoute(a,b,scene)
}
let latestScene,latestRoutes={place:'',keys:[],points:[],ends:[],segments:[]}
// Tracés de tous les fils. Un tracé dépend des pièces et des fils posés avant lui :
// tant que rien ne change jusque-là, celui de l'affichage précédent est repris tel quel.
function routes(){
 const scene=latestScene=wireScene(),old=latestRoutes
 const place=JSON.stringify([prefs.orthogonal,parts.map(p=>[p.id,p.type,p.x,p.y,p.rot,p.anodeRight,p.rowContacts,p.columns,p.ports])])
 const next=latestRoutes={place,keys:[],points:[],ends:[]}
 let same=place===old.place
 wires.forEach((w,i)=>{
  const hidden=w[8]&&selected!=='w'+i,key=hidden?'':JSON.stringify([w[0],w[1],w[3],w[6]??null])
  if(same&&old.keys[i]!==key){same=false;scene.segments=old.segments.slice(0,old.ends[i-1]||0)}
  const pts=hidden?null:same?old.points[i]:wirePoints(w,scene)
  if(pts&&!same)for(let j=1;j<pts.length&&scene.segments.length<320;j++){
   const [a,b]=pts[j-1],[x,y]=pts[j]
   scene.segments.push([Math.min(a,x),Math.min(b,y),Math.max(a,x),Math.max(b,y)])
  }
  next.keys.push(key);next.points.push(pts);next.ends.push(same?old.ends[i]:scene.segments.length)
 })
 if(same)scene.segments=old.segments.slice(0,old.ends[wires.length-1]||0)
 next.segments=scene.segments
 return next.points
}
function cables(){
 const points=routes()
 return wires.map((w,i)=>points[i]?cable(w,i,points[i]):'<g data-wire="'+i+'" style="display:none"></g>').join('')
}
// Pendant un déplacement, seuls les fils des pièces qui bougent sont retracés. Tout est recalculé quand on relâche.
function followCables(ids){
 const scene={boxes:wireScene().boxes,segments:latestScene?.segments||[]},lines=$('wires').children
 wires.forEach((w,i)=>{
  if(!lines[i]||w[8]&&selected!=='w'+i||!w.slice(0,2).some(k=>ids.has(k.split(':')[0])))return
  lines[i].outerHTML=cable(w,i,wirePoints(w,scene))
 })
 latestRoutes.place=''
}
function previewCable(){
 const {key,via,end,c,target}=drawing
 const pts=[endpoint(key),...via,end]
 const route=target&&target!==key?wirePoints([key,target,c,via],latestScene||wireScene()):prefs.orthogonal?manualPath(pts):pts
 $('draft').innerHTML=path(wireD(route),palette[c],3.7,'pointer-events="none"')
}
// Après une rotation, un coude posé à la main peut longer les broches ou traverser la pièce : les fils se cachent alors
// l'un l'autre et paraissent coupés. Ceux-là se retracent. Un fil qui sort encore du bon côté garde ses coudes.
function straightenTurned(ids){
 let n=0
 for(const w of wires){
  if(!w[3]?.length||w[9]||!(w[6]??prefs.orthogonal))continue
  const pts=manualPath([endpoint(w[0]),...w[3],endpoint(w[1])])
  const wrong=[[w[0],pts[0],pts[1]],[w[1],pts.at(-1),pts.at(-2)]].some(([ref,[x,y],[u,v]])=>{
   if(!ids.has(ref.split(':')[0]))return false
   const [a,b]=outlet(ref)
   return (a!==x||b!==y)&&(a-x)*(u-x)+(b-y)*(v-y)<=0
  })
  if(wrong){w[3]=[];n++}
 }
 return n
}
function tidyWires(list=wires){
 if(!list.length)return toast('Aucun fil à redresser.')
 if(schematic)return toast('Passe en vue Câblage pour ranger les fils.')
 remember()
 for(const w of list){if(w[9])continue;w[3]=[];w[6]=true}
 selected='';drawing=null
 changed()
 toast('Tracé recalculé · Annuler pour retrouver les coudes précédents')
}
