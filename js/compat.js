// Une référence peut désigner plusieurs variantes selon ses attributs.
const boardTypes={s31:'board-esp32-s31-function-coreboard-1',
 tiny:'wokwi-attiny85',picow:'board-pi-pico-w',stm64:'board-st-nucleo-c031c6',stm32:'board-st-nucleo-l031k6',
 x3:'board-xiao-esp32-s3',xC3:'board-xiao-esp32-c3',xC6:'board-xiao-esp32-c6',
 ...Object.fromEntries(['c3','c5','c6','c61','h2','s2m'].map(t=>[t,'board-'+espModels[t][0].toLowerCase()]))
}
for(const t of Object.keys(boardTypes))for(const p of pins[t]){
 if(t==='tiny')p.port=p.num!=null?'PB'+p.num:p.label==='5V'?'VCC':p.label
 if(['x3','xC3','xC6'].includes(t)&&p.alias)p.port=p.alias
 if(t.startsWith('stm')&&p.num!=null)p.port=p.label.startsWith('A')?p.label:'D'+p.num
 if(espModels[t]&&p.name?.includes(' / '))p.port=p.name.split(' / ')[1].split(' ')[0]
 if(p.port&&!p.name?.includes(p.port))p.name=p.port+' · '+p.name
}
pins.osc[0].port='CLK';pins.osc[0].name='CLK'
const extendedTypes={...boardTypes,osc:'wokwi-clock-generator',miniBB:'wokwi-breadboard-mini',smallButton:'wokwi-pushbutton-6mm'}
pins.smallButton=pins.button.map(p=>({...p,x:p.x*.75}))
pins.miniBB=boardPins(17).slice(0,170).map((p,i)=>({...p,port:pins.half[i].port,y:p.y-54}))
catalog.smallButton={name:'Bouton 6 mm',box:'-33 -38 66 76'}
catalog.miniBB={name:'Mini plaque · 170 points',box:'-4 -5 328 234'}
library[1].push(['miniBB',catalog.miniBB.name])
library[3].push(['smallButton',catalog.smallButton.name])
socketTypes.push('smallButton')
const rangeList=(base,n,start=0)=>Array.from({length:n},(_,i)=>base+(start+i)).join(' ')
const displays16='VSS VDD V0 RS RW E D0 D1 D2 D3 D4 D5 D6 D7 A K'
const modulesV4={}
function registerBank(category,defs){
 const group=[category]
 for(const [t,name,code,order,style='card',attrs={},description=''] of defs){
 const orderRows=order?order.split('|').map(row=>row.split(' ')):[]
 const num=Math.max(1,...orderRows.map(a=>a.length)),width=Math.max(118,22*num+12)
 const box='-8 -32 '+(width+16)+' 162'
 const ref=code.startsWith('board-')?code:'wokwi-'+code
 extendedTypes[t]=ref
 modulesV4[t]={style,attrs,width,description}
 catalog[t]={name,box}
 pins[t]=orderRows.flatMap((row,j)=>row.map((id,i)=>({
 id,name:id,port:id,x:width/2+(i-(row.length-1)/2)*22,y:j===0&&orderRows.length===2?-24:120,side:j===0&&orderRows.length===2?'top':'bottom'
 })))
 connector[t]=pins[t].map(p=>p.id).join(' ')
 extras[t]=[name,connector[t]]
 group.push([t,name,box])
 guideTips[t]=description||'Modèle local simplifié. Vérifie les signaux dans Instruments.'
 }
 library.push(group)
}
registerBank('Alimentation et mesures',[
 ['supply','Alimentation VCC','vcc','VCC','plus'],
 ['ground','Masse GND','gnd','GND','minus'],
 ['junction','Jonction','junction','J','junction'],
 ['probe8','Analyseur 8 voies','logic-analyzer',rangeList('D',8)+' GND','probe',{},'Connecte D0 à D7. Les niveaux sont visibles sur le module et la capture est exportable en VCD.']
])
registerBank('Commandes et capteurs',[
 ['toggle','Interrupteur','slide-switch','1 2 3','switch'],
 ['slider','Potentiomètre linéaire','slide-potentiometer','GND SIG VCC','slide'],
 ['dip','DIP 8','dip-switch-8',rangeList('',8,1).replace(/\d/g,'$&b')+'|'+rangeList('',8,1).replace(/\d/g,'$&a'),'dip'],
 ['motion','Détecteur PIR','pir-motion-sensor','VCC OUT GND','pir'],
 ['ntc','Thermistance NTC','ntc-temperature-sensor','VCC OUT GND','ntc'],
 ['gas','MQ-2','gas-sensor','VCC GND DOUT AOUT','gas'],
 ['ds','DS18B20','ds18b20','GND DQ VCC','therm'],
 ['load5','HX711 · 5 kg','hx711','VCC DT SCK GND','load',{type:'5kg'}],
 ['load50','HX711 · 50 kg','hx711','VCC DT SCK GND','load',{type:'50kg'}],
 ['ir','Récepteur IR','ir-receiver','GND VCC DAT','ir'],
 ['remote','Télécommande IR','ir-remote','','remote'],
 ['imu','MPU6050','mpu6050','INT AD0 XCL XDA SDA SCL GND VCC','imu'],
 ['baro','BMP180','board-bmp180','VCC 3.3V GND SCL SDA','baro'],
 ['rtc','DS1307','ds1307','GND 5V SDA SCL SQW','rtc']
])
registerBank('Afficheurs et pixels',[
 ['lcdParallel','LCD 16 × 2 parallèle','lcd1602',displays16,'lcd'],
 ['lcd20','LCD 20 × 4 I²C','lcd2004','GND VCC SDA SCL','lcd',{pins:'i2c'}],
 ['lcdWide','LCD 20 × 4 parallèle','lcd2004',displays16,'lcd'],
 ['grove','OLED SH1107','board-grove-oled-sh1107','SCL SDA VCC GND','screen'],
 ['nokia','Nokia 5110','board-nokia-5110','RST CE DC DIN CLK VCC BL GND','screen'],
 ['tft','TFT ILI9341','ili9341','VCC GND CS RST D/C MOSI SCK LED MISO','screen'],
 ['touch','ILI9341 tactile','board-ili9341-cap-touch','VCC GND CS RST D/C MOSI SCK LED MISO|SDA SCL INT','screen'],
 ['paper','E-paper 2,9″','board-epaper-2in9','VCC GND DIN CLK CS DC RST BUSY','screen'],
 ['maxLed','MAX7219','max7219-matrix','VCC GND DIN CS CLK|DOUT','pixels'],
 ['pixel','NeoPixel','neopixel','VDD DOUT VSS DIN','pixels'],
 ['ring','Anneau NeoPixel','led-ring','GND VCC DIN DOUT','ring'],
 ['strip','Ruban NeoPixel','led-strip','VDD DIN VSS|VDD.2 DOUT VSS.2','pixels'],
 ['gridLed','Matrice WS2812','led-matrix','GND VCC DIN DOUT','pixels'],
 ['meter','Jauge NeoPixel','neopixel-meter','GND VCC DIN DOUT','pixels'],
 ['quad','7 segments × 4','7segment','DIG1 A F DIG2 DIG3 B CLN|E D DP C G DIG4','quad',{digits:'4'}],
 ['tm','TM1637','tm1637-7segment','CLK DIO VCC GND','screen'],
 ['tmDP','TM1637 · points','tm1637-7segment','CLK DIO VCC GND','screen',{type:'dp'}],
 ['bar','Barre de 10 LED','led-bar-graph',rangeList('A',10,1)+'|'+rangeList('C',10,1),'bar']
])
registerBank('Circuits intégrés et moteurs',[
 ['shiftOut','74HC595','74hc595','VCC Q0 DS OE STCP SHCP MR Q7S|Q1 Q2 Q3 Q4 Q5 Q6 Q7 GND','chip'],
 ['shiftIn','74HC165','74hc165','VCC CE D3 D2 D1 D0 DS Q7|PL CP D4 D5 D6 D7 Q7_N GND','chip'],
 ['nlsf','NLSF595','nlsf595','VCC QA SI OE RCK SCK SCLR SQH|QB QC QD QE QF QG QH GND','chip'],
 ['mux16','CD74HC4067','board-cd74hc4067','SIG S0 S1 S2 S3 EN VCC GND|'+rangeList('I',16),'chip'],
 ['driver','A4988','a4988','ENABLE MS1 MS2 MS3 RESET SLEEP STEP DIR|VMOT GND.2 2B 2A 1A 1B VDD GND.1','driver'],
 ['twoAxis','Moteur biaxial','biaxial-stepper','A1- A1+ B1+ B1- A2- A2+ B2+ B2-','axes'],
 ['dualRelay','Relais DPDT','ks2e-m-dc5','COIL1 P1 NO1 NC1|COIL2 P2 NO2 NC2','relay'],
 ['sd','Carte microSD','microsd-card','CD DO GND SCK VCC DI CS','sd']
])
registerBank('Annotations et environnement',[
 ['caption','Texte','text','','text',{text:'Note'}],
 ['logoMark','Repère graphique','logo','','mark'],
 ['wifi','Point d’accès Wi-Fi','wifi-ap','','wifi',{},'Paramètres conservés dans le fichier. Aucun accès réseau.'],
])
for(const pin of pins.strip)if(/^(VDD|VSS)/.test(pin.id))pin.net=pin.id.split('.')[0]
for(const pin of pins.driver)if(pin.id.startsWith('GND'))pin.net='GND'
for(const pin of pins.gridLed)pin.port=({VCC:'VDD',GND:'VSS'})[pin.id]||pin.id
for(const pin of pins.gridLed)pin.name=pin.port
const switchTypes=['toggle','dip','dualRelay','mux16']
const sensorLevels={motion:['value','Présence',0,1,0,''],slider:['value','Position',0,100,50,'%'],toggle:['value','Position',0,1,0,''],ntc:['temperature','Température',-40,125,25,'°C'],gas:['value','Concentration',0,10000,400,'ppm'],load5:['value','Masse',0,5000,1000,'g'],load50:['value','Masse',0,50000,5000,'g'],ds:['temperature','Température',-55,125,22,'°C'],imu:['value','Accélération X',-16,16,0,'g'],baro:['value','Pression',300,1100,1013,'hPa'],remote:['value','Touche',0,20,0,''],dip:['value','Masque',0,255,0,'']}
for(const [t,r] of Object.entries(sensorLevels))ranges[t]=[r]
ranges.gridLed=ranges.matrix
ranges.osc=[['frequency','Fréquence',1,100000,10,'Hz']]
// Cartes que Wokwi propose et que le studio connaît sous un profil à lui : l'export rend la référence d'origine.
const outsideBoards={'board-esp32-p4-function-ev':'p4'}
function matchesVariant(type,attrs){
 if(Object.hasOwn(outsideBoards,type))return outsideBoards[type]
 if(typeof chipType9==='function'&&chipType9(type))return chipType9(type)
 if(type==='wokwi-lcd1602')return attrs.pins==='i2c'?'lcd':'lcdParallel'
 if(type==='wokwi-lcd2004')return attrs.pins==='i2c'?'lcd20':'lcdWide'
 if(type==='wokwi-7segment')return Number(attrs.digits||1)===4?'quad':Number(attrs.digits||1)===1?'seven':null
 if(type==='wokwi-tm1637-7segment')return attrs.type==='dp'?'tmDP':'tm'
 if(type==='wokwi-hx711')return attrs.type==='5kg'?'load5':'load50'
 return Object.keys(exchangeTypes).find(t=>exchangeTypes[t]===type)
}

bank('ntc','right','GND VCC OUT',48,146)
bank('slider','left','VCC SIG',48,-24)
bank('slider','right','GND',38,142)
bank('imu','top','INT AD0 XCL XDA SDA SCL GND VCC',94,-24,22)
for(const type of ['lcdWide','lcdParallel'])bank(type,'bottom',displays16,182,120,22)
bank('lcd20','left','GND VCC SDA SCL',48,-24)
bank('tm','right','CLK DIO VCC GND',48,142)
bank('tmDP','right','CLK DIO VCC GND',48,142)
for(const type of ['ntc','slider','lcd20','tm','tmDP'])catalog[type].box='-34 -8 190 118'
// Un composant personnalisé conserve son nom externe et ses bornes câblées.
registerBank('Prototypage personnalisé',[
 ['customChip','Puce personnalisée','chip-custom',rangeList('P',16,17)+'|'+rangeList('P',16,1),'chip',{},'Logique locale optionnelle sur P1, P2, P3. Les programmes de puces externes ne sont pas exécutés.']
])
delete extendedTypes.customChip
Object.assign(pins.mux16.find(k=>k.id==='SIG'),{port:'COM',name:'COM · signal commun (SIG)'})
modulesV4.quad.attrs.colon='1'
const inherited={smallButton:'button',miniBB:'half'}
registerBank('Coprocesseurs',[['e22','ESP32-E22-M2-1','e22','3V3 GND EN RDY','radio',{},'Interface de test virtuelle. EN et RDY représentent le dialogue avec un hôte. Aucun PCIe, Wi-Fi ou Bluetooth réel.']])
delete extendedTypes.e22
// Modèles mis de côté : plus proposés ni comptés, mais les anciens projets s'ouvrent encore.
// ESP32-E22 : aucune fiche technique ni protocole hôte publics au 22 décembre 2026. À reprendre quand Espressif en publiera.
const asideModels=new Set(['e22'])
for(const group of library)for(let i=group.length-1;i>0;i--)if(asideModels.has(group[i][0]))group.splice(i,1)
for(let i=library.length-1;i>=0;i--)if(library[i].length===1)library.splice(i,1)
catalog.e22.box='-6 -5 182 246'
pins.e22.forEach((pin,i)=>Object.assign(pin,{x:37+i*34,y:229,name:pin.id+' · contact virtuel'}))
dataSheets.e22='Coprocesseur radio · hôte requis · interface virtuelle'
aliases.e22='Wi-Fi 6E RCP module virtuel'
function extendedArt(p){
 if(p.type==='e22')return radioArt()
 const t=p.type
 if(t==='smallButton')return '<g transform="scale(.75 1)">'+push()+'</g>'
 if(t==='miniBB')return rect(0,0,320,224,'url(#plastic)',6,'stroke="#b8bec9"')+rect(3,100,314,22,'#d7dbe0')+seq(17,i=>txt(32+16*i,15,i+1,9,'#575d6b')+txt(32+16*i,218,i+1,9,'#575d6b'))+seq(10,i=>txt(14,30+16*i+(i>4?42:0),'abcdefghij'[i],10,'#575d6b'))
 const {style:s,width:w}=modulesV4[t],c=w/2
 const title=catalog[t].name
 let body=rect(0,0,w,96,'#1d5777',7)+rect(4,4,w-8,88,'#17415a',5)+dot(10,10,3,'url(#steel)')+dot(w-10,10,3,'url(#steel)')
 let face=''
 if(['chip','driver'].includes(s))face=chip(c-39,19,78,40,9)+txt(c,44,title,13)
 if(['lcd','screen','sd','text','wifi','mark'].includes(s))face=rect(10,12,w-20,54,s==='lcd'?'#99cf82':'#101622',4)+txt(c,36,'',11,s==='lcd'?'#182714':'#59ddee','class="v4output"')+txt(c,52,'',10,s==='lcd'?'#182714':'#59ddee','class="v4line"')
 if(['lcd20','lcdWide'].includes(t))face=rect(9,9,w-18,62,'#b4d782',3)+['v4output','v4line','v4row3','v4row4'].map((cls,i)=>txt(c,21+i*14,'',Math.min(11,(w-22)/13),'#153622','class="'+cls+'" style="font-family:monospace"')).join('')
 if(t==='twoAxis')face=' '
 if(t==='logoMark'||t==='caption')return rect(2,2,w-4,92,p.color||'#5848b5',9)+rect(6,6,w-12,84,'#141726',6)+txt(c,54,t==='caption'?'Note':'OC',t==='caption'?12:18,'white','class="v4output"')
 if(['probe','bar','pixels','ring'].includes(s)){
 const n=s==='bar'?10:s==='probe'?8:t==='pixel'?1:s==='ring'?12:t==='maxLed'||t==='gridLed'?64:8
 face=rect(8,8,w-16,62,'#131d29',5)+seq(n,i=>{
 const x=s==='ring'?c+26*Math.cos(i*Math.PI/6):n===64?c-28+i%8*8:13+(i+.5)*(w-26)/n
 const y=s==='ring'?39+26*Math.sin(i*Math.PI/6):n===64?13+Math.floor(i/8)*7:40
 return dot(x,y,n===64?3:n===1?17:5,'#394859','class="v4pixel"')
 })
 }
 if(s==='quad')face=rect(4,9,w-8,62,'#1a151e',5)+seq(4,i=>group(c-63+i*34,18,['M4 0h16','M23 3v15','M23 24v15','M4 42h16','M1 24v15','M1 3v15','M4 21h16','M29 40h.5'].map(d=>path(d,'#45262f',3.3,'class="v4segment"')).join('')))
 if(s==='switch'||s==='slide')face=rect(9,24,w-18,30,'#121923',6)+rect(12,21,24,36,'url(#shield)',4,'class="v4slider"')
 if(s==='dip')face=rect(6,14,w-12,54,'#b52f3a',5)+seq(8,i=>group(17+i*22,23,rect(-7,0,14,34,'#471c29',3)+rect(-6,0,12,16,'white',2,'class="v4switch"')+txt(0,42,i+1,8),'data-dip="'+i+'" style="cursor:pointer"'))
 if(s==='pir'||s==='gas')face=dot(c,39,32,'url(#shield)')+dot(c,39,26,s==='pir'?'#f3f6fb':'#373840')+seq(21,i=>dot(c-18+i%7*6,27+Math.floor(i/7)*11,2,s==='pir'?'#ced4df':'#8c929f'))
 if(s==='plus'||s==='minus'||s==='junction'){
 const level=s==='plus'?'#cf3342':s==='minus'?'#344459':'#623ce7'
 body=path('M'+c+' 60V112',level,4)
 face=dot(c,50,24,level)+txt(c,55,s==='plus'?'VCC':s==='minus'?'GND':'J',14)
 }
 if(!face)face=rect(c-42,14,84,48,'#182230',6)+chip(c-16,20,32,28,5)+dot(c+32,24,4,'#a5bac7','class="v4light"')
 body=faceKit(t,w,c,body,face);face=''
 const value=styleValue(p)
 if(t==='customChip'&&p.ports){
 const fields=layoutPins(p)
 return (p.wasm?(body+face).replace('>P1<','><'):body+face)+(p.wasm?txt(c,p.display?74:78,esc(p.chipLabel||'Puce .wasm'),11)+(p.display?'<image class="chipScreen" x="'+(c-42)+'" y="14" width="84" height="48" preserveAspectRatio="xMidYMid meet"/>':''):txt(c,84,p.logic?'Fonction locale '+p.logic:'Raccordement uniquement',11))+fields.map(k=>dot(k.x,k.y,4,'#415067')+txt(k.x,k.y<0?-10:110,k.name.slice(0,5),7,'#242333')).join('')
 }
 return body+face+txt(c,84,value,Math.min(11,(w-19)/(value.length*.62)),'white','class="v4label"')+connectorArt(t)
}
function styleValue(p){
 const t=p.type,r=sensorLevels[t]
 if(['shiftOut','shiftIn','nlsf','customChip','mux16','dualRelay'].includes(t))return ''
 if(t==='twoAxis'&&Array.isArray(p.axes))return p.axes.map(a=>(a.angle||0)+'°').join(' / ')
 return r?(p[r[0]]??r[4])+' '+r[5]:(['supply','ground','junction'].includes(t)?'':catalog[t].name)
}
function fixtureSupport(t){
 if(t==='e22')return 'Interface'
 if(t==='h21'||t==='h4')return 'Virtuel'
 if(['wifi','logoMark','caption','customChip'].includes(t))return 'Structure'
 if(!exchangeTypes[t])return 'Local'
 if(models.includes(t))return 'GPIO'
 if(['sd','paper','touch','tft','nokia','grove','maxLed','tm','tmDP','lcdParallel','lcdWide','lcd20','meter','ring','strip','gridLed','pixel','imu','baro','load5','load50','ds','rtc','remote','ir','rfid','oled','servo','keypad','encoder','gas','matrix','lcd','twoAxis','driver'].includes(t))return 'Simplifié'
 return 'Signal'
}
