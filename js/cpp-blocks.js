// Instructions, déclarations, classes et fonctions du C++.
// Une partie du lecteur C++, assemblé par cppParse (cpp.js). « cx » réunit ce que les parties partagent ; cx.i est le mot en cours.
function cppReadBlocks(cx){
 const {line,baseType,peek,take,pointer,pointed,eat,braces,expr,isName,fail,sizes,list,placed,typeHere,comma,kitNow,binary,using,typeDef,wordsThenType,unknownType,
  params,modelClass,instance,structs,types,memberName,globals,funcs}=cx
 // Déclarations : int a = 1, b[3], *c;   Truc t(1, 2);
 function declaration(end=true){
  const l=line(),b=baseType(),vars=[]
  if(peek()===';'){take();return {k:'block',items:[],l,flat:true}}
  while(true){
   const p=pointer(b.type),nl=line()
   if(peek()==='('&&peek(1)==='*'){vars.push({...pointed(),static:b.static,fixed:false,l:nl});if(eat('='))vars.at(-1).init=peek()==='{'?braces():expr();if(!eat(','))break;continue}
   const name=take()
   if(!isName(name))fail('Un nom de variable est attendu, pas « '+name+' ».',nl)
   const v={name,type:sizes(p.type),ref:p.ref,static:b.static,fixed:p.star?p.fixed:b.fixed,extern:b.extern,...(b.rtc&&{rtc:b.rtc}),l:nl}
   if(eat('='))v.init=peek()==='{'?braces():expr()
   else if(peek()==='{')v.init=braces()
   else if(eat('(')){v.args=list(')');if(peek()==='{')fail('Il manque une accolade } avant la fonction '+name+'().',nl);if(!['obj','net','json'].includes(v.type.k)&&!v.type.ip&&!v.type.list){v.init=v.args[0];delete v.args}}
   vars.push(v)
   if(!eat(','))break
  }
  if(end)take(';')
  return {k:'decl',vars,l}
 }
 function block(){const l=line(),s=cx.i;take('{');const items=[];while(peek()!=='}')items.push(statement());take('}');return placed(s,{k:'block',items,l})}
 function statement(){const s=cx.i;return placed(s,instruction())}
 // Condition, avec ou sans variable déclarée : while (File f = dossier.openNextFile())
 function condition(){
  const s=cx.i,l=line()
  if(typeHere()){baseType();pointer({k:'auto'});const named=isName(peek())&&peek(1)==='=';cx.i=s;if(named)return placed(s,{k:'given',d:declaration(false),l})}
  return comma()
 }
 function instruction(){
  const l=line(),t=peek()
  if(t==='{')return block()
  if(eat(';'))return {k:'empty',l}
  if(kitNow&&/^EVERY_N_(?:MILLIS(?:ECONDS)?|SECONDS?|MINUTES?|HOURS?)(?:_I)?$/.test(t)&&peek(1)==='('){ // FastLED : bloc exécuté toutes les n millisecondes.
   take();take('(');if(t.endsWith('_I')){take();take(',')}
   const n=expr(),num=v=>({k:'num',v,type:{k:'int',bits:32,un:0},l});take(')')
   return {k:'if',a:{k:'call',fn:{k:'name',v:'jzEvery',l},args:[num(cx.starts[cx.i]),n,num(t.includes('HOUR')?4:t.includes('MINUTE')?3:t.includes('MILLI')?1:2)],l},yes:statement(),no:null,every:n,unit:t.includes('HOUR')?'heures':t.includes('MINUTE')?'minutes':t.includes('MILLI')?'millisecondes':'secondes',l}
  }
  if(t==='if'){take();eat('constexpr');take('(');const a=condition();take(')');const yes=statement();return {k:'if',a,yes,no:eat('else')?statement():null,l}}
  if(t==='while'){take();take('(');const a=condition();take(')');return {k:'while',a,body:statement(),l}}
  if(t==='do'){take();const body=statement();take('while');take('(');const a=comma();take(')');take(';');return {k:'do',a,body,l}}
  if(t==='for'){
   take();take('(')
   let init=null
   if(peek()!==';'){
    if(typeHere()){
     const start=cx.i,b=baseType(),p=pointer(b.type)
     if(peek()==='['){
      take('[');const names=[];while(peek()!==']'){names.push(take());eat(',')}take(']');take(':')
      const src=expr();take(')');const tmp='paire'+l,vars=names.map((name,k)=>({name,type:{k:'auto'},ref:true,l,init:{k:'member',a:{k:'name',v:tmp,l},v:'#'+k,l}}))
      return {k:'each',v:{name:tmp,type:p.type,ref:p.ref,l},src,body:{k:'block',items:[{k:'decl',vars,l},statement()],l},l}
     }
     if(isName(peek())&&peek(1)===':'){const name=take();take(':');const src=peek()==='{'?braces():expr();take(')');return {k:'each',v:{name,type:p.type,ref:p.ref,l},src,body:statement(),l}}
     cx.i=start;init=declaration(false)
    }else init={k:'expr',a:comma(),l}
   }
   take(';');const a=peek()===';'?null:comma();take(';');const inc=peek()===')'?null:comma();take(')')
   return {k:'for',init,a,inc,body:statement(),l}
  }
  if(t==='switch'){
   take();take('(');const a=comma();take(')');take('{');const items=[]
   while(peek()!=='}'){
    const cl=line()
    if(eat('case')){const a=binary(1),to=eat('...')?binary(1):null;items.push({k:'case',a,to,l:cl});take(':')}
    else if(peek()==='default'){take();take(':');items.push({k:'case',l:cl})}
    else items.push(statement())
   }
   take('}');return {k:'switch',a,items,l}
  }
  if(t==='break'||t==='continue'){take();take(';');return {k:t,l}}
  if(t==='return'){take();const a=peek()===';'?null:peek()==='{'?braces():comma();take(';');return {k:'return',a,l}}
  if(t==='using'){using();return {k:'empty',l}}
  if(t==='struct'||t==='class'||t==='enum'||t==='typedef'){const d=typeDef();return d||{k:'empty',l}}
  const kept=wordsThenType();if(kept!==undefined)return kept||{k:'empty',l}
  if(typeHere()||unknownType())return declaration()
  const a=comma();take(';');return {k:'expr',a,l}
 }
 // Fin d'une fonction membre : mots finaux, puis « ; », « = 0; » ou son contenu.
 function ending(m){
  while(['const','override','final','noexcept','volatile','&'].includes(peek()))cx.i++
  if(eat('->'))m.type=pointer(baseType().type).type
  if(eat('=')){const w=take();take(';');m.proto=true;if(w==='0')m.pure=m.virtual=true;return m}
  if(eat(';'))m.proto=true;else m.body=block()
  return m
 }
 // Constructeur, après son nom : valeurs reçues, puis « : champ(valeur), Base(valeur) ».
 function maker(name,l){
  take('(');const c={name,args:params(),inits:[],ctor:true,cls:name,l};eat('noexcept')
  if(eat(':'))do{const f=modelClass()?(cx.i++,instance(cx.tokens[cx.i-1])):take(),end=peek()==='{'?'}':')';take(end==='}'?'{':'(');c.inits.push([f,list(end)])}while(eat(','))
  if(eat('=')){if(take()==='delete')c.gone=true;take(';');c.body={k:'block',items:[],l};return c}
  if(eat(';'))c.proto=true;else c.body=block()
  return c
 }
 function addMaker(s,c){
  if(c.gone)return
  const k=s.ctors.findIndex(x=>cppSig(x.args)===cppSig(c.args));if(k<0){s.ctors.push(c);return}
  if(!c.proto){c.args.forEach((a,j)=>{a.init??=s.ctors[k].args[j].init});s.ctors[k]=c}
 }
 const bodyAhead=()=>{for(let k=1;k<6;k++){if(peek(k)==='{')return true;if([';','(','=',undefined].includes(peek(k)))return false}return false}
 function structDef(){
  const l=line();take();const name=isName(peek())?take():'?'+structs.size
  const s={name,fields:[],methods:new Map(),ctors:[],bases:[],statics:new Map()}
  if(kitNow?.names.has(name))types.delete(name)
  if(peek()===';'){structs.set(name,structs.get(name)||s);return {type:{k:'obj',name},name,l}}
  eat('final')
  if(eat(':'))do{
   while(['public','private','protected','virtual'].includes(peek()))cx.i++
   const base=modelClass()?(cx.i++,structs.get(instance(cx.tokens[cx.i-1]))):structs.get(peek())&&structs.get(take())
   if(!base)fail('Classe de base inconnue : '+peek()+'.')
   s.fields.push(...base.fields);s.bases.push(base.name);for(const [k,m] of base.methods)s.methods.set(k,m);for(const [k,v] of base.statics||[])s.statics.set(k,v)
  }while(eat(','))
  const bases=new Set(s.methods.values())
  structs.set(name,s);take('{')
  while(peek()!=='}'){
   if(['public','private','protected'].includes(peek())&&peek(1)===':'){cx.i+=2;continue}
   if(eat(';'))continue
   if(peek()==='using'){using();continue}
   if(peek()==='template')fail('Une fonction modèle à l’intérieur d’une classe n’est pas lue par le studio. Écris une fonction par type.')
   if(eat('friend')){if(['class','struct'].includes(peek())||isName(peek())&&peek(1)===';'){while(!eat(';'))cx.i++}else globalFunction();continue}
   let k=0;while(['virtual','explicit','inline','constexpr'].includes(peek(k)))k++
   const nl=line(),virtual=peek()==='virtual'
   if(peek(k)==='~'){cx.i+=k+2;take('(');eat('void');take(')');ending({});continue}
   if(peek(k)===name&&peek(k+1)==='('){cx.i+=k+1;addMaker(s,maker(name,nl));continue}
   if(peek(k)==='operator'){cx.i+=k+1;const type=pointer(baseType().type).type;take('(');take(')');cppOverload(s.methods,ending({name:'operator '+cppTag(type),args:[],type,cls:name,virtual,l:nl}));continue}
   if(peek()==='typedef'||['struct','class','enum'].includes(peek())&&bodyAhead()){const d=typeDef();if(d?.vars)s.fields.push(...d.vars);continue}
   const start=cx.i;unknownType();const b=baseType(),p=pointer(b.type)
   if(peek()==='operator'||isName(peek())&&peek(1)==='('){
    const fn=memberName();take('(')
    const m=ending({name:fn,args:params(),type:p.type,refs:p.ref,cls:name,virtual,stat:b.static,l:nl}),old=s.methods.get(fn),above=bases.has(old)
    if(above)m.virtual||=cppChain(old).some(f=>f.virtual&&cppSig(f.args)===cppSig(m.args))
    cppOverload(s.methods,m,above);continue
   }
   cx.i=start
   for(const v of declaration(false).vars){
    if(eat(':'))binary(8)
    if(!v.static){s.fields.push(v);continue}
    const full=name+'::'+v.name;s.statics.set(v.name,full);globals.push({k:'decl',vars:[{...v,name:full,static:false}],l:v.l})
   }
   take(';')
  }
  take('}');return {type:{k:'obj',name},name,l}
 }
 // Membre écrit hors de sa classe : void Truc::faire() { … }, Truc::Truc() { … }, int Truc::total = 0;
 function outsideMember(){
  const l=line(),own=()=>structs.get(peek())||fail('Classe inconnue : '+peek()+'.',l)
  if(structs.has(peek())&&peek(1)==='::'&&(peek(2)===peek()||['~','operator'].includes(peek(2)))){
   const s=own();cx.i+=2
   if(eat('~')){take();take('(');eat('void');take(')');ending({});return}
   if(eat('operator')){const type=pointer(baseType().type).type;take('(');take(')');cppOverload(s.methods,ending({name:'operator '+cppTag(type),args:[],type,cls:s.name,l}));return}
   take();addMaker(s,maker(s.name,l));return
  }
  const b=baseType(),p=pointer(b.type),s=own();cx.i++;take('::');const fn=memberName()
  if(eat('(')){const m=ending({name:fn,args:params(),type:p.type,refs:p.ref,cls:s.name,l});cppOverload(s.methods,m,s.bases.some(b=>structs.get(b).methods.get(fn)===s.methods.get(fn)));return}
  const v={name:s.statics.get(fn)||fail(s.name+' n’a pas de champ static '+fn+'.',l),type:sizes(p.type),fixed:b.fixed,l}
  if(eat('='))v.init=peek()==='{'?braces():expr();else if(peek()==='{')v.init=braces();else if(eat('('))v.args=list(')')
  take(';')
  const g=globals.find(g=>g.vars?.[0].name===v.name);if(g)globals.splice(globals.indexOf(g),1);globals.push({k:'decl',vars:[v],l})
 }
 // Fonction du croquis : annonce ou contenu.
 function globalFunction(){
  const l=line(),b=baseType(),p=pointer(b.type),name=memberName();take('(');const fn={name,args:params(),type:p.type,refs:p.ref,l}
  if(eat(';'))fn.proto=true
  else{if(peek()!=='{')fail('Il manque l’accolade { de la fonction '+name+'.');fn.body=block()}
  cppOverload(funcs,fn)
 }
 Object.assign(cx,{structDef,outsideMember,block,declaration,globalFunction})
}
