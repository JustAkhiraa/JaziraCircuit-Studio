// Fonctions connues du C++ et de la carte, appelées par leur nom.
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppNative(cx){
 const {timed,jsonCalled,tree,plain,make,vm,netCalled,construct,place,constant,T,wrap,unbox,stdWork,algorithm,packed,bad,fill,narrow,isObj,toBytes,isBytes,
  scalar,fromBytes,clone,size,intBits,joint,printed}=cx
 // Fonctions de la carte et des bibliothèques.
 function native(name,n,sc){
  const l=n.l,raw=n.args
  if(Object.hasOwn(timeTypes,name))return timed(name,n,sc)
  if(jsonGlobals.has(name))return jsonCalled(name,n,sc)
  const gift=tree.kit&&kitCall(name,tree.kit)
  if(gift){const kids=raw.map(a=>plain(a,sc)),ts=kids.map(k=>k.t);return make(kitSort(gift[0]),kids,(...v)=>{try{return gift[1](vm,v,ts)??0}catch(e){e.line??=l;throw e}})}
  
   if(/^esp_now_(?:recv|send)_cb_t$/.test(name))return cx.E(raw[0],sc)
   if(netGlobal(name))return netCalled(null,name,'',n,sc)
   if(name==='IPAddress')return construct({k:'string',ip:true},raw,sc,l)
   if(netClasses.has(name)||netAlias[name])return construct({k:'net',cls:netAlias[name]||name},raw,sc,l)
   if(name==='UriBraces')return cx.E(raw[0],sc)
  
  if(name==='bitSet'||name==='bitClear'||name==='bitWrite'||name==='bitToggle'){
   const p=place(raw[0],sc),k=cx.E(raw[1],sc),v=raw[2]?cx.E(raw[2],sc):constant(name==='bitSet'?1:0,T.int)
   return make(T.void,[p,k,v],(ref,i,b)=>{const old=ref.get(),on=Math.floor(old/2**i)&1,want=name==='bitToggle'?!on:!!b;ref.set(wrap(old+(want&&!on?2**i:!want&&on?-(2**i):0),p.t.k==='int'?p.t:T.ulong))})
  }
  if(name==='swap'){const a=place(raw[0],sc),b=place(raw[1],sc);return make(T.void,[a,b],(x,y)=>{const v=x.get();x.set(y.get());y.set(v)})}
  if(name==='String'&&raw.length===1){const e=cx.E(raw[0],sc);if(e.t.k==='json')return make(T.string,[e],v=>unbox(v).to(T.string))}
  if(name==='JSON_OBJECT_SIZE'||name==='JSON_ARRAY_SIZE')return make(T.int,raw.map(a=>cx.E(a,sc)),n=>n*16)
  if(stdWork.has(name)&&!(name==='size'&&raw.length!==1))return algorithm(name,n,sc)
  const args=raw.map(a=>plain(a,sc)),ts=args.map(a=>a.t)
  if(name==='String'){
   if(!args.length)return constant('',T.string)
   // String(255, HEX) écrit « ff », alors que Serial.print(255, HEX) écrit « FF ».
   return make(T.string,args,(v,base)=>ts[0].k==='int'&&base!=null&&base!==10?cppFormat(v,ts[0],base).toLowerCase():ts[0].k==='float'?cppFormat(v,ts[0],base).padStart((base??2)+2):cppFormat(v,ts[0],base))
  }
  if(name==='sprintf'||name==='snprintf'){
   const skip=name==='sprintf'?1:2
   return make(T.int,args,(buf,...v)=>{const size=skip===2?v.shift():buf.length,s=cppPrintf(cppText(v[0]),packed(args.slice(skip+1),v.slice(1)));if(!Array.isArray(buf))bad(name+'() écrit dans un tableau de caractères : char texte[20];',l);if(s.length>=buf.length&&skip===1)bad('Le texte ('+s.length+' caractères) dépasse le tableau de '+buf.length+' cases.',l);fill(buf,s,size);return s.length})
  }
  // strncpy ne met pas de fin si le texte est trop long : les anciens caractères restent.
  if(name==='strncpy')return make(T.dyn,args,(buf,s,n)=>{s=cppText(s);if(n>buf.length)bad('strncpy() dépasse le tableau de '+buf.length+' cases.',l);for(let k=0;k<n;k++)buf[k]=k<s.length?s.charCodeAt(k):0;return buf})
  if(['strcpy','strcat','strlcpy','itoa','ltoa','utoa','dtostrf'].includes(name))return make(T.dyn,args,(...v)=>{
   if(name==='dtostrf')return fill(v[3],cppFormat(+v[0],T.float,v[2]).padStart(v[1]))
   if(name.endsWith('toa'))return fill(v[1],cppFormat(v[0],T.int,v[2]).toLowerCase())
   if(!Array.isArray(v[0]))bad(name+'() écrit dans un tableau de caractères.',l)
   const s=name==='strcat'?cppText(v[0])+cppText(v[1]):cppText(v[1])
   if(s.length>=v[0].length&&name!=='strlcpy')bad('Le texte dépasse le tableau de '+v[0].length+' cases.',l)
   return fill(v[0],s,v[0].length)
  })
  // strtok() découpe le texte sur place : chaque séparateur trouvé devient un zéro.
  if(name==='strtok'||name==='strtok_r'){
   const save=name==='strtok_r'?args[2]:null,cut=(a,marks,hold)=>{
    let s=a||(hold?hold.get():vm.token);const keep=v=>{if(hold)hold.set(v);else vm.token=v}
    if(!s)return 0
    if(!Array.isArray(s))s=[...Array.from(cppText(s),c=>c.charCodeAt(0)),0]
    const stop=cppText(marks);let k=0;const end=j=>j>=s.length||s[j]===0,mark=j=>stop.includes(String.fromCharCode(s[j]))
    while(!end(k)&&mark(k))k++
    if(end(k)){keep(0);return 0}
    let e=k;while(!end(e)&&!mark(e))e++
    if(end(e))keep(0);else{s[e]=0;keep(cppMove(s,e+1))}
    return cppMove(s,k)
   }
   return make(T.chars,save?[args[0],args[1],save]:[args[0],args[1]],cut)
  }
  if(name==='free')return make(T.void,args,()=>0)
  // assert(faux) arrête le programme, comme sur la carte, et donne la ligne.
  if(name==='assert'&&!tree.funcs.has('assert'))return make(T.void,args,v=>{if(!v)bad('assert() : la condition est fausse. Une vraie carte redémarre ici.',l)})
  if(name==='memset')return make(T.void,args,(a,v,size)=>{for(let k=0;k<a.length;k++)a[k]=typeof a[k]==='number'?wrap(v,T.char):a[k]})
  // Une structure reçue par radio se recopie champ par champ.
  if(name==='memcpy'||name==='memmove')return make(T.void,args,(a,b,count)=>{const ta=args[0].t.of,tb=args[1].t.of;if(narrow(ta)&&Array.isArray(a)&&tb&&!narrow(tb)&&(b?.get||isObj(b)||Array.isArray(b)&&b.length))b=toBytes(b.get&&!b.$?b.get():b,Array.isArray(b)?{k:'arr',of:tb}:tb).slice(0,count);if(a?.set&&!Array.isArray(a)){a.set(isBytes(b)&&scalar(ta)?fromBytes(b,ta):b?.get?b.get():b);return}if(isObj(a)&&isBytes(b)){Object.assign(a,fromBytes(b,{k:'obj',name:a.$}));return}if(isObj(a)){if(!isObj(b)||a.$!==b.$)bad('memcpy() recopie entre deux structures du même type.',l);Object.assign(a,clone(b));return}
   // Tableaux : seulement le nombre d'octets demandé. La copie passe par un relais, pour memmove() sur un seul tableau.
   const n=Math.floor(count/(size(ta)||1)),from=typeof b==='string'?[...Array.from(b,c=>c.charCodeAt(0)),0]:b,kept=[]
   if(n>a.length)bad(name+'() dépasse le tableau de '+a.length+' cases.',l)
   for(let k=0;k<n&&k<from.length;k++)kept.push(isObj(from[k])?clone(from[k]):from[k])
   kept.forEach((v,k)=>{a[k]=v})})
  // memcmp() compare octet par octet.
  if(name==='memcmp')return make(T.int,args,(a,b,count)=>{
   const list=(v,t)=>typeof v==='string'?[...Array.from(v,c=>c.charCodeAt(0)),0]:v?.get&&!Array.isArray(v)?toBytes(v.get(),t):Array.isArray(v)&&narrow(t)?Array.from({length:Math.min(count,v.length)},(_,k)=>v[k]&255):toBytes(v,Array.isArray(v)?{k:'arr',of:t}:t)
   const x=list(a,args[0].t.of||args[0].t),y=list(b,args[1].t.of||args[1].t)
   for(let k=0;k<count;k++)if((x[k]||0)!==(y[k]||0))return (x[k]||0)<(y[k]||0)?-1:1
   return 0})
  if(name==='vTaskDelay')return make(T.void,args,ms=>vm.call('delay',[ms]))
  if(name==='portTICK_PERIOD_MS')return constant(1,T.int)
  const zbRole=/^ZIGBEE_DEFAULT_(COORDINATOR|ROUTER|ED)_CONFIG$/.exec(name)
  if(zbRole)return make({k:'obj',name:'esp_zb_cfg_t'},[],()=>zbConfigNew(['COORDINATOR','ROUTER','ED'].indexOf(zbRole[1])))
  if(name==='ESP.restart')return {t:T.void,f:()=>{vm.restart='ESP.restart()';vm.wake+=1}}
  
   if(sleepMissing.test(name))bad(name+'() n’est pas imitée. Le studio connaît le réveil par la minuterie, une broche, une touche tactile, la liaison série, le Wi-Fi et le Bluetooth.',l)
   if(Object.hasOwn(sleepNames,name)){
    const [kind,run,stop]=sleepNames[name],t=kind==='u64'?{k:'int',bits:64,un:1}:kind==='i64'?{k:'int',bits:64}:kind?.k?kind:T[kind]
    if(!stop)return make(t,args,(...v)=>run(vm,...v))
    return {t,g:function*(fr){
     const v=[];for(const a of args)v.push(a.g?yield* a.g(fr):a.f(fr))
     const r=run(vm,...v);yield
     while(vm.sleep||vm.restart)yield
     return r
    }}
   }
  
  if(name==='ESP.getFreeHeap')return constant(290000,T.ulong)
  // Une valeur entière, une structure ou un tableau, octet par octet, comme dans la vraie mémoire.
  if(name==='EEPROM.put'||name==='EEPROM.get'){
   if(raw.length!==2)bad(name+'() attend une adresse et une variable.',l)
   const at=cx.E(raw[0],sc),to=name==='EEPROM.get'?place(raw[1],sc):cx.E(raw[1],sc),t=to.t
   if(t.k==='string'||t.k==='ptr'||t.k==='dyn')bad(name+'() range une valeur de taille fixe : un nombre, un tableau ou une structure. Pour un texte, utilise char texte[20].',l)
   if(name==='EEPROM.put')return make(T.void,[at,to],(a,v)=>{toBytes(v?.get&&!v.$?v.get():v,t).forEach((b,k)=>vm.call('EEPROM.write',[a+k,b]))})
   return make(T.void,[at,to],(a,ref)=>{
    const v=fromBytes(Array.from({length:size(t)},(_,k)=>vm.call('EEPROM.read',[a+k])),t),old=ref.get()
    if(t.k==='arr')v.forEach((x,k)=>{old[k]=x});else if(t.k==='obj')Object.assign(old,v);else ref.set(v)
   })
  }
  if(avrChip(vm.model)&&['noInterrupts','interrupts','cli','sei'].includes(name))return make(T.void,args,()=>{vm.irqOff=name==='cli'||name==='noInterrupts'})
  if(['noInterrupts','interrupts','cli','sei','portENTER_CRITICAL','portEXIT_CRITICAL','portENTER_CRITICAL_ISR','portEXIT_CRITICAL_ISR','portYIELD_FROM_ISR'].includes(name))return make(T.void,args,()=>0)
  if(cppMath[name]){
   if(!args.length&&name!=='yield')bad(name+'() attend une valeur.',l)
   const [f,t]=name==='round'&&intBits===32?[cppMath.round[0],'float']:cppMath[name],need={constrain:3,min:2,max:2,map:5,pow:2}[name]
   if(need&&args.length!==need)bad(name+'() attend '+need+' valeurs.',l)
   const rt=t==='same'?ts.reduce((a,b)=>joint(a,b.k==='int'||b.k==='float'?b:T.dyn),ts[0].k==='int'||ts[0].k==='float'?ts[0]:T.dyn):T[t]
   return make(rt,args,t==='same'&&rt.k!=='int'||rt.k==='float'?f:(...v)=>typeof (v=f(...v))==='number'&&rt.k==='int'?wrap(v,rt):v)
  }
  // print() d'un écran : les nombres à virgule gardent deux chiffres, un caractère reste un caractère.
  const at=/\.(?:print|println)$/.test(name)?0:raw[1]?.k==='str'&&/^(?:print|println)$/.test(raw[1].v)?2:-1
  const numbers=cppNumbersOnly.test(name)
  if(raw[1]?.k==='str'&&raw[1].v==='printf')return make(T.dyn,args,(h,op,f,...v)=>vm.call(name,[h,'print',cppPrintf(cppText(f),packed(args.slice(3),v))]))
  const kids=args,t=T[cppReturns[name]]||T.dyn
  return make(t,kids,(...v)=>{
   if(at>=0&&v.length>at){const s=printed(v[at],ts[at],v[at+1]);v=[...v.slice(0,at),s]}
   else v=v.map((x,k)=>Array.isArray(x)&&ts[k].k==='arr'&&ts[k].of.ch?cppText(x):ts[k].k==='int'&&ts[k].ch&&!numbers?String.fromCharCode(x&255):x)
   const r=vm.call(name,v)
   return r===true?1:r===false?0:r
  })
 }
 Object.assign(cx,{native})
}
