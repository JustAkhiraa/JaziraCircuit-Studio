// Valeurs du C++ : types de la carte, débordements, conversions, opérateurs, et rangement en octets.
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppValues(cx){
 const {vm,tree}=cx
 const vars=vm.vars,model=vm.model??controller()?.type
 const intBits=['uno','nano','mega','tiny','latte','delta'].includes(model)?16:32
 for(const [k,v] of Object.entries(cppConstants))if(!(k in vars))vars[k]=v
 if(tree.async)Object.assign(vars,asyncBits) // HTTP_GET | HTTP_POST : un bit par méthode.
 // char sans précision : signé sur AVR, non signé sur ESP32 et ARM (vérifié sur une vraie ESP32-S3).
 const globals=new Map(),T=cppTypes,plainChar=intBits===32
 const bad=(text,l)=>{throw Object.assign(Error(text),{line:l})}
 const bitsOf=t=>t.bits||intBits
 // Rangement d'une valeur dans une variable : troncature et débordement du type.
 function wrap(v,t){
  if(typeof v!=='number')return v
  if(t.bits===64)return Number.isFinite(v)?Math.trunc(v):0
  if(t.bool)return v?1:0
  if(!Number.isInteger(v))v=Number.isFinite(v)?Math.trunc(v):0
  const b=bitsOf(t),un=t.ch?plainChar:t.un
  if(b===32)return un?v>>>0:v|0
  const m=2**b;v=((v%m)+m)%m
  return un||v<m/2?v:v-m
 }
 const isObj=v=>v&&typeof v==='object'&&v.$
 const clone=v=>Array.isArray(v)?v.map(clone):isObj(v)?Object.assign({},v,...Object.entries(v).filter(([,x])=>x&&typeof x==='object'&&!x.get).map(([k,x])=>({[k]:clone(x)}))):v
 const unbox=v=>v?.get&&!(v instanceof JsonRef)&&!v.$?v.get():v
 function convert(v,t){
  if(v instanceof JsonRef&&['int','float','string','json'].includes(t?.k))return v.to(t)
  switch(t?.k){
   case 'int':return v===true?1:v===false?0:t.bool&&typeof v==='string'?+!!v:wrap(v,t)
   case 'float':return typeof v==='string'?v:t.f32||intBits===16?Math.fround(v):Number(v)
   case 'string':if(t.ip)return ipText([v]);
    // char *p vise le tableau : écrire par p change le texte d'origine.
    if(t.lit&&Array.isArray(v))return v
    return Array.isArray(v)?cppText(v):typeof v==='number'&&!t.lit?String(v):v
   case 'obj':return clone(v)
   default:return v
  }
 }
 // Chaque expression devient { t: type, f: fonction } ou, si elle appelle une fonction du croquis, { t, g: générateur }.
 const make=(t,kids,fn)=>{
  if(!kids.some(k=>k.g)){
   const [a,b,c]=kids.map(k=>k.f)
   return {t,f:kids.length===0?()=>fn():kids.length===1?fr=>fn(a(fr)):kids.length===2?fr=>{const x=a(fr);return fn(x,b(fr))}:kids.length===3?fr=>{const x=a(fr),y=b(fr);return fn(x,y,c(fr))}:fr=>fn(...kids.map(k=>k.f(fr)))}
  }
  return {t,g:function*(fr){const v=[];for(const k of kids)v.push(k.g?yield* k.g(fr):k.f(fr));return fn(...v)}}
 }
 const constant=(v,t)=>({t,f:()=>v,v})
 const sync=(e,fr)=>{if(!e.g)return e.f(fr);const g=e.g(fr);let r;do r=g.next();while(!r.done);return r.value}
 const numeric=t=>t.k==='int'||t.k==='float'||t.k==='dyn'
 function joint(a,b){
  if(a.k==='float'||b.k==='float')return [a,b].some(t=>t.k==='float'&&!t.f32||t.k==='dyn')?T.float:T.float32
  if(a.k==='dyn'||b.k==='dyn')return T.dyn
  const x=Math.max(intBits,bitsOf(a),bitsOf(b))
  const un=+(a.un&&bitsOf(a)===x||b.un&&bitsOf(b)===x)
  return {k:'int',bits:x,un}
 }
 // Valeur d'un document JSON donnée à une fonction de la carte : le nombre ou le texte qu'elle contient.
 const plain=(n,sc)=>{const e=cx.E(n,sc);return e.t.k==='json'?make(T.dyn,[e],v=>jsonNatural(unbox(v))):e}
 const compare={'==':(a,b)=>a===b,'!=':(a,b)=>a!==b,'<':(a,b)=>a<b,'>':(a,b)=>a>b,'<=':(a,b)=>a<=b,'>=':(a,b)=>a>=b}
 const big=(a,b)=>Math.abs(a*b)>9007199254740991?Number(BigInt.asIntN(64,BigInt(Math.trunc(a))*BigInt(Math.trunc(b)))):a*b
 // Calcul entre deux valeurs, avec le type du résultat.
 function operator(op,ta,tb,l){
  // Signé avec non signé : la valeur négative devient un grand nombre positif, comme en C++ (-1 < 1u est faux).
  if((compare[op]||op==='/'||op==='%')&&ta.k==='int'&&tb.k==='int'){
   const j=joint(ta,tb)
   if(j.un&&j.bits!==64&&!(ta.un&&tb.un)){
    const [t,f]=operator(op,j,j,l);return [t,(a,b)=>f(wrap(a,j),wrap(b,j))]
   }
  }
  const points=t=>t.k==='ptr'||t.k==='arr'
  if((points(ta)||points(tb))&&![ta,tb].some(t=>t.k==='string')){
   const aim=v=>cppSpot(v)||{base:v?v:null,at:0}
   if(compare[op]&&![ta,tb].every(t=>t.k==='arr'&&t.of.ch))return [T.bool,(a,b)=>{const x=aim(a),y=aim(b),test=compare[op];return +(x.base===y.base?test(x.at,y.at):op==='!=')}]
   if(op==='-'&&points(ta)&&points(tb))return [T.int,(a,b)=>{const x=aim(a),y=aim(b);if(x.base!==y.base)bad('Ces deux pointeurs ne visent pas le même tableau.',l);return x.at-y.at}]
   if((op==='+'||op==='-')&&points(ta)&&numeric(tb))return [ta.k==='arr'?ta.of.ch?{k:'arr',of:ta.of}:{k:'ptr',of:ta.of}:ta,(a,n)=>cppMove(a,op==='-'?-n:n)]
   if(op==='+'&&points(tb)&&numeric(ta))return operator(op,tb,ta,l).map((x,k)=>k?(n,b)=>cppMove(b,n):x)
  }
  // Deux endroits d'un même texte : strchr(texte, ',') - texte donne la position.
  if(op==='-'&&[ta,tb].every(t=>t.k==='string'&&t.lit||t.k==='arr'&&t.of.ch))return [T.int,(a,b)=>{const x=cppSpot(a),y=cppSpot(b);return x&&x.base===y?.base?x.at-y.at:cppText(b).length-cppText(a).length}]
  if(compare[op]){
   const test=compare[op],textual=[ta,tb].some(t=>t.k==='string'||t.k==='arr')
   // Deux pointeurs dans le même texte se comparent par leur place.
   const spots=[ta,tb].every(t=>t.k==='string'&&t.lit||t.k==='arr'&&t.of.ch)?(a,b)=>{const x=cppSpot(a),y=cppSpot(b);return x&&y&&x.base===y.base?[x.at,y.at]:null}:null
   if(spots){const plain=operator(op,{...ta},T.string,l)[1];return [T.bool,(a,b)=>{const p=spots(a,b);return p?+test(p[0],p[1]):plain(a,b)}]}
   return [T.bool,textual?(a,b)=>a===''&&b===0||b===''&&a===0?+(op==='=='):+test(Array.isArray(a)?cppText(a):typeof a==='number'&&typeof b==='string'&&ta.ch?String.fromCharCode(a):a,Array.isArray(b)?cppText(b):typeof b==='number'&&typeof a==='string'&&tb.ch?String.fromCharCode(b):b):(a,b)=>+test(+a===a||typeof a==='string'?a:a??0,b??0)]
  }
  // Texte C + entier : on avance dans le texte (« abc » + 1 → « bc »). Avec String, c'est une mise bout à bout.
  const chars=t=>t.k==='string'&&t.lit||t.k==='arr'&&t.of.ch
  if(op==='+'&&chars(ta)&&tb.k==='int')return [T.chars,(a,n)=>Array.isArray(a)?cppMove(a,n):cppText(a).slice(n)]
  if(op==='-'&&chars(ta)&&tb.k==='int')return [T.chars,(a,n)=>Array.isArray(a)?cppMove(a,-n):bad('Ce texte ne permet pas de reculer.',l)]
  if(op==='+'&&chars(tb)&&ta.k==='int')return [T.chars,(n,b)=>Array.isArray(b)?cppMove(b,n):cppText(b).slice(n)]
  if(op==='+'&&[ta,tb].some(t=>t.k==='string'||t.k==='arr'&&t.of.ch))return [T.string,(a,b)=>{const v=cppFormat(a,ta)+cppFormat(b,tb);if(v.length>16384)bad('Texte trop long.',l);return v}]
  const t=joint(ta,tb)
  if(op==='+'&&t.k==='dyn')return [t,(a,b)=>typeof a==='string'||typeof b==='string'?cppFormat(a,ta)+cppFormat(b,tb):a+b]
  const zero=()=>bad('Division par zéro.',l)
  const f={'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':t.k!=='int'?(a,b)=>a*b:t.bits===64?big:(a,b)=>Math.abs(a*b)>9007199254740991?Math.imul(a,b):a*b,
   '/':t.k==='float'?(a,b)=>a/b:t.k==='dyn'?(a,b)=>Number.isInteger(a)&&Number.isInteger(b)?b?Math.trunc(a/b):zero():a/b:(a,b)=>b?Math.trunc(a/b):zero(),
   '%':(a,b)=>b?a%b:zero(),'&':(a,b)=>a&b,'|':(a,b)=>a|b,'^':(a,b)=>a^b,'<<':(a,b)=>a*2**b,'>>':(a,b)=>Math.floor(a/2**b)}[op]
  if('%&|^'.includes(op)||op==='<<'||op==='>>'){
   if(t.k==='float')bad('L’opérateur '+op+' demande des nombres entiers.',l)
   const rt=op==='<<'||op==='>>'?joint(ta,{k:'int',bits:0,un:0}):t
   // Au-delà de 32 bits, les opérateurs de JavaScript perdent les bits hauts : on passe par des entiers longs.
   if(rt.k==='int'&&rt.bits===64&&'&|^'.includes(op))return [rt,(a,b)=>{const x=BigInt(Math.trunc(a)),y=BigInt(Math.trunc(b));return Number(BigInt[rt.un?'asUintN':'asIntN'](64,op==='&'?x&y:op==='|'?x|y:x^y))}]
   return [rt,rt.k==='int'&&rt.bits!==64?(a,b)=>wrap(f(a,b),rt):f]
  }
  return [t,t.k==='int'&&t.bits!==64?(a,b)=>wrap(f(a,b),t):t.k==='float'&&(t.f32||intBits===16)?(a,b)=>Math.fround(f(a,b)):f]
 }
 const fill=(buf,s,size=buf.length)=>{const max=Math.max(0,Math.min(size,buf.length)-1);for(let k=0;k<buf.length;k++)buf[k]=k<Math.min(max,s.length)?s.charCodeAt(k):k<=s.length?0:buf[k];return buf}
 // print() écrit les chiffres un par un, sur 32 bits pour l'Uno : mêmes arrondis que sur la carte, et « ovf » au-delà de 4 294 967 040.
 function printed(v,t,digits){
  if(isDate(t))return timeText(vm,digits?cppText(digits):'%c',v)
  if(t.k!=='float'||!Number.isFinite(v))return cppFormat(v,t,digits)
  if(Math.abs(v)>4294967040)return 'ovf'
  const fr=intBits===16?Math.fround:x=>x,n=Math.max(0,Math.min(20,digits??2));let half=.5,rest=fr(Math.abs(v))
  for(let k=0;k<n;k++)half=fr(half/10)
  rest=fr(rest+half);const whole=Math.floor(rest);rest=fr(rest-whole)
  let s=(v<0?'-':'')+whole+(n?'.':'')
  for(let k=0;k<n;k++){rest=fr(rest*10);const d=Math.floor(rest);s+=d;rest=fr(rest-d)}
  return s
 }
 const packed=(args,v)=>v.map((x,k)=>({v:x,type:args[k].t}))
 const isDate=t=>(t.k==='ptr'?t.of:t).name==='tm'
 const size=t=>t.k==='arr'?(t.size||0)*size(t.of):t.k==='float'?!t.f32&&intBits===32?8:4:t.k==='int'?t.bool?1:bitsOf(t)/8:t.k==='obj'?sizeOfStruct(t):intBits/8
 // Sur 32 bits, chaque champ commence à un multiple de sa taille : le compilateur laisse des octets vides.
 const align=t=>intBits===16?1:t.k==='arr'?align(t.of):t.k==='obj'?Math.max(1,...tree.structs.get(t.name).fields.map(f=>align(cx.typed(f.type)))):Math.min(8,size(t))
 function sizeOfStruct(t){let at=0;for(const f of tree.structs.get(t.name).fields){const ft=cx.typed(f.type),a=align(ft);at=Math.ceil(at/a)*a+size(ft)}const a=align(t);return Math.ceil(at/a)*a}
 // Mémoire d'une valeur, octet par octet, le plus faible d'abord, comme sur la carte.
 const narrow=t=>t?.k==='int'&&bitsOf(t)===8,scalar=t=>t?.k==='int'||t?.k==='float'
 function toBytes(v,t){
  if(t.k==='arr')return Array.isArray(v)?v.flatMap(x=>toBytes(x,t.of)):[]
  if(t.k==='obj'){
   const out=new Array(size(t)).fill(0);let at=0
   for(const f of tree.structs.get(t.name).fields){const ft=cx.typed(f.type),a=align(ft);at=Math.ceil(at/a)*a;toBytes(v[f.name],ft).forEach((b,k)=>{out[at+k]=b});at+=size(ft)}
   return out
  }
  if(!scalar(t))return new Array(size(t)).fill(0)
  const d=new DataView(new ArrayBuffer(8)),n=size(t)
  if(t.k==='int')d.setBigInt64(0,BigInt.asIntN(64,BigInt(Math.trunc(Number(v)||0))),true);else if(n===4)d.setFloat32(0,v,true);else d.setFloat64(0,v,true)
  return [...new Uint8Array(d.buffer,0,n)]
 }
 function fromBytes(bytes,t,at=0){
  if(t.k==='arr')return Array.from({length:t.size||0},(_,k)=>fromBytes(bytes,t.of,at+k*size(t.of)))
  if(t.k==='obj'){
   const o=cx.blank(t);let p=at
   for(const f of tree.structs.get(t.name).fields){const ft=cx.typed(f.type),a=align(ft);p=at+Math.ceil((p-at)/a)*a;if(ft.k!=='string')o[f.name]=fromBytes(bytes,ft,p);p+=size(ft)}
   return o
  }
  const d=new DataView(new ArrayBuffer(8)),n=size(t);for(let k=0;k<n;k++)d.setUint8(k,bytes[at+k]||0)
  return t.k==='float'?n===4?d.getFloat32(0,true):d.getFloat64(0,true):t.k==='int'?wrap(Number(d.getBigUint64(0,true)),t):0
 }
 const isBytes=v=>Array.isArray(v)&&typeof v[0]==='number'
 // (uint8_t*)&valeur, donné à une bibliothèque : les octets de la valeur, selon son type.
 function memory(e,plainly){
  const t=e.t
  if(t.k==='arr'&&!narrow(t.of)&&!plainly)return make({k:'ptr',of:T.char},[e],v=>toBytes(v,t))
  if(t.k!=='ptr'||!t.of||!scalar(t.of)&&(plainly||t.of.k!=='obj'&&t.of.k!=='arr'))return e
  return make({k:'ptr',of:T.char},[e],v=>v?.arr&&narrow(t.of)?cppMove(v,0):v?.get&&!v.$?toBytes(v.get(),t.of):Array.isArray(v)?narrow(t.of)?v:toBytes(v,t.of.k==='arr'?t.of:{k:'arr',of:t.of}):isObj(v)&&t.of.k==='obj'?toBytes(v,t.of):v)
 }
 Object.assign(cx,{globals,vars,T,bad,constant,clone,make,plain,unbox,isObj,bitsOf,sync,convert,fill,joint,narrow,memory,packed,printed,isDate,wrap,toBytes,isBytes,
  scalar,fromBytes,size,intBits,numeric,compare,operator})
}
