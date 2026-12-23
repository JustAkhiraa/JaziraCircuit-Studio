// ArduinoJson pour les programmes C++ : lecture, écriture et parcours d'un document, comme la version 7.
// Un objet est une Map, une liste un tableau, un nombre à virgule { n, f } : la bibliothèque distingue 21 et 21.0.

const jsonClasses=new Map(Object.entries({JsonDocument:'JsonDocument',StaticJsonDocument:'JsonDocument',DynamicJsonDocument:'JsonDocument',BasicJsonDocument:'JsonDocument',SpiRamJsonDocument:'JsonDocument',JsonObject:'JsonObject',JsonObjectConst:'JsonObject',JsonArray:'JsonArray',JsonArrayConst:'JsonArray',JsonVariant:'JsonVariant',JsonVariantConst:'JsonVariant',JsonPair:'JsonPair',JsonPairConst:'JsonPair',DeserializationError:'DeserializationError'}))
const jsonErrors=['Ok','EmptyInput','IncompleteInput','InvalidInput','NoMemory','TooDeep']
const jsonGlobals=new Set(['deserializeJson','serializeJson','serializeJsonPretty','measureJson','measureJsonPretty','copyArray','serialized','DeserializationOption.Filter','DeserializationOption.NestingLimit'])
const jsonType=cls=>({k:'json',cls})
const jsonFloat=(n,small)=>({n:small?Math.fround(n):n,f:small?32:64})
const isJsonNumber=v=>typeof v==='number'||v?.f>0
const jsonCopy=v=>v instanceof Map?new Map([...v].map(([k,x])=>[k,jsonCopy(x)])):Array.isArray(v)?v.map(jsonCopy):v
const jsonPlain=v=>v instanceof Map?Object.fromEntries([...v].map(([k,x])=>[k,jsonPlain(x)])):Array.isArray(v)?v.map(jsonPlain):v?.f?v.n:v?.raw??v??null

// ── Valeur ou emplacement dans un document ─────────────────────────────
class JsonRef{
 // « box » porte la valeur d'un document, d'un objet ou d'une liste. Sinon la place est « key » dans « host ».
 constructor(cls,box,host,key){for(const [k,v] of Object.entries({cls,box,host,key}))Object.defineProperty(this,k,{value:v,writable:true})}
 get value(){
  if(this.box)return this.box.v??null
  const h=this.host.value
  return (h instanceof Map&&typeof this.key==='string'?h.get(this.key):Array.isArray(h)&&typeof this.key==='number'?h[this.key]:null)??null
 }
 // Contenant prêt à recevoir : créé s'il manque. Un JsonObject vide (jamais relié) n'en crée pas.
 holder(list){
  const v=this.value
  if(v===null){
   if(this.cls==='JsonObject'||this.cls==='JsonArray')return null
   return this.set(list?[]:new Map())
  }
  return list===Array.isArray(v)&&typeof v==='object'&&!v.f?v:null
 }
 set(v){
  if(this.box){
   if(this.cls==='JsonDocument'||this.cls==='JsonVariant'){this.box.v=v;return v}
   const old=this.box.v;if(!old)return null // Objet relié : on remplace son contenu, pas sa place.
   if(old instanceof Map&&v instanceof Map){const c=[...v];old.clear();for(const [k,x] of c)old.set(k,x)}else if(Array.isArray(old)&&Array.isArray(v))old.splice(0,old.length,...v)
   return old
  }
  const h=this.host.holder(typeof this.key==='number')
  if(!h)return null
  if(Array.isArray(h)){while(h.length<this.key)h.push(null);h[this.key]=v}else h.set(this.key,v)
  return v
 }
 at(key){return new JsonRef('JsonVariant',null,this,key)}
 bound(cls){const v=this.value;return new JsonRef(cls,{v:cls==='JsonObject'?v instanceof Map?v:null:Array.isArray(v)?v:null})}
 fits(t){
  const v=this.value
  if(t.k==='json')return t.cls==='JsonObject'?v instanceof Map:t.cls==='JsonArray'?Array.isArray(v):v!==null
  if(t.k==='string'||t.k==='arr'&&t.of.ch)return typeof v==='string'
  if(t.k==='float')return isJsonNumber(v)
  if(t.k==='int')return t.bool?typeof v==='boolean':typeof v==='number'&&(!t.un||v>=0)&&(!t.bits||Math.abs(v)<2**(t.bits-(t.un?0:1)))
  return v!==null
 }
 to(t){
  const v=this.value
  if(t.k==='json')return t.cls==='JsonObject'||t.cls==='JsonArray'?this.bound(t.cls):this
  if(t.k==='string')return typeof v==='string'?v:t.lit?'':jsonText(v)
  if(t.bool)return +jsonTrue(v)
  if(t.k==='int'||t.k==='float'){
   const n=v===true?1:v?.f?v.n:typeof v==='number'?v:typeof v==='string'?+(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(v)?.[0]||0):0
   if(t.k==='float')return t.f32?Math.fround(n):n
   const x=Math.trunc(n),max=2**((t.bits||32)-(t.un?0:1));return x>=max||x<(t.un?0:-max)?0:x // Hors limites : zéro.
  }
  return jsonNatural(this)
 }
 toJSON(){return jsonPlain(this.value)}
}
const jsonTrue=v=>v?.f?v.n!==0:typeof v==='number'?v!==0:typeof v==='boolean'?v:v!==null&&v!==undefined
const jsonNatural=r=>{if(!(r instanceof JsonRef))return r;const v=r.value;return v===null?0:v===true?1:v===false?0:v.f?v.n:typeof v==='object'?jsonText(v):v}
const jsonNew=cls=>cls==='DeserializationError'?jsonFail(0):new JsonRef(cls,{v:null})
class JsonFail{constructor(code){this.code=code}toJSON(){return jsonErrors[this.code]}}
const jsonFail=code=>new JsonFail(code)
// Valeur C++ → valeur du document, selon son type.
function jsonWrap(v,t={}){
 if(v instanceof JsonRef)return jsonCopy(v.value)
 if(v?.raw!=null||v?.f)return v
 if(t.k==='float')return jsonFloat(v,t.f32)
 if(t.bool)return !!v
 if(t.k==='arr'&&!t.of.ch)return v.map(x=>jsonWrap(x,t.of))
 if(Array.isArray(v))return cppText(v)
 if(t.k==='string')return v===0||v==null?null:String(v)
 if(typeof v==='number')return Number.isInteger(v)?v:jsonFloat(v)
 if(v&&typeof v==='object')throw Error('Cet objet ne se range pas dans un document JSON. Range ses champs un par un.')
 return v??null
}

// ── Écriture ───────────────────────────────────────────────────────────
// Neuf décimales pour un double, six pour un float, sans zéro inutile.
function jsonNumber(v){
 if(typeof v==='number')return String(v)
 let x=v.n;if(!Number.isFinite(x))return 'null'
 let places=v.f===32?6:9,max=10**places,e=0;const sign=x<0?'-':'';x=Math.abs(x)
 if(x>=1e7)while(x>=10){x/=10;e++}else if(x>0&&x<=1e-5)while(x<1){x*=10;e--}
 let whole=Math.floor(x);for(let k=whole;k>=10&&places>0;k=Math.floor(k/10)){max/=10;places--}
 let rest=(x-whole)*max,part=Math.floor(rest);part+=Math.floor((rest-part)*2)
 if(part>=max){part=0;whole++;if(e&&whole>=10){e++;whole=1}}
 while(part%10===0&&places>0){part=Math.floor(part/10);places--}
 return sign+whole+(places?'.'+String(part).padStart(places,'0'):'')+(e?'e'+e:'')
}
const jsonString=s=>'"'+s.replace(/["\\\b\f\n\r\t\0]/g,c=>({'"':'\\"','\\':'\\\\','\b':'\\b','\f':'\\f','\n':'\\n','\r':'\\r','\t':'\\t','\0':'\\u0000'})[c])+'"'
function jsonText(v,pretty=false,gap=''){
 if(v===null||v===undefined)return 'null'
 if(typeof v==='boolean')return String(v)
 if(isJsonNumber(v))return jsonNumber(v)
 if(typeof v==='string')return jsonString(v)
 if(v.raw!=null)return v.raw
 const map=v instanceof Map,items=map?[...v].map(([k,x])=>jsonString(k)+(pretty?': ':':')+jsonText(x,pretty,gap+'  ')):v.map(x=>jsonText(x,pretty,gap+'  ')),[a,b]=map?'{}':'[]'
 return !items.length?a+b:pretty?a+'\r\n'+items.map(x=>gap+'  '+x).join(',\r\n')+'\r\n'+gap+b:a+items.join(',')+b
}

// ── Lecture ────────────────────────────────────────────────────────────
// Rend { code, value, used }. Le texte peut s'arrêter en route (IncompleteInput) ou être faux (InvalidInput).
function jsonRead(text,{limit=10,filter=true}={}){
 let i=0;const stop=code=>{throw {json:code}},space=()=>{while(i<text.length&&' \t\r\n'.includes(text[i]))i++},ended=()=>i>=text.length||text[i]==='\0'
 const inside=(f,key)=>f===true?true:f instanceof Map?f.get(key)??f.get('*')??null:Array.isArray(f)?f[0]??null:null
 const word=w=>{for(const c of w){if(ended())stop(2);if(text[i]!==c)stop(3);i++}}
 function string(){
  const q=text[i++];let s=''
  while(true){
   if(ended())stop(2)
   let c=text[i++]
   if(c===q)return s
   if(c==='\\'){
    if(ended())stop(2)
    c=text[i++]
    if(c==='u'){let h=text.slice(i,i+4);if(!/^[\da-fA-F]*$/.test(h))stop(3);if(h.length<4)stop(2);i+=4;s+=String.fromCharCode(parseInt(h,16));continue}
    c=({'"':'"','\\':'\\','/':'/',b:'\b',f:'\f',n:'\n',r:'\r',t:'\t',"'":"'"})[c];if(c===undefined)stop(3)
   }
   s+=c
  }
 }
 function value(depth,f){
  space();if(ended())stop(i&&text.slice(0,i).trim()?2:1)
  const c=text[i]
  if(c==='{'||c==='['){
   if(depth>=limit)stop(5)
   i++;const map=c==='{',out=map?new Map():[],keep=f===true||(map?f instanceof Map:Array.isArray(f)),close=map?'}':']'
   space();if(ended())stop(2);if(text[i]===close){i++;return keep?out:null}
   while(true){
    let key=null
    if(map){
     space();if(ended())stop(2)
     if(text[i]==='"'||text[i]==="'")key=string();else{const m=/^[\w.+-]+/.exec(text.slice(i,i+200));if(!m)stop(3);key=m[0];i+=key.length}
     space();if(ended())stop(2);if(text[i++]!==':')stop(3)
    }
    const g=inside(f,key),x=value(depth+1,g)
    if(keep&&g!=null&&g!==false&&(g===true||x!==null))map?out.set(key,x):out.push(x)
    space();if(ended())stop(2)
    if(text[i]===close){i++;return keep?out:null}
    if(text[i++]!==',')stop(3)
   }
  }
  const pass=x=>f===true?x:null
  if(c==='"'||c==="'")return pass(string())
  if(c==='t'){word('true');return pass(true)}
  if(c==='f'){word('false');return pass(false)}
  if(c==='n'){word('null');return null}
  const m=/^[-+.\deE]+/.exec(text.slice(i,i+70))?.[0]||'';i+=m.length
  if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(m))stop(m&&ended()&&/[-+.eE]$/.test(m)?2:3)
  const n=Number(m);return pass(/[.eE]/.test(m)||Math.abs(n)>1.8e19?jsonFloat(n,m.replace(/[eE].*|\D/g,'').length<7):n)
 }
 try{const v=value(0,filter);return {code:0,value:v,used:i}}catch(e){if(e?.json==null)throw e;return {code:e.json,value:null,used:i}}
}
// Lecture directe d'un flux : port série, liaison Wi-Fi, paquet. Elle attend la suite, au plus le délai du flux.
function* jsonStream(vm,o,opts){
 if(o.cls==='File'){const h=o.s,text=h.open&&!h.dir&&h.read?webBody(h.data.slice(h.pos)):'',r=jsonRead(text,opts);h.pos+=rawBytes(text.slice(0,r.used)).length;return r}
 const s=o.s,usb=o.cls==='HardwareSerial'&&!s.soft&&s.unit===0
 const look=t=>usb?vm.rx:s.end?s.end.buf:s.packet!==undefined?s.packet?.data||'':s.conn?.text(s.side,t)||'',take=(n,t)=>{if(usb)vm.rx=vm.rx.slice(n);else if(s.end)s.end.buf=s.end.buf.slice(n);else if(s.packet!==undefined){if(s.packet)s.packet.data=s.packet.data.slice(n)}else s.conn?.take(s.side,t,n)}
 let last=netClock(vm),size=-1
 while(true){
  lanOf(vm).run(netClock(vm));const now=netClock(vm),text=look(now),r=jsonRead(text,opts),more=r.code===1||r.code===2||!r.code&&isJsonNumber(r.value)&&r.used===text.length
  if(!more||s.packet!==undefined||s.conn!==undefined&&(!s.conn||s.conn.ended(s.side,now))||now>=last+(s.timeout||1000)){take(r.used,now);return r}
  if(text.length>size){size=text.length;last=now}
  yield* netSleep(vm,1)
 }
}

// ── Fonctions des objets ───────────────────────────────────────────────
// Type rendu, connu avant l'exécution.
function jsonReturn(cls,op,tpl){
 if(cls==='DeserializationError')return op==='code'?cppTypes.int:cppTypes.chars
 if(cls==='JsonPair')return op==='key'?cppTypes.chars:jsonType('JsonVariant')
 if(op==='as')return tpl?.k==='json'?jsonType(tpl.cls):tpl||cppTypes.dyn
 if(op==='to')return jsonType(tpl?.cls||'JsonVariant')
 if(op==='add'&&tpl)return jsonType(tpl.cls||'JsonVariant')
 if(op==='createNestedArray')return jsonType('JsonArray')
 if(op==='createNestedObject')return jsonType('JsonObject')
 if(['set','add','isNull','containsKey','is','overflowed','garbageCollect'].includes(op))return cppTypes.bool
 return ['clear','remove','shrinkToFit'].includes(op)?cppTypes.void:cppTypes.int
}
function jsonMethod(r,op,args,types,tpl,cls){
 if(r?.get&&!(r instanceof JsonRef)&&!r.code)r=r.get()
 if(cls==='DeserializationError')return op==='code'?r.code:jsonErrors[r.code]
 if(cls==='JsonPair')return op==='key'?r.key:op==='value'?r.value:unknownJson(cls,op)
 const [a]=args,v=r.value,fresh=c=>c==='JsonArray'?[]:c==='JsonObject'?new Map():null,push=x=>{const h=r.holder(true);return h?h.push(x)-1:-1}
 switch(op){
  case 'as':return r.to(tpl)
  case 'is':return +r.fits(tpl)
  case 'to':r.set(fresh(tpl.cls));return tpl.cls==='JsonObject'||tpl.cls==='JsonArray'?r.bound(tpl.cls):r
  case 'set':return +(r.set(jsonWrap(a,types[0]))!==null||a===null)
  case 'add':{
   if(tpl){const k=push(fresh(tpl.cls)),x=k<0?new JsonRef('JsonVariant',{v:null}):r.at(k);return tpl.cls==='JsonVariant'?x:x.bound(tpl.cls)}
   return +(push(jsonWrap(a,types[0]))>=0)
  }
  case 'createNestedArray':case 'createNestedObject':{
   const c=op.slice(12)==='Array'?'JsonArray':'JsonObject',x=a==null?r.at(push(null)):r.at(cppText(a));x.set(fresh(c));return x.bound(c)
  }
  case 'isNull':return +(v===null)
  case 'size':return v instanceof Map?v.size:Array.isArray(v)?v.length:0
  case 'containsKey':return +(v instanceof Map?v.has(cppText(a)):Array.isArray(v)&&a<v.length)
  case 'remove':if(v instanceof Map)v.delete(cppText(a));else if(Array.isArray(v)&&a>=0)v.splice(a,1);return 0
  case 'clear':if(r.cls==='JsonDocument')r.box.v=null;else if(v instanceof Map)v.clear();else if(Array.isArray(v))v.length=0;else r.set(null);return 0
  case 'nesting':{const deep=x=>x instanceof Map||Array.isArray(x)?1+Math.max(0,...[...x.values()].map(deep)):0;return deep(v)}
  case 'overflowed':case 'shrinkToFit':return 0
  case 'garbageCollect':return 1
  case 'memoryUsage':case 'capacity':return jsonText(v).length
 }
 unknownJson(cls,op)
}
const unknownJson=(cls,op)=>{throw Error(cls+' n’a pas de fonction '+op+'() dans ArduinoJson.')}
// Éléments à parcourir : paires d'un objet, valeurs d'une liste.
function jsonItems(r){
 if(r?.get&&!(r instanceof JsonRef))r=r.get()
 const v=r.value
 return v instanceof Map?[...v.keys()].map(key=>({key,value:r.at(key),toJSON(){return key}})):Array.isArray(v)?v.map((_,k)=>r.at(k)):[]
}
const jsonPick=(a,b,ta,tb)=>{ // Comparaison d'une valeur du document avec une valeur du programme.
 const x=a instanceof JsonRef?a.value:jsonWrap(a,ta),y=b instanceof JsonRef?b.value:jsonWrap(b,tb),n=v=>v?.f?v.n:v
 if(isJsonNumber(x)&&isJsonNumber(y))return [n(x),n(y)]
 if(typeof x===typeof y&&typeof x!=='object')return [x,y]
 return jsonText(x)===jsonText(y)?[0,0]:[NaN,NaN]
}
function jsonCompare(op,a,b,ta,tb){
 if(a instanceof JsonFail||b instanceof JsonFail){const x=a?.code??a,y=b?.code??b;return +(op==='!='?x!==y:x===y)}
 const [x,y]=jsonPick(a,b,ta,tb)
 return +({'==':x===y,'!=':x!==y,'<':x<y,'>':x>y,'<=':x<=y,'>=':x>=y})[op]
}
