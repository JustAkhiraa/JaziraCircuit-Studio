// Garde-fou des puces WebAssembly (point 60). Un module ne s'interrompt pas de l'extérieur : le studio relit donc
// son code et y ajoute un compteur d'instructions, vérifié à l'entrée de chaque fonction et à chaque tour de boucle.
// La mémoire est plafonnée dans le module lui-même. Une puce qui dépasse est arrêtée, avec son nom et sa limite.
const chipLimits={steps:2000000,pages:16}
const wasmPage=65536
class ChipLimit extends Error{constructor(name,kind,text){super('Puce « '+name+' » · '+text);this.chip=name;this.kind=kind}}
// Relit le module et rend sa copie surveillée. Refuse ce que le studio ne sait pas mesurer.
function guardWasm(bytes,name='sans nom',limits=chipLimits){
 const refuse=text=>{throw new ChipLimit(name,'module',text)}
 if(bytes.length<8||bytes[0]!==0||bytes[1]!==97||bytes[2]!==115||bytes[3]!==109||bytes[4]!==1)refuse('ce fichier n’est pas un module WebAssembly.')
 let i=8
 const byte=()=>{if(i>=bytes.length)refuse('module incomplet.');return bytes[i++]}
 const u32=()=>{let r=0,s=0,b;do{b=byte();r+=(b&127)*2**s;s+=7}while(b&128&&s<36);return r}
 const skipLeb=()=>{while(byte()&128);}
 const leb=n=>{const o=[];do{let b=n%128;n=Math.floor(n/128);if(n)b|=128;o.push(b)}while(n);return o}
 const signed=n=>{const o=[];while(true){const b=n&127;n>>=7;if(n===0&&!(b&64)||n===-1&&b&64){o.push(b);return o}o.push(b|128)}}
 const text=()=>{const n=u32(),s=new TextDecoder().decode(bytes.subarray(i,i+n));i+=n;return s}
 const sections=[];let importedGlobals=0,globals=0,pages=0
 while(i<bytes.length){
  const id=byte(),size=u32(),end=i+size
  if(end>bytes.length)refuse('module incomplet.')
  const part={id,start:i,end};sections.push(part)
  if(id===2)for(let n=u32();n--;){
   const from=text(),what=text(),kind=byte()
   if(from!=='env'&&from!=='wasi_snapshot_preview1')refuse('importe « '+from+'.'+what+' », inconnu du studio.')
   if(kind===0)u32()
   else if(kind===3){i+=2;importedGlobals++}
   else refuse('importe une mémoire ou une table : le studio ne peut pas la limiter.')
  }
  if(id===4)for(let n=u32();n--;){byte();const flag=byte(),min=u32();if(flag&1)u32();if(min>10000)refuse('table de '+min+' fonctions, trop grande.')}
  if(id===5){
   const n=u32();if(n>1)refuse('plusieurs mémoires.')
   if(n){const flag=byte(),min=u32();if(flag>1)refuse('mémoire partagée ou sur 64 bits, non prise en charge.');part.min=min;part.max=flag&1?u32():Infinity;pages=min
    if(min>limits.pages)throw new ChipLimit(name,'memory','demande '+min*64+' Ko de mémoire au départ. La limite est de '+limits.pages*64+' Ko.')}
  }
  if(id===6){const at=i;globals=u32();i=at}
  i=end
 }
 const fuel=importedGlobals+globals
 // Compteur : fuel -= coût ; si fuel < 0, arrêt immédiat.
 const toll=cost=>[0x23,...leb(fuel),0x41,...signed(cost),0x6b,0x24,...leb(fuel),0x23,...leb(fuel),0x41,0,0x48,0x04,0x40,0x00,0x0b]
 function body(end){
  const locals=i;for(let n=u32();n--;){u32();byte()}
  const cuts=[{at:i,cost:1}],stack=[cuts[0]],out=[]
  while(i<end){
   const op=byte();let where=stack.findLast(x=>x.cost)
   where.cost++
   if(op===2||op===4){skipLeb();stack.push({})}
   else if(op===3){skipLeb();const loop={at:i,cost:1};cuts.push(loop);stack.push(loop)}
   else if(op===0x0b)stack.pop()
   else if(op===0x0c||op===0x0d||op===0x10||op===0x12||op>=0x20&&op<=0x26||op===0xd2)skipLeb()
   else if(op===0x0e){for(let n=u32()+1;n--;)skipLeb()}
   else if(op===0x11||op===0x13){skipLeb();skipLeb()}
   else if(op===0x1c){for(let n=u32();n--;)byte()}
   else if(op>=0x28&&op<=0x3e){skipLeb();skipLeb()}
   else if(op===0x3f||op===0x40)byte()
   else if(op===0x41||op===0x42)skipLeb()
   else if(op===0x43)i+=4
   else if(op===0x44)i+=8
   else if(op===0xd0)byte()
   else if(op===0xfc){
    const sub=u32()
    if(sub>7){if(sub===9||sub===13||sub>=15&&sub<=17)skipLeb();else if(sub===11)skipLeb();else if(sub===8||sub===10||sub===12||sub===14){skipLeb();skipLeb()}else refuse('instruction 0xFC '+sub+' non prise en charge.')}
   }else if(op>0x01&&op<0x1a&&op!==0x05&&op!==0x0f||op>0xc4&&op!==0xd1)refuse('instruction 0x'+op.toString(16).toUpperCase()+' non prise en charge (vectorielle ou parallèle).')
  }
  if(i!==end)refuse('code illisible.')
  let from=locals
  for(const c of cuts){for(;from<c.at;from++)out.push(bytes[from]);out.push(...toll(c.cost))}
  for(;from<end;from++)out.push(bytes[from])
  return out
 }
 const result=[...bytes.subarray(0,8)],emit=(id,data)=>{result.push(id,...leb(data.length));for(const b of data)result.push(b)}
 const globalEntry=[0x7f,0x01,0x41,0x00,0x0b],exportName=[...new TextEncoder().encode('__budget')],exportEntry=[exportName.length,...exportName,0x03,...leb(fuel)]
 let placed=false,exported=false
 for(const s of sections){
  if(!placed&&s.id>6&&s.id!==0){emit(6,[1,...globalEntry]);placed=true}
  if(!exported&&s.id>7&&s.id!==0){emit(7,[1,...exportEntry]);exported=true}
  i=s.start
  if(s.id===5&&s.min!=null){emit(5,[1,1,...leb(s.min),...leb(Math.min(s.max,limits.pages))]);continue}
  if(s.id===6||s.id===7){
   const n=u32(),data=[...leb(n+1)];for(;i<s.end;i++)data.push(bytes[i])
   data.push(...(s.id===6?globalEntry:exportEntry));emit(s.id,data);if(s.id===6)placed=true;else exported=true;continue
  }
  if(s.id===10){
   const data=[],n=u32();data.push(...leb(n))
   for(let k=0;k<n;k++){const size=u32(),code=body(i+size);data.push(...leb(code.length));for(const b of code)data.push(b)}
   emit(10,data);continue
  }
  emit(s.id,bytes.subarray(s.start,s.end))
 }
 return {bytes:Uint8Array.from(result),pages}
}
// Compte d'une puce, avec la plus grosse dépense gardée pour l'affichage. Budget par appel (each), ou par tranche
// de temps : l'appelant rend alors le budget plein avec refill().
function chipMeter(name,limits=chipLimits,each=true){
 let instance=null,inside=0
 const meter={name,limits,calls:0,worst:0,
  attach(x){instance=x;if(!each)x.exports.__budget.value=limits.steps},
  spent(){return instance?Math.max(meter.worst,Math.min(limits.steps,limits.steps-instance.exports.__budget.value)):0},
  refill(){meter.worst=each?meter.worst:meter.spent();instance.exports.__budget.value=limits.steps},
  memory:()=>instance?.exports.memory?.buffer.byteLength||0,
  call(fn,...args){
   const fuel=instance.exports.__budget
   if(each&&!inside)fuel.value=limits.steps
   inside++;meter.calls++
   try{return fn(...args)}
   catch(e){
    if(e instanceof ChipLimit)throw e
    if(fuel.value<0){meter.worst=limits.steps;throw new ChipLimit(name,'steps','arrêtée : plus de '+limits.steps.toLocaleString('fr-FR')+' instructions en '+(each?'un seul appel':'une milliseconde simulée')+'. Une boucle ne se termine peut-être pas.')}
    if(e?.name==='RangeError')throw new ChipLimit(name,'stack','arrêtée : trop d’appels imbriqués.')
    if(e?.name==='RuntimeError')throw new ChipLimit(name,'crash','arrêtée par une erreur interne ('+e.message+').')
    throw e
   }finally{inside--;if(!inside&&fuel.value>=0)meter.worst=Math.max(meter.worst,limits.steps-fuel.value)}
  }}
 return meter
}
