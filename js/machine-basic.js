// Petit langage de secours : traduction Python, puces et anciens essais. Le C++ passe par cpp.js.
// Une partie de la carte simulée, assemblée par machine() (engine.js). « cx » réunit ce que les parties partagent.
function machineBasic(cx){
 const {vm,funcs,vars}=cx
 // Appel d'une fonction du programme depuis une bibliothèque. cpp.js le remplace par un vrai déroulement pas à pas.
 vm.flow=function*(name,values){return runFunction(funcs.get(name),values,name)}
 cx.depth=0;cx.quota=0;cx.seed=1
 function assign(op,value){
  if(!op.name)return
  if(op.index){
   const idx=evaluate(op.index)
   if(!Array.isArray(vars[op.name])||!Number.isInteger(idx)||idx<0||idx>4095)throw Error('Indice de tableau invalide.')
   vars[op.name][idx]=value
  }else vars[op.name]=value
 }
 function runFunction(fun,values,name){
  if(fun?.run)return fun.run(values)
  const mark=vm.enter(name)
  if(++cx.depth>24)throw Error('Trop d’appels imbriqués.')
  const old=fun.args.map(k=>vars[k])
  fun.args.forEach((k,i)=>vars[k]=values[i])
  let pc=0
  try{
   while(pc<fun.body.length){
    if(++cx.quota>4096)throw Error('Boucle trop longue dans une fonction.')
    const line=fun.body[pc++]
    if(line.result)return evaluate(line.result)
    if(line.jump!==undefined){if(!line.test||!evaluate(line.test))pc=line.jump}
    else assign(line,evaluate(line.expr))
   }
  }finally{vm.leave(mark);cx.depth--;fun.args.forEach((k,i)=>{if(old[i]===undefined)delete vars[k];else vars[k]=old[i]})}
 }
 function evaluate(node){
  if(node.yes)return evaluate(node.test)?evaluate(node.yes):evaluate(node.no)
  if(node.items)return node.items.map(evaluate)
  if(node.index){
   const index=evaluate(node.index)
   if(!Array.isArray(vars[node.t])||!Number.isInteger(index)||index<0||index>=vars[node.t].length)throw Error('Élément du tableau introuvable.')
   return vars[node.t][index]
  }
  const {t,call,op}=node
  if(t!==undefined){
   if(t[0]==='"')return JSON.parse(t)
   if(!isNaN(+t))return +t
   if(t in vars)return vars[t]
   if(funcs.has(t))return t
   throw Error('Déclare la variable '+t+' avant son utilisation.')
  }
  if(call){
   const args=node.args.map(evaluate)
   if(funcs.has(call))return runFunction(funcs.get(call),args,call)
   return vm.call(call,args)
  }
  const a=evaluate(node.a)
  if(op==='&&'&&!a)return 0
  if(op==='||'&&a)return 1
  const b=node.b&&evaluate(node.b)
  switch(op){
   case 'negative':return -a
   case '~':return ~a
   case '<<':return a<<b
   case '>>':return a>>b
   case '&':return a&b
   case '|':return a|b
   case '^':return a^b
   case '!':return +!a
   case '+':{const v=a+b;if(typeof v==='string'&&v.length>16384)throw Error('Texte trop long.');return v}
   case '-':return a-b
   case '*':return a*b
   case '/':return (!isPy()&&Number.isInteger(a)&&Number.isInteger(b)&&b&&!node.a.t?.includes('.')&&!node.b.t?.includes('.'))?Math.trunc(a/b):a/b
   case '%':return a%b
   case '==':return +(a===b)
   case '!=':return +(a!==b)
   case '<':return +(a<b)
   case '>':return +(a>b)
   case '<=':return +(a<=b)
   case '>=':return +(a>=b)
   case '&&':return +(a&&b)
   case '||':return +(a||b)
  }
 }
 Object.assign(cx,{runFunction,evaluate,assign})
}
// Lecture de ce petit langage : texte → liste d'instructions et de sauts, sans évaluation de JavaScript.
function compile(source){
 // Les attributs des fonctions d'interruption (IRAM_ATTR…) et volatile ne changent rien ici.
 const cleaned=source.replace(/\b(?:IRAM_ATTR|ARDUINO_ISR_ATTR|ICACHE_RAM_ATTR)\b/g,'').replace(/\bvolatile\s+/g,'').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' '))
 const matches=Array.from(cleaned.matchAll(/"(?:[^"\\]|\\.)*"|[a-zA-Z_]\w*(?:\.\w+)?|0[xX][a-fA-F0-9]+|0[bB][01]+|\d+(?:\.\d+)?|<<|>>|==|!=|>=|<=|&&|\|\||\S/g))
 const tokens=matches.map(m=>m[0])
 const breaks=[]
 for(let j=0;j<cleaned.length;j++)if(cleaned[j]==='\n')breaks.push(j)
 let current=0
 const rows=matches.map(m=>{
  while(current<breaks.length&&breaks[current]<m.index)current++
  return current+1
 })
 const lineAt=()=>rows[i]??breaks.length+1
 let i=0
 const peek=()=>tokens[i]
 const funcs=new Map()
 function take(want){
  const line=lineAt()
  const t=tokens[i++]
  if(want===';'&&t!==want){
   throw Object.assign(Error('Ajoute un point-virgule en fin de ligne.'),{line:rows[i-2]||line})
  }
  if(!t||want&&want!==t)throw Object.assign(Error('Vérifie « '+(t||'fin')+' ». Il manque '+(want||'une expression')+'.'),{line})
  return t
 }
 function expr(min=1){
  const t=take()
  let a
  if(t==='('){a=expr();take(')')}
  else if(['!','-','~'].includes(t))a={op:t==='-'?'negative':t,a:expr(11)}
  else if(t==='&'&&/^[A-Za-z_]\w*$/.test(peek()))a={t:take()}
  else if(t==='['||t==='{'){
   const end=t==='['?']':'}',items=[]
   while(peek()!==end){items.push(expr());if(peek()!==',')break;take()}
   take(end);a={items}
  }else if(peek()==='['){take();a={t,index:expr()};take(']')}
  else if(peek()==='('){
   take()
   const args=[]
   if(peek()!==')')while(true){args.push(expr());if(peek()!==',')break;take()}
   take(')')
   a={call:t,args}
  }else a={t}
  while(Object.hasOwn(cppRank,peek())&&cppRank[peek()]>=min){
   const op=take()
   a={op,a,b:expr(cppRank[op]+1)}
  }
  if(min===1&&peek()==='?'){
   take();const yes=expr();take(':');a={test:a,yes,no:expr()}
  }
  return a
 }
 function statement(out){
  if(peek()==='{'){
   take()
   while(peek()!=='}')statement(out)
   take()
  }else if(peek()==='for'||peek()==='while'){
   const loopType=take();take('(')
   if(loopType==='for')statement(out)
   const start=out.length,cond={line:lineAt(),test:expr()}
   out.push(cond)
   let inc
   if(loopType==='for'){
    take(';');const name=take(),sym=take()
    if(sym==='=')inc={name,expr:expr()}
    else{take(sym);inc={name,expr:{op:sym,a:{t:name},b:{t:'1'}}}}
   }
   take(')');statement(out)
   if(inc)out.push(inc)
   out.push({jump:start})
   cond.jump=out.length
  }else if(peek()==='return'){
   take();out.push({result:expr()});take(';')
  }else if(peek()==='if'){
   take();take('(')
   let cond={line:lineAt(),test:expr()};take(')');out.push(cond)
   statement(out)
   if(peek()==='else'){
    take()
    let jump={}
    out.push(jump)
    cond.jump=out.length
    statement(out)
    jump.jump=out.length
   }else cond.jump=out.length
  }else{
   while(['File','const','static','unsigned','int','bool','long','float','double','byte','String','char','size_t','uint8_t','int8_t','uint16_t','int16_t','uint32_t','int32_t','uint64_t','int64_t','hw_timer_t'].includes(peek()))take()
   if(peek()==='*')take()
   const line={line:lineAt()}
   if(tokens[i+1]==='['){
    line.name=take();take('[')
    if(peek()!==']')line.index=expr()
    take(']');take('=')
    line.expr=expr();take(';')
    if(line.expr.items)delete line.index
    out.push(line);return
   }
   if(['+','-'].includes(tokens[i+1])&&tokens[i+1]===tokens[i+2]){
    const name=take(),op=take();take(op);take(';')
    out.push({line:line.line,name,expr:{op,a:{t:name},b:{t:'1'}}});return
   }
   if(tokens[i+1]===';'&&/^\w+$/.test(peek())){line.name=take();take(';');line.expr={t:'0'};out.push(line);return}
   if(tokens[i+1]==='='){line.name=take();take()}
   line.expr=expr()
   take(';')
   out.push(line)
  }
 }
 let out=[],loop,setup=false
 while(peek()){
  if(['void','int','bool','long','float'].includes(peek())&&tokens[i+2]==='('){
   take()
   const name=take()
   if(name==='loop')loop=out.length
   else if(name==='setup')setup=true
   else{
    const args=[],body=[]
    take('(')
    while(peek()!==')'){
     if(['int','bool','long','float','byte'].includes(peek()))take()
     args.push(take());if(peek()!==',')break;take(',')
    }
    take(')');statement(body);funcs.set(name,{args,body});continue
   }
   take('(');take(')');statement(out)
  }else statement(out)
 }
 if(!setup||loop===undefined||loop===out.length)throw Error('Ajoute setup() et une boucle loop() non vide.')
 return {out,loop,funcs}
}
