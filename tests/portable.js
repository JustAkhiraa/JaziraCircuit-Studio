// Outil des essais : adapte un montage à une carte de référence de Wokwi. L'appli ne s'en sert pas.
// Transfert explicite. L'original reste indépendant du montage d'observation.
function portableProject(input,py,replaceUnavailable=false){
 const d=validateProject(input),assignments=[],replace=new Map(),notes=[]
 const selected=d.parts.filter(p=>['Local','Interface','Virtuel'].includes(fixtureSupport(p.type))||p.type==='customChip'&&p.logic||replaceUnavailable&&['s31','c61'].includes(p.type))
 if(!selected.length)throw Error('Aucun profil local à adapter.')
 const unique=id=>{while(d.parts.some(p=>p.id===id))id+='x';return id}
 const add=(id,type,x,y,options={})=>{id=unique(id);d.parts.push({type,id,x,y,...options});return id}
 const link=(a,b,c=2)=>d.wires.push([a,b,c,[]])
 const names=new Set(d.wires.flatMap(w=>w.slice(0,2)))
 for(const p of selected){
  const {id,x,y,type}=p
  const src=key=>id+':'+key
  const bind=(pin,end)=>{
   replace.set(src(pin.id),end)
   const [to,key]=end.split(':'),unit=d.parts.find(q=>q.id===to)
   assignments.push(src(pin.id)+' ('+(pin.name||pin.label||pin.id)+') → '+to+' '+exchangePin(unit.type,pins[unit.type].find(k=>k.id===key)))
  }
  if(isBoard(p)){
   const target=['latte','delta'].includes(type)?'mega':'s3'
   if(py&&target==='mega')throw Error('Utilise le programme Arduino pour migrer les GPIO 5 V.')
   const used=pins[type].filter(pin=>names.has(src(pin.id)))
   const occupied=new Set(used.map(k=>k.num)),map=new Map()
   const available=[4,5,6,7,15,16,17,18,8,9,10,11,12,13,14,21,38,39,40,41,42,47].filter(k=>!occupied.has(k))
   p.type=target;p.rot=0
   notes.push(catalog[type].name+' → '+catalog[target].name+' (test logique GPIO uniquement).')
   for(const k of used){
    let match=pins[target].find(a=>k.num==null?a.label===k.label:a.num===k.num)
    if(!match&&k.num!=null){
     if(!map.has(k.num))map.set(k.num,available.shift())
     match=pins[target].find(a=>a.num!=null&&a.num===map.get(k.num))
    }
    if(!match)throw Error('Pas de broche disponible pour '+id+' '+k.label)
    bind(k,src(match.id))
   }
   if(map.size){
    const key=py?'main.py':'sketch.ino'
    // Ne remplacer que les appels à numéro littéral et les constantes qui servent de broches.
    let code=d.files[key]
    for(const [a,b] of map){
     const call='(?:pinMode|digitalRead|digitalWrite|analogRead|analogWrite|Pin)'
     code=code.replace(new RegExp('(\\b'+call+'\\s*\\(\\s*)'+a+'\\b','g'),(_,s)=>s+b)
     code=code.replace(new RegExp('(\\b(\\w+)\\s*=\\s*)'+a+'\\b','g'),(s,prefix,n)=>new RegExp('\\b'+call+'\\s*\\(\\s*'+n+'\\b').test(code)?prefix+b:s)
     notes.push('GPIO '+a+' → '+b+'. Vérifier les tableaux, expressions et sources secondaires.')
    }
    d.files[key]=code
   }
  }else if(type==='customChip'){
   const gate=({NOT:'inv',AND:'and2',OR:'or2',XOR:'xor2'})[p.logic]
   const ports={P1:'A',P3:'Q'}
   if(gate!=='inv')ports.P2='B'
   if(!gate||[...names].some(ref=>ref.startsWith(id+':')&&!Object.hasOwn(ports,ref.split(':')[1])))throw Error('Câblage incompatible avec la porte logique sélectionnée.')
   p.type=gate
   for(const [key,value] of Object.entries(ports))bind({id:key},src(value))
   notes.push('Puce '+id+' → porte '+p.logic+'. Seule la fonction logique locale est transférée.')
   delete p.logic;delete p.rawType;delete p.ports
  }else if(type==='e22'){
   p.type='and2'
   const ref=add(id+'Ground','ground',x+30,y+138)
   for(const k of pins[type])bind(k,k.id==='GND'?ref+':GND':src(({EN:'A','3V3':'B',RDY:'Q'})[k.id]))
   notes.push('E22 → fonction logique EN et alimentation vers RDY, masse de référence. Aucun protocole radio.')
  }else if(type==='stepper'){
   p.type='driver'
   const motor=add(id+'Coils','bipolar',x,y+220)
   for(const k of pins[type])bind(k,src(({VCC:'VDD',GND:'GND.1'})[k.id]||k.id))
   for(const name of ['SLEEP','RESET','VMOT'])link(src('VDD'),src(name),0)
   for(const name of ['GND.2','ENABLE'])link(src('GND.1'),src(name),1)
   for(const [port,coil] of [['1A','A+'],['1B','A-'],['2A','B+'],['2B','B-']])link(src(port),motor+':'+coil)
   notes.push('STEP/DIR → A4988 et moteur bipolaire en pas entiers. Alimentation virtuelle uniquement.')
  }else if(type==='motor'||type==='capacitor'){
   p.type='probe8'
   const lines=type==='motor'?['IN1','IN2','PWM','VCC']:['1','2']
   if(type==='capacitor'){
    const board=d.parts.find(isBoard),gnd=board&&pins[board.type].find(pin=>pin.label==='GND')
    if(gnd)link(src('GND'),board.id+':'+gnd.id,1)
   }
   for(const k of pins[type])bind(k,src(k.id==='GND'?'GND':'D'+lines.indexOf(k.id)))
   notes.push(catalog[type].name+' → analyseur logique. Observation des commandes seulement, sans rotation ni charge RC.')
  }else throw Error(onlyHere.includes(type)?'Wokwi n’a pas de '+catalog[type].name.toLowerCase()+'. Ce montage reste dans le studio.':'Profil non géré.')
 }
 d.wires=d.wires.map(w=>[replace.get(w[0])||w[0],replace.get(w[1])||w[1],...w.slice(2)])
 delete d.lab.origin
 const clean=validateProject(d)
 const diagram=diagramData(clean,py)
 const explanation=['Conversion expérimentale pour Wokwi',...notes,'Correspondance des broches',...assignments,'Pour reprendre le montage complet dans JaziraCircuit, importer opencircuit.json.'].join('\n')
 return {data:clean,diagram,explanation,files:{...Object.fromEntries(Object.entries(clean.files).filter(([k])=>k.endsWith('.py')===py)),...(!py&&d.lab.libraries?{'libraries.txt':d.lab.libraries}:{}),'diagram.json':JSON.stringify(diagram,null,2),'opencircuit.json':JSON.stringify(validateProject(input),null,2),'correspondance.txt':explanation}}
}
function adaptedProject8(id){
 const test=adapterTrial(id),d=fromDiagram(test.diagram,{'sketch.ino':test.source})
 d.name='Adaptation · '+catalog[id].name
 return d
}
