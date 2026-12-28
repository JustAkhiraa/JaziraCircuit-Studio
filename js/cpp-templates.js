// Modèles du C++ (template) : chaque usage relit le texte du modèle avec ses types.
// Une partie du lecteur C++, assemblé par cppParse (cpp.js). « cx » réunit ce que les parties partagent ; cx.i est le mot en cours.
function cppReadTemplates(cx){
 const {peek,take,fail,lined,types,structs,skipBraces,eat,line}=cx
 // Modèles (template) : une classe est relue avec ses vraies valeurs, une fonction avec les types qu'on lui donne.
 const models=new Map()
 const modelClass=(k=0)=>models.get(peek(k))?.kind==='class'&&peek(k+1)==='<'
 function replay(part,run){
  const keep=[cx.tokens,cx.rows,cx.starts,cx.ends,cx.i];[cx.tokens,cx.rows,cx.starts,cx.ends]=part;cx.i=0
  try{return run()}finally{[cx.tokens,cx.rows,cx.starts,cx.ends,cx.i]=keep}
 }
 // Copie d'un passage du programme, avec des mots remplacés.
 function passage(from,to,words=new Map()){
  const out=[[],[],[],[]]
  for(let k=from;k<to;k++)for(const w of words.get(cx.tokens[k])||[cx.tokens[k]]){out[0].push(w);out[1].push(cx.rows[k]);out[2].push(cx.starts[k]);out[3].push(cx.ends[k])}
  return out
 }
 // Valeurs entre < et > : des morceaux de texte, séparés par des virgules.
 function angles(){
  take('<');const list=[];let part=[],deep=0
  while(true){
   if(peek()==='>>'&&deep<2){for(const [a,v] of [[cx.tokens,'>'],[cx.rows,cx.rows[cx.i]],[cx.starts,cx.starts[cx.i]],[cx.ends,cx.ends[cx.i]]])a.splice(cx.i,1,v,v)}
   const t=peek();if(t===undefined||t===';')fail('Il manque > après les valeurs du modèle.')
   if(t==='>'&&!deep){cx.i++;break}
   if(t===','&&!deep){cx.i++;list.push(part);part=[];continue}
   deep+=t==='<'||t==='('?1:t==='>'||t===')'?-1:t==='>>'?-2:0;part.push(take())
  }
  if(part.length)list.push(part);return list
 }
 // Noms donnés aux valeurs d'un modèle : un type (class T) ou un nombre (int N).
 function modelNames(){
  if(cx.tokens.slice(cx.i,cx.i+40).join(' ').split('>')[0].includes('...'))fail('Ce modèle prend un nombre variable de valeurs : le studio ne sait pas encore le lire.')
  take('template');return angles().map(p=>{const k=p.indexOf('='),head=k<0?p:p.slice(0,k);return {type:['class','typename'].includes(head[0]),name:head.at(-1),def:k<0?null:p.slice(k+1)}})
 }
 function bindModel(m,given,run){
  const words=new Map(),kept=[]
  m.names.forEach((n,k)=>{
   const v=given[k]||n.def;if(!v)fail('Le modèle '+m.name+' attend '+m.names.length+' valeur'+(m.names.length>1?'s':'')+' entre < et >.')
   if(!n.type)return words.set(n.name,v.length>1?['(',...v,')']:v)
   const type=v.k?v:replay(lined(v),()=>{const b=cx.baseType();return cx.sizes(cx.pointer(b.type).type)});kept.push([n.name,types.get(n.name)]);types.set(n.name,type)
  })
  try{return run(words)}finally{for(const [n,old] of kept)if(old)types.set(n,old);else types.delete(n)}
 }
 function instance(name){
  const m=models.get(name),given=angles().map((v,k)=>m.names[k]?.type&&v.length===1&&types.has(v[0])?types.get(v[0]):v)
  const key=name+'‹'+given.map(v=>v.k?cppTag(v):v.join('')).join('·').replace(/[^\w‹›·]/g,'')+'›'
  if(!structs.has(key)){m.made.push([key,given]);bindModel(m,given,words=>{words.set(name,[key]);replay(modelPart(m,words),()=>cx.structDef());for(const x of m.extra)extraMember(x,key,given)})}
  return key
 }
 // Le passage gardé se relit avec d'autres mots, sans toucher à l'original.
 function modelPart(m,words){const keep=[cx.tokens,cx.rows,cx.starts,cx.ends];[cx.tokens,cx.rows,cx.starts,cx.ends]=m.part;try{return passage(0,cx.tokens.length,words)}finally{[cx.tokens,cx.rows,cx.starts,cx.ends]=keep}}
 function extraMember(x,key,given){bindModel(x,given,words=>{words.set(x.name,[key]);replay(modelPart(x,words),()=>cx.outsideMember())})}
 function model(){
  const names=modelNames(),from=cx.i
  if(peek()==='template')return model()
  if(['struct','class'].includes(peek())){
   const name=peek(1);while(peek()!=='{'&&peek()!==';')take();if(peek()==='{')skipBraces()
   if(!models.get(name)?.part?.[0].includes('{'))models.set(name,{kind:'class',name,names,part:passage(from,cx.i),extra:[],made:[]});eat(';');return
  }
  // Méthode d'une classe modèle, écrite après elle : Truc<T>::faire()
  for(let k=cx.i;cx.tokens[k]&&cx.tokens[k]!=='{'&&cx.tokens[k]!=='('&&cx.tokens[k]!==';';k++)if(models.get(cx.tokens[k])?.kind==='class'&&cx.tokens[k+1]==='<'){
   let e=k+2;while(cx.tokens[e]!=='>'&&cx.tokens[e])e++
   if(cx.tokens[e+1]!=='::')continue
   for(const a of [cx.tokens,cx.rows,cx.starts,cx.ends])a.splice(k+1,e-k)
   while(peek()!=='{')take();skipBraces();const x={name:cx.tokens[k],names,part:passage(from,cx.i)},m=models.get(cx.tokens[k]);m.extra.push(x)
   for(const [key,given] of m.made)extraMember(x,key,given)
   return
  }
  // Fonction : lue une fois pour connaître la place de chaque type, puis refaite pour chaque appel.
  const kept=names.filter(n=>n.type).map(n=>[n.name,types.get(n.name)]);for(const n of names)if(n.type)types.set(n.name,{k:'tpl',tpl:n.name})
  cx.pointer(cx.baseType().type);const name=take();take('(');const args=cx.params()
  for(const [n,old] of kept)if(old)types.set(n,old);else types.delete(n)
  if(eat(';'))return
  while(peek()!=='{')take();skipBraces()
  models.set(name,{kind:'fn',name,names,args,part:passage(from,cx.i),made:new Map()})
 }
 // Fonction prête pour ces types. Le nom écrit ses types : maxi‹int›.
 function makeModel(name,given){
  const m=models.get(name),key=name+'‹'+m.names.map((n,k)=>given[k]?given[k].k?cppTag(given[k]):given[k].join(''):n.def?.join('')||'?').join('·')+'›'
  if(!m.made.has(key))bindModel(m,given,words=>replay(modelPart(m,words),()=>{const b=cx.baseType(),p=cx.pointer(b.type);take();take('(');const args=cx.params();eat('const');const l=line();m.made.set(key,null);m.made.set(key,{name:key,args,type:p.type,refs:p.ref,body:cx.block(),l})}))
  return m.made.get(key)
 }
 Object.assign(cx,{modelClass,instance,angles,replay,models,model,makeModel})
}
