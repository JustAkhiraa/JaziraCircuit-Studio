// Textes, listes et fonctions de <algorithm> en C++.
// Une partie de l’interprète C++, assemblé par cppRun (cpp.js). « cx » réunit ce que les parties partagent.
function cppLists(cx){
 const {plain,place,make,T,fill,bad,boxSeek,blank,clone,construct,initial,tree,joint,launch,invoke,ready}=cx
 function stringCall(fn,base,n,sc){
  const args=n.args.map(a=>plain(a,sc)),name=fn.v
  if(cppStringWrite[name]){
   const host=place(fn.a,sc)
   return make(name==='concat'?T.bool:T.void,[host,...args],(ref,...v)=>{
    const s=cppText(ref.get())
    ref.set(cppStringWrite[name](s,...v.map((x,k)=>['replace','concat'].includes(name)?cppFormat(x,args[k].t):x)));return 1
   })
  }
  if(name==='toCharArray'||name==='getBytes')return make(T.void,[base,...args],(s,buf,size)=>{fill(buf,cppText(s),size)})
  const f=cppStringRead[name]
  if(!f)bad('String n’a pas de fonction '+name+'().',n.l)
  const t=({charAt:T.char,substring:T.string,c_str:T.string,toFloat:T.float,toDouble:T.float,toInt:T.long,startsWith:T.bool,endsWith:T.bool,equals:T.bool,equalsIgnoreCase:T.bool,isEmpty:T.bool})[name]||T.int
  return make(t,[base,...args],(s,...v)=>f(cppText(s),...v))
 }
 function listCall(fn,base,bt,n,sc){
  const op=fn.v,box=bt.box||'vector',keyed=!!bt.key,pairs=box==='map',it={k:'ptr',of:bt.of},l=n.l
  const some=(a,k)=>{if(!a.length)bad(op+'() sur une liste vide.',l);return a.at(k)}
  const full=a=>{if(a.length>65535)bad('Liste trop longue.',l)},spot=(a,p)=>{const s=cppSpot(p);if(s?.base!==a)bad('Cet itérateur vient d’une autre liste.',l);return s.at}
  const seek=(a,key)=>boxSeek(a,key,pairs),add=(a,v)=>{const at=seek(a,pairs?v.first:v);if(!at.found){full(a);a.splice(at.k,0,v)}return cppMove(a,at.k)}
  const T_={i:T.int,of:bt.of,it,key:bt.key}
  const table={size:['','ulong',a=>a.length],empty:['','bool',a=>+!a.length],clear:['','void',a=>{a.length=0}],begin:['','it',a=>cppMove(a,0)],end:['','it',a=>cppMove(a,a.length)],
   ...keyed?{count:['key','int',(a,k)=>+seek(a,k).found],contains:['key','bool',(a,k)=>+seek(a,k).found],find:['key','it',(a,k)=>{const at=seek(a,k);return cppMove(a,at.found?at.k:a.length)}],insert:['of','it',add],
    erase:['*','it',(a,x)=>{if(cppSpot(x)?.base===a){a.splice(cppSpot(x).at,1);return x}const at=seek(a,x);if(at.found)a.splice(at.k,1);return cppMove(a,at.k)}],...pairs&&{at:['key','val',(a,k)=>{const at=seek(a,k);return at.found?a[at.k].second:bad('Cette clé n’est pas dans la table.',l)}]}}:
   {front:['','of',a=>some(a,0)],back:['','of',a=>some(a,-1)],at:['i','of',(a,i)=>i<a.length?a[i]:bad('Élément '+i+' introuvable : la liste en a '+a.length+'.',l)],push_back:['of','void',(a,v)=>{full(a);a.push(v)}],pop_back:['','void',a=>{some(a,-1);a.length--}],push_front:['of','void',(a,v)=>{full(a);a.unshift(v)}],pop_front:['','void',a=>{some(a,0);a.shift()}],
    resize:['i of','void',(a,k,v)=>{k=Math.min(65535,Math.max(0,k));while(a.length<k)a.push(v===undefined?blank(bt.of):v);a.length=k}],reserve:['i','void',()=>{}],capacity:['','ulong',a=>a.length],data:['','it',a=>a],fill:['of','void',(a,v)=>{for(let k=0;k<a.length;k++)a[k]=clone(v)}],
    insert:['* of','it',(a,p,v)=>{full(a);const k=spot(a,p);a.splice(k,0,v);return cppMove(a,k)}],erase:['* *','it',(a,p,e)=>{const k=spot(a,p);if(k>=a.length)bad('erase() après la fin de la liste.',l);a.splice(k,e===undefined?1:spot(a,e)-k);return p}],
    push:['of','void',(a,v)=>{full(a);a.push(v)}],pop:['','void',a=>{some(a,0);if(box==='stack')a.pop();else a.shift()}],top:['','of',a=>some(a,-1)]}}
  if(box==='array')for(const k of ['push_back','pop_back','push_front','pop_front','resize','reserve','insert','erase','clear','push','pop'])delete table[k]
  if(!['queue','stack'].includes(box))for(const k of ['push','pop','top'])delete table[k]
  if(box!=='array')delete table.fill
  if(table.push_back)table.emplace_back=table.push_back;if(table.push)table.emplace=table.push
  if(!Object.hasOwn(table,op))bad('La liste n’a pas de fonction '+op+'() dans le studio. Fonctions connues : '+Object.keys(table).join(', ')+'.',l)
  const [wants,back,run]=table[op],kinds=wants.split(' ').filter(Boolean)
  // emplace_back(a, b) construit l'élément sur place.
  const args=op.startsWith('emplace')&&bt.of.k==='obj'&&n.args.length!==1?[construct(bt.of,n.args,sc,l)]:n.args.slice(0,kinds.length).map((a,k)=>kinds[k]==='*'?cx.E(a,sc):initial(a,T_[kinds[k]],sc))
  const t=({ulong:T.ulong,bool:T.bool,void:T.void,int:T.int,it,of:bt.of,val:bt.val})[back],e=make(t,[base,...args],(a,...v)=>run(a?.get?a.get():a,...v))
  if(back!=='of'&&back!=='val')return e
  // front(), back() et at() donnent accès à l'élément : liste.back() = 3.
  const at=make(t,[base,...args],(a,k)=>{a=a?.get?a.get():a;run(a,k);const j=op==='front'?0:op==='at'?pairs?boxSeek(a,k,true).k:k:a.length-1;return pairs?{get:()=>a[j].second,set:v=>a[j].second=v}:{get:()=>a[j],set:v=>a[j]=v}})
  return {...e,cell:at}
 }
 // Algorithmes : std::sort(debut, fin), std::find(…)…
 const stdWork=new Set('sort stable_sort reverse fill find count accumulate max_element min_element begin end move to_string clamp size'.split(' '))
 function algorithm(name,n,sc){
  const l=n.l,args=n.args.map(a=>cx.E(a,sc)),t0=args[0]?.t,of=t0?.of||T.dyn,it={k:'ptr',of}
  if(name==='move')return args[0]
  if(name==='to_string')return make(T.string,[args[0]],v=>t0.k==='float'?v.toFixed(6):String(v))
  if(name==='begin'||name==='end'||name==='size')return make(name==='size'?T.ulong:it,[args[0]],a=>name==='size'?a.length:cppMove(a,name==='end'?a.length:0))
  if(name==='clamp')return make(t0,args,(x,a,b)=>x<a?a:x>b?b:x)
  const span=(a,b)=>{const x=cppSpot(a),y=cppSpot(b);if(!x||x.base!==y?.base)bad(name+'() attend le début et la fin d’une même liste.',l);return [x.base,x.at,y.at]}
  const less=of.k==='obj'&&tree.structs.get(of.name).methods.get('operator<')
  return {t:name==='accumulate'?joint(args[2].t,of.k==='obj'?T.dyn:of):name==='count'?T.int:/^(?:find|m.._element)$/.test(name)?it:T.void,g:function*(fr){
   const v=[];for(const a of args)v.push(a.g?yield* a.g(fr):a.f(fr))
   const [a,from,to]=span(v[0],v[1]),part=a.slice(from,to),same=x=>x===v[2],own=args[2]?.t.k==='dyn'?v[2]:null
   const before=function*(x,y){return own?+(yield* launch(own,[x,y],'Cette comparaison n’est pas une fonction.',l)):less?+(yield* invoke(ready(less),[y],x)):x<y}
   if(name.endsWith('sort')){
    const merge=function*(p){if(p.length<2)return p;const m=p.length>>1,x=yield* merge(p.slice(0,m)),y=yield* merge(p.slice(m)),out=[];while(x.length&&y.length)out.push((yield* before(y[0],x[0]))?y.shift():x.shift());return out.concat(x,y)}
    const done=yield* merge(part);done.forEach((x,k)=>{a[from+k]=x});return
   }
   if(name==='reverse'){part.reverse().forEach((x,k)=>{a[from+k]=x});return}
   if(name==='fill'){for(let k=from;k<to;k++)a[k]=clone(v[2]);return}
   if(name==='find'){const k=part.findIndex(same);return cppMove(a,k<0?to:from+k)}
   if(name==='count')return part.filter(same).length
   if(name==='accumulate')return part.reduce((x,y)=>x+y,v[2])
   let best=0;for(let k=1;k<part.length;k++)if(name==='max_element'?yield* before(part[best],part[k]):yield* before(part[k],part[best]))best=k
   return cppMove(a,from+best)
  }}
 }
 // Adresse IP : un texte « a.b.c.d » qui se lit aussi case par case.
 function address(fn,base,n,sc){
  if(fn.v==='toString')return make(T.string,[base],v=>v)
  if(fn.v==='fromString')return make(T.bool,[place(fn.a,sc),cx.E(n.args[0],sc)],(ref,s)=>{const six=ip6Clean(cppText(s)),v=six||cppText(s).trim(),ok=!!six||isIp(v);if(ok)ref.set(v);return +ok})
  if(fn.v==='type')return make(T.int,[base],v=>String(v).includes(':')?6:0)
  bad('IPAddress n’a pas de fonction '+fn.v+'().',n.l)
 }
 Object.assign(cx,{stdWork,algorithm,address,listCall,stringCall})
}
