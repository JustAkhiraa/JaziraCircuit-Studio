// Traduction ligne par ligne afin de garder la correspondance avec l'éditeur.
function adaptSensors(text){
 const buses=new Map(),one=new Map(),servos=new Map(),ow=new Map()
 return adaptPixels(text).split('\n').map(line=>{
 const s=line.trim().replace(/\s+#.*$/,''),indent=line.slice(0,line.length-line.trimStart().length)
 let m=s.match(/^(\w+)\s*=\s*(?:machine\.)?(?:Soft)?I2C\((.*)\)$/)
 if(m){
 const pin=k=>m[2].match(new RegExp(k+'\\s*=\\s*(?:machine\\.)?Pin\\(\\s*(\\w+)'))?.[1]
 if(pin('sda')&&pin('scl')){buses.set(m[1],pin('sda')+','+pin('scl'));return ''}
 }
 if((m=s.match(/^(\w+)\s*=\s*(?:onewire\.)?OneWire\(Pin\((\w+)\)\)$/))){ow.set(m[1],m[2]);return ''}
 if((m=s.match(/^(\w+)\s*=\s*(?:ds18x20\.)?DS18X20\((?:(?:onewire\.)?OneWire\(Pin\((\w+)\)\)|(\w+))\)$/))){
 one.set(m[1],m[2]||ow.get(m[3]));return ''
 }
 if((m=s.match(/^(\w+)\s*=\s*(?:machine\.)?PWM\((?:machine\.)?Pin\((\w+)\)(.*)\)$/))){
 const freq=m[3].match(/freq\s*=\s*(\w+)/)?.[1]||50,duty=m[3].match(/(duty(?:_ns|_u16)?)\s*=\s*(\w+)/)
 servos.set(m[1],m[2]+','+freq)
 return duty?indent+pwm(m[1],duty[1],duty[2]):''
 }
 function pwm(id,mode,value){
 return (mode==='duty_ns'?'pulseNs':'pulseDuty')+'('+servos.get(id)+','+value+','+(mode==='duty_u16'?65535:1023)+')'
 }
 const converted=line.replace(/"[^"]*"|'[^']*'|(\w+)\.(scan|convert_temp|read_temp|duty|duty_ns|duty_u16)\(([^()]*)\)/g,(raw,id,mode,arg)=>{
 if(buses.has(id)&&mode==='scan')return 'scanBus('+buses.get(id)+')'
 if(servos.has(id)&&mode.startsWith('duty'))return pwm(id,mode,arg)
 if(!one.has(id))return raw
 const pin=one.get(id)
 if(mode==='scan')return 'oneScan('+pin+')'
 if(mode==='convert_temp')return 'oneConvert('+pin+')'
 if(mode==='read_temp')return 'oneRead('+pin+','+arg+')'
 return raw
 })
 return converted.replace(/^(\s*print\()(oneRead\(.*\))\)\s*$/,'$1pyFloat($2))')
 }).join('\n')
}
const i2cDefaults={lcd:39,lcd20:39,oled:60,imu:104,rtc:104,baro:119,grove:60,touch:56}
function serialBusCall(name,[a,b,c,d],vm){
 const net=vm.port
 if(name==='pyFloat')return Number.isInteger(a)?a.toFixed(1):String(a)
 if(name==='pulseDuty'||name==='pulseNs'){
 if(!(b>0)||c<0||c>(name==='pulseNs'?1e9/b:d))throw Error('Fréquence ou rapport cyclique invalide.')
 const us=name==='pulseNs'?c/1000:c/d*1e6/b
 if(net.trace)traceWaves(net.trace,net,vm,Math.max(vm.now,net.trace.last))
 vm.pwmHz??={};vm.pwmHz[a]=b
 vm.servo??={};vm.servo[a]=Math.max(0,Math.min(180,(us-500)*.09))
 net.pwm[a]=us*b/1e6;net.level[a]=logicVoltage()*net.pwm[a];return 0
 }
 if(name==='scanBus'){
 if(a===b)throw Error('Sépare SDA et SCL.')
 const found=new Set(typeof chipAddresses==='function'&&chipRuns.size?chipAddresses(a,b,net):[])
 for(const p of parts){
 if(!Object.hasOwn(i2cDefaults,p.type)||signalPin(p,'SDA',net)!==a||signalPin(p,'SCL',net)!==b)continue
 const get=k=>net.voltage(p.id+':'+k)
 if(get('GND')!==0||!((get('VCC')??get('5V')??get('3.3V'))>2))continue
 found.add(p.address??(i2cDefaults[p.type]+Number(p.type==='imu'&&get('AD0')>1.5)))
 }
 return [...found].sort((a,b)=>a-b)
 }
 const probes=parts.filter(p=>p.type==='ds'&&signalPin(p,'DQ',net)===a&&peripheralReady(p,net))
 if(name==='oneScan')return probes.map(p=>p.id)
 vm.conversions??=new Map()
 if(name==='oneConvert'){
 const factor=2**(12-Math.min(12,Math.max(9,vm.port.config?.bitsDS||12)))
 for(const p of probes)vm.conversions.set(p.id,{ready:vm.now+750/factor,duration:750/factor,temp:Math.round((p.temperature??22)*16/factor)*factor/16})
 return 0
 }
 const measurement=vm.conversions.get(b)
 if(!measurement||!probes.some(p=>p.id===b))throw Error('DS18B20 inaccessible ou mesure absente.')
 if(vm.now<measurement.ready)throw Error('Attends '+measurement.duration+' ms après convert_temp().')
 return measurement.temp
}

// Transactions Wire. Le pointeur de registre appartient au périphérique.
// Réserve d'une transmission : 32 octets sur AVR, 128 sur ESP32, 256 sur Pico. MicroPython n'a pas de limite.
const wireSize=vm=>vm.wireFree?65536:['uno','nano','mega','tiny','latte','delta'].includes(vm.model)?32:/^pico/.test(vm.model||'')?256:128
// Une pièce I²C privée d'alimentation oublie ses réglages. Une horloge les garde : elle a sa pile.
// Appelée à chaque changement du câblage pendant la simulation (panne, fil retiré).
function forgetUnpowered(run,net=run.port){
 if(!run||!run.registersI2C?.size&&!run.oledChips?.size&&!run.lcdChips?.size)return
 const on=id=>{const p=parts.find(p=>p.id===id);return !!p&&net.voltage(id+':GND')===0&&(net.voltage(id+':VCC')??net.voltage(id+':5V')??net.voltage(id+':3.3V'))>2}
 for(const id of [...run.registersI2C?.keys()||[]])if(parts.find(p=>p.id===id)?.type!=='rtc'&&!on(id))run.registersI2C.delete(id)
 // Écrans sur le bus : l'image et la mise en route sont perdues, begin() est à refaire.
 for(const id of [...run.oledChips?.keys()||[]])if(!on(id)){run.oledChips.delete(id);oledPicture(run,oledChip(run,id));run.oledChips.delete(id)}
 for(const id of [...run.lcdChips?.keys()||[]])if(['lcd','lcd20'].includes(parts.find(p=>p.id===id)?.type)&&!on(id)){run.lcdChips.delete(id);run.screens?.delete(id)}
}
function wireAction(vm,op,a,b){
 if(op==='Wire.available')return vm.rxWire?.length||0
 if(op==='Wire.read')return vm.rxWire?.shift()??-1
 if(op==='Wire.write'){
 if(!vm.tx||vm.tx.length>=wireSize(vm))return 0
 vm.tx.push(a&255);return 1
 }
 const reading=op==='Wire.requestFrom',address=reading?a:vm.target
 if(vm.wire===null)throw Error('Précise les broches I²C de cette carte : Wire.begin(SDA, SCL).')
 if(reading)vm.rxWire=[]
 const [sda,scl]=vm.wire||[],net=vm.port
 if(vm.mux&&!muxWireReady(vm)){vm.tx=null;return reading?0:2}
 const custom=typeof chipWire==='function'&&chipRuns.size?chipWire(vm,reading,address,b,reading?true:a==null||!!a):undefined
 if(custom!==undefined)return custom
 if(!serialBusCall('scanBus',[sda,scl],vm).includes(address))return reading?0:2
 const targets=parts.filter(p=>Object.hasOwn(i2cDefaults,p.type)&&signalPin(p,'SDA',net)===sda&&signalPin(p,'SCL',net)===scl&&net.voltage(p.id+':GND')===0&&
 ((net.voltage(p.id+':VCC')??net.voltage(p.id+':5V')??net.voltage(p.id+':3.3V'))>2)&&
 (p.address??i2cDefaults[p.type]+Number(p.type==='imu'&&net.voltage(p.id+':AD0')>1.5))===address)
 if(targets.length!==1)return reading?0:4
 const p=targets[0],t=p.type
 if(!reading&&!vm.tx?.length)return 0
 if(typeof oledReceive==='function'&&['oled','grove'].includes(t)&&!reading){oledReceive(vm,p,vm.tx);vm.tx=null;return 0}
 if(typeof lcdReceive==='function'&&['lcd','lcd20'].includes(t)&&!reading){lcdReceive(vm,p,vm.tx);vm.tx=null;return 0}
 if(!['imu','rtc','baro','touch'].includes(t))return reading?0:3
 vm.registersI2C??=new Map()
 if(!vm.registersI2C.has(p.id)){
 const bytes=new Uint8Array(256)
 if(t==='imu'){bytes[0x75]=0x68;bytes[0x6b]=64}
 if(t==='baro'){bytes[0xd0]=0x55;if(typeof baroCal!=='undefined')baroCal.forEach((v,k)=>{bytes[170+k*2]=v>>8;bytes[171+k*2]=v})} // Réglages d’usine : sensor-lib.js.
 vm.registersI2C.set(p.id,{bytes,at:0,epoch:Date.UTC(2000,0,1),base:0})
 }
 const state=vm.registersI2C.get(p.id),r=state.bytes
 const bcd=n=>Math.floor(n/10)*16+n%10,dec=n=>(n>>4)*10+(n&15)
 const timer=vm.now*(1+(net.config?.ppm||0)/1e6)
 if(t==='rtc'&&!(r[0]&128)){
 const now=new Date(state.epoch+timer-state.base)
 r.set([now.getUTCSeconds(),now.getUTCMinutes(),now.getUTCHours(),now.getUTCDay()+1,now.getUTCDate(),now.getUTCMonth()+1,now.getUTCFullYear()%100].map(bcd))
 }
 // Capteur en veille (bit 6 du registre 0x6B, état de départ) : les mesures ne changent plus. Elles valent 0 après la mise sous tension.
 if(t==='imu'&&!(r[107]&64)){
 const scale=16384>>(r[28]>>3&3)
 const word=(i,v)=>{v=Math.round(Math.max(-32768,Math.min(32767,v)));r[i]=v>>8;r[i+1]=v}
 word(59,(p.value||0)*scale);word(61,0);word(63,scale);word(65,((p.temperature??25)-36.53)*340)
 }
 if(t==='touch'){
 const at=touchFlip(p)
 r[2]=+!!at;r[3]=at?at.x>>8:0;r[4]=at?at.x:0;r[5]=at?at.y>>8:0;r[6]=at?at.y:0
 r[163]=100;r[168]=17 // Circuit FT6206, fabricant FocalTech.
 }
 const advance=()=>state.at=(state.at+1)&(t==='rtc'?63:255)
 if(reading){
 for(let i=0;i<Math.min(wireSize(vm),b);i++){vm.rxWire.push(r[state.at]);advance()}
 return vm.rxWire.length
 }
 const [start,...data]=vm.tx
 vm.tx=null;state.at=start&(t==='rtc'?63:255)
 for(const x of data){
 if(!(t==='imu'&&state.at===117||t==='baro'&&(state.at===208||state.at>=170&&state.at<192)))r[state.at]=x
 if(t==='baro'&&state.at===0xf4&&typeof baroRaw==='function'&&(x===0x2e||(x&0x3f)===0x34))r.set(baroRaw(p,x),0xf6)
 advance()
 }
 if(t==='rtc'&&data.length&&start<7){
 state.base=timer
 state.epoch=Date.UTC(2000+dec(r[6]),dec(r[5])-1,dec(r[4]),dec(r[2]&63),dec(r[1]),dec(r[0]&127))
 }
 return 0
}
