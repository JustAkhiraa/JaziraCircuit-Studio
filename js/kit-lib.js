// Bibliothèques Arduino courantes, une fiche par classe. Une bibliothèque n'existe que si son fichier est inclus :
// un croquis peut donc avoir sa propre classe Encoder ou Button.
// Ce fichier : registre, Keypad, Bounce2, Stepper, AccelStepper, Encoder, Ticker. Suite dans sensor-lib.js et light-lib.js.
// kitHeads['Keypad.h'] = {names:{nom écrit : classe}, types:{nom : type}, structs:{…}, globals:{objet : classe}, calls:{fonction : [type, code]}}
// kit.Keypad = {make(args), types:{fonction : type}, run(vm,s,op,args,o)} : run peut être un générateur.
const kit={},kitHeads={},kitConsts={}
// Constantes d'une bibliothèque, connues seulement si elle est incluse.
const kitConst=(head,list)=>Object.assign(kitConsts[head]??={},list)
const kitConstants=source=>Object.assign({},...kitFound(source).map(f=>kitConsts[f]||{}))
// Mots remplacés par le préprocesseur : numéros de version, mots sans effet ici. Une valeur peut dépendre de la carte.
const kitMacros={}
const kitMacro=(head,list)=>Object.assign(kitMacros[head]??={},list)
const kitDefines=(source,type)=>Object.fromEntries(kitFound(source).flatMap(f=>Object.entries(kitMacros[f]||{})).map(([k,v])=>[k,typeof v==='function'?v(type):v]))
const kitMark='//¤kit '
// Fichiers inclus : dans le texte d'origine, ou dans la marque laissée par programs.js.
function kitFound(source){
 const out=new Set()
 for(const m of source.matchAll(/^\s*#\s*include\s*[<"]([^>"\n]+)[>"]|^\/\/¤kit (.*)$/gm))for(const f of (m[1]||m[2]).split(','))if(Object.hasOwn(kitHeads,f.trim()))out.add(f.trim())
 for(const f of [...out])for(const g of kitHeads[f].with||[])out.add(g)
 return [...out]
}
const kitNote=source=>{const list=kitFound(source);return list.length?'\n'+kitMark+list.join(','):''}
function kitOf(source){
 const all={names:new Map(),types:new Map(),structs:new Map(),globals:new Map(),calls:new Map()}
 for(const f of kitFound(source))for(const k in all)for(const [n,v] of Object.entries(kitHeads[f][k]||{}))all[k].set(n,v)
 return all
}
// Écritures propres à une bibliothèque, remplacées sans changer la longueur du texte.
function kitWords(source,now){
 if(now.names.has('Bounce'))source=source.replace(/\bBounce2\s*::\s*(\w+)/g,(m,w)=>(w==='Button'?'Bounce2Button':w).padEnd(m.length))
 // Une suite de LED déclarée avec CRGBArray<8> leds; est un tableau : CRGB leds[8];
 if(now.globals.has('FastLED'))source=source.replace(/\bfl\s*::\s*(?=\w)/g,m=>' '.repeat(m.length)).replace(/\bCRGBArray\s*<\s*([\w+*() ]+?)\s*>\s*(\w+)\s*;/g,(m,n,w)=>('CRGB '+w+'['+n+'];').padEnd(m.length)).replace(/\bDEFINE_GRADIENT_PALETTE\s*\(\s*(\w+)\s*\)/g,(m,w)=>('const byte '+w+'[]=').padEnd(m.length))
 return source
}
const kitFail=(cls,op)=>{throw Error(cls+' n’a pas de fonction '+op+'() dans le studio.')}
// Types courts des fiches : 'int', 'bool'… ou un type complet.
const kitSort=t=>typeof t==='string'?cppTypes[t]||{k:'net',cls:t}:t
const kitType=(cls,op)=>kitSort(kit[cls].types?.[op]||kit[cls].rest||'long')
function* kitRun(vm,o,op,args,ts){
 const r=kit[o.cls].run(vm,o.s,op,args,o,ts)
 return r?.next?yield* r:r
}
const byte8={k:'int',bits:8,un:1},kitNum=v=>({k:'num',v,type:{k:'int',bits:0,un:0,lit:true}}),bytesOf=n=>({k:'arr',of:byte8,n:kitNum(n)})
const kitObj=name=>({k:'obj',name})
// Un argument donné par adresse (&objet) ou directement.
const kitNet=v=>v?.net?v:v?.get?kitNet(v.get()):Array.isArray(v)?kitNet(v[0]):null
const kitText=v=>typeof v==='string'?v:cppText(v)
const kitBuf=v=>v?.get&&!Array.isArray(v)?v.get():v
const millisOf=vm=>vm.call('millis',[]),microsOf=vm=>vm.call('micros',[])
function* kitWait(vm,ms){vm.wake=netClock(vm)+Math.max(0,ms);yield}
// Appel d'une fonction du croquis depuis une minuterie, d'un trait.
const kitCallNow=(vm,name,args)=>{const g=vm.flow(name,args);let r;do r=g.next();while(!r.done);return r.value}
// Cherche une fonction de bibliothèque appelée sans objet : makeKeymap(…), OneWire::crc8(…).
const kitCall=(name,kitNow)=>kitNow.calls.get(name)||(name.includes('.')?(([c,f])=>kit[c]?.statics?.[f])(name.split('.')):null)

// ── Keypad ─────────────────────────────────────────────────────────────
// Le clavier est vraiment balayé : une colonne à 0, les lignes lues avec leur rappel interne.
kitConst('Keypad.h',{NO_KEY:0,IDLE:0,PRESSED:1,HOLD:2,RELEASED:3,LIST_MAX:10})
const keyBlank=()=>({kchar:0,kcode:-1,kstate:0,stateChanged:0})
function keypadScan(vm,s){
 const now=millisOf(vm)
 if(now-s.start<=s.debounce)return false
 s.start=now
 for(const r of s.rows)vm.call('pinMode',[r,2])
 const down=new Set()
 s.cols.forEach((c,x)=>{
  vm.call('pinMode',[c,1]);vm.call('digitalWrite',[c,0])
  s.rows.forEach((r,y)=>{if(!vm.call('digitalRead',[r]))down.add(y*s.cols.length+x)})
  vm.call('digitalWrite',[c,1]);vm.call('pinMode',[c,0])
 })
 return down
}
function* keypadKeys(vm,s,single){
 const down=keypadScan(vm,s);if(!down)return false
 const move=function*(k,state){
  const key=s.key[k];key.kstate=state;key.stateChanged=1
  if(s.fn&&(!single||k===0))yield* vm.flow(s.fn,[key.kchar])
 }
 const step=function*(k,on){
  const key=s.key[k];key.stateChanged=0
  if(key.kstate===0){if(on){yield* move(k,1);s.held=millisOf(vm)}}
  else if(key.kstate===1){if(millisOf(vm)-s.held>s.hold)yield* move(k,2);else if(!on)yield* move(k,3)}
  else if(key.kstate===2){if(!on)yield* move(k,3)}
  else yield* move(k,0)
 }
 for(const key of s.key)if(!key.kstate)Object.assign(key,{kchar:0,kcode:-1,stateChanged:0})
 for(let code=0;code<s.rows.length*s.cols.length;code++){
  const on=down.has(code);let k=s.key.findIndex(x=>x.kcode===code)
  if(k<0&&on){k=s.key.findIndex(x=>!x.kchar);if(k>=0)Object.assign(s.key[k],{kchar:s.map[code]??0,kcode:code,kstate:0})}
  if(k>=0)yield* step(k,on)
 }
 return s.key.some(k=>k.stateChanged)
}
function* keypadRead(vm,s){return (yield* keypadKeys(vm,s,true))&&s.key[0].stateChanged&&s.key[0].kstate===1?s.key[0].kchar:0}
kit.Keypad={
 make([map,rows,cols,r,c]=[]){
  const list=(v,n)=>{v=kitBuf(v);if(!Array.isArray(v)||v.length<n)throw Error('Keypad attend les lignes puis les colonnes : Keypad(makeKeymap(touches), lignes, colonnes, 4, 4).');return v.slice(0,n)}
  if(map===undefined)return {rows:[],cols:[],map:[],key:[]}
  return {map:kitKeys(map),rows:list(rows,r),cols:list(cols,c),debounce:10,hold:500,start:0,held:0,fn:null,key:Array.from({length:10},keyBlank)}
 },
 shown:['key'],types:{getKey:'char',waitForKey:'char',getKeys:'bool',isPressed:'bool',keyStateChanged:'bool',getState:'int',numKeys:'int',findInList:'int'},
 run:function*(vm,s,op,[a]){
  switch(op){
   case 'getKey':return yield* keypadRead(vm,s)
   case 'getKeys':return yield* keypadKeys(vm,s,false)
   case 'waitForKey':for(;;){const k=yield* keypadRead(vm,s);if(k)return k;yield* kitWait(vm,1)}
   case 'getState':return s.key[0].kstate
   case 'keyStateChanged':return s.key[0].stateChanged
   case 'isPressed':return +s.key.some(k=>k.kchar===a&&k.kstate===1&&k.stateChanged)
   case 'findInList':return s.key.findIndex(k=>k.kchar===a||k.kcode===a)
   case 'numKeys':return 10
   case 'setDebounceTime':s.debounce=Math.max(1,a);return 0
   case 'setHoldTime':s.hold=a;return 0
   case 'addEventListener':s.fn=a||null;return 0
   case 'begin':s.map=kitKeys(a);return 0
  }
  kitFail('Keypad',op)
 }}
// Touches écrites en tableau de tableaux, ou en un seul texte.
const kitKeys=v=>{v=kitBuf(v);if(typeof v==='string')return [...v].map(c=>c.charCodeAt(0));return (Array.isArray(v)?v:v?.arr||[]).flat(3).map(c=>typeof c==='string'?c.charCodeAt(0):c)}
kitHeads['Keypad.h']={names:{Keypad:'Keypad'},types:{KeypadEvent:{k:'int',bits:8,un:0,ch:true},KeyState:{k:'int',bits:0,un:0}},calls:{makeKeymap:['dyn',(vm,[v])=>kitKeys(v)]}}

// ── Bounce2 ────────────────────────────────────────────────────────────
// Un niveau est accepté quand il n'a plus bougé pendant le délai choisi.
const bounceNew=([pin,ms]=[])=>({pin:pin??0,every:ms??10,since:0,level:0,raw:0,changed:0,at:0,last:0,down:1,made:pin!=null})
function bounceFirst(vm,s){s.level=s.raw=vm.call('digitalRead',[s.pin]);s.changed=0;s.since=millisOf(vm)}
function bounceRun(vm,s,op,[a,b]){
 if(s.made){s.made=false;bounceFirst(vm,s)}
 switch(op){
  case 'attach':s.pin=a;if(b!=null)vm.call('pinMode',[a,b]);bounceFirst(vm,s);return 0
  case 'interval':s.every=a;return 0
  case 'update':{
   const now=millisOf(vm),raw=vm.call('digitalRead',[s.pin]);s.changed=0
   if(raw!==s.raw){s.raw=raw;s.since=now}
   else if(now-s.since>=s.every&&raw!==s.level){s.since=now;s.level=raw;s.changed=1;s.last=now-s.at;s.at=now}
   return s.changed
  }
  case 'read':return s.level
  case 'changed':return s.changed
  case 'rose':case 'risingEdge':return +(s.changed&&s.level)
  case 'fell':case 'fallingEdge':return +(s.changed&&!s.level)
  case 'getPin':return s.pin
  case 'currentDuration':case 'duration':return millisOf(vm)-s.at
  case 'previousDuration':return s.last
 }
 return null
}
const bounceTypes=Object.fromEntries('update read changed rose fell risingEdge fallingEdge isPressed pressed released getPressedState'.split(' ').map(k=>[k,'bool']))
Object.assign(bounceTypes,{getPin:'int',currentDuration:'ulong',previousDuration:'ulong',duration:'ulong'})
kit.Bounce={make:bounceNew,types:bounceTypes,run:(vm,s,op,args)=>bounceRun(vm,s,op,args)??kitFail('Bounce',op)}
kit.Bounce2Button={make:bounceNew,types:bounceTypes,run(vm,s,op,args){
 const on=+(s.level===s.down)
 switch(op){
  case 'setPressedState':s.down=+!!args[0];return 0
  case 'getPressedState':return s.down
  case 'isPressed':return on
  case 'pressed':return +(s.changed&&on)
  case 'released':return +(s.changed&&!on)
 }
 return bounceRun(vm,s,op,args)??kitFail('Bounce2::Button',op)
}}
kitHeads['Bounce2.h']={names:{Bounce:'Bounce',Bounce2Button:'Bounce2Button',Debouncer:'Bounce'}}

// ── Stepper ────────────────────────────────────────────────────────────
const stepper2=['01','11','10','00'],stepper4=['1010','0110','0101','1001'],stepper5=['01101','01001','01011','01010','11010','10010','10110','10100','10101','00101']
kit.Stepper={
 make:([n,...pins]=[])=>({n:n||200,pins,at:0,wait:0,last:0,on:false}),types:{version:'int'},
 run:function*(vm,s,op,[a]){
  if(op==='version')return 5
  if(op==='setSpeed'){if(!(a>0))throw Error('setSpeed() attend une vitesse en tours par minute, plus grande que 0.');s.wait=Math.floor(Math.floor(6e7/s.n)/a);return 0}
  if(op!=='step')kitFail('Stepper',op)
  if(!s.on){s.on=true;for(const p of s.pins)vm.call('pinMode',[p,1])}
  const table=s.pins.length===2?stepper2:s.pins.length===5?stepper5:stepper4
  for(let left=Math.abs(Math.trunc(a));left>0;left--){
   const now=microsOf(vm);if(now-s.last<s.wait)yield* kitWait(vm,(s.wait-(now-s.last))/1000)
   s.last=microsOf(vm);s.at=((s.at+(a>0?1:-1))%s.n+s.n)%s.n
   const row=table[s.at%table.length];s.pins.forEach((p,k)=>vm.call('digitalWrite',[p,+row[k]]))
   if(!s.wait)yield* kitWait(vm,.02)
  }
  return 0
 }}
kitHeads['Stepper.h']={names:{Stepper:'Stepper'}}

// ── AccelStepper et MultiStepper ───────────────────────────────────────
// Accélération constante : la durée de chaque pas se déduit de la précédente, comme dans l'article de D. Austin.
const accelModes={FUNCTION:0,DRIVER:1,FULL2WIRE:2,FULL3WIRE:3,FULL4WIRE:4,HALF3WIRE:6,HALF4WIRE:8}
const accelTables={2:[2,3,1,0],3:[4,1,2],4:[5,6,10,9],6:[4,5,1,3,2,6],8:[1,5,4,6,2,10,8,9]}
function accelNew(args=[]){
 const own=typeof args[0]==='string',mode=own?0:args[0]??4,pins=own?[]:args.length>1?args.slice(1,5):[2,3,4,5]
 const s={mode,pins,fns:own?args.slice(0,2):null,on:own||args[5]===0,pos:0,to:0,v:0,max:0,acc:0,every:0,last:0,n:0,c0:0,cn:0,least:1,way:0,wide:1,flip:[0,0,0,0],pin:null,pinFlip:0}
 accelSet(s,1);s.max=1;s.least=1e6;return s
}
function accelNext(s){
 const far=s.to-s.pos,stop=Math.trunc(s.v*s.v/(2*s.acc))
 if(!far&&stop<=1){s.every=0;s.v=0;s.n=0;return}
 const ahead=far>0?1:0
 if(far){
  if(s.n>0){if(stop>=Math.abs(far)||s.way!==ahead)s.n=-stop}
  else if(s.n<0&&stop<Math.abs(far)&&s.way===ahead)s.n=-s.n
 }
 if(!s.n){s.cn=s.c0;s.way=ahead}else s.cn=Math.max(s.cn-2*s.cn/(4*s.n+1),s.least)
 s.n++;s.every=Math.trunc(s.cn);s.v=(s.way?1:-1)*1e6/s.cn
}
function accelSet(s,a){a=Math.abs(a);if(!a||a===s.acc)return;s.n=Math.trunc(s.n*(s.acc/a));s.c0=.676*Math.sqrt(2/a)*1e6;s.acc=a;accelNext(s)}
function* accelPulse(vm,s){
 if(!s.on){s.on=true;for(const p of s.pins.slice(0,s.mode===1||s.mode===2?2:s.mode===3||s.mode===6?3:4))vm.call('pinMode',[p,1])}
 const out=(mask,n)=>{for(let k=0;k<n;k++)vm.call('digitalWrite',[s.pins[k],+!!(mask>>k&1)^s.flip[k]])}
 if(s.mode===0){yield* vm.flow(s.fns[s.v>0?0:1],[]);return}
 if(s.mode===1){const d=s.way?2:0;out(d,2);out(d|1,2);yield* kitWait(vm,s.wide/1000);out(d,2);return}
 const t=accelTables[s.mode];if(!t)throw Error('Mode inconnu : AccelStepper::DRIVER, FULL4WIRE ou HALF4WIRE.')
 out(t[(s.pos%t.length+t.length)%t.length],s.mode===2?2:s.mode%4===0?4:3)
}
function* accelTick(vm,s){
 if(!s.every)return false
 const now=microsOf(vm);if(now-s.last<s.every)return false
 s.pos+=s.way?1:-1;s.last=now;yield* accelPulse(vm,s);return true
}
function* accelRun(vm,s){if(yield* accelTick(vm,s))accelNext(s);return s.v!==0||s.to!==s.pos}
// Attend le prochain pas au lieu de tourner à vide.
const accelRest=function*(vm,s){yield* kitWait(vm,Math.max(.004,(s.every-(microsOf(vm)-s.last))/1000))}
const accelTo=(s,p)=>{p=Math.trunc(p);if(p!==s.to){s.to=p;accelNext(s)}}
const accelSpeed=(s,v)=>{if(v===s.v)return;v=Math.max(-s.max,Math.min(s.max,v));s.every=v?Math.trunc(Math.abs(1e6/v)):0;if(v)s.way=+(v>0);s.v=v}
kit.AccelStepper={
 make:accelNew,enums:accelModes,types:{run:'bool',runSpeed:'bool',runSpeedToPosition:'bool',isRunning:'bool',speed:'float32',maxSpeed:'float32',acceleration:'float32'},
 run:function*(vm,s,op,args){
  const [a,b,c]=args,power=on=>{if(s.mode===0)return;const n=s.mode===1||s.mode===2?2:s.mode===3||s.mode===6?3:4;for(const p of s.pins.slice(0,n)){if(on)vm.call('pinMode',[p,1]);else vm.call('digitalWrite',[p,0])}if(s.pin!=null){vm.call('pinMode',[s.pin,1]);vm.call('digitalWrite',[s.pin,+on^s.pinFlip])}s.on=true}
  switch(op){
   case 'moveTo':accelTo(s,a);return 0
   case 'move':accelTo(s,s.pos+a);return 0
   case 'run':return yield* accelRun(vm,s)
   case 'runSpeed':return yield* accelTick(vm,s)
   case 'setMaxSpeed':a&&(s.max=Math.abs(a),s.least=1e6/s.max,s.n>0&&(s.n=Math.trunc(s.v*s.v/(2*s.acc)),accelNext(s)));return 0
   case 'maxSpeed':return s.max
   case 'setAcceleration':accelSet(s,a);return 0
   case 'acceleration':return s.acc
   case 'setSpeed':accelSpeed(s,a);return 0
   case 'speed':return s.v
   case 'distanceToGo':return s.to-s.pos
   case 'targetPosition':return s.to
   case 'currentPosition':return s.pos
   case 'setCurrentPosition':s.to=s.pos=Math.trunc(a);s.n=0;s.every=0;s.v=0;return 0
   case 'runToPosition':while(yield* accelRun(vm,s))yield* accelRest(vm,s);return 0
   case 'runToNewPosition':accelTo(s,a);while(yield* accelRun(vm,s))yield* accelRest(vm,s);return 0
   case 'runSpeedToPosition':if(s.to===s.pos)return false;s.way=+(s.to>s.pos);return yield* accelTick(vm,s)
   case 'stop':if(s.v){const n=Math.trunc(s.v*s.v/(2*s.acc))+1;accelTo(s,s.pos+(s.v>0?n:-n))}return 0
   case 'isRunning':return !(s.v===0&&s.to===s.pos)
   case 'disableOutputs':power(0);return 0
   case 'enableOutputs':power(1);return 0
   case 'setMinPulseWidth':s.wide=a;return 0
   case 'setEnablePin':s.pin=a===255?null:a;if(s.pin!=null){vm.call('pinMode',[a,1]);vm.call('digitalWrite',[a,1^s.pinFlip])}return 0
   case 'setPinsInverted':if(args.length>3){s.flip=args.slice(0,4).map(v=>+!!v);s.pinFlip=+!!args[4]}else{s.flip=[+!!b,+!!a,0,0];s.pinFlip=+!!c}return 0
  }
  kitFail('AccelStepper',op)
 }}
kit.MultiStepper={
 make:()=>({list:[]}),types:{addStepper:'bool',run:'bool'},
 run:function*(vm,s,op,[a]){
  const tick=function*(){let more=false;for(const m of s.list)if(m.pos!==m.to){m.way=+(m.to>m.pos);yield* accelTick(vm,m);more=true}return more}
  switch(op){
   case 'addStepper':{const m=kitNet(a);if(!m||s.list.length>=10)return 0;s.list.push(m.s);return 1}
   case 'moveTo':{ // Tous arrivent en même temps : le plus long trajet donne la durée.
    const to=kitBuf(a);let time=0;s.list.forEach((m,k)=>time=Math.max(time,Math.abs(to[k]-m.pos)/m.max))
    if(time>0)s.list.forEach((m,k)=>{const far=to[k]-m.pos;accelTo(m,to[k]);accelSpeed(m,far/time)});return 0
   }
   case 'run':return yield* tick()
   case 'runSpeedToPosition':while(yield* tick())yield* kitWait(vm,.05);return 0
  }
  kitFail('MultiStepper',op)
 }}
kitHeads['AccelStepper.h']={names:{AccelStepper:'AccelStepper',MultiStepper:'MultiStepper'}}
kitHeads['MultiStepper.h']=kitHeads['AccelStepper.h']

// ── Encoder ────────────────────────────────────────────────────────────
// Quadrature : chaque changement de A ou de B vaut un pas, quatre par cran.
const quadStep=[0,1,-1,2,-1,0,-2,1,1,-2,0,-1,2,-1,1,0]
function quadRead(vm,s){
 const now=(vm.call('digitalRead',[s.a])?1:0)|(vm.call('digitalRead',[s.b])?2:0)
 s.pos+=quadStep[s.state|now<<2];s.state=now
}
function quadStart(vm,s){
 if(s.on)return;s.on=true
 vm.call('pinMode',[s.a,2]);vm.call('pinMode',[s.b,2])
 s.state=(vm.call('digitalRead',[s.a])?1:0)|(vm.call('digitalRead',[s.b])?2:0)
 // Sur Uno, seules les broches 2 et 3 ont une interruption : sinon les crans sont lus à chaque appel de read().
 const can={uno:[2,3],nano:[2,3],mega:[2,3,18,19,20,21]}[vm.model]
 for(const p of [s.a,s.b])if(!can||can.includes(p))vm.attach(p,1,()=>quadRead(vm,s),'Encoder')
}
kit.Encoder={
 make:([a,b]=[])=>({a,b,pos:0,state:0,on:false}),
 run(vm,s,op,[v]){
  quadStart(vm,s);quadRead(vm,s)
  if(op==='read')return s.pos
  if(op==='write'){s.pos=Math.trunc(v);return 0}
  if(op==='readAndReset'){const n=s.pos;s.pos=0;return n}
  kitFail('Encoder',op)
 },
 born:quadStart}
kitHeads['Encoder.h']={names:{Encoder:'Encoder'}}

// ── Ticker (cœur ESP32) ────────────────────────────────────────────────
kit.Ticker={
 make:()=>({timer:null}),types:{active:'bool'},
 run(vm,s,op,[a,fn,arg]){
  const m=op.match(/^(attach|once)(_ms|_us|_scheduled|_ms_scheduled)?$/)
  if(m){
   if(!/^esp|^s3|^c\d|^h\d|^s2|^pico/.test(vm.model||'')&&typeof wifiBoards!=='undefined'&&!wifiBoards.has(vm.model))throw Error('Ticker.h vient avec le cœur ESP32. Sur cette carte, compare millis() à une durée.')
   s.timer?.stop();const ms=m[2]?.startsWith('_ms')?a:m[2]==='_us'?a/1000:a*1000
   if(!(ms>0))throw Error('Ticker attend une durée plus grande que 0.')
   s.timer=vm.addTimer(ms,m[1]==='attach',()=>{if(m[1]==='once')s.timer=null;kitCallNow(vm,fn,arg===undefined?[]:[arg])});return 0
  }
  if(op==='detach'){s.timer?.stop();s.timer=null;return 0}
  if(op==='active')return +!!s.timer
  kitFail('Ticker',op)
 }}
kitHeads['Ticker.h']={names:{Ticker:'Ticker'}}
