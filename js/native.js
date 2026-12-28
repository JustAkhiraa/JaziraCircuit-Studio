// Formats d’échange JaziraCircuit pour l’API Chips. Aucun remplacement de contrôleur.
const nativeProfiles=['pi5','pi4','orange3','orange5','berry','banana0','green','bone','latte','delta','s2','p4','h21','h4','customChip','e22','motor','stepper','capacitor']
function nativeModule(p){return nativeProfiles.includes(p.type)&&!p.rawType}
function nativeChipType(s){
 if(typeof s!=='string')return
 return nativeProfiles.find(t=>new RegExp('^chip-oc'+t.toLowerCase()+'x[0-9]+$').test(s))
}
function nativePort(k){
 return k.id+((k.num!=null?'_GPIO'+k.num:k.net?'_'+k.net:'').replace(/[^a-zA-Z0-9_]/g,''))
}
function compileNative(source,contacts){
 const {out,loop,funcs}=compile(source)
 if(out.length>256||funcs.size)throw Error('Le module GPIO accepte 256 instructions au plus, sans fonction auxiliaire.')
 const vars=new Map(Object.entries({LOW:0,HIGH:1,INPUT:0,OUTPUT:1,INPUT_PULLUP:2,INPUT_PULLDOWN:3,true:1,false:0}))
 const program=out.map((op,i)=>{
  const fail=()=>{throw Error('Ligne '+op.line+' hors du sous-ensemble GPIO exportable. Le projet reste disponible dans le studio.')}
  function value(e){
   if(!e)fail()
   if(e.t!=null&&!e.index){
    if(vars.has(e.t))return vars.get(e.t)
    if(Number.isFinite(+e.t))return +e.t
   }
   if(e.op==='*')return value(e.a)*value(e.b)
   fail()
  }
  function index(e){
   const n=value(e),i=contacts.findIndex(k=>k.num===n)
   if(i<0)throw Error('GPIO '+n+' absent de cette carte.')
   return i
  }
  const e=op.expr
  if(op.jump!=null){
   if(!op.test)return [4,op.jump]
   const t=op.test,compare=t.op==='=='||t.op==='!=',r=compare?t.a:t
   if(r.call!=='digitalRead')fail()
   const n=compare?value(t.b):1
   if(n!==0&&n!==1)fail()
   return [5+(t.op==='!='?1-n:n),index(r.args[0]),op.jump]
  }
  if(op.name&&i<loop&&!op.index&&!vars.has(op.name)){vars.set(op.name,value(e));return [4,i+1]}
  if(!e?.args||op.name)fail()
  const [a,b]=e.args
  if(e.call==='Serial.begin')return [4,i+1]
  if(e.call==='pinMode'&&[0,1,2,3].includes(value(b)))return [1,index(a),value(b)]
  if(e.call==='digitalWrite'){
   if(b?.call==='digitalRead')return [7,index(a),index(b.args[0])]
   return [2,index(a),+!!value(b)]
  }
  if(e.call==='delay'&&Number.isInteger(value(a))&&value(a)>0&&value(a)<4294967)return [3,value(a)]
  fail()
 })
 return {program,loop}
}
// Contacts d'une puce Wokwi : 64 au plus. Sur un BeagleBone, P8 et les broches P9 câblées ou d'alimentation.
function nativeContacts(p,data){
 const contacts=layoutPins(p).slice()
 if(contacts.length<=64)return contacts
 const used=new Set((data?.wires||[]).flatMap(w=>w.slice(0,2)).filter(k=>String(k).startsWith(p.id+':')).map(k=>k.slice(p.id.length+1)))
 return contacts.filter(k=>!k.id.startsWith('p9_')||used.has(k.id)||['3V3','GND'].includes(k.label)&&+k.id.slice(3)<5)
}
function buildNativeChip(p,data,py){
 const kind=Math.max(0,nativeProfiles.indexOf(p.type)-13)
 const order=[null,['P1','P2','P3'],['3V3','GND','EN','RDY'],['VCC','GND','IN1','IN2','PWM'],['VCC','GND','STEP','DIR'],['1','2']][kind]
 const contacts=nativeContacts(p,data)
 if(order)contacts.sort((a,b)=>(order.includes(a.id)?order.indexOf(a.id):99)-(order.includes(b.id)?order.indexOf(b.id):99))
 const names=contacts.map(nativePort)
 if(new Set(names).size!==names.length||names.length>64||names.some(n=>!/^[A-Za-z0-9_]{1,23}$/.test(n)))throw Error('Contacts non exportables.')
 const modes=contacts.map(k=>kind===5?0:kind===1&&k.id==='P3'||kind===2&&k.id==='RDY'?16:!kind?(k.net==='GND'?16:['3V3','5V'].includes(k.net)?17:0):0)
 let param=0,program=[],loop=0
 if(kind===1){
  param=['NOT','AND','OR','XOR'].indexOf(p.logic)
  if(param<0)throw Error('Choisis la logique de la puce avant l’export.')
 }
 if(kind===5){
  const w=data.wires.find(w=>w.slice(0,2).includes(p.id+':1'))
  const res=w&&data.parts.find(q=>q.type==='res'&&w.slice(0,2).some(k=>k.startsWith(q.id+':')))
  if(!res)throw Error('Pour mesurer la charge RC, relie le contact 1 à une résistance série.')
  param=Math.round((p.capacitance??100)*res.value)
  if(param<1||param>4294967295)throw Error('Constante RC hors plage.')
 }
 if(!kind){
  if(data.parts.filter(isBoard).length!==1)throw Error('Exporte un contrôleur à la fois pour le programme GPIO.')
  const src=py?pythonSource(data.files['main.py']):data.files['sketch.ino'].replace(/^[ \t]*#define[ \t]+(\w+)[ \t]+(\d+)\s*$/gm,'const int $1=$2;')
  ;({program,loop}=compileNative(src,contacts))
 }
 const raw=atob(wasmTemplate),offset=raw.indexOf('OCNAT09')
 if(offset<0||raw.length<offset+4700)throw Error('Module WebAssembly incomplet.')
 const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer,offset,4700)
 bytes.fill(0,offset+8,offset+4700)
 ;[kind,names.length,program.length,loop,param].forEach((v,i)=>view.setUint32(8+4*i,v,true))
 names.forEach((s,i)=>{bytes.set(new TextEncoder().encode(s),offset+28+24*i);bytes[offset+1564+i]=modes[i]})
 program.forEach((ins,i)=>ins.forEach((v,j)=>view.setUint32(1628+12*i+j*4,v,true)))
 const spec={name:catalog[p.type].name,author:'JaziraCircuit Studio',pins:names,controls:[]}
 if(kind>=3)spec.display={width:16,height:8}
 const ini='{.kind='+kind+',.count='+names.length+',.length='+program.length+',.loop='+loop+',.param='+param+',.names={'+names.map(n=>JSON.stringify(n)).join(',')+'},.modes={'+modes.join(',')+'},.program={'+(program.map(row=>'{'+row.join(',')+'}').join(',')||'{0}')+'}}'
 const c=wasmModuleSource.replace(/config_t conf = [^;]+;/,'config_t conf = '+ini+';')
 return {bytes,spec,c}
}
function nativeBundle(data,py=false){
 const diagram=diagramData(data,py,true)
 const files={'diagram.json':JSON.stringify(diagram,null,2),'jaziracircuit.json':JSON.stringify(data,null,2)}
 const lines=['# Modules pour Wokwi. Insérer ces sections dans la configuration du projet.']
 const host=data.parts.some(p=>isBoard(p)&&!nativeModule(p))
 const info=['JaziraCircuit Studio · Modules pour l’API Chips de Wokwi',
  'Le projet complet se rouvre dans JaziraCircuit avec jaziracircuit.json.',
  'Sur Wokwi Web, dans un projet vide, ouvre le menu des fichiers puis Upload file(s). Sélectionne les paires .chip.json et .chip.c. Remplace diagram.json par celui du dossier.',
  'Ajouter les sections de modules.toml dans wokwi.toml. Cette option .chip.wasm est destinée aux outils externes.',
  host?'Le programme du contrôleur d’origine reste à compiler pour sa cible.':'Le programme GPIO est inclus dans la puce. Laisse sketch.ino vide avec void setup(){} void loop(){}. Modifie le programme dans le studio puis exporte à nouveau. Aucun système d’exploitation, processeur ni radio ne sont émulés.',
  'Les tests dans Wokwi Web portent sur les exemples en C. Les fichiers .wasm ont été exécutés localement.',
  'Moteur CC : plein = avant, moitié = arrière, vide = arrêt. Pas à pas : position modulo 16. RC : barre de charge estimée sur 3,3 V, sans rétroaction sur le réseau.','']
 for(const [i,p] of data.parts.entries()){
  if(!nativeModule(p))continue
  const name=diagram.parts[i].type.slice(5),{bytes,spec,c}=buildNativeChip(p,data,py)
  files[name+'.chip.json']=JSON.stringify(spec,null,2)
  files[name+'.chip.wasm']=bytes
  files[name+'.chip.c']=c
  lines.push('','[[chip]]','name = "'+name+'"','binary = "'+name+'.chip.wasm"')
  info.push(spec.name,...spec.pins.map(n=>'  '+n))
 }
 for(const [key,text] of Object.entries(data.files))if(key.endsWith('.py')===py)files[key]=text
 if(!py&&data.lab?.libraries)files['libraries.txt']=data.lab.libraries
 files['modules.toml']=lines.join('\n')+'\n'
 files['LIRE-MOI.txt']=info.join('\n')
 return files
}
