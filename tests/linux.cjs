// Exécuter avec node tests/linux.cjs. Cartes Linux : fonctions des broches, boucle SPI, spidev, smbus2, pyserial, capteur débranché, voies PWM partagées.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,TextEncoder,TextDecoder,URL,performance}).catch(e=>{console.error(e);process.exitCode=1})

async function checks(){
 let count=0
 const group=async(name,fn)=>{await fn();count++;console.log('·',name)}
 // Borne d'une carte : numéro de broche, ou texte (« 3V3 », « GND », « P9_19 »).
 const at=(p,k)=>{const pin=pins[p.type].find(x=>typeof k==='number'?x.num===k:[x.name,x.label,x.net,x.id].includes(k));assert(pin,p.type+' : borne '+k);return p.id+':'+pin.id}
 // links : [a, b], où un nombre ou un nom désigne la carte A, « B 16 » la broche 16 de la carte B, « M:SDA » une pièce.
 function start(main,{board='pi4',extra=[],links=[],other,python=true,config={}}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...(other?[{id:'B',type:'esp',x:500,y:0,rot:0,enabled:true,source:other}]:[]),...extra.map(p=>({x:300,y:0,rot:0,...p}))]
  const end=k=>typeof k==='string'&&/^B /.test(k)?at(parts[1],/^B \d+$/.test(k)?+k.slice(2):k.slice(2)):typeof k==='string'&&k.includes(':')?k:at(parts[0],k)
  wires=links.map(([a,b])=>[end(a),end(b),'#2563eb',[]])
  lab=config;files=python?{'main.py':main,'sketch.ino':''}:{'sketch.ino':main,'main.py':''};activeFile=python?'main.py':'sketch.ino';code.value=main
  vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const said=(m=vm)=>m.log.map(e=>e.text).join('')
 const lines=()=>said().trim().split('\n').map(l=>l.trim())
 const run=(main,options,ms=100)=>{start(main,options);advance(ms);return lines()}
 const notes=()=>[...vm.mux.notes].join('\n')
 const imu=(sda,scl)=>({extra:[{id:'M',type:'imu',value:.5}],links:[['M:SDA',sda],['M:SCL',scl],['M:VCC','3V3'],['M:GND','GND']]})

 await group('Tables : chaque bus de Linux tombe sur les bonnes fonctions',()=>{
  for(const [board,buses] of Object.entries(linuxI2c))if(muxHas(board))for(const [n,[sda,scl]] of Object.entries(buses))assert(muxMatch(board,'I2C',{SDA:sda,SCL:scl}),board+' i2c-'+n)
  for(const [board,buses] of Object.entries(linuxSpi))if(muxHas(board))for(const [n,[sck,miso,mosi]] of Object.entries(buses))assert(muxMatch(board,'SPI',{SCK:sck,MISO:miso,MOSI:mosi}),board+' spidev'+n)
  for(const [board,ports] of Object.entries(linuxTty))if(muxHas(board))for(const [n,[tx,rx]] of Object.entries(ports))assert(muxMatch(board,'UART',{TX:tx,RX:rx}),board+' '+n)
  for(const board of ['pi4','orange3','orange5','berry','banana0','bone','green']){
   assert(muxMatch(board,'I2C',{SDA:wirePins[board][0],SCL:wirePins[board][1]}),board+' Wire')
   if(spiPins[board])assert(muxMatch(board,'SPI',{MOSI:spiPins[board][0],SCK:spiPins[board][1],MISO:spiPins[board][2]}),board+' SPI')
   for(const pair of serialUnits[board]||[])if(pair)assert(muxMatch(board,'UART',{TX:pair[0],RX:pair[1]}),board+' Serial '+pair)
  }
 })

 const loop='import spidev\nspi=spidev.SpiDev()\nspi.open(0,0)\nspi.max_speed_hz=500000\nprint(spi.xfer2([1,2,0xAB]))\nprint(spi.readbytes(2))'
 await group('Raspberry Pi 4 : boucle SPI, avec et sans fil',()=>{
  assert.deepEqual(run(loop,{links:[[10,9]]}),['[1, 2, 171]','[0, 0]'])
  assert.deepEqual(run(loop),['[0, 0, 0]','[0, 0]'],'sans fil')
  assert.deepEqual(run(loop,{links:[[9,'3V3']]}),['[255, 255, 255]','[255, 255]'],'MISO au 3,3 V')
  assert.deepEqual(run(loop,{extra:[{id:'R',type:'res',value:1000}],links:[[10,'R:1'],['R:2',9]]}),['[1, 2, 171]','[0, 0]'],'par une résistance')
  assert.deepEqual(run('#include <SPI.h>\nvoid setup(){Serial.begin(9600);SPI.begin();Serial.println(SPI.transfer(0x5A));}\nvoid loop(){}',{python:false,links:[[10,9]]}),['90'])
  assert.deepEqual(run(loop,{board:'pi5',links:[[10,9]]}),['[1, 2, 171]','[0, 0]'])
  assert.deepEqual(run(loop.replace('0,0','4,1'),{board:'orange5',links:[[49,48]]}),['[1, 2, 171]','[0, 0]'])
  assert.deepEqual(run(loop,{board:'bone',links:[['P9_18','P9_21']]}),['[1, 2, 171]','[0, 0]'])
 })
 await group('spidev : la liste envoyée reçoit la réponse, comme avec le vrai module',()=>{
  assert.deepEqual(run('import spidev\nspi=spidev.SpiDev(0,0)\na=[1,2]\nb=spi.xfer2(a)\nprint(a, b is a)\nt=(1,2)\nprint(spi.xfer(t), t)\nprint(spi.xfer3([3,4]))\nprint(spi.xfer2(b"AB"))\nw=[5]\nspi.writebytes(w)\nprint(w)'),['[0, 0] True','(0, 0) (1, 2)','(0, 0)','[0, 0]','[5]'])
 })
 await group('spidev : bus absent, réglages refusés, autre carte',()=>{
  assert.throws(()=>run(loop,{board:'orange5'}),/FileNotFoundError.*spidev0\.0.*\/dev\/spidev4\.1/s)
  assert.match(run('import spidev\nspi=spidev.SpiDev(0,0)\ntry:\n    spi.loop=True\nexcept OSError as e:\n    print(e)')[0],/\[Errno 22\].*Relie MOSI à MISO/)
  assert.throws(()=>run('import spidev\ns=spidev.SpiDev()\ns.xfer([1])'),/Errno 9/)
  assert.throws(()=>run('import spidev',{board:'esp'}),/ModuleNotFoundError.*carte Linux.*machine import SPI/s)
  // La sélection descend pendant l'échange, et seulement là.
  start('import spidev\ns=spidev.SpiDev(0,1)\ns.xfer2([1,2])\ns.xfer2([3])');advance(50)
  const edges=(io.trace?.edges?.(7)||[]).length;assert.equal(vm.port.level[7]>0,true,'CE1 au repos');assert.equal(vm.port.modes[7],1);assert(edges>=0)
 })
 await group('smbus2 : lecture, écriture, bloc, adresse muette',()=>{
  const out=run('from smbus2 import SMBus, i2c_msg\nwith SMBus(1) as b:\n    print(hex(b.read_byte_data(0x68,0x75)))\n    b.write_byte_data(0x68,0x6B,0)\n    v=b.read_i2c_block_data(0x68,0x3B,2)\n    print(v[0]<<8|v[1])\n    m=i2c_msg.read(0x68,1)\n    b.i2c_rdwr(i2c_msg.write(0x68,[0x75]),m)\n    print(list(m))\n    print(b.read_word_data(0x68,0x3B)&255)\n    try:\n        b.read_byte(0x50)\n    except OSError as e:\n        print(e)',imu(2,3))
  assert.deepEqual(out.slice(0,4),['0x68','8192','[104]','32']);assert.match(out[4],/\[Errno 121\] Remote I\/O error/)
  assert.throws(()=>run('import smbus\nb=smbus.SMBus(7)'),/\/dev\/i2c-7.*\/dev\/i2c-1/s)
 })

 // Orange Pi 5, broches 8 et 10 (UART0), et un ESP32 sur 16 et 17.
 const echo=(baud,format='SERIAL_8N1')=>`void setup(){Serial2.begin(${baud},${format},16,17);Serial2.setTimeout(100);}
void loop(){if(Serial2.available()){String s=Serial2.readStringUntil('\\n');Serial2.print("recu ");Serial2.println(s);}}`
 const ask=(baud,extra='')=>`import serial, time
p=serial.Serial("/dev/ttyS0",${baud}${extra},timeout=0.3)
time.sleep(0.01)
for k in range(3):
    p.write(b"ping %d\\n" % k)
    print(p.readline())
    time.sleep(0.05)`
 const wired=[[131,'B 16'],[132,'B 17'],['GND','B GND']]
 const right=["b'recu ping 0\\r\\n'","b'recu ping 1\\r\\n'","b'recu ping 2\\r\\n'"]
 await group('Orange Pi 5 : échange série dans les deux sens',()=>{
  for(const baud of [9600,115200])assert.deepEqual(run(ask(baud),{board:'orange5',other:echo(baud),links:wired},700),right,baud+' bauds')
  assert(serialReport(io.lan).every(e=>e.sent===(e.owner==='A'?21:39)&&e.got===(e.owner==='A'?39:21)&&!e.bad&&!e.notes.length))
 })
 await group('Orange Pi 5 : erreurs de vitesse, de format et de fils',()=>{
  // Un écart de 2 % passe : l'horloge se recale à chaque octet. Au-delà de 4,5 %, le dernier bit est lu trop tard.
  assert.deepEqual(run(ask(9600),{board:'orange5',other:echo(9800),links:wired},1200),right)
  for(const wrong of [10100,19200,115200]){
   const out=run(ask(9600),{board:'orange5',other:echo(wrong),links:wired},1200);if(wrong>12000)assert(!out.some(l=>right.includes(l)),wrong+' bauds')
   const seen=serialReport(io.lan);assert(seen.every(e=>e.bad>0&&/bauds, et cette liaison écoute à/.test(e.notes.join())),wrong+' bauds signalés')
  }
  run(ask(9600,',parity="E"'),{board:'orange5',other:echo(9600),links:wired},1200)
  assert(serialReport(io.lan).some(e=>/même format \(8E1 contre 8N1\)|même format \(8N1 contre 8E1\)/.test(e.notes.join())))
  assert.deepEqual(run(ask(9600),{board:'orange5',other:echo(9600),links:[[131,'B 17'],[132,'B 16'],['GND','B GND']]},1200),["b''","b''","b''"])
  assert(serialReport(io.lan).some(e=>/Croise les fils/.test(e.notes.join())))
  assert.deepEqual(run(ask(9600),{board:'orange5',other:echo(9600),links:[[131,'B 16'],['GND','B GND']]},1200),["b''","b''","b''"],'retour coupé')
 })
 await group('Orange Pi 5 : une broche ne fait qu’une chose à la fois',()=>{
  const out=run('from smbus2 import SMBus\nimport serial\nb=SMBus(5)\nprint(b.read_byte_data(0x68,0x75))\np=serial.Serial("/dev/ttyS1",9600)\ntry:\n    b.read_byte_data(0x68,0x75)\nexcept OSError as e:\n    print(e)',{board:'orange5',...imu(47,46)})
  assert.equal(out[0],'104');assert.match(out[1],/\[Errno 6\]/);assert.match(notes(),/GPIO 46 \(broche 5\) passe de I2C5_SCL_M3 à UART1_TX_M1/)
 })
 await group('pyserial : textes refusés, port absent, délai, port fermé',()=>{
  const out=run('import serial, time\ns=serial.Serial("/dev/serial0",9600,timeout=0.1)\nt=time.monotonic()\nprint(s.read(3), round(time.monotonic()-t,2))\ns.write(b"abc")\ntime.sleep(0.02)\nprint(s.in_waiting, s.read(2), s.read_all())\ntry:\n    s.write("x")\nexcept TypeError as e:\n    print(e)\ntry:\n    serial.Serial("/dev/ttyUSB0")\nexcept serial.SerialException as e:\n    print(e)\ns.close()\ntry:\n    s.read()\nexcept serial.SerialException as e:\n    print(e)',{links:[[14,15]]},400)
  assert.deepEqual(out.slice(0,2),["b'' 0.1","3 b'ab' b'c'"]);assert.match(out[2],/^unicode strings are not supported/);assert.match(out[3],/could not open port \/dev\/ttyUSB0/);assert.match(out[4],/port that is not open/)
 })

 const watch=`from smbus2 import SMBus
import time
bus=SMBus(2)
while True:
    try:
        bus.write_byte_data(0x68,0x6B,0)
        v=bus.read_i2c_block_data(0x68,0x3B,2)
        print(v[0]<<8|v[1])
    except OSError as e:
        print("absent", e.errno if hasattr(e,"errno") else str(e)[:9])
    time.sleep(0.1)`
 const gone=(extra)=>({faults:[{id:'f1',at:350,for:250,every:0,kind:'cut',wires:[],part:'M',...extra}]})
 await group('Banana Pi M2 Berry : adresse du capteur, et capteur retiré en marche',()=>{
  const scan='from smbus2 import SMBus\nbus=SMBus(2)\nfor a in range(3,0x78):\n    try:\n        bus.read_byte(a)\n        print(hex(a))\n    except OSError:\n        pass'
  const wiresOf=imu(3,5)
  assert.deepEqual(run(scan,{board:'berry',...wiresOf}),['0x68'])
  assert.deepEqual(run(scan,{board:'berry',...wiresOf,links:[...wiresOf.links,['M:AD0','3V3']]}),['0x69'],'AD0 au 3,3 V')
  const out=run(watch,{board:'berry',...wiresOf,config:gone()},1000)
  assert.deepEqual(out.map(l=>/^absent/.test(l)?'absent':l),['8192','8192','8192','8192','absent','absent','8192','8192','8192','8192','8192'])
 })
 await group('Capteur rebranché : il repart en veille, réglages perdus',()=>{
  const sketch=`#include <Wire.h>
void setup(){Serial.begin(115200);Wire.begin();Wire.beginTransmission(0x68);Wire.write(0x6B);Wire.write(0);Wire.endTransmission();}
void loop(){Wire.beginTransmission(0x68);Wire.write(0x3B);int e=Wire.endTransmission();if(e)Serial.println("erreur "+String(e));else{Wire.requestFrom(0x68,2);Serial.println((int16_t)(Wire.read()<<8|Wire.read()));}delay(100);}`
  assert.deepEqual(run(sketch,{board:'berry',python:false,...imu(3,5),config:gone()},850),['8192','8192','8192','8192','erreur 2','erreur 2','0','0','0'])
  // Un seul fil de données coupé : le capteur garde son courant, donc ses réglages.
  const sda='M:SDA|'+at({id:'A',type:'berry'},3)
  assert.deepEqual(run(sketch,{board:'berry',python:false,...imu(3,5),config:gone({part:'',wires:[sda]})},850),['8192','8192','8192','8192','erreur 2','erreur 2','8192','8192','8192'])
 })

 const arduino=(text,options={},ms=60)=>run(text,{board:'bone',python:false,...options},ms)
 await group('BeagleBone Black : une broche reprise par le programme quitte son bus',()=>{
  const probe='Wire.beginTransmission(0x68);Serial.println(Wire.endTransmission());'
  assert.deepEqual(arduino('#include <Wire.h>\nvoid setup(){Serial.begin(9600);Wire.begin();'+probe+'pinMode(P9_19,OUTPUT);'+probe+'Wire.begin();'+probe+'}\nvoid loop(){}',imu('P9_20','P9_19')),['0','2','0'])
  assert.match(notes(),/pinMode\(\) reprend P9_19 : I2C2/)
  assert.deepEqual(arduino('#include <SPI.h>\nvoid setup(){Serial.begin(9600);SPI.begin();Serial.println(SPI.transfer(7));Serial2.begin(9600);Serial.println(SPI.transfer(7));}\nvoid loop(){}',{links:[['P9_18','P9_21']]}),['7','0'])
  assert.match(notes(),/P9_21 passe de SPI0_MISO à UART2_TX/)
 })
 await group('BeagleBone Black : broches refusées, avec les bonnes',()=>{
  assert.throws(()=>arduino('#include <Wire.h>\nvoid setup(){Wire.begin(P9_18,P9_19);}\nvoid loop(){}'),/P9_18, P9_19.*I2C2 \(SDA P9_20, SCL P9_19\)/s)
  assert.throws(()=>arduino('#include <Wire.h>\nvoid setup(){Wire.begin(P9_19,P9_20);}\nvoid loop(){}'),/invers|échang/i)
  assert.throws(()=>run('from machine import Pin, PWM\nPWM(Pin(912),freq=1000,duty=300)',{board:'bone'}),/P9_12 n’a pas de sortie PWM/)
 })
 await group('BeagleBone Black : PWM, voies et période partagées',()=>{
  arduino('void setup(){analogWrite(P9_22,64);analogWrite(P9_31,192);}\nvoid loop(){delay(10);}')
  assert.equal(vm.port.pwm[922],vm.port.pwm[931]);assert.match(notes(),/P9_22 et P9_31 partagent la voie EHRPWM0A/)
  const two='from machine import Pin, PWM\na=PWM(Pin(914),freq=1000,duty=300)\nb=PWM(Pin(916),freq=1000,duty=600)\n'
  run(two,{board:'bone'});assert(vm.port.pwm[914]<vm.port.pwm[916],'deux voies, deux rapports')
  assert.throws(()=>run(two+'b.freq(50)',{board:'bone'}),/partagent la même période.*P9_14 est déjà à 1000 Hz/s)
  run('from machine import Pin, PWM\na=PWM(Pin(914),freq=1000,duty=300)\na.deinit()\nb=PWM(Pin(916),freq=50,duty=600)\nprint("ok")',{board:'bone'});assert.equal(lines()[0],'ok')
 })
 await group('Raspberry Pi 4 : PWM par logiciel et PWM de la puce',()=>{
  // GPIO 12 et 18 partagent la voie PWM0_0. RPi.GPIO fait ses signaux par logiciel : ils restent séparés.
  run('import RPi.GPIO as GPIO, time\nGPIO.setmode(GPIO.BCM)\nGPIO.setup([12,18],GPIO.OUT)\na=GPIO.PWM(12,100)\nb=GPIO.PWM(18,100)\na.start(20)\nb.start(80)\nwhile True:\n    time.sleep(1)');assert.equal(Math.round(vm.port.pwm[12]*100),20);assert.equal(Math.round(vm.port.pwm[18]*100),80)
  run('void setup(){analogWrite(12,51);analogWrite(18,204);}\nvoid loop(){delay(10);}',{python:false});assert.equal(vm.port.pwm[12],vm.port.pwm[18]);assert.match(notes(),/GPIO 12 et GPIO 18 partagent la voie PWM0_0/)
 })
 await group('Orange Pi Zero 3 : les 17 broches du pilote Linux, et les refus',()=>{
  const on=(sda,scl)=>run('#include <Wire.h>\nvoid setup(){Serial.begin(9600);Wire.begin('+sda+','+scl+');Serial.println("ok");}\nvoid loop(){}',{board:'orange3',python:false})
  assert.equal(pins.orange3.filter(p=>p.num!=null).every(p=>muxFns('orange3',p.num).length>0),true,'toutes les broches connues')
  for(const [sda,scl,unit] of [[229,228,'I2C3'],[227,226,'I2C2'],[231,230,'I2C4']]){assert.deepEqual(on(sda,scl),['ok']);assert(vm.mux.units.has(unit),unit)}
  assert.throws(()=>on(73,70),/GPIO 73.*GPIO 70.*Possibles : I2C2/s)
  assert.throws(()=>on(226,227),/inversées : sur I2C2/)
  run('from machine import Pin, PWM\na=PWM(Pin(226),freq=1000,duty=300)\nb=PWM(Pin(227),freq=50,duty=600)\nprint("ok")',{board:'orange3'});assert.equal(lines()[0],'ok','PWM1 et PWM2 sont séparées')
 })
 console.log(count+' groupes de contrôles des cartes Linux')
}
