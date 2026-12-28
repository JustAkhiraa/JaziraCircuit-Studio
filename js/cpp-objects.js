// Objets du C++ : choix entre fonctions de même nom, valeurs de départ, constructeurs et arguments.
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppObjects(cx){
 const {T,bitsOf,tree,scope,sync,bad,netBorn,make,boxSeek,constant,convert,unbox,clone,vm,place}=cx
 const typeOf=(n,sc)=>n.lambda||n.k==='list'?T.dyn:cx.E(n,sc).t
 // À quel point une valeur convient à un paramètre : 0 pour le même type, null si c'est impossible.
 function fits(p,a){
  if(p.k==='dyn'||a.k==='dyn'||p.k==='auto'||a.k==='json')return 1
  const num=t=>t.k==='int'||t.k==='float',text=t=>t.k==='string'||t.k==='arr'&&t.of?.ch||t.k==='ptr'&&t.of?.ch
  if(p.k==='int'&&a.k==='int')return +!!p.ch!==+!!a.ch||+!!p.bool!==+!!a.bool?1.5:bitsOf(p)===bitsOf(a)?p.un===a.un||a.lit?0:.5:a.lit&&!a.bits?1:bitsOf(p)>=bitsOf(a)?1:1.2
  if(num(p)&&num(a))return p.k===a.k?p.f32===a.f32?0:.5:2
  if(text(p)&&text(a))return p.k==='string'&&!p.lit&&!(a.k==='string'&&!a.lit)?1:0
  if(p.k==='obj'){
   if(a.k==='ptr')return null
   if(a.k==='obj')return a.name===p.name?0:heir(a.name,p.name)?1:null
   const s=tree.structs.get(p.name);return s.native?s.native.from?3:null:s.ctors.some(c=>c.args.length&&c.args.slice(1).every(x=>x.init)&&c.args[0].type.k!=='obj'&&fits(c.args[0].type,a)!=null)?3:null
  }
  if(a.k==='obj')return num(p)&&[...tree.structs.get(a.name).methods.keys()].some(k=>k.startsWith('operator ')&&!k.includes('*'))?3:null
  const aims=t=>t.k==='ptr'||t.k==='arr'
  if(aims(p)&&aims(a))return !p.of||!a.of||p.of.k==='void'||p.of.k!==a.of.k&&!num(p.of)?2:p.of.k==='obj'?p.of.name===a.of.name?0:heir(a.of.name,p.of.name)?1:null:cppTag(p.of)===cppTag(a.of)?0:2
  if(p.k==='net'||a.k==='net'){const c=t=>t.k==='net'?t.cls:t.k==='ptr'&&t.of?.k==='net'?t.of.cls:'';return c(p)===c(a)?0:c(p)&&c(a)?1:null}
  if(aims(p)&&a.k==='int')return a.lit||a.ch==null?2:null
  if(text(p)&&a.k==='int')return p.lit?a.lit?2.5:null:null
  return p.k===a.k?0:null
 }
 const heir=(name,base)=>{const s=tree.structs.get(name);return !!s?.bases?.some(b=>b===base||heir(b,base))}
 // Plusieurs fonctions du même nom : celle qui convient le mieux aux valeurs données.
 function pick(list,args,sc){
  list=list.filter(f=>(f.body||f.pure||f.native)&&args.length<=f.args.length&&f.args.slice(args.length).every(a=>a.init))
  if(list.length<2&&!/^operator/.test(list[0]?.name||''))return list[0]
  const types=args.map(a=>typeOf(a,sc));let best=null,low=Infinity
  for(const f of list){let sum=0;for(let k=0;k<types.length&&sum!=null;k++){const v=fits(typed(f.args[k].type),types[k]);sum=v==null?null:sum+v}if(sum!=null&&sum<low){low=sum;best=f}}
  return best||(/^operator/.test(list[0]?.name||'')?null:list[0])
 }
 // Appel d'une fonction du croquis déjà choisie. Une fonction qui rend une référence donne aussi accès à l'original.
 const result=(r,g)=>r.refs==='cell'?{t:r.t,cell:{t:r.t,g},g:function*(fr){const v=yield* g(fr);return v?.get?v.get():v}}:{t:r.t.k==='auto'?T.dyn:r.t,g}
 // Taille de tableau fixée à la lecture : const int N = 4; int t[N];
 function typed(t,sc=scope(null)){
  if(t.k!=='arr'||typeof t.size==='number'||t.n==null)return t.k==='arr'?{...t,of:typed(t.of,sc)}:t
  const size=Number(sync(cx.E(t.n,sc),[]))
  if(!Number.isInteger(size)||size<0||size>65536)bad('Taille de tableau incorrecte.')
  return {k:'arr',of:typed(t.of,sc),size,...(t.list&&{list:true,box:t.box})}
 }
 // bare : sans les valeurs écrites dans la classe, que le constructeur posera lui-même.
 function blank(t,bare){
  switch(t.k){
   case 'arr':return Array.from({length:t.size||0},()=>blank(t.of))
   case 'string':return t.ip?'0.0.0.0':''
   case 'net':return netBorn(t.cls)
   case 'json':return jsonNew(t.cls)
   case 'obj':{
    const s=tree.structs.get(t.name),o={$:t.name}
    for(const f of s.fields){const ft=typed(f.type);o[f.name]=f.init&&!bare?sync(initial(f.init,ft,scope(null)),[]):blank(ft)}
    return o
   }
   case 'prefs':return {prefs:true,space:''}
   default:return 0
  }
 }
 // Valeur de départ : liste { … }, texte vers tableau de caractères, ou expression convertie.
 function initial(n,t,sc){
  if(n.k==='list'){
   if(t.k==='arr'){
    const items=n.items.map(x=>initial(x,t.of,sc))
    if(t.key)return make(t,items,(...v)=>{const a=[],pairs=t.box==='map';for(const x of v){const at=boxSeek(a,pairs?x.first:x,pairs);if(!at.found)a.splice(at.k,0,x)}return a})
    return make(t,items,(...v)=>{const size=t.size??v.length;if(v.length>size)bad('Trop de valeurs pour ce tableau de '+size+' cases.',n.l);while(v.length<size)v.push(blank(t.of));return v})
   }
   if(t.k==='obj'){
    const s=tree.structs.get(t.name)
    if(s.native||!n.items.length||pick(s.ctors,n.items,sc))return construct(t,n.items,sc,n.l)
    if(n.items.some(x=>x.field)){
     const at=n.items.map(x=>s.fields.findIndex(f=>f.name===x.field)),lost=n.items.find((x,k)=>at[k]<0)
     if(lost)bad(lost.field?t.name+' n’a pas de champ « '+lost.field+' ».':'Nomme tous les champs, ou aucun.',n.l)
     if(at.some((v,k)=>k&&v<=at[k-1]))bad('Range les champs de '+t.name+' dans l’ordre de sa définition : '+s.fields.map(f=>f.name).join(', ')+'.',n.l)
     n={...n,items:s.fields.slice(0,at.at(-1)+1).map((f,k)=>at.includes(k)?n.items[at.indexOf(k)]:f.init||{k:'list',items:[],l:n.l})}
    }
    if(n.items.length>s.fields.length)bad('Trop de valeurs pour '+t.name+'.',n.l)
    const items=n.items.map((x,k)=>initial(x,typed(s.fields[k].type),sc))
    return make(t,items,(...v)=>{const o=blank(t);v.forEach((x,k)=>o[s.fields[k].name]=x);return o})
   }
   return n.items.length?initial(n.items[0],t,sc):constant(blank(t),t)
  }
  if(t.k==='arr'&&t.of.ch&&n.k==='str')return {t,f:()=>{const v=[...n.v].map(c=>c.charCodeAt(0)),size=t.size??v.length+1;if(v.length+1>size)bad('Texte trop long pour ce tableau de '+size+' caractères. Il faut aussi une case pour la fin.',n.l);while(v.length<size)v.push(0);return v}}
  const e=cx.E(n,sc)
  // Conversions écrites par le programme : constructeur à une valeur, ou operator int().
  if(t.k==='obj'&&(e.t.k!=='dyn'||tree.structs.get(t.name)?.native)&&!(e.t.k==='obj'&&(e.t.name===t.name||heir(e.t.name,t.name)))&&!(e.t.k==='ptr'&&e.t.of?.k==='obj'))return construct(t,[n],sc,n.l)
  if(e.t.k==='obj'&&['int','float','string'].includes(t.k)&&!t.ip){const x=turned(e,t,sc,n);if(x)return make(t,[x],v=>convert(v,t))}
  if(t.k==='json')return make(t,[e],v=>{v=unbox(v);if(t.cls!=='JsonDocument')return v instanceof JsonRef?v.to(t):v;const d=jsonNew(t.cls);d.set(jsonWrap(v,e.t));return d})
  if(e.t.k==='json'&&t.k!=='auto')return make(t,[e],v=>convert(unbox(v),t))
  if(t.k==='string'&&!t.lit&&e.t.k!=='string')return make(t,[e],v=>cppFormat(v,e.t))
  if(t.list)return make(t,[e],v=>Array.isArray(v)?[...v]:v)
  return t.k==='auto'?e:make(t,[e],v=>convert(v,t))
 }
 // operator bool(), operator int()… : la conversion la plus proche du type voulu.
 function turned(e,t,sc,n){
  const s=tree.structs.get(e.t.name),list=[...s.methods.values()].filter(m=>m.name.startsWith('operator ')&&(m.type.k===t.k||t.k==='int'&&m.type.k==='float'||t.k==='float'&&m.type.k==='int'))
  const m=list.find(m=>cppTag(m.type)===cppTag(t))||list[0]
  if(m)return cx.method(e,m,s,{args:[],l:n?.l},sc)
  const f=s.native?.ops?.[t.bool?'bool':'int'];return f?make(t,[e],v=>f.f(v)):null
 }
 // Objet déclaré sans valeur : son constructeur sans paramètre, ceux de ses champs et de ses bases.
 const needy=new Map()
 function needs(t){
  if(t.k==='arr'&&!t.list)return needs(t.of)
  if(t.k!=='obj')return false
  if(needy.has(t.name))return needy.get(t.name)
  needy.set(t.name,false);const s=tree.structs.get(t.name)
  const yes=!s.native&&(s.ctors.some(c=>c.body&&c.args.every(a=>a.init))||(s.bases||[]).some(b=>needs({k:'obj',name:b}))||s.fields.some(f=>!f.init&&(f.args||needs(f.type))))
  needy.set(t.name,yes);return yes
 }
 function birth(t,sc,l){
  if(t.k==='arr'&&!t.list&&t.size&&needs(t.of)){const e=birth(t.of,sc,l);return {t,g:function*(fr){const v=[];for(let k=0;k<t.size;k++)v.push(e.g?yield* e.g(fr):e.f(fr));return v}}}
  return t.k==='obj'&&needs(t)?construct(t,[],sc,l):{t,f:()=>blank(t)}
 }
 function construct(t,args,sc,l){
  if(t.ip)return make(t,args.map(a=>cx.E(a,sc)),(...v)=>ipText(v))
  if(t.k==='net')return make(t,args.map(a=>cx.E(a,sc)),(...v)=>netBorn(t.cls,v))
  if(t.k==='json')return {t,f:()=>blank(t)}
  if(t.list&&args.length)return make(t,args.map((a,k)=>initial(a,k?t.of:T.int,sc)),(n,v)=>Array.from({length:Math.min(65535,Math.max(0,n))},()=>v===undefined?blank(t.of):clone(v)))
  if(t.list)return {t,f:()=>[]}
  if(t.k!=='obj')return constant(blank(t),t)
  const s=tree.structs.get(t.name)
  if(s.native){const kids=args.map(a=>cx.E(a,sc)),ts=kids.map(k=>k.t);return make(t,kids,(...v)=>s.native.make(v,ts,vm))}
  // Copie d'un objet de même type.
  if(args.length===1&&args[0].k!=='list'){const at=typeOf(args[0],sc);if(at.k==='obj'&&(at.name===t.name||heir(at.name,t.name))&&!s.ctors.some(c=>c.body&&c.args.length===1&&c.args[0].type.name===at.name))return make(t,[cx.E(args[0],sc)],clone)}
  let ctor=pick(s.ctors,args,sc)
  if(!ctor){
   if(args.length)bad('Aucun constructeur de '+t.name+' ne prend '+args.length+' valeur'+(args.length>1?'s':'')+'.',l)
   if(!needs(t))return {t,f:()=>blank(t)}
   ctor=s.auto??={name:s.name,args:[],inits:[],body:{k:'block',items:[],l},ctor:true,cls:s.name,l}
  }
  const fn=cx.ready(ctor,s),kids=fn.sig.map((a,k)=>args[k]?argument(args[k],a,sc):null)
  return {t,g:function*(fr){
   const o=blank(t,true),v=[]
   for(const k of kids)v.push(k?k.g?yield* k.g(fr):k.f(fr):undefined)
   yield* cx.invoke(fn,v,o);return o
  }}
 }
 // Avant le corps d'un constructeur : les bases, puis les champs qui en ont besoin.
 function starts(fn,cls,sc){
  const list=[],given=new Map(fn.inits||[])
  for(const name of cls.bases||[]){
   const s=tree.structs.get(name),args=given.get(name)||[];given.delete(name)
   if(!args.length&&!needs({k:'obj',name})){if(s.fields.some(f=>f.init))list.push({copy:()=>blank({k:'obj',name})});continue}
   const ctor=pick(s.ctors,args,sc)||!args.length&&(s.auto??={name:s.name,args:[],inits:[],body:{k:'block',items:[],l:fn.l},ctor:true,cls:s.name,l:fn.l})
   if(!ctor)bad('Aucun constructeur de '+name+' ne prend '+args.length+' valeur'+(args.length>1?'s':'')+'.',fn.l)
   const r=cx.ready(ctor,s),kids=args.map((a,k)=>argument(a,r.sig[k],sc));list.push({base:r,kids})
  }
  const above=new Set((cls.bases||[]).flatMap(b=>tree.structs.get(b).fields))
  for(const f of cls.fields){
   if(above.has(f))continue
   const args=given.get(f.name),has=given.delete(f.name),ft=typed(f.type)
   const e=has?['obj','net','json'].includes(ft.k)?construct(ft,args,sc,fn.l):args[0]?initial(args[0],ft,sc):{t:ft,f:()=>blank(ft)}:f.init?initial(f.init,ft,sc):f.args?construct(ft,f.args,sc,fn.l):needs(ft)?birth(ft,sc,fn.l):null
   if(e)list.push({f:f.name,e})
  }
  for(const f of given.keys())bad(cls.name+' n’a pas de champ '+f+'.',fn.l)
  return list
 }
 // Valeur passée à une fonction : copie, ou lien vers la variable si le paramètre est une référence.
 function argument(n,a,sc){
  if(a.ref)return place(n,sc)
  if(a.t.k==='obj'&&(n.k==='list'||(b=>b.k!=='dyn'&&b.k!=='obj'&&!(b.k==='ptr'&&b.of?.k==='obj')||b.k==='obj'&&b.name!==a.t.name&&!heir(b.name,a.t.name))(typeOf(n,sc))))return initial(n,a.t,sc)
  if(a.t.k==='arr'&&a.t.list&&n.k==='list')return initial(n,a.t,sc)
  if(a.t.k==='obj'||a.t.k==='dyn'||a.t.k==='ptr'||a.t.k==='arr'){const e=cx.E(n,sc);if(a.t.k==='ptr'&&e.t.k==='json')return e;return a.t.k==='obj'&&!a.shared?make(a.t,[e],clone):e}
  return initial(n,a.t,sc)
 }
 Object.assign(cx,{initial,blank,typed,pick,typeOf,argument,result,starts,construct,turned,heir,needs,birth})
}
