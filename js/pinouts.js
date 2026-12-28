// Les identifiants stables servent à relire les projets. « port » est le
// marquage du connecteur et du fichier diagram.json, quelle que soit la rotation.
function bank(type,side,order,center,edge,pitch=16){
 const entries=order.split(' ')
 entries.forEach((s,i)=>{
  const [id,port=id]=s.split('='),pin=pins[type].find(k=>k.id===id)
  const t=center+(i-(entries.length-1)/2)*pitch
  const [x,y]=side==='top'||side==='bottom'?[t,edge]:[edge,t]
  Object.assign(pin,{port,name:port===id?id:port+' · '+id,side,x,y})
 })
}
bank('dht','bottom','VCC DATA=SDA NC GND',60,106)
bank('sonar','bottom','VCC TRIG ECHO GND',60,106)
bank('pot','bottom','GND SIG VCC',60,103)
bank('buzz','bottom','GND=1 SIG=2',60,103)
bank('servo','left','GND VCC=V+ SIG=PWM',55,-24)
bank('oled','top','GND VCC SCL SDA',60,-17)
bank('seven','top','G F COM2=COM.2 A B',60,-24)
bank('seven','bottom','E D COM=COM.1 C DP',60,104)
bank('rgb','bottom','R COM G B',0,16)
bank('rfid','left','SDA SCK MOSI MISO IRQ GND RST 3V3=3.3V',45,-24)
bank('lcd','left','GND VCC SDA SCL',49,-26)
bank('encoder','right','A=CLK B=DT SW VCC GND',49,155)
bank('ldr','right','VCC GND DO SIG=AO',49,155)
bank('stick','bottom','VCC Y=VERT X=HORZ SW=SEL GND',64,122,22)
bank('relay','left','VCC GND SIG=IN',49,-26)
bank('relay','right','NC COM NO',49,154)
for(const type of ['keypad','bipolar','motor','stepper'])bank(type,'bottom',connector[type],64,122, type==='keypad'?16:20)
bank('matrix','bottom','GND VCC DIN DOUT',64,122,22)
for(const pin of pins.seven)if(pin.id.startsWith('COM'))pin.net='common'
for(const pin of pins.button)pin.port=pin.name.split(' ')[0]
pins.led[1].port='C'
pins.buzz[0].name='1 · GND (−)';pins.buzz[1].name='2 · Signal (+)'
pins.rgb[1].y=32
for(const type of Object.keys(connector)){
 if(logicTable[type]){
  for(const pin of pins[type]){
   if(type==='inv'&&pin.id==='A')pin.port='IN'
   if(type==='mux'&&pin.id==='S')pin.port='SEL'
   if(pin.id==='Q'&&!type.startsWith('df'))pin.port='OUT'
   if(pin.port)pin.name=pin.port
  }
  continue
 }
 const list=pins[type],xs=list.map(p=>p.x),ys=list.map(p=>p.y)
 const l=Math.min(-6,...xs)-7,t=Math.min(-6,...ys)-7
 const r=Math.max(extras[type]?132:122,...xs)+7,b=Math.max(94,...ys)+7
 catalog[type].box=[l,t,r-l,b-t].join(' ')
}
catalog.rgb.box='-36 -70 72 112'
function connectorArt(type,contacts=pins[type]){
 return contacts.map(({x,y,side,port,id})=>{
  const rgb=type==='rgb',vertical=side==='bottom'||side==='top'
  const dx=side==='right'?-1:side==='left'?1:0,dy=side==='bottom'?-1:side==='top'?1:0
  const text=type==='buzz'?id==='GND'?'−':'+':type==='seven'&&port.startsWith('COM')?'C'+port.at(-1):port
  const pitch=vertical?Math.min(32,...contacts.filter(p=>p.y===y&&p.x!==x).map(p=>Math.abs(p.x-x))):32
  const w=Math.min(pitch-.7,Math.max(13,text.length*4.6+3)),tx=x+dx*(8+w/2),ty=y+dy*14
  const stem=rgb?(id==='COM'?path('M-8 16V32','#8793a0',4):''):path('M'+x+' '+y+'l'+dx*28+' '+dy*28,'#8693a4',4)
  return stem+rect(tx-w/2,ty-5.8,w,11.6,'#162232',2)+txt(tx,ty+2.6,text,Math.min(7.3,(w-1)/(text.length*.69)),'white','font-weight="600"')+
  dot(x,y,4.6,'#414854','stroke="#d3a454" stroke-width="1.7"')
 }).join('')
}
function displayLevel(p,get,key){
 const v=get(key),c=get('COM')
 if(v==null||c==null)return 0
 const diff=p.common==='anode'?c-v:v-c
 return diff<1.3?0:Math.min(1,diff/logicVoltage())
}
function signalPin(part,key,ioNet=io){
 const cpu=ioNet?.owner&&parts.find(p=>p.id===ioNet.owner)||controller()
 if(!cpu||!ioNet?.root)return
 const ref=ioNet.root(part.id+':'+key)
 return pins[cpu.type].find(k=>k.num!=null&&ioNet.root(cpu.id+':'+k.id)===ref)?.num
}
// Séquence de commande à pas entiers ou demi-pas, 200 pas par tour.
function stepPhase(p,get){
 const coil=k=>Math.sign((get(k+'+')??0)-(get(k+'-')??0))
 const a=coil('A'),b=coil('B')
 if(!a&&!b)return
 const phase=Math.round(Math.atan2(b,a)*4/Math.PI)
 if(p.phase!=null){
  const d=(phase-p.phase+12)%8-4
  if(Math.abs(d)<3)p.angle=Math.round(((p.angle||0)+d*.9)*10)/10
 }
 p.phase=phase
}

// Arduino. Les doubles contacts des bus I²C et SPI partagent le même réseau.
for(const p of pins.nano)p.y=p.y===14?100:14
for(const [i,port] of ['GND.3','RESET.3','11.2','13.2','5V.2','12.2'].entries()){
 const label=port.split('.')[0].replace('RESET','RST')
 pins.nano.push({id:'icsp'+i,x:258+i%2*17,y:40+Math.floor(i/2)*17,port,label,num:pinNumber(label),name:port+' · ICSP',inner:true})
}
function megaLayout(){
 const remaining=pins.mega.slice(),ordered=[]
 function add(port,x,y,side){
  const label=port.replace(/\.[1-5]$/,'').replace('3.3V','3V3').replace('RESET','RST')
  const i=remaining.findIndex(p=>p.label===label)
  const pin=i<0?{id:'ext'+ordered.length,label}:remaining.splice(i,1)[0]
  ordered.push(Object.assign(pin,{x,y,side,port,name:port}))
 }
 const top='SCL SDA AREF GND.1 '+sequence(0,14).split(' ').reverse().join(' ')+' '+sequence(14,8)
 const bottom='IOREF RESET 3.3V 5V GND.2 GND.3 VIN '+Array.from({length:16},(_,i)=>'A'+i).join(' ')
 top.split(' ').forEach((port,i)=>add(port,40+i*18,14,'top'))
 bottom.split(' ').forEach((port,i)=>add(port,94+i*18,303,'bottom'))
 ;('5V.1 5V.2 '+sequence(22,32)+' GND.4 GND.5').split(' ').forEach((port,i)=>add(port,523+i%2*19,14+Math.floor(i/2)*17,'right'))
 if(remaining.length)throw Error('Connecteur Mega incomplet')
 pins.mega=ordered
 catalog.mega.box='-6 -5 580 330'
 dataSheets.mega='ATmega2560 · 54 numériques et 16 analogiques'
}
megaLayout()
for(const t of ['nano','mega','uno']){
 for(const p of pins[t]){
  if(p.label==='SCL'||p.label==='SDA'){
   p.num=(t==='mega'?20:18)+Number(p.label==='SCL')
   if(t==='uno')p.port=p.label==='SCL'?'A5.2':'A4.2'
  }
  if(p.num!=null)p.net='io'+p.num
  if(['GND','RST','5V'].includes(p.label))p.net=p.label
  if(!p.port)p.port=({RST:'RESET',REF:'AREF','3V3':'3.3V'})[p.label]
  if(t==='nano'&&!p.inner){
   if(p.label==='RST'&&p.y===14)p.port='RESET.2'
   if(p.label==='GND')p.port=p.y===14?'GND.2':'GND.1'
  }
 }
}
for(const [i,p] of pins.esp.entries())p.port='VIN GND.2 D13 D12 D14 D27 D26 D25 D33 D32 D35 D34 VN VP EN 3V3 GND.1 D15 D2 D4 RX2 TX2 D5 D18 D19 D21 RX0 TX0 D22 D23'.split(' ')[i]
for(const t of ['pico','picow','pico2','pico2w']){
 let g=0
 for(const p of [...pins[t].slice(20),...pins[t].slice(0,20).reverse()]){
  if(p.num!=null)p.port='GP'+p.num
  if(['GND','AGND'].includes(p.label))p.port='GND.'+(++g)
  if(p.label==='REF')p.port='ADC_VREF'
  if(p.label==='EN')p.port='3V3_EN'
 }
}
for(const t of ['s3','esp38']){
 for(const p of pins[t]){
  if(p.num===(t==='s3'?43:1))p.port='TX'
  if(p.num===(t==='s3'?44:3))p.port='RX'
 }
}
for(const t of models){
 for(const p of pins[t]){
  if(p.label==='GND'||p.label==='AGND')p.net='GND'
  if(p.label==='3V3'||p.label==='5V')p.net=p.label
  if(p.vertical)p.side=p.x<90?'left':'right'
  if(p.port&&!p.name?.includes(p.port))p.name=p.port+' · '+(p.name||p.label)
 }
}
for(const type of ['half','full']){
 for(const p of pins[type]){
  const n=Number(p.id.slice(1)),row='jihgfedcba'.indexOf(p.id[0])
  p.port=row>=0?n+(row<5?'t.':'b.')+'abcdefghij'[row]:['tp','tn','bp','bn']['+-PN'.indexOf(p.id[0])]+'.'+(n+1)
 }
}
function defaultPose(p){
 if(['esp','esp38'].includes(p.type)){
  p.rot=270;p.x+=100;p.y+=274
 }
}

const guideTips={
 led:'La patte coudée est l’anode A (+). La patte droite est la cathode C (−), aussi appelée K.',
 button:'Les deux bornes 1 sont reliées entre elles. Même chose pour les deux bornes 2. Un appui relie les groupes 1 et 2.',
 seven:'Les deux broches C1 et C2 du dessin correspondent à COM.1 et COM.2. DP commande le point décimal.',
 dht:'La broche SDA transporte les données du DHT22. Laisse NC libre.',
 stick:'À gauche, HORZ est au maximum. Vers le haut, VERT est au maximum. Appuie au centre pour activer SEL.',
 rfid:'SDA sélectionne le lecteur SPI. Le passage de badge est simulé. Le protocole SPI complet reste hors de ce modèle.',
 relay:'Au repos, COM est relié à NC. Quand la bobine est activée, COM est relié à NO. Choisis le niveau actif dans les propriétés.',
 lcd:'Interface I²C. La variante parallèle à 16 broches est distincte.',
 matrix:'Relie DOUT au DIN du module suivant pour chaîner les trames NeoPixel. Chaque matrice consomme lignes × colonnes pixels.',
 bipolar:'Les entrées A et B suivent les phases du moteur. Utilise le module STEP/DIR pour les impulsions.',
 full:'Chaque groupe de cinq trous A–E ou F–J forme une liaison. Les quatre rails sont indépendants.',
 res:'Les deux pattes sont interchangeables. L’anneau de tolérance est le plus espacé.'
}
function pinGuide(instance){
 const first=instance?.type||'led'
 const list=Object.keys(catalog).filter(t=>pins[t]).map(t=>[t,catalog[t].name]).sort((a,b)=>a[1].localeCompare(b[1],'fr'))
 panel('Brochage des composants',pick('pinType','Composant',list,first)+'<div id="pinGuide"></div>',true)
 function draw(){
  const type=val('pinType'),actual=instance?.type===type?instance:null
  const p=actual||{id:'sample',type,x:0,y:0,anodeRight:true,rowContacts:true,value:220,common:'anode'}
  const def=exchangeTypes[type],tips=guideTips[type==='half'?'full':type]
  const name=pin=>def?exchangePin(type,pin):pin.name||pin.id
  const sorted=layoutPins(p).slice().sort((a,b)=>a.y-b.y||a.x-b.x)
  const net=actual?network(pressed):null
  const linked=new Map()
  if(net)for(const peer of parts.filter(q=>q!==p)){
   for(const k of pins[peer.type]){
    const key=net.root(peer.id+':'+k.id),arr=linked.get(key)||[]
    if(arr.length<3)arr.push(tag(peer)+' · '+(k.port||k.label||k.id))
    linked.set(key,arr)
   }
  }
  const view=$('pinGuide')
  const text=tips||dataSheets[type]||''
  const tip=type==='seven'||type==='rgb'?' Commun '+(p.common==='anode'?'positif, allumage par LOW.':'négatif, allumage par HIGH.'):''
  const art=component({...p,x:0,y:0,rot:0})
  view.innerHTML='<div class="pinPlan"><svg viewBox="'+catalog[type].box+'">'+defs+art+'</svg></div>'+
  note((def?'Référence de câblage · '+def:nativeModule(p)?'Module personnalisé Wokwi · brochage local':'Profil local')+' · vue à 0°')+
  (text||tip?note(text+tip):'')+
  (!type.startsWith('custom')||type==='customChip'?'<p><a style="color:inherit" href="Banc-essai.html?modele='+type+'" target="_blank" rel="noopener">Voir l’essai de ce composant ↗</a></p>':'')+
  '<input type="search" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Filtrer les broches" id="pinSearch" placeholder="Rechercher une broche…"><div class="pinPorts"></div><p role="status" id="portInfo"></p>'
  const keys=[...view.querySelectorAll('.pin')]
  function show(k){
   for(const el of keys)el.classList.toggle('highlight',el.dataset.key===p.id+':'+k.id)
   const other=net&&linked.get(net.root(p.id+':'+k.id))
   $('portInfo').textContent=[k.name?.startsWith(name(k)+' ·')?'':name(k),k.name||k.id,isBoard(p)?k.num!=null?(boardVoltage(p)===5?'Logique 5 V':'Logique 3,3 V · vérifier avant tout raccordement à 5 V'):({'5V':'5 V','3V3':'3,3 V',GND:'0 V'})[k.label]:'',other?.join(', ')].filter((s,i,a)=>s&&a.indexOf(s)===i).join(' · ')
  }
  function filter(){
   const q=normalize(val('pinSearch'))
   const container=view.querySelector('.pinPorts')
   const visible=sorted.filter(k=>normalize(name(k)+' '+k.name).includes(q))
   container.innerHTML=visible.map((k,i)=>'<button data-idx="'+i+'">'+esc(name(k))+'</button>').join('')||note('Aucune broche correspondante.')
   for(const el of container.querySelectorAll('button')){
    el.onfocus=el.onmouseenter=el.onclick=()=>show(visible[el.dataset.idx])
   }
   if(visible[0])show(visible[0])
  }
  for(const el of keys)el.onmouseenter=el.onclick=()=>show(sorted.find(k=>el.dataset.key===p.id+':'+k.id))
  $('pinSearch').oninput=filter
  filter()
 }
 $('pinType').onchange=draw;draw()
}

// Broche qui entend ECHO : directement, ou derrière un pont diviseur (5 V vers 3,3 V) si la tension suffit.
function echoPin(p,net=io){
 const direct=signalPin(p,'ECHO',net)
 if(direct!=null||!net?.root)return direct
 const cpu=net.owner&&parts.find(q=>q.id===net.owner)||controller(),echo=net.root(p.id+':ECHO'),zero=k=>net.voltage(k)===0,ends=parts.filter(r=>r.type==='res').map(r=>[net.root(r.id+':1'),net.root(r.id+':2'),r.value||220,zero(r.id+':1'),zero(r.id+':2')])
 for(const [a,b,ohms] of ends){
  if(a===b||a!==echo&&b!==echo)continue
  const node=a===echo?b:a,num=pins[cpu?.type]?.find(k=>k.num!=null&&net.root(cpu.id+':'+k.id)===node)?.num
  if(num==null)continue
  let down=0
  for(const [c,d,r,c0,d0] of ends)if(c!==echo&&d!==echo&&(c===node&&d0||d===node&&c0))down+=1/r
  const volts=(net.voltage(p.id+':VCC')||0)/(1+ohms*down)
  if(volts>=(logicLevels[logicFamily(cpu.type)]?.high??2))return num
 }
}
function moduleReady(p,net=io){
 if(!p||!net?.voltage)return false
 const signals=keys=>{
  const found=keys.split(' ').map(k=>signalPin(p,k,net))
  return !found.includes(undefined)&&new Set(found).size===found.length
 }
 if(p.type==='keypad'){
  if(p.key)net=network(new Set(),-2)
  return signals(layoutPins(p).map(k=>k.id).join(' '))
 }
 const v=net.voltage(p.id+':'+(p.type==='rfid'?'3V3':'VCC'))
 if(!(v>2&&net.voltage(p.id+':GND')===0))return false
 switch(p.type){
  case 'rfid':return signals('SDA SCK MOSI MISO')&&net.voltage(p.id+':RST')!==0
  case 'encoder':return signals('A B')
  case 'dht':return signals('DATA')
  case 'sonar':{const trig=signalPin(p,'TRIG',net),echo=echoPin(p,net);return trig!=null&&echo!=null&&trig!==echo}
  default:return true
 }
}
function echoPulse(net,vm,pin,high,timeout=1000000){
 if(!high)return 0
 for(const p of parts.filter(p=>p.type==='sonar')){
  if(!moduleReady(p,net)||echoPin(p,net)!==pin)continue
  const n=signalPin(p,'TRIG',net)
  if(!vm.pulses?.has(n))continue
  vm.pulses.delete(n)
  const us=Math.round((p.distance??40)*58)
  return us<=timeout?us:0
 }
 return 0
}
// width : le programme choisit lui-même la durée des niveaux (C++ sur une carte rapide). Le pilote A4988 demande
// 1 µs au moins à 1 et 1 µs au moins à 0 (fiche technique, durées tA et tB). Un pas plus court est perdu.
function stepSignal(p,net,t=net.now,width=false,run){
 const high=net.voltage(p.id+':STEP')>1.5
 if(width&&!stepWidth(p,high,t||0,run)){p.prevStep=high;return}
 // Point 50 : un pas trop rapide pour la charge est perdu (motor-model.js).
 const accepted=p=>stepAccepted(p,t||0,net.config||{})
 if(high&&!p.prevStep&&moduleReady(p,net)&&accepted(p))p.angle=(p.angle||0)+(net.voltage(p.id+':DIR')>1.5?1:-1)*1.8/(p.turns||1)
 p.prevStep=high
}
