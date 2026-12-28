// Noms du C++ : portées, variables, mémoire RTC, et la place que désigne une écriture (variable, case, champ).
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppNames(cx){
 const {globals,tree,vm,vars,T,bad,make,plain,unbox,isObj}=cx
 // Portées : les variables locales vivent dans le cadre d'appel, avec une copie visible dans l'inspecteur.
 function scope(parent,owner=parent?.owner,cls=parent?.cls){return {names:new Map(),parent,owner,cls}}
 function declare(sc,v,t){
  const sym={name:v.name,t,ref:v.ref,fixed:v.fixed}
  sym.l=v.l;if(!sc.owner){sym.global=true;globals.set(v.name,sym)}
  else{
   if(v.static){sym.box={v:undefined}}else sym.slot=sc.owner.slots++
   sc.names.set(v.name,sym)
   sym.show=!globals.has(v.name)
  }
  return sym
 }
 // Mémoire RTC : la valeur gardée pendant la veille remplace la valeur de départ (sleep.js).
 const rtcVars=[]
 function rtcKeep(sym,v,t){
  if(!sym.global&&!sym.box)return
  if(!rtcPlain(t,tree.structs)){(vm.rtcLost??=[]).push(v.name);return}
  rtcVars.push({key:sym.global?sym.name:v.l+'|'+sym.name,kind:v.rtc,sym,get:()=>sym.global?vars[sym.name]:sym.box.v,set:x=>{if(sym.global)vars[sym.name]=x;else sym.box.v=x}});vm.rtcVars=rtcVars
 }
 function rtcLoad(sym){
  const item=vm.boot?.rtc&&rtcVars.find(r=>r.sym===sym);if(!item||!Object.hasOwn(vm.boot.rtc,item.key))return
  const old=vm.boot.rtc[item.key],now=item.get()
  if(Array.isArray(old)&&Array.isArray(now))old.forEach((x,k)=>{now[k]=x})
  else if(old&&now&&typeof old==='object'&&typeof now==='object')Object.assign(now,old)
  else item.set(old)
 }
 function find(sc,name){for(let s=sc;s;s=s.parent){if(s.names.has(name))return s.names.get(name);if(s.caught){const sym=s.caught(name);if(sym)return sym}}if(sc?.cls&&(fieldOf(sc.cls,name)||sc.cls.statics?.has(name)))return;return globals.get(name)}
 // Nom écrit avec sa classe, Truc::total, ou champ static vu depuis la classe.
 const full=(n,sc)=>{
  const s=n.cls?tree.structs.get(n.cls):sc.cls,name=s?.statics?.get(n.v)
  if(name)return {k:'name',v:name,l:n.l}
  if(n.cls&&s?.consts&&Object.hasOwn(s.consts,n.v))return {k:'num',v:s.consts[n.v],type:T.ulong,l:n.l}
  return n.cls?{k:'name',v:n.v,l:n.l}:null
 }
 // Variable de la fonction qui entoure, vue depuis une fonction anonyme : emportée, constante, ou absente.
 function outside(fn,r,outer){
  const local=name=>{const sym=find(outer,name);return sym&&!sym.global?sym:null}
  return name=>{
   if(r.taken.has(name))return r.taken.get(name).sym
   const cap=fn.caps.names.get(name),from=cap?.init?null:local(name)
   if(!from&&!cap)return
   if(!cap&&(from.box||from.v!==undefined))return from
   if(!cap&&!fn.caps.all)bad('La fonction anonyme ne connaît pas '+name+'. Écris ['+name+'] pour emporter sa valeur, ou [&'+name+'] pour garder un lien.',fn.l)
   if(!from&&!cap.init)bad(globals.has(name)?name+' est une variable globale : retire-la des crochets.':'Déclare la variable '+name+' avant son utilisation.',fn.l)
   const init=cap?.init?cx.E(cap.init,outer):null,link=cap?cap.ref:fn.caps.all==='&',t=init?init.t:from.t,plain=t.k!=='obj'&&t.k!=='arr'
   const sym={name,t,ref:plain&&(link||!!fn.caps.mutable),slot:r.owner.slots++,show:link&&!!from?.show,fixed:!link&&!fn.caps.mutable&&t.k==='int',copied:true}
   r.taken.set(name,{sym,from,init,link});return sym
  }
 }
 const read=sym=>sym.global?()=>vars[sym.name]:sym.box?()=>sym.box.v:sym.ref?fr=>fr[sym.slot].get():fr=>fr[sym.slot]
 function store(sym,fr,v){
  if(sym.global)return vars[sym.name]=v
  if(sym.box)sym.box.v=v
  else if(sym.ref)fr[sym.slot].set(v)
  else fr[sym.slot]=v
  if(sym.show)vars[sym.name]=v
  return v
 }
 // Serial1 à Serial5, et Serial quand il est passé à une fonction (Stream&).
 const isSerial=name=>serialName.test(name)
 // Objets que les bibliothèques Zigbee et Thread déclarent elles-mêmes : Zigbee, OThread, OThreadCLI…
 const isAir=name=>Object.hasOwn(airGlobals,name)
 const airValue=name=>({t:{k:'net',cls:airGlobals[name]},f:()=>airObject(vm,name)})
 // Wire, Wire1 et SPI, quand ils sont passés à une fonction ou rangés dans une variable.
 const isFs=name=>Object.hasOwn(fsNames,name)
 // Objets que déclarent les bibliothèques du registre : FastLED, IrReceiver.
 const isGift=name=>!!tree.kit?.globals.has(name)
 const giftValue=name=>({t:{k:'net',cls:tree.kit.globals.get(name)},f:()=>{const all=vm.kitObjects??={};return all[name]??=netBorn(tree.kit.globals.get(name))}})
 const isBus=name=>Object.hasOwn(busNames,name)||isFs(name)||isGift(name)
 // LittleFS, SPIFFS et SD suivent la même règle : ce sont des objets que la bibliothèque déclare.
 const busValue=name=>isGift(name)?giftValue(name):isFs(name)?{t:{k:'net',cls:fsNames[name]},f:()=>fsObject(vm,name)}:{t:{k:'net',cls:busNames[name]},f:()=>busObject(vm,name)}
 const serialValue=name=>({t:{k:'net',cls:'HardwareSerial'},f:()=>serialGlobal(vm,name)})
 // Emplacement modifiable : { get, set } calculé une seule fois, même avec un indice qui change.
 function place(n,sc){
  if(n.k==='name'){
   if(n.cls)return place(full(n,sc),sc)
   const sym=find(sc,n.v)
   if(sym){const get=read(sym);return {t:sym.t,sym,f:fr=>({get:()=>get(fr),set:v=>store(sym,fr,v)})}}
   if(sc.cls&&fieldOf(sc.cls,n.v))return place({k:'member',a:{k:'this'},v:n.v,l:n.l},sc)
   if(full(n,sc))return place(full(n,sc),sc)
   if(n.v==='Serial'||isSerial(n.v)){const e=serialValue(n.v);return {t:e.t,f:()=>({get:e.f,set:()=>bad(n.v+' ne se remplace pas.',n.l)})}}
   if(isAir(n.v)||isBus(n.v)){const e=isBus(n.v)?busValue(n.v):airValue(n.v);return {t:e.t,f:()=>({get:e.f,set:()=>bad(n.v+' ne se remplace pas.',n.l)})}}
   if(n.v in vars)return {t:T.dyn,f:()=>({get:()=>vars[n.v],set:v=>{vars[n.v]=v}})}
   unknown(n)
  }
  if(n.k==='index'){
   const base=cx.E(n.a,sc)
   if(base.t.k==='json')return make(jsonType('JsonVariant'),[base,plain(n.i,sc)],(r,i)=>{const x=unbox(r).at(typeof i==='number'?i:cppText(i));return {get:()=>x,set:v=>x.set(v)}})
   if(base.t.k==='obj')return cellOf(cx.custom('[]',base,[n.i],n,sc)||bad(base.t.name+' n’a pas d’opérateur [].',n.l),n)
   if(base.t.k==='net'&&isKit(base.t.cls))return cellOf(cx.netCalled(base,base.t.cls,'[]',{args:[n.i],l:n.l},sc),n)
   if(base.t.box==='map'){const bt=base.t,k=cx.initial(n.i,bt.key,sc);return make(bt.val,[base,k],(a,key)=>{a=a?.get?a.get():a;const at=boxSeek(a,key,true);if(!at.found)a.splice(at.k,0,{$:bt.of.name,first:key,second:cx.blank(bt.val)});const o=a[at.k];return {get:()=>o.second,set:v=>o.second=v}})}
   const k=cx.E(n.i,sc),el=base.t.k==='arr'||base.t.k==='ptr'?base.t.of:base.t.k==='string'?T.char:T.dyn
   if(base.t.k==='string'){
    const host=place(n.a,sc)
    if(base.t.ip)return make({k:'int',bits:8,un:1},[host,k],(ref,i)=>ref.get().includes(':')?{get:()=>ip6Bytes(ip6Parse(ref.get()))[i]??0,set:v=>{const b=ip6Bytes(ip6Parse(ref.get()));b[i]=v&255;ref.set(ip6Text(ip6From(b)))}}:({get:()=>+(ref.get().split('.')[i]||0),set:v=>{const b=ref.get().split('.');b[i]=v&255;ref.set(b.join('.'))}}))
    if(base.t.lit)return make(T.char,[host,k],(ref,i)=>{
     const v=ref.get();if(!Array.isArray(v))return {get:()=>String(v||'').charCodeAt(i)||0,set:x=>ref.set(cppStringWrite.setCharAt(String(v||''),i,x))}
     const a=i<0?cppMove(v,i):v,j=i<0?0:i;if(j>=a.length)bad('Élément du texte introuvable : indice '+i+', ce texte a '+a.length+' cases.',n.l)
     return {get:()=>a[j],set:x=>{a[j]=x;return x},arr:a,at:j}
    })
    return make(T.char,[host,k],(ref,i)=>({get:()=>ref.get().charCodeAt(i)||0,set:v=>ref.set(cppStringWrite.setCharAt(ref.get(),i,v))}))
   }
   return make(el,[base,k],(arr,i)=>{
    const spot=arr?.arr||i<0?cppSpot(arr):null
    if(spot){arr=spot.base;i+=spot.at}
    if(arr?.get)arr=arr.get()
    if(typeof arr==='string')return {get:()=>arr.charCodeAt(i)||0,set:()=>bad('Ce texte ne peut pas être modifié.',n.l)}
    if(!Array.isArray(arr))bad('Ce n’est pas un tableau.',n.l)
    if(!Number.isInteger(i)||i<0||i>=arr.length)bad('Élément du tableau introuvable : indice '+i+', le tableau a '+arr.length+' cases (0 à '+(arr.length-1)+').',n.l)
    return {get:()=>arr[i],set:v=>{arr[i]=v;return v},arr,at:i}
   })
  }
  if(n.k==='member'){
   const base=n.a.k==='this'?{t:{k:'obj',name:sc.cls.name},f:fr=>fr[0]}:cx.E(n.a,sc),bt=base.t.k==='ptr'?base.t.of:base.t
   const st=bt.k==='obj'?tree.structs.get(bt.name):null
   if(st?.alias&&Object.hasOwn(st.alias,n.v))n={...n,v:st.alias[n.v]}
   if(n.v[0]==='#'&&st)n={...n,v:st.fields[+n.v.slice(1)]?.name||bad('Ces crochets demandent trop de noms.',n.l)}
   const fd=st&&fieldOf(st,n.v)
   if(st&&!fd&&st.statics?.has(n.v))return place({k:'name',v:st.statics.get(n.v),l:n.l},sc)
   if(bt.k==='obj'&&!fd)bad(bt.name+' n’a pas de champ '+n.v+'.',n.l)
   return make(fd?cx.typed(fd.type):T.dyn,[base],o=>{
    if(o?.get&&!o.$)o=o.get()
    if(Array.isArray(o)&&st){if(!o.length)bad('Le pointeur est sorti du tableau.',n.l);o=o[0]}
    if(!o||typeof o!=='object')bad('Cet objet est vide : '+n.v+' est introuvable.',n.l)
    return {get:()=>o[n.v],set:v=>{o[n.v]=v;return v}}
   })
  }
  if(n.k==='unary'&&n.op==='*'){
   const p=cx.E(n.a,sc);if(p.t.k==='obj')return cellOf(cx.custom('*',p,[],n,sc)||bad(p.t.name+' n’a pas d’opérateur *.',n.l),n)
   return make(p.t.k==='ptr'||p.t.k==='arr'?p.t.of:p.t.k==='string'?T.char:T.dyn,[p],v=>Array.isArray(v)?v.length?{get:()=>v[0],set:x=>v[0]=x,arr:cppSpot(v).base,at:cppSpot(v).at}:bad('Le pointeur est sorti du tableau.',n.l):v?.net?{get:()=>v,set(){}}:v?.get?v:typeof v==='string'?{get:()=>v.charCodeAt(0)||0,set(){}}:v?.$?{get:()=>v,set:x=>{for(const k of Object.keys(v))if(k!=='$')v[k]=structuredClone(x[k])}}:bad('Pointeur vide.',n.l))
  }
  if(n.k==='cond'){const a=cx.B(n.a,sc),b=place(n.yes,sc),c=place(n.no,sc);if(b.t.k===c.t.k)return {t:b.t,g:function*(fr){const p=(a.g?yield* a.g(fr):a.f(fr))?b:c;return p.g?yield* p.g(fr):p.f(fr)}}}
  if(['call','new','str','cond','bin','cast','num','unary','assign','step','this','list'].includes(n.k)){const e=cx.E(n,sc);if(e.cell)return cellOf(e,n);return make(e.t,[e],v=>{let x=v;return {get:()=>x,set:y=>x=y}})}
  bad('On ne peut pas modifier cette valeur.',n.l)
 }
 // Valeur rendue par référence (T&) : { get, set } vers l'original.
 const cellOf=(e,n)=>e.cell?make(e.t,[e.cell],v=>v?.get?v:{get:()=>v,set:()=>bad('Cette valeur ne se modifie pas.',n.l)}):make(e.t,[e],v=>({get:()=>v,set:x=>isObj(v)?settle(v,x):bad('Cette valeur ne se modifie pas.',n.l)}))
 // Un objet garde sa place : on recopie les champs, les pointeurs vers lui restent bons.
 const settle=(o,x)=>{for(const k in o)if(k!=='$'&&k in x)o[k]=x[k];return o}
 const fieldOf=(s,name)=>s?.fields.find(f=>f.name===name)
 // Un objet de bibliothèque peut agir dès sa création : régler ses broches, par exemple.
 const isKit=cls=>Object.hasOwn(kit,cls)
 const netBorn=(cls,v)=>{const o=netNew(cls,v);if(isKit(cls))kit[cls].born?.(vm,o.s);return o}
 // Nom inconnu : broche absente, registre d'une autre carte, ou variable oubliée.
 function unknown(n){
  const reg=avrOther(n.v,vm.model)
  bad(reg||(/^P[A-K]\d{1,2}$/.test(n.v)?'La broche '+n.v+' n’est pas sur les connecteurs de cette carte.':'Déclare la variable '+n.v+' avant son utilisation.'),n.l)
 }
 // Place d'une clé dans une table ou un ensemble, rangés par ordre croissant.
 function boxSeek(a,key,pairs){
  if(Array.isArray(key))key=cppText(key)
  let lo=0,hi=a.length;while(lo<hi){const m=lo+hi>>1,x=pairs?a[m].first:a[m];if(x<key)lo=m+1;else hi=m}
  return {k:lo,found:lo<a.length&&(pairs?a[lo].first:a[lo])===key}
 }
 Object.assign(cx,{read,store,scope,netBorn,boxSeek,place,outside,declare,find,fieldOf,isSerial,serialValue,isAir,airValue,isGift,giftValue,isFs,busValue,isKit,full,
  isBus,unknown,settle,rtcKeep,rtcVars,rtcLoad})
}
