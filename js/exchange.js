// Conversion locale d'un sous-ensemble public de diagram.json (version 1).
const exchangeTypes={...extendedTypes,
 esp:'wokwi-esp32-devkit-v1',nano:'wokwi-arduino-nano',uno:'wokwi-arduino-uno',mega:'wokwi-arduino-mega',pico:'wokwi-pi-pico',pico2:'board-pi-pico-2',pico2w:'board-pi-pico-2w',
 half:'wokwi-breadboard-half',full:'wokwi-breadboard',oled:'board-ssd1306',seven:'wokwi-7segment',rgb:'wokwi-rgb-led',
 rfid:'board-mfrc522',servo:'wokwi-servo',buzz:'wokwi-buzzer',matrix:'wokwi-neopixel-matrix',lcd:'wokwi-lcd1602',
 keypad:'wokwi-membrane-keypad',stick:'wokwi-analog-joystick',ldr:'wokwi-photoresistor-sensor',encoder:'wokwi-ky-040',
 relay:'wokwi-relay-module',bipolar:'wokwi-stepper-motor',
 inv:'wokwi-gate-not',and2:'wokwi-gate-and-2',or2:'wokwi-gate-or-2',xor2:'wokwi-gate-xor-2',
 nand2:'wokwi-gate-nand-2',nor2:'wokwi-gate-nor-2',xnor2:'wokwi-gate-xnor-2',
 mux:'wokwi-mux-2',dff:'wokwi-flip-flop-d',dfr:'wokwi-flip-flop-dr',dfsr:'wokwi-flip-flop-dsr',
 esp38:'board-esp32-devkit-c-v4',s3:'board-esp32-s3-devkitc-1',res:'wokwi-resistor',led:'wokwi-led',button:'wokwi-pushbutton',dht:'wokwi-dht22',pot:'wokwi-potentiometer',sonar:'wokwi-hc-sr04'}
// Pièces sans équivalent dans Wokwi : le montage se partage par le JSON ou le lien du studio.
const onlyHere=['diode','inductor','touchPad']
// Nom de la pièce dans le fichier Wokwi : celui d'origine quand le studio a dû le changer.
const outsideId=p=>p.rawId||p.id
// Copie d'une pièce : son propre nom au retour, et « like » pour retrouver les attributs que le studio ne lit pas.
function copyPart(p,id){
 const q=structuredClone(p)
 if(p.rawId||lab.origin)q.like=p.like||outsideId(p)
 delete q.rawId;q.id=id;q.active=false
 return q
}
const exchangeColors=['red','black','green','blue','orange','purple','magenta','cyan','gray']
function exchangePin(type,p){
 if(p.port)return p.port
 if(!p.label)return p.id
 const same=pins[type].filter(q=>q.label===p.label)
 if(same.length>1)return p.label+'.'+(same.indexOf(p)+1)
 return p.label
}
function viaPoints(directions,start,end){
 if(!Array.isArray(directions))return []
 const points=[],tail=[]
 let pt=start,out=points
 for(const step of directions.slice(0,500)){
  if(step==='*'){pt=end;out=tail;continue}
  if(!/^[hv]-?(?:\d+\.?\d*|\.\d+)$/.test(step))continue
  pt=pt.slice()
  pt[step[0]==='h'?0:1]+=Number(step.slice(1))/.72
  out.push(pt)
 }
 return [...points,...tail.reverse()]
}
function makeDirections(pts,start){
 const seq=[]
 let prev=start
 for(const xy of pts){
  for(let i=0;i<2;i++){
   const delta=Math.round((xy[i]-prev[i])*72)/100
   if(delta)seq.push('hv'[i]+delta)
  }
  prev=xy
 }
 return seq
}
function diagramData(data,py,native=false){
 const source=data.lab?.origin?JSON.parse(data.lab.origin):null
 if(source)for(const p of source.parts.filter(p=>p.type===exchangeTypes.mux16))for(const w of source.connections)for(const i of [0,1])if(w[i]===p.id+':SIG')w[i]=p.id+':COM'
 const original=source&&fromDiagram(source,{},{report:newReport()}),before=new Map(original?.parts.map(p=>[p.id,p]))
 const unchanged=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const pos=new Map()
 const previousWire=new Map(original?.wires.map(w=>[w[7],w]))
 const samePose=p=>['x','y','rot'].every(k=>(p[k]||0)===(before.get(p.id)?.[k]||0))
 const byName=new Map(data.parts.map(p=>[p.id,p])),outside=new Set(data.parts.map(outsideId))
 // Moniteur série et liaisons non comprises à l'import : elles repartent telles quelles, tant que leurs pièces existent.
 const read=new Set(original?.wires.map(w=>w[7]))
 const known=source?.connections.filter((w,i)=>!read.has(i)&&w.slice(0,2).every(s=>s.startsWith('$')||outside.has(s.split(':')[0])))||[]
 if(original&&unchanged(validateProject(data).parts,original.parts)&&unchanged(data.wires,original.wires)&&(original.activeFile==='main.py')===!!py)return source
 const channels=[],lookup=new Map()
 const devices=data.parts.map((p,i)=>{
  const useChip=native&&nativeModule(p)
  const type=useChip?'chip-oc'+p.type.toLowerCase()+'x'+i:p.rawType||(p.type==='jonction'?exchangeTypes.junction:exchangeTypes[p.type])
  if(onlyHere.includes(p.type))throw Error('Échange indisponible : Wokwi n’a pas de '+catalog[p.type].name.toLowerCase()+'. Partage le montage par un lien ou par le JSON JaziraCircuit.')
  if(!type)throw Error('Échange indisponible pour '+(catalog[p.type]?.name||p.type)+'. Utilise le JSON JaziraCircuit pour conserver le montage.')
  const attrs={...moduleTypes[p.type]?.attrs}
  if(useChip&&p.logic)attrs.logic=p.logic
  if(useChip&&p.capacitance)attrs.capacitance=String(p.capacitance)
  // Deux réglages propres au studio, sans effet ailleurs : point de jonction d'un fil et rails coupés.
  if(p.type==='jonction')attrs.ocPoint='1'
  if(p.splitRails)attrs.ocRails='1'
  if(p.address!=null)attrs.i2cAddress='0x'+p.address.toString(16)
  if(p.type==='gas'){attrs.ppm=String(p.value);attrs.threshold=String(p.threshold??4.4)}
  if(py&&p.type==='s3')attrs.flashSize='8'
  if(p.type==='toggle')attrs.value=p.value===1?'1':''
  if(p.type==='osc')attrs.frequency=String(p.frequency||10)
  if(p.type==='imu')attrs.accelX=String(p.value??0)
  if(p.type==='baro')attrs.pressure=String(100*(p.value??1013))
  if(p.type==='wifi'){attrs.ssid=p.note||'MyNetwork';attrs.password=p.demoKey||'';attrs.channel=String(p.channel||6);attrs.ocEnabled=String(!!p.enabled)}
  if(p.type==='logoMark'){attrs.ocText=p.note||'OC';attrs.ocColor=p.color||'#5848b5'}
  if(p.type==='caption')attrs.text=p.note||'Note'
  if(['ntc','ds'].includes(p.type))attrs.temperature=String(p.temperature??25)
  if(['rgb','seven','quad'].includes(p.type))attrs.common=p.common||'cathode'
  if(p.type==='lcd')attrs.pins='i2c'
  if(p.type==='relay')attrs.transistor=p.activeLow?'pnp':'npn'
  if(p.type==='ldr')attrs.lux=String(p.lux??500)
  if(p.type==='keypad'&&p.columns===3)attrs.columns='3'
  if(['matrix','gridLed'].includes(p.type)&&!p.sizeMissing){attrs.rows=String(p.rows||8);attrs.cols=String(p.columns||8);attrs.layout=p.serpentine?'serpentine':''}
  if(['ring','strip'].includes(p.type)&&p.pixels)attrs.pixels=String(p.pixels)
  if(p.type==='res')attrs.value=String(p.value)
  if(p.type==='led'){attrs.color=p.color||'red';if(!p.anodeRight)attrs.flip='1'}
  if(['button','smallButton'].includes(p.type))Object.assign(attrs,{color:'green',key:'B'})
  if(p.type==='dht')Object.assign(attrs,{temperature:String(p.temperature??20),humidity:String(p.humidity??55),...(p.kind==='DHT11'?{kind:'DHT11'}:{})})
  if(['pot','slider'].includes(p.type))attrs.value=String(Math.round((p.value??50)*10.23))
  if(p.type==='sonar')attrs.distance=String(p.distance??40)
  if(isBoard(p)){
   if(py&&(espModels[p.type]||['esp38','esp','pico','pico2','pico2w','picow','x3','xC3','xC6'].includes(p.type)))attrs.env='micropython-20260406-v1.28.0'
   if(['s3','esp38','s31','esp','c3','c6','c5','c61','h2','s2m'].includes(p.type))for(const [a,b] of [['TX','RX'],['RX','TX']])channels.push([outsideId(p)+':'+a+(['s31','esp'].includes(p.type)?'0':''),'$serialMonitor:'+b,'',[]])
  }
  for(const pin of layoutPins(p)){
   const key=p.id+':'+pin.id
   lookup.set(key,outsideId(p)+':'+(useChip?nativePort(pin):exchangePin(p.type,pin)));pos.set(key,position(p,pin.x,pin.y))
  }
  let x=p.x,y=p.y,rot=p.rot||0
  if(['esp38','esp'].includes(p.type)){rot=(rot+90)%360;if(!rot)y-=374}
  if(p.type==='led'){x-=22;y-=70}
  if(p.type==='button'){x-=32;y-=24}
  if(p.type==='res'){x-=rot===90?9:48;y-=rot===90?48:9}
  const old=source?.parts.find(a=>a.id===(p.like||outsideId(p))&&(matchesVariant(a.type,a.attrs||{})===p.type||p.rawType===a.type||p.type==='jonction'&&a.type===exchangeTypes.junction))
  const next={id:outsideId(p),type,top:Math.round(y*.72),left:Math.round(x*.72),rotate:rot,attrs}
  if(!old)return next
  // Une copie suit les réglages de son modèle, à sa propre place.
  const prior=p.like?original.parts.find(q=>outsideId(q)===p.like):before.get(p.id)
  if(!prior)return next
  const merged={...old.attrs}
  for(const [key,value] of Object.entries(attrs)){
   const field=({layout:'serpentine',ocText:'note',ocColor:'color',ocEnabled:'enabled',ssid:'note',password:'demoKey',ppm:'value',i2cAddress:'address',flip:'anodeRight',transistor:'activeLow',cols:'columns',text:'note',accelX:'value',pressure:'value',ocRails:'splitRails'})[key]||key
   if(prior.sizeMissing&&!p.sizeMissing&&['cols','rows'].includes(key)|| (field==='env'?(original.activeFile==='main.py')!==!!py:p[field]!==prior[field]))merged[key]=value
  }
  if(!py&&String(merged.env).startsWith('micropython'))delete merged.env
  if(merged.ocRails&&!p.splitRails)delete merged.ocRails
  return {...old,...(!p.like&&samePose(p)?{}:next),attrs:merged}
 })
 const connections=[...(source?known:channels),...data.wires.map(w=>{
  const [a,b,c,via]=w,old=previousWire.get(w[7]),link=source?.connections[w[7]]
  if(!pos.has(a)||!pos.has(b))throw Error('Broche déconnectée. Vérifie les contacts.')
  const same=old?.[0]===a&&old?.[1]===b
  const route=same&&unchanged(old[3],via)&&[a,b].every(s=>samePose(byName.get(s.split(':')[0])))
  return [same?link[0]:lookup.get(a),same?link[1]:lookup.get(b),w[8]?'':same&&old[2]===c&&!old[8]?link[2]:exchangeColors[c],route?link[3]||[]:makeDirections(via,pos.get(a)),...(same?link.slice(4):[])]
 })]
 // Le pas graphique diffère. Matérialiser chaque insertion sur la plaque.
 const holes=new Map()
 for(const p of data.parts.filter(p=>!p.explicitOnly&&['full','half','miniBB'].includes(p.type))){
  for(const k of pins[p.type])holes.set(position(p,k.x,k.y).join(),lookup.get(p.id+':'+k.id))
 }
 if(holes.size)for(const p of data.parts.filter(p=>!p.explicitOnly&&socketTypes.includes(p.type))){
  for(const k of layoutPins(p)){
   const hole=holes.get(position(p,k.x,k.y).join())
   if(hole){
    const ref=lookup.get(p.id+':'+k.id)
    if(!connections.some(([a,b])=>a===ref&&b===hole||a===hole&&b===ref))connections.push([ref,hole,'',['$bb']])
   }
  }
 }
 return {version:1,author:'JaziraCircuit Studio',editor:'wokwi',dependencies:{},...source,parts:devices,connections}
}
// Relevé d'un import. Avec lui, fromDiagram() met les liaisons et les pièces illisibles de côté au lieu de tout refuser.
const newReport=()=>({parts:[],links:[],renamed:[]})
function fromDiagram(d,sources={},{report}={}){
 if(!d||typeof d!=='object'||d.version!==1||!Array.isArray(d.parts)||!Array.isArray(d.connections)||d.parts.length>250||d.connections.length>1500)throw Error('Vérifie le format de diagram.json.')
 const ports=new Map(),pos=new Map()
 let links0=d.connections
 const origin=JSON.stringify(d)
 if(origin.length>=3000000)throw Error('Limite de 3 Mo.')
 let py=false
 // Le studio n'accepte que des noms simples. Un autre nom est remplacé ici et rendu à l'export.
 const taken=new Set(d.parts.map(p=>p?.id)),short=new Map()
 if(report){
  if(taken.size<d.parts.length)throw Error('Deux pièces portent le même nom. Donne un nom différent à chacune.')
  for(const {id} of d.parts)if(!/^[a-zA-Z][a-zA-Z0-9_-]{0,80}$/.test(id??'')){
   if(typeof id!=='string'||!id||id.length>80||id.includes(':'))throw Error('Une pièce n’a pas de nom lisible.')
   let name='p_'+id.normalize('NFD').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40),n=2
   while(taken.has(name))name=name.replace(/_\d+$/,'')+'_'+n++
   taken.add(name);short.set(id,name);report.renamed.push([id,name])
  }
 }
 const rename=k=>{const i=String(k).lastIndexOf(':'),id=String(k).slice(0,i);return short.has(id)?short.get(id)+String(k).slice(i):k}
 if(report)links0=d.connections.map((w,i)=>{
  if(!Array.isArray(w)||w.length<2||w.slice(0,2).some(k=>typeof k!=='string'||!k.includes(':'))){report.links.push({index:i,link:JSON.stringify(w)?.slice(0,80),why:'liaison illisible'});return null}
  return [rename(w[0]),rename(w[1]),...w.slice(2)]
 }).filter(Boolean)
 const build=(p,plain)=>{
  const bounded=(n,min,max)=>Math.max(min,Math.min(max,Number(n)))
  // Noter chaque attribut lu : les autres sont gardés pour l'export, sans effet ici.
  const used=new Set(),attrs=report?new Proxy(p.attrs||{},{get:(o,k)=>{used.add(k);return o[k]}}):p.attrs||{}
  const variant=plain?null:matchesVariant(p.type,attrs),t=variant==='junction'&&attrs.ocPoint==='1'&&pins.jonction?'jonction':variant||'customChip'
  const own=!plain&&nativeChipType(p.type)
  const labels=t==='customChip'&&!own?[...new Set(links0.flatMap(w=>w.slice(0,2)).filter(k=>k.startsWith(p.id+':')).map(k=>k.slice(p.id.length+1)))]:[]
  if(plain)labels.splice(32)
  if(labels.length>32)throw Error('Plus de 32 contacts sur la puce '+p.id)
  if(t==='keypad'&&![3,4].includes(Number(attrs.columns??4)))throw Error('Clavier 4 × 3 ou 4 × 4 attendu.')
  if(String(attrs.env).startsWith('micropython'))py=true
  for(const pin of layoutPins({type:t,ports:own?undefined:labels,anodeRight:true,rowContacts:true})){
   const key=p.id+':'+(own?nativePort(pin):exchangePin(t,pin))
   ports.set(key,p.id+':'+pin.id)
   if(t==='mux16'&&pin.id==='SIG')ports.set(p.id+':SIG',p.id+':SIG')
   if(key.endsWith('.1')&&!ports.has(key.slice(0,-2)))ports.set(key.slice(0,-2),p.id+':'+pin.id)
   if(isBoard({type:t})&&pin.num!=null&&!ports.has(p.id+':'+pin.num))ports.set(p.id+':'+pin.num,p.id+':'+pin.id)
   if(models.includes(t))for(const alias of [pin.alias,pin.num!=null?'GPIO'+pin.num:null,pin.port==='TX'?'TX0':pin.port==='RX'?'RX0':null,pin.label]){
    if(alias&&!ports.has(p.id+':'+alias))ports.set(p.id+':'+alias,p.id+':'+pin.id)
   }
   if(t==='tiny')ports.set(p.id+':'+[8,7,6,5,1,2,3,4][pins.tiny.indexOf(pin)],p.id+':'+pin.id)
   if(t.startsWith('stm')&&pin.label==='GND')for(let g=1;g<=8;g++)if(!ports.has(p.id+':GND.'+g))ports.set(p.id+':GND.'+g,p.id+':'+pin.id)
   if(['SCL','SDA','AGND'].includes(pin.label))ports.set(p.id+':'+pin.label,p.id+':'+pin.id)
  }
  const q={id:p.id,type:t,x:Math.round((p.left??0)/.72),y:Math.round((p.top??0)/.72),rot:((p.rotate??0)%360+360)%360}
  if(['esp38','esp'].includes(t)){if(!q.rot)q.y+=374;q.rot=(q.rot+270)%360}
  q.explicitOnly=true
  if(p.rawId)q.rawId=p.rawId
  if(Object.hasOwn(outsideBoards,p.type))q.rawType=p.type
  if(t==='full'&&attrs.ocRails==='1')q.splitRails=true
  if(t==='keypad'&&Number(attrs.columns)===3)q.columns=3
  if(t==='customChip'&&!own){q.rawType=p.type;q.ports=labels}
  if(own&&t==='customChip')q.logic=attrs.logic
  if(own&&t==='capacitor')q.capacitance=bounded(attrs.capacitance||100,1,2200)
  if(moduleTypes[t]||t==='osc')initializeExtra(q)
  if(Number.isInteger(+attrs.i2cAddress)&&+attrs.i2cAddress>0&&+attrs.i2cAddress<128)q.address=+attrs.i2cAddress
  if(t==='gas'){q.value=bounded(attrs.ppm??400,0,10000);q.threshold=bounded(attrs.threshold??4.4,0,5)}
  if(t==='imu')q.value=Math.max(-16,Math.min(16,Number(attrs.accelX||0)))
  if(t==='baro')q.value=Math.round(Number(attrs.pressure||101300)/100)
  if(t==='wifi'){q.note=String(attrs.ssid??'MyNetwork');q.channel=Number(attrs.channel||6);q.demoKey=String(attrs.password??'');q.enabled=attrs.ocEnabled!=='false'}
  if(t==='logoMark'){q.note=String(attrs.ocText??'OC');q.color=attrs.ocColor}
  if(t==='caption')q.note=String(attrs.text??'Note')
  if(t==='toggle')q.value=Number(attrs.value)===1?1:0
  if(t==='osc')q.frequency=Math.min(100000,Math.max(1,Number(attrs.frequency)||10))
  if(t==='ntc'||t==='ds')q.temperature=Math.max(-55,Math.min(125,Number(attrs.temperature??24)))
  if(t==='button'||t==='smallButton')q.rowContacts=true
  if(['rgb','seven','quad'].includes(t))q.common=attrs.common==='cathode'?'cathode':'anode'
  if(t==='relay')q.activeLow=attrs.transistor==='pnp'
  if(t==='ldr')q.lux=Number(attrs.lux??500)
  if(['matrix','gridLed'].includes(t)){
   q.sizeMissing=attrs.rows==null&&attrs.cols==null
   q.rows=Number(attrs.rows??8);q.columns=Number(attrs.cols??8);q.serpentine=attrs.layout==='serpentine'
   if(![q.rows,q.columns].every(v=>Number.isInteger(v)&&v>0)||q.rows>12||q.columns>16)throw Error('Matrice prise en charge jusqu’à 12 lignes et 16 colonnes.')
  }
  if(['ring','strip'].includes(t)&&attrs.pixels!=null){
   q.pixels=Number(attrs.pixels)
   if(!Number.isInteger(q.pixels)||q.pixels<1||q.pixels>192)throw Error('Nombre de pixels invalide.')
  }
  if(t==='button'){q.x+=32;q.y+=24}
  if(t==='led'){ports.set(p.id+':K',p.id+':K');q.anodeRight=![true,'true','1',1].includes(attrs.flip);q.x+=22;q.y+=70;q.color=palette[exchangeColors.indexOf(attrs.color)]||attrs.color}
  if(t==='res'){q.x+=q.rot===90?9:48;q.y+=q.rot===90?48:9;q.value=Number(attrs.value??1000);if(!Number.isFinite(q.value))throw Error('Résistance en ohms attendue.')}

  if(t==='dht'){q.temperature=bounded(attrs.temperature??20,-40,80);q.humidity=bounded(attrs.humidity??55,0,100);if(attrs.kind==='DHT11')q.kind='DHT11'}
  if(t==='pot'||t==='slider')q.value=bounded((attrs.value??512)/10.23,0,100)
  if(t==='sonar')q.distance=bounded(attrs.distance??40,2,400)
  for(const k of layoutPins(q))pos.set(p.id+':'+k.id,position(q,k.x,k.y))
  if(report)report.parts.push({id:p.rawId||p.id,name:p.id,ref:p.type,type:t,known:!plain&&t!=='customChip'||!!own,read:Object.keys(p.attrs||{}).filter(k=>used.has(k)),kept:Object.keys(p.attrs||{}).filter(k=>!used.has(k)),fields:Object.keys(p).filter(k=>!['id','rawId','type','left','top','rotate','attrs'].includes(k)),...(plain?{why:plain}:{})})
  return q
 }
 const items=d.parts.map(raw=>{
  const p=short.has(raw?.id)?{...raw,id:short.get(raw.id),rawId:raw.id}:raw
  if(!report)return build(p)
  try{const q=build(p);if(!Number.isFinite(q.x)||!Number.isFinite(q.y))throw Error('Position illisible.');return q}
  catch(err){
   for(const k of [...ports.keys()])if(k.startsWith(p.id+':'))ports.delete(k)
   return build({...p,left:Number(p.left)||0,top:Number(p.top)||0},err.message)
  }
 })
 const links=[]
 for(const [index,w] of d.connections.entries()){
  if(report?.links.some(l=>l.index===index))continue
  const [a,b]=w.slice(0,2).map(rename),[,,c,steps]=w
  if([a,b].some(s=>s.startsWith('$serialMonitor:')))continue
  if(!ports.has(a)||!ports.has(b)){
   if(!report)throw Error('Broche inconnue : '+(!ports.has(a)?a:b))
   report.links.push({index,link:w[0]+' ↔ '+w[1],why:'borne inconnue : '+(!ports.has(a)?w[0]:w[1])});continue
  }
  const start=ports.get(a),end=ports.get(b)
  links.push([start,end,exchangeColors.includes(c)?exchangeColors.indexOf(c):2,viaPoints(steps,pos.get(start),pos.get(end)),'','',true,index,c===''])
 }
 const {'libraries.txt':libraries,...codeFiles}=sources,annexes={}
 // Puces en C, wokwi.toml… : le studio ne les lit pas, il les rend dans l'export ZIP.
 for(const k of Object.keys(codeFiles))if(!/^[a-zA-Z0-9_-]{1,60}\.(py|ino|cpp|h)$/.test(k)){annexes[k]=codeFiles[k];delete codeFiles[k]}
 const sketch=Object.keys(codeFiles).find(k=>k.endsWith('.ino'))
 if(sketch&&sketch!=='sketch.ino'&&!codeFiles['sketch.ino']){codeFiles['sketch.ino']=codeFiles[sketch];delete codeFiles[sketch]}
 const base=starterData('',py&&!sketch||Object.hasOwn(sources,'main.py')?'py':'ino','Import Wokwi',false)
 return validateProject({...base,parts:items,wires:links,lab:{origin,libraries,...(Object.keys(annexes).length?{annexes}:{})},files:{...base.files,...codeFiles},profiles:[]})
}
// Aperçu lisible d'un import, avant d'ouvrir quoi que ce soit (point 81).
function importPreview(r,trip){
 const count=(n,one,many)=>'<b>'+n+'</b> '+(n>1?many:one),block=(title,html,open=true)=>'<details'+(open?' open':'')+'><summary>'+esc(title)+'</summary>'+html+'</details>'
 const row=p=>'<b>'+esc(p.id)+'</b> · '+esc(p.label)+(p.text?' · '+esc(p.text):'')+(p.trial?'<small>Comparé à Wokwi sur un montage d’essai · '+esc(p.trial)+'</small>':'')
 const level=k=>r.pieces.filter(p=>p.level===k),wires=r.data.wires.length
 const cut=v=>{const t=typeof v==='string'?v:JSON.stringify(v)??'';return t.length>50?t.slice(0,50)+'…':t}
 const origin=JSON.parse(r.data.lab.origin),raw=(id,k)=>{const p=origin.parts.find(p=>p.id===id);return p?.attrs&&k in p.attrs?p.attrs[k]:p?.[k]}
 const kept=r.kept.map(([id,k])=>'<b>'+esc(id)+'</b> · <code>'+esc(k)+'</code>'+(attrNames[k]?' ('+esc(attrNames[k])+')':'')+' = <code>'+esc(cut(raw(id,k)))+'</code>')
 return '<p class="exCounts"><span class="exFull">'+count(r.full,'pièce reconnue','pièces reconnues')+'</span><span class="exPartial">'+count(r.partial,'modèle partiel','modèles partiels')+'</span><span class="exUnknown">'+count(r.unknown,'pièce inconnue','pièces inconnues')+'</span></p>'+
  projectPreview(r.data,'Aperçu du montage importé')+
  (r.unknown?block('Pièces inconnues',exchangeList(level('unknown').map(row))):'')+
  (r.partial?block('Modèles partiels',exchangeList(level('partial').map(row))):'')+
  (kept.length||r.top.length?block('Champs gardés, sans effet ici ('+(kept.length+r.top.length)+')',exchangeList([...kept,...r.top.map(k=>'Fichier · <code>'+esc(k)+'</code>')])+note('Ils repartent tels quels quand tu exportes vers Wokwi.'),r.kept.length<9):'')+
  block('Connexions',exchangeList([count(wires,'fil','fils')+(r.hidden?', dont '+r.hidden+' caché'+(r.hidden>1?'s':'')+' sous une pièce':''),...(r.serial?[count(r.serial,'liaison du moniteur série','liaisons du moniteur série')+' : le studio les fait seul']:[]),...r.links.map(l=>'<span class="warn">Laissé de côté</span> · '+esc(l.link)+' · '+esc(l.why))])+
   (trip?'<p class="'+(trip.ok?'ok':'warn')+'">'+esc(tripText(trip))+'</p>'+(trip.gaps.length?exchangeList(trip.gaps.slice(0,12).map(g=>esc(g.text)),'warn'):''):''))+
  block('Programme et fichiers',exchangeList([r.files.length?'Programme : '+esc(r.files.join(', ')):'Aucun programme : la copie affichera un message série',...(r.libs.length?['Bibliothèques demandées : '+esc(r.libs.join(', '))]:[]),...(r.annexes.length?['Fichiers gardés pour l’export : '+esc(r.annexes.join(', '))]:[]),...(r.renamed.length?['Noms simplifiés dans le studio : '+esc(r.renamed.map(([a,b])=>a+' → '+b).join(', '))]:[]),...(r.boards>1?[r.boards+' cartes : la première exécute le programme']:[])]))+
  (r.full?block('Pièces reconnues ('+r.full+')',exchangeList(level('full').map(row)),false):'')
}
function exchangePanel(){
 saveFile()
 const current=project(),modules=current.parts.some(nativeModule)
 let json='',issue='',transfer,warning=''
 try{
  json=JSON.stringify(diagramData(current,isPy(),modules),null,2)
  if(modules)transfer=nativeBundle(current,isPy())
 }catch(e){issue=e.message}
 if(parts.some(p=>['s31','c61'].includes(p.type)))warning='Cible d’origine conservée. Les binaires de diagnostic GPIO2 → GPIO4 sont disponibles dans le dossier Natif.'
 if(parts.some(p=>p.type==='wifi'))warning+=' Point d’accès personnalisé conservé. Wokwi demande un abonnement compatible pour cet essai.'
 const trip=!issue&&parts.length?roundTrip(current):null
 panel('Wokwi · diagram.json','<h3>Ouvrir un montage Wokwi</h3>'+note('Choisis diagram.json et les fichiers du projet, décompressés. Tu vois ce qui sera repris avant d’ouvrir.')+
  input('incoming','Fichiers du projet Wokwi','','file','accept=".json,.py,.ino,.cpp,.h,.c,.txt,.toml" multiple')+
  '<details id="exPaste"><summary>Coller ou modifier le diagramme</summary><label>Diagramme modifiable<textarea id="diagramSource" rows="8" spellcheck="false">'+esc(json)+'</textarea></label></details>'+
  '<p id="statusDiagram" role="status"></p><div id="exPreview" class="exPreview"></div>'+
  action('applyDiagram','Ouvrir une copie','plus')+
  '<h3>Envoyer vers Wokwi</h3>'+
  (transfer?note('Le ZIP conserve tes composants et leur brochage. Il inclut les modules WebAssembly et le projet original. Le mode GPIO prend en charge les entrées, sorties, conditions simples et délais. Dans Wokwi Web, importe les fichiers .chip.c et .chip.json avant de coller le diagramme.')+action('transferZip','Exporter les modules ZIP','download','primary'):issue?note(issue):pair(action('sendDiagram','Diagramme JSON','wire'),action('sendBundle','Diagramme et code ZIP','download','primary')))+
  (trip?'<p id="exTrip" class="'+(trip.ok?'ok':'warn')+'">'+esc(tripText(trip))+'</p>'+(trip.gaps.length?'<ul class="exList warn">'+trip.gaps.slice(0,12).map(g=>'<li>'+esc(g.text)+'</li>').join('')+'</ul>':''):'')+
  (warning?note(warning):'')+note('Les positions sont approximatives. Les contacts importés de la plaque restent câblés, même après déplacement. Consulte Connexions pour les modifier.')+
  '<p><a href="Comparaisons.html" target="_blank" rel="noopener" style="color:inherit">Voir les écarts entre simulateurs ↗</a></p><p><a href="Natif.html" target="_blank" rel="noopener" style="color:inherit">Voir les 19 profils et les 3 diagnostics ↗</a></p>'+
  '<details><summary>Modèles reconnus</summary>'+note(Object.keys(exchangeTypes).map(t=>catalog[t].name).join(' · '))+'</details>',true)
 if(transfer)$('transferZip').onclick=()=>download(sourceZip({...lab.annexes,...transfer}),'wokwi.zip')
 if(!issue&&!transfer){
  $('sendDiagram').onclick=()=>download(new Blob([json]),'json','diagram')
  $('sendBundle').onclick=()=>{
   const filesToSave=Object.fromEntries(Object.entries(files).filter(([k])=>k.endsWith('.py')===isPy()))
   if(!isPy()&&files['sketch.ino'].includes('DHT.h'))filesToSave['libraries.txt']='DHT sensor library\nAdafruit Unified Sensor\n'
   else if(!isPy()&&libraryPlan(files,'',controller()?.type).items.length)filesToSave['libraries.txt']=libraryPlan(files,'',controller()?.type).items.map(w=>w.name).reverse().join('\n')+'\n'
   if(!isPy()&&lab.libraries!=null)filesToSave['libraries.txt']=lab.libraries
   download(sourceZip({...lab.annexes,...filesToSave,'diagram.json':json}),'wokwi.zip')
  }
 }
 let incoming={},ready=null
 function review(){
  const box=$('statusDiagram'),text=val('diagramSource')
  ready=null;$('exPreview').innerHTML='';box.textContent='';box.className=''
  // Le texte de départ est le montage ouvert : rien à annoncer tant qu'il n'a pas changé.
  if(!text||text===json&&!Object.keys(incoming).length){$('applyDiagram').disabled=true;return}
  try{
   const r=importReport(JSON.parse(text),incoming);ready=r.data
   $('exPreview').innerHTML=importPreview(r,roundTrip(r.data))
   const all=Object.values(incoming).join('\n')
   const versions=Object.entries({'DHT.h':'DHT sensor library@1.4.6','Adafruit_NeoPixel.h':'Adafruit NeoPixel@1.12.3','LiquidCrystal_I2C.h':'LiquidCrystal I2C@1.1.2','Servo.h':'Servo@1.2.2'}).filter(([h])=>all.includes(h)).map(([,v])=>v)
   box.textContent=r.data.parts.length+' pièce'+(r.data.parts.length>1?'s':'')+', prête'+(r.data.parts.length>1?'s':'')+' à ouvrir dans une copie. Ton projet actuel reste enregistré.'+(versions.length?' Versions à essayer dans Wokwi (non validées) : '+versions.join(', ')+'.':'')
  }catch(err){box.className='warn';box.textContent=err instanceof SyntaxError?'JSON invalide. Vérifie la syntaxe du diagramme.':err.message}
  $('applyDiagram').disabled=!ready
 }
 $('diagramSource').onchange=$('diagramSource').oninput=()=>{clearTimeout(review.timer);review.timer=setTimeout(()=>{if($('diagramSource'))review()},350)}
 review()
 $('incoming').onchange=async e=>{
  incoming={};$('diagramSource').value='';$('applyDiagram').disabled=true
  try{
   let total=0,skipped=[]
   for(const file of e.target.files){
    total+=file.size
    if(total>3000000)throw Error('Limite de 3 Mo.')
    if(/^(open|jazira)circuit\.json$/i.test(file.name)||file.name.endsWith('.wasm')){skipped.push(file.name);continue}
    if(file.name==='diagram.json'||file.name.endsWith('.json')&&!/\.chip\.json$/.test(file.name)&&!$('diagramSource').value)$('diagramSource').value=await file.text()
    else incoming[file.name]=await file.text()
   }
   if(!$('diagramSource').value)throw Error('Ajoute aussi diagram.json : il contient le montage.')
   if(skipped.length)notice('Non repris : '+skipped.join(', ')+'.')
  }catch(err){incoming={};notice(err.message)}
  finally{review()}
 }
 $('applyDiagram').onclick=()=>{
  if(!ready)return notice('Choisis d’abord un diagramme.')
  try{copyProject(ready,'')}
  catch(err){notice(err.message)}
 }
}
