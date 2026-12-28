// Fonctions de la carte, partagées par le C++ et le Python : digitalWrite(), delay(), Wire, SPI, minuteries…
// Une partie de la carte simulée, assemblée par machine() (engine.js). « cx » réunit ce que les parties partagent.
function machineCalls(cx){
 const {vm,vars,model,sendI2C,io,settings,vcc,slow,avr,timers,timerOf,funcs,rgbPin,boardLight,attenuation,interrupts,read,waves,sendSerial,capture8,sketch,adcDefault}=cx
 // Fils communs : I²C, SPI et recherche d’adresses.
 function busCall(call,args){
  const [a,b,c]=args
  switch(call){
   case 'Wire.begin':if(a==null&&vm.wirePick?.every(v=>v!=null)&&vm.wirePick.length===2){vm.wire=vm.wirePick.slice();return 0}
   vm.wire=a==null?(wirePins[model]||null):[a,b];return 0
   // Broches choisies avant begin() : setSDA() et setSCL() sur un Pico, setPins() sur un ESP32.
   case 'Wire.setSDA':vm.wirePick=[a,(vm.wirePick||[])[1]];return 1
   case 'Wire.setSCL':vm.wirePick=[(vm.wirePick||[])[0],a];return 1
   case 'Wire.setPins':vm.wirePick=[a,b];return 1
   case 'Wire.end':vm.wire=null;return 1
   case 'Wire.beginTransmission':vm.target=a;vm.tx=[];return 0
   case 'Wire.setClock':vm.wireHz=Math.max(1000,Math.min(5e6,+a||100000));return 0
   case 'Wire.write':case 'Wire.available':case 'Wire.read':return wireAction(vm,call,a,b)
   case 'Wire.endTransmission':case 'Wire.requestFrom':{
    const reading=call==='Wire.requestFrom',address=reading?a:vm.target,sent=(vm.tx||[]).slice(),r=wireAction(vm,call,a,b)
    if(address!=null){
     const bytes=reading?(vm.rxWire||[]).slice():sent
     sendI2C({address,read:reading,bytes,found:reading?r>0:r!==2,acks:r===3?bytes.map((_,i)=>i<bytes.length-1):null,stop:reading?c==null||!!c:a==null||!!a})
    }
    return r
   }
   case 'scanBus':{
    // Recherche des adresses : la carte appelle 0x08 à 0x77, une par une.
    const found=vm.mux&&!muxWireReady(vm,[a,b])?[]:extraCall(call,args,vm),old=vm.wire
    vm.wire=[a,b]
    if(io.trace||settings.busTime)for(let n=8;n<120;n++)sendI2C({address:n,read:false,bytes:[],found:found.includes(n)})
    if(old!==undefined)vm.wire=old
    return found
   }
   case 'SPI.begin':{
    const own=(spiPins[model])||[23,18,19]
    vm.spi=a!=null?[c,a]:own.slice(0,2);vm.miso=a!=null?b:own[2];return 0
   }
   case 'SPISettings':return [a,b,c]
   case 'SPI.beginTransaction':if(Array.isArray(a)&&a[0]>0)vm.spiHz=+a[0];return 0
   case 'SPI.setFrequency':vm.spiHz=Math.max(1000,+a||1e6);return 0
   case 'SPI.endTransaction':case 'SPI.end':case 'SPI.setBitOrder':case 'SPI.setDataMode':return 0
   case 'SPI.transfer':{
    const [mosi,sck]=vm.spi||[]
    if(sck==null)throw Error('Initialise le bus avec SPI.begin().')
    if(vm.mux&&!muxSpiByte(vm))return 0
    const response=spiExchange(vm,a&255)
    const custom=chipRuns.size?chipSpi(vm,a&255):null
    const hz=vm.spiHz||(vcc===5?4e6:1e6)
    if(io.trace)traceSPI(io.trace,vm.now,{mosi,sck,miso:vm.miso,out:a&255,back:custom??response,hz})
    slow(busTime.spi(1,hz))
    if(custom!=null)return custom
    if(vm.spiFast){io.level[mosi]=a&1?vcc:0;io.level[sck]=0;return response}
    for(let bit=7;bit>=0;bit--){
     io.level[mosi]=a&(1<<bit)?vcc:0
     io.level[sck]=vcc;io.edges?.(vm.now);io.level[sck]=0;io.edges?.(vm.now)
    }
    return response
   }
   default:return extraCall(call,args,vm)
  }
 }
 // Minuteries matérielles de l’ESP32.
 function timerCall(call,args){
  const [a,b,c]=args
  switch(call){
   case 'timerBegin':{
    // 3.x : timerBegin(fréquence en Hz). 2.x : timerBegin(numéro, diviseur, croissant), horloge de 80 MHz.
    const freq=args.length>=2?80e6/Math.max(1,+b||1):Math.max(1,+a||1e6)
    timers.push({freq,start:vm.now,enabled:true,next:null,period:0,auto:false,limit:0,fired:0,handler:null})
    return timers.length
   }
   case 'timerAttachInterrupt':{const tm=timerOf(a);if(!funcs.has(b))throw Error('Fonction d’interruption inconnue : '+b+'.');tm.handler=b;return}
   case 'timerDetachInterrupt':timerOf(a).handler=null;return
   case 'timerAlarm':case 'timerAlarmWrite':{
    const tm=timerOf(a)
    tm.period=Math.max(.01,(+b||0)/tm.freq*1000);tm.auto=!!c;tm.limit=call==='timerAlarm'?(+args[3]||0):0;tm.fired=0
    if(call==='timerAlarm')tm.next=vm.now+tm.period
    return
   }
   case 'timerAlarmEnable':{const tm=timerOf(a);tm.enabled=true;if(tm.period)tm.next=vm.now+tm.period;return}
   case 'timerAlarmDisable':timerOf(a).next=null;return
   case 'timerStop':timerOf(a).enabled=false;return
   case 'timerStart':{const tm=timerOf(a);tm.enabled=true;if(tm.period&&tm.next==null)tm.next=vm.now+tm.period;return}
   case 'timerRestart':timerOf(a).start=vm.now;return
   case 'timerEnd':{const tm=timerOf(a);tm.enabled=false;tm.handler=null;tm.next=null;return}
   case 'timerRead':{const tm=timerOf(a);return Math.floor((vm.now-tm.start)*tm.freq/1000)}
   case 'timerReadMicros':return Math.floor((vm.now-timerOf(a).start)*1000)
   case 'timerReadMillis':return Math.floor(vm.now-timerOf(a).start)
   case 'timerWrite':{const tm=timerOf(a);tm.start=vm.now-(+b||0)/tm.freq*1000;return}
   default:return extraCall(call,args,vm)
  }
 }
 // Moniteur série.
 function serialCall(call,args){
  const [a,b,c]=args
  switch(call){
   case 'Serial.available':return vm.rx.length;
   case 'Serial.read':{let c=vm.rx.charCodeAt(0);vm.rx=vm.rx.slice(1);return isNaN(c)?-1:c}
   case 'Serial.readString':{const text=vm.rx;vm.rx='';return text}
   case 'Serial.begin':
   vm.baud=a;vm.format=serialFormat(b)
   if(io.trace&&a>0)traceUART(io.trace,vm.now,serialKey(model),[],a)
   if(a>0)serialMain(vm)
   return
   case 'Serial.println':case 'Serial.print':
   if(Array.isArray(a))args[0]='['+a.join(', ')+']'
   {
    const text=typeof a==='number'&&b!=null?Number(a).toFixed(Math.max(0,Math.min(10,+b||0))):String(args[0]??''),line=call.endsWith('ln')
    const last=vm.log.at(-1),byte=c==='octet'?text.charCodeAt(0)&255:0,start=byte>>6===2&&last?.octets
    // Un accent envoyé octet par octet s'affiche dès que son dernier octet est là.
    if(start){const s=start+text,whole=utf8Text(s);last.text=whole;last.octets=whole===s&&s.length<4?s:null}
    else vm.log.push({t:vm.now,text:text+(line?'\n':''),...(byte>=192?{octets:text}:{})})
    // Serial.write(200) envoie un seul octet ; un texte part en UTF-8, et println() ajoute \r\n.
    if(io.trace||settings.busTime||vm.serialMain)sendSerial(c==='octet'?[text.charCodeAt(0)&255]:utf8(text+(line?'\r\n':'')))
   }
   if(vm.log.length>500)vm.log.shift()
   return
   default:return extraCall(call,args,vm)
  }
 }
 // Mémoire EEPROM et chien de garde.
 function memoryCall(call,args){
  const [a,b,c]=args
  switch(call){
   case 'EEPROM.begin':vm.eepromSize=Math.min(1024,Math.max(0,+a||1024));return 1
   case 'EEPROM.commit':case 'EEPROM.end':return 1
   case 'EEPROM.length':return vm.eepromSize??1024
   case 'EEPROM.write':case 'EEPROM.update':case 'EEPROM.read':
   if(!Number.isInteger(a)||a<0||a>=1024)throw Error('Adresse EEPROM entre 0 et 1023.')
   settings.eeprom??=Array(1024).fill(255)
   if(call==='EEPROM.read')return settings.eeprom[a]??255
   settings.eeprom[a]=b&255;vm.dirty=true;return
   case 'wdt_enable':if(avr)return avrDogCall(vm,call,a);vm.watch=Math.max(1,a);vm.kick=vm.now;return
   case 'wdt_reset':if(avr)return avrDogCall(vm,call);vm.kick=vm.now;return
   case 'wdt_disable':if(avr)return avrDogCall(vm,call);vm.watch=0;return
   default:return extraCall(call,args,vm)
  }
 }
 // Fonctions de la carte, partagées par le C++ et le Python.
 function builtin(call,args){
  const [a,b,c]=args
  // Le C++ appelle le réseau par netCall() ; ici passent la traduction de secours et les puces.
  if(call.startsWith('WiFi.'))return netNow(vm,call,args)
  if(call.startsWith('SD.')||call.includes('.')&&vm.handles?.has(vars[call.split('.')[0]]))return cardAction(vm,call,vars,args)
  if(call.startsWith('Serial.'))return serialCall(call,args)
  if(/^(Wire\.|SPI|scanBus)/.test(call))return busCall(call,args)
  if(call.startsWith('timer'))return timerCall(call,args)
  if(/^(EEPROM\.|wdt_)/.test(call))return memoryCall(call,args)
  switch(call){
   case 'fixed':return Number(a).toFixed(Math.max(0,Math.min(10,+b||0)))
   case 'arduinoTemp':case 'arduinoHum':
   if(!readDHT(vm,a))return NaN
   return call==='arduinoTemp'?vm.measurement.temp:vm.measurement.hum
   case 'isnan':return +Number.isNaN(a)
   case 'dhtRead':return readDHT(vm,a)
   case 'dhtRequire':return readDHT(vm,a,true)
   case 'dhttemperature':case 'dhthumidity':
   if(!vm.measurement)throw Error('Effectue une mesure du DHT22.')
   return call==='dhttemperature'?vm.measurement.temp:vm.measurement.hum
   case 'randomSeed':if(a)cx.seed=Number(a)>>>0;return 0
   case 'random':{
    const lo=b==null?0:a,hi=b==null?a:b
    if(['uno','nano','mega','tiny'].includes(model)){
     cx.seed=(16807*(cx.seed||123459876))%2147483647
     return hi>lo?lo+cx.seed%(hi-lo):lo
    }
    cx.seed=(Math.imul(cx.seed,1664525)+1013904223)>>>0
    return hi>lo?lo+Math.floor(cx.seed/4294967296*(hi-lo)):lo
   }
   case 'bitRead':return a>>>b&1
   case 'highByte':return a>>>8&255
   case 'lowByte':return a&255
   case 'byte':case 'uint8_t':return a&255
   case 'int16_t':return a<<16>>16
   case 'digitalPinToInterrupt':return avr?avrIntOf(model,a):a
   case 'analogReadResolution':vm.adcBits=Math.max(1,Math.min(16,Math.round(+a)||12));return
   case 'analogSetAttenuation':vm.att=a;vm.pinAtt={};return
   case 'analogSetPinAttenuation':(vm.pinAtt??={})[a]=b;return
   case 'analogSetWidth':return
   case 'rgbLedWrite':case 'neopixelWrite':{
    const target=rgbPin!=null&&a===vars.RGB_BUILTIN?rgbPin:a
    if(target===rgbPin)boardLight(b,c,args[3])
    if((target!==rgbPin||pixelWired(target,vm)))flushPixels(target,[[b,c,args[3]]],vm)
    return
   }
   case 'analogReadMilliVolts':{
    if(adcTaken(vm,a))return 0
    // Tension réelle de l'entrée, en millivolts, comme après l'étalonnage de l'ESP32.
    const mv=Math.max(0,Math.min(vcc,io.read(a)??0))*1000
    if(realAdc(model,settings)){const u=+(a>10),k=attenuation(a);return Math.round(s3Millivolts(s3Raw(mv,u,k),u,k))}
    return Math.round(mv)
   }
   case 'attachInterrupt':
   if(!funcs.has(b)||![1,2,3,...avr?[0]:[]].includes(c))throw Error('Interruption invalide.')
   if(avr){const pin=avrIntPin(vm,a);if(pin==null)return;interrupts.set(pin,{name:b,last:read(pin),mode:c});return}
   interrupts.set(a,{name:b,last:read(a),mode:c});if(vm.rp1)rp1Watch(vm.rp1,a,c);return
   case 'detachInterrupt':if(avr){const c=avrChip(model);interrupts.delete(c.ints[c.calls[a]]);return}interrupts.delete(a);if(vm.rp1)rp1Watch(vm.rp1,a,0);return
   // Les deux compteurs repartent de zéro à chaque démarrage de la carte.
   case 'millis':return (Math.max(0,vm.now-(vm.born||0)-(vm.still||0))+(settings.wrap?4294966296:0))>>>0
   case 'micros':return Math.round((vm.now-(vm.born||0)-(vm.still||0))*1000)
   case 'delayMicroseconds':vm.wake=vm.now+Math.max(0,Number(a)||0)/1000;return
   case 'pulseIn':return echoPulse(io,vm,a,b,c)
   case 'tone':
   waves()
   vm.tones??=new Map()
   vm.tones.set(a,{frequency:Math.max(20,Math.min(20000,Number(b)||880)),start:vm.now,until:c?vm.now+c:Infinity})
   delete io.pwm[a];io.level[a]=vcc;return
   case 'noTone':waves();vm.tones?.delete(a);io.level[a]=0;return
   case 'delay':
   if(avr&&vm.irqOff&&a>=2){sleepTip(vm,'delay() n’avance plus : les interruptions sont coupées par cli() ou noInterrupts(). Rétablis-les avec sei() ou interrupts() avant d’attendre.');vm.wake=Infinity;return}
   vm.wake=(cx.depth?Math.max(vm.wake,vm.now):vm.now)+Math.max(0,Number(a)||0);return
   case 'pinMode':if(rgbPin!=null&&a===vars.RGB_BUILTIN)return;
   // Une broche passée en entrée lâche son niveau. Le registre de sortie le garde : il revient avec OUTPUT.
   // Sur une carte AVR, un registre resté à 1 allume le rappel interne de l'entrée.
   io.modes[a]=b;vm.latch??={}
   if([0,2,3].includes(b)&&a in io.level){waves();vm.latch[a]=io.level[a]>0?vcc:0;delete io.level[a];delete io.pwm[a];if(b===0&&vm.latch[a]&&serialAvr(model))io.modes[a]=2;io.edges?.(vm.now)}
   if(b===1&&a in vm.latch){if(!(a in io.level))io.level[a]=vm.latch[a];delete vm.latch[a]}
   if(b===1){capture8(a,+(io.level[a]>0));if(io.trace&&!(a in io.level))traceRead(io.trace,a,vm.now,0)}return
   case 'shiftOut':case 'shiftIn':{
    const write=(n,v)=>{delete io.pwm[n];io.level[n]=v?vcc:0;io.edges?.(vm.now)}
    let result=0
    for(let i=0;i<8;i++){
     const bit=c?7-i:i
     if(call==='shiftOut')write(a,args[3]&(1<<bit))
     write(b,1)
     if(call==='shiftIn'&&io.read(a)>vcc/2)result|=1<<bit
     write(b,0)
    }
    return result
   }
   case 'digitalWrite':
   if(rgbPin!=null&&a===vars.RGB_BUILTIN)return boardLight(b?64:0,b?64:0,b?64:0)
   // Écrire sur une entrée ne sort rien : l'AVR règle son rappel interne, les autres cartes gardent la valeur.
   if([0,2,3].includes(io.modes[a])&&!(a in io.level)&&!(a in io.pwm)){(vm.latch??={})[a]=b?vcc:0;if(serialAvr(model)){io.modes[a]=b?2:0;io.edges?.(vm.now)}return}
   capture8(a,+!!b)
   if(a in io.pwm||vm.tones?.has(a))waves()
   if(b&&vm.links)for(const link of vm.links)if(link.cs===a)link.address=null
   if(!b&&io.level[a]>0){vm.pulses??=new Set();vm.pulses.add(a)}
   delete io.pwm[a];io.level[a]=b?vcc:0;io.edges?.(vm.now)
   if(io.voltage)for(const p of parts)if(p.type==='stepper'&&signalPin(p,'STEP',io)===a)stepSignal(p,io,vm.now,sketch&&!serialAvr(model),vm)
   return
   case 'analogWrite':if(pwmPins[model]&&!pwmPins[model].has(a))throw Error('Cette broche n’a pas de sortie PWM. Sur un BeagleBone : P9_14, P9_16, P9_21, P9_22, P8_13 ou P8_19.')
   waves();io.pwm[a]=Math.max(0,Math.min(2**(vm.pwmBits||8)-1,b))/(2**(vm.pwmBits||8)-1);io.level[a]=io.pwm[a]*vcc;return
   case 'digitalRead':return read(a)
   case 'analogRead':{
    if(vm.regs&&(!(vm.regs.reg.ADCSRA&128)||vm.regs.cut)){sleepTip(vm,'analogRead() rend une ancienne valeur : l’ADC est éteint. Remets le bit ADEN de ADCSRA à 1'+(vm.regs.cut?', et appelle power_adc_enable()':'')+' avant de mesurer.');return vm.regs.adc.value}
    if(noAnalog.has(model))throw Error('Cette carte n’a pas d’entrée analogique. Ajoute un convertisseur, par exemple un MCP3008 en SPI.')
    if(adcTaken(vm,a))return 0
    const inputs=analogPins[model],full=(analogMax[model])||0
    if(inputs&&!inputs.has(a))throw Error('Cette broche n’est pas une entrée analogique. '+(model.startsWith('s3')?'Sur un ESP32-S3, utilise les GPIO 1 à 20.':'Utilise AIN0 à AIN6 (P9_33 et P9_35 à P9_40), 1,8 V au plus.'))
    const channels=({uno:6,nano:8,mega:16})[model]
    const n=channels&&a>=0&&a<channels?vars['A'+a]:a
    if(realAdc(model,settings)){
     const raw=s3Raw(Math.max(0,Math.min(vcc,io.read(a)??0))*1000,+(a>10),attenuation(a)),bits=vm.adcBits||12
     return bits>=12?raw*2**(bits-12):raw>>(12-bits)
    }
    return Math.round(Math.max(0,Math.min(1,io.read(n)/(+settings.reference||full||vcc)))*(2**(vm.adcBits||settings.bits||adcDefault)-1))
   }
   default:return extraCall(call,args,vm)
  }
 }
 // Toute fonction de la carte qui fait attendre laisse sa trace : delay(), pulseIn(), échanges sur un bus…
 vm.call=(call,args)=>{
  if(vm.rp1)rp1Before(vm,call,args)
  else if(vm.mux)muxBefore(vm,call,args)
  if(vm.nap?.holds.size&&['digitalWrite','analogWrite','pinMode','ledcWrite'].includes(call)&&sleepBlocked(vm,call,args))return
  const gate=pinGate(vm,call,args)
  if(gate==='rien')return
  if(gate)[call,args]=gate
  const wake=vm.wake,from=Math.max(vm.now,wake),r=builtin(call,args)
  if(vm.rp1)rp1After(vm,call,args)
  else if(vm.mux)muxAfter(vm,call,args)
  if(vm.wake>wake)vm.waited(call,from)
  return r
 }
}
