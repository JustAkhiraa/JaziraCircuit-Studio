// Bibliothèques Arduino des écrans, des rubans et des capteurs d'humidité, avec leurs fonctions d'origine :
// Adafruit_NeoPixel, DHT et DHT_Unified, LiquidCrystal, LiquidCrystal_I2C, TM1637Display, Adafruit_SSD1306.
// Et les bus passés à une fonction : &Wire, &Wire1, &SPI, TwoWire et SPIClass.
const panelClasses=['Adafruit_NeoPixel','DHT','DHT_Unified','DhtTemperature','DhtHumidity','LiquidCrystal','LiquidCrystal_I2C','TM1637Display','Adafruit_SSD1306','TwoWire','SPIClass']
const busNames={Wire:'TwoWire',Wire1:'TwoWire',SPI:'SPIClass'}
const panelStructs={sensors_event_t:'version sensor_id type reserved0 timestamp *temperature *distance *light *pressure *relative_humidity *current *voltage :acceleration :gyro :magnetic :orientation',sensors_vec_t:'*x *y *z *roll *pitch *heading status',sensor_t:'name version sensor_id type *max_value *min_value *resolution min_delay'}
const panelStruct=name=>({name,fields:panelStructs[name].split(' ').map(f=>f==='name'?{name:f,type:{k:'arr',of:{k:'int',bits:8,un:0,ch:true},size:12}}:f[0]===':'?{name:f.slice(1),type:{k:'obj',name:'sensors_vec_t'}}:f[0]==='*'?{name:f.slice(1),type:{k:'float',f32:true}}:{name:f,type:{k:'int',bits:32,un:0}}),methods:new Map(),ctors:[]})
const neoOrders={RGB:6,RBG:9,GRB:82,GBR:161,BRG:88,BGR:164,WRGB:27,WRBG:30,WGRB:39,WGBR:54,WBRG:45,WBGR:57,RWGB:75,RWBG:78,RGWB:135,RGBW:198,RBWG:141,RBGW:201,GWRB:99,GWBR:114,GRWB:147,GRBW:210,GBWR:177,GBRW:225,BWRG:108,BWGR:120,BRWG:156,BRGW:216,BGWR:180,BGRW:228}
const panelConstants={...Object.fromEntries(Object.entries(neoOrders).map(([k,v])=>['NEO_'+k,v])),NEO_KHZ800:0,NEO_KHZ400:256,
 DHT11:11,DHT12:12,DHT21:21,DHT22:22,AM2301:21,SENSOR_TYPE_LIGHT:5,SENSOR_TYPE_PRESSURE:6,SENSOR_TYPE_RELATIVE_HUMIDITY:12,SENSOR_TYPE_AMBIENT_TEMPERATURE:13,
 SEG_A:1,SEG_B:2,SEG_C:4,SEG_D:8,SEG_E:16,SEG_F:32,SEG_G:64,SEG_DP:128,
 LCD_5x8DOTS:0,LCD_5x10DOTS:4,LCD_BACKLIGHT:8,LCD_NOBACKLIGHT:0,HSPI:2,VSPI:3,FSPI:1,SPI_MODE0:0,SPI_MODE1:1,SPI_MODE2:2,SPI_MODE3:3}
// Conseil sur une pièce, affiché une fois pendant l'exécution.
function partTip(vm,id,text){(vm.tips??=new Map()).set(id,text)}

function panelNew(cls,args){
 const n=args.filter(a=>typeof a==='number'),bus=args.map(a=>a?.get&&!a.net?a.get():a).find(a=>a?.net)||null
 switch(cls){
  case 'Adafruit_NeoPixel':{const s={n:0,pin:n[1]??-1,type:n[2]??82,b:0,px:[],on:false};neoLength(s,n[0]||0);return s}
  case 'DHT':return {pin:n[0],type:n[1],last:-Infinity,ok:0,data:[0,0,0,0,0]}
  case 'DHT_Unified':return {dht:{pin:n[0],type:n[1],last:-Infinity,ok:0,data:[0,0,0,0,0]},ids:[n[3]??-1,n[4]??-1]}
  case 'LiquidCrystal_I2C':return {i2c:true,address:n[0],cols:n[1],rows:n[2],light:0,display:4,mode:2,lines:1}
  case 'LiquidCrystal':{
   if(![6,7,10,11].includes(n.length))throw Error('LiquidCrystal attend les broches (RS, E, D4, D5, D6, D7).')
   const odd=n.length%2,data=n.slice(odd?3:2)
   return {pins:[n[0],n[odd?2:1],...data.slice(-4)],low:data.length===8?data.slice(0,4):null,cols:16,rows:1,light:8,display:4,mode:2,lines:1}
  }
  case 'TM1637Display':return {clk:n[0],dio:n[1],b:0}
  case 'Adafruit_SSD1306':return {w:n.length>1?n[0]:128,h:n.length>1?n[1]:64,bus,spi:bus?.cls==='SPIClass'||!bus&&n.length>4,h1:0}
  case 'TwoWire':return {n:n[0]||0}
  case 'SPIClass':return {n:n[0]||0}
 }
}
function panelType(cls,op){
 const T=cppTypes,f32={k:'float',f32:true},bytes={k:'ptr',of:{k:'int',bits:8,un:1}}
 if(cls==='Adafruit_NeoPixel')return /^(?:getPixelColor|Color|ColorHSV|gamma32)$/.test(op)?T.ulong:op==='getPixels'?bytes:op==='canShow'?T.bool:T.int
 if(cls==='DHT')return op==='read'?T.bool:op==='begin'?T.void:f32
 if(cls==='DHT_Unified')return op==='begin'?T.void:{k:'net',cls:op==='humidity'?'DhtHumidity':'DhtTemperature'}
 if(cls==='Adafruit_SSD1306')return op==='getBuffer'?bytes:['begin','getPixel'].includes(op)?T.bool:T.int
 return op==='getEvent'?T.bool:T.int
}

// ── Bus passés à une fonction ──────────────────────────────────────────
function busObject(vm,name){return (vm.busObjects??={})[name]??=new NetObject(busNames[name],{n:name==='Wire1'?1:0,main:name==='SPI'})}
// Le second bus garde ses broches et ses octets : on les met en place le temps d'un appel.
function onBus(vm,o,run){
 const second=o&&(o.cls==='TwoWire'?o.s.n>0:!o.s.main);if(!second)return run()
 const own=(vm.buses??={})[o.cls+o.s.n]??={},keys=o.cls==='TwoWire'?['wire','wirePick','target','tx','rxWire','wireHz']:['spi','miso','spiHz'],kept=keys.map(k=>vm[k])
 for(const k of keys)vm[k]=own[k]
 try{return run()}finally{keys.forEach((k,i)=>{own[k]=vm[k];vm[k]=kept[i]})}
}
const secondPins={pico:[4,5],esp:[14,12,13]}
function busMethod(vm,o,op,args){
 const name=o.cls==='TwoWire'?'Wire.':'SPI.'
 if(name==='Wire.'&&op==='begin'&&o.s.n>0&&args[0]==null)args=/^pico/.test(vm.model||'')?[26,27]:args
 if(name==='SPI.'&&op==='begin'&&!o.s.main&&(args[0]==null||args[0]<0)&&o.s.n===2&&vm.model==='esp')args=secondPins.esp
 return onBus(vm,o,()=>{
  if(name==='Wire.'&&op==='begin'&&o.s.n>0&&args[0]==null&&!vm.wirePick){vm.wire=null;return 0}
  if(op==='print')return Math.max(0,vm.call('Wire.write',args))
  return vm.call(name+op,args)
 })
}

// ── Adafruit_NeoPixel ──────────────────────────────────────────────────
const neoBytes=s=>(s.type>>6&3)===(s.type>>4&3)?3:4
function neoLength(s,n){
 if(!(n>=0&&n<=4096))throw Error('Choisis entre 1 et 4096 pixels.')
 s.n=n;s.px=Array(n*neoBytes(s)).fill(0)
}
const neoGamma=v=>Math.trunc(Math.pow(v/255,2.6)*255+.5),neoSine=v=>Math.trunc((Math.sin(v/128*Math.PI)+1)*127.5+.5)
const neoGamma32=c=>[24,16,8,0].reduce((o,k)=>o+neoGamma(Math.floor(c/2**k)&255)*2**k,0)
const neoColor=(r,g,b,w)=>((w??0)&255)*16777216+((r&255)<<16)+((g&255)<<8)+(b&255)
function neoHSV(hue,sat=255,val=255){
 hue=Math.floor(((hue&65535)*1530+32768)/65536);sat&=255;val&=255
 const [r,g,b]=hue<255?[255,hue,0]:hue<510?[510-hue,255,0]:hue<765?[0,255,hue-510]:hue<1020?[0,1020-hue,255]:hue<1275?[hue-1020,0,255]:hue<1530?[255,0,1530-hue]:[255,0,0]
 const [x,y,z]=[r,g,b].map(v=>((v*(1+sat)>>8)+255-sat)*(1+val)>>8&255);return neoColor(x,y,z)
}
// Fonctions que l'on appelle aussi sans ruban : Adafruit_NeoPixel::Color(…).
function neoStatic(op,[a,b,c,d]){
 switch(op){case 'Color':return neoColor(a,b,c,d);case 'ColorHSV':return neoHSV(a,b,c);case 'gamma8':return neoGamma(a&255);case 'gamma32':return neoGamma32(a);case 'sine8':return neoSine(a&255)}
}
function neoSet(s,i,r,g,b,w){
 if(!(i>=0&&i<s.n))return
 if(s.b)[r,g,b,w]=[r,g,b,w].map(v=>(v&255)*s.b>>8)
 const at=i*neoBytes(s),t=s.type;if(neoBytes(s)===4)s.px[at+(t>>6&3)]=w&255
 s.px[at+(t>>4&3)]=r&255;s.px[at+(t>>2&3)]=g&255;s.px[at+(t&3)]=b&255
}
const neoPut=(s,i,c)=>neoSet(s,i,Math.floor(c/65536)&255,c>>8&255,c&255,Math.floor(c/16777216)&255)
function neoMethod(vm,s,op,args){
 const [a,b,c,d,e]=args,free=neoStatic(op,args);if(free!==undefined)return free
 switch(op){
  case 'begin':s.on=true;if(s.pin>=0){vm.call('pinMode',[s.pin,1]);vm.call('digitalWrite',[s.pin,0])}return 1
  case 'setPixelColor':if(args.length>2)neoSet(s,a&65535,b,c,d,e??0);else neoPut(s,a&65535,b);return 0
  case 'getPixelColor':{
   if(!(a>=0&&a<s.n))return 0
   const at=a*neoBytes(s),t=s.type,get=k=>s.b?Math.trunc((s.px[at+k]*256+(s.b>>1))/s.b)&255:s.px[at+k]&255
   return neoColor(get(t>>4&3),get(t>>2&3),get(t&3),neoBytes(s)===4?get(t>>6&3):0)
  }
  case 'fill':{const from=b||0,end=c?Math.min(s.n,from+c):s.n;for(let i=from;i<end;i++)neoPut(s,i,a||0);return 0}
  case 'clear':s.px.fill(0);return 0
  case 'setBrightness':{
   const now=(a&255)+1&255;if(now===s.b)return 0
   const old=s.b-1&255,scale=!old?0:(a&255)===255?Math.trunc(65535/old):Math.trunc(((now<<8)-1&65535)/old)
   for(let i=0;i<s.px.length;i++)s.px[i]=(s.px[i]&255)*scale>>8&255
   s.b=now;return 0
  }
  case 'getBrightness':return s.b-1&255
  case 'numPixels':return s.n
  case 'getPixels':return s.px
  case 'getPin':return s.pin
  case 'setPin':if(s.on&&s.pin>=0)vm.call('pinMode',[s.pin,0]);s.pin=a;if(s.on){vm.call('pinMode',[a,1]);vm.call('digitalWrite',[a,0])}return 0
  case 'updateLength':neoLength(s,a);return 0
  case 'updateType':{const old=neoBytes(s);s.type=a;if(neoBytes(s)!==old)neoLength(s,s.n);return 0}
  case 'canShow':return 1
  case 'rainbow':{
   const reps=b??1,sat=c??255,val=d??255,fix=e??1
   for(let i=0;i<s.n;i++){const color=neoHSV((a||0)+Math.trunc(i*reps*65536/s.n),sat,val);neoPut(s,i,fix?neoGamma32(color):color)}
   return 0
  }
  case 'show':{
   if(!s.n)return 0
   if(s.pin<0)throw Error('Ce ruban n’a pas de broche : donne-la dans Adafruit_NeoPixel(nombre, broche, type), ou avec setPin().')
   if(!s.on&&serialAvr(vm.model))throw Error('Ajoute begin() dans setup() : sans lui, la broche du ruban n’est pas une sortie.')
   // Le ruban lit vert, rouge, bleu, trois octets par LED, quel que soit le type écrit dans le programme.
   const list=[];for(let i=0;i+2<s.px.length;i+=3)list.push([s.px[i+1]&255,s.px[i]&255,s.px[i+2]&255])
   if(neoBytes(s)===4)for(const p of parts)if(Object.hasOwn(pixelsPerDevice,p.type)&&signalPin(p,'DIN',vm.port)===s.pin)partTip(vm,p.id,'Ce ruban a trois couleurs par LED. Le programme en envoie quatre : remplace NEO_GRBW par NEO_GRB.')
   vm.luminance?.delete(s.pin)
   sendPixels(vm,s.pin,list,1);return flushPixels(s.pin,list,vm)
  }
 }
 noMethod('Adafruit_NeoPixel',op)
}
// Une classe imitée n'a pas cette fonction : le dire plutôt que se taire.
const noMethod=(cls,op)=>{throw Error(cls+' n’a pas de fonction '+op+'() dans le studio.')}

// ── DHT11, DHT21, DHT22 ────────────────────────────────────────────────
const f32=Math.fround,dhtCtoF=c=>f32(c*1.8+32),dhtFtoC=f=>f32((f-32)*.55555)
// Les cinq octets que la pièce envoie. Un DHT11 ne connaît que les degrés entiers, de 0 à 50 °C.
function dhtBytes(p){
 const t=p.temperature??22,h=p.humidity??54;let b
 if(p.kind==='DHT11')b=[Math.round(Math.max(20,Math.min(90,h))),0,Math.round(Math.max(0,Math.min(50,t))),0]
 else{const x=Math.round(Math.abs(t)*10),y=Math.round(h*10);b=[y>>8,y&255,x>>8|(t<0&&x?128:0),x&255]}
 return [...b,b[0]+b[1]+b[2]+b[3]&255]
}
// Lecture des octets par la bibliothèque, selon le type écrit dans le programme.
const dhtTemp=(type,d)=>type===11?f32((d[3]&128?-1-d[2]:d[2])+(d[3]&15)*.1):type===12?f32((d[2]+(d[3]&15)*.1)*(d[2]&128?-1:1)):f32(((d[2]&127)<<8|d[3])*.1*(d[2]&128?-1:1))
const dhtHum=(type,d)=>type===11||type===12?f32(d[0]+d[1]*.1):f32((d[0]<<8|d[1])*.1)
function dhtHeat(t,h,fahrenheit){
 if(!fahrenheit)t=dhtCtoF(t)
 let hi=f32(.5*(t+61+(t-68)*1.2+h*.094))
 if(hi>79){
  hi=f32(-42.379+2.04901523*t+10.14333127*h-.22475541*t*h-.00683783*t*t-.05481717*h*h+.00122874*t*t*h+.00085282*t*h*h-.00000199*t*t*h*h)
  if(h<13&&t>=80&&t<=112)hi=f32(hi-(13-h)*.25*Math.sqrt((17-Math.abs(t-95))*.05882))
  else if(h>85&&t>=80&&t<=87)hi=f32(hi+(h-85)*.1*((87-t)*.2))
 }
 return fahrenheit?hi:dhtFtoC(hi)
}
// Une mesure au plus toutes les deux secondes : entre deux, la bibliothèque rend la précédente.
function* dhtRead(vm,s,force){
 const t=netClock(vm)
 if(!force&&t-s.last<2000)return s.ok
 s.last=t;yield* netSleep(vm,s.type===11?26:7)
 const part=readDHT(vm,s.pin)&&vm.measurement?.part
 s.ok=+!!part;s.data=part?dhtBytes(part):[0,0,0,0,0]
 if(part&&s.ok){
  const real=part.kind==='DHT11'?11:22
  if(real===11!==(s.type===11))partTip(vm,part.id,'Le programme annonce un DHT'+s.type+', mais la pièce est un DHT'+real+' : les valeurs lues sont fausses. Change l’un des deux.')
 }
 return s.ok
}
function* dhtMethod(vm,s,op,args){
 switch(op){
  case 'begin':s.last=-Infinity;return 0
  case 'read':return yield* dhtRead(vm,s,args[0])
  case 'readTemperature':{if(!(yield* dhtRead(vm,s,args[1])))return NaN;const t=dhtTemp(s.type,s.data);return args[0]?dhtCtoF(t):t}
  case 'readHumidity':return (yield* dhtRead(vm,s,args[0]))?dhtHum(s.type,s.data):NaN
  case 'convertCtoF':return dhtCtoF(args[0])
  case 'convertFtoC':return dhtFtoC(args[0])
  case 'computeHeatIndex':{
   if(args.length<2){const f=args[0]??1;return dhtHeat(yield* dhtMethod(vm,s,'readTemperature',[f]),yield* dhtMethod(vm,s,'readHumidity',[]),f)}
   return dhtHeat(args[0],args[1],args[2]??1)
  }
 }
 noMethod('DHT',op)
}
const dhtLimits={11:[50,0,2,80,20,5],12:[60,-20,.5,95,20,5]}
function* dhtUnified(vm,o,op,args){
 const s=o.s
 if(o.cls==='DHT_Unified'){
  if(op==='begin'){s.dht.last=-Infinity;return 0}
  if(op==='temperature'||op==='humidity')return s[op]??=new NetObject(op==='humidity'?'DhtHumidity':'DhtTemperature',{dht:s.dht,id:s.ids[+(op==='humidity')]})
  noMethod('DHT_Unified',op)
 }
 const wet=o.cls==='DhtHumidity',to=args[0]?.get&&!args[0].$?args[0].get():args[0]
 if(!to||typeof to!=='object')throw Error(op+'() attend l’adresse d’une variable : '+op+'(&'+(op==='getEvent'?'mesure':'capteur')+').')
 if(op==='getEvent'){
  Object.assign(to,{version:36,sensor_id:s.id,type:wet?12:13,timestamp:Math.trunc(netClock(vm))})
  to[wet?'relative_humidity':'temperature']=yield* dhtMethod(vm,s.dht,wet?'readHumidity':'readTemperature',[]);return 1
 }
 if(op==='getSensor'){
  const [a,b,c,d,e,f]=dhtLimits[s.dht.type]||[s.dht.type===21?80:125,-40,.1,100,0,.1],name='DHT'+s.dht.type,limits=wet?[d,e,f]:[a,b,c]
  Object.assign(to,{name:Array.from({length:12},(_,i)=>name.charCodeAt(i)||0),version:1,sensor_id:s.id,type:wet?12:13,max_value:limits[0],min_value:f32(limits[1]),resolution:f32(limits[2]),min_delay:s.dht.type===11?1e6:2e6});return 0
 }
 noMethod('Le capteur',op)
}

// ── Afficheurs LCD ─────────────────────────────────────────────────────
function lcdPart(vm,s){
 const net=vm.port
 if(s.net===net.root&&s.net)return s.part
 const ok=parts.filter(p=>s.i2c?['lcd','lcd20'].includes(p.type)&&(p.address??39)===s.address&&moduleReady(p,net)&&busReady(p):['lcdParallel','lcdWide'].includes(p.type)&&peripheralReady(p,net)&&requiredBus[p.type].split(' ').every((k,i)=>signalPin(p,k,net)===s.pins[i]))
 if(ok.length)s.net=net.root
 return s.part=ok.length===1?ok[0]:null
}
// Les octets d'un texte. « ß » est l'octet 223 : le degré de ces afficheurs, écrit (char)223 dans les programmes.
const lcdText=s=>[...s].flatMap(c=>c==='ß'?[223]:utf8(c))
function* lcdMethod(vm,s,op,args){
 const part=lcdPart(vm,s),[a,b]=args,both=(v,rs)=>{if(part)lcdSend(vm,part,[[v&255,rs]],s.light)}
 const cmd=v=>both(v,0),data=v=>both(v,1),show=()=>cmd(8|s.display),entry=()=>cmd(4|s.mode)
 const flag=(k,bit,on)=>{s[k]=on?s[k]|bit:s[k]&~bit;return k==='display'?show():entry()}
 switch(op){
  case 'init':case 'begin':{
   if(!part)throw Error('Vérifie l’adresse ou le brochage de l’afficheur.')
   if(op==='begin'&&a!=null){s.cols=a;s.rows=b??1}
   if(s.i2c)ownWire(vm)
   yield* netSleep(vm,s.i2c?1050:50)
   lcdWake(vm,part,s.light);yield* netSleep(vm,s.i2c?10:13)
   s.display=4;s.mode=2;cmd(s.rows>1?0x28:0x20);show();cmd(1);yield* netSleep(vm,2);entry()
   if(s.i2c){cmd(2);yield* netSleep(vm,2)}
   return 0
  }
  case 'clear':cmd(1);yield* netSleep(vm,2);return 0
  case 'home':cmd(2);yield* netSleep(vm,2);return 0
  case 'setCursor':{
   // Chaque bibliothèque a sa façon de corriger une ligne trop grande.
   let row=b&255;if(s.i2c){if(row>s.rows)row=s.rows-1}else row=Math.min(row,3,s.rows-1)
   cmd(128|(a&255)+((s.i2c?[0,64,20,84]:[0,64,s.cols,64+s.cols])[row]??0));return 0
  }
  case 'noDisplay':case 'display':flag('display',4,op==='display');return 0
  case 'noCursor':case 'cursor':case 'cursor_on':case 'cursor_off':flag('display',2,op==='cursor'||op==='cursor_on');return 0
  case 'noBlink':case 'blink':case 'blink_on':case 'blink_off':flag('display',1,op==='blink'||op==='blink_on');return 0
  case 'scrollDisplayLeft':cmd(0x18);return 0
  case 'scrollDisplayRight':cmd(0x1C);return 0
  case 'leftToRight':case 'rightToLeft':flag('mode',2,op==='leftToRight');return 0
  case 'autoscroll':case 'noAutoscroll':flag('mode',1,op==='autoscroll');return 0
  case 'createChar':case 'load_custom_character':{
   if(!Array.isArray(b))throw Error('createChar() attend un numéro, puis un tableau de huit octets.')
   cmd(64|(a&7)<<3);for(let i=0;i<8;i++)data(b[i]??0);return 0
  }
  case 'command':cmd(a);return 0
  case 'write':{const list=typeof a==='number'?[a]:Array.isArray(a)?a.slice(0,b??a.length):lcdText(String(a));for(const c of list)data(c);return list.length}
  case 'print':case 'printstr':{const list=Array.isArray(a)?a:lcdText(String(a??''));for(const c of list)data(c);return list.length}
 }
 if(s.i2c)switch(op){
  case 'backlight':case 'noBacklight':case 'setBacklight':s.light=op==='backlight'||op==='setBacklight'&&a?8:0;if(part)lcdLight(vm,part,s.light);return 0
 }
 noMethod(s.i2c?'LiquidCrystal_I2C':'LiquidCrystal',op)
}

// ── TM1637 : quatre chiffres ───────────────────────────────────────────
const tmDigits=[63,6,91,79,102,109,125,7,127,111,119,124,57,94,121,113]
function tmPart(vm,s){
 const net=vm.port;if(s.net===net.root&&s.net)return s.part
 const ok=parts.filter(p=>['tm','tmDP'].includes(p.type)&&peripheralReady(p,net)&&signalPin(p,'CLK',net)===s.clk&&signalPin(p,'DIO',net)===s.dio)
 if(ok.length!==1)throw Error('Vérifie l’adresse ou le brochage de l’afficheur.')
 s.net=net.root;return s.part=ok[0]
}
function tmNumber(base,num,dots,zero,length,pos){
 let minus=base<0;const step=Math.abs(base),out=[0,0,0,0];num&=65535
 if(num===0&&!zero)out[length-1]=tmDigits[0]
 else for(let i=length-1;i>=0;i--){
  const d=num%step
  if(d===0&&num===0&&!zero)out[i]=0;else out[i]=tmDigits[d]
  if(d===0&&num===0&&minus){out[i]=64;minus=false}
  num=Math.trunc(num/step)
  if(!i&&dots)for(let k=0;k<4;k++)out[k]|=dots<<k&128
 }
 return [out.slice(0,length),length,pos]
}
function tmMethod(vm,s,op,args){
 const [a,b,c,d,e]=args,send=(list,length=4,pos=0)=>{
  const part=tmPart(vm,s);s.at=part.id
  if(!Array.isArray(list))throw Error('setSegments() attend un tableau d’octets.')
  tmSend(vm,part,list.slice(0,length).map(v=>v&255),pos&3,s.b&15)
  if(!(s.b&8))partTip(vm,part.id,'Cet afficheur reste éteint : ajoute setBrightness(7) dans setup().');else vm.tips?.delete(part.id)
  return 0
 }
 switch(op){
  case 'setBrightness':s.b=a&7|(b??1?8:0);return 0
  case 'setSegments':return send(a,b,c)
  case 'clear':return send([0,0,0,0])
  case 'showNumberDec':return send(...tmNumber(a<0?-10:10,Math.abs(a),0,b,c??4,d??0))
  case 'showNumberDecEx':return send(...tmNumber(a<0?-10:10,Math.abs(a),b??0,c,d??4,e??0))
  case 'showNumberHexEx':return send(...tmNumber(16,a,b??0,c,d??4,e??0))
  case 'encodeDigit':return tmDigits[a&15]
  case 'init':case 'begin':tmPart(vm,s);return 0
 }
 noMethod('TM1637Display',op)
}

// ── Adafruit_SSD1306 ───────────────────────────────────────────────────
function oledMethod(vm,s,op,args){
 if(s.spi)throw Error('L’écran OLED du studio se branche en I²C : Adafruit_SSD1306 ecran(128, 64, &Wire, -1).')
 s.id??=oledOp([0,'new',s.w,s.h],vm)
 if(op==='getBuffer')return oledMemory(vm,s.id)
 if(op==='getTextBounds'){const [t,x,y,...to]=args;oledBounds(vm,s.id,t,x,y).forEach((v,i)=>to[i]?.set?.(v));return 0}
 if(op==='begin'&&s.bus)return onBus(vm,s.bus,()=>{ownWire(vm);return oledOp([s.id,op,...args],vm)})
 return onBus(vm,s.bus,()=>oledOp([s.id,op,...args.map(a=>a?.get&&!Array.isArray(a)?a.get():a)],vm))
}

function* panelMethod(vm,o,op,args){
 const s=o.s
 switch(o.cls){
  case 'Adafruit_NeoPixel':return neoMethod(vm,s,op,args)
  case 'DHT':return yield* dhtMethod(vm,s,op,args)
  case 'DHT_Unified':case 'DhtTemperature':case 'DhtHumidity':return yield* dhtUnified(vm,o,op,args)
  case 'LiquidCrystal':case 'LiquidCrystal_I2C':return yield* lcdMethod(vm,s,op,args)
  case 'TM1637Display':return tmMethod(vm,s,op,args)
  case 'Adafruit_SSD1306':return oledMethod(vm,s,op,args)
  default:return busMethod(vm,o,op,args)
 }
}
