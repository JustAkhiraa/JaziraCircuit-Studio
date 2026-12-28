const connector={
 oled:'GND VCC SCL SDA',seven:'A B C D E F G COM DP COM2',rgb:'R COM G B',
 pot:'GND SIG VCC',sonar:'VCC TRIG ECHO GND',dht:'VCC DATA NC GND',
 rfid:'SDA SCK MOSI MISO IRQ GND RST 3V3',servo:'GND VCC SIG',buzz:'GND SIG'
}
for(const [type,labels] of Object.entries(connector)){
 const names=labels.split(' ')
 pins[type]=names.map((id,i)=>({
  id,name:id,x:(type==='rgb'?0:60)+(i-(names.length-1)/2)*(type==='rgb'?16:17),y:type==='rgb'?19:94
 }))
}
const ranges={pot:[['value','Position',0,100,50,'%']],sonar:[['distance','Distance',2,400,40,'cm']],dht:[['temperature','Température',-40,80,22,'°C'],['humidity','Humidité',0,100,54,'%']],servo:[['angle','Angle',0,180,90,'°']]}
function moduleArt(p){
 const t=p.type
 const leads=connectorArt(t)
 if(t==='rgb')return '<g class="rgbLamp">'+led('#c6d3e2',true)+'</g>'+leads
 let s=peripheral(t)
 if(t==='dht')s=rect(23,-7,74,91,'url(#plastic)',6,'stroke="#959ea7"')+dot(60,3,6,'#bec4cd')+seq(30,i=>rect(30+i%5*12,15+Math.floor(i/5)*9,9,6,'#626c77',1))+txt(60,78,p.kind==='DHT11'?'DHT11':'DHT22',9,ink)
 if(t==='sonar')s+=seq(2,i=>dot(32+i*56,40,22,alu)+dot(32+i*56,40,17,'#17191b')+seq(49,j=>dot(20+i*56+j%7*4,28+Math.floor(j/7)*4,1,'#666')))+txt(60,78,'HC-SR04',9)
 if(t==='rfid')s+=txt(40,70,'RC522',10)+smd(21,17,5)
 if(t==='buzz')s+=txt(83,69,'+',13)
 if(t==='pot')s+=seq(13,i=>dot(60+38*Math.sin((i-6)*.39),40-38*Math.cos((i-6)*.39),1.5,'#ebe7da'))
 if(t==='servo')s=rect(23,24,74,60,'#2351bc',4)+rect(7,31,106,11,'#3274df')+txt(60,70,'SG90',13)+
 '<g class="arm">'+rect(15,13,90,10,'#fff',5,'stroke="#9094a0"')+dot(60,18,10,'url(#steel)')+dot(60,18,4,'#56575e')+seq(8,i=>dot(23+8*i+(i>3?19:0),18,2,'#616e86'))+'</g>'
 if(t==='pot')s+=rect(22,4,76,72,'#18191d',35)+dot(60,40,31,'url(#black)')+path('M60 12v23','#f7f7fa',4,'class="pointer"')
 if(t==='oled')s+=rect(14,17,92,55,'#08101b')+'<image class="screen" x="14" y="21" width="92" height="46"/>'+txt(60,49,'',11,'#6be4ff','class="displayText" opacity="0"')
 if(t==='seven'){
  s=rect(20,0,80,80,'#202027',4)+['M44 7H77','M80 10V36','M80 44V70','M44 74H77','M40 44V70','M40 10V36','M44 40H77'].map((d,i)=>path(d,'#49262c',5,'class="segment"')).join('')+dot(90,73,3,'#49262c','class="decimal"')
 }
 if(t==='rfid'||t==='buzz')s+=dot(101,12,5,'#30313d','class="pilot"')
 return s+leads
}
function moduleFields(p){
 let html=''
 if(['seven','rgb','quad'].includes(p.type))html+=pick('commonMode','Commun',[['anode','Anode +'],['cathode','Cathode −']],p.common||'cathode')
 if(p.type==='relay')html+=pick('triggerLevel','Actif',[['high','HIGH'],['low','LOW']],p.activeLow?'low':'high')
 for(const [key,name,min,max,value,unit] of ranges[p.type]||[]){
  const current=p[key]??value
  html+=`<label class="slider">${name} <input data-range="${key}" type="range" min="${min}" max="${max}" value="${current}"><output>${current} ${unit}</output></label>`
 }
 if(p.type==='rfid')html+=b('badge','Passer un badge','wire','Passer un badge')
 // Le choix du modèle tient la place du nom de la pièce : la barre garde une seule ligne de boutons.
 if(p.type==='dht')html=pick('dhtKind','Modèle',[['DHT22','DHT22'],['DHT11','DHT11']],p.kind||'DHT22').replace('<label','<label class="kind"')+html
 if(p.type==='oled')html+='<span>SSD1306 · 128 × 64</span>'
 return html
}
function moduleControls(p){
 if(!p)return
 if($('commonMode'))$('commonMode').onchange=()=>{remember();p.common=val('commonMode');changed()}
 if($('triggerLevel'))$('triggerLevel').onchange=()=>{remember();p.activeLow=val('triggerLevel')==='low';changed()}
 if($('dhtKind'))$('dhtKind').onchange=()=>{remember();if(val('dhtKind')==='DHT11')p.kind='DHT11';else delete p.kind;changed()}
 if($('badge'))badgeButton(p)
 if($('badge'))$('badge').onclick=()=>{
  if(p.badgeHeld)return holdBadge(p,false)
  p.badge=true
  $('badge').querySelector('span').textContent='Badge détecté'
  setTimeout(()=>{if(p.badgeHeld)return;p.badge=false;badgeButton(p)},1300)
 }
 $('props').querySelectorAll('[data-range]').forEach((el,i)=>{
  const key=el.dataset.range
  el.onpointerdown=()=>remember()
  el.oninput=()=>{
   p[key]=+el.value
   if(key==='rows'||key==='columns')p.sizeMissing=false
   el.nextElementSibling.textContent=el.value+' '+ranges[p.type][i][5]
   updateModules()
  }
  el.onchange=save
 })
}
let audioContext,tone
function enableAudio(){
 if(typeof AudioContext!=='undefined'&&parts.some(p=>p.type==='buzz')){
  audioContext??=new AudioContext()
  if(audioContext.state==='suspended')audioContext.resume()
 }
}
function sound(on){
 if(on&&audioContext&&!tone){
  tone=audioContext.createOscillator()
  tone.frequency.value=880
  const gain=audioContext.createGain()
  gain.gain.value=.025
  tone.connect(gain);gain.connect(audioContext.destination);tone.start()
 }else if(!on&&tone){tone.stop();tone=null}
}
function updateModules(){
 let buzz=false
 for(const p of parts){
  if(p.type==='uno'){
   const on=!!vm&&io.voltage(p.id+':t4')>2
   const el=stage.querySelector('[data-id="'+p.id+'"] .onboard')
   el?.setAttribute('fill',on?'#ffbf30':'#63482b')
   if(el)el.style.filter=on?'drop-shadow(0 0 4px #ffae00)':'none'
   stage.querySelector('[data-id="'+p.id+'"] .powerOn')?.setAttribute('fill',vm?'#5aff86':'#405343')
  }
  if(rgbPins[p.type]){
   const el=stage.querySelector('[data-id="'+p.id+'"] .onboard'),rgb=vm?.onboard,max=rgb?Math.max(...rgb):0
   // La LED garde sa teinte ; sa force suit la plus grande composante.
   if(el){
    el.setAttribute('fill',max?'rgb('+rgb.map(v=>Math.round(v/max*255)).join(',')+')':'#c7c7bc')
    el.style.filter=max?'drop-shadow(0 0 '+Math.round(3+9*Math.sqrt(max/255))+'px rgb('+rgb.map(v=>Math.round(v/max*255)).join(',')+'))':'none'
   }
  }
  if(boardLed[p.type]!=null){
   const on=!!vm&&(vm.port?.level?.[boardLed[p.type]]||0)>1.5
   stage.querySelector('[data-id="'+p.id+'"] .led2')?.setAttribute('fill',on?'#4da3ff':'#5b6b78')
  }
  if(!Object.hasOwn(connector,p.type))continue
  const target=stage.querySelector('[data-id="'+p.id+'"]')
  if(!target)continue
  const get=k=>vm?io.voltage(p.id+':'+k):undefined
  const powered=get('GND')===0&&get('VCC')>2
  if(extras[p.type]){drawExtra(p,target,get,powered);continue}
  const lit=get('GND')===0&&get('SIG')>1.5
  if(p.type==='pot')target.querySelector('.pointer').setAttribute('transform','rotate('+(p.value*2.7-135)+' 60 40)')
  if(p.type==='servo'){
   const angle=powered&&get('SIG')!=null?Math.round(vm.servo?.[signalPin(p,'SIG')]??(get('SIG')/logicVoltage()*180)):p.angle??90
   if(!vm){target.querySelector('.arm').style.transform='rotate('+(angle-90)+'deg)';continue}
   vm.arms??=new Map()
   const prev=vm.arms.get(p.id)||{angle:90,t:0},max=Math.max(0,vm.now-prev.t)*.6*Math.max(0,1-(lab.load||0)/100)
   const actual=prev.angle+Math.max(-max,Math.min(max,angle-prev.angle))
   vm.arms.set(p.id,{angle:actual,t:vm.now})
   target.querySelector('.arm').style.transform='rotate('+(actual-90)+'deg)'
  }
  if(p.type==='seven'){
   const bright=k=>displayLevel(p,get,k)>.1?'#ff3e42':'#49262c'
   target.querySelectorAll('.segment').forEach((seg,i)=>seg.setAttribute('stroke',bright('ABCDEFG'[i])))
   target.querySelector('.decimal').setAttribute('fill',bright('DP'))
  }
  if(p.type==='rgb'){
   const color='rgb('+['R','G','B'].map(k=>Math.round(displayLevel(p,get,k)*255)).join(',')+')'
   const lamp=target.querySelector('.rgbLamp')
   if(lamp.dataset.color!==color){lamp.dataset.color=color;lamp.innerHTML=led(color==='rgb(0,0,0)'?'#bdc9d3':color,true)}
  }
  if(p.type==='rfid'||p.type==='buzz')target.querySelector('.pilot').setAttribute('fill',(p.type==='rfid'?vm&&p.badge&&moduleReady(p):lit)?'#4cf2a2':'#34353c')
  if(p.type==='buzz'&&lit){
   buzz=true
   const pin=signalPin(p,'SIG'),freq=vm.tones?.get(pin)?.frequency||(vm.pwmHz?.[pin]>=20?Math.min(20000,vm.pwmHz[pin]):880)
   if(tone)tone.frequency.value=freq
  }
  if(p.type==='oled'){
   const label=target.querySelector('.displayText')
   const value=powered&&busReady(p)?(vm.screens?.get(p.id)?.join('\n')??vm.screen??'').slice(0,126):''
   if(label.textContent!==value||target.dataset.version!==String(vm?.version??0)){
    label.textContent=value
    target.dataset.version=String(vm?.version??0)
    const image=target.querySelector('.screen')
    if(powered&&busReady(p))image.setAttribute('href',oledImage(vm.screenInk?'':value,vm.pixels))
    else image.removeAttribute('href')
   }
  }
 }
 sound(buzz)
 drawTips()
}
function moduleCall(name,a,b,io,vm,pixel){
 const lib={temperature:'DHT',humidity:'DHT',servoWrite:'Servo',display:'OLED',drawPixel:'OLED',clearDisplay:'OLED',badge:'RFID',distance:'Sonar'}[name]
 if(!lib)throw Error('Fonction non prise en charge : '+name)
 if(!enabledLibs.includes(lib))throw Error('Active la bibliothèque '+lib+' dans le menu du code.')
 const type={DHT:'dht',Servo:'servo',OLED:'oled',RFID:'rfid',Sonar:'sonar'}[lib]
 const p=parts.find(p=>p.type===type)
 if(!p)throw Error('Ajoute le composant '+catalog[type].name+'.')
 if(name==='display'){vm.screen=String(a);vm.screenInk=false;vm.version=(vm.version||0)+1;return 0}
 if(name==='clearDisplay'){vm.screen='';vm.pixels=null;vm.version=(vm.version||0)+1;return 0}
 if(name==='drawPixel'){
  if(a>=0&&a<128&&b>=0&&b<64){
   vm.pixels??=new Uint8Array(8192)
   vm.pixels[Math.floor(b)*128+Math.floor(a)]=pixel===0?0:1
   vm.version=(vm.version||0)+1
  }
  return 0
 }
 if(name==='servoWrite'){delete io.pwm[a];delete vm.servo?.[a];io.level[a]=Math.max(0,Math.min(180,b))*logicVoltage()/180;return 0}
 if(name==='badge')return Number(!!p.badge&&moduleReady(p,io))
 if(!moduleReady(p,io))throw Error('Vérifie l’alimentation et les fils de signal du '+catalog[p.type].name+'.')
 return p[name]??ranges[type].find(r=>r[0]===name)[4]
}
function busReady(p){
 const mcu=controller()
 if(!mcu)return false
 const connected=k=>pins[mcu.type].find(pin=>pin.num!=null&&io.root(mcu.id+':'+pin.id)===io.root(p.id+':'+k))
 const data=connected('SDA'),clock=connected('SCL')
 return data&&clock&&data!==clock
}
function oledImage(value,pixels){
 const screen=document.createElement('canvas')
 screen.width=128;screen.height=64
 const c=screen.getContext('2d')
 c.font='10px monospace';c.fillStyle='#78deff'
 let y=10
 for(const line of value.split('\n')){
  for(let j=0;j<Math.max(1,line.length);j+=21){
   c.fillText(line.slice(j,j+21),1,y);y+=10
  }
 }
 if(pixels)for(let i=0;i<8192;i++)if(pixels[i])c.fillRect(i%128,Math.floor(i/128),1,1)
 // Quatre points d'image par point de l'écran : le petit texte reste lisible quand l'écran est dessiné en réduction.
 const big=document.createElement('canvas');big.width=512;big.height=256
 const g=big.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(screen,0,0,512,256)
 return big.toDataURL()
}
