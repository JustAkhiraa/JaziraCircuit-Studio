// Pannes pendant la simulation (point 69) : un fil ou une pièce se débranche, puis revient.
// Une panne : {id, at, for, every, kind, wires, part, end}. Durées en ms ; for = 0 : jusqu'à la fin.
const faultKinds={cut:'Débranché',low:'Débranché et tiré à la masse',high:'Débranché et tiré au plus',flicker:'Faux contact intermittent'}
let faultState={cut:new Set(),parts:new Set(),holds:[],on:new Set(),key:''}
// Période d'une panne : début, durée et répétition.
function faultOpen(f,t){
 if(t<f.at)return false
 const local=f.every>0?(t-f.at)%f.every:t-f.at
 return !(f.for>0&&local>=f.for)
}
// Faux contact : coupures irrégulières de 2 ms, toujours les mêmes d'un essai à l'autre.
const faultOn=(f,t)=>faultOpen(f,t)&&(f.kind!=='flicker'||((Math.imul(Math.floor((t-f.at)/2)+7,2654435761)>>>16)&255)<140)
function clearFaults(){faultState={cut:new Set(),parts:new Set(),holds:[],on:new Set(),key:''}}
// Met à jour les pannes à l'instant t. Rend une clé : si elle change, le câblage doit être relu.
function updateFaults(t){
 const list=lab.faults||[]
 if(!list.length&&!faultState.on.size)return ''
 const next={cut:new Set(),parts:new Set(),holds:[],on:new Set(),key:''},active=[]
 for(const f of list){
  const open=faultOpen(f,t),was=faultState.on.has(f.id)
  if(open)next.on.add(f.id)
  if(open!==was){
   const text=(open?'Panne · ':'Rétabli · ')+faultText(f)
   // Pendant un diagnostic de carte, la panne ne s'écrit nulle part : il faut la trouver.
   if(!(typeof exoHides==='function'&&exoHides())){
    if(typeof io!=='undefined'&&io?.trace)io.trace.marks.push({t,kind:open?'fault':'back',text,id:f.id})
    if(typeof logEvents!=='undefined')logEvents.push({t,text})
   }
  }
  if(!faultOn(f,t))continue
  active.push(f.id)
  if(f.part)next.parts.add(f.part)
  for(const w of f.wires||[]){next.cut.add(w);if(f.kind==='low'||f.kind==='high')next.holds.push([f.end||w.split('|')[1],f.kind])}
 }
 next.key=active.join()
 faultState=next
 return next.key
}
const wireCut=w=>faultState.cut.size>0&&(faultState.cut.has(contactKey(w))||faultState.cut.has(w[1]+'|'+w[0]))||faultState.parts.size>0&&w.slice(0,2).some(k=>faultState.parts.has(k.split(':')[0]))
const faultTarget=f=>f.part?(part(f.part)?partLabel(part(f.part)):'pièce retirée du montage'):(f.wires||[]).map(k=>k.split('|').map(faultPin).join(' ↔ ')).join(', ')||'aucun fil'
const faultPin=ref=>part(ref.split(':')[0])?pinLabel(ref):'borne disparue'
const faultText=f=>faultKinds[f.kind].toLowerCase()+' : '+faultTarget(f)
const faultWhen=f=>'à '+traceTime(f.at)+(f.for>0?', pendant '+traceTime(f.for):', jusqu’à la fin')+(f.every>0?', toutes les '+traceTime(f.every):'')
// Une panne qui vise un fil ou une pièce disparus ne fait plus rien : l'écran le signale.
const faultAlive=f=>f.part?!!part(f.part):(f.wires||[]).some(k=>wires.some(w=>contactKey(w)===k||w[1]+'|'+w[0]===k))
function cleanFaults(list){
 const num=(v,max=1e7)=>Number.isFinite(v)?Math.max(0,Math.min(max,v)):0,ref=/^[a-zA-Z][\w-]{0,80}:[\w+.-]{1,48}$/
 return (Array.isArray(list)?list:[]).slice(0,24).filter(f=>f&&Object.hasOwn(faultKinds,f.kind)).map((f,i)=>({
  id:'f'+(i+1),at:num(f.at),for:num(f.for),every:num(f.every),kind:f.kind,
  wires:(Array.isArray(f.wires)?f.wires:[]).filter(k=>typeof k==='string'&&k.split('|').length===2&&k.split('|').every(r=>ref.test(r))).slice(0,20),
  ...(typeof f.part==='string'&&/^[a-zA-Z][\w-]{0,80}$/.test(f.part)?{part:f.part}:{}),
  ...(typeof f.end==='string'&&ref.test(f.end)?{end:f.end}:{})
 })).filter(f=>f.wires.length||f.part)
}
// Mesures avant, pendant et après la première apparition d'une panne.
function faultWindows(f,now){
 const long=f.for>0?f.for:Math.max(200,now-f.at),end=f.for>0?f.at+f.for:now
 return [['avant',Math.max(0,f.at-long),f.at],['pendant',f.at,Math.min(end,now)],['après',end,f.for>0?Math.min(now,end+long):end]]
}
function faultReport(f,src,keys){
 const now=src.to,windows=faultWindows(f,now)
 // Une voie tenue par un bus n'a pas de tension calculée : seuls ses fronts comptent.
 return keys.map(key=>({key,name:traceLabel(key),bus:!!src.trace.ch.get(key)?.owner,cells:windows.map(([when,a,b])=>{
  if(b-a<=0)return {when,empty:true}
  const rows=src.samples.filter(s=>s.t>=a&&s.t<b),v=rows.map(s=>s.values[key]),known=v.filter(Number.isFinite)
  const edges=traceEvents(src.trace,[key],a,b).filter(e=>e.t<b).length
  return {when,from:a,to:b,mean:known.length?known.reduce((x,y)=>x+y,0)/known.length:null,min:known.length?Math.min(...known):null,max:known.length?Math.max(...known):null,floating:v.length?1-known.length/v.length:0,edges}
 })}))
}
// LED : part du temps allumée dans chaque période.
function faultLights(f,src){
 return parts.filter(p=>p.type==='led').map(p=>({name:partLabel(p),cells:faultWindows(f,src.to).map(([when,a,b])=>{
  const rows=src.samples.filter(s=>s.t>=a&&s.t<b&&s.lit)
  return b-a<=0||!rows.length?{when,empty:true}:{when,share:rows.filter(s=>s.lit[p.id]>0).length/rows.length}
 })}))
}
