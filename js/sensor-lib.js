// Capteurs et horloges en C++ : OneWire, DallasTemperature, HX711, RTClib, MPU6050, BMP180 et IRremote.
// Chaque classe parle à la pièce du montage par son vrai bus : un fil oublié se voit comme sur la carte.

// ── 1-Wire et DS18B20 ──────────────────────────────────────────────────
// Adresse d'une sonde : famille 0x28, six octets tirés de son nom, puis la somme de contrôle.
function crc8One(list){let c=0;for(let b of list)for(let k=0;k<8;k++,b>>=1){const mix=(c^b)&1;c>>=1;if(mix)c^=0x8c}return c}
function oneRom(id){
 let h=2166136261;const out=[0x28];for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619)
 for(let k=0;k<6;k++){h=Math.imul(h^k+1,16777619);out.push(h>>>24)}
 return [...out,crc8One(out)]
}
const oneProbes=(vm,s)=>parts.filter(p=>p.type==='ds'&&signalPin(p,'DQ',vm.port)===s.pin&&peripheralReady(p,vm.port)).map(p=>({p,rom:oneRom(p.id)})).sort((a,b)=>a.rom[1]-b.rom[1]||a.rom[2]-b.rom[2])
// Mémoire d'une sonde : 85 °C à la mise sous tension, 12 bits. Les réglages copiés restent après une coupure.
function oneChip(vm,p){
 vm.oneChips??=new Map()
 let c=vm.oneChips.get(p.id);if(!c){const saved=[75,70,127];vm.oneChips.set(p.id,c={raw:0x550,set:[...saved],saved,done:null,next:0})}
 if(c.done!=null&&netClock(vm)>=c.done-1e-6){c.raw=c.next;c.done=null}
 return c
}
const oneBits=c=>9+(c.set[2]>>5&3)
const oneMemory=c=>{const b=[c.raw&255,c.raw>>8&255,...c.set,255,12,16];return [...b,crc8One(b)]}
const oneTake=(vm,us)=>{vm.wake=netClock(vm)+us/1000}
function oneReset(vm,s){oneTake(vm,960);s.sel=null;s.mode='';s.out=[];s.got=[];return +(oneProbes(vm,s).length>0)}
function oneWrite(vm,s,b){
 oneTake(vm,520);b&=255
 if(!s.mode){
  if(b===0xcc){s.sel=oneProbes(vm,s);s.mode='call'}
  else if(b===0x55){s.mode='rom';s.got=[]}
  else if(b===0x33){const l=oneProbes(vm,s);s.out=l.length===1?[...l[0].rom]:l.length?l[0].rom.map((_,k)=>l.reduce((x,q)=>x&q.rom[k],255)):[];s.sel=l;s.mode='call'}
  return
 }
 if(s.mode==='rom'){s.got.push(b);if(s.got.length===8){s.sel=oneProbes(vm,s).filter(q=>q.rom.every((x,k)=>x===s.got[k]));s.mode='call'}return}
 if(s.mode==='set'){s.got.push(b);if(s.got.length===3){for(const q of s.sel)oneChip(vm,q.p).set=[s.got[0],s.got[1],s.got[2]&96|31];s.mode='end'}return}
 if(s.mode!=='call')return
 s.mode='end'
 for(const {p} of s.sel||[]){
  const c=oneChip(vm,p),wide=oneBits(c)
  if(b===0x44){const step=2**(12-wide);c.next=Math.floor(Math.round((p.temperature??22)*16)/step)*step;c.done=netClock(vm)+750/step}
  if(b===0xbe)s.out=s.sel.length===1?oneMemory(c):oneMemory(c).map((x,k)=>s.sel.reduce((y,q)=>y&oneMemory(oneChip(vm,q.p))[k],x))
  if(b===0x48)c.saved=[...c.set]
  if(b===0xb8)c.set=[...c.saved]
 }
 if(b===0x4e){s.mode='set';s.got=[]}
}
// La sonde tient la ligne à 0 pendant sa mesure, puis la relâche.
const oneBit=(vm,s)=>{oneTake(vm,65);return +!(s.sel||[]).some(q=>oneChip(vm,q.p).done!=null)}
const oneRead=(vm,s)=>{oneTake(vm,520);return s.out.length?s.out.shift():255}
function oneSearch(vm,s,to){
 const list=oneProbes(vm,s).filter(q=>!s.family||q.rom[0]===s.family);oneTake(vm,960+64*195)
 if((s.next||0)>=list.length){s.next=0;return 0}
 const rom=list[s.next++].rom;if(Array.isArray(to))rom.forEach((b,k)=>{to[k]=b});return 1
}
kit.OneWire={
 make:([pin]=[])=>({pin,sel:null,mode:'',out:[],got:[],next:0}),born:(vm,s)=>{if(s.pin!=null)vm.call('pinMode',[s.pin,0])},
 types:{reset:'int',read:byte8,read_bit:'int',search:'bool'},
 statics:{crc8:[byte8,(vm,[list,n])=>crc8One(kitBuf(list).slice(0,n))]},
 run(vm,s,op,[a,b]){
  switch(op){
   case 'begin':s.pin=a;vm.call('pinMode',[a,0]);return 0
   case 'reset':return oneReset(vm,s)
   case 'select':for(const x of [0x55,...kitBuf(a).slice(0,8)])oneWrite(vm,s,x);return 0
   case 'skip':oneWrite(vm,s,0xcc);return 0
   case 'write':oneWrite(vm,s,a);return 0
   case 'write_bytes':for(const x of kitBuf(a).slice(0,b))oneWrite(vm,s,x);return 0
   case 'read':return oneRead(vm,s)
   case 'read_bytes':{const to=kitBuf(a);for(let k=0;k<b;k++)to[k]=oneRead(vm,s);return 0}
   case 'read_bit':return oneBit(vm,s)
   case 'depower':return 0
   case 'reset_search':s.next=0;s.family=0;return 0
   case 'target_search':s.next=0;s.family=a;return 0
   case 'search':return oneSearch(vm,s,kitBuf(a))
   case 'crc8':return crc8One(kitBuf(a).slice(0,b))
  }
  noMethod('OneWire',op)
 }}
kitHeads['OneWire.h']={names:{OneWire:'OneWire'}}

const dallasLost=-7040,dallasC=raw=>raw<=dallasLost?-127:f32(raw*.0078125),dallasF=raw=>raw<=dallasLost?f32(-196.6):f32(f32(raw*.0078125)*1.8+32)
const dallasWait=[94,188,375,750]
kitConst('DallasTemperature.h',{DEVICE_DISCONNECTED_C:-127,DEVICE_DISCONNECTED_F:-196.6,DEVICE_DISCONNECTED_RAW:-7040})
kit.DallasTemperature={
 make:([wire]=[])=>({wire:kitNet(wire),count:0,bits:9,wait:true,check:true,save:true}),
 types:{...Object.fromEntries('getTempC getTempF getTempCByIndex getTempFByIndex'.split(' ').map(k=>[k,'float32'])),...Object.fromEntries('getAddress isConnected validAddress validFamily verifyDeviceCount setResolution requestTemperatures requestTemperaturesByAddress requestTemperaturesByIndex isConversionComplete isParasitePowerMode getWaitForConversion getCheckForConversion readPowerSupply saveScratchPad recallScratchPad hasAlarm'.split(' ').map(k=>[k,'bool']))},
 statics:{toFahrenheit:['float32',(vm,[c])=>f32(c*1.8+32)],toCelsius:['float32',(vm,[f])=>f32((f-32)*.555555556)],rawToCelsius:['float32',(vm,[r])=>dallasC(r)],rawToFahrenheit:['float32',(vm,[r])=>dallasF(r)],millisToWaitForConversion:['int',(vm,[b])=>dallasWait[b-9]??750]},
 run:function*(vm,s,op,args){
  const [a,b]=args
  if(op==='setOneWire'){s.wire=kitNet(a);return 0}
  const w=s.wire?.s;if(!w)throw Error('DallasTemperature a besoin de son bus : OneWire fil(4); puis DallasTemperature sondes(&fil);')
  const good=r=>r&&crc8One(r.slice(0,7))===r[7]
  const pad=rom=>{ // Les neuf octets de la sonde, ou null si elle ne répond pas.
   if(!oneReset(vm,w))return null
   for(const x of [0x55,...rom.slice(0,8),0xbe])oneWrite(vm,w,x)
   const d=Array.from({length:9},()=>oneRead(vm,w));oneReset(vm,w);return d.some(x=>x)&&crc8One(d.slice(0,8))===d[8]?d:null
  }
  const address=k=>{if(k>=s.count)return null;w.next=0;w.family=0;const r=Array(8).fill(0);for(let i=0;i<=k;i++)if(!oneSearch(vm,w,r))return null;return good(r)?r:null}
  const bitsOf=rom=>{const d=pad(rom);return d?9+(d[4]>>5&3):0}
  const temp=rom=>{const d=pad(rom);if(!d)return dallasLost;const v=(d[1]<<8|d[0])<<16>>16;return v*8}
  const widen=(rom,n)=>{n=Math.max(9,Math.min(12,n));const d=pad(rom);if(!d)return false;if((d[4]>>5&3)+9!==n){oneReset(vm,w);for(const x of [0x55,...rom.slice(0,8),0x4e,d[2],d[3],n-9<<5|31])oneWrite(vm,w,x);if(s.save){oneReset(vm,w);for(const x of [0x55,...rom.slice(0,8),0x48])oneWrite(vm,w,x);oneTake(vm,20000);oneReset(vm,w)}}return true}
  const start=function*(rom,bits=s.bits){
   const most=dallasWait[bits-9]??750
   oneReset(vm,w);for(const x of rom?[0x55,...rom.slice(0,8),0x44]:[0xcc,0x44])oneWrite(vm,w,x)
   if(!s.wait)return 1
   const from=netClock(vm)
   if(!s.check){yield* kitWait(vm,most);return 1}
   while(!oneBit(vm,w)&&netClock(vm)-from<most)yield* kitWait(vm,1)
   return 1
  }
  switch(op){
   case 'begin':
    for(let k=0;k<3;k++){
     oneTake(vm,50000);yield;w.next=0;w.family=0;s.count=0
     for(const r=Array(8).fill(0);oneSearch(vm,w,r);){if(!good(r))continue;s.count++;s.bits=Math.max(s.bits,bitsOf(r))}
     if(s.count)break
    }return 0
   case 'getDeviceCount':case 'getDS18Count':return s.count
   case 'verifyDeviceCount':return true
   case 'getAddress':{const r=address(b),to=kitBuf(a);if(!r)return false;r.forEach((x,k)=>{to[k]=x});return true}
   case 'validAddress':return good(kitBuf(a))
   case 'validFamily':return [0x10,0x28,0x22,0x3b,0x42].includes(kitBuf(a)[0])
   case 'isConnected':return !!pad(kitBuf(a))
   case 'requestTemperatures':return yield* start()
   case 'requestTemperaturesByAddress':{const n=bitsOf(kitBuf(a));return n?yield* start(kitBuf(a),n):0}
   case 'requestTemperaturesByIndex':{const r=address(a);const n=r&&bitsOf(r);return n?yield* start(r,n):0}
   case 'getTemp':return temp(kitBuf(a))
   case 'getTempC':return dallasC(temp(kitBuf(a)))
   case 'getTempF':return dallasF(temp(kitBuf(a)))
   case 'getTempCByIndex':case 'getTempFByIndex':{const r=address(a),v=r?temp(r):dallasLost;return op==='getTempCByIndex'?dallasC(v):dallasF(v)}
   case 'setResolution':
    if(args.length>1){const ok=widen(kitBuf(a),b);if(ok)s.bits=Math.max(9,Math.min(12,b));return ok}
    s.bits=Math.max(9,Math.min(12,a));for(let k=0;k<s.count;k++){const r=address(k);if(r)widen(r,s.bits)}return true
   case 'getResolution':return args.length?bitsOf(kitBuf(a)):s.bits
   case 'setWaitForConversion':s.wait=!!a;return 0
   case 'getWaitForConversion':return s.wait
   case 'setCheckForConversion':s.check=!!a;return 0
   case 'getCheckForConversion':return s.check
   case 'setAutoSaveScratchPad':s.save=!!a;return 0
   case 'isConversionComplete':return !!oneBit(vm,w)
   case 'isParasitePowerMode':case 'readPowerSupply':return false
   case 'millisToWaitForConversion':return dallasWait[(a??s.bits)-9]??750
   case 'toFahrenheit':return f32(a*1.8+32)
   case 'toCelsius':return f32((a-32)*.555555556)
  }
  noMethod('DallasTemperature',op)
 }}
kitMacro('DallasTemperature.h',{DALLASTEMPLIBVERSION:'"4.1.0"'})
kitHeads['DallasTemperature.h']={with:['OneWire.h'],names:{DallasTemperature:'DallasTemperature'},types:{DeviceAddress:bytesOf(8)}}

// ── HX711 : capteur de poids, lu bit par bit ───────────────────────────
const hxPulses={128:1,64:3,32:2}
function* hxReady(vm,s,most=Infinity,step=0){const from=netClock(vm);while(vm.call('digitalRead',[s.dout])){if(netClock(vm)-from>=most)return false;yield* kitWait(vm,Math.max(step,.05))}return true}
function* hxRead(vm,s){
 if(s.sck==null)throw Error('Appelle begin(DT, SCK) avant de lire le capteur de poids.')
 yield* hxReady(vm,s);let v=0
 for(let k=0;k<24;k++){vm.call('digitalWrite',[s.sck,1]);v=v*2+vm.call('digitalRead',[s.dout]);vm.call('digitalWrite',[s.sck,0])}
 for(let k=0;k<s.gain;k++){vm.call('digitalWrite',[s.sck,1]);vm.call('digitalWrite',[s.sck,0])}
 yield* kitWait(vm,.06);return v>=0x800000?v-0x1000000:v
}
function* hxMean(vm,s,n=10){let sum=0;for(let k=0;k<n;k++)sum+=yield* hxRead(vm,s);return Math.trunc(sum/n)}
kit.HX711={
 make:()=>({dout:null,sck:null,gain:1,zero:0,scale:1}),types:{is_ready:'bool',wait_ready_retry:'bool',wait_ready_timeout:'bool',get_value:'float',get_units:'float32',get_scale:'float32'},
 run:function*(vm,s,op,[a,b,c]){
  switch(op){
   case 'begin':s.dout=a;s.sck=b;vm.call('pinMode',[b,1]);vm.call('pinMode',[a,2]);s.gain=hxPulses[c??128]||s.gain;return 0
   case 'is_ready':return !vm.call('digitalRead',[s.dout])
   case 'set_gain':s.gain=hxPulses[a]||s.gain;return 0
   case 'read':return yield* hxRead(vm,s)
   case 'read_average':return yield* hxMean(vm,s,a)
   case 'get_value':return (yield* hxMean(vm,s,a??1))-s.zero
   case 'get_units':return f32(f32((yield* hxMean(vm,s,a??1))-s.zero)/s.scale)
   case 'tare':s.zero=yield* hxMean(vm,s,a);return 0
   case 'set_scale':s.scale=a??1;return 0
   case 'get_scale':return s.scale
   case 'set_offset':s.zero=a??0;return 0
   case 'get_offset':return s.zero
   case 'wait_ready':yield* hxReady(vm,s,Infinity,a||0);return 0
   case 'wait_ready_retry':return yield* hxReady(vm,s,(a??3)*(b||.05),b||0)
   case 'wait_ready_timeout':return yield* hxReady(vm,s,a??1000,b||0)
   case 'power_down':vm.call('digitalWrite',[s.sck,0]);vm.call('digitalWrite',[s.sck,1]);return 0
   case 'power_up':vm.call('digitalWrite',[s.sck,0]);return 0
  }
  noMethod('HX711',op)
 }}
kitHeads['HX711.h']={names:{HX711:'HX711'}}

// ── Registres d'une pièce I²C ──────────────────────────────────────────
// Lit n octets à partir d'un registre. null si personne ne répond à cette adresse.
function busRead(vm,bus,address,reg,n){return onBus(vm,bus,()=>{
 ownWire(vm);vm.call('Wire.beginTransmission',[address]);vm.call('Wire.write',[reg]);if(vm.call('Wire.endTransmission',[1]))return null
 vm.call('Wire.requestFrom',[address,n]);const out=[];while(out.length<n&&vm.call('Wire.available',[]))out.push(vm.call('Wire.read',[])&255);return out.length===n?out:null
})}
function busWrite(vm,bus,address,reg,...data){return onBus(vm,bus,()=>{ownWire(vm);vm.call('Wire.beginTransmission',[address]);for(const x of [reg,...data])vm.call('Wire.write',[x]);return !vm.call('Wire.endTransmission',[1])})}
const busStart=(vm,bus)=>{if(!bus||bus.s.n===0)onBus(vm,null,()=>{if(!vm.wire)vm.call('Wire.begin',[])})}

// ── RTClib : DateTime, TimeSpan et horloges ────────────────────────────
const dtEpoch=946684800,dtMonths='JanFebMarAprMayJunJulAugSepOctNovDec',dtDays='SunMonTueWedThuFriSat'
const dtTwo=n=>String(n).padStart(2,'0')
const dtFrom=t=>{const d=new Date(t*1000);return {$:'DateTime',yOff:d.getUTCFullYear()-2000,m:d.getUTCMonth()+1,d:d.getUTCDate(),hh:d.getUTCHours(),mm:d.getUTCMinutes(),ss:d.getUTCSeconds()}}
const dtUnix=o=>Date.UTC(2000+o.yOff,o.m-1,o.d,o.hh,o.mm,o.ss)/1000
const dtValid=o=>{if(o.yOff>=100||o.m<1||o.m>12||o.d<1||o.hh>23||o.mm>59||o.ss>59)return false;const x=dtFrom(dtUnix(o));return x.d===o.d&&x.m===o.m}
const dtDay=o=>new Date(dtUnix(o)*1000).getUTCDay()
function dtMake(v,ts){
 if(!v.length)return dtFrom(dtEpoch)
 const word=k=>ts[k]?.k==='string'||Array.isArray(v[k])?cppText(v[k]):null,a=word(0)
 if(v[0]?.$==='DateTime')return {...v[0]}
 if(a!=null&&v.length>1){const b=word(1);return {$:'DateTime',yOff:+a.slice(9,11),m:Math.floor(dtMonths.indexOf(a.slice(0,3))/3)+1,d:+a.slice(4,6),hh:+b.slice(0,2),mm:+b.slice(3,5),ss:+b.slice(6,8)}}
 if(a!=null){const m=a.match(/^20(\d\d)-(\d\d)-(\d\d)(?:T(\d\d):(\d\d):(\d\d))?/);if(!m)throw Error('Écris la date comme ceci : DateTime("2026-01-31T12:00:00").');return {$:'DateTime',yOff:+m[1],m:+m[2],d:+m[3],hh:+(m[4]||0),mm:+(m[5]||0),ss:+(m[6]||0)}}
 if(v.length===1)return dtFrom(v[0])
 if(v.length<3)throw Error('DateTime attend au moins l’année, le mois et le jour.')
 return {$:'DateTime',yOff:v[0]>=2000?v[0]-2000:v[0],m:v[1],d:v[2],hh:v[3]||0,mm:v[4]||0,ss:v[5]||0}
}
function dtWrite(o,buf){
 const s=cppText(buf),pm=/ap/i.test(s),h=pm?o.hh%12||12:o.hh,day=dtDays.substr(dtDay(o)*3,3),month=dtMonths.substr(o.m*3-3,3)
 const out=s.replace(/hh|mm|ss|DDD|DD|MMM|MM|YYYY|YY|AP|ap/g,k=>({hh:dtTwo(h),mm:dtTwo(o.mm),ss:dtTwo(o.ss),DDD:day,DD:dtTwo(o.d),MMM:month,MM:dtTwo(o.m),YYYY:String(2000+o.yOff),YY:dtTwo(o.yOff),AP:o.hh<12?'AM':'PM',ap:o.hh<12?'am':'pm'})[k])
 for(let k=0;k<out.length;k++)buf[k]=out.charCodeAt(k)
 return buf
}
const dtStamp=(o,k)=>{const d=[2000+o.yOff,dtTwo(o.m),dtTwo(o.d)].join('-'),t=[dtTwo(o.hh),dtTwo(o.mm),dtTwo(o.ss)].join(':');return k===1?t:k===2?d:d+'T'+t}
const spanOf=n=>({$:'TimeSpan',_seconds:Math.trunc(n)|0}),spanText=o=>o._seconds
const natives=(list,type)=>Object.entries(list).map(([name,f])=>[name,{name,native:f,type}])
const orders=(of,cls)=>Object.fromEntries(['<','>','<=','>=','==','!='].map(op=>[op,{t:cppTypes.bool,f:(a,b)=>{const x=of(a),y=of(b);return +(op==='<'?x<y:op==='>'?x>y:op==='<='?x<=y:op==='>='?x>=y:op==='=='?x===y:x!==y)}}]))
const dateStruct=()=>({name:'DateTime',fields:[['yOff'],['m'],['d'],['hh'],['mm'],['ss']].map(([name])=>({name,type:byte8})),ctors:[],
 methods:new Map([...natives({year:o=>2000+o.yOff,month:o=>o.m,day:o=>o.d,hour:o=>o.hh,twelveHour:o=>o.hh%12||12,minute:o=>o.mm,second:o=>o.ss,dayOfTheWeek:dtDay},cppTypes.int),
  ...natives({isPM:o=>+(o.hh>=12),isValid:o=>+dtValid(o)},cppTypes.bool),...natives({unixtime:dtUnix,secondstime:o=>dtUnix(o)-dtEpoch},cppTypes.ulong),
  ...natives({toString:(o,[buf])=>dtWrite(o,kitBuf(buf))},cppTypes.chars),...natives({timestamp:(o,[k])=>dtStamp(o,k)},cppTypes.string)]),
 consts:{TIMESTAMP_FULL:0,TIMESTAMP_TIME:1,TIMESTAMP_DATE:2},
 native:{name:'DateTime',make:dtMake,from:true,ops:{...orders(dtUnix),
  '+':{t:kitObj('DateTime'),f:(a,b)=>dtFrom(dtUnix(a)+spanText(b))},
  '-':{t:(a,b)=>kitObj(b.name==='DateTime'?'TimeSpan':'DateTime'),f:(a,b)=>b.$==='DateTime'?spanOf(dtUnix(a)-dtUnix(b)):dtFrom(dtUnix(a)-spanText(b))}}}})
const spanStruct=()=>({name:'TimeSpan',fields:[{name:'_seconds',type:cppTypes.long}],ctors:[],
 methods:new Map([...natives({days:o=>Math.trunc(o._seconds/86400),hours:o=>Math.trunc(o._seconds/3600)%24,minutes:o=>Math.trunc(o._seconds/60)%60,seconds:o=>o._seconds%60},cppTypes.int),...natives({totalseconds:o=>o._seconds},cppTypes.long)]),
 native:{name:'TimeSpan',make:v=>v[0]?.$==='TimeSpan'?{...v[0]}:v.length>1?spanOf(v[0]*86400+v[1]*3600+(v[2]||0)*60+(v[3]||0)):spanOf(v[0]||0),from:true,
  ops:{'+':{t:kitObj('TimeSpan'),f:(a,b)=>spanOf(a._seconds+b._seconds)},'-':{t:kitObj('TimeSpan'),f:(a,b)=>spanOf(a._seconds-b._seconds)}}}})
const toBcd=n=>n+6*Math.floor(n/10),fromBcd=n=>n-6*(n>>4)
const rtcTypes={begin:'bool',now:kitObj('DateTime'),isrunning:'bool',initialized:'bool',lostPower:'bool',getTemperature:'float32',alarmFired:'bool',setAlarm1:'bool',setAlarm2:'bool',isEnabled32K:'bool',getAlarm1:kitObj('DateTime'),getAlarm2:kitObj('DateTime'),readnvram:'int'}
// Les deux horloges I²C partagent l'adresse 0x68 et leurs sept premiers registres.
function* clockRun(vm,s,op,args,precise){
 const [a,b,c]=args,read=(r,n=1)=>busRead(vm,s.bus,104,r,n),write=(r,...d)=>busWrite(vm,s.bus,104,r,...d)
 switch(op){
  case 'begin':s.bus=kitNet(a);busStart(vm,s.bus);return !!read(0)
  case 'now':{const r=read(0,7);if(!r)return dtFrom(dtEpoch);return {$:'DateTime',yOff:fromBcd(r[6]),m:fromBcd(r[5]&127),d:fromBcd(r[4]),hh:fromBcd(r[2]),mm:fromBcd(r[1]),ss:fromBcd(r[0]&127)}}
  case 'adjust':{const o=a;write(0,toBcd(o.ss),toBcd(o.mm),toBcd(o.hh),precise?dtDay(o)||7:0,toBcd(o.d),toBcd(o.m),toBcd(o.yOff));if(precise)write(15,(read(15)?.[0]??0)&~128);return 0}
 }
 if(!precise)switch(op){
  case 'isrunning':return !((read(0)?.[0]??128)>>7)
  case 'readSqwPinMode':return (read(7)?.[0]??0)&147
  case 'writeSqwPinMode':write(7,a);return 0
  case 'readnvram':if(args.length>1){const r=read(c+8,b)||[],to=kitBuf(a);r.forEach((x,k)=>{to[k]=x});return 0}return read(a+8)?.[0]??0
  case 'writenvram':write(a+8,...(args.length>2?kitBuf(b).slice(0,c):[b]));return 0
 }else switch(op){
  case 'lostPower':return !!((read(15)?.[0]??128)>>7)
  case 'getTemperature':{const r=read(17,2)||[0,0];return (r[0]<<24>>24)+(r[1]>>6)*.25}
  case 'disable32K':case 'enable32K':case 'writeSqwPinMode':case 'clearAlarm':case 'disableAlarm':return 0
 }
 noMethod(precise?'RTC_DS3231':'RTC_DS1307',op)
}
kit.RTC_DS1307={make:()=>({bus:null}),types:rtcTypes,run:(vm,s,op,args)=>clockRun(vm,s,op,args,false)}
kit.RTC_DS3231={make:()=>({bus:null}),types:rtcTypes,run:function*(vm,s,op,args){
 const p=op==='begin'&&parts.find(p=>p.type==='rtc');if(p)partTip(vm,p.id,'Cette horloge est un DS1307. Le programme parle à un DS3231 : l’heure marche, mais pas la température ni les alarmes. Écris RTC_DS1307.')
 return yield* clockRun(vm,s,op,args,true)
}}
// Horloge sans pièce : elle compte à partir de millis() et repart de zéro à chaque démarrage.
kit.RTC_Millis={make:()=>({at:0,unix:dtEpoch}),types:rtcTypes,run(vm,s,op,[a]){
 if(op==='begin'||op==='adjust'){s.unix=dtUnix(a);s.at=millisOf(vm);return 0}
 if(op==='now')return dtFrom(s.unix+Math.floor((millisOf(vm)-s.at)/1000))
 noMethod('RTC_Millis',op)
}}
kitConst('RTClib.h',{DS1307_OFF:0,DS1307_ON:128,DS1307_SquareWave1HZ:16,DS1307_SquareWave4kHz:17,DS1307_SquareWave8kHz:18,DS1307_SquareWave32kHz:19,DS3231_OFF:28,DS3231_SquareWave1Hz:0})
kitHeads['RTClib.h']={names:{RTC_DS1307:'RTC_DS1307',RTC_DS3231:'RTC_DS3231',RTC_Millis:'RTC_Millis',RTC_Micros:'RTC_Millis'},structs:{DateTime:dateStruct,TimeSpan:spanStruct},types:{Ds1307SqwPinMode:cppTypes.int}}

// ── Adafruit_MPU6050 ───────────────────────────────────────────────────
const mpuG=[16384,8192,4096,2048],mpuTurn=[131,65.5,32.8,16.4],mpuBit={getAccelerometerRange:[28,3,3],getGyroRange:[27,3,3],getFilterBandwidth:[26,0,7],getSampleRateDivisor:[25,0,255],getHighPassFilter:[28,0,7],getClock:[107,0,7],getCycleRate:[108,6,3]}
const mpuSet=Object.fromEntries(Object.entries(mpuBit).map(([k,v])=>['s'+k.slice(1),v]))
const mpuTo=(v,op)=>{const o=v?.$?v:v?.get?.();if(!o||typeof o!=='object')throw Error(op+'() attend des adresses : mpu.getEvent(&a, &g, &t);');return o}
const mpuVec=(x,y,z)=>({$:'sensors_vec_t',x,y,z,roll:x,pitch:y,heading:z,status:0})
function mpuEvents(vm,s){
 const r=busRead(vm,s.bus,s.at,59,14);if(!r)return null
 const w=k=>(r[k]<<8|r[k+1])<<16>>16,g=mpuG[busRead(vm,s.bus,s.at,28,1)[0]>>3&3],d=mpuTurn[busRead(vm,s.bus,s.at,27,1)[0]>>3&3],time=millisOf(vm)
 const acc=k=>f32(f32(w(k)/g)*f32(9.80665)),turn=k=>f32(f32(w(k)/d)*f32(.017453293))
 return [{version:1,sensor_id:0x651,type:1,timestamp:time,acceleration:mpuVec(acc(0),acc(2),acc(4))},{version:1,sensor_id:0x652,type:4,timestamp:time,gyro:mpuVec(turn(8),turn(10),turn(12))},{version:36,sensor_id:0x650,type:13,timestamp:time,temperature:f32(w(6)/340+36.53)}]
}
kit.Adafruit_MPU6050={
 make:()=>({bus:null,at:104}),types:{begin:'bool',getEvent:'bool',enableSleep:'bool',enableCycle:'bool',getMotionInterruptStatus:'bool',getAccelerometerSensor:'KitSensor',getGyroSensor:'KitSensor',getTemperatureSensor:'KitSensor',setGyroStandby:'bool',setAccelerometerStandby:'bool',setTemperatureStandby:'bool'},
 run:function*(vm,s,op,args,o){
  const [a,b]=args,read=r=>busRead(vm,s.bus,s.at,r,1)?.[0]??0,write=(r,...d)=>busWrite(vm,s.bus,s.at,r,...d)
  switch(op){
   case 'begin':
    s.at=typeof a==='number'?a:104;s.bus=kitNet(typeof a==='number'?b:a);busStart(vm,s.bus);if(read(117)!==0x68)return false
    write(107,1);write(25,0);write(26,0);write(27,8);write(28,0);yield* kitWait(vm,100);return true
   case 'getEvent':{const list=mpuEvents(vm,s);if(!list)return false;args.slice(0,3).forEach((to,k)=>Object.assign(mpuTo(to,op),list[k]));return true}
   case 'getAccelerometerSensor':case 'getGyroSensor':case 'getTemperatureSensor':return new NetObject('KitSensor',{mpu:s,kind:op==='getGyroSensor'?1:op==='getTemperatureSensor'?2:0})
   case 'enableSleep':write(107,read(107)&~64|(a?64:0));return true
   case 'enableCycle':write(107,read(107)&~96|(a?32:0));return true
   case 'reset':write(107,64);write(27,0);write(28,0);yield* kitWait(vm,100);return 0
   case 'setMotionDetectionThreshold':write(31,a);return 0
   case 'setMotionDetectionDuration':write(32,a);return 0
   case 'setInterruptPinLatch':case 'setInterruptPinPolarity':case 'setMotionInterrupt':case 'setI2CBypass':return 0
   case 'getMotionInterruptStatus':return false
  }
  const g=mpuBit[op],w=mpuSet[op]
  if(g)return read(g[0])>>g[1]&g[2]
  if(w){write(w[0],read(w[0])&~(w[2]<<w[1])&255|(a&w[2])<<w[1]);return 0}
  noMethod('Adafruit_MPU6050',op)
 }}
kit.KitSensor={make:()=>({}),types:{getEvent:'bool'},run(vm,s,op,[to]){
 const o=mpuTo(to,op)
 if(op==='getEvent'){const list=mpuEvents(vm,s.mpu);if(!list)return false;Object.assign(o,list[s.kind]);return true}
 if(op==='getSensor'){const name=['MPU6050_A','MPU6050_G','MPU6050_T'][s.kind];Object.assign(o,{name:Array.from({length:12},(_,k)=>name.charCodeAt(k)||0),version:1,sensor_id:[0x651,0x652,0x650][s.kind],type:[1,4,13][s.kind],min_delay:0,...[{min_value:f32(-156.9064),max_value:f32(156.9064),resolution:f32(.061)},{min_value:f32(-34.906585),max_value:f32(34.906585),resolution:f32(5.32632e-4)},{min_value:-40,max_value:105,resolution:f32(.00294)}][s.kind]});return 0}
 noMethod('Adafruit_Sensor',op)
}}
const mpuList=(prefix,names,from=0)=>names.split(' ').forEach((n,k)=>{kitConst('Adafruit_MPU6050.h',{[prefix+n]:k+from})})
mpuList('MPU6050_RANGE_','2_G 4_G 8_G 16_G');mpuList('MPU6050_RANGE_','250_DEG 500_DEG 1000_DEG 2000_DEG')
mpuList('MPU6050_BAND_','260_HZ 184_HZ 94_HZ 44_HZ 21_HZ 10_HZ 5_HZ');mpuList('MPU6050_HIGHPASS_','DISABLE 5_HZ 2_5_HZ 1_25_HZ 0_63_HZ UNUSED HOLD')
mpuList('MPU6050_CYCLE_','1_25_HZ 5_HZ 20_HZ 40_HZ');kitConst('Adafruit_MPU6050.h',{MPU6050_I2CADDR_DEFAULT:104,SENSORS_GRAVITY_STANDARD:9.80665,SENSORS_GRAVITY_EARTH:9.80665,SENSORS_DPS_TO_RADS:.017453293,SENSORS_RADS_TO_DPS:57.29577793})
kitHeads['Adafruit_MPU6050.h']={names:{Adafruit_MPU6050:'Adafruit_MPU6050',Adafruit_Sensor:'KitSensor'},types:Object.fromEntries('accel_range gyro_range bandwidth highpass cycle_rate clock_select'.split(' ').map(k=>['mpu6050_'+k+'_t',cppTypes.int]))}

// ── BMP180 (Adafruit_BMP085) ───────────────────────────────────────────
// Réglages d'usine de l'exemple de la fiche technique Bosch, partagés avec la pièce du montage (buses.js).
const baroCal=[408,-72,-14383,32741,32757,23153,6190,4,-32768,-8711,2868]
const baroShr=(v,n)=>Math.floor(v/2**n)
const baroB5=ut=>{const x=baroShr((ut-baroCal[5])*baroCal[4],15);return x+Math.trunc(baroCal[9]*2048/(x+baroCal[10]))}
const baroTemp=ut=>baroShr(baroB5(ut)+8,4)/10
function baroPa(ut,up,oss){
 const [ac1,ac2,ac3,ac4,,,b1,b2]=baroCal,b6=baroB5(ut)-4000,square=baroShr(b6*b6,12)
 const b3=Math.trunc(((ac1*4+baroShr(b2*square,11)+baroShr(ac2*b6,11))*2**oss+2)/4)
 const b4=baroShr(ac4*(baroShr(baroShr(ac3*b6,13)+baroShr(b1*square,16)+2,2)+32768),15),b7=(up-b3)*Math.floor(50000/2**oss)
 const p=b7<0x80000000?Math.trunc(b7*2/b4):Math.trunc(b7/b4)*2,x=baroShr(baroShr(p,8)**2*3038,16)
 return p+baroShr(x+baroShr(-7357*p,16)+3791,4)
}
// La pièce rend la mesure brute qui redonne sa température ou sa pression.
function baroRaw(p,command){
 const seek=(f,want,top)=>{let a=0,b=top;while(a<b){const m=a+b>>1;if(f(m)<want)a=m+1;else b=m}return a}
 const ut=seek(baroTemp,Math.max(-40,Math.min(85,p.temperature??22)),65535)
 if(command===0x2e)return [ut>>8,ut&255,0]
 const oss=command>>6&3,up=seek(v=>baroPa(ut,v,oss),Math.max(300,Math.min(1100,p.value??1013))*100,2**(16+oss)-1)*2**(8-oss)
 return [up>>>16&255,up>>>8&255,up&255]
}
kit.Adafruit_BMP085={
 make:()=>({bus:null,over:3,ok:false}),types:{begin:'bool',readTemperature:'float32',readAltitude:'float32'},
 run:function*(vm,s,op,[a,b]){
  const read=(r,n)=>busRead(vm,s.bus,119,r,n)||Array(n).fill(0),ask=function*(c,ms){busWrite(vm,s.bus,119,0xf4,c);yield* kitWait(vm,ms)}
  if(op==='begin'){s.bus=kitNet(typeof a==='number'?b:a);s.over=typeof a==='number'?Math.min(3,a):3;busStart(vm,s.bus);return s.ok=read(0xd0,1)[0]===0x55}
  const raw=function*(){yield* ask(0x2e,5);const r=read(0xf6,2);return r[0]<<8|r[1]}
  const pressure=function*(){const ut=yield* raw();yield* ask(0x34|s.over<<6,[5,8,14,26][s.over]);const r=read(0xf6,3);return baroPa(ut,(r[0]*65536+r[1]*256+r[2])>>8-s.over,s.over)}
  if(!['readTemperature','readPressure','readAltitude','readSealevelPressure','readRawTemperature'].includes(op))noMethod('Adafruit_BMP085',op)
  if(!s.ok)return 0
  switch(op){
   case 'readRawTemperature':return yield* raw()
   case 'readTemperature':return f32(baroTemp(yield* raw()))
   case 'readPressure':return yield* pressure()
   case 'readAltitude':return f32(44330*(1-Math.pow(f32(f32(yield* pressure())/(a??101325)),.1903)))
   case 'readSealevelPressure':return Math.trunc(f32(yield* pressure())/Math.pow(1-(a||0)/44330,5.255))
  }
 }}
kitConst('Adafruit_BMP085.h',{BMP085_ULTRALOWPOWER:0,BMP085_STANDARD:1,BMP085_HIGHRES:2,BMP085_ULTRAHIGHRES:3})
kitHeads['Adafruit_BMP085.h']={names:{Adafruit_BMP085:'Adafruit_BMP085'}}

// ── IRremote : la télécommande envoie du NEC, adresse 0 ────────────────
// Codes des petites télécommandes à 21 touches. Touches du studio : 1 à 9, puis marche, moins, plus.
const irCodes=[0,12,24,94,8,28,90,66,82,74,69,21,70],irFlip=n=>{let r=0;for(let k=0;k<32;k++)r=r*2+(Math.floor(n/2**k)&1);return r}
function irListen(vm,s,pin){
 if(pin!=null)s.pin=pin;if(s.pin==null)throw Error('Indique la broche du récepteur : IrReceiver.begin(2);')
 if(!parts.some(p=>p.type==='ir'&&signalPin(p,'DAT',vm.port)===s.pin&&peripheralReady(p,vm.port)))vm.log?.push({t:vm.now,text:'Aucun récepteur infrarouge alimenté sur la broche '+s.pin+'.\n'})
 vm.call('pinMode',[s.pin,0]);s.on=true;s.frame=null;s.press=null
 // La ligne passe à 0 quand une touche est tenue. Une trame dure 68 ms, puis une répétition arrive toutes les 108 ms.
 vm.attach(s.pin,1,()=>{const low=!vm.call('digitalRead',[s.pin]),key=parts.find(p=>p.type==='remote'&&p.value)?.value;if(low&&key)s.press={key,next:vm.now+68,first:true,end:null};else if(!low&&s.press)s.press.end=vm.now},'IRremote')
}
function irDecode(vm,s,o){
 if(!s.on)return false
 if(s.frame)return true
 const now=netClock(vm),p=s.press;if(!p||now<p.next)return false
 if(!p.first&&p.end!=null&&p.end<p.next){s.press=null;return false}
 const command=irCodes[p.key]??p.key,raw=(255-command)*16777216+command*65536+0xff00
 Object.assign(o.decodedIRData,{protocol:7,address:0,command,extra:0,decodedRawData:p.first?raw:0,numberOfBits:p.first?32:0,flags:p.first?0:1})
 s.frame={...o.decodedIRData,value:p.first?irFlip(raw):0xffffffff}
 while(p.next<=now)p.next+=108
 p.first=false;return true
}
const irFields=['protocol','address','command','extra','decodedRawData','numberOfBits','flags'],irData=()=>({$:'IRData',...Object.fromEntries(irFields.map(k=>[k,0]))})
const irStruct=()=>({name:'IRData',fields:irFields.map(name=>({name,type:name==='decodedRawData'?cppTypes.ulong:{k:'int',bits:16,un:1}})),methods:new Map(),ctors:[]})
const irList='NEC/NEC2/Onkyo/Apple, Panasonic/Kaseikyo, Denon/Sharp, Sony, RC5, RC6, LG, JVC, Samsung, FAST, Whynter, Lego Power Functions, Bosewave, MagiQuest, Universal Pulse Distance Width, Hash '
kit.IRrecv={
 make:([pin]=[])=>({pin,on:false,frame:null,press:null,decodedIRData:irData()}),shown:['decodedIRData'],types:{decode:'bool',available:'bool',isIdle:'bool',printIRResultShort:'bool',getProtocolString:'string'},
 run(vm,s,op,args,o){
  const [a]=args,d=o.decodedIRData
  switch(op){
   case 'begin':irListen(vm,s,a);return 0
   case 'enableIRIn':case 'start':case 'startTimer':case 'restartTimer':irListen(vm,s);return 0
   case 'decode':{const ok=irDecode(vm,s,o),to=a==null?null:a.$?a:a.get?.();if(ok&&to)Object.assign(to,{decode_type:7,value:s.frame.value,address:0,command:d.command,bits:s.frame.numberOfBits,repeat:d.flags&1,rawlen:s.frame.numberOfBits?68:4});return ok}
   case 'available':return irDecode(vm,s,o)
   case 'resume':s.frame=null;return 0
   case 'stop':case 'stopTimer':case 'disableIRIn':case 'end':s.on=false;if(s.pin!=null)vm.detach(s.pin);return 0
   case 'isIdle':return !s.press
   case 'getProtocolString':return d.protocol===7?'NEC':'UNKNOWN'
   case 'printIRResultShort':case 'printIRResultMinimal':vm.call('Serial.println',['Protocol=NEC Address=0x0 Command=0x'+d.command.toString(16).toUpperCase()+(d.flags&1?' Repeat gap=40000us':' Raw-Data=0x'+d.decodedRawData.toString(16).toUpperCase()+' 32 bits LSB first')]);return true
   case 'printIRSendUsage':vm.call('Serial.println',['Send with: IrSender.sendNEC(0x0, 0x'+d.command.toString(16).toUpperCase()+', <numberOfRepeats>);']);return 0
   case 'printActiveIRProtocols':vm.call('Serial.print',[irList]);return 0
   case 'setReceivePin':s.pin=a;return 0
   case 'blink13':case 'setLEDFeedback':case 'registerReceiveCompleteCallback':return 0
  }
  noMethod('IRrecv',op)
 }}
kit.IRsend={make:()=>({}),run(vm,s,op){throw Error('Le studio reçoit l’infrarouge, mais n’a pas de LED infrarouge pour émettre : IrSender.'+op+'() ne marche pas ici.')}}
const irResults=()=>({name:'decode_results',fields:['value','decode_type','bits','address','command','rawlen','repeat'].map(name=>({name,type:cppTypes.ulong})),methods:new Map(),ctors:[]})
// Même ordre que decode_type_t.
'UNKNOWN PULSE_WIDTH PULSE_DISTANCE APPLE DENON JVC LG NEC NEC2 ONKYO PANASONIC KASEIKYO KASEIKYO_DENON KASEIKYO_SHARP KASEIKYO_JVC KASEIKYO_MITSUBISHI RC5 RC6 RC6A SAMSUNG SAMSUNGLG SAMSUNG48 SHARP SONY BANG_OLUFSEN BOSEWAVE LEGO_PF MAGIQUEST WHYNTER MARANTZ FAST OPENLASIR OTHER'.split(' ').forEach((n,k)=>{kitConst('IRremote.h',{[n]:k})})
kitConst('IRremote.h',{ENABLE_LED_FEEDBACK:1,DISABLE_LED_FEEDBACK:0,USE_DEFAULT_FEEDBACK_LED_PIN:0,REPEAT:0xffffffff,IRDATA_FLAGS_EMPTY:0,IRDATA_FLAGS_IS_REPEAT:1,IRDATA_FLAGS_IS_AUTO_REPEAT:2,IRDATA_FLAGS_PARITY_FAILED:4,IRDATA_FLAGS_TOGGLE_BIT:8,IRDATA_FLAGS_EXTRA_INFO:16,IRDATA_FLAGS_WAS_OVERFLOW:64,IRDATA_FLAGS_IS_MSB_FIRST:128,IRDATA_FLAGS_IS_LSB_FIRST:0})
kitHeads['IRremote.h']={names:{IRrecv:'IRrecv',IRsend:'IRsend'},structs:{decode_results:irResults,IRData:irStruct},globals:{IrReceiver:'IRrecv',IrSender:'IRsend'},types:{decode_type_t:cppTypes.int,IRDecodedRawDataType:cppTypes.ulong,IRRawDataType:cppTypes.ulong},calls:{getProtocolString:['string',(vm,[k])=>k===7?'NEC':'UNKNOWN'],printActiveIRProtocols:['void',vm=>{vm.call('Serial.print',[irList])}]}}
kitMacro('IRremote.h',{VERSION_IRREMOTE:'"4.7.1"','STR_HELPER(x)':'#x','STR(x)':'STR_HELPER(x)',MICROS_PER_TICK:50,MARK_EXCESS_MICROS:20,RECORD_GAP_MICROS:8000,NEC_KHZ:38,RAW_BUFFER_LENGTH:t=>smallChip({model:t})&&t!=='mega'?200:750,VERSION_IRREMOTE_MAJOR:4,VERSION_IRREMOTE_MINOR:7,VERSION_IRREMOTE_PATCH:1});kitMacros['IRremote.hpp']=kitMacros['IRremote.h']
kitHeads['IRremote.hpp']=kitHeads['IRremote.h'];kitConsts['IRremote.hpp']=kitConsts['IRremote.h']
