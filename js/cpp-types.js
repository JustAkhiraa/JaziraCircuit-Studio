// Types du C++ : reconnaître un type, le lire, avec ses pointeurs et ses tailles.
// Une partie du lecteur C++, assemblé par cppParse (cpp.js). « cx » réunit ce que les parties partagent ; cx.i est le mot en cours.
function cppReadTypes(cx){
 const {peek,structs,isTypeWord,isName,kitClass,kitNow,modelClass,instance,take,angles,types,replay,lined,lenient,fail,enums,eat,line,globals}=cx
 // Un type commence-t-il ici ? « Truc machin » annonce aussi un type, inconnu du studio.
 const stdBoxes=new Set(['vector','list','deque','array','map','unordered_map','multimap','set','unordered_set','pair','queue','stack','initializer_list','unique_ptr','shared_ptr'])
 const stdList=(k=0)=>peek(k)==='std'&&peek(k+1)==='::'&&stdBoxes.has(peek(k+2))
 const stdCall=(k=0)=>peek(k)==='std'&&peek(k+1)==='::'&&peek(k+2)==='function' // std::function<…> : le nom d'une fonction.
 const inner=(k=0)=>structs.has(peek(k))&&peek(k+1)==='::'&&isTypeWord(peek(k+2))&&!structs.get(peek(k)).statics?.has(peek(k+2))&&peek(k+2)!==peek(k)&&(isName(peek(k+3))||['*','&'].includes(peek(k+3)))
 const kitInner=(k=0)=>kitClass(peek(k))&&peek(k+1)==='::'&&isName(peek(k+2))&&(isName(peek(k+3))||peek(k+3)==='*'&&kitNow.types.has(peek(k+2)))
 const typeHere=()=>inner()||kitInner()||peek()==='const'&&kitInner(1)||peek()==='const'&&inner(1)||modelClass()||peek()==='const'&&modelClass(1)||peek()==='typename'||stdList()||stdCall()||stdCall(1)&&peek()==='const'||stdList(1)&&peek()==='const'||isTypeWord(peek())&&!(peek(1)==='('&&!['void','auto'].includes(peek())&&!(peek(2)==='*'&&peek(4)===')'&&peek(5)==='('))&&peek(1)!=='::'&&peek(1)!=='.'||['struct','class','enum'].includes(peek())&&isName(peek(1))
 function baseType(){
  const q={},words=[]
  while(true){
   const t=peek()
   if(!words.length&&structs.has(t)&&peek(1)==='::'&&isTypeWord(peek(2))&&peek(2)!==t&&peek(3)!=='('){cx.i+=2;continue}
   if(!words.length&&modelClass()){cx.i++;words.push(instance(cx.tokens[cx.i-1]));continue}
   if(t==='typename'){cx.i++;continue}
   if(!words.length&&kitInner()){const own=peek(2);cx.i+=3;words.push(kitNow.types.has(own)?own:'int');break}
   if(!words.length&&stdCall()){cx.i+=3;take('<');for(let deep=1;deep;){const x=take();deep+=x==='<'?1:x==='>'?-1:x==='>>'?-2:0}return Object.assign(q,{type:{k:'dyn'}})}
   if(!words.length&&stdList()){cx.i+=2;const w=take();q.list=stdType(w,angles().map((v,k)=>k&&w==='array'?v:v.length===1&&types.has(v[0])?types.get(v[0]):replay(lined(v),()=>sizes(pointer(baseType().type).type))));words.push('std')}
   else if(['const','constexpr'].includes(t)){q.fixed=true;cx.i++}
   else if(t==='static'){q.static=true;cx.i++}
   else if(Object.hasOwn(rtcWords,t)){q.rtc=rtcWords[t];cx.i++}
   else if(['volatile','extern','inline','register','mutable','virtual','explicit','struct','class','enum'].includes(t)){if(t==='extern')q.extern=true;cx.i++}
   else if(t==='unsigned'||t==='signed'){q[t]=true;words.length||words.push('');cx.i++}
   else if((!words.length||words.every(w=>w===''||['long','short','int','char','double'].includes(w)))&&isTypeWord(t)&&!(words.some(w=>w)&&!['long','short','int','char','double'].includes(t))){words.push(t);cx.i++}
   else break
  }
  const w=words.filter(Boolean)
  if(!w.length&&!words.length&&isName(peek())&&(isName(peek(1))||['*','&'].includes(peek(1))&&(isName(peek(2))||peek(2)==='>'))){
   if(!lenient)fail(cppUnknown(peek()))
   types.set(peek(),{k:'dyn'});cx.i++;return Object.assign(q,{type:{k:'dyn'}})
  }
  if(!w.length&&!words.length)fail('Un type est attendu avant « '+(peek()||'fin')+' ».')
  let type
  if(q.list){type=q.list;delete q.list}
  else if(w.includes('double')||w[0]==='float')type={k:'float',f32:w[0]==='float'}
  else if(w[0]==='void')type={k:'void'}
  else if(w[0]==='auto')type={k:'auto'}
  else if(w[0]==='String'||w[0]==='__FlashStringHelper')type={k:'string'}
  else if(types.has(w[0]))type=types.get(w[0])
  else if(structs.has(w[0]))type={k:'obj',name:w[0]}
  else if(enums.has(w[0]))type={k:'int',bits:0,un:0}
  else if(w[0]==='Preferences')type={k:'prefs'}
  else if(w[0]==='IPAddress')type={k:'string',ip:true}
  else if(jsonClasses.has(w[0])){type=jsonType(jsonClasses.get(w[0]));if(eat('<')){cx.binary(8);take('>')}}
  else if((netClasses.has(w[0])||netAlias[w[0]]))type={k:'net',cls:netAlias[w[0]]||w[0]}
  else if(netStructs.has(w[0]))type={k:'dyn'}
  else if(w[0]==='File'||w[0]==='hw_timer_t'||w[0]==='portMUX_TYPE')type={k:'dyn'}
  else{
   const longs=w.filter(x=>x==='long').length,[bits,un]=longs?[longs>1?64:32,0]:cppInts[w.find(x=>x!=='int')||'int']||[0,0]
   type={k:'int',bits,un:+!!(q.unsigned||un)}
   if(w[0]==='char'&&!q.unsigned&&!q.signed)type.ch=true
   if(w[0]==='bool'||w[0]==='boolean')type={k:'int',bits:1,un:1,bool:true}
  }
  return {type,...q}
 }
 // Conteneurs de la bibliothèque standard. Une table (map) est une liste de paires rangées par clé.
 function stdType(w,v){
  const pair=(a,b)=>{const name='pair‹'+cppTag(a)+'·'+cppTag(b)+'›';if(!structs.has(name))structs.set(name,{name,fields:[{name:'first',type:a},{name:'second',type:b}],methods:new Map(),ctors:[]});return {k:'obj',name}}
  if(!v[0])fail('std::'+w+' attend un type entre < et >.')
  if(w==='pair')return pair(v[0],v[1])
  if(w.endsWith('_ptr'))return {k:'ptr',of:v[0]}
  if(w==='array')return {k:'arr',of:v[0],list:true,box:w,n:replay(lined(v[1]||['0']),()=>cx.expr())}
  if(w.endsWith('map'))return {k:'arr',of:pair(v[0],v[1]),list:true,box:'map',key:v[0],val:v[1]}
  return {k:'arr',of:v[0],list:true,box:w.endsWith('set')?'set':w,...(w.endsWith('set')&&{key:v[0]})}
 }
 // Étoiles et esperluette après le type : const char* est un texte, int* un pointeur, int& une référence.
 function pointer(type){
  let ref=false,star=false,fixed=false
  while(['*','&','const'].includes(peek())){
   const t=take()
   if(t==='*'){star=true;fixed=false}else if(t==='const')fixed=true
   if(t==='*')type=type.ch?{k:'string',lit:true}:type.k==='string'||type.k==='dyn'?type:{k:'ptr',of:type}
   if(t==='&')ref=true
  }
  return {type,ref,star,fixed}
 }
 function sizes(type){
  const dims=[]
  while(eat('[')){dims.push(peek()===']'?null:cx.expr());take(']')}
  for(let k=dims.length;k--;)type={k:'arr',of:type,n:dims[k]}
  return type
 }
 const typeOfWord=t=>{const [bits,un]=cppInts[t];return t==='char'?{k:'int',bits,un,ch:true}:t==='bool'||t==='boolean'?{k:'int',bits:1,un:1,bool:true}:{k:'int',bits,un}}
 // Pointeur de fonction : void (*rappel)(int), ou un tableau de rappels.
 function pointed(){
  take('(');take('*');const name=isName(peek())?take():'',type=sizes({k:'dyn'});take(')');take('(');cx.params();return {name,type}
 }
 // using Nom = type;   using namespace std;
 function using(){
  take('using');if(eat('namespace')||peek(1)!=='='){while(peek()&&!eat(';'))cx.i++;return}
  const n=take();take('=');const b=baseType(),p=pointer(b.type)
  if(peek()==='('){let deep=0;do{const x=take();deep+=x==='('?1:x===')'?-1:0}while(deep||peek()==='(');types.set(n,{k:'dyn'})}
  else types.set(n,sizes(p.type))
  take(';')
 }
 function unknownType(){
  if(!isName(peek())||!isName(peek(1))||['return','else','case','goto','new','delete','using'].includes(peek())||isTypeWord(peek()))return
  if(lenient){types.set(peek(),{k:'dyn'});return true}
  fail(cppUnknown(peek()))
 }
 function enumDef(){
  take('enum');const own=eat('class')||eat('struct')
  const name=isName(peek())?take():'',full=n=>own?name+'::'+n:n
  if(name)enums.set(name,own?'class':true)
  if(eat(':'))baseType()
  take('{');let prev=null;const l=line()
  while(peek()!=='}'){
   const n=take(),nl=line(),init=eat('=')?cx.expr():prev?{k:'bin',op:'+',a:{k:'name',v:prev,l:nl},b:{k:'num',v:1,type:{k:'int',bits:0,un:0},l:nl},l:nl}:{k:'num',v:0,type:{k:'int',bits:0,un:0},l:nl}
   const large=init.k==='num'&&init.v>32767;globals.push({k:'decl',vars:[{name:full(n),type:{k:'int',bits:large?32:0,un:+(large&&init.v>2147483647)},init,fixed:true,l:nl}],l:nl});prev=full(n)
   if(!eat(','))break
  }
  take('}')
  return {type:{k:'int',bits:0,un:0},name,l}
 }
 // Nom d'une fonction membre, opérateurs compris : operator+, operator[], operator().
 function memberName(){
  if(!eat('operator'))return take()
  let op=take();if(op==='('||op==='[')op+=take(op==='('?')':']')
  return 'operator'+op
 }
 // struct, class, enum ou typedef, suivis éventuellement de variables.
 function typeDef(){
  if(peek()==='typedef'){
   take()
   if(['struct','enum','class'].includes(peek())&&(peek(1)==='{'||peek(2)==='{'||peek()==='enum'&&[peek(1),peek(2),peek(3)].includes(':'))){const d=peek()==='enum'?enumDef():cx.structDef(),n=take();take(';');types.set(n,d.type);return null}
   const b=baseType(),p=pointer(b.type)
   if(peek()==='('&&peek(1)==='*'){const v=pointed();types.set(v.name,v.type);take(';');return null}
   const n=take();if(eat('(')){cx.params();types.set(n,{k:'dyn'})}else types.set(n,sizes(p.type));take(';');return null
  }
  const kind=peek(),body=peek(1)==='{'||peek(2)==='{'||peek(2)===':'||peek(2)==='final'||peek(3)==='{'||peek(3)===':'&&kind==='enum'||peek(2)===';'
  if(!body)return cx.declaration()
  const d=kind==='enum'?enumDef():cx.structDef()
  if(eat(';'))return null
  const vars=[]
  do{const nl=line(),p=pointer(d.type),n=take(),v={name:n,type:sizes(p.type),l:nl};if(eat('='))v.init=peek()==='{'?cx.braces():cx.expr();vars.push(v)}while(eat(','))
  take(';');return {k:'decl',vars,l:d.l}
 }
 // « static const struct { … } x; », « static enum { … } etat; » : les mots placés devant s'appliquent à la variable.
 function wordsThenType(){
  let ahead=0;const isRtc=w=>Object.hasOwn(rtcWords,w)
  while(['static','const','constexpr','volatile'].includes(peek(ahead))||isRtc(peek(ahead)))ahead++
  if(!ahead||!['struct','class','enum'].includes(peek(ahead))||![peek(ahead+1),peek(ahead+2),peek(ahead)==='enum'&&peek(ahead+3)].includes('{'))return undefined
  const words=Array.from({length:ahead},(_,k)=>peek(k)),rtc=words.find(isRtc);cx.i+=ahead
  const d=typeDef();if(d)for(const v of d.vars||[])Object.assign(v,{static:words.includes('static'),fixed:words.includes('const')||words.includes('constexpr'),...(rtc&&{rtc:rtcWords[rtc]})})
  return d||null
 }
 Object.assign(cx,{baseType,sizes,pointer,typeHere,stdBoxes,memberName,typeOfWord,pointed,using,typeDef,wordsThenType,unknownType})
}
