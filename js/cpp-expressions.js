// Expressions du C++ : chaque morceau de l’arbre devient une fonction qui rend sa valeur.
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppReading(cx){
 const {turned,T,constant,make,unbox,vm,intBits,funcs,runner,ready,tree,closure,full,find,read,fieldOf,place,vars,isSerial,serialValue,isAir,airValue,isBus,busValue,
  unknown,call,typed,bad,blank,construct,initial,scalar,narrow,isBytes,fromBytes,size,convert,joint,numeric,custom,wrap,compare,plain,operator,isLeds,heir,typeOf,isObj,
  settle,clone,store}=cx
 const truth=e=>e.t.k==='obj'?(turned(e,T.bool,null,{})||constant(1,T.bool)):e.t.k==='json'?make(T.bool,[e],v=>{v=unbox(v);return +(v instanceof JsonFail?v.code!==0:v instanceof JsonRef?jsonTrue(v.value):!!v)}):e.t.k==='net'||e.t.k==='ptr'&&e.t.of?.k==='net'?make(T.bool,[e],v=>+netTruth(vm,v)):e
 const B=(n,sc)=>truth(E(n,sc))
 // Expression → fonction prête à être rappelée.
 function E(n,sc){
  switch(n.k){
   case 'num':return constant(n.type.f32?Math.fround(n.v):n.v,n.type.k==='int'&&n.type.lit&&!n.type.bits&&intBits===16&&n.v>32767?T.long:n.type)
   case 'str':return constant(n.v,{k:'string',lit:true})
   case 'this':return {t:{k:'ptr',of:{k:'obj',name:sc.cls.name}},f:fr=>fr[0]}
   case 'name':{
    if(n.lambda){if(!funcs.has(n.v))funcs.set(n.v,runner(n.v,()=>ready(tree.funcs.get(n.v)),n.l));return closure(n,sc)}
    if(n.v==='this')return E({k:'this'},sc)
    if(n.cls)return E(full(n,sc),sc)
    const sym=find(sc,n.v)
    if(sym?.v!==undefined)return constant(sym.v,sym.t)
    if(sym){const f=read(sym);return {t:sym.t,f}}
    if(sc.cls&&fieldOf(sc.cls,n.v)){const p=place(n,sc);return make(p.t,[p],r=>r.get())}
    if(full(n,sc))return E(full(n,sc),sc)
    if(tree.funcs.has(n.v))return constant(n.v,T.dyn)
    if(n.v==='true'||n.v==='false')return constant(+(n.v==='true'),T.bool)
    if(/^B[01]{1,8}$/.test(n.v))return constant(parseInt(n.v.slice(1),2),T.int)
    if(n.v in vars&&!shown.has(n.v)){const v=vars[n.v];return {t:typeof v==='number'?Object.hasOwn(cppConstants,n.v)&&!Number.isInteger(v)?T.float:v>2147483647?T.ulong:T.int:T.dyn,f:()=>vars[n.v]}}
    if(n.v==='IN6ADDR_ANY'||n.v==='INADDR_NONE')return constant(n.v==='INADDR_NONE'?'0.0.0.0':'::',{k:'string',ip:true})
    if(n.v==='Serial'||isSerial(n.v))return serialValue(n.v)
    if(isAir(n.v))return airValue(n.v)
    if(isBus(n.v))return busValue(n.v)
    unknown(n)
   }
   case 'index':case 'member':{const p=place(n,sc);return make(p.t,[p],r=>r.get())}
   case 'call':return call(n,sc)
   case 'new':{if(n.n){const of=typed(n.type.of),e=E(n.n,sc);return make({k:'ptr',of},[e],k=>{if(!(k>=0&&k<=65536))bad('Taille de tableau incorrecte.',n.l);return Array.from({length:k},()=>blank(of))})}const o=['obj','net','json'].includes(n.type.k)||n.type.ip||n.type.list?construct(n.type,n.args,sc,n.l):n.args[0]?make(n.type,[initial(n.args[0],n.type,sc)],v=>[v]):{t:n.type,f:()=>[blank(n.type)]};return n.value?o:{...o,t:{k:'ptr',of:n.type}}}
   case 'cast':{const e=E(n.a,sc),t=n.type;if(e.t.k==='obj'&&['int','float','string'].includes(t.k)||t.k==='obj')return initial(n.a,t,sc);if(e.t.k==='arr'&&e.t.of?.k==='arr'&&(t.k==='ptr'||t.k==='string'))return make(t,[e],v=>v.flat(9));return t.k==='string'&&!t.lit?make(t,[e],v=>cppFormat(v,e.t)):t.k==='void'?e:
    // (float*)octets : la mémoire se relit avec le nouveau type.
    t.k==='ptr'&&(scalar(t.of)&&!narrow(t.of)||t.of?.k==='obj')&&(e.t.k==='ptr'||e.t.k==='arr')&&narrow(e.t.of)?make(t,[e],v=>!isBytes(v)?v:t.of.k==='obj'?fromBytes(v,t.of):Array.from({length:Math.floor(v.length/size(t.of))},(_,k)=>fromBytes(v,t.of,k*size(t.of)))):
    t.k==='int'&&(e.t.k==='ptr'||e.t.k==='arr')?make(t,[e],v=>v==null||v===0?0:typeof v==='object'?cppAddress(v,e.t.of&&scalar(e.t.of)?size(e.t.of):1):convert(v,t)):
    make(t,[e],v=>convert(v,t))}
   case 'sizeof':{const t=n.type||E(n.a,sc).t;return constant(size(t),{k:'int',bits:intBits,un:1})}
   case 'list':return initial(n,{k:'arr',of:n.items.length?E(n.items[0],sc).t:T.int},sc)
   case 'comma':{const a=E(n.a,sc),b=E(n.b,sc);return make(b.t,[a,b],(x,y)=>y)}
   case 'cond':{
    const a=B(n.a,sc);let b=E(n.yes,sc),c=E(n.no,sc);const t=b.t.k===c.t.k?b.t.k==='int'?b.t.ch&&c.t.ch?b.t:joint(b.t,c.t):b.t:numeric(b.t)&&numeric(c.t)?joint(b.t,c.t):T.dyn
    // Les deux réponses prennent le même type avant la suite du calcul.
    if(t.k==='int'&&t.un)[b,c]=[b,c].map(e=>make(t,[e],v=>convert(v,t)))
    if(!a.g&&!b.g&&!c.g)return {t,f:fr=>a.f(fr)?b.f(fr):c.f(fr)}
    return {t,g:function*(fr){const v=a.g?yield* a.g(fr):a.f(fr),r=v?b:c;return r.g?yield* r.g(fr):r.f(fr)}}
   }
   case 'unary':{
    if(n.op==='&'){
     if(n.a.k==='name'&&tree.funcs.has(n.a.v)&&!find(sc,n.a.v))return constant(n.a.v,T.dyn)
     const p=place(n.a,sc);return p.t.k==='arr'||p.t.k==='obj'?make({k:'ptr',of:p.t},[p],r=>r.get()):{...p,t:{k:'ptr',of:p.t}}
    }
    if(n.op==='*'){const p=place(n,sc);return make(p.t,[p],r=>r.get())}
    let e=E(n.a,sc)
    if(e.t.k==='obj'){const own=custom(n.op,e,[],n,sc,n.a);if(own)return own;if(n.op!=='!')e=turned(e,T.int,sc,n)||bad(e.t.name+' n’a pas d’opérateur '+n.op+'.',n.l)}
    if(n.op==='!')return make(T.bool,[truth(e)],v=>+!v)
    const t=joint(e.t,T.int)
    return make(t,[e],n.op==='-'?t.k==='int'?v=>wrap(-v,t):v=>-v:n.op==='~'?t.k==='int'?t.bits===64?v=>-Math.trunc(v)-1:v=>wrap(~v,t):v=>~v:v=>+v)
   }
   case 'bin':{
    let a=E(n.a,sc),b=E(n.b,sc)
    if(n.op==='&&'||n.op==='||'){
     const and=n.op==='&&';a=truth(a);b=truth(b)
     if(!a.g&&!b.g)return {t:T.bool,f:and?fr=>+(!!a.f(fr)&&!!b.f(fr)):fr=>+(!!a.f(fr)||!!b.f(fr))}
     return {t:T.bool,g:function*(fr){const v=!!(a.g?yield* a.g(fr):a.f(fr));if(v!==and)return +v;return +!!(b.g?yield* b.g(fr):b.f(fr))}}
    }
    if(a.t.k==='obj'||b.t.k==='obj'||a.t.k==='net'&&tree.funcs.has('operator'+n.op)){
     const own=custom(n.op,a,[n.b],n,sc,n.a);if(own)return own
     const x=a.t.k==='obj'&&turned(a,T.int,sc,n),y=b.t.k==='obj'&&turned(b,T.int,sc,n);if(x)a=x;if(y)b=y
     if([a,b].some(e=>e.t.k==='obj'))bad((a.t.k==='obj'?a:b).t.name+' n’a pas d’opérateur '+n.op+'.',n.l)
    }
    if(a.t.k==='json'||b.t.k==='json'){
     const ta=n.a.v==='nullptr'?{k:'string'}:a.t,tb=n.b.v==='nullptr'?{k:'string'}:b.t
     if(compare[n.op])return make(T.bool,[a,b],(x,y)=>jsonCompare(n.op,unbox(x),unbox(y),ta,tb))
     if(n.op==='|'&&a.t.k==='json')return make(b.t,[a,b],(x,y)=>{x=unbox(x);return b.t.k==='json'?x.value===null?y:x:x.fits(b.t)?x.to(b.t):y})
     a=plain(n.a,sc);b=plain(n.b,sc)
    }
    // Deux BLEUUID ou deux BLEAddress se comparent par leur contenu.
    if((n.op==='=='||n.op==='!=')&&a.t.k==='net'&&b.t.k==='net')return make(T.bool,[a,b],(x,y)=>+(bleEqual(x,y)===(n.op==='==')))
    const [t,f]=operator(n.op,a.t,b.t,n.l);return make(t,[a,b],f)
   }
   case 'step':{
    const eo=E(n.a,sc);if(eo.t.k==='obj'){const zero={k:'num',v:0,type:T.int,l:n.l},op=n.by>0?'++':'--';return custom(op,eo,n.post?[zero]:[],n,sc)||custom(op,eo,n.post?[]:[zero],n,sc)||bad(eo.t.name+' n’a pas d’opérateur '+op+'.',n.l)}
    const p=place(n.a,sc),t=p.t
     const moves=t.k==='ptr'||t.k==='arr'||t.k==='string'&&t.lit,next=v=>moves?cppMove(v,n.by):t.k==='int'?wrap(v+n.by,t):v+n.by
    if(p.sym?.fixed)bad(n.a.v+' est une constante : sa valeur ne peut pas changer.',n.l)
    if(p.sym&&!p.sym.ref&&!p.sym.global&&!p.sym.box){const s=p.sym,k=s.slot;return {t,f:fr=>{const old=fr[k],v=next(old);fr[k]=v;if(s.show)vars[s.name]=v;return n.post?old:v}}}
    return make(t,[p],r=>{const old=r.get(),v=next(old);r.set(v);return n.post?old:v})
   }
   case 'assign':{
    if(n.a.k==='call'&&n.op==='='){const to=E(n.a,sc);if(isLeds(to.t)){const from=E(n.b,sc);return make(to.t,[to,from],(l,v)=>ledFill(l,v))}}
    const p=place(n.a,sc),t=p.t
    if(p.sym?.fixed&&!(t.k==='string'&&t.lit))bad(p.sym.copied?n.a.v+' est emportée par copie : sa valeur ne peut pas changer. Écris [&'+n.a.v+'] pour garder un lien.':n.a.v+' est une constante : sa valeur ne peut pas changer.',n.l)
    if(t.k==='json'){
     if(n.op!=='=')bad('ArduinoJson n’a pas d’opérateur '+n.op+'. Lis la valeur, calcule, puis range-la : doc["n"] = doc["n"].as<int>() + 1;',n.l)
     const v=E(n.b,sc),empty=n.b.v==='nullptr'||n.b.v==='NULL',named=n.a.k!=='index'&&t.cls!=='JsonDocument'
     return make(t,[p,v],(ref,x)=>{
      x=unbox(x);if(named&&(x instanceof JsonRef||t.cls==='DeserializationError')){ref.set(x instanceof JsonRef?x.to(t):x);return x}
      const goal=ref.get();goal.set(empty?null:jsonWrap(x,v.t));return goal
     })
    }
    if(t.k==='obj'){
     const s=tree.structs.get(t.name),target=E(n.a,sc)
     const same=n.op==='='&&n.b.k!=='list'&&s.methods.has('operator=')&&(b=>b.k==='obj'&&(b.name===t.name||heir(b.name,t.name)))(typeOf(n.b,sc))&&!cppChain(s.methods.get('operator=')).some(f=>f.args[0]?.type.name===t.name)
     if(n.op!=='='||n.b.k!=='list'&&s.methods.has('operator=')&&!same){const own=custom(n.op,target,[n.b],n,sc,n.a);if(own)return own}
     if(n.op!=='=')bad(t.name+' n’a pas d’opérateur '+n.op+'.',n.l)
     return make(t,[p,initial(n.b,t,sc)],(r,x)=>{const o=r.get();if(!isObj(o)||!isObj(x)){r.set(x);return x}return settle(o,isObj(x)?clone(x):x)})
    }
    if(n.op==='='){
     const v=t.k==='dyn'||t.k==='ptr'?E(n.b,sc):initial(n.b,t,sc)
     if(p.sym&&!v.g){const s=p.sym;return {t,f:fr=>store(s,fr,v.f(fr))}}
     return make(t,[p,v],(r,x)=>{r.set(x);return x})
    }
    const b=E(n.b,sc),[rt,f]=operator(n.op.slice(0,-1),t,b.t,n.l)
    return make(t,[p,b],(r,x)=>{const v=convert(f(r.get(),x),t.k==='arr'?rt:t);r.set(v);return v})
   }
  }
  bad('Expression non reconnue.',n.l)
 }
 const shown=new Set()
 Object.assign(cx,{E,B,shown})
}
