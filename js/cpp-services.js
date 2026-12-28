// Appels C++ vers les services : réseau, liaisons série, Preferences, temps et JSON.
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppServices(cx){
 const {narrow,memory,plain,isKit,packed,printed,vm,serialValue,T,make,isObj,isDate,bad,unbox,place}=cx
 // Appel réseau : il peut durer. Le programme reprend quand la réponse est là, et le reste du montage vit pendant ce temps.
 function netCalled(base,cls,op,n,sc){
  const radio=/^BLE|^BluetoothSerial|^Zigbee|^OThread/.test(cls),args=n.args.map(a=>radio&&a.k==='cast'&&a.type.k==='ptr'&&narrow(a.type.of)?memory(cx.E(a.a,sc)):radio?memory(plain(a,sc),true):plain(a,sc)),ts=args.map(a=>a.t),own=isKit(cls),word=(v,k)=>!own&&Array.isArray(v)&&!/^read(?:Bytes|BytesUntil|Payload)?$/.test(op)&&cls!=='otGetRespCmd'&&(ts[k].k==='string'||ts[k].k==='arr'&&ts[k].of.ch)?cppText(v):v
  const name=base?cls+'.'+op:cls
  return {t:base?netType(cls,op,n.args):netType(cls.split(/[._]/)[0],cls.split('.')[1]||cls),g:function*(fr){
   const o=base?base.g?yield* base.g(fr):base.f(fr):null;let v=[],call=op
   for(let k=0;k<args.length;k++)v.push(word(args[k].g?yield* args[k].g(fr):args[k].f(fr),k))
   if(base&&/^print(?:ln|f|fAll)?$/.test(op)&&cls!=='HTTPClient'){
    const byte=panelClasses.includes(cls)&&op.startsWith('print')&&ts[0]?.k==='int'&&ts[0].ch&&v[1]==null
    if(byte){v=[op==='println'?[v[0]&255,13,10]:[v[0]&255]];call='print'}
    const text=byte?'':op.startsWith('printf')?cppPrintf(cppText(v[0]),packed(args.slice(1),v.slice(1))):v.length?printed(v[0],ts[0],v[1]):''
    if(!byte)v=[text+(op==='println'?'\r\n':'')];call='print'
   }
   const from=Math.max(vm.now,vm.wake)
   try{
    const r=base?yield* netMethod(vm,o,call,v,ts):yield* netCall(vm,cls,v)
    if(vm.wake-from>=2)vm.waited(name,from,n.l)
    return r===true?1:r===false?0:r
   }catch(e){if(e instanceof Error)e.line??=n.l;throw e}
  }}
 }
 const serialReads=new Set(['available','read','peek','readString','readStringUntil','readBytes','readBytesUntil','parseInt','parseFloat','find','setTimeout'])
 function serial(op,n,sc){
  // Un fil arrive sur RX : la lecture attend les octets, comme sur la carte.
  if(serialReads.has(op)&&serialWired(vm).rx!=null)return netCalled(serialValue('Serial'),'HardwareSerial',op,n,sc)
  const args=n.args.map(a=>plain(a,sc)),out=text=>vm.call('Serial.print',[text])
  if(op==='print'||op==='println'){
   if(!args.length)return {t:T.int,f:()=>vm.call('Serial.'+op,[''])}
   return make(T.int,args,(v,base)=>{if(isObj(v)&&!isDate(args[0].t))bad('Affiche un champ de cet objet, pas l’objet entier.',n.l);const s=printed(v,args[0].t,base);vm.call('Serial.'+op,[s]);return s.length})
  }
  if(op==='printf')return make(T.int,args,(f,...v)=>{const s=cppPrintf(cppText(f),packed(args.slice(1),v));out(s);return s.length})
  if(op==='write')return make(T.int,args,(v,size)=>{if(size!==undefined){const b=(Array.isArray(v)?v:utf8(cppText(v))).slice(0,size);for(const x of b)vm.call('Serial.print',[String.fromCharCode(x&255),null,'octet']);return b.length}typeof v==='number'?vm.call('Serial.print',[String.fromCharCode(v&255),null,'octet']):out(cppText(v));return 1})
  if(op==='peek')return {t:T.int,f:()=>vm.rx.length?vm.rx.charCodeAt(0):-1}
  // Ces lectures attendent la suite du message, une seconde au plus ou le délai de setTimeout().
  if(['readStringUntil','readBytesUntil','readBytes','parseInt','parseFloat','find','readString'].includes(op)){
   const number=op==='parseInt'?/-?\d+/:/-?(?:\d+\.?\d*|\.\d+)/
   return {t:/^readString/.test(op)?T.string:op==='parseInt'?T.long:op==='parseFloat'?T.float:op==='find'?T.bool:T.int,g:function*(fr){
    const v=[];for(const a of args)v.push(a.g?yield* a.g(fr):a.f(fr))
    const code=c=>typeof c==='number'?String.fromCharCode(c&255):cppText(c),wait=vm.rxTimeout??1000
    const until=function*(done){let end=Math.max(vm.now,vm.wake)+wait,seen=vm.rx.length;while(!done(vm.rx)){const t=Math.max(vm.now,vm.wake);if(vm.rx.length!==seen){seen=vm.rx.length;end=t+wait}if(t>=end)return false;vm.wake=Math.min(end,t+2);yield}return true}
    const take=n=>{const s=vm.rx.slice(0,n);vm.rx=vm.rx.slice(n);return s},put=(to,s)=>{for(let i=0;i<s.length;i++)to[i]=s.charCodeAt(i)&255;return s.length}
    if(op==='readString'){yield* until(()=>false);return take(Infinity)}
    if(op==='readStringUntil'){const end=code(v[0]);yield* until(x=>x.includes(end));const k=vm.rx.indexOf(end),s=take(k<0?Infinity:k);if(k>=0)take(1);return s}
    if(op==='readBytes'){yield* until(x=>x.length>=v[1]);return put(v[0],take(v[1]))}
    if(op==='readBytesUntil'){const end=code(v[0]);yield* until(x=>x.includes(end)||x.length>=v[2]);const k=vm.rx.indexOf(end),n=Math.min(k<0?Infinity:k,v[2]),s=take(n);if(k===n)take(1);return put(v[1],s)}
    if(op==='find'){const w=code(v[0]);yield* until(x=>x.includes(w));const k=vm.rx.indexOf(w);take(k<0?Infinity:k+w.length);return +(k>=0)}
    yield* until(x=>{const m=x.match(number);return m&&m.index+m[0].length<x.length});const m=vm.rx.match(number);take(m?m.index+m[0].length:Infinity);return m?+m[0]:0
   }}
  }
  if(op==='setTimeout')return make(T.void,args,n=>{vm.rxTimeout=Math.max(0,+n||0);return 0})
  if(['flush','end','setDebugOutput','setRxBufferSize'].includes(op))return make(T.void,args,()=>0)
  return cx.native('Serial.'+op,n,sc)
 }
 // Preferences : petite mémoire de l'ESP32 qui survit au redémarrage. Rangée avec le projet.
 function preferences(base,op,n,sc){
  const args=n.args.map(a=>cx.E(a,sc)),kind=op.slice(3)
  const t=op.startsWith('get')?({String:T.string,Float:T.float,Double:T.float,Bool:T.bool,UInt:T.ulong,ULong:T.ulong})[kind]||T.long:op==='begin'||op==='isKey'||op==='remove'||op==='clear'?T.bool:T.int
  return make(t,[base,...args],(p,key,value)=>{
   const all=vm.port?.config?(vm.port.config.nvs??={}):(vm.nvs??={})
   if(op==='begin'){if(cppText(key).length>15)bad('Le nom d’un espace Preferences compte 15 caractères au plus.',n.l);p.space=cppText(key);p.only=!!value;all[p.space]??={};return 1}
   if(op==='end'){p.space='';return 0}
   if(!p.space)bad('Ouvre d’abord la mémoire avec begin("nom").',n.l)
   const box=all[p.space]??={},k=cppText(key)
   if(op==='clear'){all[p.space]={};vm.dirty=true;return 1}
   if(op==='isKey')return +Object.hasOwn(box,k)
   if(op==='remove'){const had=+Object.hasOwn(box,k);delete box[k];vm.dirty=true;return had}
   if(op.startsWith('put')){
    if(p.only)return 0
    if(k.length>15)bad('Une clé Preferences compte 15 caractères au plus.',n.l)
    box[k]=kind==='String'?cppFormat(value,args[1].t):value;vm.dirty=true;return kind==='String'?box[k].length:4
   }
   if(op.startsWith('get'))return Object.hasOwn(box,k)?box[k]:value??(kind==='String'?'':0)
   bad('Preferences n’a pas de fonction '+op+'().',n.l)
  })
 }
 // Date et heure : getLocalTime() peut attendre la réponse d'un serveur.
 function timed(name,n,sc){
  const args=n.args.map(a=>cx.E(a,sc))
  return {t:timeType(name),g:function*(fr){
   const v=[];for(const a of args)v.push(a.g?yield* a.g(fr):a.f(fr))
   try{return yield* timeCall(vm,name,v)}catch(e){if(e instanceof Error)e.line??=n.l;throw e}
  }}
 }
 // ArduinoJson : deserializeJson() et serializeJson() lisent et écrivent un texte, un tableau, une liaison ou un fichier.
 function jsonCalled(name,n,sc){
  const args=n.args.map(a=>a.k==='name'&&a.v==='Serial'?serialValue('Serial'):cx.E(a,sc)),ts=args.map(a=>a.t),l=n.l,to=n.args[1]
  if(name==='DeserializationOption.Filter')return make(T.dyn,args,r=>({filter:unbox(r).value}))
  if(name==='DeserializationOption.NestingLimit')return make(T.dyn,args,v=>({limit:v}))
  if(name==='serialized')return make(T.dyn,args,s=>({raw:cppText(s)}))
  if(name.startsWith('measureJson'))return make(T.int,args,r=>utf8(jsonText(unbox(r).value,name.endsWith('Pretty'))).length)
  if(name==='copyArray')return make(T.int,args,(a,b)=>{
   a=unbox(a);b=unbox(b)
   if(b instanceof JsonRef){b.set(jsonWrap(a,ts[0]));return 1}
   const list=jsonItems(a).slice(0,b.length);list.forEach((r,k)=>b[k]=r.to(ts[1].of));return list.length
  })
  if(args.length<2)bad(name+'() attend un document et une destination.',l)
  const usb=to.k==='name'&&to.v==='Serial'
  if(name==='deserializeJson'){
   const source=args[1]
   return {t:jsonType('DeserializationError'),g:function*(fr){
    const doc=unbox(args[0].g?yield* args[0].g(fr):args[0].f(fr)),rest=[];let from=unbox(source.g?yield* source.g(fr):source.f(fr)),size
    for(const a of args.slice(2)){const v=a.g?yield* a.g(fr):a.f(fr);if(typeof v==='number')size=v;else rest.push(v)}
    const opts=Object.assign({},...rest)
    let r
    if(from?.net)r=yield* jsonStream(vm,from,opts)
    else{if(from instanceof JsonRef)from=from.to(T.string);const text=Array.isArray(from)?netStr(size!=null?from.slice(0,size):from):String(from??'').slice(0,size);r=jsonRead(text,opts)}
    doc.set(r.value);return jsonFail(r.code)
   }}
  }
  const pretty=name.endsWith('Pretty'),host=ts[1].k==='string'&&!ts[1].lit?place(to,sc):null
  return {t:T.int,g:function*(fr){
   const doc=unbox(args[0].g?yield* args[0].g(fr):args[0].f(fr)),text=jsonText(doc.value,pretty),bytes=utf8(text)
   if(usb){vm.call('Serial.print',[text]);return bytes.length}
   if(host){(host.g?yield* host.g(fr):host.f(fr)).set(text);return bytes.length}
   const out=unbox(args[1].g?yield* args[1].g(fr):args[1].f(fr))
   if(out?.net){yield* netMethod(vm,out,'print',[text]);return bytes.length}
   if(Array.isArray(out)){
    const max=args[2]?args[2].g?yield* args[2].g(fr):args[2].f(fr):out.length,size=Math.min(max,out.length)
    for(let k=0;k<size;k++)out[k]=k<bytes.length?bytes[k]:0
    return Math.min(bytes.length,size)
   }
   bad(name+'() écrit dans un String, un tableau de caractères ou une liaison ouverte.',l)
  }}
 }
 Object.assign(cx,{netCalled,timed,jsonCalled,serial,preferences})
}
