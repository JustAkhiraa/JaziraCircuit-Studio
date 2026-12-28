// Interpréteur C++ du studio : lit un croquis Arduino, puis l'exécute instruction par instruction, sans eval.
// Couvre les types (tailles et débordements), les portées, les textes, les tableaux, struct, class, enum, switch,
// les références, les macros et les conditions du préprocesseur. Limites : pas de fonction modèle dans une classe, STL partielle.
// Le temps simulé avance aussi à l'intérieur des fonctions : delay() dans une fonction laisse vivre le montage.

// Texte brut R"nom( … )nom", utilisé pour les pages web : il devient un texte ordinaire, sans décaler les lignes.
// keep : chaque ligne devient un morceau de texte de même longueur.
function cppRawText(text,keep){
 if(!text.includes('R"'))return text
 return text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\bR"([^()\\\s]{0,16})\(([\s\S]*?)\)\1"/g,(all,name,body)=>{
  if(body===undefined)return all
  if(keep)return all.split('\n').map(l=>l.length<2?' '.repeat(l.length):'"'+l.slice(1,-1).replace(/"/g,"'").replace(/\\/g,'/')+'"').join('\n')
  return '"'+body.replace(/\r\n/g,'\n').replace(/[\\"]/g,'\\$&').replace(/\n/g,'\\n')+'"'+'\n'.repeat(body.split('\n').length-1)
 })
}
// --- Préprocesseur : #define (avec ou sans paramètres), #if, #ifdef, #else. Les numéros de ligne ne bougent pas.
// keep : garde le texte à sa place exacte (pour les blocs). Seules les lignes # et les parties inactives sont effacées.
function cppPreprocess(text,defined={},keep=false,places){
 text=cppRawText(text.replace(/\r(?=\n)/g,keep?' ':''),keep) // Fins de ligne de Windows.
 const macros=new Map(Object.entries(defined).map(([k,v])=>{const m=k.match(/^(\w+)\((.*)\)$/);return m?[m[1],{args:m[2].split(','),body:String(v)}]:[k,{body:String(v)}]}))
 const lines=text.replace(/\\\r?\n/g,'\u0001').split('\n'),out=[],stack=[]
 const word=/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\/.*|\d[\w.]*|[A-Za-z_]\w*/g
 function expand(line,busy=new Set()){
  let res='',last=0,m
  const re=new RegExp(word.source,'g')
  while((m=re.exec(line))){
   const def=/^[A-Za-z_]/.test(m[0])&&!busy.has(m[0])?macros.get(m[0]):null
   if(!def)continue
   let end=re.lastIndex,body=def.body
   if(def.args){
    const open=line.slice(end).match(/^\s*\(/)
    if(!open)continue
    let i=end+open[0].length,depth=1,part='',list=[]
    for(;i<line.length&&depth;i++){
     const c=line[i]
     if('([{'.includes(c))depth++
     if(')]}'.includes(c))depth--
     if(depth===1&&c===','){list.push(part);part=''}else if(depth)part+=c
    }
    list.push(part);end=i
    // « #x » donne le texte écrit, « a##b » colle deux mots ; les autres valeurs sont remplacées d'abord.
    const raw=list.map(v=>v.trim()),at=w=>def.args.indexOf(w);list=raw.map(v=>expand(v,busy))
    body=body.replace(/("(?:[^"\\]|\\.)*")|\s*##\s*(\w+)|(\w+)(?=\s*##)|#\s*([A-Za-z_]\w*)|([A-Za-z_]\w*)/g,(m,s,after,before,text,w)=>{
     if(s)return s
     if(text!=null)return at(text)<0?m:JSON.stringify(raw[at(text)]??'')
     if(after!=null)return at(after)<0?after:raw[at(after)]??''
     if(before!=null)return at(before)<0?before:raw[at(before)]??''
     return at(w)<0?w:list[at(w)]??''
    })
   }
   res+=line.slice(last,m.index)+expand(body,new Set([...busy,m[0]]))
   last=re.lastIndex=end
  }
  return res+line.slice(last)
 }
 const truth=expr=>{
  const s=expand(expr.replace(/\bdefined\s*(?:\(\s*(\w+)\s*\)|(\w+))/g,(_,a,b)=>+macros.has(a||b))).replace(/[A-Za-z_]\w*/g,'0').replace(/(\d)[uUlL]+/g,'$1')
  try{return !!cppConstant(s)}catch{return false}
 }
 // Une ligne « #define » écrite dans un commentaire /* … */ ne compte pas.
 const asleep=new Set();let at=0
 for(const m of lines.join('\n').matchAll(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|\n/g)){if(m[0]==='\n'){at++;continue}const n=m[0].split('\n').length-1;for(let k=1;k<=n;k++)asleep.add(at+k);at+=n}
 let row=-1
 for(const raw of lines){
  row++
  const extra='\n'.repeat((raw.match(/\u0001/g)||[]).length),line=raw.replaceAll('\u0001',' ')
  const d=asleep.has(row)?null:line.match(/^\s*#\s*(\w+)\s*(.*)$/),live=stack.every(s=>s.on)
  if(keep){const full=raw.replaceAll('\u0001',' \n');out.push(!d&&live?full:full.replace(/[^\n]/g,' '))}
  if(!d){if(!keep){const at=places?.[row];macros.set('__LINE__',{body:String(at?.line||row+1)});if(at)macros.set('__FILE__',{body:'"'+at.file+'"'});out.push((live?expand(line):'')+extra)}continue}
  if(!keep)out.push(extra)
  const rest=d[2].replace(/\/\/.*$|\/\*.*?\*\//g,'').trim()
  if(d[1]==='ifdef'||d[1]==='ifndef'){const on=macros.has(rest.split(/\s/)[0])===(d[1]==='ifdef');stack.push({on,done:on})}
  else if(d[1]==='if'){const on=live&&truth(rest);stack.push({on,done:on})}
  else if(d[1]==='elif'){const s=stack.at(-1);if(s){s.on=!s.done&&truth(rest);s.done||=s.on}}
  else if(d[1]==='else'){const s=stack.at(-1);if(s){s.on=!s.done;s.done=true}}
  else if(d[1]==='endif')stack.pop()
  else if(live&&d[1]==='define'){
   const m=rest.match(/^(\w+)(\(([^)]*)\))?\s*(.*)$/)
   if(m)macros.set(m[1],{args:m[2]?m[3].split(',').map(s=>s.trim()).filter(Boolean):null,body:m[4]})
  }else if(live&&d[1]==='undef')macros.delete(rest)
  else if(live&&d[1]==='include'&&rest[0]==='"'&&!keep)throw Object.assign(Error('Fichier introuvable : '+rest.split('"')[1]),{line:out.join('\n').split('\n').length})
  else if(live&&d[1]==='error'&&!keep)throw Object.assign(Error('#error : '+rest),{line:out.join('\n').split('\n').length})
 }
 return out.join('\n')
}
// Priorité des opérateurs du C, du plus faible au plus fort.
const cppRank={'||':1,'&&':2,'|':3,'^':4,'&':5,'==':6,'!=':6,'<':7,'>':7,'>=':7,'<=':7,'<<':8,'>>':8,'+':9,'-':9,'*':10,'/':10,'%':10}
const cppUnknown=name=>'Bibliothèque ou type non reconnu : '+name+'. Le studio ne sait pas encore l’imiter.'
// Petite calculatrice pour les conditions #if.
function cppConstant(text){
 const t=text.match(/0[xX][\da-fA-F]+|\d+|&&|\|\||[=!<>]=|<<|>>|\S/g)||[];let i=0
 const unary=()=>{const k=t[i++];if(k==='(' ){const v=run(1);i++;return v}if(k==='!')return +!unary();if(k==='-')return -unary();if(k==='~')return ~unary();return Number(k)||0}
 const calc={'||':(a,b)=>+(a||b),'&&':(a,b)=>+(a&&b),'|':(a,b)=>a|b,'^':(a,b)=>a^b,'&':(a,b)=>a&b,'==':(a,b)=>+(a===b),'!=':(a,b)=>+(a!==b),'<':(a,b)=>+(a<b),'>':(a,b)=>+(a>b),'<=':(a,b)=>+(a<=b),'>=':(a,b)=>+(a>=b),'<<':(a,b)=>a<<b,'>>':(a,b)=>a>>b,'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>Math.trunc(a/b),'%':(a,b)=>a%b}
 function run(min){let a=unary();while(cppRank[t[i]]>=min){const op=t[i++];a=calc[op](a,run(cppRank[op]+1))}return a}
 return run(1)
}

// --- Lecture : texte → arbre.
const cppInts={char:[8,0],bool:[1,1],boolean:[1,1],byte:[8,1],word:[16,1],short:[16,0],int:[0,0],long:[32,0],size_t:[32,1],
 int8_t:[8,0],uint8_t:[8,1],int16_t:[16,0],uint16_t:[16,1],int32_t:[32,0],uint32_t:[32,1],int64_t:[64,0],uint64_t:[64,1],
 time_t:[64,0],pin_size_t:[8,1],gpio_num_t:[32,0],esp_err_t:[32,0],TickType_t:[32,1],BaseType_t:[32,0],UBaseType_t:[32,1],...(Object.fromEntries(sleepTypes.map(k=>[k,[32,0]]))),ptrdiff_t:[32,0],intptr_t:[32,0],uintptr_t:[32,1],ssize_t:[32,0]}
const cppWords=new Set([...Object.keys(cppInts),...Object.keys(rtcWords),'float','double','void','auto','String','File','unsigned','signed','const','static','volatile','extern','inline','constexpr','register','hw_timer_t','portMUX_TYPE','__FlashStringHelper','Preferences','mutable','virtual','explicit',...(['IPAddress',...netClasses,...Object.keys(netAlias),...netInts,...netStructs]),...(Object.keys(timeStructs)),...(Object.keys(panelStructs)),...(jsonClasses.keys())])
// Fiche d'une carte destinataire, pour ESP-NOW.
const cppPeer=name=>({name,fields:[['peer_addr',6],['lmk',16],['channel'],['ifidx'],['encrypt']].map(([n,size])=>({name:n,type:size?{k:'arr',of:{k:'int',bits:8,un:1},size}:{k:'int',bits:8,un:1}})),methods:new Map(),ctors:[]})
// Nom court d'un type : il distingue deux fonctions de même nom.
const cppTag=t=>!t?'':t.k==='int'?t.bool?'bool':t.ch?'char':(t.un?'u':'')+(t.bits?'int'+t.bits:'int'):t.k==='float'?t.f32?'float':'double':t.k==='string'?t.ip?'IPAddress':t.lit?'char*':'String':t.k==='obj'?t.name:t.k==='net'||t.k==='json'?t.cls:t.k==='ptr'||t.k==='arr'&&!t.list?t.of?.ch?'char*':cppTag(t.of)+'*':t.k==='arr'?'liste·'+cppTag(t.of):t.tpl||t.k
const cppSig=args=>args.map(a=>cppTag(a.type)).join()
const cppChain=f=>{const list=[];for(;f;f=f.also)list.push(f);return list}
// Range une fonction. Mêmes types : elle complète l'annonce. Types différents : les deux existent.
function cppOverload(map,fn,fresh){
 const list=fresh?[]:cppChain(map.get(fn.name)),k=list.findIndex(f=>cppSig(f.args)===cppSig(fn.args))
 if(k>=0){
  const old=list[k];if(fn.proto&&old.body){old.virtual||=fn.virtual;return old}
  fn.args.forEach((a,j)=>{a.init??=old.args[j].init});fn.virtual||=old.virtual;fn.stat||=old.stat;list[k]=fn
 }else list.push(fn)
 list.forEach((f,j)=>{f.also=list[j+1]||null});map.set(fn.name,list[0]);return fn
}
// lenient : lecture pour les blocs. Un type inconnu est accepté, setup() et loop() ne sont pas obligatoires.
function cppParse(source,lenient=false){
 const cx={source,lenient}
 cppReadWords(cx);cppReadTemplates(cx);cppReadTypes(cx);cppReadTerms(cx);cppReadBlocks(cx)
 const {eat,peek,using,model,take,isName,wordsThenType,globals,typeDef,structs,outsideMember,line,block,funcs,fail,placed,typeHere,unknownType,pointer,baseType,
  globalFunction,declaration,models,makeModel,kitNow}=cx
 let spaces=0
 while(cx.i<cx.tokens.length){
  if(eat(';'))continue
  if(peek()==='using'){using();continue}
  if(peek()==='#'){while(peek()&&!eat(';'))cx.i++;continue}
  if(peek()==='template'){model();continue}
  if(peek()==='namespace'){take();if(isName(peek()))take();take('{');spaces++;continue}
  if(spaces&&eat('}')){spaces--;continue}
  const kept=wordsThenType();if(kept!==undefined){if(kept)globals.push(kept);continue}
  if(['struct','class','enum','typedef'].includes(peek())){const d=typeDef();if(d)globals.push(d);continue}
  const start=cx.i
  if(structs.has(peek())&&peek(1)==='::'&&(peek(2)===peek()||['~','operator'].includes(peek(2)))){outsideMember();continue}
  // ISR(TIMER1_COMPA_vect) { … } : une fonction que la puce appelle seule.
  if(['ISR','SIGNAL'].includes(peek())&&peek(1)==='('&&isName(peek(2))){
   const l=line();cx.i+=2;const fn={name:take(),args:[],type:{k:'void'},l};while(peek()!==')')take();take(')');fn.body=block();if(funcs.has(fn.name))fail('Deux fonctions ISR('+fn.name+') dans le programme.',l);funcs.set(fn.name,placed(start,fn));continue
  }
  if(['EMPTY_INTERRUPT'].includes(peek())&&peek(1)==='('){const l=line();cx.i+=2;const name=take();take(')');eat(';');funcs.set(name,{name,args:[],type:{k:'void'},body:{k:'block',items:[],l},l});continue}
  if(!typeHere()&&!unknownType()){
   if(isName(peek())&&peek(1)==='(')fail('Écris le type avant « '+peek()+' », par exemple void '+peek()+'().')
   fail('Vérifie « '+peek()+' ». Cette ligne doit être dans une fonction.')
  }
  pointer(baseType().type);const name=peek()
  if(name==='operator'){cx.i=start;globalFunction();continue}
  if(isName(name)&&peek(1)==='::'){cx.i=start;outsideMember();continue}
  if(isName(name)&&peek(1)==='('){
   cx.i+=2;const call=peek()===')'||typeHere();cx.i=start
   if(call){globalFunction();continue}
  }
  cx.i=start;globals.push(placed(start,declaration()))
 }
 if(!lenient)if(!funcs.get('setup')?.body||!funcs.get('loop')?.body)throw Error('Ajoute setup() et loop() dans le programme.')
 return {structs,funcs,globals,models,makeModel,kit:kitNow,async:cx.tokens.includes('AsyncWebServer')}
}

// --- Valeurs : conversions, texte et mise en forme.
// Pointeur au milieu d'un tableau : une vue décalée sur le même tableau. Deux pointeurs égaux donnent la même vue.
const cppViews=new WeakMap(),cppOrigins=new WeakMap()
// Adresse affichée pour un tableau : inventée, mais stable pendant l'essai et alignée sur quatre octets.
const cppPlaces=new WeakMap();let cppNext=0x3FFB2000
function cppAddress(v,bytes=1){
 const s=cppSpot(v);if(!s?.base)return 0
 if(!cppPlaces.has(s.base)){cppPlaces.set(s.base,cppNext);cppNext+=Math.max(16,(s.base.length||4)*bytes+7&~3);if(cppNext>0x3FFDF000)cppNext=0x3FFB2000}
 return cppPlaces.get(s.base)+s.at*bytes
}
const cppSpot=v=>Array.isArray(v)?cppOrigins.get(v)||{base:v,at:0}:v?.arr?{base:v.arr,at:v.at}:null
function cppMove(v,n){
 if(typeof v==='string')return v.slice(n)
 const spot=cppSpot(v)
 if(!spot)throw Error(v?.get?'Ce pointeur ne désigne qu’une seule valeur : il ne peut pas avancer.':'Pointeur vide.')
 const {base}=spot,at=spot.at+n
 if(!at)return base
 let views=cppViews.get(base);if(!views)cppViews.set(base,views=new Map())
 let view=views.get(at)
 if(!view){
  const index=k=>typeof k==='string'&&/^-?\d+$/.test(k)?+k+at:null
  view=new Proxy(base,{get:(o,k)=>{if(k==='length')return Math.max(0,o.length-at);const i=index(k);return i==null?o[k]:o[i]},set:(o,k,x)=>{const i=index(k);if(i==null)return k==='length';o[i]=x;return true},has:(o,k)=>{const i=index(k);return i==null?k in o:i>=0&&i<o.length}})
  cppOrigins.set(view,{base,at});views.set(at,view)
 }
 return view
}
function cppText(v){return Array.isArray(v)?String.fromCharCode(...v.slice(0,(v.indexOf(0)+1||v.length+1)-1)):String(v??'')}
function cppFormat(v,type,arg){
 if(typeof v==='string')return v
 if(Array.isArray(v))return cppText(v)
 if(type?.k==='int'&&type.ch&&arg==null)return String.fromCharCode(v&255)
 if(typeof v!=='number')return v==null?'0':String(+v)
 if(type?.k==='float'||type?.k!=='int'&&!Number.isInteger(v)){
  if(Number.isNaN(v))return 'nan'
  if(!Number.isFinite(v))return v<0?'-inf':'inf'
  return v.toFixed(Math.max(0,Math.min(20,arg??2)))
 }
 if(v<0&&type?.k==='int'&&type.bits===64&&type.un)return BigInt.asUintN(64,BigInt(Math.trunc(v))).toString(arg||10).toUpperCase()
 if(arg==null||arg===10)return String(v)
 // Base 2, 8 ou 16 : un nombre négatif s'écrit sur 32 bits, comme sur la carte.
 return arg>=2&&arg<=36?(v<0?v+4294967296:v).toString(arg).toUpperCase():String(v)
}
// printf arrondit une égalité exacte vers le chiffre pair (2,25 → 2,2) ; Serial.print arrondit vers le haut.
function cppEven(v,d){
 const up=cppFormat(v,{k:'float'},d)
 if(!Number.isFinite(v)||!/\.\d*50*$/.test(v.toFixed(Math.min(100,d+40)))||!/^50*$/.test(v.toFixed(Math.min(100,d+40)).split('.')[1].slice(d)))return up
 const low=(Math.abs(v)-10**-d/2).toFixed(d),high=(Math.abs(v)+10**-d/2).toFixed(d),pick=+low.at(-1)%2?high:low
 return (v<0?'-':'')+pick
}
// %g : l'écriture la plus courte, avec exposant pour les très grands et très petits nombres.
function cppShort(v,digits){
 if(!Number.isFinite(v)||!v)return cppFormat(v,{k:'float'},0)
 const e=Math.floor(Math.log10(Math.abs(+v.toPrecision(digits))))
 if(e<-4||e>=digits){const [m,x]=v.toExponential(digits-1).split('e');return (m.includes('.')?m.replace(/\.?0+$/,''):m)+'e'+x[0]+x.slice(1).padStart(2,'0')}
 const s=v.toFixed(Math.max(0,digits-1-e));return s.includes('.')?s.replace(/\.?0+$/,''):s
}
function cppPrintf(format,args){
 let k=0
 return format.replace(/%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+))?(?:hh?|ll?|z)?([diuxXobcsfFeEgGp%])/g,(all,flags,width,precision,kind)=>{
  if(kind==='%')return '%'
  if(width==='*')width=args[k++]?.v
  if(precision==='*')precision=args[k++]?.v
  const {v,type}=args[k++]||{v:0}
  let s
  const n=Number(v)||0
  if(kind==='s')s=cppFormat(v,type).slice(0,precision==null?undefined:+precision)
  else if(kind==='c')s=typeof v==='string'?v[0]||'':String.fromCharCode(n)
  else if('fFeEgG'.includes(kind)){const d=precision==null?6:+precision;s='fF'.includes(kind)?cppEven(+v,d):'eE'.includes(kind)?(+v).toExponential(d).replace(/e([+-])(\d)$/,'e$10$2'):cppShort(+v,d||1);if(/[EG]/.test(kind))s=s.toUpperCase()}
  else if('di'.includes(kind))s=String(Math.trunc(n))
  else{const u=n<0?n+4294967296:Math.trunc(n);s=u.toString(({x:16,X:16,p:16,o:8,b:2})[kind]||10);if(kind==='X')s=s.toUpperCase();if(flags.includes('#')&&'xX'.includes(kind))s='0'+kind+s}
  if(flags.includes('+')&&'dfieEgG'.includes(kind)&&n>=0)s='+'+s
  if(width&&s.length<+width)s=flags.includes('-')?s.padEnd(+width):flags.includes('0')&&!'sc'.includes(kind)?(/^[+-]/.test(s)?s[0]+s.slice(1).padStart(+width-1,'0'):s.padStart(+width,'0')):s.padStart(+width)
  return s
 })
}
const cppNumber=s=>{const m=String(s).match(/^\s*[-+]?\d+/);return m?+m[0]:0},cppFloat=s=>{const m=String(s).match(/^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/);return m?+m[0]:0}
// Méthodes de la classe String. Celles de la seconde liste changent le texte.
const cppStringRead={length:s=>s.length,charAt:(s,i)=>s.charCodeAt(i)||0,indexOf:(s,x,from)=>s.indexOf(typeof x==='number'?String.fromCharCode(x):x,from),lastIndexOf:(s,x,from)=>s.lastIndexOf(typeof x==='number'?String.fromCharCode(x):x,from),
 substring:(s,a,b)=>s.substring(a,b),toInt:cppNumber,toFloat:cppFloat,toDouble:cppFloat,startsWith:(s,x,at)=>+s.startsWith(x,at),endsWith:(s,x)=>+s.endsWith(x),equals:(s,x)=>+(s===cppText(x)),equalsIgnoreCase:(s,x)=>+(s.toLowerCase()===cppText(x).toLowerCase()),
 compareTo:(s,x)=>s<x?-1:+(s>x),isEmpty:s=>+!s,c_str:s=>s,begin:s=>s,reserve:()=>1}
const cppStringWrite={trim:s=>s.trim(),toUpperCase:s=>s.toUpperCase(),toLowerCase:s=>s.toLowerCase(),clear:()=>'',remove:(s,at,n)=>s.slice(0,at)+(n==null?'':s.slice(at+n)),replace:(s,a,b)=>a===''?s:s.replaceAll(a,b),concat:(s,x)=>s+x,setCharAt:(s,i,c)=>i<0||i>=s.length?s:s.slice(0,i)+String.fromCharCode(c)+s.slice(i+1)}
const cppTypes={int:{k:'int',bits:0,un:0},ulong:{k:'int',bits:32,un:1},long:{k:'int',bits:32,un:0},bool:{k:'int',bits:1,un:1,bool:true},char:{k:'int',bits:8,un:0,ch:true},float:{k:'float'},float32:{k:'float',f32:true},string:{k:'string'},chars:{k:'string',lit:true},dyn:{k:'dyn'},void:{k:'void'},same:null}
// Recherche dans un texte : l'adresse trouvée désigne le même tableau, que le programme peut modifier.
const cppFound=(a,k)=>{if(k<0)return 0;if(typeof a==='string')return a.slice(k);const text=cppText(a),raw=Array.isArray(a)?a:a?.arr;return raw?cppMove(a,k):text.slice(k)}
const cppChar=(a,c,way)=>{const s=cppText(a);return c===0?s.length:s[way](String.fromCharCode(c&255))}
const cppMath={abs:[Math.abs,'same'],min:[Math.min,'same'],max:[Math.max,'same'],constrain:[(x,a,b)=>x<a?a:x>b?b:x,'same'],sq:[x=>x*x,'same'],
 map:[(x,a,b,c,d)=>{if(a===b)return -1;return Math.trunc((x-a)*(d-c)/(b-a))+c},'long'],
 pow:[Math.pow,'float'],sqrt:[Math.sqrt,'float'],cbrt:[Math.cbrt,'float'],sin:[Math.sin,'float'],cos:[Math.cos,'float'],tan:[Math.tan,'float'],asin:[Math.asin,'float'],acos:[Math.acos,'float'],atan:[Math.atan,'float'],atan2:[Math.atan2,'float'],
 exp:[Math.exp,'float'],log:[Math.log,'float'],log10:[Math.log10,'float'],log2:[Math.log2,'float'],floor:[Math.floor,'float'],ceil:[Math.ceil,'float'],trunc:[Math.trunc,'float'],fabs:[Math.abs,'float'],hypot:[Math.hypot,'float'],fmod:[(a,b)=>a%b,'float'],fmin:[Math.min,'float'],fmax:[Math.max,'float'],
 round:[x=>x<0?-Math.round(-x):Math.round(x),'long'],lround:[x=>x<0?-Math.round(-x):Math.round(x),'long'],radians:[x=>x*Math.PI/180,'float'],degrees:[x=>x*180/Math.PI,'float'],isnan:[x=>+Number.isNaN(x),'bool'],isinf:[x=>+(Math.abs(x)===Infinity),'bool'],isfinite:[x=>+Number.isFinite(x),'bool'],
 bit:[n=>2**n,'ulong'],bitRead:[(x,n)=>Math.floor((x<0?x+4294967296:x)/2**n)&1,'int'],highByte:[x=>(x>>8)&255,'int'],lowByte:[x=>x&255,'int'],_BV:[n=>2**n,'ulong'],makeWord:[(a,b)=>(a&255)<<8|b&255,'int'],
 isDigit:[c=>+(c>47&&c<58),'bool'],isdigit:[c=>+(c>47&&c<58),'bool'],isAlpha:[c=>+/[a-z]/i.test(String.fromCharCode(c)),'bool'],isalpha:[c=>+/[a-z]/i.test(String.fromCharCode(c)),'bool'],isAlphaNumeric:[c=>+/[a-z\d]/i.test(String.fromCharCode(c)),'bool'],isalnum:[c=>+/[a-z\d]/i.test(String.fromCharCode(c)),'bool'],
 isSpace:[c=>+(c===32||c>8&&c<14),'bool'],isspace:[c=>+(c===32||c>8&&c<14),'bool'],isUpperCase:[c=>+(c>64&&c<91),'bool'],isLowerCase:[c=>+(c>96&&c<123),'bool'],isHexadecimalDigit:[c=>+/[\da-f]/i.test(String.fromCharCode(c)),'bool'],isPrintable:[c=>+(c>31&&c<127),'bool'],isPunct:[c=>+/[!-/:-@[-`{-~]/.test(String.fromCharCode(c)),'bool'],
 toupper:[c=>c>96&&c<123?c-32:c,'int'],tolower:[c=>c>64&&c<91?c+32:c,'int'],toUpperCase:[c=>c>96&&c<123?c-32:c,'int'],toLowerCase:[c=>c>64&&c<91?c+32:c,'int'],
 strlen:[s=>cppText(s).length,'int'],strlen_P:[s=>cppText(s).length,'int'],atoi:[s=>cppNumber(cppText(s)),'int'],atol:[s=>cppNumber(cppText(s)),'long'],atof:[s=>cppFloat(cppText(s)),'float'],strtol:[(s,_,base)=>parseInt(cppText(s),base||10)||0,'long'],strtoul:[(s,_,base)=>parseInt(cppText(s),base||10)||0,'ulong'],
 strcmp:[(a,b)=>{a=cppText(a);b=cppText(b);return a<b?-1:+(a>b)},'int'],strncmp:[(a,b,n)=>{a=cppText(a).slice(0,n);b=cppText(b).slice(0,n);return a<b?-1:+(a>b)},'int'],strcasecmp:[(a,b)=>{a=cppText(a).toLowerCase();b=cppText(b).toLowerCase();return a<b?-1:+(a>b)},'int'],
 strdup:[s=>[...Array.from(cppText(s),c=>c.charCodeAt(0)),0],'chars'],strstr:[(a,b)=>cppFound(a,cppText(a).indexOf(cppText(b))),'chars'],strchr:[(a,c)=>cppFound(a,cppChar(a,c,'indexOf')),'chars'],strrchr:[(a,c)=>cppFound(a,cppChar(a,c,'lastIndexOf')),'chars'],
 pgm_read_byte:[p=>p?.get?p.get():Array.isArray(p)?p[0]:p,'int'],F:[s=>s,'string'],PSTR:[s=>s,'string'],yield:[()=>0,'void'],allocateTimer:[()=>0,'void'],pdMS_TO_TICKS:[x=>x,'ulong']}
const cppReturns={'EEPROM.length':'int',millis:'ulong',micros:'ulong',pulseIn:'ulong',random:'long',analogRead:'int',digitalRead:'int',analogReadMilliVolts:'ulong',temperature:'float',humidity:'float',distance:'dyn',arduinoTemp:'float',arduinoHum:'float',dhttemperature:'float',dhthumidity:'float','Serial.available':'int','Serial.read':'int','Serial.readString':'string','Wire.read':'int','Wire.available':'int','Wire.endTransmission':'int','SPI.transfer':'int','EEPROM.read':'int',touchRead:'int','WiFi.SSID':'string','WiFi.status':'int'}
// Réglages de Serial.begin(débit, réglage) : SERIAL_8N1, SERIAL_7E1… Valeurs du cœur Arduino pour ESP32.
const serialCodes=Object.fromEntries([5,6,7,8].flatMap(n=>['N','E','O'].flatMap(p=>[1,2].map(s=>['SERIAL_'+n+p+s,0x8000000|(s===1?16:48)|(n-5)<<2|{N:0,E:2,O:3}[p]]))))
const cppConstants={HEX:16,DEC:10,OCT:8,BIN:2,PI:Math.PI,HALF_PI:Math.PI/2,TWO_PI:Math.PI*2,EULER:Math.E,M_PI:Math.PI,DEG_TO_RAD:Math.PI/180,RAD_TO_DEG:180/Math.PI,NAN:NaN,INFINITY:Infinity,Serial:1,INT8_MAX:127,UINT8_MAX:255,INT16_MAX:32767,UINT16_MAX:65535,INT32_MAX:2147483647,INT_MAX:2147483647,INT32_MIN:-2147483648,LONG_MAX:2147483647,UINT32_MAX:4294967295,ULONG_MAX:4294967295,...serialCodes,portMUX_INITIALIZER_UNLOCKED:0}
const cppNumbersOnly=/^(?:Wire|SPI|EEPROM)\.|^Serial\.write$|^(?:digital|analog|shift|pin|delay|tone|bit)/

// Programme prêt pour machine() : l'arbre est lu une fois, l'exécution repart de zéro à chaque lancement.
function cppProgram(source){
 const tree=cppParse(source),funcs=new Map()
 const run=vm=>cppRun(tree,vm,funcs)
 run.funcs=funcs;for(const [name,f] of tree.funcs)if(f.body)funcs.set(name,{})
 return run
}
const cppBreak={k:'break'},cppContinue={k:'continue'}
function cppRun(tree,vm,funcs){
 const cx={tree,vm,funcs}
 cppValues(cx);cppNames(cx);cppObjects(cx);cppFunctions(cx);cppLists(cx);cppServices(cx);cppNative(cx);cppCalls(cx);cppReading(cx);cppStatements(cx)
 const {scope,vars,globals,S,rtcVars,rtcLoad,ready,E,sync,unbox,invoke}=cx
 // Variables globales d'abord, puis préparation de toutes les fonctions : une erreur se voit avant de démarrer.
 const top=scope(null)
 for(const g of tree.globals){
  for(const v of g.vars)if(v.name in vars&&!globals.has(v.name))delete vars[v.name]
  const run=S(g,top)([]);while(!run.next().done);
 }
 for(const r of [...rtcVars])if(r.sym.global)rtcLoad(r.sym)
 const setup=ready(tree.funcs.get('setup')),loop=ready(tree.funcs.get('loop'))
 for(const first of tree.funcs.values())for(const fn of cppChain(first))if(fn.body&&!fn.caps)ready(fn)
 for(const s of tree.structs.values())if(!s.native)for(const m of [...[...s.methods.values()].flatMap(cppChain),...s.ctors])if(m.body)ready(m,s)
 // Lecture d'une expression pendant un arrêt. at = {fr,sc} ; sans lui, seules les variables globales sont vues.
 vm.evaluate=(text,at,write)=>{
  const n=cppExpression(text),sc=scope(at?.sc||top);if(!write)cppOnlyReads(n)
  const e=E(n,sc),was=[vm.dbg,vm.line,vm.wake];vm.dbg=null
  try{const v=sync(e,at?.fr||[]);return {v:unbox(v),t:e.t}}finally{[vm.dbg,vm.line,vm.wake]=was}
 }
 vm.structOf=name=>tree.structs.get(name)
 // Variables visibles depuis un appel, de la portée la plus proche à la plus large, sans les globales.
 vm.localsOf=(fr,sc,line=Infinity)=>{
  const out=[],seen=new Set()
  for(let s=sc;s;s=s.parent)for(const sym of s.names.values()){
   if(seen.has(sym.name)||sym.l>line)continue
   const raw=sym.box?sym.box.v:fr[sym.slot];if(raw===undefined)continue
   seen.add(sym.name);out.push({name:sym.name,v:sym.ref&&raw?.get?raw.get():raw,t:sym.t,kept:!!sym.box})
  }
  if(sc?.cls&&fr[0]&&typeof fr[0]==='object')out.push({name:'this',v:fr[0],t:{k:'obj',name:sc.cls.name}})
  return out
 }
 vm.globalsOf=()=>[...globals.values()].filter(s=>own.has(s.name)).map(s=>({name:s.name,v:vars[s.name],t:s.t,fixed:!!s.fixed}))
 const own=new Set(tree.globals.flatMap(g=>g.vars.map(v=>v.name)).filter(n=>!n.includes('::')||!/^[A-Z]\w*::[A-Z_\d]+$/.test(n)))
 function* program(){
  yield* invoke(setup,[])
  // Un tour de loop() dure au moins 1 ms, comptée depuis sa dernière instruction : un delay() final suffit.
  while(true){yield* invoke(loop,[]);
   // Un tour dure au moins 1 ms, sauf s'il s'est endormi : la puce repart alors aussitôt.
   vm.wake=Math.max(vm.wake,vm.napped?vm.now+.01:last+1);vm.napped=false;cx.spins=0;yield}
 }
 let last=vm.now,stepAt=vm.now
 const flow=program()
 return ()=>{last=stepAt;stepAt=vm.now;try{flow.next()}catch(e){if(e instanceof Error)e.line??=vm.line;cx.depth=0;throw e}}
}
// Une expression écrite dans le débogueur : « x », « t[2]*3 », « p.nom ».
const cppExpressions=new Map()
function cppExpression(text){
 const s=String(text).trim();if(!s)throw Error('Écris une expression, par exemple compteur ou t[2].')
 if(!cppExpressions.has(s)){
  let n;try{n=cppParse('void jzLire(){return ('+s+');}',true).funcs.get('jzLire').body.items[0]?.a}catch{}
  if(!n)throw Error('Expression non comprise : '+s)
  if(cppExpressions.size>200)cppExpressions.clear();cppExpressions.set(s,n)
 }
 return cppExpressions.get(s)
}
// Surveiller ne doit rien changer : ni affectation, ni fonction qui agit.
const cppReaders=new Set('digitalRead analogRead analogReadMilliVolts millis micros map constrain min max abs sqrt pow round floor ceil sin cos atan2 strlen strcmp isnan isDigit isAlpha sizeof String int float long bitRead lowByte highByte length size indexOf lastIndexOf charAt equals equalsIgnoreCase startsWith endsWith substring toInt toFloat c_str empty front back count red green blue'.split(' '))
// Une surveillance ne doit rien changer (C++ et MicroPython).
function readOnlyError(name){throw Error((name||'Cette fonction')+'() pourrait agir sur le programme. Surveille plutôt une variable.')}
function cppOnlyReads(n){
 if(!n||typeof n!=='object')return
 if(Array.isArray(n))return n.forEach(cppOnlyReads)
 if(n.k==='assign'||n.k==='step'||n.k==='new'||n.k==='delete')throw Error('Une surveillance lit seulement : retire l’affectation.')
 if(n.k==='call'){const name=n.fn.k==='member'||n.fn.k==='name'?n.fn.v:'';if(!cppReaders.has(name))readOnlyError(name)}
 for(const k in n)if(k!=='type')cppOnlyReads(n[k])
}
// D'où vient l'erreur : une bibliothèque absente, une carte incompatible ou le programme lui-même.
function cppOrigin(error){
 const text=error?.message||''
 if(/Bibliothèque ou type non reconnu|n’est pas imitée|Fonction .*introuvable|^#include/.test(text))return 'Bibliothèque'
 if(/Cette carte|Cette broche|de cette carte|Sur un (?:ESP32|BeagleBone)/.test(text))return 'Carte'
 return 'Programme'
}
// Relecture pendant la frappe, sans exécuter : première erreur d'écriture du croquis, ou null.
function cppProblem(){
 let source=''
 try{source=executable();cppParse(source);return null}
 catch(e){return e.line?{...(e.place||placeOf(source,e.line)),text:cppOrigin(e)+' · '+e.message}:null}
}
