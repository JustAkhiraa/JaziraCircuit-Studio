// Insérer une pièce à deux bornes au milieu d'un fil (point 24) et faisceaux de fils (point 26). Aucun accès à la page.
// Bornes d'entrée et de sortie, dans le sens du courant pour les pièces qui ont un sens.
const seriesPins={
 res:['1','2'],led:['A','K'],button:['1','2'],smallButton:['1','2'],toggle:['1','2'],buzz:['SIG','GND'],
 capacitor:['1','2'],diode:['A','K'],inductor:['1','2']
}
const seriesWays=new Set(['led','diode','buzz'])
const seriesValues={res:{value:220},led:{color:'#ff6b69'},capacitor:{capacitance:100},inductor:{inductance:100}}
const canInsert=type=>Object.hasOwn(seriesPins,type)
// Côté d'un fil, une fois le fil coupé : « bas » s'il rejoint la masse, « haut » s'il rejoint une alimentation ou une sortie.
function wireSides(index){
 const cut=wires[index],kept=wires;wires=wires.filter((w,i)=>i!==index)
 try{
  const net=network(new Set()),low=new Set(),high=new Set(),strong=new Set()
  for(const p of parts)for(const pin of pins[p.type]||[]){
   const label=String(pin.label||pin.net||pin.name||''),r=()=>net.root(p.id+':'+pin.id)
   if(p.type==='ground'||(isBoard(p)||p.type==='supply')&&/^A?GND/.test(label))low.add(r())
   else if(p.type==='supply'||isBoard(p)&&/^(?:5V|3V3|3\.3V|VIN|VBUS|VSYS|VCC)/.test(label))strong.add(r())
   else if(isBoard(p)&&pin.num!=null)high.add(r())
  }
  return [0,1].map(i=>{const r=net.root(cut[i]);return low.has(r)?'bas':strong.has(r)||high.has(r)?'haut':''})
 }finally{wires=kept}
}
// Le courant va-t-il de l'arrivée vers le départ ? Vrai seulement si le montage le montre.
function wireBackwards(index){const [a,b]=wireSides(index);return a==='bas'&&b!=='bas'||!a&&b==='haut'}
// Place sur le tracé : point le plus proche, direction du morceau, coudes d'avant et d'après.
function wireSpot(index,xy){
 const w=wires[index],path=wirePoints(w,wireScene()),near=(q)=>{
  let best=null
  for(let i=0,run=0;i+1<path.length;i++){
   const [a,b]=[path[i],path[i+1]],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(!len)continue
   const k=Math.max(0,Math.min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dy)/len/len)),at=[a[0]+k*dx,a[1]+k*dy],far=Math.hypot(q[0]-at[0],q[1]-at[1])
   if(!best||far<best.far-.01)best={far,at,run:run+k*len,dir:Math.abs(dx)>=Math.abs(dy)?dx>=0?0:180:dy>=0?90:270,len}
   run+=len
  }
  return best
 }
 const middle=()=>{const total=path.slice(1).reduce((s,b,i)=>s+Math.hypot(b[0]-path[i][0],b[1]-path[i][1]),0);let left=total/2;for(let i=0;i+1<path.length;i++){const d=Math.hypot(path[i+1][0]-path[i][0],path[i+1][1]-path[i][1]);if(left<=d&&d)return [path[i][0]+(path[i+1][0]-path[i][0])*left/d,path[i][1]+(path[i+1][1]-path[i][1])*left/d];left-=d}return path[0]}
 const spot=near(xy||middle());if(!spot)return {at:endpoint(w[0]),dir:0,before:[],after:[]}
 const via=(w[3]||[]).map(pt=>[pt,near(pt).run])
 return {...spot,before:via.filter(v=>v[1]<spot.run).map(v=>v[0]),after:via.filter(v=>v[1]>=spot.run).map(v=>v[0])}
}
// Coupe le fil et raccorde les deux bornes de la pièce. Rend la pièce posée. L'appelant enregistre l'étape avant.
function insertOnWire(type,index,xy,extra={}){
 const w=wires[index];if(!w||!canInsert(type))return null
 const spot=wireSpot(index,xy),back=seriesWays.has(type)&&wireBackwards(index),[one,two]=back?[...seriesPins[type]].reverse():seriesPins[type]
 const p={type,id:idFor(),x:0,y:0,...structuredClone(seriesValues[type]||{}),...extra,rot:0},pin=id=>pins[type].find(k=>k.id===id),a=pin(one),b=pin(two)
 // La pièce s'aligne sur le fil : sa première borne regarde le départ.
 const own=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?b.x>=a.x?0:180:b.y>=a.y?90:270
 const rot=(spot.dir-own+360)%360;if(rot)p.rot=rot;else delete p.rot
 const [mx,my]=position({...p,x:0,y:0},(a.x+b.x)/2,(a.y+b.y)/2);p.x=Math.round(spot.at[0]-mx);p.y=Math.round(spot.at[1]-my)
 parts.push(p)
 const half=(from,to,via)=>{const q=[from,to,w[2],via,w[4]||'',w[5]||'',w[6]??prefs.orthogonal];if(w[9]){q[7]=undefined;q[8]=false;q[9]=true}return q}
 wires.splice(index,1,half(w[0],p.id+':'+one,spot.before),half(p.id+':'+two,w[1],spot.after))
 return p
}

// ── Faisceaux ──────────────────────────────────────────────────────────
// Rôle d'un fil, d'après la borne de la carte ou du module qu'il touche.
function wireBus(w){
 const names=[],kinds=new Set()
 for(const ref of w.slice(0,2)){
  const [id,key]=ref.split(':'),p=part(id),pin=p&&(pins[p.type]||[]).find(k=>k.id===key);if(!pin||['full','half','miniBB'].includes(p.type))continue
  names.push(String(pin.label||pin.name||pin.id).toUpperCase())
  if(isBoard(p))for(const j of pinJobs(p.type,pin))if(j.main)kinds.add(j.kind+' '+j.text)
 }
 const has=re=>names.some(n=>re.test(n))
 if(has(/^(?:A?GND|VSS|3V3|3\.3V|5V|VIN|VCC|VDD|VBUS)\b/))return 'Alimentation'
 if(has(/^(?:SDA|SCL)\b/))return 'I²C'
 if(has(/^(?:MOSI|MISO|SCK|SCLK|CLK|DIN|DO|DI|CS|SS|D\/?C|SDI|SDO)\b/)&&[...kinds].some(k=>k.startsWith('spi')))return 'SPI'
 if(has(/^(?:TX|RX|TXD|RXD)\d?\b/)&&[...kinds].some(k=>k.startsWith('uart')))return 'Série'
 return ''
}
// Groupes proposés : au moins deux fils du même bus, sans toucher à un faisceau déjà nommé par l'utilisateur.
function busGroups(){
 const found=new Map()
 wires.forEach((w,i)=>{if(w[5]||w[8])return;const bus=wireBus(w);if(bus)found.set(bus,[...found.get(bus)||[],i])})
 return [...found].filter(([,l])=>l.length>1).map(([name,list])=>({name,list}))
}
// Lignes d'un faisceau et anomalies simples : deux fils identiques, ou un fil dont les deux bouts sont déjà reliés ailleurs.
function bundleLines(name){
 const seen=new Map()
 return wires.map((w,i)=>({w,i})).filter(({w})=>w[5]===name).map(({w,i})=>{
  const key=[w[0],w[1]].sort().join('|'),twin=seen.get(key);seen.set(key,i)
  return {i,from:w[0],to:w[1],color:w[2],bus:wireBus(w),twin:twin!==undefined}
 })
}
