// Schéma électrique calculé à partir du montage (points 31, 32 et 35) : réseaux, symboles, placement, tracé.
// Aucun geste ici : plan-edit.js porte les actions. Une pièce déplacée garde sa place dans p.plan = [x, y, rotation].
const planPlates=['half','full','miniBB']
const planSkip=new Set([...planPlates,'jonction','junction','caption','logoMark','remote','ground','supply'])
const planInk='#1f2937',planPaper='#ffffff',planAccent='#6d3df0'
const planPower=/^(VCC|VDD|V\+|3V3|3\.3V|5V|VIN|VBUS|VMOT|VADC|VDD\.2|LED)$/,planGround=/^(GND|VSS|AGND|GND\.\d|VSS\.2)$/
// Bornes de droite des pièces qui ont une entrée et une sortie.
const planRight={inv:/^Q/,and2:/^Q/,or2:/^Q/,xor2:/^Q/,nand2:/^Q/,nor2:/^Q/,xnor2:/^Q/,mux:/^Q/,dff:/Q/,dfr:/Q/,dfsr:/Q/,osc:/^Q/,relay:/^(COM|NO|NC)$/,pixel:/^DOUT/,ring:/^DOUT/,strip:/^DOUT/,gridLed:/^DOUT/,meter:/^DOUT/,maxLed:/^DOUT/,shiftOut:/^Q/,shiftIn:/^Q/,nlsf:/^Q/,mux16:/^I\d/,driver:/^[12][AB]$/,twoAxis:/2/,dualRelay:/^(P|NO|NC)\d/,bar:/^C\d/,keypad:/^C\d/,dip:/a$/,rgb:/^COM$/}
const planGate={inv:'1',and2:'&',or2:'≥1',xor2:'=1',nand2:'&',nor2:'≥1',xnor2:'=1'}
const planNegated=new Set(['inv','nand2','nor2','xnor2'])
const planTwo={res:['1','2'],led:['A','K'],diode:['A','K'],capacitor:['1','2'],inductor:['1','2'],button:['1','2'],smallButton:['1','2'],buzz:['SIG','GND']}

// ── Réseaux ─────────────────────────────────────────────────────────────
// Bornes reliées par les fils, les rangées de plaque et les pattes enfoncées. Un relais ou un bouton n'y joint rien :
// un schéma montre le câblage, pas l'état du moment.
function planNets(){
 const up=new Map(),sockets=new Map()
 const root=k=>{while(up.has(k))k=up.get(k);return k}
 const join=(a,b)=>{a=root(a);b=root(b);if(a!==b)up.set(a,b)}
 for(const p of parts)for(const pin of pins[p.type]||[]){
  if(pin.net)join(p.id+':'+pin.id,p.id+'@'+pinNet(p,pin))
  if(planPlates.includes(p.type)&&!p.explicitOnly)sockets.set(position(p,pin.x,pin.y).join(),p.id+':'+pin.id)
 }
 for(const p of parts)if(!p.explicitOnly&&socketTypes.includes(p.type))for(const pin of layoutPins(p)||[]){
  const hole=sockets.get(position(p,pin.x,pin.y).join());if(hole)join(hole,p.id+':'+pin.id)
 }
 for(const w of wires)join(w[0],w[1])
 const info=new Map()
 const of=k=>{const r=root(k);let n=info.get(r);if(!n)info.set(r,n={root:r,pins:[],kind:'',name:'',color:'',given:''});return n}
 for(const p of parts){
  for(const pin of layoutPins(p)||[]){
   const ref=p.id+':'+pin.id,label=pin.label||pin.id,n=of(ref)
   if(isBoard(p)){
    if(planGround.test(label))n.kind=n.kind==='power'?'short':n.kind||'gnd'
    else if(['3V3','5V','VIN','VBUS','VADC'].includes(label)){n.kind=n.kind==='gnd'?'short':'power';n.volts=label==='VIN'?'VIN':label}
    else n.name=n.name||(pin.num!=null&&/^\d+$/.test(String(pin.port||pin.label||pin.num))?'GPIO '+pin.num:String(pin.port||pin.label||pin.id))
   }else if(p.type==='ground')n.kind=n.kind==='power'?'short':'gnd'
   else if(p.type==='supply'){n.kind=n.kind==='gnd'?'short':'power';n.volts=(p.supply||5).toLocaleString('fr-FR')+' V'}
   if(!planSkip.has(p.type))n.pins.push(ref)
  }
 }
 for(const w of wires){const n=of(w[0]);if(!n.color&&!w[8])n.color=palette[w[2]]||'';if(w[4])n.given=w[4]}
 for(const [ref,name] of Object.entries(typeof lab==='undefined'?{}:lab.names||{}))if(part(ref.split(':')[0]))of(ref).given=name
 let serial=0
 for(const n of info.values())if(!n.name&&n.pins.length>1&&!n.kind)n.name='N'+(++serial)
 return {root,info,of}
}

// ── Symboles ────────────────────────────────────────────────────────────
const planOhms=v=>v>=1e6?(v/1e6).toLocaleString('fr-FR')+' MΩ':v>=1000?(v/1000).toLocaleString('fr-FR')+' kΩ':v+' Ω'
function planValue(p){
 if(p.type==='res')return planOhms(p.value)
 if(p.type==='capacitor')return (p.capacitance||100).toLocaleString('fr-FR')+' µF'
 if(p.type==='inductor')return (p.inductance||10).toLocaleString('fr-FR')+' mH'
 return ''
}
const planLine=pts=>'M'+pts.map(q=>q.join(' ')).join('L')
const planName=p=>{const n=catalog[p.type].name;return n.length>20?n.slice(0,19)+'…':n}
const planPinText=pin=>String(pin.port||pin.label||pin.id)
// Bornes montrées : toutes pour un module, seulement les bornes câblées pour une carte. Les masses d'une carte n'en font qu'une.
function planPins(p,nets){
 const list=layoutPins(p)||[]
 if(planTwo[p.type])return planTwo[p.type].map(id=>{
  const group=['button','smallButton'].includes(p.type)?list.filter(q=>['13','24'][+(id==='2')].includes(q.id)):list.filter(q=>q.id===id)
  const used=group.find(q=>wires.some(w=>w[0]===p.id+':'+q.id||w[1]===p.id+':'+q.id))||group[0]
  return {ref:p.id+':'+used.id,label:id,all:group.map(q=>p.id+':'+q.id)}
 })
 if(!isBoard(p))return list.map(q=>({ref:p.id+':'+q.id,label:planPinText(q),all:[p.id+':'+q.id]}))
 const touched=new Set(wires.flatMap(w=>[w[0],w[1]])),out=[],rails=new Map()
 for(const q of list){
  const ref=p.id+':'+q.id
  if(!touched.has(ref))continue
  const label=q.label||q.id,rail=planGround.test(label)?'GND':planPower.test(label)?label:''
  if(rail){const old=rails.get(rail);if(old){old.all.push(ref);continue}}
  const row={ref,label:rail||planPinText(q),all:[ref],rail,num:q.num}
  if(rail)rails.set(rail,row)
  out.push(row)
 }
 return out
}
// Forme d'une pièce, centrée en 0,0. Chaque borne donne sa place, sa sortie (dir) et son nom.
function planShape(p,list,side={}){
 if(planTwo[p.type]){
  const at=[[-40,0,-1,0],[40,0,1,0]]
  return {two:true,w:40,h:28,pins:list.map((q,i)=>({...q,x:at[i][0],y:0,dx:at[i][2],dy:0}))}
 }
 const up=[],down=[],left=[],right=[],exit=planRight[p.type]
 for(const q of list){
  const id=q.label
  if(isBoard(p)?q.rail&&q.rail!=='GND':planPower.test(id)&&p.type!=='relay')up.push(q)
  else if(isBoard(p)?q.rail==='GND':planGround.test(id))down.push(q)
  else if(isBoard(p)?side[q.ref]==='left':!(exit&&exit.test(q.ref.split(':')[1])))left.push(q)
  else right.push(q)
 }
 const count=Math.max(left.length,right.length),pitch=isBoard(p)?count<=4?80:count<=6?60:count<=10?40:20:20
 // Écart avec la broche du dessus : 20 entre deux broches qui vont au même module, davantage entre deux branches.
 const spots=a=>{let y=0;return a.map((q,i)=>y+=i?q.tight&&q.tight===a[i-1].tight?20:pitch:0)}
 const rows=[spots(left),spots(right)],tall=Math.max(0,...rows.map(r=>r.at(-1)||0))
 const longest=a=>Math.max(0,...a.map(q=>q.label.length)),title=Math.max(tag(p).length*9,isBoard(p)?130:planGate[p.type]?30:planName(p).length*5.8)
 const even=n=>Math.ceil(n/40)*40
 const w=even(Math.max(title+(longest(left)+longest(right))*7.5+36,(Math.max(up.length,down.length)+1)*40,80)),h=even(Math.max(tall+60,60))
 const column=(a,x,dir)=>a.map((q,i)=>{const r=rows[dir>0?1:0];return {...q,x:x+dir*20,y:Math.round((r[i]-r.at(-1)/2)/10)*10,dx:dir,dy:0}})
 const row=(a,y,dir)=>a.map((q,i)=>({...q,x:Math.round((i-(a.length-1)/2)*40/10)*10,y:y+dir*20,dx:0,dy:dir}))
 return {w,h,pins:[...column(left,-w/2,-1),...column(right,w/2,1),...row(up,-h/2,-1),...row(down,h/2,1)]}
}
// Une pièce à deux bornes tourne par quarts ; un bloc se retourne de gauche à droite, pour que ses noms restent lisibles.
function planTurn(shape,rot){
 if(!rot)return shape
 if(!shape.two)return rot===180?{...shape,flipped:true,pins:shape.pins.map(q=>q.dy?q:{...q,x:-q.x,dx:-q.dx})}:shape
 const c=rot===180?-1:0,s=rot===90?1:rot===270?-1:0
 return {...shape,rot,w:s?28:40,h:s?40:28,pins:shape.pins.map(q=>({...q,x:Math.round(q.x*c),y:Math.round(q.x*s),dx:q.dx*c||0,dy:q.dx*s||0}))}
}

// ── Placement automatique ───────────────────────────────────────────────
// La carte est au centre. Chaque pièce se range à côté de celle qui la commande, en face de sa broche.
function planLayout(list,nets){
 const place=new Map(),pinsOf=new Map(list.map(p=>[p.id,planPins(p,nets)])),byId=new Map(list.map(p=>[p.id,p]))
 const signal=ref=>{const n=nets.of(ref);return n.kind?null:n}
 // Broches d'une carte dans l'ordre de ses branches : les fils d'un même module restent côte à côte, sans se croiser.
 const arrange=(p,ids,side)=>{
  const at=q=>{
   const n=signal(q.ref);let best=[1e6,0,'']
   if(n)for(const ref of n.pins){const id=owner(ref),k=ids.indexOf(id);if(k>=0&&k<best[0]){const o=byId.get(id);best=[k,pinsOf.get(id).findIndex(x=>x.all.includes(ref)),planTwo[o.type]||isBoard(o)&&false?'':id]}}
   return best
  }
  const rows=pinsOf.get(p.id).map(q=>({...q,at:at(q)})).sort((a,b)=>a.at[0]-b.at[0]||a.at[1]-b.at[1])
  sides[p.id]={}
  pinsOf.set(p.id,rows.map(({at,...q})=>{if(at[0]<1e6)sides[p.id][q.ref]=side(ids[at[0]]);return {...q,tight:at[2]}}))
 }
 const owner=ref=>ref.split(':')[0],seen=new Set(),sides={}
 const partners=p=>{
  const out=[]
  for(const q of pinsOf.get(p.id)){
   const n=signal(q.ref);if(!n)continue
   for(const ref of n.pins){const o=byId.get(owner(ref));if(o&&o!==p&&!out.some(x=>x.p===o))out.push({p:o,via:q.ref,net:n})}
  }
  return out
 }
 const box=p=>{const s=planShape(p,pinsOf.get(p.id),sides[p.id]);return s.two?{w:120,h:80}:{w:s.w+100,h:s.h+(s.pins.some(q=>q.dy<0)?50:10)+(s.pins.some(q=>q.dy>0)?50:10)+(p.note?40:0)}}
 // Arbre des pièces atteintes depuis une racine, chacune une seule fois, en largeur d'abord.
 const grow=root=>{
  const kids=new Map([[root.id,[]]]),queue=[root];seen.add(root.id)
  while(queue.length){const p=queue.shift();for(const link of partners(p))if(!seen.has(link.p.id)){seen.add(link.p.id);kids.set(link.p.id,[]);kids.get(p.id).push(link);queue.push(link.p)}}
  return kids
 }
 const facing=(p,net,dir)=>{
  // La borne reliée au parent regarde vers lui.
  const s=planShape(p,pinsOf.get(p.id),sides[p.id]),mine=s.pins.filter(q=>nets.of(q.ref)===net&&!q.dy),wrong=mine.filter(q=>Math.sign(q.x)===dir).length
  return wrong>mine.length-wrong?180:0
 }
 function branch(link,dir,kids,parent){
  const p=link.p
  // Une carte reliée à une autre : ses broches communes regardent sa voisine, les autres sont de l'autre côté.
  if(isBoard(p)){const next=kids.get(p.id).map(k=>k.p.id);arrange(p,[parent.id,...next],id=>(id===parent.id)===(dir>0)?'left':'right')}
  const rot=isBoard(p)?0:facing(p,link.net,dir),shape=planTurn(planShape(p,pinsOf.get(p.id),sides[p.id]),rot),b=box(p)
  const pin=shape.pins.find(q=>nets.of(q.ref)===link.net)||{y:0}
  const node={p,rot,shape,b,pinY:pin.y,kids:[]}
  let bottom=-Infinity
  for(const next of kids.get(p.id)){
   const c=branch(next,dir,kids,p),from=shape.pins.find(q=>q.ref===next.via||nets.of(q.ref)===next.net)||{y:0}
   c.y=Math.max(from.y-c.pinY,bottom-c.top);bottom=c.y+c.bottom;node.kids.push(c)
  }
  if(node.kids.length>1){const shift=Math.round(node.kids.reduce((n,c)=>n+c.y,0)/node.kids.length/10)*10;if(Math.abs(shift)>20)for(const c of node.kids)c.y-=shift}
  node.top=Math.min(-b.h/2,...node.kids.map(c=>c.y+c.top));node.bottom=Math.max(b.h/2,...node.kids.map(c=>c.y+c.bottom))
  return node
 }
 const clusters=[],order=[...list].sort((a,b)=>(isBoard(b)?1000:0)+(b===controller()?1000:0)+pinsOf.get(b.id).length-(isBoard(a)?1000:0)-(a===controller()?1000:0)-pinsOf.get(a.id).length)
 for(const root of order){
  if(seen.has(root.id))continue
  const kids=grow(root),links=kids.get(root.id),local=new Map(),widths=[]
  // Une carte bien remplie se partage : la moitié des branches part à gauche.
  const weight=l=>{let n=0;const walk=x=>{n+=box(x.p).h;kids.get(x.p.id).forEach(walk)};walk(l);return n}
  const total=links.reduce((n,l)=>n+weight(l),0),both=isBoard(root)&&total>560&&links.length>1
  let sum=0
  const split={left:[],right:[]}
  for(const l of links){const where=both&&sum>=total/2?'left':'right';split[where].push(l);sum+=weight(l)}
  if(isBoard(root)){
   const near=new Map([...split.left.map(l=>[l.p.id,'left']),...split.right.map(l=>[l.p.id,'right'])])
   arrange(root,[...near.keys()],id=>near.get(id))
  }
  const shape=planShape(root,pinsOf.get(root.id),sides[root.id])
  local.set(root.id,[0,0,0])
  for(const [where,dir] of [['right',1],['left',-1]]){
   let bottom=-Infinity
   const nodes=split[where].map(l=>{const c=branch(l,dir,kids,root),from=shape.pins.find(q=>nets.of(q.ref)===l.net)||{y:0};c.y=Math.max(from.y-c.pinY,bottom-c.top);bottom=c.y+c.bottom;return c})
   if(nodes.length){
    const shift=Math.round(nodes.reduce((n,c)=>n+c.y+(c.top+c.bottom)/2,0)/nodes.length/20)*20
    if(Math.abs(shift)>40)for(const c of nodes)c.y-=shift
   }
   // Colonnes : chacune prend la largeur de sa plus grande pièce.
   const deep=[];const scan=(c,d)=>{deep[d]=Math.max(deep[d]||0,c.b.w);c.kids.forEach(k=>scan(k,d+1))};nodes.forEach(c=>scan(c,0))
   const xs=[];let x=shape.w/2+60;for(const w of deep){xs.push(Math.ceil((x+w/2)/20)*20);x=xs.at(-1)+w/2+40}
   const put=(c,d,y)=>{local.set(c.p.id,[dir*xs[d],Math.round((y+c.y)/10)*10,c.rot]);c.kids.forEach(k=>put(k,d+1,y+c.y))};nodes.forEach(c=>put(c,0,0))
  }
  clusters.push({local,ids:[...local.keys()]})
 }
 // Les groupes sans lien de signal se rangent dessous, de gauche à droite.
 let first=true,rowY=0,rowX=0,rowH=0,left=0
 for(const c of clusters){
  const edge=c.ids.map(id=>{const b=box(byId.get(id)),[x,y]=c.local.get(id);return [x-b.w/2,y-b.h/2,x+b.w/2,y+b.h/2]})
  const x0=Math.min(...edge.map(e=>e[0])),y0=Math.min(...edge.map(e=>e[1])),x1=Math.max(...edge.map(e=>e[2])),y1=Math.max(...edge.map(e=>e[3]))
  let ox=0,oy=0
  if(!first){
   if(rowX+x1-x0>left+900&&rowX>left){rowX=left;rowY+=rowH+20;rowH=0}
   ox=Math.round((rowX-x0)/20)*20;oy=Math.round((rowY-y0)/20)*20;rowX+=x1-x0+20;rowH=Math.max(rowH,y1-y0)
  }else{left=x0;rowX=x0;rowY=y1+40;first=false}
  for(const id of c.ids){const [x,y,r]=c.local.get(id);place.set(id,[x+ox,y+oy,r])}
 }
 return {place,sides,pinsOf}
}
const planBox=(shape,x,y)=>[x-shape.w/2-(shape.pins.some(q=>q.dx<0)?30:10),y-shape.h/2-(shape.two?26:shape.pins.some(q=>q.dy<0)?50:10),x+shape.w/2+(shape.pins.some(q=>q.dx>0)?30:10),y+shape.h/2+(shape.two?26:shape.pins.some(q=>q.dy>0)?50:10)]
const planHit=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3]
// Côté des broches d'une carte quand l'utilisateur a placé les pièces : chaque broche regarde la borne la plus proche,
// et l'ordre de haut en bas suit la hauteur des bornes visées.
function planBoardSides(p,list,nets,where,shapeOf){
 const side={},height={},tight={},[x,y]=where.get(p.id)
 for(const q of list){
  let best=null
  for(const ref of nets.of(q.ref).kind?[]:nets.of(q.ref).pins){
   const id=ref.split(':')[0];if(id===p.id||!where.has(id))continue
   const o=part(id),[ox,oy]=where.get(id),pin=isBoard(o)?{x:0,y:0}:shapeOf(o).pins.find(k=>k.all.includes(ref))||{x:0,y:0},d=Math.hypot(ox-x,oy-y)
   if(!best||d<best.d)best={d,x:ox,y:oy+pin.y,id:planTwo[o.type]?'':id}
  }
  side[q.ref]=best&&best.x<x?'left':'right';height[q.ref]=best?best.y:1e6;tight[q.ref]=best?.id||''
 }
 return {side,list:list.map(q=>({...q,tight:tight[q.ref]})).sort((a,b)=>height[a.ref]-height[b.ref])}
}

// ── Scène ───────────────────────────────────────────────────────────────
let planCache={key:'',scene:null}
// Place, symboles et fils d'une feuille. Une même scène sert tant que rien n'a changé.
function planScene(name=''){
 const key=JSON.stringify([name,parts.map(p=>[p.id,p.type,p.x,p.y,p.rot,p.plan,p.sheet,p.value,p.capacitance,p.inductance,p.columns,p.rowContacts,p.anodeRight,p.active,p.supply,p.ports,p.explicitOnly]),wires.map(w=>[w[0],w[1],w[2],w[4]]),typeof lab==='undefined'?0:lab.names])
 if(planCache.key===key)return planCache.scene
 const nets=planNets(),all=parts.filter(p=>!planSkip.has(p.type)&&catalog[p.type]),shown=all.filter(p=>!name||p.sheet===name)
 const auto=shown.some(p=>!p.plan)?planLayout(shown,nets):null,manual=shown.some(p=>p.plan)
 const where=new Map(),items=[]
 for(const p of shown)if(p.plan)where.set(p.id,p.plan)
 const build=p=>{
  let list=auto?.pinsOf.get(p.id)||planPins(p,nets),side=auto?.sides[p.id]||{}
  if(isBoard(p)&&manual)({side,list}=planBoardSides(p,planPins(p,nets),nets,where,o=>planTurn(planShape(o,planPins(o,nets)),where.get(o.id)[2]||0)))
  const [x,y,rot]=where.get(p.id),shape=planTurn(planShape(p,list,side),rot||0)
  return {p,x,y,rot:rot||0,shape}
 }
 if(!manual)for(const p of shown)where.set(p.id,auto.place.get(p.id))
 else for(const p of shown)if(!p.plan){
  // Pièce ajoutée à un schéma déjà rangé : à côté de sa voisine, sans recouvrir personne.
  const taken=shown.filter(q=>where.has(q.id)).map(q=>{const it=build(q);return planBox(it.shape,it.x,it.y)})
  const near=planPins(p,nets).flatMap(q=>nets.of(q.ref).kind?[]:nets.of(q.ref).pins.map(r=>r.split(':')[0])).find(id=>where.has(id))
  const from=near?where.get(near):[...where.values()].reduce((a,b)=>b[1]>a[1]?b:a,[0,0]),shape=planShape(p,planPins(p,nets))
  let best=[from[0]+160,from[1],0]
  search:for(let r=0;r<40;r++)for(let k=0;k<(r?8:1);k++){
   const a=k*Math.PI/4,x=Math.round((from[0]+160+r*40*Math.cos(a))/20)*20,y=Math.round((from[1]+r*40*Math.sin(a))/20)*20,b=planBox(shape,x,y)
   if(!taken.some(t=>planHit(t,b))){best=[x,y,0];break search}
  }
  where.set(p.id,best)
 }
 for(const p of shown){const it=build(p);it.kinds=Object.fromEntries(it.shape.pins.map(q=>[q.ref,nets.of(q.ref).kind]).filter(([,k])=>k&&k!=='short'));items.push(it)}
 const lines=new Map(),inside=new Set(shown.map(p=>p.id))
 for(const it of items)for(const q of it.shape.pins){
  const n=nets.of(q.ref)
  if(!lines.has(n.root))lines.set(n.root,{net:n,pins:[],paths:[],dots:[],flags:[]})
  lines.get(n.root).pins.push({...q,x:it.x+q.x,y:it.y+q.y,part:it.p.id})
 }
 for(const l of lines.values()){
  const away=l.net.pins.some(r=>!inside.has(r.split(':')[0]))
  l.used=l.pins.length>1||away||l.net.pins.length>1||l.net.kind
  if(!l.net.kind&&away&&l.net.pins.length>1&&l.pins.length)l.flags.push(l.pins[0])
 }
 const routed=[...lines.values()].filter(l=>!l.net.kind&&l.pins.length>1)
 // Schéma rangé à la main : un fil dont aucune borne n'a bougé garde son tracé, sauf si une pièce vient dessus.
 for(const l of routed)l.sign=l.pins.map(q=>q.ref+' '+q.x+' '+q.y).sort().join()
 const old=manual&&planCache.scene?.name===name?new Map([...planCache.scene.lines.values()].filter(l=>l.sign&&l.paths.length).map(l=>[l.sign,l])):null
 planRoute(items,routed,old)
 const edges=items.map(it=>planBox(it.shape,it.x,it.y))
 for(const l of lines.values())for(const pts of l.paths)for(const [x,y] of pts)edges.push([x-10,y-10,x+10,y+10])
 for(const l of lines.values())for(const f of l.flags)edges.push([f.x-110,f.y-16,f.x+110,f.y+16])
 const bounds=edges.length?[Math.min(...edges.map(e=>e[0])),Math.min(...edges.map(e=>e[1])),Math.max(...edges.map(e=>e[2])),Math.max(...edges.map(e=>e[3]))]:[-100,-60,100,60]
 return (planCache={key,scene:{name,items,lines,nets,bounds,where}}).scene
}

// ── Tracé des fils ──────────────────────────────────────────────────────
// Recherche du plus court chemin sur une grille de 10 : jamais à travers une pièce, jamais sur le fil d'un autre réseau.
// Un croisement reste permis, en ligne droite. Sans passage, le réseau prend une étiquette à chaque borne.
function planRoute(items,lines,old){
 if(!lines.length)return
 const C=10,margin=8
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
 for(const it of items){const b=planBox(it.shape,it.x,it.y);x0=Math.min(x0,b[0]);y0=Math.min(y0,b[1]);x1=Math.max(x1,b[2]);y1=Math.max(y1,b[3])}
 x0=Math.floor(x0/C)-margin;y0=Math.floor(y0/C)-margin
 const W=Math.ceil(x1/C)+margin-x0+1,H=Math.ceil(y1/C)+margin-y0+1,cell=(x,y)=>(Math.round(y/C)-y0)*W+Math.round(x/C)-x0
 const wall=new Uint8Array(W*H),slow=new Uint8Array(W*H),hor=new Int32Array(W*H),ver=new Int32Array(W*H)
 const fill=(a,l,t,r,b,v)=>{for(let y=Math.max(0,Math.ceil(t/C)-y0);y<=Math.min(H-1,Math.floor(b/C)-y0);y++)for(let x=Math.max(0,Math.ceil(l/C)-x0);x<=Math.min(W-1,Math.floor(r/C)-x0);x++)a[y*W+x]=Math.max(a[y*W+x],v)}
 const index=new Map(lines.map((l,i)=>[l.net.root,i+1]))
 for(const it of items){
  const {w,h,two}=it.shape
  fill(wall,it.x-w/2-(two?0:9),it.y-h/2-(two?0:9),it.x+w/2+(two?0:9),it.y+h/2+(two?0:9),1)
  if(two)fill(slow,it.x-(it.shape.rot%180?16:34),it.y-(it.shape.rot%180?20:28),it.x+(it.shape.rot%180?80:34),it.y+(it.shape.rot%180?20:28),6)
  // Symbole de masse ou d'alimentation au bout d'une borne : la place reste libre.
  for(const q of it.shape.pins){const n=it.kinds?.[q.ref];if(n){const X=it.x+q.x,Y=it.y+q.y;fill(slow,X-16+(q.dx>0?10:q.dx<0?-10:0),Y-(n==='gnd'?0:30),X+16+(q.dx>0?10:q.dx<0?-10:0),Y+(n==='gnd'?30:0),12)}}
 }
 // Bornes : leur case et leur patte appartiennent à leur réseau.
 for(const it of items)for(const q of it.shape.pins){
  const c=cell(it.x+q.x,it.y+q.y),n=lines.find(l=>l.pins.some(k=>k.ref===q.ref)),v=n?index.get(n.net.root):-1
  wall[c]=0;hor[c]=ver[c]=v
 }
 const cost=new Float64Array(W*H*4),from=new Int32Array(W*H*4),mark=new Int32Array(W*H*4)
 const step=[1,W,-1,-W]
 let stamp=0
 function search(start,dir,goal,me,box){
  stamp++
  const heap=[],push=(f,s)=>{let i=heap.length;heap.push([f,s]);while(i){const u=(i-1)>>1;if(heap[u][0]<=f)break;heap[i]=heap[u];i=u}heap[i]=[f,s]}
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){let i=0;for(;;){let k=2*i+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[k][0]>=last[0])break;heap[i]=heap[k];i=k}heap[i]=last}return top}
  const guess=c=>{const x=c%W,y=(c-x)/W;return Math.max(0,box[0]-x,x-box[2])+Math.max(0,box[1]-y,y-box[3])}
  const s0=start*4+dir;cost[s0]=0;from[s0]=-1;mark[s0]=stamp;push(guess(start),s0)
  let tries=0
  while(heap.length&&tries++<160000){
   const [f,s]=pop(),c=s>>2,d=s&3
   if(f>cost[s]+guess(c)+1e-9)continue
   if(goal.has(c)&&c!==start){const out=[];for(let k=s;k>=0;k=from[k])out.push(k>>2);return out.reverse()}
   const busy=hor[c]&&hor[c]!==me||ver[c]&&ver[c]!==me
   for(let n=0;n<4;n++){
    if((n+2)%4===d||busy&&n!==d||c===start&&n!==dir)continue
    const x=c%W,to=c+step[n]
    if(n===0&&x===W-1||n===2&&x===0||to<0||to>=W*H||wall[to]&&!goal.has(to))continue
    const along=n%2?ver:hor,cross=n%2?hor:ver
    if(along[to]&&along[to]!==me)continue
    const extra=1+(n===d?0:5)+(cross[to]&&cross[to]!==me?7:0)+slow[to],k=to*4+n,g=cost[s]+extra
    if(mark[k]===stamp&&cost[k]<=g)continue
    mark[k]=stamp;cost[k]=g;from[k]=s;push(g+guess(to),k)
   }
  }
  return null
 }
 // Fils gardés du dessin précédent.
 const free=lines.filter(l=>{
  const was=old?.get(l.sign);if(!was||was.cut)return true
  const cells=[]
  for(const pts of was.paths)for(let i=1;i<pts.length;i++){
   const [a,b]=[pts[i-1],pts[i]],flat=a[1]===b[1],n=Math.round(Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))/C)
   for(let k=0;k<=n;k++){const c=cell(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n);if(wall[c]||(flat?hor:ver)[c]&&(flat?hor:ver)[c]!==index.get(l.net.root))return true;cells.push([c,flat])}
  }
  for(const [c,flat] of cells)(flat?hor:ver)[c]=index.get(l.net.root)
  l.paths=was.paths;l.dots=was.dots;return false
 })
 const span=l=>{const xs=l.pins.map(q=>q.x),ys=l.pins.map(q=>q.y);return Math.max(...xs)-Math.min(...xs)+Math.max(...ys)-Math.min(...ys)}
 for(const l of free.sort((a,b)=>span(a)-span(b))){
  const me=index.get(l.net.root),tree=new Set(),degree=new Map(),left=[...l.pins].sort((a,b)=>a.x-b.x||a.y-b.y)
  const edge=(a,b)=>{for(const [u,v] of [[a,b],[b,a]]){if(!degree.has(u))degree.set(u,new Set());degree.get(u).add(v)}}
  const cellOf=q=>cell(q.x,q.y),dirOf=q=>q.dx>0?0:q.dy>0?1:q.dx<0?2:3
  const failed=[]
  let first=true
  while(left.length){
   const q=left.shift(),start=cellOf(q)
   if(!first&&tree.has(start))continue
   const goal=first?new Set(left.map(cellOf)):tree
   if(!goal.size)break
   let bx=[Infinity,Infinity,-Infinity,-Infinity];for(const c of goal){const x=c%W,y=(c-x)/W;bx=[Math.min(bx[0],x),Math.min(bx[1],y),Math.max(bx[2],x),Math.max(bx[3],y)]}
   const way=search(start,dirOf(q),goal,me,bx)
   if(!way){failed.push(q);if(first&&left.length>1)continue;if(first)failed.push(...left.splice(0));continue}
   first=false
   for(let i=0;i<way.length;i++){
    tree.add(way[i])
    if(i){edge(way[i-1],way[i]);const flat=Math.abs(way[i]-way[i-1])===1;for(const c of [way[i-1],way[i]])if(flat)hor[c]=hor[c]&&hor[c]!==me?hor[c]:me;else ver[c]=ver[c]&&ver[c]!==me?ver[c]:me}
   }
   const pts=way.map(c=>[(c%W+x0)*C,(Math.floor(c/W)+y0)*C]);l.paths.push(simplifyPath(pts))
  }
  for(const [c,set] of degree)if(set.size>2)l.dots.push([(c%W+x0)*C,(Math.floor(c/W)+y0)*C])
  if(failed.length){l.cut=true;for(const q of failed)if(!l.flags.includes(q))l.flags.push(q);const kept=l.pins.find(q=>!failed.includes(q));if(kept&&!l.flags.includes(kept))l.flags.push(kept)}
 }
}

// ── Dessin ──────────────────────────────────────────────────────────────
const planText=(x,y,t,size=12,color=planInk,anchor='middle',more='')=>`<text x="${x}" y="${y}" font-family="Inter,Arial,sans-serif" font-size="${size}" fill="${color}" text-anchor="${anchor}" ${more}>${esc(t)}</text>`
function planSymbol(p,rot){
 const ink=planInk,t=p.type
 let s=''
 if(t==='res')s=rect(-20,-8,40,16,planPaper,0,'stroke="'+ink+'" stroke-width="2"')
 else if(t==='led'||t==='diode'){
  s=path('M-40 0H-10M10 0H40',ink,2)+'<path class="planGlow" d="M-10-12V12L10 0Z" fill="'+(t==='led'?p.color:planPaper)+'" fill-opacity="'+(t==='led'?.18:1)+'" stroke="'+ink+'" stroke-width="2" stroke-linejoin="round"/>'+path('M10-12V12',ink,2)
  if(t==='led')s+=path('M-2-14l7-9m0 5v-5h-5M6-12l7-9m0 5v-5h-5',ink,1.5)
 }
 else if(t==='capacitor')s=path('M-40 0H-4M4 0H40M-4-13V13M4-13V13',ink,2)
 else if(t==='inductor')s=path('M-40 0H-20a5 5 0 0 1 10 0a5 5 0 0 1 10 0a5 5 0 0 1 10 0a5 5 0 0 1 10 0H40',ink,2)
 else if(t==='button'||t==='smallButton')s=path('M-40 0H-14M14 0H40',ink,2)+'<path class="planContact" d="M-14 0L12-14" stroke="'+ink+'" stroke-width="2" stroke-linecap="round" fill="none"/>'+path('M0-9V-20M-7-20H7',ink,2)+dot(-14,0,2.6,ink)+dot(14,0,2.6,ink)
 else if(t==='buzz')s=path('M-40 0H-12M12 0H40',ink,2)+path('M-12-12H12V12H-12Z',ink,2)+path('M-5 5V-5H0L6-9V9L0 5Z',ink,1.6)
 if(t==='res')s=path('M-40 0H-20M20 0H40',ink,2)+s
 return '<g transform="'+(rot===180?'scale(-1 1)':'rotate('+rot+')')+'">'+s+'</g>'
}
function planPart(it){
 const {p,shape}=it,name=tag(p),label=planValue(p),chosen=typeof selected!=='undefined'&&selected===p.id
 let s=''
 if(shape.two){
  const flat=!(shape.rot%180)
  s=planSymbol(p,shape.rot||0)
  s+=flat?planText(0,p.type==='led'||/utton/.test(p.type)?-28:-20,name,12,planInk,'middle','font-weight="700"')+(label?planText(0,26,label,12,'#475569'):''):planText(20,-3,name,12,planInk,'start','font-weight="700"')+(label?planText(20,13,label,12,'#475569','start'):'')
 }else{
  const {w,h}=shape
  s=rect(-w/2,-h/2,w,h,isBoard(p)?'#f5f3ff':planPaper,4,'stroke="'+planInk+'" stroke-width="2"')
  const gate=planGate[p.type],edge=d=>Math.max(0,...shape.pins.filter(q=>q.dx===d).map(q=>Math.min(10,q.label.length)*6)),mid=Math.round((edge(-1)-edge(1))/2)
  s+=planText(mid,gate?6:-2,gate||name,gate?18:13,planInk,'middle','font-weight="700"')+(gate?planText(-w/2,-h/2-7,name,11,'#475569','start'):planText(mid,14,planName(p),11,'#475569'))
  for(const q of shape.pins){
   const text=q.label.slice(0,10)
   s+=path('M'+(q.x-q.dx*20)+' '+(q.y-q.dy*20)+'L'+q.x+' '+q.y,planInk,2)
   if(q.dy)s+=planText(q.x,q.y-q.dy*(q.dy<0?33:26),text,10,'#334155')
   else s+=planText(q.x-q.dx*25,q.y+4,text,10.5,'#334155',q.dx<0?'start':'end')
   if(planNegated.has(p.type)&&/^Q/.test(q.ref.split(':')[1]))s+=dot(q.x-q.dx*16,q.y,4,planPaper,'stroke="'+planInk+'" stroke-width="2"')
  }
 }
 const b=shape.two?[-42,-30,84,60]:[-shape.w/2,-shape.h/2,shape.w,shape.h]
 const ring=chosen?rect(b[0]-6,b[1]-6,b[2]+12,b[3]+12,'none',6,'stroke="'+planAccent+'" stroke-width="2" stroke-dasharray="5 4"'):''
 const speech=partLabel(p)+(label?', '+label:'')+'. '+shape.pins.length+' borne'+(shape.pins.length>1?'s':'')
 return '<g data-plan="'+esc(p.id)+'" class="planPart" transform="translate('+it.x+' '+it.y+')" tabindex="0" role="button" aria-pressed="'+chosen+'" aria-label="'+esc(speech)+'">'+rect(...b,'transparent')+ring+s+(p.note?planText(0,(shape.two?40:shape.h/2+(shape.pins.some(q=>q.dy>0)?64:18)),p.note,11,'#6d3df0'):'')+'</g>'
}
// Masse et alimentation : un symbole à chaque borne, sans long fil.
function planRail(q,net){
 const c=net.kind==='gnd'?'#111827':'#b42318',x=q.x+(q.dx?q.dx*10:0)
 let s=q.dx?path('M'+q.x+' '+q.y+'H'+x,c,2):''
 if(net.kind==='gnd'){const y=q.dy<0?q.y:q.y;s+=path('M'+x+' '+y+'v12m-10 0h20m-16 5h12m-8 5h4',c,2)}
 else s+=path('M'+x+' '+q.y+'v-12m-6 0l6-8l6 8Z',c,2)+planText(x,q.y-25,net.given||net.volts||'V+',11,c,'middle','font-weight="700"')
 return s
}
function planFlag(q,net,far){
 const name=(net.given||net.name).slice(0,14),w=name.length*7+18,dir=q.dx||1,x=q.x+(q.dx?0:0),y=q.y
 const body='M'+x+' '+y+'l'+dir*8+'-10h'+dir*w+'v20h'+-dir*w+'Z'
 return '<path d="'+body+'" fill="#eef2ff" stroke="#4338ca" stroke-width="1.6" stroke-linejoin="round"/>'+planText(x+dir*(8+w/2),y+4,name,11,'#312e81','middle','font-weight="700"')+(far?planText(x+dir*(8+w/2),y+24,far.slice(0,22),10,'#4338ca'):'')
}
function planArt(name=''){
 const scene=planScene(name)
 if(!scene.items.length)return planText(0,0,parts.length&&name?'Aucune pièce sur cette feuille.':'Ajoute une carte ou un composant.',18)
 let nets='',ends='',symbols=scene.items.map(planPart).join('')
 for(const l of scene.lines.values()){
  const n=l.net,chosen=typeof planNet!=='undefined'&&planNet===n.root
  if(n.kind&&n.kind!=='short'){for(const q of l.pins)nets+='<g data-plan-net="'+esc(n.root)+'" class="planNet">'+planRail(q,n)+'</g>';continue}
  const color=n.kind==='short'?'#dc2626':n.color||'#0f766e'
  if(l.paths.length||l.flags.length){
   const label=n.given||''
   let long=null,size=0
   for(const pts of l.paths)for(let i=1;i<pts.length;i++){const d=Math.abs(pts[i][0]-pts[i-1][0]);if(d>size){size=d;long=[(pts[i][0]+pts[i-1][0])/2,pts[i][1]]}}
   const elsewhere=name?[...new Set(n.pins.map(r=>part(r.split(':')[0])).filter(p=>p&&p.sheet!==name).map(p=>p.sheet||'sans feuille'))].join(', '):''
   nets+='<g data-plan-net="'+esc(n.root)+'" class="planNet'+(chosen?' chosen':'')+'" tabindex="0" role="button" aria-label="'+esc('Liaison '+(n.given||n.name)+', '+n.pins.length+' bornes')+'">'+l.paths.map(pts=>path(planLine(pts),'transparent',14)+(chosen?path(planLine(pts),'#c4b5fd',8):'')+path(planLine(pts),color,2.4,'class="planWire"')).join('')+l.dots.map(([x,y])=>dot(x,y,4,color)).join('')+l.flags.map(q=>planFlag(q,n,elsewhere&&'→ '+elsewhere)).join('')+(label&&long?planText(long[0],long[1]-6,label,11,planInk,'middle','font-weight="700" paint-order="stroke" stroke="#fff" stroke-width="4"'):'')+'</g>'
  }
 }
 const from=typeof planStart!=='undefined'?planStart:''
 for(const it of scene.items)for(const q of it.shape.pins){
  const x=it.x+q.x,y=it.y+q.y,used=scene.lines.get(scene.nets.root(q.ref))?.used
  ends+='<g transform="translate('+x+' '+y+')">'+(from===q.ref?dot(0,0,9,'none','stroke="'+planAccent+'" stroke-width="3"'):used?'':dot(0,0,3.4,planPaper,'stroke="#64748b" stroke-width="1.6"'))+dot(0,0,9,'transparent','class="pin" data-key="'+esc(q.ref)+'" data-terminal="'+esc(q.ref)+'" data-name="'+esc(pinLabel(q.ref))+'"')+'</g>'
 }
 return nets+symbols+ends
}
// Image seule, à la taille du dessin, pour l'impression et l'export.
function planSVG(name=''){
 const [a,b,c,d]=planScene(name).bounds,m=24
 return '<svg xmlns="http://www.w3.org/2000/svg" class="drawing" viewBox="'+[a-m,b-m,c-a+2*m,d-b+2*m].map(Math.round).join(' ')+'">'+planArt(name)+'</svg>'
}
const planSheets=()=>[...new Set(parts.map(p=>p.sheet).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'))
