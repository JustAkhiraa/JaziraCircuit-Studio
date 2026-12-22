// Exécuter avec node tests/rp1.cjs. Contrôleur RP1 du Raspberry Pi 5 : fonctions des broches, registres, interruptions, bus et PWM.
// Valeurs attendues : document « RP1 Peripherals » (tableaux 4, 7, 8 et 21).
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,TextEncoder,TextDecoder})

function checks(){
 let count=0
 const group=(name,fn)=>{fn();count++;console.log('·',name)}
 const gpio=n=>'A:'+pins.pi5.find(k=>k.num===n).id,named=l=>'A:'+pins.pi5.find(k=>k.label===l).id
 const place=v=>typeof v==='number'?gpio(v):named(v)
 function start(sketch,{extra=[],links=[],python=false,board='pi5'}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...extra.map((p,i)=>({x:400,y:i*100,rot:0,...p}))]
  wires=links.map(([a,b])=>[a,place(b),'#2563eb',[]]);lab={}
  files=python?{'main.py':sketch,'sketch.ino':''}:{'sketch.ino':sketch,'main.py':''};activeFile=python?'main.py':'sketch.ino';code.value=sketch
  vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const lines=()=>vm.log.map(e=>e.text).join('').trim().split('\n').map(l=>l.trim())
 const loop='\nvoid loop(){delay(10);}'
 const button={extra:[{id:'B',type:'button'}],links:[['B:1',17],['B:2','GND']]}
 const fails=(sketch,re,o)=>assert.throws(()=>{start(sketch,o);advance(20)},re)

 group('Table des fonctions : 9 fonctions pour 28 broches',()=>{
  assert.equal(rp1Alt.length,9);for(const a of rp1Alt)assert.equal(a.length,28)
  // Repères lus dans le tableau 4 du document.
  const seen={0:['SPI0_SIO[3]','DPI_PCLK','UART1_TX','I2C0_SDA','-','SYS_RIO[0]','PROC_RIO[0]','PIO[0]','SPI2_CSn[0]'],
   2:['SPI0_CSn[3]','DPI_VSYNC','UART1_CTS','I2C1_SDA','UART0_IR_RX','SYS_RIO[2]','PROC_RIO[2]','PIO[2]','SPI2_SIO[0]'],
   14:['PWM0[2]','DPI_D[10]','UART4_CTS','I2C3_SDA','UART0_TX','SYS_RIO[14]','PROC_RIO[14]','PIO[14]','SPI5_SIO[0]'],
   18:['SPI1_CSn[0]','DPI_D[14]','I2S0_SCLK','PWM0[2]','I2S1_SCLK','SYS_RIO[18]','PROC_RIO[18]','PIO[18]','GPCLK[1]'],
   27:['SDIO0_DAT[3]','DPI_D[23]','I2S0_SDO[3]','AUDIO_IN_DAT1','I2S1_SDO[3]','SYS_RIO[27]','PROC_RIO[27]','PIO[27]','SPI1_CSn[1]']}
  for(const n in seen)assert.deepEqual([...rp1Functions(+n)],seen[n],'GPIO '+n)
  // Chaque broche du connecteur a sa ligne dans le RP1.
  assert.deepEqual([...new Set(pins.pi5.filter(p=>p.num!=null).map(p=>p.num))].sort((a,b)=>a-b),Array.from({length:28},(_,i)=>i))
 })
 group('Contrôleurs atteints : I²C, SPI, séries et PWM',()=>{
  assert.deepEqual([...rp1Pairs.map(p=>[p.unit,p.sda,p.scl].join())],['0,0,1','1,2,3','2,4,5','3,6,7','0,8,9','1,10,11','2,12,13','3,14,15','3,22,23'])
  assert.deepEqual([...rp1SpiSets.map(s=>[s.unit,s.sck,s.miso,s.mosi].join())],['0,11,9,10','1,21,19,20','2,3,1,2','3,7,5,6','5,15,13,14'])
  assert.deepEqual([rp1Uart(14,15),rp1Uart(0,1),rp1Uart(4,5),rp1Uart(8,9),rp1Uart(12,13)],[0,1,2,3,4])
  assert.deepEqual(Array.from({length:28},(_,n)=>rp1Pwm(n)?.channel??'').join('|'),'||||||||||||0|1|2|3|||2|3||||||||')
 })
 group('Registres au repos : aucune fonction, sortie coupée',()=>{
  start('void setup(){}'+loop);advance(20)
  const r=rp1Registers(vm,5)
  assert.equal(r.ctrl,0x9f,'FUNCSEL 31 et F_M 4');assert.equal(r.pad&0xf3,0x92,'OD=1, IE=0, 4 mA, Schmitt')
  assert.deepEqual(r.addresses,{status:0x400d0028,ctrl:0x400d002c,pad:0x400f0018})
 })
 group('Sortie, entrée et rappels dans les registres',()=>{
  start('void setup(){pinMode(17,OUTPUT);digitalWrite(17,HIGH);pinMode(27,INPUT_PULLUP);pinMode(22,INPUT_PULLDOWN);}'+loop);advance(20)
  let r=rp1Registers(vm,17)
  assert.equal(r.ctrl&31,5,'SYS_RIO');for(const b of [23,17,13,9])assert(r.status>>>b&1,'STATUS bit '+b)
  assert.equal(r.pad,1<<6|1<<4|1<<1)
  r=rp1Registers(vm,27);assert.equal(r.pad>>3&1,1,'rappel haut');assert.equal(r.status>>>23&1,1);assert.equal(r.status>>>13&1,0)
  r=rp1Registers(vm,22);assert.equal(r.pad>>2&1,1,'rappel bas');assert.equal(r.status>>>22&1,1)
 })
 group('Interruption : masque, front gardé, appel et effacement',()=>{
  start('int n=0;void press(){n++;}\nvoid setup(){pinMode(17,INPUT_PULLUP);attachInterrupt(17,press,FALLING);}'+loop,button);advance(20)
  assert.equal(rp1Registers(vm,17).ctrl>>>20&15,1,'front descendant seul');assert.equal(rp1Enabled(vm),1<<17)
  pressed=new Set(['B']);advance(30);assert.equal(vm.vars.n,1);assert.equal(vm.rp1.pins[17].irqs,1)
  // Le front montant n'est pas autorisé : gardé dans STATUS, sans appel.
  pressed=new Set();advance(30);assert.equal(vm.vars.n,1)
  assert.equal(vm.rp1.pins[17].edges,2);assert.equal(rp1Registers(vm,17).status>>>21&1,1,'front montant gardé');assert.equal(rp1Registers(vm,17).status>>>29&1,0,'aucune demande')
  start('int n=0;void press(){n++;}\nvoid setup(){pinMode(17,INPUT_PULLUP);attachInterrupt(17,press,CHANGE);delay(100);detachInterrupt(17);}'+loop,button);advance(20)
  pressed=new Set(['B']);advance(20);pressed=new Set();advance(20);assert.equal(vm.vars.n,2)
  advance(100);assert.equal(rp1Enabled(vm),0);pressed=new Set(['B']);advance(30);assert.equal(vm.vars.n,2)
 })
 group('I²C : contrôleur choisi par les broches, trames comptées',()=>{
  const imu=(sda,scl)=>({extra:[{id:'M',type:'imu'}],links:[['M:SDA',sda],['M:SCL',scl],['M:VCC','3V3'],['M:GND','GND']]})
  const who=a=>'void setup(){Wire.begin('+a+');Wire.beginTransmission(0x68);Wire.write(0x75);Serial.println(Wire.endTransmission(false));Wire.requestFrom(0x68,1);Serial.println(Wire.read());}'+loop
  start(who(''),imu(2,3));advance(20);assert.deepEqual(lines(),['0','104'])
  assert.equal(vm.rp1.i2c[1].frames,2);assert.equal(vm.rp1.i2c[1].last.address,0x68);assert.equal(rp1Pin(vm,2).name,'I2C1_SDA');assert.equal(rp1Registers(vm,3).ctrl&31,3)
  start(who('22,23'),imu(22,23));advance(20);assert.deepEqual(lines(),['0','104']);assert.equal(vm.rp1.i2c[3].frames,2)
  fails(who('17,27'),/aucun contrôleur I²C.*2 et 3/);fails(who('3,2'),/inversées/)
  fails('void setup(){Wire.begin();Wire.setClock(3400000);}'+loop,/1 MHz/)
 })
 group('SPI : brochages acceptés et refusés',()=>{
  start('void setup(){SPI.begin();SPI.transfer(5);SPI.transfer(6);}'+loop);advance(20)
  assert.equal(vm.rp1.spi[0].bytes,2);assert.equal(rp1Pin(vm,11).name,'SPI0_SCLK');assert.equal(rp1Pin(vm,10).name,'SPI0_SIO[0]')
  start('void setup(){SPI.begin(21,19,20);SPI.transfer(5);}'+loop);advance(20);assert.equal(vm.rp1.spi[1].bytes,1)
  fails('void setup(){SPI.begin(18,19,23);}'+loop,/aucun contrôleur SPI/)
 })
 group('PWM : quatre voies matérielles, le reste par logiciel',()=>{
  start('void setup(){analogWrite(18,64);analogWrite(14,191);analogWrite(17,128);}'+loop);advance(20)
  assert.equal(rp1Pin(vm,18).name,'PWM0[2]');assert.equal(rp1Pin(vm,18).fsel,3);assert.equal(rp1Pin(vm,14).fsel,0)
  assert(Math.abs(io.pwm[18]-191/255)<1e-9,'GPIO 14 et 18 : même voie');assert(vm.rp1.notes.size===1)
  assert.equal(rp1Pin(vm,17).fsel,5);assert.match(rp1Pin(vm,17).soft,/logiciel/)
 })
 group('Liaison série : UART1 en boucle, broches fausses expliquées',()=>{
  start('void setup(){Serial1.begin(9600);Serial1.print("ok");delay(20);Serial.println(Serial1.readString());}'+loop,{links:[[gpio(0),1]]});advance(1500)
  assert.deepEqual(lines(),['ok']);assert.equal(rp1Pin(vm,0).name,'UART1_TX')
  fails('void setup(){Serial2.begin(9600,SERIAL_8N1,17,18);}'+loop,/liaison série du RP1/)
 })
 group('MicroPython : interruption, I²C matériel, SoftI2C libre',()=>{
  start('from machine import Pin\nimport time\nn=0\ndef appui(p):\n    global n\n    n+=1\n    print(n)\nb=Pin(17,Pin.IN,Pin.PULL_UP)\nb.irq(trigger=Pin.IRQ_FALLING,handler=appui)\nwhile True:\n    time.sleep_ms(10)\n',{...button,python:true})
  advance(30);pressed=new Set(['B']);advance(30);assert.deepEqual(lines(),['1']);assert.equal(vm.rp1.pins[17].irqs,1)
  const bus=(kind,scl,sda)=>'from machine import Pin,'+kind+'\ni='+kind+'('+(kind==='I2C'?'0,':'')+'scl=Pin('+scl+'),sda=Pin('+sda+'))\nprint(i.scan())\nprint(i.readfrom_mem(0x68,0x75,1))\n'
  const imu=(sda,scl)=>({python:true,extra:[{id:'M',type:'imu'}],links:[['M:SDA',sda],['M:SCL',scl],['M:VCC','3V3'],['M:GND','GND']]})
  start(bus('I2C',3,2),imu(2,3));advance(50);assert.deepEqual(lines(),['[104]',"b'h'"]);assert.equal(vm.rp1.i2c[1].frames>0,true)
  start(bus('SoftI2C',27,17),imu(17,27));advance(50);assert.deepEqual(lines(),['[104]',"b'h'"]);assert.match(rp1Pin(vm,17).name,/logiciel/)
  fails(bus('I2C',27,17),/aucun contrôleur I²C/,imu(17,27))
 })
 group('Les autres cartes ne changent pas',()=>{
  start('void setup(){Wire.begin(17,16);SPI.begin(4,5,6);analogWrite(12,10);}'+loop,{board:'esp',links:[]});advance(20);assert.equal(vm.rp1,undefined)
 })
 console.log(count+' groupes vérifiés pour le contrôleur RP1')
}
