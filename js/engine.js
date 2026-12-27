// Interpréteur limité au langage du montage, sans évaluation de JavaScript.
function compile(source){
 // Les attributs des fonctions d'interruption (IRAM_ATTR…) et volatile ne changent rien ici.
 const cleaned=source.replace(/\b(?:IRAM_ATTR|ARDUINO_ISR_ATTR|ICACHE_RAM_ATTR)\b/g,'').replace(/\bvolatile\s+/g,'').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' '))
 const matches=Array.from(cleaned.matchAll(/"(?:[^"\\]|\\.)*"|[a-zA-Z_]\w*(?:\.\w+)?|0[xX][a-fA-F0-9]+|0[bB][01]+|\d+(?:\.\d+)?|<<|>>|==|!=|>=|<=|&&|\|\||\S/g))
 const tokens=matches.map(m=>m[0])
 const breaks=[]
 for(let j=0;j<cleaned.length;j++)if(cleaned[j]==='\n')breaks.push(j)
 let current=0
 const rows=matches.map(m=>{
 while(current<breaks.length&&breaks[current]<m.index)current++
 return current+1
 })
 const lineAt=()=>rows[i]??breaks.length+1
 let i=0
 const peek=()=>tokens[i]
 const funcs=new Map()
 function take(want){
 const line=lineAt()
 const t=tokens[i++]
 if(want===';'&&t!==want){
 throw Object.assign(Error('Ajoute un point-virgule en fin de ligne.'),{line:rows[i-2]||line})
 }
 if(!t||want&&want!==t)throw Object.assign(Error('Vérifie « '+(t||'fin')+' ». Il manque '+(want||'une expression')+'.'),{line})
 return t
 }
 const prec={'||':1,'&&':2,'|':3,'^':4,'&':5,'==':6,'!=':6,'<':7,'>':7,'>=':7,'<=':7,'<<':8,'>>':8,'+':9,'-':9,'*':10,'/':10,'%':10}
 function expr(min=1){
 const t=take()
 let a
 if(t==='('){a=expr();take(')')}
 else if(['!','-','~'].includes(t))a={op:t==='-'?'negative':t,a:expr(11)}
 else if(t==='&'&&/^[A-Za-z_]\w*$/.test(peek()))a={t:take()}
 else if(t==='['||t==='{'){
 const end=t==='['?']':'}',items=[]
 while(peek()!==end){items.push(expr());if(peek()!==',')break;take()}
 take(end);a={items}
 }else if(peek()==='['){take();a={t,index:expr()};take(']')}
 else if(peek()==='('){
 take()
 const args=[]
 if(peek()!==')')while(true){args.push(expr());if(peek()!==',')break;take()}
 take(')')
 a={call:t,args}
 }else a={t}
 while(Object.hasOwn(prec,peek())&&prec[peek()]>=min){
 const op=take()
 a={op,a,b:expr(prec[op]+1)}
 }
 if(min===1&&peek()==='?'){
 take();const yes=expr();take(':');a={test:a,yes,no:expr()}
 }
 return a
 }
 function statement(out){
 if(peek()==='{'){
 take()
 while(peek()!=='}')statement(out)
 take()
 }else if(peek()==='for'||peek()==='while'){
 const loopType=take();take('(')
 if(loopType==='for')statement(out)
 const start=out.length,cond={line:lineAt(),test:expr()}
 out.push(cond)
 let inc
 if(loopType==='for'){
 take(';');const name=take(),sym=take()
 if(sym==='=')inc={name,expr:expr()}
 else{take(sym);inc={name,expr:{op:sym,a:{t:name},b:{t:'1'}}}}
 }
 take(')');statement(out)
 if(inc)out.push(inc)
 out.push({jump:start})
 cond.jump=out.length
 }else if(peek()==='return'){
 take();out.push({result:expr()});take(';')
 }else if(peek()==='if'){
 take();take('(')
 let cond={line:lineAt(),test:expr()};take(')');out.push(cond)
 statement(out)
 if(peek()==='else'){
 take()
 let jump={}
 out.push(jump)
 cond.jump=out.length
 statement(out)
 jump.jump=out.length
 }else cond.jump=out.length
 }else{
 while(['File','const','static','unsigned','int','bool','long','float','double','byte','String','char','size_t','uint8_t','int8_t','uint16_t','int16_t','uint32_t','int32_t','uint64_t','int64_t','hw_timer_t'].includes(peek()))take()
 if(peek()==='*')take()
 const line={line:lineAt()}
 if(tokens[i+1]==='['){
 line.name=take();take('[')
 if(peek()!==']')line.index=expr()
 take(']');take('=')
 line.expr=expr();take(';')
 if(line.expr.items)delete line.index
 out.push(line);return
 }
 if(['+','-'].includes(tokens[i+1])&&tokens[i+1]===tokens[i+2]){
 const name=take(),op=take();take(op);take(';')
 out.push({line:line.line,name,expr:{op,a:{t:name},b:{t:'1'}}});return
 }
 if(tokens[i+1]===';'&&/^\w+$/.test(peek())){line.name=take();take(';');line.expr={t:'0'};out.push(line);return}
 if(tokens[i+1]==='='){line.name=take();take()}
 line.expr=expr()
 take(';')
 out.push(line)
 }
 }
 let out=[],loop,setup=false
 while(peek()){
 if(['void','int','bool','long','float'].includes(peek())&&tokens[i+2]==='('){
 take()
 const name=take()
 if(name==='loop')loop=out.length
 else if(name==='setup')setup=true
 else{
 const args=[],body=[]
 take('(')
 while(peek()!==')'){
 if(['int','bool','long','float','byte'].includes(peek()))take()
 args.push(take());if(peek()!==',')break;take(',')
 }
 take(')');statement(body);funcs.set(name,{args,body});continue
 }
 take('(');take(')');statement(out)
 }else statement(out)
 }
 if(!setup||loop===undefined||loop===out.length)throw Error('Ajoute setup() et une boucle loop() non vide.')
 return {out,loop,funcs}
}
function machine(source,io){
 // Un programme Python (micropython.js) arrive sous forme de fonction : elle reçoit la machine et rend son pas.
 // Croquis Arduino : l'interpréteur C++ (cpp.js) prend le relais, sauf pour la traduction Python de secours.
 const spi=typeof source==='string'&&/SPI\.transfer\s*\(/.test(source)
 // Après un redémarrage, le programme déjà préparé garde le texte du croquis.
 const text=typeof source==='string'?source:source?.sketch,sketch=typeof text==='string'
 if(typeof source==='string'&&typeof cppProgram==='function'&&!(typeof isPy==='function'&&isPy()&&!io.vcc)){source=cppProgram(source);if(typeof source==='function')source.sketch=text}
 const python=typeof source==='function'
 const {out,loop,funcs}=python?{out:[],loop:0,funcs:source.funcs||new Map()}:compile(source)
 if(!python&&typeof isPy==='function'&&isPy()&&typeof pythonRows!=='undefined'&&!io.vcc)for(const item of out)if(item.line)item.line=pythonRows[item.line-1]??item.line
 const vcc=io.vcc||logicVoltage(),settings=io.config||{}
 const vars=Object.assign(Object.create(null),{FALLING:2,RISING:3,CHANGE:1,LOW:0,HIGH:1,NULL:0,nullptr:0,...(typeof oledConstants==='undefined'?{}:oledConstants),...(typeof boardNames9==='undefined'||typeof controller!=='function'?{}:boardNames9[controller()?.type]||{}),LSBFIRST:0,MSBFIRST:1,true:1,false:0,OUTPUT:1,INPUT:0,INPUT_PULLUP:2,INPUT_PULLDOWN:3})
 // Une carte secondaire garde son propre brochage.
 const model=(io.owner&&typeof part==='function'?part(io.owner)?.type:null)??(typeof controller==='function'?controller()?.type:'')
 vars.LED_BUILTIN=(typeof builtinLed==='undefined'?null:builtinLed[model])??13
 const rgbPin=typeof rgbPins==='undefined'?null:rgbPins[model]
 if(rgbPin!=null)Object.assign(vars,{RGB_BUILTIN:vars.LED_BUILTIN,RGB_BRIGHTNESS:64})
 if(typeof bootPins!=='undefined'&&bootPins[model]!=null)vars.BOOT_PIN=bootPins[model]
 const names=typeof analogNames==='undefined'?null:analogNames[model]
 if(names)names.forEach((n,i)=>vars['A'+i]=n)
 else for(let i=0;i<(model==='mega'?16:8);i++)vars['A'+i]=(model==='mega'?54:model==='stm64'?16:14)+i
 if(typeof pins!=='undefined')for(const pin of pins[model]||[])if(pin.num!=null){
 vars['D'+pin.num]=pin.num
 }
 if(typeof pins!=='undefined')for(const pin of pins[model]||[])if(pin.alias){vars[pin.alias]=pin.num
 }
 Object.assign(vars,typeof ledcConstants==='undefined'?{}:ledcConstants,typeof netConstants==='undefined'?{}:netConstants,{ADC_0db:0,ADC_2_5db:1,ADC_6db:2,ADC_11db:3},typeof fileConstants==='function'?{...spiNames(model),...fileConstants(model)}:{},typeof touchConstants==='function'?touchConstants(model):{},typeof sleepConstants==='function'?sleepConstants(model):{},sketch&&typeof kitConstants==='function'?kitConstants(text):{})
 const vm={vars,port:io,model,now:0,wake:0,pc:0,log:[],baud:9600,rx:''}
 vm.knows=name=>funcs.has(name);vm.peek=read
 // Ce que la carte sait de son démarrage : cause, mémoire RTC gardée, broches maintenues. Rien au premier allumage.
 vm.boot=io.boot||null;io.boot=null
 if(vm.boot?.held?.size){vm.nap=sleepNew();vm.nap.holds=new Set(vm.boot.held);vm.nap.kept=new Set(vm.boot.held);vm.nap.holdAll=vm.boot.holdAll}
 // Raspberry Pi 5 : les broches passent par le contrôleur RP1 (rp1.js).
 if(typeof rp1Has==='function'&&rp1Has(model))vm.rp1=rp1New()
 // Autres cartes Linux : chaque broche choisit une fonction (pinmux.js).
 if(typeof muxHas==='function'&&muxHas(model))vm.mux=muxNew(model)
 if(sketch&&typeof avrInstall==='function')avrInstall(vm,text)
 const interrupts=new Map(),digitalState=new Map(),avr=typeof avrChip==='function'&&typeof serialAvr==='function'&&serialAvr(model)
 // Minuteries matérielles ESP32 (API 3.x et 2.x). Chaque alarme lance sa fonction à l'heure prévue.
 const timers=[]
 // Résolution par défaut de l'ADC : 13 bits sur ESP32-S2, 12 sur les autres ESP32, 10 sur 5 V.
 const adcDefault=(typeof adcBits==='undefined'?0:adcBits[model])||(vcc===5?10:12)
 vm.stats=new Map()
 // Appels et attentes, dans l'ordre (point 67). « up » : l'appel qui contient celui-ci. Un appel instantané n'est que compté.
 vm.calls=[]
 let inside=null
 const keepCall=c=>{vm.calls.push(c);if(vm.calls.length>6000)vm.calls.splice(0,1500);return c}
 vm.enter=(name,line,kind='fn')=>{
 if(name!=='setup'&&name!=='loop'){const st=vm.stats.get(name)||{calls:0,ms:0,max:0};vm.stats.set(name,st);st.calls++}
 return inside=keepCall({name,kind,line,from:Math.max(vm.now,vm.wake),to:null,depth:inside?inside.depth+1:0,up:inside,at:vm.line})
 }
 vm.inside=()=>inside
 vm.leave=c=>{
 c.fr=c.sc=null
 c.to=Math.max(vm.now,vm.wake);inside=c.up
 const st=vm.stats.get(c.name),ms=c.to-c.from
 if(st){st.ms+=ms;st.max=Math.max(st.max||0,ms)}
 if(!ms&&vm.calls.at(-1)===c)vm.calls.pop()
 }
 vm.waited=(name,from,line=vm.line)=>{if(typeof powerRest==='function')powerRest(vm,name,vm.wake-from);if(vm.wake>from)keepCall({name,kind:'wait',line,from,to:vm.wake,depth:inside?inside.depth+1:0,up:inside})}
 const analyzers=typeof parts==='undefined'||!io.root?[]:parts.filter(p=>p.type==='probe8')
 function capture8(pin,value){
 if(!analyzers.length)return
 vm.channels??=new Map()
 for(const p of analyzers){
  const trace=vm.channels.get(p.id)||{values:[],events:[]}
  for(let n=0;n<8;n++){
   if(signalPin(p,'D'+n,io)!==pin||trace.values[n]===value)continue
   trace.values[n]=value
   trace.events.push([vm.now,n,value])
   if(trace.events.length>8192)trace.events.splice(0,1024)
  }
  vm.channels.set(p.id,trace)
 }
 }
 function read(pin){
 // Dans les diagrammes Wokwi, COM est une sortie analogique. Sur Uno, une entrée numérique avec rappel lit LOW, même lorsque la mesure ADC est à pleine échelle.
 if(settings.origin&&model==='uno'&&io.modes[pin]===2&&io.analogCom?.has(pin))return 0
 const voltage=io.read(pin)
 // Point 40 : avec les seuils de la fiche technique, la zone indéterminée garde l'état précédent.
 const family=settings.datasheet&&typeof logicFamily==='function'?logicFamily(model):''
 let level
 if(family){
 const r=logicRead(voltage,family)
 level=r??(digitalState.get(pin)||0)
 if(r===null)vm.fuzzy={pin,voltage,at:vm.now}
 }else level=+(voltage>vcc*(settings.schmitt?(digitalState.get(pin) ? .32 : .68):.5))
 digitalState.set(pin,level)
 if(io.trace)traceRead(io.trace,pin,vm.now,level)
 return level
 }
 function fireTimers(until){
 for(let guard=0;guard<10000;guard++){
 let due=null
 for(const tm of timers)if(tm.enabled&&tm.handler&&tm.next!=null&&tm.next<=until&&(!due||tm.next<due.next))due=tm
 if(!due)return
 const wake=vm.wake
 vm.now=Math.max(vm.now,due.next);vm.wake=vm.now;quota=0
 due.fired++
 if(due.auto&&(!due.limit||due.fired<due.limit))due.next+=due.period;else due.next=null
 if(typeof due.handler==='function')due.handler();else runFunction(funcs.get(due.handler),[],due.handler)
 vm.wake=Math.max(wake,vm.wake)
 }
 throw Error('Alarme de minuterie trop rapprochée. Allonge sa période.')
 }
 // Minuterie d'un programme Python : une fonction à la place d'un nom.
 vm.addTimer=(period,auto,handler,first=period)=>{
 const tm={freq:1000,start:vm.now,enabled:true,next:Math.max(vm.now,vm.wake)+first,period,auto,limit:0,fired:0,handler}
 timers.push(tm);return {stop(){tm.next=null;const i=timers.indexOf(tm);if(i>=0)timers.splice(i,1)},due:()=>tm.next,shift:ms=>{if(tm.next!=null)tm.next+=ms}}
 }
 function timerOf(h){
 const tm=timers[h-1]
 if(!tm)throw Error('Minuterie inconnue : appelle d’abord timerBegin().')
 return tm
 }
 function poll(){
 if(vm.regs)avrPoll(vm)
 if(!interrupts.size||vm.irqOff||vm.restart)return
 // Plusieurs entrées changent au même instant : le plus petit numéro de broche passe d'abord, comme sur la puce.
 for(const [pin,irq] of interrupts.size>1?[...interrupts].sort((x,y)=>x[0]-y[0]):interrupts){
 if(interrupts.get(pin)!==irq)continue
 const level=read(pin)
 // LOW sur AVR : l'interruption revient tant que la broche reste à 0.
 if(irq.mode===0&&avr?level:level===irq.last)continue
 irq.last=level
 if(vm.rp1&&pin<28?!rp1Edge(vm.rp1,pin,level,vm.now):irq.mode!==1&&irq.mode!==(level?3:2)&&!(avr&&irq.mode===0))continue
 const wake=vm.wake
 vm.wake=vm.now;quota=0
 if(irq.handler)irq.handler();else runFunction(funcs.get(irq.name),[],irq.name)
 if(vm.wake-vm.now>1)vm.log.push({t:vm.now,text:'Interruption longue '+irq.name+' · '+(vm.wake-vm.now)+' ms\n'})
 vm.wake=Math.max(wake,vm.wake)
 }
 }
 vm.watched=()=>interrupts
 // Événements du réseau (connexion, coupure, message direct) : chacun lance sa fonction, à son heure.
 function fireNet(until){
 for(const e of netEvents(vm,until)){
 if(!e.run&&!funcs.has(e.name))continue
 const wake=vm.wake
 vm.now=Math.max(vm.now,Math.min(e.t,until));vm.wake=vm.now;quota=0
 vm.inEvent=!!e.ble
 try{if(e.run)e.run();else runFunction(funcs.get(e.name),e.args,e.name)}finally{vm.inEvent=false}
 vm.wake=Math.max(wake,vm.wake)
 }
 }
 // Appel d'une fonction du programme depuis une bibliothèque. cpp.js le remplace par un vrai déroulement pas à pas.
 vm.flow=function*(name,values){return runFunction(funcs.get(name),values,name)}
 let depth=0,quota=0,seed=1
 function assign(op,value){
 if(!op.name)return
 if(op.index){
 const idx=evaluate(op.index)
 if(!Array.isArray(vars[op.name])||!Number.isInteger(idx)||idx<0||idx>4095)throw Error('Indice de tableau invalide.')
 vars[op.name][idx]=value
 }else vars[op.name]=value
 }
 function runFunction(fun,values,name){
 if(fun?.run)return fun.run(values)
 const mark=vm.enter(name)
 if(++depth>24)throw Error('Trop d’appels imbriqués.')
 const old=fun.args.map(k=>vars[k])
 fun.args.forEach((k,i)=>vars[k]=values[i])
 let pc=0
 try{
 while(pc<fun.body.length){
 if(++quota>4096)throw Error('Boucle trop longue dans une fonction.')
 const line=fun.body[pc++]
 if(line.result)return evaluate(line.result)
 if(line.jump!==undefined){if(!line.test||!evaluate(line.test))pc=line.jump}
 else assign(line,evaluate(line.expr))
 }
 }finally{vm.leave(mark);depth--;fun.args.forEach((k,i)=>{if(old[i]===undefined)delete vars[k];else vars[k]=old[i]})}
 }
 function evaluate(node){
 if(node.yes)return evaluate(node.test)?evaluate(node.yes):evaluate(node.no)
 if(node.items)return node.items.map(evaluate)
 if(node.index){
 const index=evaluate(node.index)
 if(!Array.isArray(vars[node.t])||!Number.isInteger(index)||index<0||index>=vars[node.t].length)throw Error('Élément du tableau introuvable.')
 return vars[node.t][index]
 }
 const {t,call,op}=node
 if(t!==undefined){
 if(t[0]==='"')return JSON.parse(t)
 if(!isNaN(+t))return +t
 if(t in vars)return vars[t]
 if(funcs.has(t))return t
 throw Error('Déclare la variable '+t+' avant son utilisation.')
 }
 if(call){
 const args=node.args.map(evaluate)
 if(funcs.has(call))return runFunction(funcs.get(call),args,call)
 return vm.call(call,args)
 }
 const a=evaluate(node.a)
 if(op==='&&'&&!a)return 0
 if(op==='||'&&a)return 1
 const b=node.b&&evaluate(node.b)
 switch(op){
 case 'negative':return -a
 case '~':return ~a
 case '<<':return a<<b
 case '>>':return a>>b
 case '&':return a&b
 case '|':return a|b
 case '^':return a^b
 case '!':return +!a
 case '+':{const v=a+b;if(typeof v==='string'&&v.length>16384)throw Error('Texte trop long.');return v}
 case '-':return a-b
 case '*':return a*b
 case '/':return (!(typeof isPy==='function'&&isPy())&&Number.isInteger(a)&&Number.isInteger(b)&&b&&!node.a.t?.includes('.')&&!node.b.t?.includes('.'))?Math.trunc(a/b):a/b
 case '%':return a%b
 case '==':return +(a===b)
 case '!=':return +(a!==b)
 case '<':return +(a<b)
 case '>':return +(a>b)
 case '<=':return +(a<=b)
 case '>=':return +(a>=b)
 case '&&':return +(a&&b)
 case '||':return +(a||b)
 }
 }
 // LED RVB soudée sur la carte, et réglage d'atténuation de l'entrée analogique (0 à 3, 12 dB par défaut).
 const boardLight=(r,g,b)=>{vm.onboard=[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(+v||0))));vm.version=(vm.version||0)+1}
 const attenuation=pin=>Math.max(0,Math.min(3,vm.pinAtt?.[pin]??vm.att??3))
 // Octets qui sortent sur un bus : dessinés sur ses broches, et comptés dans le temps du programme si l'option est active.
 const slow=ms=>{if(settings.busTime&&ms>0)vm.wake=Math.max(vm.wake,vm.now)+ms}
 function sendSerial(bytes){
 if(typeof busTime==='undefined'||!(vm.baud>0)||!bytes.length)return
 const format=vm.format||serialFormat8
 if(io.trace)traceUART(io.trace,Math.max(vm.now,vm.wake),serialKey(model),bytes,vm.baud,format)
 if(vm.serialMain)serialMainSend(vm,bytes)
 if(!settings.busTime)return
 // La carte garde 64 octets (Uno) ou 128 (ESP32) en attente. Au-delà, Serial.print() bloque.
 vm.txFree=Math.max(vm.txFree||0,vm.now)+busTime.uart(bytes.length,vm.baud,format)
 slow(vm.txFree-busTime.uart(vcc===5?64:128,vm.baud,format)-Math.max(vm.wake,vm.now))
 }
 vm.sendSerial=sendSerial
 // Avant tout changement de PWM ou de note, l'onde en cours est dessinée jusqu'à cet instant.
 const waves=(t=vm.now)=>{if(io.trace)traceWaves(io.trace,io,vm,Math.max(t,io.trace.last))}
 vm.slow=slow
 function sendI2C(frame){
 if(vm.rp1)rp1Frame(vm,frame)
 else if(vm.mux)muxFrame(vm,frame)
 if(!vm.wire||typeof busTime==='undefined')return
 const hz=frame.hz||vm.wireHz||(typeof isPy==='function'&&isPy()?400000:100000)
 if(io.trace)traceI2C(io.trace,Math.max(vm.now,vm.wake),{sda:vm.wire[0],scl:vm.wire[1],...frame,hz})
 slow(busTime.i2c(frame.found?frame.bytes.length:0,hz))
 }
 vm.sendFrame=sendI2C
 // Fonctions de la carte, partagées par le C++ et le Python.
 function builtin(call,args){
 const [a,b,c]=args
 // Le C++ appelle le réseau par netCall() ; ici passent la traduction de secours et les puces.
 if(call.startsWith('WiFi.')&&typeof netNow==='function')return netNow(vm,call,args)
 if(call.startsWith('SD.')||call.includes('.')&&vm.handles?.has(vars[call.split('.')[0]]))return cardAction8(vm,call,vars,args)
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
 case 'randomSeed':if(a)seed=Number(a)>>>0;return 0
 case 'random':{
 const lo=b==null?0:a,hi=b==null?a:b
 if(['uno','nano','mega','tiny'].includes(model)){
 seed=(16807*(seed||123459876))%2147483647
 return hi>lo?lo+seed%(hi-lo):lo
 }
 seed=(Math.imul(seed,1664525)+1013904223)>>>0
 return hi>lo?lo+Math.floor(seed/4294967296*(hi-lo)):lo
 }
 case 'Wire.begin':if(a==null&&vm.wirePick?.every(v=>v!=null)&&vm.wirePick.length===2){vm.wire=vm.wirePick.slice();return 0}
 vm.wire=a==null?(typeof wirePins==='undefined'?(model==='mega'?[20,21]:['uno','nano'].includes(model)?[18,19]:[21,22]):wirePins[model]||null):[a,b];return 0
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
 const own=(typeof spiPins==='undefined'?null:spiPins[model])||[23,18,19]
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
 const response=typeof spiByte8==='function'?spiByte8(vm,a&255):0
 const custom=typeof chipSpi==='function'&&chipRuns.size?chipSpi(vm,a&255):null
 if(typeof busTime!=='undefined'){
 const hz=vm.spiHz||(vcc===5?4e6:1e6)
 if(io.trace)traceSPI(io.trace,vm.now,{mosi,sck,miso:vm.miso,out:a&255,back:custom??response,hz})
 slow(busTime.spi(1,hz))
 }
 if(custom!=null)return custom
 if(vm.spiFast){io.level[mosi]=a&1?vcc:0;io.level[sck]=0;return response}
 for(let bit=7;bit>=0;bit--){
 io.level[mosi]=a&(1<<bit)?vcc:0
 io.level[sck]=vcc;io.edges?.(vm.now);io.level[sck]=0;io.edges?.(vm.now)
 }
 return response
 }
 case 'bitRead':return a>>>b&1
 case 'highByte':return a>>>8&255
 case 'lowByte':return a&255
 case 'byte':case 'uint8_t':return a&255
 case 'int16_t':return a<<16>>16
 case 'digitalPinToInterrupt':return avr?avrIntOf(model,a):a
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
 case 'analogReadResolution':vm.adcBits=Math.max(1,Math.min(16,Math.round(+a)||12));return
 case 'analogSetAttenuation':vm.att=a;vm.pinAtt={};return
 case 'analogSetPinAttenuation':(vm.pinAtt??={})[a]=b;return
 case 'analogSetWidth':return
 case 'rgbLedWrite':case 'neopixelWrite':{
 const target=rgbPin!=null&&a===vars.RGB_BUILTIN?rgbPin:a
 if(target===rgbPin)boardLight(b,c,args[3])
 if(typeof flushPixels==='function'&&(target!==rgbPin||pixelWired(target,vm)))flushPixels(target,[[b,c,args[3]]],vm)
 return
 }
 case 'analogReadMilliVolts':{
 if(typeof adcTaken==='function'&&adcTaken(vm,a))return 0
 // Tension réelle de l'entrée, en millivolts, comme après l'étalonnage de l'ESP32.
 const mv=Math.max(0,Math.min(vcc,io.read(a)??0))*1000
 if(typeof realAdc==='function'&&realAdc(model,settings)){const u=+(a>10),k=attenuation(a);return Math.round(s3Millivolts(s3Raw(mv,u,k),u,k))}
 return Math.round(mv)
 }
 case 'attachInterrupt':
 if(!funcs.has(b)||![1,2,3,...avr?[0]:[]].includes(c))throw Error('Interruption invalide.')
 if(avr){const pin=avrIntPin(vm,a);if(pin==null)return;interrupts.set(pin,{name:b,last:read(pin),mode:c});return}
 interrupts.set(a,{name:b,last:read(a),mode:c});if(vm.rp1)rp1Watch(vm.rp1,a,c);return
 case 'detachInterrupt':if(avr){const c=avrChip(model);interrupts.delete(c.ints[c.calls[a]]);return}interrupts.delete(a);if(vm.rp1)rp1Watch(vm.rp1,a,0);return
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
 vm.wake=(depth?Math.max(vm.wake,vm.now):vm.now)+Math.max(0,Number(a)||0);return
 case 'Serial.available':return vm.rx.length;case 'Serial.read':{let c=vm.rx.charCodeAt(0);vm.rx=vm.rx.slice(1);return isNaN(c)?-1:c}case 'Serial.readString':{const text=vm.rx;vm.rx='';return text}
 case 'Serial.begin':
 vm.baud=a;vm.format=typeof serialFormat==='function'?serialFormat(b):null
 if(io.trace&&a>0)traceUART(io.trace,vm.now,serialKey(model),[],a)
 if(a>0&&typeof serialMain==='function')serialMain(vm)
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
 if(io.trace||settings.busTime||vm.serialMain)sendSerial(c==='octet'?[text.charCodeAt(0)&255]:typeof utf8==='function'?utf8(text+(line?'\r\n':'')):[])
 }
 if(vm.log.length>500)vm.log.shift()
 return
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
 if(typeof stepSignal==='function'&&io.voltage)for(const p of parts)if(p.type==='stepper'&&signalPin(p,'STEP',io)===a)stepSignal(p,io,vm.now,sketch&&!serialAvr(model),vm)
 return
 case 'analogWrite':if(typeof pwmPins!=='undefined'&&pwmPins[model]&&!pwmPins[model].has(a))throw Error('Cette broche n’a pas de sortie PWM. Sur un BeagleBone : P9_14, P9_16, P9_21, P9_22, P8_13 ou P8_19.')
 waves();io.pwm[a]=Math.max(0,Math.min(2**(vm.pwmBits||8)-1,b))/(2**(vm.pwmBits||8)-1);io.level[a]=io.pwm[a]*vcc;return
 case 'digitalRead':return read(a)
 case 'analogRead':{
 if(vm.regs&&(!(vm.regs.reg.ADCSRA&128)||vm.regs.cut)){sleepTip(vm,'analogRead() rend une ancienne valeur : l’ADC est éteint. Remets le bit ADEN de ADCSRA à 1'+(vm.regs.cut?', et appelle power_adc_enable()':'')+' avant de mesurer.');return vm.regs.adc.value}
 if(typeof noAnalog!=='undefined'&&noAnalog.has(model))throw Error('Cette carte n’a pas d’entrée analogique. Ajoute un convertisseur, par exemple un MCP3008 en SPI.')
 if(typeof adcTaken==='function'&&adcTaken(vm,a))return 0
 const inputs=typeof analogPins==='undefined'?null:analogPins[model],full=(typeof analogMax==='undefined'?0:analogMax[model])||0
 if(inputs&&!inputs.has(a))throw Error('Cette broche n’est pas une entrée analogique. '+(model.startsWith('s3')?'Sur un ESP32-S3, utilise les GPIO 1 à 20.':'Utilise AIN0 à AIN6 (P9_33 et P9_35 à P9_40), 1,8 V au plus.'))
 const channels=({uno:6,nano:8,mega:16})[model]
 const n=channels&&a>=0&&a<channels?vars['A'+a]:a
 if(typeof realAdc==='function'&&realAdc(model,settings)){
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
 const gate=typeof pinGate==='function'?pinGate(vm,call,args):null
 if(gate==='rien')return
 if(gate)[call,args]=gate
 const wake=vm.wake,from=Math.max(vm.now,wake),r=builtin(call,args)
 if(vm.rp1)rp1After(vm,call,args)
 else if(vm.mux)muxAfter(vm,call,args)
 if(vm.wake>wake)vm.waited(call,from)
 return r
 }
 vm.attach=(pin,mode,handler,name)=>{interrupts.set(pin,{handler,name,last:read(pin),mode});if(vm.rp1)rp1Watch(vm.rp1,pin,mode)}
 vm.detach=pin=>{interrupts.delete(pin);if(vm.rp1)rp1Watch(vm.rp1,pin,0)}
 const pythonStep=python?source(vm):null
 if(pythonStep&&typeof debugAttach==='function')debugAttach(vm,text)
 vm.step=()=>{
 vm.now=Math.max(vm.wake,vm.now)
 // Un condensateur se charge jusqu'à cet instant avec les sorties d'avant, puis l'instruction s'exécute.
 if(io.settle&&vm.now>=(vm.settled??-1)+.02){vm.settled=vm.now;io.settle(vm.now)}
 if(pythonStep){quota=0;return pythonStep()}
 let line=out[vm.pc++]
 quota=0;vm.line=line.line
 try{
 if(line.jump!==undefined){
 if(!line.test||!evaluate(line.test))vm.pc=line.jump
 }else{
 let value=evaluate(line.expr)
 assign(line,value)
 }
 }catch(e){e.line=line.line;throw e}
 if(vm.pc>=out.length){vm.pc=loop;vm.wake=Math.max(vm.wake,vm.now+1)}
 }
 // Redémarrage : broches relâchées, programme repris du début, heure et journal conservés.
 function reboot(at=vm.now,why='bouton de la carte'){
 if(io.lan){powerOff(io.lan,netOwner(vm),at);const air=io.lan.air?.nodes.get(netOwner(vm));if(air)air.asleep=false}
 const next=vm.nextBoot||{reason:why==='bouton de la carte'?1:why==='chien de garde'?6:3,soft:why==='machine.soft_reset()'}
 for(const obj of [io.level,io.pwm,io.modes])for(const k in obj)if(!next.held?.has(+k))delete obj[k]
 if(next.reason!==1)next.rtc=Object.fromEntries((vm.rtcVars||[]).filter(r=>next.reason===8||r.kind==='noinit').map(r=>[r.key,r.get()]).filter(([,v])=>v!==undefined))
 io.boot=next
 const fresh=machine(source,io)
 fresh.now=at;fresh.wake=fresh.born=at+(next.reason===8?sleepBoot:0);fresh.rx=''
 // L'horloge et la mémoire RTC tiennent tant que la carte reste alimentée et que le bouton n'est pas touché.
 if(next.reason!==1){if(vm.clock)fresh.clock=vm.clock;if(vm.pyRtc)fresh.pyRtc=vm.pyRtc}
 if(vm.naps)fresh.naps=vm.naps
 if(typeof powerMark==='function'){powerMark(vm,at,next.reason===8&&!vm.sleep?'deep':null);fresh.power=vm.power;if(vm.power){vm.power.rest=0;vm.power.starts++}}
 // Un conseil donné avant la veille reste affiché après le réveil.
 if(next.reason===8&&vm.tips)fresh.tips=new Map([...vm.tips,...fresh.tips||[]])
 // Le débit choisi reste celui du moniteur jusqu'au prochain Serial.begin() : le journal ne disparaît pas à chaque réveil.
 fresh.baud=vm.baud
 fresh.log=vm.log.slice(-199).concat({t:at,text:'Redémarrage · '+why+'\n'})
 fresh.calls.unshift(...vm.calls.slice(-1500).map(k=>{k.to??=at;return k}))
 if(io.trace)io.trace.marks.push({t:at,kind:next.reason===8?'wake':'reboot',text:(next.reason===8?'Veille profonde, ':'Redémarrage · ')+why})
 return fresh
 }
 vm.reboot=reboot
 // Veille profonde : les broches se relâchent, les minuteries et les interruptions s'arrêtent.
 vm.pinsOff=held=>{
 waves(vm.wake)
 for(const obj of [io.level,io.pwm,io.modes])for(const k in obj)if(!held?.has(+k))delete obj[k]
 interrupts.clear();timers.length=0;vm.tones?.clear();io.edges?.(vm.wake)
 }
 vm.advance=target=>{
 if(!vm.sleep)poll()
 const expired=()=>!vm.sleep&&vm.watch&&Math.min(target,vm.wake)>=vm.kick+vm.watch
 function restart(){return reboot(vm.kick+vm.watch,'chien de garde')}
 const asked=io.lan?.resets.length?io.lan.resets.findIndex(r=>r.owner===netOwner(vm)&&r.t<=target):-1
 if(asked>=0){const [r]=io.lan.resets.splice(asked,1);return reboot(Math.max(vm.now,r.t),'scénario réseau')}
 if(expired())return restart()
 let budget=spi?150000:30000
 while(vm.wake<=target&&budget-->0){
 if(vm.sleep){sleepTick(vm);if(vm.restart)return reboot(vm.wake,vm.restart);if(!vm.sleep&&vm.regs){if(timers.length)fireTimers(vm.wake);poll();if(vm.restart)return reboot(vm.wake,vm.restart)}continue}
 if(timers.length)fireTimers(vm.wake)
 if(vm.net)fireNet(vm.wake)
 vm.step();if(vm.sleep)continue
 poll()
 if(expired())return restart()
 if(vm.restart)return reboot(vm.wake,vm.restart)
 if(vm.paused)return
 if(!vm.canStop&&typeof breakpoints!=='undefined'&&breakpoints.has(vm.line)){vm.paused=true;return}
 }
 if(budget<=0)throw Error('Boucle trop longue. Ajoute une pause ou vérifie sa condition.')
 if(vm.tones)for(const [n,tone] of vm.tones)if(target>=tone.until){waves(target);io.level[n]=0;vm.tones.delete(n)}
 if(!vm.sleep){if(timers.length)fireTimers(target);if(vm.net)fireNet(target)}
 vm.now=Math.max(vm.now,target)
 if(typeof powerMark==='function')powerMark(vm)
 }
 return vm
}
