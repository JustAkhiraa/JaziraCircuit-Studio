// Instructions du C++ : chacune devient un générateur, un « yield » par instruction.
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppStatements(cx){
 const {B,find,vm,scope,E,typed,bad,construct,place,initial,needs,birth,T,declare,shown,rtcKeep,sync,blank,rtcVars,rtcLoad,vars,store,convert}=cx
 // Condition d'un if ou d'un while. Une variable déclarée là reçoit sa valeur, puis on la teste.
 function asked(n,sc){
  if(n.k!=='given')return B(n,sc)
  const set=S(n.d,sc),test=B({k:'name',v:n.d.vars[0].name,l:n.l},sc)
  return {t:test.t,g:function*(fr){yield* set(fr);return test.g?yield* test.g(fr):test.f(fr)}}
 }
 const fixedValue=(n,sc)=>n.k==='num'||n.k==='name'&&find(sc,n.v)?.v!==undefined||n.k==='bin'&&fixedValue(n.a,sc)&&fixedValue(n.b,sc)||(n.k==='cast'||n.k==='unary'&&'-~+'.includes(n.op))&&fixedValue(n.a,sc)
 // Boucle qui attend sans delay() : après 200 tours sans pause, chaque tour coûte 10 µs de temps simulé.
 let spinAt=-1;cx.spins=0
 const turn=()=>{if(vm.wake!==spinAt){spinAt=vm.wake;cx.spins=0}if(++cx.spins>200){vm.wake=Math.max(vm.wake,vm.now)+.01;spinAt=vm.wake}}
 // Instruction → générateur. Un « yield » par instruction : c'est là que le temps et les entrées avancent.
 // Chaque instruction garde sa ligne et sa portée : le débogueur s'arrête juste avant elle (debugger.js).
 function S(n,sc){
  // La première instruction d'une ligne compte pour toute la ligne, fonction par fonction.
  const line=n.k==='block'||n.k==='empty'?0:n.l,rows=(sc.owner||{}).rows??=new Set(),first=!rows.has(line);if(line){codeLines.add(line);rows.add(line)}
  const run=statementOf(n,sc)
  if(run.line===undefined||!line)run.line=line
  run.sc??=sc;run.first??=first
  return run
 }
 const codeLines=vm.codeLines=new Set()
 // Une instruction seule, sans accolades, s'arrête comme les autres.
 const alone=it=>it.line?function*(fr){fr.at=it;if(vm.dbg&&vm.dbg(it.line,fr,it.sc))yield;if(it.simple){vm.line=it.line;it.simple(fr);yield;return}return yield* it(fr)}:it
 function statementOf(n,sc){
  const l=n.l
  switch(n.k){
   case 'empty':return function*(){}
   case 'block':{
    const inner=n.flat?sc:scope(sc),items=n.items.map(x=>S(x,inner))
    if(items.length===1)return alone(items[0])
    return function*(fr){for(const it of items){if(it.line){fr.at=it;if(vm.dbg&&vm.dbg(it.line,fr,it.sc))yield}if(it.simple){vm.line=it.line;it.simple(fr);yield;continue}const r=yield* it(fr);if(r)return r}}
   }
   case 'expr':{const e=E(n.a,sc);if(e.g)return function*(fr){vm.line=l;yield* e.g(fr);yield};const s=function*(fr){vm.line=l;e.f(fr);yield};s.simple=e.f;s.line=l;return s}
   case 'decl':{
    const list=n.vars.map(v=>{
     let t=typed(v.type,sc)
     if(t.k==='arr'&&!t.list&&t.size==null&&!v.init)bad('Donne une taille au tableau '+v.name+'.',v.l)
     const e=v.args?construct(t,v.args,sc,v.l):v.init?v.ref?place(v.init,sc):initial(v.init,t,sc):t.k==='obj'?construct(t,[],sc,v.l):t.k==='arr'&&needs(t)?birth(t,sc,v.l):null
     if(t.k==='auto')t=e?e.t.lit&&e.t.k==='int'?T.int:e.t:bad('auto demande une valeur de départ.',v.l)
     if(t.k==='arr'&&!t.list&&t.size==null&&v.init)t={...t,size:v.init.k==='list'?v.init.items.length:v.init.k==='str'?v.init.v.length+1:0}
     const sym=declare(sc,v,t);if(sym.show)shown.add(sym.name)
     if(v.rtc)rtcKeep(sym,v,t)
     // Constante connue d'avance : elle peut donner la taille d'un tableau.
     if(v.fixed&&t.k==='int'&&v.init&&fixedValue(v.init,sc))sym.v=e.f([])
     return {sym,e,t,fixed:v.static,ref:v.ref}
    })
    return function*(fr){
     vm.line=l
     for(const {sym,e,t,ref} of list){
      if(sym.box){if(sym.box.v===undefined){sym.box.v=e?sync(e,fr):blank(t);if(rtcVars.length)rtcLoad(sym)}if(sym.show)vars[sym.name]=sym.box.v;continue}
      const v=e?e.g?yield* e.g(fr):e.f(fr):blank(t)
      if(ref&&!sym.global)fr[sym.slot]=v
      else store(sym,fr,v)
     }
     yield
    }
   }
   case 'if':{const own=n.a.k==='given'?scope(sc):sc,a=asked(n.a,own),yes=alone(S(n.yes,scope(own))),no=n.no&&alone(S(n.no,scope(own)));return function*(fr){vm.line=l;const v=a.g?yield* a.g(fr):a.f(fr);yield;return v?yield* yes(fr):no?yield* no(fr):undefined}}
   case 'while':case 'do':case 'for':{
    const inner=scope(sc),init=n.init&&S(n.init,inner),a=n.a&&asked(n.a,inner),inc=n.inc&&E(n.inc,inner),body=alone(S(n.body,scope(inner))),head={line:l,sc:inner,first:true}
    return function*(fr){
     if(init)yield* init(fr)
     for(let first=n.k==='do';;first=false){
      if(!first&&a){vm.line=l;if(!(a.g?yield* a.g(fr):a.f(fr))){yield;return}}
      turn();yield
      const r=yield* body(fr)
      if(r===cppBreak)return
      if(r&&r!==cppContinue)return r
      if(vm.dbg&&(fr.at=head,vm.dbg(l,fr,inner)))yield
      if(inc){vm.line=l;if(inc.g)yield* inc.g(fr);else inc.f(fr)}
     }
    }
   }
   case 'each':{
    const inner=scope(sc),src=E(n.src,sc),el=src.t.k==='json'?jsonType(src.t.cls==='JsonObject'?'JsonPair':'JsonVariant'):src.t.k==='arr'?src.t.of:src.t.k==='string'?T.char:T.dyn,t=n.v.type.k==='auto'?el:typed(n.v.type),sym=declare(inner,n.v,t),body=alone(S(n.body,scope(inner)))
    return function*(fr){
     const arr=src.g?yield* src.g(fr):src.f(fr),list=src.t.k==='json'?jsonItems(arr):typeof arr==='string'?[...arr].map(c=>c.charCodeAt(0)):arr
     for(let k=0;k<list.length;k++){
      vm.line=l;fr[sym.slot]=n.v.ref?{get:()=>list[k],set:v=>list[k]=v}:convert(list[k],t);turn();yield
      const r=yield* body(fr);if(r===cppBreak)return;if(r&&r!==cppContinue)return r
     }
    }
   }
   case 'switch':{
    const inner=scope(sc),a=E(n.a,sc),items=n.items.map(x=>x.k==='case'?{mark:x.a?E(x.a,sc):null,to:x.to&&E(x.to,sc)}:{run:S(x,inner)}),other=items.findIndex(x=>x.mark===null)
    return function*(fr){
     vm.line=l;const v=a.g?yield* a.g(fr):a.f(fr);yield
     let k=items.findIndex(x=>{if(!x.mark)return false;const a=sync(x.mark,fr);return x.to?v>=a&&v<=sync(x.to,fr):a===v});if(k<0)k=other;if(k<0)return
     for(;k<items.length;k++)if(items[k].run){const r=yield* items[k].run(fr);if(r===cppBreak)return;if(r)return r}
    }
   }
   case 'break':return function*(){vm.line=l;yield;return cppBreak}
   case 'continue':return function*(){vm.line=l;yield;return cppContinue}
   case 'return':{const r=sc.owner.fn,e=n.a&&(n.a.k==='list'?r?.t.k==='obj'||r?.t.k==='arr'?initial(n.a,r.t,sc):bad('Range d’abord ces valeurs dans une variable, puis retourne-la.',l):r?.refs==='cell'?place(n.a,sc):r&&!r.refs&&['obj','int','float','string'].includes(r.t.k)&&!r.t.ip?(e=>e.t.k==='obj'||r.t.k==='obj'?initial(n.a,r.t,sc):e)(E(n.a,sc)):E(n.a,sc));return function*(fr){vm.line=l;const v=e?e.g?yield* e.g(fr):e.f(fr):undefined;yield;return {k:'return',v}}}
  }
  bad('Instruction non reconnue.',l)
 }
 Object.assign(cx,{S})
}
