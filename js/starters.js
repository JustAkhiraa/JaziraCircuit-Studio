// Les profils décrivent des connecteurs GPIO et leur convention de numérotation.
const modelLinks={}
families[0]=['ESP32','esp','esp38','s3','s2','s2m','c3','c5','c6','c61','h2']
families.push(['STM32'])
function addProfile(group,id,name,list,box,hint,link){
 families[group].push(id);models.push(id)
 pins[id]=list;catalog[id]={name,box}
 dataSheets[id]=hint;aliases[id]=hint
 if(link)modelLinks[id]=link
}
addProfile(0,'p4','ESP32-P4 Function EV Board',header('3V3 5V 7 5V 8 GND 23 37 GND 38 21 22 20 GND 6 5 3V3 4 3 GND 2 NC NC 36 GND 32 NC NC 33 GND 26 54 48 GND 53 46 47 27 GND NC','J1.'),'-5 -6 390 190','J1 · 40 positions · 3,3 V','https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4-function-ev-board/user_guide.html')
for(const [id,title,numbers,url] of [
 ['x3','S3','1 2 3 4 5 6 43 44 7 8 9','xiao_esp32s3_getting_started'],
 ['xC3','C3','2 3 4 5 6 7 21 20 8 9 10','XIAO_ESP32C3_Getting_Started'],
 ['xC6','C6','0 1 2 21 22 23 16 17 19 20 18','xiao_esp32c6_getting_started']
]){
 const num=numbers.split(' ')
 const io=rows('5V GND 3V3 '+num.slice(7).reverse().join(' '),num.slice(0,7).join(' '),100,22)
 for(const p of io)if(p.num!=null){
  p.alias='D'+num.indexOf(p.label);p.name=p.alias+' / GPIO '+p.label
 }
 addProfile(0,id,'XIAO ESP32-'+title,io,'-5 -6 198 127','Seeed Studio · D0 à D10 · 3,3 V','https://wiki.seeedstudio.com/'+url+'/')
}
const sequence=(start,n)=>Array.from({length:n},(_,i)=>i+start).join(' ')
const megaPins=rows('GND 5V '+sequence(0,35),sequence(35,19)+' '+Array.from({length:16},(_,i)=>'A'+i).join(' ')+' 3V3 GND',169,14)
for(const pin of megaPins)if(/^A/.test(pin.label))pin.num=54+Number(pin.label.slice(1))
addProfile(1,'mega','Mega 2560 Rev3',megaPins,'-6 -5 580 193','ATmega2560 · 54 D et 16 A · ordre logique','https://docs.arduino.cc/hardware/mega-2560/')
addProfile(1,'tiny','ATtiny85',rows('5V 2 1 0','5 3 4 GND'),'-5 -5 140 126','DIP 8 · PB0 à PB5 · 5 V','https://docs.wokwi.com/parts/wokwi-attiny85')
for(const [id,name] of [['pico2','Pico 2'],['pico2w','Pico 2 W']])addProfile(2,id,name,pins.pico.map(p=>({...p})),catalog.pico.box,'RP2350 · 40 broches · 3,3 V')
const nucleo64=rows('15 14 AREF GND 13 12 11 10 9 8 7 6 5 4 3 2 1 0','NC IOREF RST 3V3 5V GND GND VIN A0 A1 A2 A3 A4 A5',184)
const nucleo32=rows('VIN GND RST 5V A7 A6 A5 A4 A3 A2 A1 A0 AREF 3V3 13','1 0 RST GND 2 3 4 5 6 7 8 9 10 11 12')
for(const [series,list,ports,ref] of [
 ['C031C6',nucleo64,'PB7 PB6 PA10 PB3 PB10 PB4 PB5 PA15 PA9 PC7 PB0 PA7 PA6 PA5 PB9 PB8 PA0 PA1 PA4 PB1 PA11 PA12','dm00834035-'],
 ['L031K6',nucleo32,'PA10 PA9 PA12 PB0 PB7 PB6 PB1 PC14 PC15 PA8 PA11 PB5 PB4 PB3 PA0 PA1 PA3 PA4 PA5 PA6 PA7 PA2','dm00231744']
]){
 const wide=series==='C031C6'
 for(const p of list)if(p.num!=null){
  if(wide&&p.label.startsWith('A'))p.num+=2
  p.alias=ports.split(' ')[p.num]
  p.name=(p.label.startsWith('A')?p.label:'D'+p.num)+' / '+p.alias
 }
 addProfile(7,wide?'stm64':'stm32','Nucleo '+series,list,wide?'-6 -5 386 214':'-5 -6 328 130','STM32 · connecteurs Arduino · 3,3 V','https://www.st.com/resource/en/user_manual/'+ref+'.pdf')
}
function newDesign(name='',group=0){
 panel('Nouveau projet',input('starterSearch','Rechercher une carte','','search','placeholder="ESP32-S3, Pico, Mega…"'+' autocapitalize="off" autocorrect="off" spellcheck="false"')+
  '<div class="families">'+families.map(([label],i)=>action('group'+i,label)).join('')+action('blankProject','Sans carte')+'</div><div id="starterList"></div>'+
  pair(action('lessons','Exemples ESP32','book'),action('unoExamples','Exemples Uno','book'))+action('savedProjects','Mes projets','box'),true)
 $('unoExamples').onclick=()=>window.open('Exemples-Uno.html','_blank','noopener')
 $('savedProjects').onclick=openProjects;$('lessons').onclick=examplesMenu
 $('blankProject').onclick=()=>languagePicker('',name)
 function fill(){
  const q=modelSearch(val('starterSearch'))
  families.forEach((f,i)=>$('group'+i).classList.toggle('chosen',!q&&i===group))
  const cards=q?models.filter(t=>modelSearch((families.find(f=>f.includes(t))?.[0]||'')+catalog[t].name+aliases[t]).includes(q)):families[group].slice(1)
  $('starterList').innerHTML=cards.map(t=>`<button data-starter="${t}">${thumbnail(t)}<span>${esc(catalog[t].name)}<small>${esc(dataSheets[t])}</small></span></button>`).join('')||note('Aucun modèle trouvé. Essaie une référence plus courte.')
 }
 families.forEach((_,i)=>$('group'+i).onclick=()=>{group=i;$('starterSearch').value='';fill()})
 $('starterSearch').oninput=fill
 $('starterList').onclick=e=>{
  const card=e.target.closest('[data-starter]')
  if(card)languagePicker(card.dataset.starter,name)
 }
 fill()
}
function languagePicker(t,name='',blink=false){
 if(t==='e22')return copyProject(testProject('e22'),'')
 const title=t?catalog[t].name:'Projet sans carte'
 const group=Math.max(0,families.findIndex(f=>f.includes(t)))
 panel('Choisir le langage',`<div class="chosenBoard">${t?thumbnail(t):icon('box')}<div><h3>${esc(title)}</h3><p>${esc(dataSheets[t]||'Commence avec un canevas vide.')}</p></div></div>`+
  input('designName','Nom du projet',name||title,'text','maxlength="60"')+
  (t?pick('firstProgram','Montage',[['alone','Carte seule · message série'],['blink','LED clignotante et résistance de 330 Ω'],...(['s3','esp38'].includes(t)?[['exercise',t==='s3'?'Exemple · Bouton et LED':'Exemple · DHT22 et LED']]:[])],blink?'blink':'alone'):'')+
  '<div class="langCards"><button id="chooseArduino"><b>C++</b><strong>Arduino</strong><small>sketch.ino</small></button><button id="choosePython"><b>Py</b><strong>MicroPython</strong><small>main.py</small></button></div>'+
  note('Le clic crée un projet local. Tu pourras changer de langage dans l’éditeur. Les deux fichiers restent distincts et le code ne sera pas traduit.')+
  note('Simulation pédagogique des GPIO. Chaque langage est interprété partiellement, indépendamment du support matériel de la carte réelle.')+
  pair(action('backToCards','Changer de carte','chip'),...(['s3','esp38'].includes(t)?[action('guided','Exemples à compléter','book')]:[])),true)
 $('backToCards').onclick=()=>newDesign(val('designName')===title?'':val('designName'),group)
 if($('guided'))$('guided').onclick=examplesMenu
 for(const [id,lang] of [['chooseArduino','ino'],['choosePython','py']])$(id).onclick=()=>{
  try{
   if(t&&val('firstProgram')==='exercise'){
    const data=exampleProject(t==='s3'?0:1)
    data.name=val('designName').trim()||data.name;data.activeFile=lang==='py'?'main.py':'sketch.ino'
    return copyProject(data,'')
   }
   copyProject(starterData(t,lang,val('designName').trim()||title,t&&val('firstProgram')==='blink'),'')}
  catch(err){notice(err.message)}
 }
}
function starterData(t,lang,name,blink){
 const items=[],links=[]
 let cpp='void setup() {\n  Serial.begin(115200);\n  Serial.println("Bonjour !");\n}\n\nvoid loop() {\n  delay(100);\n}',py='print("Bonjour !")'
 if(t){
  const [x,y,w,h]=catalog[t].box.split(' ').map(Number)
  const cpu={id:'cpu',type:t,x:Math.round(300-w/2-x),y:Math.round((blink?217:300)-h/2-y)}
  defaultPose(cpu)
  items.push(cpu)
  if(blink){
   const pin=pins[t].find(p=>p.num===4)||pins[t].find(p=>p.num!=null),gnd=pins[t].filter(p=>p.label==='GND').sort((a,b)=>{
    const [ax,ay]=position(cpu,a.x,a.y),[bx,by]=position(cpu,b.x,b.y)
    return (ax-ay)-(bx-by)
   })[0]
   if(!pin||!gnd)throw Error('Choisis une carte avec une masse et une sortie.')
   items.push({id:'R',type:'res',x:382,y:539,value:330},{id:'D',type:'led',anodeRight:true,color:'#f3262c',x:222,y:523})
   links.push(['cpu:'+pin.id,'R:2',2,[]],['R:1','D:A',0,[]],['D:K','cpu:'+gnd.id,1,[]])
   cpp=`const int LED = ${pin.num};
void setup() {
  pinMode(LED, OUTPUT);
}
void loop() {
  digitalWrite(LED, HIGH);
  delay(500);
  digitalWrite(LED, LOW);
  delay(500);
}`
   py=`from machine import Pin
from time import sleep

led = Pin(${pin.num}, Pin.OUT)

while True:
    led.on()
    sleep(0.5)
    led.off()
    sleep(0.5)`
  }
 }
 return {name,profiles,parts:items,wires:links,files:{'sketch.ino':cpp,'main.py':py},activeFile:lang==='py'?'main.py':'sketch.ino'}
}
