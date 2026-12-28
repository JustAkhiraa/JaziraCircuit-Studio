// Mots du C++ : découpage du texte, avance mot à mot, erreurs, et noms connus.
// Une partie du lecteur C++, assemblé par cppParse (cpp.js). « cx » réunit ce que les parties partagent ; cx.i est le mot en cours.
function cppReadWords(cx){
 const {source,lenient}=cx
 const kitNow=kitOf(source)
 const clean=(kitNow?kitWords(source,kitNow):source).replace(/\bfs\s*::\s*(FS|File)\b/g,(m,k)=>(k==='FS'?'JzFS':k).padEnd(m.length)).replace(/\bstd\s*::\s*string\b/g,m=>'String'.padEnd(m.length)).replace(/\bBLECharacteristicCallbacks\s*::\s*Status(?=\s+\w)/g,m=>'Status'.padEnd(m.length)).replace(/\b(?:IRAM_ATTR|ARDUINO_ISR_ATTR|ICACHE_RAM_ATTR|DRAM_ATTR|RTC_IRAM_ATTR|RTC_RODATA_ATTR|PROGMEM|override|noexcept)\b/g,m=>' '.repeat(m.length))
  .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>m[0]==='/'?m.replace(/[^\n]/g,' '):m)
 const re=/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|[A-Za-z_]\w*|0[xX][\da-fA-F]+[uUlL]*|0[bB][01]+[uUlL]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[uUlLfF]*|<<=|>>=|\.\.\.|->|::|\+\+|--|<<|>>|[-+*/%&|^=!<>]=|&&|\|\||\S/g
 let m,row=1,at=0;cx.tokens=[];cx.rows=[];cx.starts=[];cx.ends=[]
 while((m=re.exec(clean))){
  for(;at<m.index;at++)if(clean.charCodeAt(at)===10)row++
  cx.tokens.push(m[0]);cx.rows.push(row);cx.starts.push(m.index);cx.ends.push(m.index+m[0].length)
 }
 if(!lenient)bleOld(source)
 cx.i=0
 const structs=new Map(['esp_now_peer_info_t','esp_now_peer_info'].map(name=>[name,cppPeer(name)]).concat([['TS_Point',tftPoint()],['MIFARE_Key',rfidKey()],['MFRC522_Uid',rfidUid()]],Object.keys(timeStructs).map(name=>[name,timeStruct(name)]),Object.keys(panelStructs).map(name=>[name,panelStruct(name)]),/\bBLE/.test(source)?bleParents.map(name=>[name,{name,fields:[],methods:new Map(),ctors:[]}]):[],/\besp_zb_cfg_t\b|\bZIGBEE_DEFAULT_\w+_CONFIG\b/.test(source)?zbConfigs():[],/\bot\w*LinkMode/.test(source)?thConfigs():[],/\besp_pm_config/.test(source)?pmConfigs():[])),enums=new Map(),types=new Map(/\bonStatus\s*\(/.test(source)&&!/\benum\s+(?:class\s+)?Status\b/.test(source)?[['Status',{k:'int',bits:0,un:0}]]:[]),funcs=new Map(),globals=[],lambdas=[]
 if(kitNow){for(const [n,make] of kitNow.structs)structs.set(n,make())}
 const peek=(k=0)=>cx.tokens[cx.i+k],line=()=>cx.rows[cx.i]??cx.rows.at(-1)??1
 const fail=(text,l=line())=>{throw Object.assign(Error(text),{line:l})}
 function take(want){
  const t=cx.tokens[cx.i]
  if(want&&t!==want){
   if(want===';')fail('Ajoute un point-virgule en fin de ligne.',cx.rows[cx.i-1]||line())
   if(want==='}'&&t===undefined)fail('Il manque une accolade } à la fin.')
   fail('Vérifie « '+(t||'fin')+' ». Il manque '+want+'.')
  }
  if(t===undefined)fail('Le programme s’arrête trop tôt. Vérifie les accolades et les parenthèses.')
  cx.i++;return t
 }
 const eat=t=>peek()===t&&(cx.i++,true)
 // Place de chaque instruction et de chaque valeur dans le texte d'origine.
 const placed=(from,n)=>{if(n&&cx.i>from){n.from=cx.starts[from];n.to=cx.ends[cx.i-1]}return n}
 const isName=t=>/^[A-Za-z_][\w‹›·]*$/.test(t||'')
 if(kitNow){for(const [n,cls] of kitNow.names)types.set(n,{k:'net',cls});for(const [n,t] of kitNow.types)types.set(n,t)}
 // Classe d'une bibliothèque du registre (kit-lib.js), d'après le nom écrit.
 const kitClass=t=>{const cls=types.get(t)?.k==='net'&&types.get(t).cls;return cls&&Object.hasOwn(kit,cls)?cls:null}
 const isTypeWord=t=>cppWords.has(t)||structs.has(t)||enums.has(t)||types.has(t)
 // Espaces de noms : leur contenu rejoint le programme, « capteur::lire() » devient « lire() ».
 for(let k=0;k<cx.tokens.length;k++)if(cx.tokens[k]==='namespace'&&isName(cx.tokens[k+1])&&cx.tokens[k+2]==='{'&&cx.tokens[k-1]!=='using'){
  const name=cx.tokens[k+1];for(let j=cx.tokens.length-2;j>=0;j--)if(cx.tokens[j]===name&&cx.tokens[j+1]==='::')for(const a of [cx.tokens,cx.rows,cx.starts,cx.ends])a.splice(j,2)
 }
 function skipBraces(){let deep=0;do{const t=take();deep+=t==='{'?1:t==='}'?-1:0}while(deep)}
 const lined=words=>[words,words.map(()=>line()),words.map(()=>cx.starts[cx.i]??0),words.map(()=>cx.ends[cx.i]??0)]
 function text(raw){
  return raw.slice(1,-1).replace(/\\(x[\da-fA-F]{1,2}|[0-7]{1,3}|.)/g,(_,c)=>c[0]==='x'?String.fromCharCode(parseInt(c.slice(1),16)):/^[0-7]/.test(c)?String.fromCharCode(parseInt(c,8)):({n:'\n',t:'\t',r:'\r',b:'\b',f:'\f',a:'\x07',v:'\v',e:'\x1b'})[c]??c)
 }
 Object.assign(cx,{peek,take,fail,lined,types,structs,skipBraces,eat,line,isTypeWord,isName,kitClass,kitNow,enums,text,lambdas,funcs,placed,globals})
}
