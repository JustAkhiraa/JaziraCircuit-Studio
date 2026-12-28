// Fonctions de chaque broche d'une carte et façons de la nommer (points 16 et 17). Aucun accès à la page.
// Sources, relues le 24 décembre 2026 :
//  ESP32 : tableaux des GPIO du guide ESP-IDF (analogique, tactile, mémoire, USB, entrée seule) ; broches de démarrage dans la
//   documentation d'esptool, « Boot Mode Selection » ; bus par défaut dans les fichiers pins_arduino.h du cœur Arduino.
//  Uno, Nano, Mega, ATmega32U4 : digitalPinHasPWM() et pins_arduino.h du cœur AVR. ATtiny85 : fiche technique, 1.1.
//  Pico : tableau des fonctions du RP2040, 1.4.3. Nucleo : PeripheralPins.c du cœur STM32.
//  Cartes Linux : pinmux.js et rp1.js.
const pinKinds={
 masse:['Masse','GND','#475569'],alim:['Alimentation','+','#c2410c'],adc:['Entrée analogique','ADC','#15803d'],pwm:['PWM','PWM','#7c3aed'],
 i2c:['I²C','I²C','#0369a1'],spi:['SPI','SPI','#be185d'],uart:['Liaison série','TX RX','#a16207'],touch:['Tactile','T','#0f766e'],
 dac:['Sortie analogique','DAC','#4d7c0f'],garde:['À éviter','!','#b91c1c']
}
// « 1-3,7 » donne 1, 2, 3 et 7.
const pinSpan=s=>String(s||'').split(',').filter(Boolean).flatMap(x=>{const [a,b=a]=x.split('-').map(Number);return Array.from({length:b-a+1},(_,i)=>a+i)})
const pinHas=(s,n)=>pinSpan(s).includes(n)
const pinChips={
 esp:{adc:'0,2,4,12-15,25-27,32-39',touch:'0,2,4,12-15,27,32,33',dac:'25,26',flash:'6-11',only:'34-39',boot:'0,2',serial:[1,3]},
 s2:{adc:'1-20',touch:'1-14',dac:'17,18',flash:'26-32',only:'46',boot:'0,46',serial:[43,44]},
 s3:{adc:'1-20',touch:'1-14',flash:'26-32',usb:'19,20',boot:'0,46',serial:[43,44]},
 c3:{adc:'0-5',flash:'12-17',usb:'18,19',boot:'9,8',serial:[21,20]},
 c5:{adc:'1-6',flash:'16-22',usb:'13,14',boot:'28,27',serial:[11,12]},
 c6:{adc:'0-6',flash:'24-30',usb:'12,13',boot:'9,8',serial:[16,17]},
 c61:{adc:'1,3-5',flash:'14-17,19-21',usb:'12,13',boot:'9,8',serial:[11,10]},
 h2:{adc:'1-5',flash:'15-21',usb:'26,27',boot:'9,8',serial:[24,23]},
 h21:{adc:'1-5',flash:'19-25',usb:'17,18',boot:'14,13'},h4:{adc:'28-32',flash:'6-12',usb:'13,14',boot:'14,13'},
 p4:{adc:'16-23,49-54',touch:'2-15',usb:'24,25',boot:'35,36',serial:[37,38]},
 s31:{adc:'42-57',touch:'6-19',dac:'4,5',flash:'26-28,30-32',boot:'61,60',serial:[58,59]}
}
const pinChipOf={esp:'esp',esp38:'esp',s2:'s2',s2m:'s2',s3:'s3',s3cam:'s3',x3:'s3',c3:'c3',xC3:'c3',c5:'c5',c6:'c6',xC6:'c6',c61:'c61',h2:'h2',h21:'h21',h4:'h4',p4:'p4',s31:'s31'}
// Cartes AVR et ATmega32U4 : listes entières, bus à une seule place.
const pinAvr={
 uno:{adc:'14-19',pwm:'3,5,6,9-11',uart:{0:'RX',1:'TX'},spi:{10:'SS',11:'MOSI',12:'MISO',13:'SCK'}},
 nano:{adc:'14-21',pwm:'3,5,6,9-11',uart:{0:'RX',1:'TX'},spi:{10:'SS',11:'MOSI',12:'MISO',13:'SCK'}},
 mega:{adc:'54-69',pwm:'2-13,44-46',uart:{0:'RX0',1:'TX0',19:'RX1',18:'TX1',17:'RX2',16:'TX2',15:'RX3',14:'TX3'},spi:{53:'SS',51:'MOSI',50:'MISO',52:'SCK'}},
 tiny:{adc:'2-5',pwm:'0,1,4',spi:{0:'MOSI',1:'MISO',2:'SCK'}},
 latte:{adc:'4,6,8-10,12,18-23',pwm:'3,5,6,9-11,13',uart:{0:'RX1',1:'TX1'}}
}
pinAvr.delta=pinAvr.latte
// Nucleo : fonctions par nom de port, limitées aux broches des connecteurs Arduino.
const pinStm={
 stm64:{adc:'PA0 PA1 PA4 PA5 PA6 PA7 PA11 PA12 PB0 PB1 PB10',no:'PB10 PA12',PA0:'USART1_TX',PA1:'USART1_RX SPI1_SCK',PA4:'USART2_TX',PA5:'SPI1_SCK USART2_RX',PA6:'SPI1_MISO',PA7:'SPI1_MOSI',PA9:'I2C1_SCL USART1_TX',PA10:'I2C1_SDA USART1_RX',PA11:'SPI1_MISO',PA12:'SPI1_MOSI',PA15:'USART2_RX',PB3:'SPI1_SCK',PB4:'SPI1_MISO',PB5:'SPI1_MOSI',PB6:'I2C1_SCL USART1_TX',PB7:'I2C1_SDA USART1_RX',PB8:'I2C1_SCL',PB9:'I2C1_SDA'},
 stm32:{adc:'PA0 PA1 PA2 PA3 PA4 PA5 PA6 PA7 PB0 PB1',no:'PA4 PB7 PA12 PC14 PC15',PA2:'USART2_TX',PA3:'USART2_RX',PA5:'SPI1_SCK',PA6:'SPI1_MISO',PA7:'SPI1_MOSI',PA9:'I2C1_SCL USART2_TX',PA10:'I2C1_SDA USART2_RX',PA11:'SPI1_MISO',PA12:'SPI1_MOSI',PB0:'SPI1_MISO',PB1:'SPI1_MOSI',PB3:'SPI1_SCK',PB4:'SPI1_MISO',PB5:'SPI1_MOSI',PB6:'I2C1_SCL USART2_TX',PB7:'I2C1_SDA USART2_RX'}
}
const pinPort=pin=>(pin.name||'').match(/\bP[A-F]\d+\b/)?.[0]||''
const picoJobs=n=>[
 {kind:'i2c',text:'I2C'+(n>>1&1)+' '+(n&1?'SCL':'SDA')},
 {kind:'spi',text:'SPI'+(n>>3&1)+' '+['MISO','CS','SCK','MOSI'][n&3]},
 {kind:'uart',text:'UART'+(((n+4)>>3)&1)+' '+['TX','RX','CTS','RTS'][n&3]},
 {kind:'pwm',text:'PWM'+(n>>1&7)+(n&1?'B':'A')}
]
const pinJobCache=new Map()
// Fonctions d'une broche : [{kind, text, main}]. main : choix par défaut du bus sur cette carte.
function pinJobs(type,pin){
 if(!pin||!pins[type])return []
 const key=type+'/'+pin.id
 if(!pinJobCache.has(key))pinJobCache.set(key,pinJobsOf(type,pin))
 return pinJobCache.get(key)
}
function pinJobsOf(type,pin){
 const n=pin.num,label=String(pin.label||pin.name||''),list=[],add=(kind,text,main=true)=>{if(!list.some(j=>j.kind===kind&&j.text===text))list.push({kind,text,main})}
 if(/^(?:A?GND|VSS)\b/.test(label))add('masse',label)
 else if(n==null&&/^(?:5V|VIN|3V3|3\.3V|VBUS|VSYS|VCC|1V8|IOREF|VDD)/.test(label))add('alim',label)
 if(n==null)return list
 const wire=wirePins[type],spi=spiPins[type]
 const bus=()=>{if(wire?.[0]===n)add('i2c','SDA');if(wire?.[1]===n)add('i2c','SCL');if(spi)['MOSI','SCK','MISO'].forEach((k,i)=>{if(spi[i]===n)add('spi',k)})}
 const chip=pinChips[pinChipOf[type]],avr=pinAvr[type],stm=pinStm[type]
 if(chip){
  const analog=pinHas(chip.adc,n);if(analog)add('adc','ADC')
  if(!pinHas(chip.only,n))add('pwm','PWM',false)
  bus()
  chip.serial?.forEach((k,i)=>{if(k===n)add('uart',i?'RX':'TX')})
  if(pinHas(chip.touch,n))add('touch','tactile')
  if(pinHas(chip.dac,n))add('dac','DAC')
  if(pinHas(chip.only,n))add('garde','entrée seule'+(chip===pinChips.esp?', sans rappel interne':''))
  if(pinHas(chip.flash,n))add('garde','mémoire de la carte')
  if(pinHas(chip.usb,n))add('garde','USB de la puce')
  if(pinHas(chip.boot,n))add('garde','lue au démarrage')
  if(chip===pinChips.esp&&n===12)add('garde','au démarrage, un 1 empêche la carte de lancer le programme')
 }else if(avr){
  if(pinHas(avr.adc,n))add('adc','ADC');if(pinHas(avr.pwm,n))add('pwm','PWM')
  bus();if(avr.uart?.[n])add('uart',avr.uart[n]);if(avr.spi?.[n])add('spi',avr.spi[n])
  if(type==='tiny'&&n===5)add('garde','RESET : utilisable seulement si on change les fusibles')
 }else if(stm){
  const port=pinPort(pin)
  if(stm.adc.split(' ').includes(port))add('adc','ADC')
  if(!stm.no.split(' ').includes(port))add('pwm','PWM')
  for(const s of (stm[port]||'').split(' ').filter(Boolean)){const [unit,role]=s.split('_');add(unit.startsWith('I2C')?'i2c':unit.startsWith('SPI')?'spi':'uart',unit+' '+role,unit.startsWith('I2C')&&!!wire?.includes(n))}
 }else if(/^pico/.test(type)){
  if(n>=26&&n<=28)add('adc','ADC'+(n-26))
  for(const j of picoJobs(n))add(j.kind,j.text,j.kind==='pwm'||j.kind==='i2c'&&!!wire?.includes(n)||j.kind==='spi'&&!!spi?.includes(n)||j.kind==='uart'&&n<2)
 }else if(type==='pi5'){
  for(const f of rp1Functions(n)){
   const m=f.match(/^(I2C\d)_(SDA|SCL)$|^(SPI\d)_(SCLK|SIO\[[01]\]|CSn\[0\])$|^(UART\d)_(TX|RX)$|^(PWM\d)\[(\d)\]$/);if(!m)continue
   if(m[1])add('i2c',m[1]+' '+m[2],!!wire?.includes(n));if(m[3])add('spi',m[3]+' '+({SCLK:'SCK','SIO[0]':'MOSI','SIO[1]':'MISO','CSn[0]':'CS'})[m[4]],!!spi?.includes(n));if(m[5])add('uart',m[5]+' '+m[6],n===14||n===15);if(m[7])add('pwm',m[7]+' voie '+m[8])
  }
 }else if(muxHas(type)){
  if(analogPins[type]?.has(n))add('adc','ADC, 1,8 V au plus')
  for(const f of muxFns(type,n))if(f.kind)add(f.kind==='I2C'?'i2c':f.kind==='SPI'?'spi':f.kind==='UART'?'uart':'pwm',f.unit+(f.role?' '+f.role:''),f.kind==='PWM'||f.kind==='I2C'&&!!wire?.includes(n)||f.kind==='SPI'&&!!spi?.includes(n))
  if(pwmPins[type]?.has(n)&&!list.some(j=>j.kind==='pwm'))add('pwm','PWM')
  bus()
 }else bus()
 return list
}
const pinCan=(type,pin,kind)=>pinJobs(type,pin).some(j=>j.kind===kind)
// ── Trois façons de nommer une broche ──────────────────────────────────
const pinNamings=[['nom','Nom imprimé sur la carte'],['position','Position sur le connecteur'],['code','Nom à écrire dans le programme']]
const pinSides={t:'haut',b:'bas',l:'gauche',r:'droite'}
// Numéro physique : celui du constructeur quand il existe (connecteur, Pico, boîtier), sinon la place comptée sur le dessin.
function pinSpot(type,pin){
 const id=pin.id,n=+id.match(/\d+$/)?.[0],all=pins[type]||[],row=id[0]
 if(/^p9_/.test(id))return 'P9.'+n
 if(type==='bone'||type==='green')return 'P8.'+n
 if(/^h\d+$/.test(id))return String(n)
 const top=all.filter(p=>/^t\d+$/.test(p.id)).length
 if(/^pico/.test(type)||type==='tiny'){if(row==='b')return String(n+1);if(row==='t')return String(all.length-n)}
 if(/^[tblr]\d+$/.test(id)&&top+1)return pinSides[row]+' '+(n+1)
 return String(all.indexOf(pin)+1)
}
function pinInCode(type,pin){
 if(pin.num==null)return ''
 if(type==='bone'||type==='green')return pin.num>900?'P9_'+(pin.num-900):'P8_'+pin.num
 const avr=pinAvr[type]
 if(avr&&['uno','nano','mega'].includes(type)&&pinHas(avr.adc,pin.num))return 'A'+(pin.num-pinSpan(avr.adc)[0])
 return String(pin.num)
}
function pinCalled(type,pin,naming){
 const name=pin.name||pin.label||pin.id
 if(naming==='position')return pinSpot(type,pin)
 if(naming==='code')return pinInCode(type,pin)||pin.label||name
 return name
}
// ── Ce que la vraie carte refuse ───────────────────────────────────────
// Sur ces cartes, analogWrite() écrit 0 ou 1 quand la broche n'a pas de PWM (cœurs AVR et STM32).
const pinHalf=new Set(['uno','nano','mega','tiny','latte','delta','stm64','stm32'])
const pinOf=(type,n)=>(pins[type]||[]).find(p=>p.num===n)
const pinInputOnly=(type,n)=>pinHas(pinChips[pinChipOf[type]]?.only,n)
const pinWrites=new Set(['digitalWrite','analogWrite','ledcWrite','tone','servoWrite','pulseDuty','pulseNs'])
function pinTell(vm,text){const id=(vm.port?.owner||controller())?.id;if(id)partTip(vm,id,text)}
const pinInputNote=n=>'GPIO '+n+' est une entrée seulement : cette broche ne peut pas commander une pièce. Choisis une autre broche.'
// Rend null (rien à changer), « rien » (l'appel est sans effet) ou le nouvel appel [fonction, arguments].
function pinGate(vm,call,args){
 const type=vm.model||'esp',n=+args[0]
 if(call==='pinMode'&&pinInputOnly(type,n)){
  const mode=+args[1]
  if(mode===1){pinTell(vm,pinInputNote(n));return ['pinMode',[n,0]]}
  if(mode>1&&pinChipOf[type]==='esp'){pinTell(vm,'GPIO '+n+' n’a pas de résistance de rappel interne. Ajoute une résistance de 10 kΩ, ou choisis une autre broche.');return ['pinMode',[n,0]]}
  return null
 }
 if(!pinWrites.has(call))return null
 if(pinInputOnly(type,n)){pinTell(vm,pinInputNote(n));return 'rien'}
 if(call==='analogWrite'&&pinHalf.has(type)){
  const pin=pinOf(type,n);if(!pin||pinCan(type,pin,'pwm'))return null
  const v=+args[1]||0
  if(v>0&&v<255)pinTell(vm,'La broche '+pinInCode(type,pin)+' n’a pas de PWM sur cette carte : analogWrite() y écrit 0, ou 1 à partir de 128. Broches PWM : '+pins[type].filter(p=>pinCan(type,p,'pwm')).map(p=>pinInCode(type,p)).filter((x,i,a)=>a.indexOf(x)===i).sort((a,b)=>a-b).join(', ')+'.')
  return ['digitalWrite',[n,v>=128?1:0]]
 }
 return null
}
const pinNaming=()=>pinNamings.some(([k])=>k===prefs.naming)?prefs.naming:'nom'
// Texte lu au survol et dans les listes.
function pinTitle(p,pin){
 const name=pin.name||pin.label||pin.id;if(!isBoard(p))return name
 const naming=pinNaming(),head=naming==='nom'?name:naming==='position'?'Position '+pinSpot(p.type,pin)+' · '+name:pin.num==null?name:pinInCode(p.type,pin)+' dans le programme · '+name
 if(!prefs.pinShow)return head
 const jobs=pinJobs(p.type,pin).filter(j=>prefs.pinShow==='tout'||j.kind===prefs.pinShow).filter(j=>!name.includes(j.text)).slice(0,5)
 return head+(jobs.length?' · '+jobs.map(j=>j.text).join(', '):'')
}
