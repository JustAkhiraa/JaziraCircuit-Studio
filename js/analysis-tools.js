// Outils purs de comparaison. Aucun programme utilisateur n'est évalué en JavaScript.
function normalizeLog(s){
 return s.replace(/\r/g,'').trimEnd().split('\n').map(l=>l.replace(/^\s*\[?(?:\d{1,2}:){1,2}\d{2}(?:[.,]\d+)?\]?\s*(?:->|→)?\s*/,'').trimEnd())
}
function edgesVCD(text){
 const factor=text.match(/\$timescale\s+(\d+)\s*(fs|ps|ns|us|ms|s)\s+\$end/)
 if(!factor)throw Error('Échelle VCD absente.')
 const step=Number(factor[1])*({fs:1e-9,ps:1e-6,ns:.001,us:1,ms:1000,s:1e6})[factor[2]]
 const channels=new Map(),edges=[],states=new Map()
 for(const m of text.matchAll(/\$var\s+\S+\s+1\s+(\S+)\s+(\S+)/g))channels.set(m[1],m[2])
 let at=0
 for(const word of text.replace(/\$\w+\s[^$]*?\$end/g,s=>s.startsWith('$dump')?s.slice(s.indexOf(' ')+1,-4):'').split(/\s+/)){
 if(/^#\d+$/.test(word))at=Number(word.slice(1))*step
 const id=word.slice(1),value=word[0]
 if(!channels.has(id)||!/[01xz]/i.test(value)||states.get(id)===value)continue
 states.set(id,value);edges.push([at,channels.get(id),value])
 }
 if(!edges.length)throw Error('Aucun signal scalaire VCD.')
 return edges.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1])).map(([at,ch,v])=>ch+' à '+Number(at.toFixed(8))+' µs → '+v)
}
function topology(text){
 const data=fromDiagram(JSON.parse(text)),old=[parts,wires]
 try{
 parts=data.parts;wires=data.wires
 const io=network(new Set()),nets=new Map()
 for(const p of parts)for(const pin of layoutPins(p)){
 const k=p.id+':'+pin.id,key=io.root(k)
 if(!nets.has(key))nets.set(key,[])
 nets.get(key).push(k)
 }
 return parts.map(p=>p.id+' '+p.type).concat([...nets.values()].filter(n=>n.length>1).map(n=>n.sort().join(' ↔ '))).sort()
 }finally{[parts,wires]=old}
}
function firstDiff(a,b){
 let i=0
 while(i<a.length&&a[i]===b[i])i++
 return i===a.length&&i===b.length?'Identiques · '+i+' éléments':'Écart n° '+(i+1)+' · A = '+(a[i]??'fin')+' · B = '+(b[i]??'fin')
}
function checkWiring(net,report){
 const buses=new Map(),sockets=new Map(),uses=new Map()
 for(const p of parts){
 if(Object.hasOwn(i2cDefaults,p.type)){
 const ref=k=>p.id+':'+k,addr=p.address??(i2cDefaults[p.type]+Number(p.type==='imu'&&net.voltage(ref('AD0'))>1.5))
 const id=[net.root(ref('SDA')),net.root(ref('SCL')),addr].join('/')
 if(buses.has(id))report(p,'Adresse I²C 0x'+addr.toString(16)+' partagée avec '+tag(buses.get(id))+'.')
 buses.set(id,p)
 }
 if(isBoard(p)&&typeof analogMax!=='undefined'&&analogMax[p.type])for(const q of pins[p.type])if(analogPins[p.type]?.has(q.num)&&net.voltage(p.id+':'+q.id)>analogMax[p.type]+.02)report(p,(q.name||q.label).split(' · ')[1]+' · plus de '+String(analogMax[p.type]).replace('.',',')+' V sur une entrée analogique. Ajoute un pont diviseur : la carte peut être détruite.')
 if(isBoard(p)&&typeof reservedPins!=='undefined'&&reservedPins[p.type])for(const q of pins[p.type])if(reservedPins[p.type][q.num]&&wires.some(w=>w.slice(0,2).includes(p.id+':'+q.id)))report(p,'GPIO '+q.num+' · déjà prise par la '+reservedPins[p.type][q.num]+' sur la vraie carte. Choisis une autre broche.')
 if(isBoard(p)&&boardVoltage(p)<4)for(const q of pins[p.type])if(q.num!=null&&net.voltage(p.id+':'+q.id)>3.6)report(p,'GPIO '+q.num+' · niveau supérieur à 3,3 V. Vérifie la tolérance de cette entrée.')
 if(['half','full','miniBB'].includes(p.type))for(const q of pins[p.type]){
 const ref=p.id+':'+q.id
 uses.set(ref,0)
 if(!p.explicitOnly)sockets.set(position(p,q.x,q.y).join(),ref)
 }
 }
 const add=k=>{if(uses.has(k))uses.set(k,uses.get(k)+1)}
 const legs=new Map()
 for(const p of parts)if(!p.explicitOnly&&socketTypes.includes(p.type))for(const q of layoutPins(p)){const hole=sockets.get(position(p,q.x,q.y).join());add(hole);if(hole)legs.set(p.id+':'+q.id,hole)}
 // Un fil entre une patte et le trou où elle est déjà plantée (montage importé) est le même contact.
 for(const [a,b] of wires)if(legs.get(a)!==b&&legs.get(b)!==a){add(a);add(b)}
 for(const [key,n] of uses)if(n>1){
  // Le nom écrit sur la plaque, pas le repère interne.
  const [id,hole]=key.split(':'),p=part(id)
  report(p,'Trou '+(pins[p.type].find(q=>q.id===hole)?.name||hole)+' occupé '+n+' fois.')
 }
}
function modelMetrics(m,net){
 const rows=[],cfg=net.config,dt=Math.max(0,m.now-(m.thermalAt||0))
 m.thermalAt=m.now;m.heat??=new Map()
 if(net.physical.sag)rows.push('Chute sous charge '+net.physical.sag.toFixed(3)+' V')
 for(const p of parts){
 if(p.type==='res'){
 const watts=(net.currents[p.id]||0)**2*p.value
 const target=25+80*watts/Math.max(.01,cfg.watts||.25)
 const temp=target+((m.heat.get(p.id)??25)-target)*Math.exp(-dt/30000)
 m.heat.set(p.id,temp);rows.push(p.id+' · '+(watts*1000).toFixed(2)+' mW · '+temp.toFixed(1)+' °C'+(watts>(cfg.watts||.25)?' · surcharge':''))
 }
 if(p.type==='motor'){
 const get=k=>net.voltage(p.id+':'+k)
 const factor=get('GND')===0&&get('VCC')>2&&(get('IN1')>1.5)!==(get('IN2')>1.5)?Math.min(1,Math.max(0,(get('PWM')??logicVoltage())/logicVoltage())):0
 const load=Math.max(0,Math.min(1,(cfg.load||0)/100))
 // Point 50 : courant selon la vitesse atteinte, s'il existe un modèle du moteur.
 const ma=typeof dcMotorCurrent==='function'&&p.speed!=null?dcMotorCurrent(p,factor,cfg):(cfg.stall||700)*Math.min(factor,.12*factor+load)
 rows.push(p.id+' · '+Math.round(ma)+' mA'+(p.speed!=null?' · '+Math.round(Math.abs(p.speed))+' tr/min':'')+(factor&&load>=factor?' · bloqué':''))
 }
 const frame=m.frames?.get(p.id)
 if(frame){
 const sum=pixelCurrent(frame)/20
 rows.push(p.id+' · '+(sum/3).toFixed(2)+' blancs équivalents · '+(20*sum).toFixed(1)+' mA')
 }
 }
 m.metrics=rows
}
function resetVector(text){
 const memory=new Map()
 let base=0,end=false
 for(const line of text.trim().split(/\r?\n/)){
 if(end||!/^:(?:[\da-f]{2}){5,}$/i.test(line))throw Error('Enregistrement HEX invalide.')
 const b=line.slice(1).match(/../g).map(s=>parseInt(s,16)),[n,h,l,t]=b
 if(n+5!==b.length||b.reduce((a,x)=>a+x,0)%256)throw Error('Longueur ou somme de contrôle HEX invalide.')
 if(t===0)for(let i=0;i<n;i++)memory.set(base+h*256+l+i,b[i+4])
 else if(t===1)end=true
 else if(t===4||t===2)base=(b[4]*256+b[5])*(t===4?65536:16)
 }
 if(!end)throw Error('Fin du fichier HEX manquante.')
 function word(i){if(!memory.has(i+1)||!memory.has(i))throw Error('Adresse manquante 0x'+i.toString(16));return memory.get(i)+256*memory.get(i+1)}
 const op=word(0)
 let dest
 if((op&0xf000)===0xc000)dest=2*(1+((op<<20)>>20))
 else if((op&0xfe0e)===0x940c)dest=2*(word(2)+((op&1)<<16)+((op&496)<<13))
 else throw Error('RESET sans saut RJMP ou JMP reconnu.')
 return 'RESET → 0x'+dest.toString(16)+' · instruction 0x'+word(dest).toString(16)+' · '+memory.size+' octets'
}
// Boucles de tâches sans argument. Les temporisations se partagent la même horloge virtuelle.
function cooperativeSource(text){
 const tasks=new Map(),prefix=[]
 let target=''
 for(const line of text.split('\n')){
 if(!line.trim()||line.trim().startsWith('#'))continue
 const def=line.match(/^async def (\w+)\(\):/)
 if(def){target=def[1];tasks.set(target,[]);continue}
 if(!/^\s/.test(line))target=''
 if(target)tasks.get(target).push(line.trim())
 else if(!/(?:u?asyncio\.(?:run|create_task)|run_forever)\(/.test(line))prefix.push(line)
 }
 const blocks=[...tasks].filter(([name,body])=>body[0]==='while True:'&&new RegExp('(?:create_task|run)\\('+name+'\\(\\)').test(text))
 if(!blocks.length||blocks.length>12)throw Error('Utilise create_task avec des tâches sans arguments et while True.')
 let setup='',loop=''
 blocks.forEach(([name,body],i)=>{
 const seq=body.slice(1),pc='taskStep'+i,due='taskDue'+i
 setup+='int '+pc+'=0; long '+due+'=0;\n'
 if(!seq.some(s=>s.startsWith('await ')))throw Error('Attente absente dans '+name)
 const groups=[[]]
 for(const s of seq){
 const sleep=s.match(/^await (?:u?asyncio\.)?sleep(_ms)?\((.+)\)$/)
 if(sleep){groups.at(-1).push(due+'=millis()+('+sleep[2]+')*'+(sleep[1]?1:1000));groups.push([])}
 else if(s.startsWith('await ')||s.endsWith(':'))throw Error('Seules les attentes sleep et sleep_ms sont gérées dans ces tâches.')
 else groups.at(-1).push(s)
 }
 if(!groups.at(-1).length)groups.pop()
 loop+='if(millis()>='+due+'){'
 groups.forEach((g,j)=>{
 const translated=convertPython(prefix.join('\n')+'\nwhile True:\n'+g.map(l=>'    '+l).join('\n')).split('void loop(){').at(-1).trim().replace(/}$/,'')
 loop+=(j?'else ':'')+'if('+pc+'=='+j+'){'+translated+pc+'='+(j+1)%groups.length+';}'
 })
 loop+='}\n'
 })
 const init=convertPython(prefix.join('\n')).split('void loop(){')[0]
 pythonRows=[]
 return setup+init+'void loop(){'+loop+'delay(1);}'
}
