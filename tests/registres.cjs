// Exécuter avec node tests/registres.cjs. Registres des cartes AVR : ports, interruptions, compteurs, ADC, chien de garde, veille, LowPower.
// tests/registres-uno/ : registres.ino et sa compilation par avr-g++, sans code Arduino (outils/registres-cas.py). Ne pas modifier le .hex.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.unshift('avr');files.push('library-index','libraries')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const read=ext=>readFileSync(join(__dirname,'registres-uno','registres.'+ext),'utf8')
const store=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0})
function checks(){
 const same=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b)
 const advance=ms=>{const end=vm.now+ms;let n=0;while(vm.now<end-1e-9&&++n<4000)runTo(Math.min(end,vm.now+50),false)}
 const lines=()=>vm.log.map(e=>e.text).join('').trim().split(/\r?\n/),tips=()=>JSON.stringify([...vm.tips||[]])
 // Une carte, et un bouton entre une broche et la masse.
 const board=(text,{type='uno',ms=100,pin,hex=null}={})=>{
  const at=n=>'A:'+pins[type].find(p=>p.num===n).id,gnd='A:'+pins[type].find(p=>p.net==='GND').id
  firmware7=hex?{text:hex,id:'A'}:null
  parts=[{id:'A',type,x:0,y:0,rot:0,active:true},{id:'B',type:'button',x:300,y:0,rot:0}];wires=pin==null?[]:[['B:1',at(pin),2,[]],['B:2',gnd,1,[]]]
  lab={};files={'sketch.ino':text};activeFile='sketch.ino';code.value=text;vm=null;pressed=new Set();prepareRun();advance(ms);firmware7=null;return lines()
 }
 const press=ms=>{pressed.add('B');advance(ms);pressed.delete('B')}
 const heads='#include <avr/sleep.h>\n#include <avr/wdt.h>\n#include <avr/interrupt.h>\n',sketch=(top,body,loop='')=>heads+top+'\nvoid setup(){Serial.begin(9600);'+body+'}\nvoid loop(){'+loop+'}'

 // ── Le même programme, compilé pour la puce puis lu comme croquis ──
 // PORTD 0xA2 ; PINx inverse deux bits ; 5 fronts ; 6 changements ; 100 tops ; 24 débordements de 4,096 ms ; 1,1 V sur 5 V = 225 ;
 // power-down : un réveil, compteur arrêté ; idle : 3906 pas en 250 ms.
 const known=['162','50','5','6','100','24','1','225','1','1','1','9999']
 same(board(ino,{ms:1700}),known);assert.equal(vm.registers,undefined)
 same(board(ino,{ms:1700,hex}),known);assert.ok(vm.registers,'le binaire a tourné')
 console.log('Croquis et binaire : 12 valeurs identiques')

 // ── Ports ──
 same(board(sketch('','DDRB|=(1<<DDB5);PORTB|=_BV(PORTB5);Serial.println(digitalRead(13));PINB=_BV(PB5);Serial.println(digitalRead(13));pinMode(8,INPUT_PULLUP);Serial.println(PORTB&1);Serial.println(DDRB);volatile uint8_t*o=portOutputRegister(digitalPinToPort(13));*o|=digitalPinToBitMask(13);Serial.println(PORTB,BIN);')),['1','0','1','32','100001'])
 same(board(sketch('','DDRB=_BV(PB7);PORTB=_BV(PB7);Serial.println(digitalRead(13));DDRE=_BV(PE4);PORTE=_BV(PE4);Serial.println(digitalRead(2));'),{type:'mega'}),['1','1'])

 // ── Interruptions de broche ──
 const count='volatile int n=0;'
 board(sketch(count+'ISR(PCINT2_vect){n++;}','pinMode(5,INPUT_PULLUP);PCICR|=_BV(PCIE2);PCMSK2|=_BV(PCINT21);'),{pin:5});press(50);assert.equal(vm.vars.n,1);advance(50);assert.equal(vm.vars.n,2)
 // attachInterrupt() attend un numéro d'interruption : 0 désigne la broche 2 sur Uno, et la broche 4 n'en a pas.
 board(sketch(count+'void f(){n++;}','pinMode(2,INPUT_PULLUP);Serial.println(digitalPinToInterrupt(3));Serial.println(digitalPinToInterrupt(4));attachInterrupt(0,f,FALLING);'),{pin:2});same(lines(),['1','-1']);press(50);advance(50);assert.equal(vm.vars.n,1)
 board(sketch('void f(){}','attachInterrupt(digitalPinToInterrupt(4),f,CHANGE);'));assert.match(tips(),/seules les broches 2, 3/)
 same(board(sketch('','for(int p:{2,3,18,19,20,21,4})Serial.println(digitalPinToInterrupt(p));'),{type:'mega'}),['0','1','5','4','3','2','-1'])

 // ── Compteurs ──
 same(board(sketch('volatile bool top=false;ISR(TIMER1_COMPA_vect){top=true;}','noInterrupts();TCCR1A=0;TCCR1B=0;TCNT1=0;OCR1A=15624;TCCR1B|=_BV(WGM12)|_BV(CS12)|_BV(CS10);TIMSK1|=_BV(OCIE1A);interrupts();','if(top){top=false;Serial.println(millis());}'),{ms:3100}),['1000','2000','3000'])
 same(board(sketch(count+'ISR(TIMER4_COMPA_vect){n++;}','TCCR4A=0;TCCR4B=_BV(WGM42)|_BV(CS41)|_BV(CS40);OCR4A=249;TIMSK4=_BV(OCIE4A);delay(100);Serial.println(n);'),{type:'mega',ms:200}),['100'])
 // Broche 9 pilotée par le compteur 1 : 50 Hz, 1,5 ms. Puis elle reprend la valeur de PORTB.
 board(sketch('','DDRB|=_BV(PB1);TCCR1A=_BV(COM1A1)|_BV(WGM11);TCCR1B=_BV(WGM13)|_BV(WGM12)|_BV(CS11);ICR1=39999;OCR1A=2999;delay(50);TCCR1A=0;'),{ms:30})
 assert.equal(Math.round(io.pwm[9]*1e4),750);assert.equal(vm.pwmHz[9],50);advance(50);assert.equal(io.level[9],0)
 board(sketch('ISR(TIMER2_OVF_vect){}','TCCR0B=1;'));assert.match(tips(),/compteur 0 sert à millis/)

 // ── ADC éteint, interruptions coupées ──
 board(sketch('','ADCSRA=0;Serial.println(analogRead(A0));'));assert.match(tips(),/ADC est éteint/)
 same(board(sketch('','cli();delay(10);Serial.println("jamais");'),{ms:300}),['']);assert.match(tips(),/interruptions sont coupées/)

 // ── Chien de garde ──
 same(board(sketch('','Serial.println("d");wdt_enable(WDTO_2S);'),{ms:2100}),['d','Redémarrage · chien de garde','d'])
 board(sketch('','WDTCSR=_BV(WDIE)|7;WDTCSR=3;'));assert.match(tips(),/WDCE/)

 // ── Veille ──
 // Power-down : 8 s de sommeil, et millis() n'avance pas.
 const nap='ADCSRA=0;WDTCSR=bit(WDCE)|bit(WDE);WDTCSR=bit(WDIE)|bit(WDP3)|bit(WDP0);wdt_reset();set_sleep_mode(SLEEP_MODE_PWR_DOWN);sleep_enable();sleep_cpu();sleep_disable();'
 board(sketch('ISR(WDT_vect){wdt_disable();}','','Serial.println(millis());Serial.flush();'+nap),{ms:25000});assert.equal(lines().length,4);assert.ok(+lines()[3]<20,lines().join())
 board('#include <LowPower.h>\n'+sketch('','','Serial.println(millis());Serial.flush();delay(100);LowPower.powerDown(SLEEP_8S,ADC_OFF,BOD_OFF);'),{ms:25000});assert.equal(lines().length,4);assert.ok(+lines()[3]>300&&+lines()[3]<330,lines().join());assert.equal(vm.regs.reg.ADCSRA&128,0)
 // Un bouton réveille : LOW partout, un front seulement sur INT0 à INT3.
 const sleepOn=(pin,mode)=>sketch('void f(){}','pinMode('+pin+',INPUT_PULLUP);attachInterrupt(digitalPinToInterrupt('+pin+'),f,'+mode+');ADCSRA=0;set_sleep_mode(SLEEP_MODE_PWR_DOWN);sleep_mode();detachInterrupt(digitalPinToInterrupt('+pin+'));Serial.println("reveil");')
 for(const [type,pin,mode,up] of [['uno',2,'LOW',1],['uno',3,'FALLING',1],['mega',2,'LOW',1],['mega',2,'FALLING',0],['mega',18,'FALLING',1]]){same(board(sleepOn(pin,mode),{type,pin,ms:2000}),['']);press(100);advance(100);assert.equal(lines()[0],up?'reveil':'',type+' '+pin+' '+mode);if(!up)assert.match(tips(),/que par un niveau LOW/)}
 // Idle : le compteur de millis() réveille la puce à chaque milliseconde.
 same(board(sketch('','set_sleep_mode(SLEEP_MODE_IDLE);','static unsigned long t=0;if(millis()-t>=1000){t+=1000;Serial.println(t);}sleep_mode();'),{ms:2100}),['1000','2000'])
 board(sketch('','ADCSRA=0;set_sleep_mode(SLEEP_MODE_PWR_DOWN);cli();sleep_enable();sleep_cpu();'));assert.match(tips(),/interruptions coupées/)

 // ── Messages ──
 const refuse=(text,want,o)=>assert.throws(()=>board(text,o),want)
 refuse(sketch('ISR(TIMER1_COMPA){}',''),/Écris TIMER1_COMPA_vect/);refuse(sketch('ISR(TIMER5_OVF_vect){}',''),/n’existe pas sur l’ATmega328P/);refuse(sketch('ISR(TIMER0_OVF_vect){}',''),/cœur Arduino/)
 refuse(sketch('','UDR0=5;'),/n’est pas imité/);refuse(sketch('','TCCR3B=5;'),/n’existe pas/);refuse('void setup(){PORTB=5;}void loop(){}',/registre des cartes AVR/,{type:'esp'})
 refuse('void setup(){sleep_cpu();}void loop(){}',/cartes AVR/,{type:'esp'})
 board(sketch('','TCCR1B=_BV(WGM12)|_BV(CS12);OCR1A=99;TIMSK1=_BV(OCIE1A);Serial.println("d");'),{ms:20});assert.match(lines()[1],/sans fonction ISR/)
 // Un nom de registre reste libre pour un programme qui ne s'en sert pas.
 same(board('int PB5=3;int ADC=7;void setup(){Serial.begin(9600);Serial.println(PB5+ADC);}void loop(){}'),['10'])
 console.log('Registres AVR : ports, interruptions, compteurs, ADC, chien de garde, veille et messages OK')
}
runInNewContext(source+`
;var code={value:''},vm,io,lastSample,lastLog,samples,lastPress,pressed=new Set(),toast=()=>{},testButton=()=>null
;(${checks.toString()})()`,{assert,console,ino:read('ino'),hex:read('hex'),structuredClone,TextEncoder,TextDecoder,localStorage:store(),sessionStorage:store()})
