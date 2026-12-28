// Fonctions du C++ : préparation, appel, fonctions anonymes, et appels venus de l’extérieur (interruptions, bibliothèques).
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppFunctions(cx){
 const {vm,tree,constant,T,read,store,clone,funcs,bad,pick,typeOf,make,argument,result,typed,scope,outside,declare,initial,starts,blank,vars,convert,isObj}=cx
 // Fonctions anonymes qui emportent des variables : chaque création a son nom et ses valeurs. Les plus anciennes s'effacent.
 const closures=new Map(),sites=new Map()
 vm.hasFunction=name=>!!tree.funcs.get(name)?.body||closures.has(name)
 // Création d'une fonction anonyme : sans rien emporter, c'est une fonction ordinaire.
 function closure(n,sc){
  const fn=tree.funcs.get(n.v),mine=(fn.caps.own||fn.caps.all)&&sc.cls||undefined
  const r=ready(fn,mine,sc)
  for(const name of fn.caps.names.keys())r.outside(name)
  if(!r.taken.size&&!mine)return constant(n.v,T.dyn)
  const values=[...r.taken.values()],waits=values.some(c=>c.init?.g)
  const make1=(fr,given)=>{
   const env=values.map((c,k)=>{
    const from=c.from,v=c.init?given[k]:c.link&&c.sym.ref&&!from.ref?null:read(from)(fr)
    if(c.link&&c.sym.ref)return from.ref?fr[from.slot]:{get:()=>read(from)(fr),set:x=>store(from,fr,x)}
    const own=c.link?v:c.sym.t.k==='obj'||c.sym.t.k==='arr'?clone(v):v
    if(!c.sym.ref)return own
    let x=own;return {get:()=>x,set:y=>x=y}
   })
   const list=sites.get(n.v)||sites.set(n.v,{next:0,live:[]}).get(n.v),id=n.v+'#'+ ++list.next,self=mine?fr[0]:undefined
   closures.set(id,{r,env,self});funcs.set(id,runner(id,()=>r,fn.l,self,env));list.live.push(id)
   if(list.live.length>500){const old=list.live.shift();closures.delete(old);funcs.delete(old)}
   return id
  }
  if(!waits)return {t:T.dyn,f:fr=>make1(fr,values.map(c=>c.init?.f(fr)))}
  return {t:T.dyn,g:function*(fr){const given=[];for(const c of values)given.push(c.init?c.init.g?yield* c.init.g(fr):c.init.f(fr):undefined);return make1(fr,given)}}
 }
 // Lance une fonction dont le nom est rangé dans une variable.
 function* launch(id,values,missing,l){
  const c=closures.get(id);if(c)return yield* invoke(c.r,values,c.self,c.env)
  const f=tree.funcs.get(id);if(!f?.body)bad(missing,l);return yield* invoke(ready(f),values)
 }
 // Opérateur écrit par le programme (operator+) ou fourni par une bibliothèque.
 function custom(op,a,rest,n,sc,an){
  const s=a.t.k==='obj'?tree.structs.get(a.t.name):null,m=s?.methods.get('operator'+op),args={args:rest,l:n.l}
  if(m&&pick(cppChain(m),rest,sc))return cx.method(a,m,s,args,sc)
  const free=tree.funcs.get('operator'+op),both=an?[an,...rest]:null
  if(free&&both){const fn=pick(cppChain(free),both,sc);if(fn)return userCall(fn,both,sc,n.l)}
  const own=s?.native||(rest[0]&&(t=>t.k==='obj'&&tree.structs.get(t.name).native)(typeOf(rest[0],sc)))
  if(own?.ops&&Object.hasOwn(own.ops,op)){const kids=rest.map(x=>cx.E(x,sc)),f=own.ops[op];return make(typeof f.t==='function'?f.t(a.t,...kids.map(k=>k.t)):f.t||{k:'obj',name:own.name},[a,...kids],(...v)=>f.f(...v))}
  return null
 }
 function userCall(user,args,sc,l){
  const r=ready(user),kids=args.map((a,k)=>argument(a,r.sig[k],sc))
  return result(r,function*(fr){const v=[];for(const k of kids)v.push(k.g?yield* k.g(fr):k.f(fr));return yield* invoke(r,v)})
 }
 // Fonctions du croquis, préparées à la première utilisation.
 const readyFns=new Map()
 function ready(fn,cls,outer){
  if(readyFns.has(fn))return readyFns.get(fn)
  if(fn.cls)cls=tree.structs.get(fn.cls)
  const r={name:cls?cls.name+(fn.name===cls.name?'':'.'+fn.name):fn.name,t:fn.type?typed(fn.type):T.void,owner:{slots:cls?1:0},cls,l:fn.l}
  r.refs=!fn.refs?'':['obj','arr','net','dyn','json'].includes(r.t.k)?'same':'cell';r.owner.fn=r
  readyFns.set(fn,r)
  const sc=scope(null,r.owner,cls)
  if(outer){r.taken=new Map();r.outside=outside(fn,r,outer);sc.caught=r.outside}
  r.sig=fn.args.map(a=>{const t=typed(a.type);return {t,ref:a.ref&&t.k!=='arr'&&t.k!=='obj',shared:a.ref,init:a.init,sym:a.name?declare(sc,{name:a.name,ref:a.ref&&t.k!=='arr'&&t.k!=='obj'},t):null}})
  for(const a of r.sig)if(a.init)a.value=initial(a.init,a.t,scope(null))
  r.sc=sc;r.starts=fn.ctor?starts(fn,cls,sc):null
  r.body=cx.S(fn.body||{k:'block',items:[],l:fn.l},sc)
  return r
 }
 vm.flow=function*(name,values){return yield* launch(name,values,'Fonction '+name+'() introuvable.')}
 cx.depth=0
 function* invoke(fn,values,self,env){
  if(++cx.depth>200){cx.depth=0;bad('Trop d’appels imbriqués dans '+fn.name+'. Vérifie la condition d’arrêt.',fn.l)}
  const mark=vm.enter(fn.name,fn.l)
  const fr=new Array(fn.owner.slots);mark.fr=fr;mark.sc=fn.sc
  if(fn.cls)fr[0]=self
  if(env){let k=0;for(const c of fn.taken.values())fr[c.sym.slot]=env[k++]}
  try{
   for(let k=0;k<fn.sig.length;k++){
    const a=fn.sig[k];let v=values[k]
    if(v===undefined)v=a.value?a.value.g?yield* a.value.g(fr):a.value.f(fr):blank(a.t)
    if(a.ref&&typeof v?.get!=='function'){let x=v;v={get:()=>x,set:y=>x=y}} // Valeur donnée par une bibliothèque.
    if(a.sym){fr[a.sym.slot]=v;if(a.sym.show&&!a.ref)vars[a.sym.name]=v}
   }
   if(fn.starts)for(const s of fn.starts){
    if(s.copy){const b=s.copy();for(const k in b)if(k!=='$')self[k]=b[k]}
    else if(s.base){const v=[];for(const k of s.kids)v.push(k.g?yield* k.g(fr):k.f(fr));yield* invoke(s.base,v,self)}
    else self[s.f]=s.e.g?yield* s.e.g(fr):s.e.f(fr)
   }
   const r=yield* fn.body(fr)
   return r?.k==='return'?r.v===undefined||fn.t.k==='void'||fn.refs?r.v:convert(r.v,fn.t):fn.t.k==='void'?undefined:0
  }finally{if(vm.fsOpen?.size)filesLeft(vm,fr);cx.depth--;vm.leave(mark)}
 }
 // Fonction d'un objet du programme, appelée par une bibliothèque : onConnect(), onWrite()…
 vm.flowOn=function*(o,name,values){
  const s=isObj(o)&&tree.structs.get(o.$),list=[],was=vm.inEvent
  for(const m of cppChain(s?.methods.get(name)))if(m.body&&!list.some(r=>r.sig.length===m.args.length))list.unshift(ready(m,s))
  vm.inEvent=true
  try{for(const fn of list)yield* invoke(fn,values,o)}finally{vm.inEvent=was}
 }
 vm.callOn=(o,name,values)=>{const g=vm.flowOn(o,name,values);let n=0;while(!g.next().done)if(++n>20000)bad('Boucle trop longue dans '+name+'().')}
 // Appel depuis l'extérieur (interruption, minuterie) : la fonction se déroule d'un trait.
 function runner(name,get,l,self,env){return {run(values){
  const g=invoke(get(),[...values],self,env);let r,n=0
  do{r=g.next();if(++n>20000)bad('Boucle trop longue dans '+name+'.',l)}while(!r.done)
  return r.value
 }}}
 for(const [name,fn] of tree.funcs)if(fn.body)funcs.set(name,runner(name,()=>ready(fn),fn.l))
 // Appel d'une fonction rangée dans une variable, un champ ou un tableau.
 function indirect(fn,n,sc,missing){
  const target=cx.E(fn,sc)
  if(target.t.k==='obj')return custom('()',target,n.args,n,sc)||bad(target.t.name+' ne s’appelle pas comme une fonction.',n.l)
  const kids=n.args.map(a=>cx.E(a,sc))
  return {t:T.dyn,g:function*(fr){const id=target.g?yield* target.g(fr):target.f(fr),v=[];for(const k of kids)v.push(k.g?yield* k.g(fr):k.f(fr));return yield* launch(id,v,missing,n.l)}}
 }
 Object.assign(cx,{custom,ready,invoke,indirect,userCall,launch,runner,closure})
}
