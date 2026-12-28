// Fils du circuit : quelles bornes se touchent, par les fils, les plaques, les boutons et les relais.
// Une partie du circuit, assemblé par network() (electric.js). « cx » réunit ce que les parties partagent.
function circuitWires(cx){
 const {previousState,ignore,pressed}=cx
 const analogCom=new Set()
 const parent=new Map(),outputs=new Map(),sockets=new Map()
 const cards=parts.filter(isBoard),active=controller()
 const gates=parts.filter(p=>logicTable[p.type])
 const memory=previousState?.memory||new Map()
 const states=previousState?.states||new Map()
 const capState=previousState?.capState||{}
 const config=lab
 // Point 33 : un fil à mauvais contact devient une résistance au lieu d'une liaison parfaite.
 // Point 69 : un fil ou une pièce en panne ne touche plus rien, et une borne peut être tirée à la masse ou au plus.
 const broken=w=>wireCut(w),lostPart=p=>faultState.parts.has(p.id)
 const contacts=wires.map((w,i)=>[w,i,contactOhm(w,config)]).filter(([w,i,r])=>r>0&&i!==ignore&&!broken(w))
 const pulls=new Map()
 // Chaque lecture raccourcit le chemin vers la racine : sur 100 LED, le contrôle du câblage passe d'une demi-seconde à quelques millisecondes.
 function root(k){
  let r=k
  while(parent.has(r))r=parent.get(r)
  while(k!==r){const up=parent.get(k);parent.set(k,r);k=up}
  return r
 }
 function join(a,b){
  a=root(a);b=root(b)
  if(a!==b)parent.set(a,b)
 }
 for(const p of parts){
  for(const pin of pins[p.type]||[]){
   const key=p.id+':'+pin.id
   if(pin.net)join(key,p.id+'@'+pinNet(p,pin))
   if(['half','full','miniBB'].includes(p.type)&&!p.explicitOnly)sockets.set(position(p,pin.x,pin.y).join(),key)
   if(p===active&&pin.num!=null)outputs.set(pin.num,key)
  }
  if(p.type!=='mux16')bridgePeripheral(p,join)
  if(p.type==='keypad'&&p.key&&ignore!==-2){
   const n='123A456B789C*0#D'.indexOf(p.key)
   if(n>=0)join(p.id+':R'+(1+Math.floor(n/4)),p.id+':C'+(1+n%4))
  }
  if(pressed.has(p.id))join(p.id+':1',p.id+':2')
  if(p.type==='relay'&&p.closed)join(p.id+':COM',p.id+':NO')
  if(p.type==='relay'&&!p.closed)join(p.id+':COM',p.id+':NC')
 }
 for(const p of parts)if(!p.explicitOnly&&socketTypes.includes(p.type)&&!lostPart(p)){
  for(const pin of layoutPins(p)){
   const socket=sockets.get(position(p,pin.x,pin.y).join())
   if(socket)join(socket,p.id+':'+pin.id)
  }
 }
 wires.forEach((w,i)=>{if(ignore!==i&&!contactOhm(w,config)&&!broken(w))join(w[0],w[1])})
 // Distinguer le côté COM du canal avant de joindre les réseaux, même si ce canal est une alimentation.
 const muxes=parts.filter(p=>p.type==='mux16'&&p.channel>=0)
 for(const p of muxes)for(const [n,contact] of outputs)if(root(contact)===root(p.id+':SIG'))analogCom.add(n)
 for(const p of muxes)bridgePeripheral(p,join)
 for(const p of cards)if(!states.has(p.id))states.set(p.id,{modes:{},level:{},pwm:{}})
 const state=states.get(active?.id)||{modes:{},level:{},pwm:{}}
 Object.assign(cx,{root,cards,states,config,pulls,memory,gates,lostPart,contacts,capState,state,analogCom,outputs})
}
