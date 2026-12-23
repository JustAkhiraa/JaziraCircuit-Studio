// Bibliothèques Servo (Arduino) et ESP32Servo : de vraies impulsions sur la broche, avec les bornes et les arrondis d'origine.
// Le bras suit la durée de l'impulsion, pas l'angle demandé : 544 µs donne 0°, 2400 µs donne 180°.
const servoLow=544,servoHigh=2400
// ESP32PWM, fournie avec ESP32Servo : la PWM matérielle de ledc.js, sous d'autres noms.
const pwmNew=()=>({pin:-1,hz:0,bits:10})
function pwmMethod(vm,s,op,args){
 const [a,b,c]=args,on=s.pin>=0,top=2**s.bits
 switch(op){
  case 'attachPin':if(on)ledcCall('ledcDetach',[s.pin],vm);s.pin=a;s.hz=b||1000;s.bits=c||10;ledcCall('ledcAttach',[a,s.hz,s.bits],vm);return 0
  case 'detachPin':if(on)ledcCall('ledcDetach',[s.pin],vm);s.pin=-1;return 0
  case 'attached':return +on
  case 'write':if(on)ledcCall('ledcWrite',[s.pin,a],vm);return 0
  case 'writeScaled':if(on)ledcCall('ledcWrite',[s.pin,Math.trunc(Math.max(0,Math.min(1,a))*(top-1))],vm);return 0
  case 'read':return on?ledcCall('ledcRead',[s.pin],vm):0
  case 'getDutyScaled':return on?ledcCall('ledcRead',[s.pin],vm)/(top-1):0
  case 'readFreq':return s.hz
  case 'getPin':return s.pin
  case 'adjustFrequency':{if(!on)return 0;const part=b>=0?b:ledcCall('ledcRead',[s.pin],vm)/(top-1);ledcCall('ledcChangeFrequency',[s.pin,a,s.bits],vm);s.hz=a;return pwmMethod(vm,s,'writeScaled',[part])}
  case 'writeTone':if(on)ledcCall('ledcWriteTone',[s.pin,a],vm);s.hz=a;return a
 }
 throw Error('ESP32PWM n’a pas de fonction '+op+'() dans le studio. Essaie ledcAttach() et ledcWrite().')
}
const servoNew=()=>({pin:-1,min:servoLow,max:servoHigh,hz:50,us:1500,bits:10,ticks:4825})
const servoAngle=us=>Math.max(0,Math.min(180,(us-servoLow)*180/(servoHigh-servoLow)))
const servoMap=(v,a,b,c,d)=>Math.trunc((v-a)*(d-c)/(b-a))+c
function servoMethod(vm,s,op,args){
 const avr=serialAvr(vm.model),a=Math.trunc(+args[0]||0),on=s.pin>=0
 // ESP32Servo compte en pas : sur 10 bits et 50 Hz, un pas dure 19,5 µs. La bibliothèque des cartes AVR garde la microseconde.
 const step=20000/2**s.bits,toTicks=us=>Math.trunc(us/step*(s.hz/50)),toUs=n=>Math.trunc(n*step/(s.hz/50)),real=()=>avr?s.us:toUs(s.ticks)
 const pulse=us=>{s.us=Math.max(s.min,Math.min(s.max,us));s.ticks=toTicks(s.us);if(s.pin<0)return;vm.call('pulseNs',[s.pin,s.hz,real()*1000]);vm.servo[s.pin]=servoAngle(s.us)}
 const quiet=()=>{const at=vm.servo?.[s.pin];vm.call('digitalWrite',[s.pin,0]);(vm.servo??={})[s.pin]=at??90}
 switch(op){
  case 'attach':{
   const [,min,max]=args,limit=avr?[servoLow-508,servoHigh+508]:[500,2500]
   // Valeur de départ d'ESP32Servo, prévue pour 16 bits : read() ne veut rien dire avant le premier write().
   if(!on)s.ticks=4825
   s.pin=a;s.min=Math.max(limit[0],min??servoLow);s.max=Math.min(limit[1],max??servoHigh)
   if(s.min>=s.max)throw Error('attach() attend la durée la plus courte, puis la plus longue, en microsecondes : attach(broche, 544, 2400).')
   vm.call('pinMode',[a,1])
   // Une carte AVR envoie tout de suite des impulsions. ESP32Servo attend le premier write().
   if(avr)pulse(s.us);else quiet()
   return avr?0:1
  }
  // Sous 500 (544 sur AVR), la valeur est un angle. Au-delà, une durée en microsecondes.
  case 'write':if(on||avr)pulse(a<(avr?servoLow:500)?servoMap(Math.max(0,Math.min(180,a)),0,180,s.min,s.max):a);return 0
  case 'writeMicroseconds':if(on||avr)pulse(a);return 0
  case 'readMicroseconds':return on||avr?real():0
  case 'read':return servoMap(on||avr?real()+(avr?1:0):0,s.min,s.max,0,180)
  case 'attached':return +on
  case 'detach':if(on){quiet();s.pin=-1}return 0
 }
 if(!avr)switch(op){
  case 'setPeriodHertz':
   if(on)throw Error('setPeriodHertz() se place avant attach().')
   if(!(a>=1&&a<=400))throw Error('setPeriodHertz() attend une fréquence, 50 pour un servo courant.')
   s.hz=a;return 0
  case 'setTimerWidth':s.bits=Math.max(10,Math.min(20,a));return 0
  case 'readTimerWidth':return s.bits
  case 'writeTicks':if(on)pulse(toUs(a));return 0
  case 'readTicks':return s.ticks
  case 'release':if(on)quiet();return 0
 }
 throw Error('Servo n’a pas de fonction '+op+'()'+(avr?' sur cette carte.':' dans le studio.'))
}
