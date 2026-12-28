// Exécute le modèle compilé et livré par le studio, sous la surveillance de wasm-guard.js.
function runNativeChip(bytes,name='module',limits=chipLimits){
 const pins=[],watch=new Map(),meter=chipMeter(name,limits)
 let instance,timer,bar=0
 const mem=()=>instance.exports.memory.buffer
 const read=(addr)=>new DataView(mem()).getUint32(addr,true)
 const dispatch=n=>instance.exports.__indirect_function_table.get(n)
 const env={
  pinInit(ptr,mode){
   const chars=new Uint8Array(mem(),ptr,24)
   const label=new TextDecoder().decode(chars.slice(0,chars.indexOf(0)))
   if(pins.length>=128)throw new ChipLimit(name,'pins','déclare plus de 128 contacts.')
   return pins.push({name:label,mode,value:+(mode===17||mode===2)})-1
  },
  pinRead:i=>pins[i].value,pinWrite:(i,v)=>{pins[i].value=v},
  pinMode:(i,m)=>{pins[i].mode=m;if(m===2)pins[i].value=1},
  pinWatch:(i,addr)=>{watch.set(i,dispatch(read(addr+8)));return 1},
  pinADCRead:i=>pins[i].value,
  timerInit:addr=>{timer={call:dispatch(read(addr+4))};return 1},
  timerStart:(n,delay,repeat)=>Object.assign(timer,{delay,repeat}),
  framebufferInit:()=>1,
  bufferWrite:(id,offset,ptr,size)=>{bar=Array.from(new Uint32Array(mem(),ptr,size/4)).filter(x=>x===0xff88e444).length/8}
 }
 const guarded=guardWasm(bytes,name,limits)
 instance=new WebAssembly.Instance(new WebAssembly.Module(guarded.bytes),{env});meter.attach(instance)
 if(meter.call(instance.exports.__wokwi_api_version_1)!==1)throw Error('Version de module incorrecte.')
 meter.call(instance.exports.chipInit)
 const at=name=>pins.findIndex(p=>p.name===name)
 return {pins,get:name=>pins[at(name)]?.value,set(name,v){
  const i=at(name)
  if(pins[i].value===v)return
  pins[i].value=v;const told=watch.get(i);if(told)meter.call(told,0,i,v)
 },tick(n=1){while(n-->0)meter.call(timer.call,0)},delay:()=>timer?.delay,bar:()=>bar,meter}
}
// Dernière consommation de chaque module, affichée sur la page Natif.
const chipUse=new Map()
function verifyNativeChip(id,py=false){
 const project=testProject(id),files=nativeBundle(project,py)
 const doc=JSON.parse(files['diagram.json']),original=project.parts.find(p=>p.type===id)
 const ref=doc.parts.find(p=>p.id===original.id),key=ref.type.slice(5)
 const x=runNativeChip(files[key+'.chip.wasm'],catalog[id].name)
 chipUse.set(id,x.meter)
 function check(b,why){if(!b)throw Error(catalog[id].name+' · '+why)}
 const back=fromDiagram(doc)
 check(JSON.stringify(back.parts.map(p=>p.type))===JSON.stringify(project.parts.map(p=>p.type)),'modèle modifié')
 check(JSON.stringify(back.wires.map(w=>w.slice(0,2)))===JSON.stringify(project.wires.map(w=>w.slice(0,2))),'brochage modifié')
 const names=JSON.parse(files[key+'.chip.json']).pins
 check(names.length===nativeContacts(original,project).length&&names.every((n,i)=>x.pins[i].name===n),'contacts')
 if(isBoard(original)){
  const output=doc.connections[0][0].split(':')[1]
  check(x.get(output)===1&&x.delay()===500000,'état haut')
  x.tick();check(x.get(output)===0&&x.delay()===500000,'état bas')
  x.tick();check(x.get(output)===1,'reprise')
  return output+' · 1 → 0 → 1 · 500 ms'
 }
 switch(id){
  case 'customChip':
  for(const a of [0,1])for(const b of [0,1]){
   x.set('P1',a);x.set('P2',b);check(x.get('P3')===(a^b),'XOR')
  }
  return 'XOR · 00, 01, 10, 11'
  case 'e22':
  x.set('EN',1);check(!x.get('RDY'),'hors tension')
  x.set('3V3',1);check(x.get('RDY')===1,'activation')
  x.set('EN',0);check(!x.get('RDY'),'désactivation')
  return 'EN → RDY · 0 → 1 → 0'
  case 'motor':
  x.set('IN1',1);x.set('PWM',1);check(!x.bar(),'sans alimentation')
  x.set('VCC',1);check(x.bar()===16,'avant')
  x.set('IN1',0);x.set('IN2',1);check(x.bar()===8,'arrière')
  x.set('PWM',0);check(!x.bar(),'arrêt')
  return 'Marche avant, arrière et arrêt'
  case 'stepper':
  x.set('VCC',1);x.set('DIR',1);x.set('STEP',1);check(x.bar()===2,'avance')
  x.set('DIR',0);check(x.bar()===2,'maintien')
  x.set('STEP',0);x.set('STEP',1);check(x.bar()===1,'retour')
  return 'Front montant · +1 puis −1 pas'
  case 'capacitor':
  x.set('1',1);x.tick(100);check(x.bar()===10,'constante de temps')
  x.tick(500);check(x.bar()===16,'charge')
  x.set('1',0);x.tick(600);check(x.bar()===0,'décharge')
  return '1 kΩ × 100 µF · 10/16 à 100 ms'
 }
 throw Error('Aucun scénario')
}
