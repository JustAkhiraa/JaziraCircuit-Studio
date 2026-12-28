// Résolution du circuit à un instant : condensateurs, creux de tension, et dernier calcul valable.
// Une partie du circuit, assemblé par network() (electric.js). « cx » réunit ce que les parties partagent.
function circuitSolve(cx){
 const {lostPart,capState,root,prepared,config}=cx
 const currents={}
 // Condensateurs : le pas est coupé en deux jusqu'à ce que deux calculs s'accordent à 2 mV, puis les deux sont combinés.
 // Sans cela, une charge plus rapide que le pas d'une milliseconde serait faussée. Avec une bobine, un seul pas.
 const storing=parts.filter(p=>p.type==='capacitor'&&!lostPart(p)).map(p=>p.id),simple=!storing.length||parts.some(p=>p.type==='inductor')
 function settled(fixed,opts){
  const at=s=>storing.map(id=>s[id]?.v),from=Math.min(cx.clock,...storing.map(id=>capState[id]?.t??cx.clock))
  if(simple||cx.clock-from<1e-4)return calculateCircuit(fixed,root,cx.clock,capState,opts)
  const move=(state,a,b,depth)=>{
   const one={...state},half={...state},mid=(a+b)/2
   calculateCircuit(fixed,root,b,one,opts);calculateCircuit(fixed,root,mid,half,opts)
   calculateCircuit(fixed,root,b,half,opts)
   const x=at(one),y=at(half),gap=Math.max(0,...x.map((v,i)=>Math.abs(v-y[i])||0))
   if(gap>.002&&depth<9)return move(move(state,a,mid,depth+1),mid,b,depth+1)
   for(const [i,id] of storing.entries())if(Number.isFinite(x[i])&&Number.isFinite(y[i])&&half[id])half[id]={v:2*y[i]-x[i],t:b}
   return half
  }
  Object.assign(capState,move({...capState},from,cx.clock,0))
  return calculateCircuit(fixed,root,cx.clock,capState,opts)
 }
 let lastGood=null
 function solve(){
  let {fixed,extra}=prepared(),opts={extra},key=JSON.stringify([...fixed])+'@'+cx.clock
  if(cx.stamp===key&&cx.cache)return cx.cache
  cx.stamp=key
  const old=Object.assign({},capState)
  cx.cache=settled(fixed,opts)
  cx.ratio=1
  if(config.internalR>0){
   const unloaded=fixed,nominal=Math.max(1,...unloaded.values())
   let lo=0,hi=1
   for(let j=0;j<14;j++){
    const k=(lo+hi)/2
    fixed=new Map([...unloaded].map(([n,v])=>[n,v*k]))
    const drop=calculateCircuit(fixed,root,cx.clock,{...old},opts).total*config.internalR
    if(drop>nominal*(1-k))hi=k;else lo=k
   }
   Object.assign(capState,old)
   cx.cache=settled(fixed,opts)
   cx.api.physical.sag=nominal*(1-lo)
  }
  if(config.limit&&cx.cache.total*1000>config.limit){
   const reduced=r=>new Map([...fixed].map(([k,v])=>[k,v*r]))
   let lo=0,hi=1
   for(let j=0;j<20;j++){
    cx.ratio=(lo+hi)/2
    if(calculateCircuit(reduced(cx.ratio),root,cx.clock,{...old},opts).total*1000>config.limit)hi=cx.ratio;else lo=cx.ratio
   }
   Object.assign(capState,old)
   cx.cache=settled(reduced(lo),opts)
  }
  // Point 39 : un calcul instable garde la dernière mesure exploitable, avec son heure.
  const doubt=[...new Set([...(cx.cache.unstable||[]),...(cx.cache.bad||[])])]
  if(doubt.length){
   cx.api.physical.unstable={ids:doubt,since:cx.api.physical.unstable?.since??cx.clock,at:cx.clock,lastGood:lastGood?.at??null}
   if(lastGood)cx.cache={...lastGood.result,stale:true}
  }else{cx.api.physical.unstable=null;lastGood={at:cx.clock,result:cx.cache}}
  Object.assign(currents,cx.cache.currents)
  return cx.cache
 }
 Object.assign(cx,{currents,solve,storing})
}
