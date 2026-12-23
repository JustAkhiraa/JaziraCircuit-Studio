// Interpréteur C++ du studio : lit un croquis Arduino, puis l'exécute instruction par instruction, sans eval.
// Couvre les types (tailles et débordements), les portées, les textes, les tableaux, struct, class, enum, switch,
// les références, les macros et les conditions du préprocesseur. Limites : pas de modèles (template) ni de STL.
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
function cppPreprocess(text,defined={},keep=false){
 text=cppRawText(text.replace(/\r(?=\n)/g,keep?' ':''),keep) // Fins de ligne de Windows.
 const macros=new Map(Object.entries(defined).map(([k,v])=>[k,{body:String(v)}]))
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
    list=list.map(v=>expand(v.trim(),busy))
    body=body.replace(/[A-Za-z_]\w*/g,w=>{const k=def.args.indexOf(w);return k<0?w:list[k]??''})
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
  if(!d){if(!keep)out.push((live?expand(line):'')+extra);continue}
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
  else if(live&&d[1]==='error'&&!keep)throw Object.assign(Error('#error : '+rest),{line:out.join('\n').split('\n').length})
 }
 return out.join('\n')
}
// Petite calculatrice pour les conditions #if.
function cppConstant(text){
 const t=text.match(/0[xX][\da-fA-F]+|\d+|&&|\|\||[=!<>]=|<<|>>|\S/g)||[];let i=0
 const prec={'||':1,'&&':2,'|':3,'^':4,'&':5,'==':6,'!=':6,'<':7,'>':7,'<=':7,'>=':7,'<<':8,'>>':8,'+':9,'-':9,'*':10,'/':10,'%':10}
 const unary=()=>{const k=t[i++];if(k==='(' ){const v=run(1);i++;return v}if(k==='!')return +!unary();if(k==='-')return -unary();if(k==='~')return ~unary();return Number(k)||0}
 const calc={'||':(a,b)=>+(a||b),'&&':(a,b)=>+(a&&b),'|':(a,b)=>a|b,'^':(a,b)=>a^b,'&':(a,b)=>a&b,'==':(a,b)=>+(a===b),'!=':(a,b)=>+(a!==b),'<':(a,b)=>+(a<b),'>':(a,b)=>+(a>b),'<=':(a,b)=>+(a<=b),'>=':(a,b)=>+(a>=b),'<<':(a,b)=>a<<b,'>>':(a,b)=>a>>b,'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>Math.trunc(a/b),'%':(a,b)=>a%b}
 function run(min){let a=unary();while(prec[t[i]]>=min){const op=t[i++];a=calc[op](a,run(prec[op]+1))}return a}
 return run(1)
}

// --- Lecture : texte → arbre.
const cppInts={char:[8,0],bool:[1,1],boolean:[1,1],byte:[8,1],word:[16,1],short:[16,0],int:[0,0],long:[32,0],size_t:[32,1],
 int8_t:[8,0],uint8_t:[8,1],int16_t:[16,0],uint16_t:[16,1],int32_t:[32,0],uint32_t:[32,1],int64_t:[64,0],uint64_t:[64,1],
 time_t:[64,0],pin_size_t:[8,1],gpio_num_t:[32,0],esp_err_t:[32,0],TickType_t:[32,1],BaseType_t:[32,0],UBaseType_t:[32,1],...(typeof sleepTypes==='undefined'?{}:Object.fromEntries(sleepTypes.map(k=>[k,[32,0]]))),ptrdiff_t:[32,0],intptr_t:[32,0],uintptr_t:[32,1],ssize_t:[32,0]}
const cppWords=new Set([...Object.keys(cppInts),...(typeof rtcWords==='undefined'?[]:Object.keys(rtcWords)),'float','double','void','auto','String','File','unsigned','signed','const','static','volatile','extern','inline','constexpr','register','hw_timer_t','portMUX_TYPE','__FlashStringHelper','Preferences','mutable','virtual','explicit',...(typeof netClasses==='undefined'?[]:['IPAddress',...netClasses,...Object.keys(netAlias),...netInts,...netStructs]),...(typeof timeStructs==='undefined'?[]:Object.keys(timeStructs)),...(typeof panelStructs==='undefined'?[]:Object.keys(panelStructs)),...(typeof jsonClasses==='undefined'?[]:jsonClasses.keys())])
// Fiche d'une carte destinataire, pour ESP-NOW.
const cppPeer=name=>({name,fields:[['peer_addr',6],['lmk',16],['channel'],['ifidx'],['encrypt']].map(([n,size])=>({name:n,type:size?{k:'arr',of:{k:'int',bits:8,un:1},size}:{k:'int',bits:8,un:1}})),methods:new Map(),ctors:[]})
// lenient : lecture pour les blocs. Un type inconnu est accepté, setup() et loop() ne sont pas obligatoires.
function cppParse(source,lenient=false){
 const clean=source.replace(/\bfs\s*::\s*(FS|File)\b/g,(m,k)=>(k==='FS'?'JzFS':k).padEnd(m.length)).replace(/\bstd\s*::\s*string\b/g,m=>'String'.padEnd(m.length)).replace(/\bBLECharacteristicCallbacks\s*::\s*Status(?=\s+\w)/g,m=>'Status'.padEnd(m.length)).replace(/\b(?:IRAM_ATTR|ARDUINO_ISR_ATTR|ICACHE_RAM_ATTR|DRAM_ATTR|RTC_IRAM_ATTR|RTC_RODATA_ATTR|PROGMEM|override|noexcept)\b/g,m=>' '.repeat(m.length))
  .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>m[0]==='/'?m.replace(/[^\n]/g,' '):m)
 const re=/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|[A-Za-z_]\w*|0[xX][\da-fA-F]+[uUlL]*|0[bB][01]+[uUlL]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[uUlLfF]*|<<=|>>=|\.\.\.|->|::|\+\+|--|<<|>>|[-+*/%&|^=!<>]=|&&|\|\||\S/g
 const tokens=[],rows=[],starts=[],ends=[];let m,row=1,at=0
 while((m=re.exec(clean))){
  for(;at<m.index;at++)if(clean.charCodeAt(at)===10)row++
  tokens.push(m[0]);rows.push(row);starts.push(m.index);ends.push(m.index+m[0].length)
 }
 if(typeof bleOld==='function'&&!lenient)bleOld(source)
 let i=0
 const structs=new Map(typeof netClasses==='undefined'?[]:['esp_now_peer_info_t','esp_now_peer_info'].map(name=>[name,cppPeer(name)]).concat([['TS_Point',tftPoint()],['MIFARE_Key',rfidKey()],['MFRC522_Uid',rfidUid()]],Object.keys(timeStructs).map(name=>[name,timeStruct(name)]),Object.keys(panelStructs).map(name=>[name,panelStruct(name)]),/\bBLE/.test(source)?bleParents.map(name=>[name,{name,fields:[],methods:new Map(),ctors:[]}]):[],/\besp_zb_cfg_t\b|\bZIGBEE_DEFAULT_\w+_CONFIG\b/.test(source)?zbConfigs():[],/\bot\w*LinkMode/.test(source)?thConfigs():[])),enums=new Map(),types=new Map(/\bonStatus\s*\(/.test(source)&&!/\benum\s+(?:class\s+)?Status\b/.test(source)?[['Status',{k:'int',bits:0,un:0}]]:[]),funcs=new Map(),globals=[],lambdas=[]
 const peek=(k=0)=>tokens[i+k],line=()=>rows[i]??rows.at(-1)??1
 const fail=(text,l=line())=>{throw Object.assign(Error(text),{line:l})}
 function take(want){
  const t=tokens[i]
  if(want&&t!==want){
   if(want===';')fail('Ajoute un point-virgule en fin de ligne.',rows[i-1]||line())
   if(want==='}'&&t===undefined)fail('Il manque une accolade } à la fin.')
   fail('Vérifie « '+(t||'fin')+' ». Il manque '+want+'.')
  }
  if(t===undefined)fail('Le programme s’arrête trop tôt. Vérifie les accolades et les parenthèses.')
  i++;return t
 }
 const eat=t=>peek()===t&&(i++,true)
 // Place de chaque instruction et de chaque valeur dans le texte d'origine.
 const placed=(from,n)=>{if(n&&i>from){n.from=starts[from];n.to=ends[i-1]}return n}
 const isName=t=>/^[A-Za-z_]\w*$/.test(t||'')
 const isTypeWord=t=>cppWords.has(t)||structs.has(t)||enums.has(t)||types.has(t)
 // Un type commence-t-il ici ? « Truc machin » annonce aussi un type, inconnu du studio.
 const stdList=(k=0)=>peek(k)==='std'&&peek(k+1)==='::'&&['vector','list','deque'].includes(peek(k+2))
 const stdCall=(k=0)=>peek(k)==='std'&&peek(k+1)==='::'&&peek(k+2)==='function' // std::function<…> : le nom d'une fonction.
 const typeHere=()=>stdList()||stdCall()||stdCall(1)&&peek()==='const'||stdList(1)&&peek()==='const'||isTypeWord(peek())&&!(peek(1)==='('&&!['void','auto'].includes(peek()))&&peek(1)!=='::'&&peek(1)!=='.'||['struct','class','enum'].includes(peek())&&isName(peek(1))
 function baseType(){
  const q={},words=[]
  while(true){
   const t=peek()
   if(!words.length&&stdCall()){i+=3;take('<');for(let deep=1;deep;){const x=take();deep+=x==='<'?1:x==='>'?-1:x==='>>'?-2:0}return Object.assign(q,{type:{k:'dyn'}})}
   if(!words.length&&stdList()){i+=3;take('<');const b=baseType();q.list=pointer(b.type).type;take('>');words.push('std')}
   else if(['const','constexpr'].includes(t)){q.fixed=true;i++}
   else if(t==='static'){q.static=true;i++}
   else if(typeof rtcWords!=='undefined'&&Object.hasOwn(rtcWords,t)){q.rtc=rtcWords[t];i++}
   else if(['volatile','extern','inline','register','mutable','virtual','explicit','struct','class','enum'].includes(t)){if(t==='extern')q.extern=true;i++}
   else if(t==='unsigned'||t==='signed'){q[t]=true;words.length||words.push('');i++}
   else if((!words.length||words.every(w=>w===''||['long','short','int','char','double'].includes(w)))&&isTypeWord(t)&&!(words.some(w=>w)&&!['long','short','int','char','double'].includes(t))){words.push(t);i++}
   else break
  }
  const w=words.filter(Boolean)
  if(!w.length&&!words.length&&isName(peek())&&(isName(peek(1))||['*','&'].includes(peek(1))&&(isName(peek(2))||peek(2)==='>'))){
   if(!lenient)fail('Bibliothèque ou type non reconnu : '+peek()+'. Le studio ne sait pas encore l’imiter.')
   types.set(peek(),{k:'dyn'});i++;return Object.assign(q,{type:{k:'dyn'}})
  }
  if(!w.length&&!words.length)fail('Un type est attendu avant « '+(peek()||'fin')+' ».')
  let type
  if(q.list){type={k:'arr',of:q.list,list:true};delete q.list}
  else if(w.includes('double')||w[0]==='float')type={k:'float',f32:w[0]==='float'}
  else if(w[0]==='void')type={k:'void'}
  else if(w[0]==='auto')type={k:'auto'}
  else if(w[0]==='String'||w[0]==='__FlashStringHelper')type={k:'string'}
  else if(types.has(w[0]))type=types.get(w[0])
  else if(structs.has(w[0]))type={k:'obj',name:w[0]}
  else if(enums.has(w[0]))type={k:'int',bits:0,un:0}
  else if(w[0]==='Preferences')type={k:'prefs'}
  else if(w[0]==='IPAddress')type={k:'string',ip:true}
  else if(typeof jsonClasses!=='undefined'&&jsonClasses.has(w[0])){type=jsonType(jsonClasses.get(w[0]));if(eat('<')){binary(8);take('>')}}
  else if(typeof netClasses!=='undefined'&&(netClasses.has(w[0])||netAlias[w[0]]))type={k:'net',cls:netAlias[w[0]]||w[0]}
  else if(typeof netStructs!=='undefined'&&netStructs.has(w[0]))type={k:'dyn'}
  else if(w[0]==='File'||w[0]==='hw_timer_t'||w[0]==='portMUX_TYPE')type={k:'dyn'}
  else{
   const longs=w.filter(x=>x==='long').length,[bits,un]=longs?[longs>1?64:32,0]:cppInts[w.find(x=>x!=='int')||'int']||[0,0]
   type={k:'int',bits,un:+!!(q.unsigned||un)}
   if(w[0]==='char'&&!q.unsigned&&!q.signed)type.ch=true
   if(w[0]==='bool'||w[0]==='boolean')type={k:'int',bits:1,un:1,bool:true}
  }
  return {type,...q}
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
  while(eat('[')){dims.push(peek()===']'?null:expr());take(']')}
  for(let k=dims.length;k--;)type={k:'arr',of:type,n:dims[k]}
  return type
 }
 const prec={'||':1,'&&':2,'|':3,'^':4,'&':5,'==':6,'!=':6,'<':7,'>':7,'>=':7,'<=':7,'<<':8,'>>':8,'+':9,'-':9,'*':10,'/':10,'%':10}
 const assigns=new Set(['=','+=','-=','*=','/=','%=','&=','|=','^=','<<=','>>='])
 function text(raw){
  return raw.slice(1,-1).replace(/\\(x[\da-fA-F]{1,2}|[0-7]{1,3}|.)/g,(_,c)=>c[0]==='x'?String.fromCharCode(parseInt(c.slice(1),16)):/^[0-7]/.test(c)?String.fromCharCode(parseInt(c,8)):({n:'\n',t:'\t',r:'\r',b:'\b',f:'\f',a:'\x07',v:'\v',e:'\x1b'})[c]??c)
 }
 function list(end){
  const items=[]
  while(peek()!==end){items.push(peek()==='{'?braces():expr());if(!eat(','))break}
  take(end);return items
 }
 function braces(){const l=line();take('{');return {k:'list',items:list('}'),l}}
 function primary(){
  const l=line(),t=take()
  if(t==='('){
   if(typeHere()){
    const start=i,{type}=baseType(),p=pointer(type)
    if(peek()===')'){take(')');return {k:'cast',type:p.type,a:unary(),l}}
    i=start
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
    if(eat('=')||peek()==='&'&&[',',']'].includes(peek(1))&&eat('&'))caps.all=tokens[i-1]
    else{const star=eat('*'),ref=eat('&'),name=take();if(name==='this')caps.own=true;else if(star||!isName(name))fail('Entre crochets, écris les variables à emporter : [x] pour une copie, [&x] pour un lien.',l);else caps.names.set(name,{ref,init:eat('=')?expr():null})}
    if(!eat(','))break
   }
   take(']')
   const args=eat('(')?params():[]
   if(eat('mutable'))caps.mutable=true
   if(eat('->')){const b=baseType();pointer(b.type)}
   const name='λ'+(lambdas.length+1);lambdas.push(name)
   funcs.set(name,{name,args,type:{k:'auto'},body:block(),l,caps});return {k:'name',v:name,l,lambda:true}
  }
  if(t==='sizeof'){
   if(peek()==='('&&(i++,typeHere()?true:(i--,false))){const {type}=baseType(),p=pointer(type);take(')');return {k:'sizeof',type:p.type,l}}
   return {k:'sizeof',a:unary(),l}
  }
  if(t==='new'){const b=baseType();const args=eat('(')?list(')'):[];return {k:'new',type:b.type,args,l}}
  if(t==='::')return primary()
  if(/^(?:static|reinterpret|const)_cast$/.test(t)&&eat('<')){const b=baseType(),p=pointer(b.type);take('>');take('(');const a=expr();take(')');return {k:'cast',type:p.type,a,l}}
  if(isName(t)){
   if(peek()==='::'){
    take();const v=take()
    if(typeof airGlobals!=='undefined'&&/^(?:OpenThread|OThreadCoAP|ZigbeeCore)$/.test(t))return {k:'member',a:{k:'name',v:t==='OpenThread'?'OThread':t==='ZigbeeCore'?'Zigbee':t,l},v,l}
    if(t==='DeserializationError'&&jsonErrors.includes(v))return {k:'num',v:jsonErrors.indexOf(v),type:{k:'int',bits:0,un:0},l}
    if(typeof bleStatic==='function'&&t.startsWith('BLE')){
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
    if(t==='String')return {k:'call',fn:{k:'name',v:'String',l},args,l}
    i-- ;i++
    return {k:'cast',type:types.get(t)||(t==='float'||t==='double'?{k:'float',f32:t==='float'}:typeOfWord(t)),a:args[0]||{k:'num',v:0,type:{k:'int',bits:0,un:0},l},l}
   }
   return {k:'name',v:t,l}
  }
  fail('Vérifie « '+t+' ». Une valeur est attendue ici.',l)
 }
 const typeOfWord=t=>{const [bits,un]=cppInts[t];return t==='char'?{k:'int',bits,un,ch:true}:t==='bool'||t==='boolean'?{k:'int',bits:1,un:1,bool:true}:{k:'int',bits,un}}
 function postfix(){
  let a=primary()
  while(true){
   const l=line(),t=peek()
   if(t==='('){take();a={k:'call',fn:a,args:list(')'),l}}
   else if(t==='['){take();a={k:'index',a,i:expr(),l};take(']')}
   else if(t==='.'||t==='->'){take();const v=take();if(!isName(v))fail('Un nom est attendu après « '+t+' ».',l);a={k:'member',a,v,l};if(peek()==='<'&&['as','is','to','add'].includes(v)){const back=i++;if(typeHere()){const b=baseType();a.tpl=pointer(b.type).type;take('>')}else i=back}}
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
  while(Object.hasOwn(prec,peek()||'')&&prec[peek()]>=min){const l=line(),op=take();a={k:'bin',op,a,b:binary(prec[op]+1),l}}
  return a
 }
 function expr(){const s=i;return placed(s,assignment())}
 function assignment(){
  const a=binary(1),l=line()
  if(peek()==='?'){take();const yes=expr();take(':');return {k:'cond',a,yes,no:expr(),l}}
  if(assigns.has(peek())){const op=take();return {k:'assign',op,a,b:peek()==='{'?braces():expr(),l}}
  return a
 }
 function comma(){const s=i;return placed(s,commas())}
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
 // Déclarations : int a = 1, b[3], *c;   Truc t(1, 2);
 function declaration(end=true){
  const l=line(),b=baseType(),vars=[]
  if(peek()===';'){take();return {k:'block',items:[],l,flat:true}}
  while(true){
   const p=pointer(b.type),nl=line(),name=take()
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
 function unknownType(){
  if(!isName(peek())||!isName(peek(1))||['return','else','case','goto','new','delete','using'].includes(peek())||isTypeWord(peek()))return
  if(lenient){types.set(peek(),{k:'dyn'});return true}
  fail('Bibliothèque ou type non reconnu : '+peek()+'. Le studio ne sait pas encore l’imiter.')
 }
 function block(){const l=line(),s=i;take('{');const items=[];while(peek()!=='}')items.push(statement());take('}');return placed(s,{k:'block',items,l})}
 function statement(){const s=i;return placed(s,instruction())}
 // Condition, avec ou sans variable déclarée : while (File f = dossier.openNextFile())
 function condition(){
  const s=i,l=line()
  if(typeHere()){baseType();pointer({k:'auto'});const named=isName(peek())&&peek(1)==='=';i=s;if(named)return placed(s,{k:'given',d:declaration(false),l})}
  return comma()
 }
 function instruction(){
  const l=line(),t=peek()
  if(t==='{')return block()
  if(eat(';'))return {k:'empty',l}
  if(t==='if'){take();eat('constexpr');take('(');const a=condition();take(')');const yes=statement();return {k:'if',a,yes,no:eat('else')?statement():null,l}}
  if(t==='while'){take();take('(');const a=condition();take(')');return {k:'while',a,body:statement(),l}}
  if(t==='do'){take();const body=statement();take('while');take('(');const a=comma();take(')');take(';');return {k:'do',a,body,l}}
  if(t==='for'){
   take();take('(')
   let init=null
   if(peek()!==';'){
    if(typeHere()){
     const start=i,b=baseType(),p=pointer(b.type)
     if(isName(peek())&&peek(1)===':'){const name=take();take(':');const src=peek()==='{'?braces():expr();take(')');return {k:'each',v:{name,type:p.type,ref:p.ref,l},src,body:statement(),l}}
     i=start;init=declaration(false)
    }else init={k:'expr',a:comma(),l}
   }
   take(';');const a=peek()===';'?null:comma();take(';');const inc=peek()===')'?null:comma();take(')')
   return {k:'for',init,a,inc,body:statement(),l}
  }
  if(t==='switch'){
   take();take('(');const a=comma();take(')');take('{');const items=[]
   while(peek()!=='}'){
    const cl=line()
    if(eat('case')){items.push({k:'case',a:binary(1),l:cl});take(':')}
    else if(peek()==='default'){take();take(':');items.push({k:'case',l:cl})}
    else items.push(statement())
   }
   take('}');return {k:'switch',a,items,l}
  }
  if(t==='break'||t==='continue'){take();take(';');return {k:t,l}}
  if(t==='return'){take();const a=peek()===';'?null:peek()==='{'?braces():comma();take(';');return {k:'return',a,l}}
  if(t==='struct'||t==='class'||t==='enum'||t==='typedef'){const d=typeDef();return d||{k:'empty',l}}
  if(typeHere()||unknownType())return declaration()
  const a=comma();take(';');return {k:'expr',a,l}
 }
 function enumDef(){
  take('enum');if(!eat('class'))eat('struct')
  const name=isName(peek())?take():''
  if(eat(':'))baseType()
  take('{');let prev=null;const l=line()
  while(peek()!=='}'){
   const n=take(),nl=line(),init=eat('=')?expr():prev?{k:'bin',op:'+',a:{k:'name',v:prev,l:nl},b:{k:'num',v:1,type:{k:'int',bits:0,un:0},l:nl},l:nl}:{k:'num',v:0,type:{k:'int',bits:0,un:0},l:nl}
   globals.push({k:'decl',vars:[{name:n,type:{k:'int',bits:0,un:0},init,fixed:true,l:nl}],l:nl});prev=n
   if(!eat(','))break
  }
  take('}');if(name)enums.set(name,true)
  return {type:{k:'int',bits:0,un:0},name,l}
 }
 function structDef(){
  const l=line();take();const name=isName(peek())?take():'?'+structs.size
  const s={name,fields:[],methods:new Map(),ctors:[]}
  if(peek()===';'){structs.set(name,structs.get(name)||s);return {type:{k:'obj',name},name,l}}
  if(eat(':'))do{eat('public');eat('private');const base=structs.get(peek());if(!base)fail('Classe de base inconnue : '+peek()+'.');take();s.fields.push(...base.fields);for(const [k,m] of base.methods)s.methods.set(k,m)}while(eat(','))
  const bases=new Set(s.methods.values())
  structs.set(name,s);take('{')
  while(peek()!=='}'){
   if(['public','private','protected'].includes(peek())&&peek(1)===':'){i+=2;continue}
   if(peek()==='~'){take();take();take('(');take(')');block();continue}
   if(peek()===name&&peek(1)==='('){
    const nl=line();take();take('(');const args=params(),inits=[]
    if(eat(':'))do{const f=take();take('(');inits.push([f,list(')')])}while(eat(','))
    if(eat(';'))s.ctors.push({name,args,proto:true});else s.ctors.push({name,args,inits,body:block(),l:nl});continue
   }
   if(['struct','enum','typedef'].includes(peek())&&(peek(1)==='{'||peek(2)==='{')){typeDef();continue}
   const start=i,nl=line();unknownType();const b=baseType(),p=pointer(b.type)
   if(isName(peek())&&peek(1)==='('){
    const fn=take();take('(');const args=params();eat('const')
    if(eat(';')){s.methods.set(fn,{name:fn,args,type:p.type,proto:true});continue}
    const twin=s.methods.get(fn) // Même nom, autre nombre de valeurs : les deux existent.
    s.methods.set(fn,{name:fn,args,type:p.type,body:block(),l:nl,also:twin?.body&&!bases.has(twin)&&twin.args.length!==args.length?twin:null});continue
   }
   i=start;s.fields.push(...declaration().vars)
  }
  take('}');return {type:{k:'obj',name},name,l}
 }
 // struct, class, enum ou typedef, suivis éventuellement de variables.
 function typeDef(){
  if(peek()==='typedef'){
   take()
   if(['struct','enum','class'].includes(peek())&&(peek(1)==='{'||peek(2)==='{')){const d=peek()==='enum'?enumDef():structDef(),n=take();take(';');types.set(n,d.type);return null}
   const b=baseType(),p=pointer(b.type),n=take();types.set(n,sizes(p.type));take(';');return null
  }
  const kind=peek(),body=peek(1)==='{'||peek(2)==='{'||peek(2)===':'||peek(3)==='{'||peek(2)===';'
  if(!body)return declaration()
  const d=kind==='enum'?enumDef():structDef()
  if(eat(';'))return null
  const vars=[]
  do{const nl=line(),p=pointer(d.type),n=take(),v={name:n,type:sizes(p.type),l:nl};if(eat('='))v.init=peek()==='{'?braces():expr();vars.push(v)}while(eat(','))
  take(';');return {k:'decl',vars,l:d.l}
 }
 while(i<tokens.length){
  if(eat(';'))continue
  if(peek()==='using'||peek()==='#'){while(peek()&&!eat(';'))i++;continue}
  // « static const struct { … } x; » : les mots placés devant s'appliquent à la variable.
  let ahead=0;const isRtc=w=>typeof rtcWords!=='undefined'&&Object.hasOwn(rtcWords,w)
  while(['static','const','constexpr','volatile'].includes(peek(ahead))||isRtc(peek(ahead)))ahead++
  if(ahead&&['struct','class','enum'].includes(peek(ahead))&&(peek(ahead+1)==='{'||peek(ahead+2)==='{')){
   const words=Array.from({length:ahead},(_,k)=>peek(k)),rtc=words.find(isRtc);i+=ahead
   const d=typeDef();if(d){for(const v of d.vars||[])Object.assign(v,{fixed:words.includes('const')||words.includes('constexpr'),...(rtc&&{rtc:rtcWords[rtc]})});globals.push(d)}continue
  }
  if(['struct','class','enum','typedef'].includes(peek())){const d=typeDef();if(d)globals.push(d);continue}
  // Méthode ou constructeur écrits hors de la classe : void Truc::faire() { … }
  const start=i,l=line()
  if(structs.has(peek())&&peek(1)==='::'){
   const s=structs.get(take());take('::');take();take('(');const args=params(),inits=[]
   if(eat(':'))do{const f=take();take('(');inits.push([f,list(')')])}while(eat(','))
   s.ctors=s.ctors.filter(c=>!(c.proto&&c.args.length===args.length));s.ctors.push({name:s.name,args,inits,body:block(),l});continue
  }
  if(!typeHere()&&!unknownType()){
   if(isName(peek())&&peek(1)==='(')fail('Écris le type avant « '+peek()+' », par exemple void '+peek()+'().')
   fail('Vérifie « '+peek()+' ». Cette ligne doit être dans une fonction.')
  }
  const b=baseType(),p=pointer(b.type),name=peek()
  if(isName(name)&&peek(1)==='::'){
   take();take('::');const s=structs.get(name),fn=take();if(!s)fail('Classe inconnue : '+name+'.',l)
   take('(');const args=params();eat('const');s.methods.set(fn,{name:fn,args,type:p.type,body:block(),l});continue
  }
  if(isName(name)&&peek(1)==='('){
   const after=peek(2),call=after===')'||(i+=2,typeHere())
   i=call&&after!==')'?i-2:after===')'?i:i-2
   if(call){
    take();take('(');const args=params()
    if(eat(';')){if(!funcs.has(name))funcs.set(name,{name,args,type:p.type,proto:true,l});continue}
    if(peek()!=='{')fail('Il manque l’accolade { de la fonction '+name+'.')
    funcs.set(name,{name,args,type:p.type,body:block(),l});continue
   }
  }
  i=start;globals.push(placed(start,declaration()))
 }
 if(!lenient)if(!funcs.get('setup')?.body||!funcs.get('loop')?.body)throw Error('Ajoute setup() et loop() dans le programme.')
 return {structs,funcs,globals,async:tokens.includes('AsyncWebServer')}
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
 const vars=vm.vars,model=vm.model??(typeof controller==='function'?controller()?.type:'')
 const intBits=['uno','nano','mega','tiny','latte','delta'].includes(model)?16:32
 for(const [k,v] of Object.entries(cppConstants))if(!(k in vars))vars[k]=v
 if(tree.async)Object.assign(vars,asyncBits) // HTTP_GET | HTTP_POST : un bit par méthode.
 // Fonctions anonymes qui emportent des variables : chaque création a son nom et ses valeurs. Les plus anciennes s'effacent.
 const closures=new Map(),sites=new Map()
 vm.hasFunction=name=>!!tree.funcs.get(name)?.body||closures.has(name)
 // char sans précision : signé sur AVR, non signé sur ESP32 et ARM (vérifié sur une vraie ESP32-S3).
 const globals=new Map(),T=cppTypes,plainChar=intBits===32
 const bad=(text,l)=>{throw Object.assign(Error(text),{line:l})}
 const bitsOf=t=>t.bits||intBits
 // Rangement d'une valeur dans une variable : troncature et débordement du type.
 function wrap(v,t){
  if(typeof v!=='number')return v
  if(t.bits===64)return Number.isFinite(v)?Math.trunc(v):0
  if(t.bool)return v?1:0
  if(!Number.isInteger(v))v=Number.isFinite(v)?Math.trunc(v):0
  const b=bitsOf(t),un=t.ch?plainChar:t.un
  if(b===32)return un?v>>>0:v|0
  const m=2**b;v=((v%m)+m)%m
  return un||v<m/2?v:v-m
 }
 const isObj=v=>v&&typeof v==='object'&&v.$
 const clone=v=>Array.isArray(v)?v.map(clone):isObj(v)?Object.assign({},v,...Object.entries(v).filter(([,x])=>x&&typeof x==='object'&&!x.get).map(([k,x])=>({[k]:clone(x)}))):v
 const hasJson=typeof JsonRef==='function',unbox=v=>v?.get&&!(v instanceof JsonRef)&&!v.$?v.get():v
 function convert(v,t){
  if(hasJson&&v instanceof JsonRef&&['int','float','string','json'].includes(t?.k))return v.to(t)
  switch(t?.k){
   case 'int':return v===true?1:v===false?0:t.bool&&typeof v==='string'?+!!v:wrap(v,t)
   case 'float':return typeof v==='string'?v:t.f32||intBits===16?Math.fround(v):Number(v)
   case 'string':if(t.ip)return ipText([v]);
    // char *p vise le tableau : écrire par p change le texte d'origine.
    if(t.lit&&Array.isArray(v))return v
    return Array.isArray(v)?cppText(v):typeof v==='number'&&!t.lit?String(v):v
   case 'obj':return clone(v)
   default:return v
  }
 }
 // Chaque expression devient { t: type, f: fonction } ou, si elle appelle une fonction du croquis, { t, g: générateur }.
 const make=(t,kids,fn)=>{
  if(!kids.some(k=>k.g)){
   const [a,b,c]=kids.map(k=>k.f)
   return {t,f:kids.length===0?()=>fn():kids.length===1?fr=>fn(a(fr)):kids.length===2?fr=>{const x=a(fr);return fn(x,b(fr))}:kids.length===3?fr=>{const x=a(fr),y=b(fr);return fn(x,y,c(fr))}:fr=>fn(...kids.map(k=>k.f(fr)))}
  }
  return {t,g:function*(fr){const v=[];for(const k of kids)v.push(k.g?yield* k.g(fr):k.f(fr));return fn(...v)}}
 }
 const constant=(v,t)=>({t,f:()=>v,v})
 const sync=(e,fr)=>{if(!e.g)return e.f(fr);const g=e.g(fr);let r;do r=g.next();while(!r.done);return r.value}
 // Portées : les variables locales vivent dans le cadre d'appel, avec une copie visible dans l'inspecteur.
 function scope(parent,owner=parent?.owner,cls=parent?.cls){return {names:new Map(),parent,owner,cls}}
 function declare(sc,v,t){
  const sym={name:v.name,t,ref:v.ref,fixed:v.fixed}
  if(!sc.owner){sym.global=true;globals.set(v.name,sym)}
  else{
   if(v.static){sym.box={v:undefined}}else sym.slot=sc.owner.slots++
   sc.names.set(v.name,sym)
   sym.show=!globals.has(v.name)
  }
  return sym
 }
 // Mémoire RTC : la valeur gardée pendant la veille remplace la valeur de départ (sleep.js).
 const rtcVars=[]
 function rtcKeep(sym,v,t){
  if(!sym.global&&!sym.box)return
  if(!rtcPlain(t,tree.structs)){(vm.rtcLost??=[]).push(v.name);return}
  rtcVars.push({key:sym.global?sym.name:v.l+'|'+sym.name,kind:v.rtc,sym,get:()=>sym.global?vars[sym.name]:sym.box.v,set:x=>{if(sym.global)vars[sym.name]=x;else sym.box.v=x}});vm.rtcVars=rtcVars
 }
 function rtcLoad(sym){
  const item=vm.boot?.rtc&&rtcVars.find(r=>r.sym===sym);if(!item||!Object.hasOwn(vm.boot.rtc,item.key))return
  const old=vm.boot.rtc[item.key],now=item.get()
  if(Array.isArray(old)&&Array.isArray(now))old.forEach((x,k)=>{now[k]=x})
  else if(old&&now&&typeof old==='object'&&typeof now==='object')Object.assign(now,old)
  else item.set(old)
 }
 function find(sc,name){for(let s=sc;s;s=s.parent){if(s.names.has(name))return s.names.get(name);if(s.caught){const sym=s.caught(name);if(sym)return sym}}return globals.get(name)}
 // Variable de la fonction qui entoure, vue depuis une fonction anonyme : emportée, constante, ou absente.
 function outside(fn,r,outer){
  const local=name=>{const sym=find(outer,name);return sym&&!sym.global?sym:null}
  return name=>{
   if(r.taken.has(name))return r.taken.get(name).sym
   const cap=fn.caps.names.get(name),from=cap?.init?null:local(name)
   if(!from&&!cap)return
   if(!cap&&(from.box||from.v!==undefined))return from
   if(!cap&&!fn.caps.all)bad('La fonction anonyme ne connaît pas '+name+'. Écris ['+name+'] pour emporter sa valeur, ou [&'+name+'] pour garder un lien.',fn.l)
   if(!from&&!cap.init)bad(globals.has(name)?name+' est une variable globale : retire-la des crochets.':'Déclare la variable '+name+' avant son utilisation.',fn.l)
   const init=cap?.init?E(cap.init,outer):null,link=cap?cap.ref:fn.caps.all==='&',t=init?init.t:from.t,plain=t.k!=='obj'&&t.k!=='arr'
   const sym={name,t,ref:plain&&(link||!!fn.caps.mutable),slot:r.owner.slots++,show:link&&!!from?.show,fixed:!link&&!fn.caps.mutable&&t.k==='int',copied:true}
   r.taken.set(name,{sym,from,init,link});return sym
  }
 }
 // Création d'une fonction anonyme : sans rien emporter, c'est une fonction ordinaire.
 function closure(n,sc){
  const fn=tree.funcs.get(n.v),mine=(fn.caps.own||fn.caps.all)&&sc.cls||undefined
  const r=ready(fn,mine,sc)
  for(const name of fn.caps.names.keys())r.outside(name)
  if(!r.taken.size&&!mine)return constant(n.v,T.dyn)
  const values=[...r.taken.values()],waits=values.some(c=>c.init?.g)
  const make1=(fr,given)=>{
   const env=values.map((c,k)=>{
    const from=c.from,v=c.init?given[k]:c.link&&c.sym.ref&&!from.ref?null:read(from)(fr)
    if(c.link&&c.sym.ref)return from.ref?fr[from.slot]:{get:()=>read(from)(fr),set:x=>store(from,fr,x)}
    const own=c.link?v:c.sym.t.k==='obj'||c.sym.t.k==='arr'?clone(v):v
    if(!c.sym.ref)return own
    let x=own;return {get:()=>x,set:y=>x=y}
   })
   const list=sites.get(n.v)||sites.set(n.v,{next:0,live:[]}).get(n.v),id=n.v+'#'+ ++list.next,self=mine?fr[0]:undefined
   closures.set(id,{r,env,self});funcs.set(id,runner(id,()=>r,fn.l,self,env));list.live.push(id)
   if(list.live.length>500){const old=list.live.shift();closures.delete(old);funcs.delete(old)}
   return id
  }
  if(!waits)return {t:T.dyn,f:fr=>make1(fr,values.map(c=>c.init?.f(fr)))}
  return {t:T.dyn,g:function*(fr){const given=[];for(const c of values)given.push(c.init?c.init.g?yield* c.init.g(fr):c.init.f(fr):undefined);return make1(fr,given)}}
 }
 // Lance une fonction dont le nom est rangé dans une variable.
 function* launch(id,values,missing,l){
  const c=closures.get(id);if(c)return yield* invoke(c.r,values,c.self,c.env)
  const f=tree.funcs.get(id);if(!f?.body)bad(missing,l);return yield* invoke(ready(f),values)
 }
 const read=sym=>sym.global?()=>vars[sym.name]:sym.box?()=>sym.box.v:sym.ref?fr=>fr[sym.slot].get():fr=>fr[sym.slot]
 function store(sym,fr,v){
  if(sym.global)return vars[sym.name]=v
  if(sym.box)sym.box.v=v
  else if(sym.ref)fr[sym.slot].set(v)
  else fr[sym.slot]=v
  if(sym.show)vars[sym.name]=v
  return v
 }
 const numeric=t=>t.k==='int'||t.k==='float'||t.k==='dyn'
 function joint(a,b){
  if(a.k==='float'||b.k==='float')return [a,b].some(t=>t.k==='float'&&!t.f32||t.k==='dyn')?T.float:T.float32
  if(a.k==='dyn'||b.k==='dyn')return T.dyn
  const x=Math.max(intBits,bitsOf(a),bitsOf(b))
  const un=+(a.un&&bitsOf(a)===x||b.un&&bitsOf(b)===x)
  return {k:'int',bits:x,un}
 }
 // Valeur d'un document JSON donnée à une fonction de la carte : le nombre ou le texte qu'elle contient.
 const plain=(n,sc)=>{const e=E(n,sc);return e.t.k==='json'?make(T.dyn,[e],v=>jsonNatural(unbox(v))):e}
 const compare={'==':(a,b)=>a===b,'!=':(a,b)=>a!==b,'<':(a,b)=>a<b,'>':(a,b)=>a>b,'<=':(a,b)=>a<=b,'>=':(a,b)=>a>=b}
 const big=(a,b)=>Math.abs(a*b)>9007199254740991?Number(BigInt.asIntN(64,BigInt(Math.trunc(a))*BigInt(Math.trunc(b)))):a*b
 // Calcul entre deux valeurs, avec le type du résultat.
 function operator(op,ta,tb,l){
  // Signé avec non signé : la valeur négative devient un grand nombre positif, comme en C++ (-1 < 1u est faux).
  if((compare[op]||op==='/'||op==='%')&&ta.k==='int'&&tb.k==='int'){
   const j=joint(ta,tb)
   if(j.un&&j.bits!==64&&!(ta.un&&tb.un)){
    const [t,f]=operator(op,j,j,l);return [t,(a,b)=>f(wrap(a,j),wrap(b,j))]
   }
  }
  const points=t=>t.k==='ptr'||t.k==='arr'
  if((points(ta)||points(tb))&&![ta,tb].some(t=>t.k==='string')){
   const aim=v=>cppSpot(v)||{base:v?v:null,at:0}
   if(compare[op]&&![ta,tb].every(t=>t.k==='arr'&&t.of.ch))return [T.bool,(a,b)=>{const x=aim(a),y=aim(b),test=compare[op];return +(x.base===y.base?test(x.at,y.at):op==='!=')}]
   if(op==='-'&&points(ta)&&points(tb))return [T.int,(a,b)=>{const x=aim(a),y=aim(b);if(x.base!==y.base)bad('Ces deux pointeurs ne visent pas le même tableau.',l);return x.at-y.at}]
   if((op==='+'||op==='-')&&points(ta)&&numeric(tb))return [ta.k==='arr'?ta.of.ch?{k:'arr',of:ta.of}:{k:'ptr',of:ta.of}:ta,(a,n)=>cppMove(a,op==='-'?-n:n)]
   if(op==='+'&&points(tb)&&numeric(ta))return operator(op,tb,ta,l).map((x,k)=>k?(n,b)=>cppMove(b,n):x)
  }
  // Deux endroits d'un même texte : strchr(texte, ',') - texte donne la position.
  if(op==='-'&&[ta,tb].every(t=>t.k==='string'&&t.lit||t.k==='arr'&&t.of.ch))return [T.int,(a,b)=>{const x=cppSpot(a),y=cppSpot(b);return x&&x.base===y?.base?x.at-y.at:cppText(b).length-cppText(a).length}]
  if(compare[op]){
   const test=compare[op],textual=[ta,tb].some(t=>t.k==='string'||t.k==='arr')
   // Deux pointeurs dans le même texte se comparent par leur place.
   const spots=[ta,tb].every(t=>t.k==='string'&&t.lit||t.k==='arr'&&t.of.ch)?(a,b)=>{const x=cppSpot(a),y=cppSpot(b);return x&&y&&x.base===y.base?[x.at,y.at]:null}:null
   if(spots){const plain=operator(op,{...ta},T.string,l)[1];return [T.bool,(a,b)=>{const p=spots(a,b);return p?+test(p[0],p[1]):plain(a,b)}]}
   return [T.bool,textual?(a,b)=>a===''&&b===0||b===''&&a===0?+(op==='=='):+test(Array.isArray(a)?cppText(a):typeof a==='number'&&typeof b==='string'&&ta.ch?String.fromCharCode(a):a,Array.isArray(b)?cppText(b):typeof b==='number'&&typeof a==='string'&&tb.ch?String.fromCharCode(b):b):(a,b)=>+test(+a===a||typeof a==='string'?a:a??0,b??0)]
  }
  // Texte C + entier : on avance dans le texte (« abc » + 1 → « bc »). Avec String, c'est une mise bout à bout.
  const chars=t=>t.k==='string'&&t.lit||t.k==='arr'&&t.of.ch
  if(op==='+'&&chars(ta)&&tb.k==='int')return [T.chars,(a,n)=>Array.isArray(a)?cppMove(a,n):cppText(a).slice(n)]
  if(op==='-'&&chars(ta)&&tb.k==='int')return [T.chars,(a,n)=>Array.isArray(a)?cppMove(a,-n):bad('Ce texte ne permet pas de reculer.',l)]
  if(op==='+'&&chars(tb)&&ta.k==='int')return [T.chars,(n,b)=>Array.isArray(b)?cppMove(b,n):cppText(b).slice(n)]
  if(op==='+'&&[ta,tb].some(t=>t.k==='string'||t.k==='arr'&&t.of.ch))return [T.string,(a,b)=>{const v=cppFormat(a,ta)+cppFormat(b,tb);if(v.length>16384)bad('Texte trop long.',l);return v}]
  const t=joint(ta,tb)
  if(op==='+'&&t.k==='dyn')return [t,(a,b)=>typeof a==='string'||typeof b==='string'?cppFormat(a,ta)+cppFormat(b,tb):a+b]
  const zero=()=>bad('Division par zéro.',l)
  const f={'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':t.k!=='int'?(a,b)=>a*b:t.bits===64?big:(a,b)=>Math.abs(a*b)>9007199254740991?Math.imul(a,b):a*b,
   '/':t.k==='float'?(a,b)=>a/b:t.k==='dyn'?(a,b)=>Number.isInteger(a)&&Number.isInteger(b)?b?Math.trunc(a/b):zero():a/b:(a,b)=>b?Math.trunc(a/b):zero(),
   '%':(a,b)=>b?a%b:zero(),'&':(a,b)=>a&b,'|':(a,b)=>a|b,'^':(a,b)=>a^b,'<<':(a,b)=>a*2**b,'>>':(a,b)=>Math.floor(a/2**b)}[op]
  if('%&|^'.includes(op)||op==='<<'||op==='>>'){
   if(t.k==='float')bad('L’opérateur '+op+' demande des nombres entiers.',l)
   const rt=op==='<<'||op==='>>'?joint(ta,{k:'int',bits:0,un:0}):t
   // Au-delà de 32 bits, les opérateurs de JavaScript perdent les bits hauts : on passe par des entiers longs.
   if(rt.k==='int'&&rt.bits===64&&'&|^'.includes(op))return [rt,(a,b)=>{const x=BigInt(Math.trunc(a)),y=BigInt(Math.trunc(b));return Number(BigInt[rt.un?'asUintN':'asIntN'](64,op==='&'?x&y:op==='|'?x|y:x^y))}]
   return [rt,rt.k==='int'&&rt.bits!==64?(a,b)=>wrap(f(a,b),rt):f]
  }
  return [t,t.k==='int'&&t.bits!==64?(a,b)=>wrap(f(a,b),t):t.k==='float'&&(t.f32||intBits===16)?(a,b)=>Math.fround(f(a,b)):f]
 }
 // Serial1 à Serial5, et Serial quand il est passé à une fonction (Stream&).
 const isSerial=name=>typeof serialName!=='undefined'&&serialName.test(name)
 // Objets que les bibliothèques Zigbee et Thread déclarent elles-mêmes : Zigbee, OThread, OThreadCLI…
 const isAir=name=>typeof airGlobals!=='undefined'&&Object.hasOwn(airGlobals,name)
 const airValue=name=>({t:{k:'net',cls:airGlobals[name]},f:()=>airObject(vm,name)})
 // Wire, Wire1 et SPI, quand ils sont passés à une fonction ou rangés dans une variable.
 const isFs=name=>typeof fsNames!=='undefined'&&Object.hasOwn(fsNames,name)
 const isBus=name=>typeof busNames!=='undefined'&&Object.hasOwn(busNames,name)||isFs(name)
 // LittleFS, SPIFFS et SD suivent la même règle : ce sont des objets que la bibliothèque déclare.
 const busValue=name=>isFs(name)?{t:{k:'net',cls:fsNames[name]},f:()=>fsObject(vm,name)}:{t:{k:'net',cls:busNames[name]},f:()=>busObject(vm,name)}
 const serialValue=name=>({t:{k:'net',cls:'HardwareSerial'},f:()=>serialGlobal(vm,name)})
 // Emplacement modifiable : { get, set } calculé une seule fois, même avec un indice qui change.
 function place(n,sc){
  if(n.k==='name'){
   const sym=find(sc,n.v)
   if(sym){const get=read(sym);return {t:sym.t,sym,f:fr=>({get:()=>get(fr),set:v=>store(sym,fr,v)})}}
   if(sc.cls&&fieldOf(sc.cls,n.v))return place({k:'member',a:{k:'this'},v:n.v,l:n.l},sc)
   if(n.v==='Serial'||isSerial(n.v)){const e=serialValue(n.v);return {t:e.t,f:()=>({get:e.f,set:()=>bad(n.v+' ne se remplace pas.',n.l)})}}
   if(isAir(n.v)||isBus(n.v)){const e=isBus(n.v)?busValue(n.v):airValue(n.v);return {t:e.t,f:()=>({get:e.f,set:()=>bad(n.v+' ne se remplace pas.',n.l)})}}
   if(n.v in vars)return {t:T.dyn,f:()=>({get:()=>vars[n.v],set:v=>{vars[n.v]=v}})}
   bad(/^P[A-K]\d{1,2}$/.test(n.v)?'La broche '+n.v+' n’est pas sur les connecteurs de cette carte.':'Déclare la variable '+n.v+' avant son utilisation.',n.l)
  }
  if(n.k==='index'){
   const base=E(n.a,sc)
   if(base.t.k==='json')return make(jsonType('JsonVariant'),[base,plain(n.i,sc)],(r,i)=>{const x=unbox(r).at(typeof i==='number'?i:cppText(i));return {get:()=>x,set:v=>x.set(v)}})
   const k=E(n.i,sc),el=base.t.k==='arr'||base.t.k==='ptr'?base.t.of:base.t.k==='string'?T.char:T.dyn
   if(base.t.k==='string'){
    const host=place(n.a,sc)
    if(base.t.ip)return make({k:'int',bits:8,un:1},[host,k],(ref,i)=>ref.get().includes(':')?{get:()=>ip6Bytes(ip6Parse(ref.get()))[i]??0,set:v=>{const b=ip6Bytes(ip6Parse(ref.get()));b[i]=v&255;ref.set(ip6Text(ip6From(b)))}}:({get:()=>+(ref.get().split('.')[i]||0),set:v=>{const b=ref.get().split('.');b[i]=v&255;ref.set(b.join('.'))}}))
    if(base.t.lit)return make(T.char,[host,k],(ref,i)=>{
     const v=ref.get();if(!Array.isArray(v))return {get:()=>String(v||'').charCodeAt(i)||0,set:x=>ref.set(cppStringWrite.setCharAt(String(v||''),i,x))}
     const a=i<0?cppMove(v,i):v,j=i<0?0:i;if(j>=a.length)bad('Élément du texte introuvable : indice '+i+', ce texte a '+a.length+' cases.',n.l)
     return {get:()=>a[j],set:x=>{a[j]=x;return x},arr:a,at:j}
    })
    return make(T.char,[host,k],(ref,i)=>({get:()=>ref.get().charCodeAt(i)||0,set:v=>ref.set(cppStringWrite.setCharAt(ref.get(),i,v))}))
   }
   return make(el,[base,k],(arr,i)=>{
    const spot=arr?.arr||i<0?cppSpot(arr):null
    if(spot){arr=spot.base;i+=spot.at}
    if(arr?.get)arr=arr.get()
    if(typeof arr==='string')return {get:()=>arr.charCodeAt(i)||0,set:()=>bad('Ce texte ne peut pas être modifié.',n.l)}
    if(!Array.isArray(arr))bad('Ce n’est pas un tableau.',n.l)
    if(!Number.isInteger(i)||i<0||i>=arr.length)bad('Élément du tableau introuvable : indice '+i+', le tableau a '+arr.length+' cases (0 à '+(arr.length-1)+').',n.l)
    return {get:()=>arr[i],set:v=>{arr[i]=v;return v},arr,at:i}
   })
  }
  if(n.k==='member'){
   const base=n.a.k==='this'?{t:{k:'obj',name:sc.cls.name},f:fr=>fr[0]}:E(n.a,sc),bt=base.t.k==='ptr'?base.t.of:base.t
   const fd=bt.k==='obj'?fieldOf(tree.structs.get(bt.name),n.v):null
   if(bt.k==='obj'&&!fd)bad(bt.name+' n’a pas de champ '+n.v+'.',n.l)
   return make(fd?typed(fd.type):T.dyn,[base],o=>{
    if(o?.get&&!o.$)o=o.get()
    if(!o||typeof o!=='object')bad('Cet objet est vide : '+n.v+' est introuvable.',n.l)
    return {get:()=>o[n.v],set:v=>{o[n.v]=v;return v}}
   })
  }
  if(n.k==='unary'&&n.op==='*'){
   const p=E(n.a,sc)
   return make(p.t.k==='ptr'||p.t.k==='arr'?p.t.of:p.t.k==='string'?T.char:T.dyn,[p],v=>Array.isArray(v)?v.length?{get:()=>v[0],set:x=>v[0]=x,arr:cppSpot(v).base,at:cppSpot(v).at}:bad('Le pointeur est sorti du tableau.',n.l):v?.net?{get:()=>v,set(){}}:v?.get?v:typeof v==='string'?{get:()=>v.charCodeAt(0)||0,set(){}}:v?.$?{get:()=>v,set:x=>{for(const k of Object.keys(v))if(k!=='$')v[k]=structuredClone(x[k])}}:bad('Pointeur vide.',n.l))
  }
  if(n.k==='call'||n.k==='new'||n.k==='str'||n.k==='cond'||n.k==='bin'||n.k==='cast'){const e=E(n,sc);return make(e.t,[e],v=>{let x=v;return {get:()=>x,set:y=>x=y}})}
  bad('On ne peut pas modifier cette valeur.',n.l)
 }
 const fieldOf=(s,name)=>s?.fields.find(f=>f.name===name)
 // Taille de tableau fixée à la lecture : const int N = 4; int t[N];
 function typed(t,sc=scope(null)){
  if(t.k!=='arr'||typeof t.size==='number'||t.n==null)return t.k==='arr'?{...t,of:typed(t.of,sc)}:t
  const size=Number(sync(E(t.n,sc),[]))
  if(!Number.isInteger(size)||size<0||size>65536)bad('Taille de tableau incorrecte.')
  return {k:'arr',of:typed(t.of,sc),size}
 }
 function blank(t){
  switch(t.k){
   case 'arr':return Array.from({length:t.size||0},()=>blank(t.of))
   case 'string':return t.ip?'0.0.0.0':''
   case 'net':return netNew(t.cls)
   case 'json':return jsonNew(t.cls)
   case 'obj':{
    const s=tree.structs.get(t.name),o={$:t.name}
    for(const f of s.fields){const ft=typed(f.type);o[f.name]=f.init?sync(initial(f.init,ft,scope(null)),[]):blank(ft)}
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
    return make(t,items,(...v)=>{const size=t.size??v.length;if(v.length>size)bad('Trop de valeurs pour ce tableau de '+size+' cases.',n.l);while(v.length<size)v.push(blank(t.of));return v})
   }
   if(t.k==='obj'){
    const s=tree.structs.get(t.name),ctor=s.ctors.find(c=>c.args.length===n.items.length&&c.body)
    if(ctor)return construct(t,n.items,sc,n.l)
    if(n.items.length>s.fields.length)bad('Trop de valeurs pour '+t.name+'.',n.l)
    const items=n.items.map((x,k)=>initial(x,typed(s.fields[k].type),sc))
    return make(t,items,(...v)=>{const o=blank(t);v.forEach((x,k)=>o[s.fields[k].name]=x);return o})
   }
   return n.items.length?initial(n.items[0],t,sc):constant(blank(t),t)
  }
  if(t.k==='arr'&&t.of.ch&&n.k==='str')return {t,f:()=>{const v=[...n.v].map(c=>c.charCodeAt(0)),size=t.size??v.length+1;if(v.length+1>size)bad('Texte trop long pour ce tableau de '+size+' caractères. Il faut aussi une case pour la fin.',n.l);while(v.length<size)v.push(0);return v}}
  const e=E(n,sc)
  if(t.k==='json')return make(t,[e],v=>{v=unbox(v);if(t.cls!=='JsonDocument')return v instanceof JsonRef?v.to(t):v;const d=jsonNew(t.cls);d.set(jsonWrap(v,e.t));return d})
  if(e.t.k==='json'&&t.k!=='auto')return make(t,[e],v=>convert(unbox(v),t))
  if(t.k==='string'&&!t.lit&&e.t.k!=='string')return make(t,[e],v=>cppFormat(v,e.t))
  if(t.list)return make(t,[e],v=>Array.isArray(v)?[...v]:v)
  return t.k==='auto'?e:make(t,[e],v=>convert(v,t))
 }
 function construct(t,args,sc,l){
  if(t.ip)return make(t,args.map(a=>E(a,sc)),(...v)=>ipText(v))
  if(t.k==='net')return make(t,args.map(a=>E(a,sc)),(...v)=>netNew(t.cls,v))
  if(t.k==='json')return {t,f:()=>blank(t)}
  if(t.list&&args.length)return make(t,args.map((a,k)=>initial(a,k?t.of:T.int,sc)),(n,v)=>Array.from({length:Math.min(65535,Math.max(0,n))},()=>v===undefined?blank(t.of):v))
  if(t.list)return {t,f:()=>[]}
  if(t.k!=='obj')return constant(blank(t),t)
  const s=tree.structs.get(t.name),ctor=s.ctors.find(c=>c.body&&c.args.length>=args.length&&c.args.slice(args.length).every(a=>a.init))
  if(!ctor){if(args.length)bad('Aucun constructeur de '+t.name+' ne prend '+args.length+' valeur'+(args.length>1?'s':'')+'.',l);return {t,f:()=>blank(t)}}
  const fn=ready(ctor,s),kids=fn.sig.map((a,k)=>args[k]?argument(args[k],a,sc):null)
  return {t,g:function*(fr){
   const o=blank(t),v=[]
   for(const k of kids)v.push(k?k.g?yield* k.g(fr):k.f(fr):undefined)
   yield* invoke(fn,v,o);return o
  }}
 }
 // Valeur passée à une fonction : copie, ou lien vers la variable si le paramètre est une référence.
 function argument(n,a,sc){
  if(a.ref)return place(n,sc)
  if(a.t.k==='obj'||a.t.k==='dyn'||a.t.k==='ptr'||a.t.k==='arr'){const e=E(n,sc);if(hasJson&&a.t.k==='ptr'&&e.t.k==='json')return e;return a.t.k==='obj'&&!a.shared?make(a.t,[e],clone):e}
  return initial(n,a.t,sc)
 }
 // Fonctions du croquis, préparées à la première utilisation.
 const readyFns=new Map()
 function ready(fn,cls,outer){
  if(readyFns.has(fn))return readyFns.get(fn)
  const r={name:cls?cls.name+(fn.name===cls.name?'':'.'+fn.name):fn.name,t:fn.type?typed(fn.type):T.void,owner:{slots:cls?1:0},cls,l:fn.l}
  readyFns.set(fn,r)
  const sc=scope(null,r.owner,cls)
  if(outer){r.taken=new Map();r.outside=outside(fn,r,outer);sc.caught=r.outside}
  r.sig=fn.args.map(a=>{const t=typed(a.type);return {t,ref:a.ref&&t.k!=='arr'&&t.k!=='obj',shared:a.ref,init:a.init,sym:a.name?declare(sc,{name:a.name,ref:a.ref&&t.k!=='arr'&&t.k!=='obj'},t):null}})
  for(const a of r.sig)if(a.init)a.value=initial(a.init,a.t,scope(null))
  r.inits=(fn.inits||[]).map(([f,list])=>{const fd=fieldOf(cls,f);if(!fd)bad(cls.name+' n’a pas de champ '+f+'.',fn.l);return [f,initial(list[0]||{k:'num',v:0,type:T.int},typed(fd.type),sc)]})
  r.body=S(fn.body,sc)
  return r
 }
 vm.flow=function*(name,values){return yield* launch(name,values,'Fonction '+name+'() introuvable.')}
 let depth=0
 function* invoke(fn,values,self,env){
  if(++depth>200){depth=0;bad('Trop d’appels imbriqués dans '+fn.name+'. Vérifie la condition d’arrêt.',fn.l)}
  const mark=vm.enter(fn.name,fn.l)
  const fr=new Array(fn.owner.slots)
  if(fn.cls)fr[0]=self
  if(env){let k=0;for(const c of fn.taken.values())fr[c.sym.slot]=env[k++]}
  try{
   for(let k=0;k<fn.sig.length;k++){
    const a=fn.sig[k];let v=values[k]
    if(v===undefined)v=a.value?a.value.g?yield* a.value.g(fr):a.value.f(fr):blank(a.t)
    if(a.ref&&typeof v?.get!=='function'){let x=v;v={get:()=>x,set:y=>x=y}} // Valeur donnée par une bibliothèque.
    if(a.sym){fr[a.sym.slot]=v;if(a.sym.show&&!a.ref)vars[a.sym.name]=v}
   }
   for(const [f,e] of fn.inits)self[f]=e.g?yield* e.g(fr):e.f(fr)
   const r=yield* fn.body(fr)
   return r?.k==='return'?r.v===undefined||fn.t.k==='void'?r.v:convert(r.v,fn.t):fn.t.k==='void'?undefined:0
  }finally{if(vm.fsOpen?.size)filesLeft(vm,fr);depth--;vm.leave(mark)}
 }
 // Fonction d'un objet du programme, appelée par une bibliothèque : onConnect(), onWrite()…
 vm.flowOn=function*(o,name,values){
  const s=isObj(o)&&tree.structs.get(o.$),list=[],was=vm.inEvent
  for(let m=s?.methods.get(name);m;m=m.also)if(m.body)list.unshift(ready(m,s))
  vm.inEvent=true
  try{for(const fn of list)yield* invoke(fn,values,o)}finally{vm.inEvent=was}
 }
 vm.callOn=(o,name,values)=>{const g=vm.flowOn(o,name,values);let n=0;while(!g.next().done)if(++n>20000)bad('Boucle trop longue dans '+name+'().')}
 // Appel depuis l'extérieur (interruption, minuterie) : la fonction se déroule d'un trait.
 function runner(name,get,l,self,env){return {run(values){
  const g=invoke(get(),[...values],self,env);let r,n=0
  do{r=g.next();if(++n>20000)bad('Boucle trop longue dans '+name+'.',l)}while(!r.done)
  return r.value
 }}}
 for(const [name,fn] of tree.funcs)if(fn.body)funcs.set(name,runner(name,()=>ready(fn),fn.l))
 // Appel d'une fonction rangée dans une variable, un champ ou un tableau.
 function indirect(fn,n,sc,missing){
  const target=E(fn,sc),kids=n.args.map(a=>E(a,sc))
  return {t:T.dyn,g:function*(fr){const id=target.g?yield* target.g(fr):target.f(fr),v=[];for(const k of kids)v.push(k.g?yield* k.g(fr):k.f(fr));return yield* launch(id,v,missing,n.l)}}
 }
 function call(n,sc){
  const l=n.l,fn=n.fn
  if(fn.k==='name'){
   if(fn.lambda)return indirect(fn,n,sc,'Cette valeur ne contient pas de fonction.')
   const name=fn.v,own=sc.cls?.methods.get(name)
   if(own?.body)return method({t:{k:'obj',name:sc.cls.name},f:fr=>fr[0]},own,sc.cls,n,sc)
   const user=tree.funcs.get(name)
   if(user&&!find(sc,name)){
    if(!user.body)bad('La fonction '+name+' est annoncée, mais son contenu manque.',l)
    const r=ready(user)
    if(n.args.length>r.sig.length||r.sig.slice(n.args.length).some(a=>!a.init))bad(name+'() attend '+r.sig.length+' valeur'+(r.sig.length>1?'s':'')+', pas '+n.args.length+'.',l)
    const kids=n.args.map((a,k)=>argument(a,r.sig[k],sc))
    return {t:r.t.k==='auto'?T.dyn:r.t,g:function*(fr){const v=[];for(const k of kids)v.push(k.g?yield* k.g(fr):k.f(fr));return yield* invoke(r,v)}}
   }
   if(find(sc,name)){ // Variable qui contient une fonction.
    return indirect(fn,n,sc,name+' ne contient pas de fonction.')
   }
   if(sc.cls&&fieldOf(sc.cls,name))return indirect(fn,n,sc,name+' ne contient pas de fonction.')
   return native(name,n,sc)
  }
  if(fn.k==='member'){
   const known=fn.a.k!=='name'||find(sc,fn.a.v)||sc.cls&&fieldOf(sc.cls,fn.a.v)
   if(!known){
    if(fn.a.v==='Serial')return serial(fn.v,n,sc)
    if(isSerial(fn.a.v))return netCalled(serialValue(fn.a.v),'HardwareSerial',fn.v,n,sc)
    if(isAir(fn.a.v))return netCalled(airValue(fn.a.v),airGlobals[fn.a.v],fn.v,n,sc)
    if(isFs(fn.a.v))return netCalled(busValue(fn.a.v),fsNames[fn.a.v],fn.v,n,sc)
    if(fn.a.v==='Wire1')return netCalled(busValue('Wire1'),'TwoWire',fn.v,n,sc)
    return native(fn.a.v+'.'+fn.v,n,sc)
   }
   const base=E(fn.a,sc),bt=base.t.k==='ptr'?base.t.of:base.t
   if(bt.k==='obj'){
    const s=tree.structs.get(bt.name),m=s.methods.get(fn.v)
    if(!m&&fieldOf(s,fn.v))return indirect(fn,n,sc,fn.v+' ne contient pas de fonction.')
    if(!m?.body)bad(bt.name+' n’a pas de fonction '+fn.v+'().',l)
    return method(base,m,s,n,sc)
   }
   if(bt.k==='prefs')return preferences(base,fn.v,n,sc)
   if(bt.k==='net')return netCalled(base,bt.cls,fn.v,n,sc)
   if(bt.k==='json'){
    const args=n.args.map(a=>E(a,sc)),ts=args.map((a,k)=>n.args[k].v==='nullptr'?{k:'string'}:a.t)
    return make(jsonReturn(bt.cls,fn.v,fn.tpl),[base,...args],(r,...v)=>{try{return jsonMethod(unbox(r),fn.v,v.map(unbox),ts,fn.tpl,bt.cls)}catch(e){e.line??=l;throw e}})
   }
   if(bt.ip)return address(fn,base,n,sc)
   if(bt.k==='arr'&&bt.list)return listCall(fn,base,bt,n,sc)
   if(bt.k==='string'||bt.k==='arr'&&bt.of.ch||bt.k==='dyn'&&(cppStringRead[fn.v]||cppStringWrite[fn.v]))return stringCall(fn,base,n,sc)
   if(fn.a.k!=='name')bad('Fonction '+fn.v+'() inconnue pour cette valeur.',l)
   // Objet d'une bibliothèque, rangé dans une variable (fichier de carte SD, par exemple).
   const e=native(fn.a.v+'.'+fn.v,n,sc),get=base.f
   return e.g?e:{t:e.t,f:fr=>{vars[fn.a.v]=get(fr);return e.f(fr)}}
  }
  if(fn.k==='index'||fn.k==='call')return indirect(fn,n,sc,'Cette valeur ne contient pas de fonction.')
  bad('Cet appel n’est pas reconnu.',l)
 }
 function method(base,m,s,n,sc){
  for(let k=m;k;k=k.also)if(k.args.length===n.args.length)m=k
  const r=ready(m,s)
  if(n.args.length>r.sig.length||r.sig.slice(n.args.length).some(a=>!a.init))bad(m.name+'() attend '+r.sig.length+' valeur'+(r.sig.length>1?'s':'')+', pas '+n.args.length+'.',n.l)
  const kids=n.args.map((a,k)=>argument(a,r.sig[k],sc))
  return {t:r.t,g:function*(fr){
   let o=base.g?yield* base.g(fr):base.f(fr);const v=[]
   if(o?.get&&!o.$)o=o.get()
   for(const k of kids)v.push(k.g?yield* k.g(fr):k.f(fr))
   return yield* invoke(r,v,o)
  }}
 }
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
 // std::vector et std::list : les fonctions courantes. Pas d'itérateurs : « for (auto &x : liste) » parcourt la liste.
 function listCall(fn,base,bt,n,sc){
  const op=fn.v,args=n.args.map(a=>initial(a,op==='at'||op==='resize'||op==='reserve'?T.int:bt.of,sc)),some=(a,k)=>{if(!a.length)bad(op+'() sur une liste vide.',n.l);return a.at(k)}
  const run={size:a=>a.length,empty:a=>+!a.length,front:a=>some(a,0),back:a=>some(a,-1),at:(a,i)=>i<a.length?a[i]:bad('Élément '+i+' introuvable : la liste en a '+a.length+'.',n.l),clear:a=>{a.length=0},push_back:(a,v)=>{if(a.length>65535)bad('Liste trop longue.',n.l);a.push(v)},push_front:(a,v)=>{a.unshift(v)},pop_back:a=>{some(a,-1);a.pop()},pop_front:a=>{some(a,0);a.shift()},reserve:()=>0}
  run.emplace_back=run.push_back
  if(!Object.hasOwn(run,op))bad('La liste n’a pas de fonction '+op+'() dans le studio. Fonctions connues : '+Object.keys(run).join(', ')+'.',n.l)
  return make(op==='empty'?T.bool:op==='size'?T.ulong:['front','back','at'].includes(op)?bt.of:T.void,[base,...args],(a,...v)=>run[op](a?.get?a.get():a,...v))
 }
 // Adresse IP : un texte « a.b.c.d » qui se lit aussi case par case.
 function address(fn,base,n,sc){
  if(fn.v==='toString')return make(T.string,[base],v=>v)
  if(fn.v==='fromString')return make(T.bool,[place(fn.a,sc),E(n.args[0],sc)],(ref,s)=>{const six=typeof ip6Clean==='function'&&ip6Clean(cppText(s)),v=six||cppText(s).trim(),ok=!!six||isIp(v);if(ok)ref.set(v);return +ok})
  if(fn.v==='type')return make(T.int,[base],v=>String(v).includes(':')?6:0)
  bad('IPAddress n’a pas de fonction '+fn.v+'().',n.l)
 }
 // Appel réseau : il peut durer. Le programme reprend quand la réponse est là, et le reste du montage vit pendant ce temps.
 function netCalled(base,cls,op,n,sc){
  const radio=/^BLE|^BluetoothSerial|^Zigbee|^OThread/.test(cls),args=n.args.map(a=>radio&&a.k==='cast'&&a.type.k==='ptr'&&narrow(a.type.of)?memory(E(a.a,sc)):radio?memory(plain(a,sc),true):plain(a,sc)),ts=args.map(a=>a.t),word=(v,k)=>Array.isArray(v)&&!/^read(?:Bytes|BytesUntil|Payload)?$/.test(op)&&cls!=='otGetRespCmd'&&(ts[k].k==='string'||ts[k].k==='arr'&&ts[k].of.ch)?cppText(v):v
  const name=base?cls+'.'+op:cls
  return {t:base?netType(cls,op,n.args):netType(cls.split(/[._]/)[0],cls.split('.')[1]||cls),g:function*(fr){
   const o=base?base.g?yield* base.g(fr):base.f(fr):null;let v=[],call=op
   for(let k=0;k<args.length;k++)v.push(word(args[k].g?yield* args[k].g(fr):args[k].f(fr),k))
   if(base&&/^print(?:ln|f|fAll)?$/.test(op)&&cls!=='HTTPClient'){
    const byte=typeof panelClasses!=='undefined'&&panelClasses.includes(cls)&&op.startsWith('print')&&ts[0]?.k==='int'&&ts[0].ch&&v[1]==null
    if(byte){v=[op==='println'?[v[0]&255,13,10]:[v[0]&255]];call='print'}
    const text=byte?'':op.startsWith('printf')?cppPrintf(cppText(v[0]),packed(args.slice(1),v.slice(1))):v.length?printed(v[0],ts[0],v[1]):''
    if(!byte)v=[text+(op==='println'?'\r\n':'')];call='print'
   }
   const from=Math.max(vm.now,vm.wake)
   try{
    const r=base?yield* netMethod(vm,o,call,v,ts):yield* netCall(vm,cls,v)
    if(vm.wake-from>=2)vm.waited(name,from,n.l)
    return r===true?1:r===false?0:r
   }catch(e){if(e instanceof Error)e.line??=n.l;throw e}
  }}
 }
 const truth=e=>e.t.k==='json'?make(T.bool,[e],v=>{v=unbox(v);return +(v instanceof JsonFail?v.code!==0:v instanceof JsonRef?jsonTrue(v.value):!!v)}):e.t.k==='net'||e.t.k==='ptr'&&e.t.of?.k==='net'?make(T.bool,[e],v=>+netTruth(vm,v)):e
 const B=(n,sc)=>truth(E(n,sc))
 // Condition d'un if ou d'un while. Une variable déclarée là reçoit sa valeur, puis on la teste.
 function asked(n,sc){
  if(n.k!=='given')return B(n,sc)
  const set=S(n.d,sc),test=B({k:'name',v:n.d.vars[0].name,l:n.l},sc)
  return {t:test.t,g:function*(fr){yield* set(fr);return test.g?yield* test.g(fr):test.f(fr)}}
 }
 const fill=(buf,s,size=buf.length)=>{const max=Math.max(0,Math.min(size,buf.length)-1);for(let k=0;k<buf.length;k++)buf[k]=k<Math.min(max,s.length)?s.charCodeAt(k):k<=s.length?0:buf[k];return buf}
 // print() écrit les chiffres un par un, sur 32 bits pour l'Uno : mêmes arrondis que sur la carte, et « ovf » au-delà de 4 294 967 040.
 function printed(v,t,digits){
  if(isDate(t))return timeText(vm,digits?cppText(digits):'%c',v)
  if(t.k!=='float'||!Number.isFinite(v))return cppFormat(v,t,digits)
  if(Math.abs(v)>4294967040)return 'ovf'
  const fr=intBits===16?Math.fround:x=>x,n=Math.max(0,Math.min(20,digits??2));let half=.5,rest=fr(Math.abs(v))
  for(let k=0;k<n;k++)half=fr(half/10)
  rest=fr(rest+half);const whole=Math.floor(rest);rest=fr(rest-whole)
  let s=(v<0?'-':'')+whole+(n?'.':'')
  for(let k=0;k<n;k++){rest=fr(rest*10);const d=Math.floor(rest);s+=d;rest=fr(rest-d)}
  return s
 }
 const serialReads=new Set(['available','read','peek','readString','readStringUntil','readBytes','readBytesUntil','parseInt','parseFloat','find','setTimeout'])
 const packed=(args,v)=>v.map((x,k)=>({v:x,type:args[k].t}))
 function serial(op,n,sc){
  // Un fil arrive sur RX : la lecture attend les octets, comme sur la carte.
  if(serialReads.has(op)&&typeof serialWired==='function'&&serialWired(vm).rx!=null)return netCalled(serialValue('Serial'),'HardwareSerial',op,n,sc)
  const args=n.args.map(a=>plain(a,sc)),out=text=>vm.call('Serial.print',[text])
  if(op==='print'||op==='println'){
   if(!args.length)return {t:T.int,f:()=>vm.call('Serial.'+op,[''])}
   return make(T.int,args,(v,base)=>{if(isObj(v)&&!isDate(args[0].t))bad('Affiche un champ de cet objet, pas l’objet entier.',n.l);const s=printed(v,args[0].t,base);vm.call('Serial.'+op,[s]);return s.length})
  }
  if(op==='printf')return make(T.int,args,(f,...v)=>{const s=cppPrintf(cppText(f),packed(args.slice(1),v));out(s);return s.length})
  if(op==='write')return make(T.int,args,(v,size)=>{if(size!==undefined){const b=(Array.isArray(v)?v:utf8(cppText(v))).slice(0,size);for(const x of b)vm.call('Serial.print',[String.fromCharCode(x&255),null,'octet']);return b.length}typeof v==='number'?vm.call('Serial.print',[String.fromCharCode(v&255),null,'octet']):out(cppText(v));return 1})
  if(op==='peek')return {t:T.int,f:()=>vm.rx.length?vm.rx.charCodeAt(0):-1}
  // Ces lectures attendent la suite du message, une seconde au plus ou le délai de setTimeout().
  if(['readStringUntil','readBytesUntil','readBytes','parseInt','parseFloat','find','readString'].includes(op)){
   const number=op==='parseInt'?/-?\d+/:/-?(?:\d+\.?\d*|\.\d+)/
   return {t:/^readString/.test(op)?T.string:op==='parseInt'?T.long:op==='parseFloat'?T.float:op==='find'?T.bool:T.int,g:function*(fr){
    const v=[];for(const a of args)v.push(a.g?yield* a.g(fr):a.f(fr))
    const code=c=>typeof c==='number'?String.fromCharCode(c&255):cppText(c),wait=vm.rxTimeout??1000
    const until=function*(done){let end=Math.max(vm.now,vm.wake)+wait,seen=vm.rx.length;while(!done(vm.rx)){const t=Math.max(vm.now,vm.wake);if(vm.rx.length!==seen){seen=vm.rx.length;end=t+wait}if(t>=end)return false;vm.wake=Math.min(end,t+2);yield}return true}
    const take=n=>{const s=vm.rx.slice(0,n);vm.rx=vm.rx.slice(n);return s},put=(to,s)=>{for(let i=0;i<s.length;i++)to[i]=s.charCodeAt(i)&255;return s.length}
    if(op==='readString'){yield* until(()=>false);return take(Infinity)}
    if(op==='readStringUntil'){const end=code(v[0]);yield* until(x=>x.includes(end));const k=vm.rx.indexOf(end),s=take(k<0?Infinity:k);if(k>=0)take(1);return s}
    if(op==='readBytes'){yield* until(x=>x.length>=v[1]);return put(v[0],take(v[1]))}
    if(op==='readBytesUntil'){const end=code(v[0]);yield* until(x=>x.includes(end)||x.length>=v[2]);const k=vm.rx.indexOf(end),n=Math.min(k<0?Infinity:k,v[2]),s=take(n);if(k===n)take(1);return put(v[1],s)}
    if(op==='find'){const w=code(v[0]);yield* until(x=>x.includes(w));const k=vm.rx.indexOf(w);take(k<0?Infinity:k+w.length);return +(k>=0)}
    yield* until(x=>{const m=x.match(number);return m&&m.index+m[0].length<x.length});const m=vm.rx.match(number);take(m?m.index+m[0].length:Infinity);return m?+m[0]:0
   }}
  }
  if(op==='setTimeout')return make(T.void,args,n=>{vm.rxTimeout=Math.max(0,+n||0);return 0})
  if(['flush','end','setDebugOutput','setRxBufferSize'].includes(op))return make(T.void,args,()=>0)
  return native('Serial.'+op,n,sc)
 }
 // Preferences : petite mémoire de l'ESP32 qui survit au redémarrage. Rangée avec le projet.
 function preferences(base,op,n,sc){
  const args=n.args.map(a=>E(a,sc)),kind=op.slice(3)
  const t=op.startsWith('get')?({String:T.string,Float:T.float,Double:T.float,Bool:T.bool,UInt:T.ulong,ULong:T.ulong})[kind]||T.long:op==='begin'||op==='isKey'||op==='remove'||op==='clear'?T.bool:T.int
  return make(t,[base,...args],(p,key,value)=>{
   const all=vm.port?.config?(vm.port.config.nvs??={}):(vm.nvs??={})
   if(op==='begin'){if(cppText(key).length>15)bad('Le nom d’un espace Preferences compte 15 caractères au plus.',n.l);p.space=cppText(key);p.only=!!value;all[p.space]??={};return 1}
   if(op==='end'){p.space='';return 0}
   if(!p.space)bad('Ouvre d’abord la mémoire avec begin("nom").',n.l)
   const box=all[p.space]??={},k=cppText(key)
   if(op==='clear'){all[p.space]={};vm.dirty=true;return 1}
   if(op==='isKey')return +Object.hasOwn(box,k)
   if(op==='remove'){const had=+Object.hasOwn(box,k);delete box[k];vm.dirty=true;return had}
   if(op.startsWith('put')){
    if(p.only)return 0
    if(k.length>15)bad('Une clé Preferences compte 15 caractères au plus.',n.l)
    box[k]=kind==='String'?cppFormat(value,args[1].t):value;vm.dirty=true;return kind==='String'?box[k].length:4
   }
   if(op.startsWith('get'))return Object.hasOwn(box,k)?box[k]:value??(kind==='String'?'':0)
   bad('Preferences n’a pas de fonction '+op+'().',n.l)
  })
 }
 // Date et heure : getLocalTime() peut attendre la réponse d'un serveur.
 function timed(name,n,sc){
  const args=n.args.map(a=>E(a,sc))
  return {t:timeType(name),g:function*(fr){
   const v=[];for(const a of args)v.push(a.g?yield* a.g(fr):a.f(fr))
   try{return yield* timeCall(vm,name,v)}catch(e){if(e instanceof Error)e.line??=n.l;throw e}
  }}
 }
 // ArduinoJson : deserializeJson() et serializeJson() lisent et écrivent un texte, un tableau, une liaison ou un fichier.
 function jsonCalled(name,n,sc){
  const args=n.args.map(a=>a.k==='name'&&a.v==='Serial'?serialValue('Serial'):E(a,sc)),ts=args.map(a=>a.t),l=n.l,to=n.args[1]
  if(name==='DeserializationOption.Filter')return make(T.dyn,args,r=>({filter:unbox(r).value}))
  if(name==='DeserializationOption.NestingLimit')return make(T.dyn,args,v=>({limit:v}))
  if(name==='serialized')return make(T.dyn,args,s=>({raw:cppText(s)}))
  if(name.startsWith('measureJson'))return make(T.int,args,r=>utf8(jsonText(unbox(r).value,name.endsWith('Pretty'))).length)
  if(name==='copyArray')return make(T.int,args,(a,b)=>{
   a=unbox(a);b=unbox(b)
   if(b instanceof JsonRef){b.set(jsonWrap(a,ts[0]));return 1}
   const list=jsonItems(a).slice(0,b.length);list.forEach((r,k)=>b[k]=r.to(ts[1].of));return list.length
  })
  if(args.length<2)bad(name+'() attend un document et une destination.',l)
  const usb=to.k==='name'&&to.v==='Serial'
  if(name==='deserializeJson'){
   const source=args[1]
   return {t:jsonType('DeserializationError'),g:function*(fr){
    const doc=unbox(args[0].g?yield* args[0].g(fr):args[0].f(fr)),rest=[];let from=unbox(source.g?yield* source.g(fr):source.f(fr)),size
    for(const a of args.slice(2)){const v=a.g?yield* a.g(fr):a.f(fr);if(typeof v==='number')size=v;else rest.push(v)}
    const opts=Object.assign({},...rest)
    let r
    if(from?.net)r=yield* jsonStream(vm,from,opts)
    else{if(from instanceof JsonRef)from=from.to(T.string);const text=Array.isArray(from)?netStr(size!=null?from.slice(0,size):from):String(from??'').slice(0,size);r=jsonRead(text,opts)}
    doc.set(r.value);return jsonFail(r.code)
   }}
  }
  const pretty=name.endsWith('Pretty'),host=ts[1].k==='string'&&!ts[1].lit?place(to,sc):null
  return {t:T.int,g:function*(fr){
   const doc=unbox(args[0].g?yield* args[0].g(fr):args[0].f(fr)),text=jsonText(doc.value,pretty),bytes=utf8(text)
   if(usb){vm.call('Serial.print',[text]);return bytes.length}
   if(host){(host.g?yield* host.g(fr):host.f(fr)).set(text);return bytes.length}
   const out=unbox(args[1].g?yield* args[1].g(fr):args[1].f(fr))
   if(out?.net){yield* netMethod(vm,out,'print',[text]);return bytes.length}
   if(Array.isArray(out)){
    const max=args[2]?args[2].g?yield* args[2].g(fr):args[2].f(fr):out.length,size=Math.min(max,out.length)
    for(let k=0;k<size;k++)out[k]=k<bytes.length?bytes[k]:0
    return Math.min(bytes.length,size)
   }
   bad(name+'() écrit dans un String, un tableau de caractères ou une liaison ouverte.',l)
  }}
 }
 const isDate=t=>(t.k==='ptr'?t.of:t).name==='tm'
 // Fonctions de la carte et des bibliothèques.
 function native(name,n,sc){
  const l=n.l,raw=n.args
  if(typeof timeTypes!=='undefined'&&Object.hasOwn(timeTypes,name))return timed(name,n,sc)
  if(hasJson&&jsonGlobals.has(name))return jsonCalled(name,n,sc)
  if(typeof netCall==='function'){
   if(/^esp_now_(?:recv|send)_cb_t$/.test(name))return E(raw[0],sc)
   if(netGlobal(name))return netCalled(null,name,'',n,sc)
   if(name==='IPAddress')return construct({k:'string',ip:true},raw,sc,l)
   if(netClasses.has(name)||netAlias[name])return construct({k:'net',cls:netAlias[name]||name},raw,sc,l)
   if(name==='UriBraces')return E(raw[0],sc)
  }
  if(name==='bitSet'||name==='bitClear'||name==='bitWrite'||name==='bitToggle'){
   const p=place(raw[0],sc),k=E(raw[1],sc),v=raw[2]?E(raw[2],sc):constant(name==='bitSet'?1:0,T.int)
   return make(T.void,[p,k,v],(ref,i,b)=>{const old=ref.get(),on=Math.floor(old/2**i)&1,want=name==='bitToggle'?!on:!!b;ref.set(wrap(old+(want&&!on?2**i:!want&&on?-(2**i):0),p.t.k==='int'?p.t:T.ulong))})
  }
  if(name==='swap'){const a=place(raw[0],sc),b=place(raw[1],sc);return make(T.void,[a,b],(x,y)=>{const v=x.get();x.set(y.get());y.set(v)})}
  if(name==='String'&&raw.length===1){const e=E(raw[0],sc);if(e.t.k==='json')return make(T.string,[e],v=>unbox(v).to(T.string))}
  if(name==='JSON_OBJECT_SIZE'||name==='JSON_ARRAY_SIZE')return make(T.int,raw.map(a=>E(a,sc)),n=>n*16)
  const args=raw.map(a=>plain(a,sc)),ts=args.map(a=>a.t)
  if(name==='String'){
   if(!args.length)return constant('',T.string)
   // String(255, HEX) écrit « ff », alors que Serial.print(255, HEX) écrit « FF ».
   return make(T.string,args,(v,base)=>ts[0].k==='int'&&base!=null&&base!==10?cppFormat(v,ts[0],base).toLowerCase():ts[0].k==='float'?cppFormat(v,ts[0],base).padStart((base??2)+2):cppFormat(v,ts[0],base))
  }
  if(name==='sprintf'||name==='snprintf'){
   const skip=name==='sprintf'?1:2
   return make(T.int,args,(buf,...v)=>{const size=skip===2?v.shift():buf.length,s=cppPrintf(cppText(v[0]),packed(args.slice(skip+1),v.slice(1)));if(!Array.isArray(buf))bad(name+'() écrit dans un tableau de caractères : char texte[20];',l);if(s.length>=buf.length&&skip===1)bad('Le texte ('+s.length+' caractères) dépasse le tableau de '+buf.length+' cases.',l);fill(buf,s,size);return s.length})
  }
  // strncpy ne met pas de fin si le texte est trop long : les anciens caractères restent.
  if(name==='strncpy')return make(T.dyn,args,(buf,s,n)=>{s=cppText(s);if(n>buf.length)bad('strncpy() dépasse le tableau de '+buf.length+' cases.',l);for(let k=0;k<n;k++)buf[k]=k<s.length?s.charCodeAt(k):0;return buf})
  if(['strcpy','strcat','strlcpy','itoa','ltoa','utoa','dtostrf'].includes(name))return make(T.dyn,args,(...v)=>{
   if(name==='dtostrf')return fill(v[3],cppFormat(+v[0],T.float,v[2]).padStart(v[1]))
   if(name.endsWith('toa'))return fill(v[1],cppFormat(v[0],T.int,v[2]).toLowerCase())
   if(!Array.isArray(v[0]))bad(name+'() écrit dans un tableau de caractères.',l)
   const s=name==='strcat'?cppText(v[0])+cppText(v[1]):cppText(v[1])
   if(s.length>=v[0].length&&name!=='strlcpy')bad('Le texte dépasse le tableau de '+v[0].length+' cases.',l)
   return fill(v[0],s,v[0].length)
  })
  // strtok() découpe le texte sur place : chaque séparateur trouvé devient un zéro.
  if(name==='strtok'||name==='strtok_r'){
   const save=name==='strtok_r'?args[2]:null,cut=(a,marks,hold)=>{
    let s=a||(hold?hold.get():vm.token);const keep=v=>{if(hold)hold.set(v);else vm.token=v}
    if(!s)return 0
    if(!Array.isArray(s))s=[...Array.from(cppText(s),c=>c.charCodeAt(0)),0]
    const stop=cppText(marks);let k=0;const end=j=>j>=s.length||s[j]===0,mark=j=>stop.includes(String.fromCharCode(s[j]))
    while(!end(k)&&mark(k))k++
    if(end(k)){keep(0);return 0}
    let e=k;while(!end(e)&&!mark(e))e++
    if(end(e))keep(0);else{s[e]=0;keep(cppMove(s,e+1))}
    return cppMove(s,k)
   }
   return make(T.chars,save?[args[0],args[1],save]:[args[0],args[1]],cut)
  }
  if(name==='free')return make(T.void,args,()=>0)
  // assert(faux) arrête le programme, comme sur la carte, et donne la ligne.
  if(name==='assert'&&!tree.funcs.has('assert'))return make(T.void,args,v=>{if(!v)bad('assert() : la condition est fausse. Une vraie carte redémarre ici.',l)})
  if(name==='memset')return make(T.void,args,(a,v,size)=>{for(let k=0;k<a.length;k++)a[k]=typeof a[k]==='number'?wrap(v,T.char):a[k]})
  // Une structure reçue par radio se recopie champ par champ.
  if(name==='memcpy')return make(T.void,args,(a,b,count)=>{const ta=args[0].t.of,tb=args[1].t.of;if(narrow(ta)&&Array.isArray(a)&&tb&&!narrow(tb)&&(b?.get||isObj(b)||Array.isArray(b)&&b.length))b=toBytes(b.get&&!b.$?b.get():b,Array.isArray(b)?{k:'arr',of:tb}:tb).slice(0,count);if(a?.set&&!Array.isArray(a)){a.set(isBytes(b)&&scalar(ta)?fromBytes(b,ta):b?.get?b.get():b);return}if(isObj(a)&&isBytes(b)){Object.assign(a,fromBytes(b,{k:'obj',name:a.$}));return}if(isObj(a)){if(!isObj(b)||a.$!==b.$)bad('memcpy() recopie entre deux structures du même type.',l);Object.assign(a,clone(b));return}for(let k=0;k<Math.min(a.length,b.length);k++)a[k]=b[k]})
  if(name==='vTaskDelay')return make(T.void,args,ms=>vm.call('delay',[ms]))
  if(name==='portTICK_PERIOD_MS')return constant(1,T.int)
  const zbRole=/^ZIGBEE_DEFAULT_(COORDINATOR|ROUTER|ED)_CONFIG$/.exec(name)
  if(zbRole)return make({k:'obj',name:'esp_zb_cfg_t'},[],()=>zbConfigNew(['COORDINATOR','ROUTER','ED'].indexOf(zbRole[1])))
  if(name==='ESP.restart')return {t:T.void,f:()=>{vm.restart='ESP.restart()';vm.wake+=1}}
  if(typeof sleepNames!=='undefined'){
   if(sleepMissing.test(name))bad(name+'() n’est pas imitée. Le studio connaît le réveil par la minuterie, par une broche et par la liaison série.',l)
   if(Object.hasOwn(sleepNames,name)){
    const [kind,run,stop]=sleepNames[name],t=kind==='u64'?{k:'int',bits:64,un:1}:kind==='i64'?{k:'int',bits:64}:kind?.k?kind:T[kind]
    if(!stop)return make(t,args,(...v)=>run(vm,...v))
    return {t,g:function*(fr){
     const v=[];for(const a of args)v.push(a.g?yield* a.g(fr):a.f(fr))
     const r=run(vm,...v);yield
     while(vm.sleep||vm.restart)yield
     return r
    }}
   }
  }
  if(name==='ESP.getFreeHeap')return constant(290000,T.ulong)
  // Une valeur entière, une structure ou un tableau, octet par octet, comme dans la vraie mémoire.
  if(name==='EEPROM.put'||name==='EEPROM.get'){
   if(raw.length!==2)bad(name+'() attend une adresse et une variable.',l)
   const at=E(raw[0],sc),to=name==='EEPROM.get'?place(raw[1],sc):E(raw[1],sc),t=to.t
   if(t.k==='string'||t.k==='ptr'||t.k==='dyn')bad(name+'() range une valeur de taille fixe : un nombre, un tableau ou une structure. Pour un texte, utilise char texte[20].',l)
   if(name==='EEPROM.put')return make(T.void,[at,to],(a,v)=>{toBytes(v?.get&&!v.$?v.get():v,t).forEach((b,k)=>vm.call('EEPROM.write',[a+k,b]))})
   return make(T.void,[at,to],(a,ref)=>{
    const v=fromBytes(Array.from({length:size(t)},(_,k)=>vm.call('EEPROM.read',[a+k])),t),old=ref.get()
    if(t.k==='arr')v.forEach((x,k)=>{old[k]=x});else if(t.k==='obj')Object.assign(old,v);else ref.set(v)
   })
  }
  if(['noInterrupts','interrupts','cli','sei','portENTER_CRITICAL','portEXIT_CRITICAL','portENTER_CRITICAL_ISR','portEXIT_CRITICAL_ISR','portYIELD_FROM_ISR'].includes(name))return make(T.void,args,()=>0)
  if(cppMath[name]){
   if(!args.length&&name!=='yield')bad(name+'() attend une valeur.',l)
   const [f,t]=name==='round'&&intBits===32?[cppMath.round[0],'float']:cppMath[name],need={constrain:3,min:2,max:2,map:5,pow:2}[name]
   if(need&&args.length!==need)bad(name+'() attend '+need+' valeurs.',l)
   const rt=t==='same'?ts.reduce((a,b)=>joint(a,b.k==='int'||b.k==='float'?b:T.dyn),ts[0].k==='int'||ts[0].k==='float'?ts[0]:T.dyn):T[t]
   return make(rt,args,t==='same'&&rt.k!=='int'||rt.k==='float'?f:(...v)=>typeof (v=f(...v))==='number'&&rt.k==='int'?wrap(v,rt):v)
  }
  // print() d'un écran : les nombres à virgule gardent deux chiffres, un caractère reste un caractère.
  const at=/\.(?:print|println)$/.test(name)?0:raw[1]?.k==='str'&&/^(?:print|println)$/.test(raw[1].v)?2:-1
  const numbers=cppNumbersOnly.test(name)
  if(raw[1]?.k==='str'&&raw[1].v==='printf')return make(T.dyn,args,(h,op,f,...v)=>vm.call(name,[h,'print',cppPrintf(cppText(f),packed(args.slice(3),v))]))
  const kids=args,t=T[cppReturns[name]]||T.dyn
  return make(t,kids,(...v)=>{
   if(at>=0&&v.length>at){const s=printed(v[at],ts[at],v[at+1]);v=[...v.slice(0,at),s]}
   else v=v.map((x,k)=>Array.isArray(x)&&ts[k].k==='arr'&&ts[k].of.ch?cppText(x):ts[k].k==='int'&&ts[k].ch&&!numbers?String.fromCharCode(x&255):x)
   const r=vm.call(name,v)
   return r===true?1:r===false?0:r
  })
 }
 const size=t=>t.k==='arr'?(t.size||0)*size(t.of):t.k==='float'?!t.f32&&intBits===32?8:4:t.k==='int'?t.bool?1:bitsOf(t)/8:t.k==='obj'?sizeOfStruct(t):intBits/8
 // Sur 32 bits, chaque champ commence à un multiple de sa taille : le compilateur laisse des octets vides.
 const align=t=>intBits===16?1:t.k==='arr'?align(t.of):t.k==='obj'?Math.max(1,...tree.structs.get(t.name).fields.map(f=>align(typed(f.type)))):Math.min(8,size(t))
 function sizeOfStruct(t){let at=0;for(const f of tree.structs.get(t.name).fields){const ft=typed(f.type),a=align(ft);at=Math.ceil(at/a)*a+size(ft)}const a=align(t);return Math.ceil(at/a)*a}
 // Mémoire d'une valeur, octet par octet, le plus faible d'abord, comme sur la carte.
 const narrow=t=>t?.k==='int'&&bitsOf(t)===8,scalar=t=>t?.k==='int'||t?.k==='float'
 function toBytes(v,t){
  if(t.k==='arr')return Array.isArray(v)?v.flatMap(x=>toBytes(x,t.of)):[]
  if(t.k==='obj'){
   const out=new Array(size(t)).fill(0);let at=0
   for(const f of tree.structs.get(t.name).fields){const ft=typed(f.type),a=align(ft);at=Math.ceil(at/a)*a;toBytes(v[f.name],ft).forEach((b,k)=>{out[at+k]=b});at+=size(ft)}
   return out
  }
  if(!scalar(t))return new Array(size(t)).fill(0)
  const d=new DataView(new ArrayBuffer(8)),n=size(t)
  if(t.k==='int')d.setBigInt64(0,BigInt.asIntN(64,BigInt(Math.trunc(Number(v)||0))),true);else if(n===4)d.setFloat32(0,v,true);else d.setFloat64(0,v,true)
  return [...new Uint8Array(d.buffer,0,n)]
 }
 function fromBytes(bytes,t,at=0){
  if(t.k==='arr')return Array.from({length:t.size||0},(_,k)=>fromBytes(bytes,t.of,at+k*size(t.of)))
  if(t.k==='obj'){
   const o=blank(t);let p=at
   for(const f of tree.structs.get(t.name).fields){const ft=typed(f.type),a=align(ft);p=at+Math.ceil((p-at)/a)*a;if(ft.k!=='string')o[f.name]=fromBytes(bytes,ft,p);p+=size(ft)}
   return o
  }
  const d=new DataView(new ArrayBuffer(8)),n=size(t);for(let k=0;k<n;k++)d.setUint8(k,bytes[at+k]||0)
  return t.k==='float'?n===4?d.getFloat32(0,true):d.getFloat64(0,true):t.k==='int'?wrap(Number(d.getBigUint64(0,true)),t):0
 }
 const isBytes=v=>Array.isArray(v)&&typeof v[0]==='number'
 // (uint8_t*)&valeur, donné à une bibliothèque : les octets de la valeur, selon son type.
 function memory(e,plainly){
  const t=e.t
  if(t.k==='arr'&&!narrow(t.of)&&!plainly)return make({k:'ptr',of:T.char},[e],v=>toBytes(v,t))
  if(t.k!=='ptr'||!t.of||!scalar(t.of)&&(plainly||t.of.k!=='obj'&&t.of.k!=='arr'))return e
  return make({k:'ptr',of:T.char},[e],v=>v?.arr&&narrow(t.of)?cppMove(v,0):v?.get&&!v.$?toBytes(v.get(),t.of):Array.isArray(v)?narrow(t.of)?v:toBytes(v,t.of.k==='arr'?t.of:{k:'arr',of:t.of}):isObj(v)&&t.of.k==='obj'?toBytes(v,t.of):v)
 }
 // Expression → fonction prête à être rappelée.
 function E(n,sc){
  switch(n.k){
   case 'num':return constant(n.type.f32?Math.fround(n.v):n.v,n.type.k==='int'&&n.type.lit&&!n.type.bits&&intBits===16&&n.v>32767?T.long:n.type)
   case 'str':return constant(n.v,{k:'string',lit:true})
   case 'this':return {t:{k:'ptr',of:{k:'obj',name:sc.cls.name}},f:fr=>fr[0]}
   case 'name':{
    if(n.lambda)return closure(n,sc)
    if(n.v==='this')return E({k:'this'},sc)
    const sym=find(sc,n.v)
    if(sym?.v!==undefined)return constant(sym.v,sym.t)
    if(sym){const f=read(sym);return {t:sym.t,f}}
    if(sc.cls&&fieldOf(sc.cls,n.v)){const p=place(n,sc);return make(p.t,[p],r=>r.get())}
    if(tree.funcs.has(n.v))return constant(n.v,T.dyn)
    if(n.v==='true'||n.v==='false')return constant(+(n.v==='true'),T.bool)
    if(/^B[01]{1,8}$/.test(n.v))return constant(parseInt(n.v.slice(1),2),T.int)
    if(n.v in vars&&!shown.has(n.v)){const v=vars[n.v];return {t:typeof v==='number'?Object.hasOwn(cppConstants,n.v)&&!Number.isInteger(v)?T.float:v>2147483647?T.ulong:T.int:T.dyn,f:()=>vars[n.v]}}
    if(n.v==='IN6ADDR_ANY'||n.v==='INADDR_NONE')return constant(n.v==='INADDR_NONE'?'0.0.0.0':'::',{k:'string',ip:true})
    if(n.v==='Serial'||isSerial(n.v))return serialValue(n.v)
    if(isAir(n.v))return airValue(n.v)
    if(isBus(n.v))return busValue(n.v)
    bad(/^P[A-K]\d{1,2}$/.test(n.v)?'La broche '+n.v+' n’est pas sur les connecteurs de cette carte.':'Déclare la variable '+n.v+' avant son utilisation.',n.l)
   }
   case 'index':case 'member':{const p=place(n,sc);return make(p.t,[p],r=>r.get())}
   case 'call':return call(n,sc)
   case 'new':{const o=construct(n.type,n.args,sc,n.l);return n.value?o:{...o,t:{k:'ptr',of:n.type}}}
   case 'cast':{const e=E(n.a,sc),t=n.type;return t.k==='string'&&!t.lit?make(t,[e],v=>cppFormat(v,e.t)):t.k==='void'?e:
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
    const e=E(n.a,sc)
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
    const p=place(n.a,sc),t=p.t
     const moves=t.k==='ptr'||t.k==='arr'||t.k==='string'&&t.lit,next=v=>moves?cppMove(v,n.by):t.k==='int'?wrap(v+n.by,t):v+n.by
    if(p.sym?.fixed)bad(n.a.v+' est une constante : sa valeur ne peut pas changer.',n.l)
    if(p.sym&&!p.sym.ref&&!p.sym.global&&!p.sym.box){const s=p.sym,k=s.slot;return {t,f:fr=>{const old=fr[k],v=next(old);fr[k]=v;if(s.show)vars[s.name]=v;return n.post?old:v}}}
    return make(t,[p],r=>{const old=r.get(),v=next(old);r.set(v);return n.post?old:v})
   }
   case 'assign':{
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
 const fixedValue=(n,sc)=>n.k==='num'||n.k==='name'&&find(sc,n.v)?.v!==undefined||n.k==='bin'&&fixedValue(n.a,sc)&&fixedValue(n.b,sc)||(n.k==='cast'||n.k==='unary'&&'-~+'.includes(n.op))&&fixedValue(n.a,sc)
 // Boucle qui attend sans delay() : après 200 tours sans pause, chaque tour coûte 10 µs de temps simulé.
 let spins=0,spinAt=-1
 const turn=()=>{if(vm.wake!==spinAt){spinAt=vm.wake;spins=0}if(++spins>200){vm.wake=Math.max(vm.wake,vm.now)+.01;spinAt=vm.wake}}
 // Instruction → générateur. Un « yield » par instruction : c'est là que le temps et les entrées avancent.
 function S(n,sc){
  const l=n.l
  switch(n.k){
   case 'empty':return function*(){}
   case 'block':{
    const inner=n.flat?sc:scope(sc),items=n.items.map(x=>S(x,inner))
    if(items.length===1)return items[0]
    return function*(fr){for(const it of items){if(it.simple){vm.line=it.line;it.simple(fr);yield;continue}const r=yield* it(fr);if(r)return r}}
   }
   case 'expr':{const e=E(n.a,sc);if(e.g)return function*(fr){vm.line=l;yield* e.g(fr);yield};const s=function*(fr){vm.line=l;e.f(fr);yield};s.simple=e.f;s.line=l;return s}
   case 'decl':{
    const list=n.vars.map(v=>{
     let t=typed(v.type,sc)
     if(t.k==='arr'&&!t.list&&t.size==null&&!v.init)bad('Donne une taille au tableau '+v.name+'.',v.l)
     const e=v.args?construct(t,v.args,sc,v.l):v.init?v.ref?place(v.init,sc):initial(v.init,t,sc):t.k==='obj'?construct(t,[],sc,v.l):null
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
   case 'if':{const own=n.a.k==='given'?scope(sc):sc,a=asked(n.a,own),yes=S(n.yes,scope(own)),no=n.no&&S(n.no,scope(own));return function*(fr){vm.line=l;const v=a.g?yield* a.g(fr):a.f(fr);yield;return v?yield* yes(fr):no?yield* no(fr):undefined}}
   case 'while':case 'do':case 'for':{
    const inner=scope(sc),init=n.init&&S(n.init,inner),a=n.a&&asked(n.a,inner),inc=n.inc&&E(n.inc,inner),body=S(n.body,scope(inner))
    return function*(fr){
     if(init)yield* init(fr)
     for(let first=n.k==='do';;first=false){
      if(!first&&a){vm.line=l;if(!(a.g?yield* a.g(fr):a.f(fr))){yield;return}}
      turn();yield
      const r=yield* body(fr)
      if(r===cppBreak)return
      if(r&&r!==cppContinue)return r
      if(inc){vm.line=l;if(inc.g)yield* inc.g(fr);else inc.f(fr)}
     }
    }
   }
   case 'each':{
    const inner=scope(sc),src=E(n.src,sc),el=src.t.k==='json'?jsonType(src.t.cls==='JsonObject'?'JsonPair':'JsonVariant'):src.t.k==='arr'?src.t.of:src.t.k==='string'?T.char:T.dyn,t=n.v.type.k==='auto'?el:typed(n.v.type),sym=declare(inner,n.v,t),body=S(n.body,scope(inner))
    return function*(fr){
     const arr=src.g?yield* src.g(fr):src.f(fr),list=src.t.k==='json'?jsonItems(arr):typeof arr==='string'?[...arr].map(c=>c.charCodeAt(0)):arr
     for(let k=0;k<list.length;k++){
      vm.line=l;fr[sym.slot]=n.v.ref?{get:()=>list[k],set:v=>list[k]=v}:convert(list[k],t);turn();yield
      const r=yield* body(fr);if(r===cppBreak)return;if(r&&r!==cppContinue)return r
     }
    }
   }
   case 'switch':{
    const inner=scope(sc),a=E(n.a,sc),items=n.items.map(x=>x.k==='case'?{mark:x.a?E(x.a,sc):null}:{run:S(x,inner)}),other=items.findIndex(x=>x.mark===null)
    return function*(fr){
     vm.line=l;const v=a.g?yield* a.g(fr):a.f(fr);yield
     let k=items.findIndex(x=>x.mark&&sync(x.mark,fr)===v);if(k<0)k=other;if(k<0)return
     for(;k<items.length;k++)if(items[k].run){const r=yield* items[k].run(fr);if(r===cppBreak)return;if(r)return r}
    }
   }
   case 'break':return function*(){vm.line=l;yield;return cppBreak}
   case 'continue':return function*(){vm.line=l;yield;return cppContinue}
   case 'return':{const e=n.a&&(n.a.k==='list'?null:E(n.a,sc));if(n.a?.k==='list')bad('Range d’abord ces valeurs dans une variable, puis retourne-la.',l);return function*(fr){vm.line=l;const v=e?e.g?yield* e.g(fr):e.f(fr):undefined;yield;return {k:'return',v}}}
  }
  bad('Instruction non reconnue.',l)
 }
 // Variables globales d'abord, puis préparation de toutes les fonctions : une erreur se voit avant de démarrer.
 const top=scope(null)
 for(const g of tree.globals){
  for(const v of g.vars)if(v.name in vars&&!globals.has(v.name))delete vars[v.name]
  const run=S(g,top)([]);while(!run.next().done);
 }
 for(const r of [...rtcVars])if(r.sym.global)rtcLoad(r.sym)
 const setup=ready(tree.funcs.get('setup')),loop=ready(tree.funcs.get('loop'))
 for(const fn of tree.funcs.values())if(fn.body&&!fn.caps)ready(fn)
 for(const s of tree.structs.values())for(const m of [...s.methods.values(),...s.ctors])if(m.body)ready(m,s)
 function* program(){
  yield* invoke(setup,[])
  // Un tour de loop() dure au moins 1 ms, comptée depuis sa dernière instruction : un delay() final suffit.
  while(true){yield* invoke(loop,[]);vm.wake=Math.max(vm.wake,last+1);spins=0;yield}
 }
 let last=vm.now,stepAt=vm.now
 const flow=program()
 return ()=>{last=stepAt;stepAt=vm.now;try{flow.next()}catch(e){if(e instanceof Error)e.line??=vm.line;depth=0;throw e}}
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
 try{cppParse(executable());return null}
 catch(e){return e.line?{line:e.line,text:cppOrigin(e)+' · '+e.message}:null}
}
