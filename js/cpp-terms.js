// Expressions du C++, de la plus simple à l’affectation.
// Une partie du lecteur C++, assemblé par cppParse (cpp.js). « cx » réunit ce que les parties partagent ; cx.i est le mot en cours.
function cppReadTerms(cx){
 const {peek,isName,take,eat,line,typeHere,baseType,pointer,text,fail,lambdas,funcs,stdBoxes,models,instance,angles,replay,lined,sizes,memberName,enums,structs,types,
  kitClass,typeOfWord,kitNow,placed,lenient}=cx
 const assigns=new Set(['=','+=','-=','*=','/=','%=','&=','|=','^=','<<=','>>='])
 function list(end){
  const items=[]
  while(peek()!==end){
   // « .champ = valeur » : le champ est nommé, dans l'ordre de la structure.
   let field=null;if(end==='}'&&peek()==='.'&&isName(peek(1))){take();field=take();if(peek()!=='{')take('=')}
   const x=peek()==='{'?braces():expr();items.push(field?{...x,field}:x);if(!eat(','))break
  }
  take(end);return items
 }
 function braces(){const l=line();take('{');return {k:'list',items:list('}'),l}}
 function primary(){
  const l=line();let t=take()
  if(t==='('){
   if(typeHere()){
    const start=cx.i,{type}=baseType(),p=pointer(type)
    if(peek()===')'){take(')');return {k:'cast',type:p.type,a:unary(),l}}
    cx.i=start
   }
   const a=comma();take(')');return a
  }
  if(t[0]==='"'){let v=text(t);while(peek()?.[0]==='"')v+=text(take());return {k:'str',v,l}}
  if(t[0]==="'"){const v=text(t);if(!v)fail('Caractère vide entre apostrophes.',l);if(v.length>1)fail('Les apostrophes entourent un seul caractère. Pour un texte, utilise des guillemets.',l);return {k:'num',v:v.charCodeAt(0),type:{k:'int',bits:8,un:0,ch:true},l}}
  if(/^[\d.]/.test(t)&&t!=='.'&&t!=='...'){
   const hex=/^0[xXbB]/.test(t),body=hex?t.replace(/[uUlL]+$/,''):t.replace(/[uUlLfF]+$/,''),isF=!hex&&/[.eEfF]/.test(t)
   const v=!hex&&!isF&&/^0\d/.test(body)?parseInt(body,8):Number(body)
   if(Number.isNaN(v))fail('Nombre incorrect : '+t+'.',l)
   const u=/[uU]/.test(t.slice(body.length)),big=/[lL]/.test(t.slice(body.length))
   return {k:'num',v,type:isF?{k:'float',f32:/[fF]$/.test(t)}:{k:'int',bits:/ll/i.test(t)?64:big||v>2147483647?(v>4294967295?64:32):0,un:+(u||v>2147483647&&v<=4294967295),lit:true},l}
  }
  if(t==='['){ // Fonction anonyme [](){ … }, avec les variables qu'elle emporte : [x], [&x], [=], [&], [this], [n=2]
   const caps={all:'',own:false,names:new Map()}
   while(peek()!==']'){
    if(eat('=')||peek()==='&'&&[',',']'].includes(peek(1))&&eat('&'))caps.all=cx.tokens[cx.i-1]
    else{const star=eat('*'),ref=eat('&'),name=take();if(name==='this')caps.own=true;else if(star||!isName(name))fail('Entre crochets, écris les variables à emporter : [x] pour une copie, [&x] pour un lien.',l);else caps.names.set(name,{ref,init:eat('=')?expr():null})}
    if(!eat(','))break
   }
   take(']')
   const args=eat('(')?params():[]
   if(eat('mutable'))caps.mutable=true
   if(eat('->')){const b=baseType();pointer(b.type)}
   const name='λ'+(lambdas.length+1);lambdas.push(name)
   funcs.set(name,{name,args,type:{k:'auto'},body:cx.block(),l,caps});return {k:'name',v:name,l,lambda:true}
  }
  if(t==='sizeof'){
   if(peek()==='('&&(cx.i++,typeHere()?true:(cx.i--,false))){const {type}=baseType(),p=pointer(type);take(')');return {k:'sizeof',type:p.type,l}}
   return {k:'sizeof',a:unary(),l}
  }
  if(t==='new'){
   const b=baseType(),p=pointer(b.type);if(eat('[')){const n=expr();take(']');return {k:'new',type:{k:'arr',of:p.type},n,args:[],l}}
   const args=eat('(')?list(')'):peek()==='{'?braces().items:[];return {k:'new',type:p.type,args,l}
  }
  if(t==='::')return primary()
  if(t==='std'&&peek()==='::'&&/^make_(?:pair|unique|shared)$/.test(peek(1)||'')){
   take();if(take()==='make_pair'){take('(');return {k:'list',items:list(')'),l}}
   take('<');const b=baseType();take('>');take('(');return {k:'new',type:b.type,args:list(')'),l}
  }
  if(t==='std'&&peek()==='::'&&stdBoxes.has(peek(1))){cx.i--;const b=baseType();if(peek()==='{')return {k:'cast',type:b.type,a:braces(),l};take('(');return {k:'new',type:b.type,args:list(')'),value:true,l}}
  if(/^(?:static|reinterpret|const)_cast$/.test(t)&&eat('<')){const b=baseType(),p=pointer(b.type);take('>');take('(');const a=expr();take(')');return {k:'cast',type:p.type,a,l}}
  if(isName(t)){
   if(models.has(t)&&peek()==='<'){
    const m=models.get(t)
    if(m.kind==='class')t=instance(t)
    else return {k:'name',v:t,given:angles().map((v,k)=>m.names[k]?.type?replay(lined(v),()=>sizes(pointer(baseType().type).type)):v),l}
   }
   if(peek()==='::'){
    take();let v=peek()==='operator'?memberName():take()
    while(!t.startsWith('BLE')&&peek()==='::'&&(enums.has(v)||structs.has(v)||types.has(v))){t=v;take();v=take()}
    if(enums.get(t)==='class')return {k:'name',v:t+'::'+v,l}
    const box=kitClass(t);if(box&&Object.hasOwn(kit[box].enums||{},v))return {k:'num',v:kit[box].enums[v],type:{k:'int',bits:0,un:0},l}
    if(box&&Object.hasOwn(kit[box].statics||{},v))return {k:'name',v:box+'.'+v,l}
    if(structs.has(t)&&!/^BLE/.test(t))return {k:'name',v,cls:t,l}
    if(/^(?:OpenThread|OThreadCoAP|ZigbeeCore)$/.test(t))return {k:'member',a:{k:'name',v:t==='OpenThread'?'OThread':t==='ZigbeeCore'?'Zigbee':t,l},v,l}
    if(t==='DeserializationError'&&jsonErrors.includes(v))return {k:'num',v:jsonErrors.indexOf(v),type:{k:'int',bits:0,un:0},l}
    if(t.startsWith('BLE')){
     const w=v==='Status'&&eat('::')?take():v,s=bleStatic(t,w)
     if(typeof s==='number')return {k:'num',v:s,type:{k:'int',bits:0,un:0},l}
     if(s)return {k:'name',v:s,l}
     return {k:'name',v:w,l}
    }
    // Fonctions de bibliothèque appelées sans objet : Adafruit_NeoPixel::Color(…).
    if(['Adafruit_NeoPixel','MFRC522'].includes(t)&&peek()==='(')return {k:'name',v:t+'.'+v,l}
    return {k:'name',v:t==='DeserializationOption'?t+'.'+v:v,l}
   }
   if(peek()==='('&&(cppInts[t]||['float','double','String'].includes(t)||structs.has(t)||types.has(t))){
    take('(');const args=list(')')
    if(t==='word'&&args.length===2)return {k:'call',fn:{k:'name',v:'makeWord',l},args,l}
    if(structs.has(t))return {k:'new',type:{k:'obj',name:t},args,value:true,l}
    if(['obj','net'].includes(types.get(t)?.k))return {k:'new',type:types.get(t),args,value:true,l}
    if(t==='String')return {k:'call',fn:{k:'name',v:'String',l},args,l}
    cx.i-- ;cx.i++
    return {k:'cast',type:types.get(t)||(t==='float'||t==='double'?{k:'float',f32:t==='float'}:typeOfWord(t)),a:args[0]||{k:'num',v:0,type:{k:'int',bits:0,un:0},l},l}
   }
   if(structs.has(t)&&peek()==='{')return {k:'cast',type:{k:'obj',name:t},a:braces(),l}
   return {k:'name',v:t,l}
  }
  fail('Vérifie « '+t+' ». Une valeur est attendue ici.',l)
 }
 function postfix(){
  let a=primary()
  while(true){
   const l=line(),t=peek()
   if(t==='('){take();a={k:'call',fn:a,args:list(')'),l}}
   else if(t==='['){take();a={k:'index',a,i:expr(),l};take(']')}
   else if(t==='.'||t==='->'){take();const v=take();if(!isName(v))fail('Un nom est attendu après « '+t+' ».',l);a={k:'member',a,v,l};if(v==='addLeds'&&peek()==='<'&&kitNow?.names.has('CLEDController')){const own=angles().map((p,k)=>p.length===1&&(!k||/^[RGB]{3}$/.test(p[0]))?{k:'str',v:p[0],l}:replay(lined(p),()=>expr()));take('(');a={k:'call',fn:a,args:[...own,...list(')')],l};continue}if(peek()==='<'&&['as','is','to','add'].includes(v)){const back=cx.i++;if(typeHere()){const b=baseType();a.tpl=pointer(b.type).type;take('>')}else cx.i=back}}
   else if(t==='++'||t==='--'){take();a={k:'step',a,by:t==='++'?1:-1,post:true,l}}
   else return a
  }
 }
 function unary(){
  const l=line(),t=peek()
  if(t==='++'||t==='--'){take();return {k:'step',a:unary(),by:t==='++'?1:-1,l}}
  if(['!','-','~','+','*','&'].includes(t)){take();return {k:'unary',op:t,a:unary(),l}}
  if(t==='delete'){take();if(eat('['))take(']');unary();return {k:'num',v:0,type:{k:'int',bits:0,un:0},l}}
  return postfix()
 }
 function binary(min){
  let a=unary()
  while(Object.hasOwn(cppRank,peek()||'')&&cppRank[peek()]>=min){const l=line(),op=take();a={k:'bin',op,a,b:binary(cppRank[op]+1),l}}
  return a
 }
 function expr(){const s=cx.i;return placed(s,assignment())}
 function assignment(){
  const a=binary(1),l=line()
  if(peek()==='?'){take();const yes=expr();take(':');return {k:'cond',a,yes,no:expr(),l}}
  if(assigns.has(peek())){const op=take();return {k:'assign',op,a,b:peek()==='{'?braces():expr(),l}}
  return a
 }
 function comma(){const s=cx.i;return placed(s,commas())}
 function commas(){
  let a=expr()
  while(peek()===','){const l=line();take();a={k:'comma',a,b:expr(),l}}
  return a
 }
 function params(){
  const args=[]
  while(peek()!==')'){
   if(peek()==='void'&&peek(1)===')'){take();break}
   if(eat('...'))break
   if(!typeHere()&&isName(peek())&&(isName(peek(1))||lenient&&['&','*'].includes(peek(1)))){if(lenient)types.set(peek(),{k:'dyn'});else fail('Type non reconnu : '+peek()+'.')}
   const b=baseType(),p=pointer(b.type);let name=''
   if(peek()==='('){take();take('*');name=take();take(')');take('(');params();args.push({name,type:{k:'dyn'}});if(!eat(','))break;continue}
   if(isName(peek()))name=take()
   const type=sizes(p.type),arg={name,type:type.k==='arr'&&type.of.ch?{...type}:type,ref:p.ref&&!b.fixed}
   if(eat('='))arg.init=expr()
   args.push(arg);if(!eat(','))break
  }
  take(')');return args
 }
 Object.assign(cx,{params,binary,expr,braces,list,comma})
}
