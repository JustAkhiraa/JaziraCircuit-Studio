// Aiguillage d’un appel C++ : fonction du croquis, méthode d’un objet ou fonction connue.
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppCalls(cx){
 const {T,indirect,tree,typeOf,bad,pick,userCall,find,plain,make,fieldOf,native,serial,isSerial,netCalled,serialValue,isAir,airValue,isGift,giftValue,isFs,
  busValue,preferences,unbox,address,listCall,vm,stringCall,vars,ready,argument,result,isObj,invoke}=cx
 // Type retenu pour un modèle : sans marque de constante, un tableau devient un pointeur.
 const loose=t=>t.k==='int'?t.lit?{k:'int',bits:t.bits,un:t.un}:t:t.k==='arr'&&!t.list?t.of.ch?T.chars:{k:'ptr',of:t.of}:t
 const local=(sc,name)=>{for(let s=sc;s;s=s.parent)if(s.names.has(name))return true;return false}
 function call(n,sc){
  const l=n.l,fn=n.fn
  if(fn.k==='name'){
   if(fn.lambda)return indirect(fn,n,sc,'Cette valeur ne contient pas de fonction.')
   // Les fonctions en _P lisent la mémoire programme de l'AVR : ici, la même mémoire.
   const name=!tree.funcs.has(fn.v)&&/^(?:mem(?:cpy|cmp|move)|str(?:n?cpy|n?cat|n?cmp|casecmp|str|chr)|sn?printf)_P$/.test(fn.v)?fn.v.slice(0,-2):fn.v,home=fn.cls?tree.structs.get(fn.cls):sc.cls,own=home?.methods.get(name)
   // Base::faire() garde la version de cette classe ; une fonction static n'a pas d'objet.
   if(own&&!(sc.names&&!fn.cls&&local(sc,name)))return method({t:{k:'obj',name:home.name},f:sc.cls?fr=>fr[0]:()=>null},own,home,n,sc,!!fn.cls)
   const model=tree.models?.get(name)
   if(model?.kind==='fn'&&!tree.funcs.has(name)){
    const given=model.names.map((x,k)=>fn.given?.[k]||null),seek=(p,t)=>{if(p.k==='tpl'){const k=model.names.findIndex(x=>x.name===p.tpl);given[k]??=loose(t)}else if(p.of&&t.of)seek(p.of,t.of)}
    model.args.forEach((a,k)=>{if(n.args[k])seek(a.type,typeOf(n.args[k],sc))})
    const made=tree.makeModel(name,given);if(!made)bad('Ce modèle s’appelle lui-même sans fin.',l)
    if(!pick([made],n.args,sc))bad(name+'() attend '+made.args.length+' valeur'+(made.args.length>1?'s':'')+', pas '+n.args.length+'.',l)
    return userCall(made,n.args,sc,l)
   }
   const user=tree.funcs.get(name)
   if(user&&!find(sc,name)){
    const fn=pick(cppChain(user),n.args,sc)
    if(!fn){
     if(!cppChain(user).some(f=>f.body))bad('La fonction '+name+' est annoncée, mais son contenu manque.',l)
     bad(name+'() attend '+user.args.length+' valeur'+(user.args.length>1?'s':'')+', pas '+n.args.length+'.',l)
    }
    return userCall(fn,n.args,sc,l)
   }
   const row=find(sc,name);if(row&&isLeds(row.t)&&n.args.length===2){const args=n.args.map(a=>plain(a,sc));return make(row.t,[cx.E(fn,sc),...args],(l,from,to)=>ledRange(l,from,to))}
   if(find(sc,name)){ // Variable qui contient une fonction.
    return indirect(fn,n,sc,name+' ne contient pas de fonction.')
   }
   if(sc.cls&&fieldOf(sc.cls,name))return indirect(fn,n,sc,name+' ne contient pas de fonction.')
   return native(name,n,sc)
  }
  if(fn.k==='member'){
   const known=fn.a.k!=='name'||find(sc,fn.a.v)||sc.cls&&fieldOf(sc.cls,fn.a.v)
   if(!known){
    if(fn.a.v==='Serial')return serial(fn.v,n,sc)
    if(isSerial(fn.a.v))return netCalled(serialValue(fn.a.v),'HardwareSerial',fn.v,n,sc)
    if(isAir(fn.a.v))return netCalled(airValue(fn.a.v),airGlobals[fn.a.v],fn.v,n,sc)
    if(isGift(fn.a.v))return netCalled(giftValue(fn.a.v),tree.kit.globals.get(fn.a.v),fn.v,n,sc)
    if(isFs(fn.a.v))return netCalled(busValue(fn.a.v),fsNames[fn.a.v],fn.v,n,sc)
    if(fn.a.v==='Wire1')return netCalled(busValue('Wire1'),'TwoWire',fn.v,n,sc)
    return native(fn.a.v+'.'+fn.v,n,sc)
   }
   const base=cx.E(fn.a,sc),bt=base.t.k==='ptr'&&!base.t.set?base.t.of:base.t
   if(bt.k==='obj'){
    const s=tree.structs.get(bt.name),m=s.methods.get(fn.v)
    if(!m&&fieldOf(s,fn.v))return indirect(fn,n,sc,fn.v+' ne contient pas de fonction.')
    if(!m)bad(bt.name+' n’a pas de fonction '+fn.v+'().',l)
    return method(base,m,s,n,sc)
   }
   if(bt.k==='prefs')return preferences(base,fn.v,n,sc)
   if(bt.k==='net')return netCalled(base,bt.cls,fn.v,n,sc)
   if(bt.k==='json'){
    const args=n.args.map(a=>cx.E(a,sc)),ts=args.map((a,k)=>n.args[k].v==='nullptr'?{k:'string'}:a.t)
    return make(jsonReturn(bt.cls,fn.v,fn.tpl),[base,...args],(r,...v)=>{try{return jsonMethod(unbox(r),fn.v,v.map(unbox),ts,fn.tpl,bt.cls)}catch(e){e.line??=l;throw e}})
   }
   if(bt.ip)return address(fn,base,n,sc)
   if(bt.k==='arr'&&bt.list)return listCall(fn,base,bt,n,sc)
   if(isLeds(bt)&&(fn.v==='size'||tree.kit.calls.has(fn.v))){const args=n.args.map(a=>plain(a,sc));return make(fn.v==='size'?T.int:bt,[base,...args],(l,...v)=>ledSuite(vm,l,fn.v,v))}
   if(bt.k==='string'||bt.k==='arr'&&bt.of.ch||bt.k==='dyn'&&(cppStringRead[fn.v]||cppStringWrite[fn.v]))return stringCall(fn,base,n,sc)
   if(fn.a.k!=='name')bad('Fonction '+fn.v+'() inconnue pour cette valeur.',l)
   // Objet d'une bibliothèque, rangé dans une variable (fichier de carte SD, par exemple).
   const e=native(fn.a.v+'.'+fn.v,n,sc),get=base.f
   return e.g?e:{t:e.t,f:fr=>{vars[fn.a.v]=get(fr);return e.f(fr)}}
  }
  if(fn.k==='index'||fn.k==='call')return indirect(fn,n,sc,'Cette valeur ne contient pas de fonction.')
  bad('Cet appel n’est pas reconnu.',l)
 }
 // fixed : appel écrit avec la classe, Base::faire(). Sinon une fonction virtuelle suit la vraie classe de l'objet.
 function method(base,m,s,n,sc,fixed){
  const list=cppChain(m),l=n.l,name=m.name
  if(m.native){const kids=n.args.map(a=>cx.E(a,sc)),ts=kids.map(k=>k.t);return make(typeof m.type==='function'?m.type(...ts):m.type,[base,...kids],(o,...v)=>{if(o?.get&&!o.$)o=o.get();try{return m.native(o,v,ts,vm)}catch(e){e.line??=l;throw e}})}
  m=pick(list,n.args,sc)
  if(!m){
   if(!list.some(f=>f.body||f.pure))bad('La fonction '+s.name+'::'+name+' est annoncée, mais son contenu manque.',l)
   bad(name+'() attend '+list[0].args.length+' valeur'+(list[0].args.length>1?'s':'')+', pas '+n.args.length+'.',l)
  }
  const r=ready(m,s),kids=n.args.map((a,k)=>argument(a,r.sig[k],sc)),known=new Map()
  const real=kind=>{if(!known.has(kind))known.set(kind,ready(cppChain(tree.structs.get(kind).methods.get(name)).find(f=>cppSig(f.args)===cppSig(m.args))||m));return known.get(kind)}
  return result(r,function*(fr){
   let o=base.g?yield* base.g(fr):base.f(fr);const v=[]
   if(o?.get&&!o.$)o=o.get()
   if(Array.isArray(o)&&base.t.k==='ptr')o=o[0]
   for(const k of kids)v.push(k.g?yield* k.g(fr):k.f(fr))
   if(!m.stat&&!isObj(o))bad('Cet objet est vide : '+name+'() est impossible.',l)
   const to=m.virtual&&!fixed&&o.$!==m.cls?real(o.$):r
   if(!to.body||m.pure&&to===r)bad(name+'() n’a pas de contenu dans '+o.$+'.',l)
   return yield* invoke(to,v,o)
  })
 }
 // Conteneurs : fonctions courantes. begin(), end() et find() rendent un pointeur qui avance dans la liste.
 // FastLED : une suite de LED est un tableau de CRGB. leds(0,9) en désigne une partie.
 const isLeds=t=>!!tree.kit?.globals.has('FastLED')&&(t?.k==='arr'||t?.set)&&t.of?.k==='obj'&&t.of.name==='CRGB'
 Object.assign(cx,{method,call,isLeds})
}
