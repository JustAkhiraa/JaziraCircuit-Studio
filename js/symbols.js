// Symboles d'un programme compilé (point 52) : relie une adresse de la puce à une fonction, une ligne et une variable.
// Lit un fichier .elf 32 bits, sa table des symboles et ses informations de mise au point DWARF 2 à 5. Aucun accès à la page.
const elfMachines={83:'AVR',94:'Xtensa',243:'RISC-V',40:'ARM'}
const elfLimit=12e6,dieLimit=400000
const vectorNames=['Démarrage','INT0','INT1','PCINT0','PCINT1','PCINT2','WDT','TIMER2_COMPA','TIMER2_COMPB','TIMER2_OVF','TIMER1_CAPT','TIMER1_COMPA','TIMER1_COMPB','TIMER1_OVF','TIMER0_COMPA','TIMER0_COMPB','TIMER0_OVF','SPI_STC','USART_RX','USART_UDRE','USART_TX','ADC','EE_READY','ANALOG_COMP','TWI','SPM_READY']
const baseName=s=>String(s).split(/[\\/]/).pop()

// Lecteur d'octets : chaque lecture avance, et sortir du fichier lève une erreur claire.
function byteReader(bytes,at=0,end=bytes.length){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const need=n=>{if(n<0||r.at+n>end)throw Error('Fichier de symboles incomplet.');const p=r.at;r.at+=n;return p}
 const r={at,end,
  u8:()=>bytes[need(1)],i8:()=>view.getInt8(need(1)),
  u16:()=>view.getUint16(need(2),true),u24:()=>r.u16()+r.u8()*65536,u32:()=>view.getUint32(need(4),true),
  u64:()=>{const l=r.u32();return l+r.u32()*4294967296},
  uleb(){let v=0,k=1,b;do{b=r.u8();v+=(b&127)*k;k*=128}while(b&128&&k<2**56);return v},
  sleb(){let v=0,k=1,b,n=0;do{b=r.u8();v+=(b&127)*k;k*=128}while(b&128&&++n<7);return b&64?v-k:v},
  text(){let s='',b;while((b=r.u8()))s+=String.fromCharCode(b);return /[\x80-\xff]/.test(s)?utf8Text(s):s},
  take(n){const p=need(n);return bytes.subarray(p,p+n)},
  skip(n){need(n)}
 }
 return r
}

// Nom lisible d'une fonction C++ (décodage partiel : le nom complet, sans les types).
function plainName(raw){
 const v=raw.match(/^__vector_(\d+)$/)
 if(v)return 'Interruption '+(vectorNames[v[1]]||v[1])
 const clean=raw.replace(/\.(?:constprop|part|isra|lto_priv|cold)\.\d+/g,'')
 const m=clean.match(/^_Z(?:L)?(N?)([VKr]*)(.*)$/)
 if(!m)return clean
 let rest=m[3],out=[]
 while(rest){
  const n=rest.match(/^L?(\d+)/)
  if(n){const size=+n[1],from=n[0].length;if(from+size>rest.length)return clean;out.push(rest.slice(from,from+size));rest=rest.slice(from+size)}
  else if(/^C[1-3]/.test(rest)&&out.length){out.push(out.at(-1));rest=rest.slice(2)}
  else if(/^D[0-2]/.test(rest)&&out.length){out.push('~'+out.at(-1));rest=rest.slice(2)}
  else break
  if(!m[1])break
 }
 return out.length?out.join('::'):clean
}

function elfRead(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input)
 if(bytes.length>elfLimit)throw Error('Fichier trop grand (12 Mo au plus).')
 if(bytes.length<52||bytes[0]!==127||bytes[1]!==69||bytes[2]!==76||bytes[3]!==70)throw Error('Ce fichier n’est pas un programme ELF.')
 if(bytes[4]!==1||bytes[5]!==1)throw Error('Seuls les programmes ELF 32 bits petit-boutistes sont lus.')
 const r=byteReader(bytes,16);r.u16()
 const machine=r.u16();r.u32();const entry=r.u32(),ph=r.u32(),sh=r.u32();r.u32();r.u16()
 const phSize=r.u16(),phCount=r.u16(),shSize=r.u16(),shCount=r.u16(),names=r.u16()
 const segments=[],sections=[]
 for(let i=0;i<phCount;i++){r.at=ph+i*phSize;const type=r.u32(),offset=r.u32(),virtual=r.u32(),physical=r.u32(),size=r.u32();if(type===1)segments.push({offset,virtual,physical,size})}
 for(let i=0;i<shCount;i++){r.at=sh+i*shSize;const name=r.u32(),type=r.u32(),flags=r.u32(),address=r.u32(),offset=r.u32(),size=r.u32(),link=r.u32();sections.push({name,type,flags,address,offset,size,link})}
 const table=sections[names]
 if(table)for(const s of sections){const t=byteReader(bytes,table.offset+s.name,Math.min(bytes.length,table.offset+table.size));try{s.label=t.text()}catch{s.label=''}}
 const section=label=>{
  const s=sections.find(s=>s.label===label)
  if(!s||s.type===8)return null
  if(s.flags&0x800)throw Error('Informations de mise au point compressées : recompile avec -gz=none.')
  if(s.offset+s.size>bytes.length)throw Error('Fichier de symboles incomplet.')
  return bytes.subarray(s.offset,s.offset+s.size)
 }
 const elf={machine,machineName:elfMachines[machine]||'inconnu ('+machine+')',entry,segments,functions:[],objects:[],bytes}
 const sym=sections.find(s=>s.type===2)
 if(sym){
  const strings=sections[sym.link],t=byteReader(bytes,sym.offset,Math.min(bytes.length,sym.offset+sym.size))
  for(let n=Math.min(200000,Math.floor(sym.size/16));n--;){
   const name=t.u32(),value=t.u32(),size=t.u32(),info=t.u8();t.u8();const at=t.u16()
   if(!name||!at||at>=0xff00||!strings)continue
   const kind=info&15,where=sections[at]
   if(kind>2||!where)continue
   let raw='';try{raw=byteReader(bytes,strings.offset+name,Math.min(bytes.length,strings.offset+strings.size)).text()}catch{continue}
   if(where.flags&4&&(kind===2||kind===0&&/^[A-Za-z_]\w*$/.test(raw)))elf.functions.push({raw,name:plainName(raw),from:value,to:value+size,exact:kind===2})
   else if(kind===1&&where.flags&2)elf.objects.push({raw,name:plainName(raw),address:value,size})
  }
 }
 // Une étiquette sans taille (code en assembleur) va jusqu'au symbole suivant.
 elf.functions.sort((a,b)=>a.from-b.from||b.to-a.to||b.exact-a.exact)
 const seen=new Map();elf.functions=elf.functions.filter(f=>{const old=seen.get(f.from);if(!old){seen.set(f.from,f);return true}if(f.raw==='__bad_interrupt')old.name='Interruption non prévue';return false})
 elf.functions.forEach((f,i)=>{if(f.to===f.from)f.to=elf.functions[i+1]?.from??f.from+2})
 elf.files=new Map();elf.lines=[];elf.variables=[];elf.inlined=[];elf.warnings=[]
 try{const d=section('.debug_line');if(d)elf.lines=dwarfLines(d,section('.debug_line_str'),section('.debug_str'),elf.files)}catch(e){elf.warnings.push('Lignes : '+e.message)}
 try{const d=section('.debug_info'),a=section('.debug_abbrev');if(d&&a)Object.assign(elf,dwarfInfo(d,a,section('.debug_str'),section('.debug_line_str'),section('.debug_ranges'),elf))}catch(e){elf.warnings.push('Variables : '+e.message)}
 return elf
}

// Table des lignes : [{address,file,line,stmt,end}] triée par adresse.
// « tables » reçoit les noms de fichiers de chaque unité, rangés par position.
function dwarfLines(data,lineStr,str,tables=new Map()){
 const rows=[],top=byteReader(data)
 const pooled=(pool,at)=>pool?byteReader(pool,at).text():''
 while(top.at+4<data.length&&rows.length<500000){
  const start=top.at,size=top.u32(),end=top.at+size
  if(size>=0xfffffff0||end>data.length)throw Error('format 64 bits ou table coupée.')
  const r=byteReader(data,top.at,end);top.at=end
  const version=r.u16()
  if(version<2||version>5)continue
  if(version===5)r.skip(2)
  const program=r.u32()+r.at,step=r.u8()
  if(version>=4)r.u8()
  const statement=r.u8(),base=r.i8(),range=r.u8(),opcodes=r.u8(),lengths=[0]
  if(!range)continue
  for(let i=1;i<opcodes;i++)lengths.push(r.u8())
  const files=[]
  if(version<5){
   while(r.text());
   files.push('')
   for(let n;(n=r.text());){files.push(n);r.uleb();r.uleb();r.uleb()}
  }else for(const list of [[],files]){
   const formats=Array.from({length:r.u8()},()=>[r.uleb(),r.uleb()])
   for(let n=r.uleb();n--;){
    let name=''
    for(const [kind,form] of formats){
     const v=form===8?r.text():form===0x1f?pooled(lineStr,r.u32()):form===0x0e?pooled(str,r.u32()):form===0x0b?r.u8():form===0x05?r.u16():form===0x0f?r.uleb():form===0x1e?(r.skip(16),''):form===0x06?r.u32():form===0x09?(r.skip(r.uleb()),''):null
     if(v===null)throw Error('table des fichiers inconnue.')
     if(kind===1)name=v
    }
    list.push(name)
   }
  }
  tables.set(start,files.map(baseName));r.at=program
  let address=0,file=1,line=1,stmt=!!statement
  const reset=()=>{address=0;file=1;line=1;stmt=!!statement}
  const emit=done=>rows.push({address,file:baseName(files[file]||''),line,stmt,end:!!done})
  while(r.at<end){
   const op=r.u8()
   if(op>=opcodes){const n=op-opcodes;address+=Math.floor(n/range)*step;line+=base+n%range;emit();continue}
   if(op===0){
    const n=r.uleb(),next=r.at+n
    if(!n)continue
    const sub=r.u8()
    if(sub===1){emit(true);reset()}
    else if(sub===2)address=n===5?r.u32():n===3?r.u16():r.u32()
    else if(sub===3){files.push(r.text())}
    r.at=next;continue
   }
   if(op===1)emit()
   else if(op===2)address+=r.uleb()*step
   else if(op===3)line+=r.sleb()
   else if(op===4)file=r.uleb()
   else if(op===6)stmt=!stmt
   else if(op===8)address+=Math.floor((255-opcodes)/range)*step
   else if(op===9)address+=r.u16()
   else for(let i=lengths[op];i-->0;)r.uleb()
  }
 }
 return rows.map((x,i)=>[x,i]).sort((a,b)=>a[0].address-b[0].address||b[0].end-a[0].end||a[1]-b[1]).map(x=>x[0])
}

// Fonctions, fonctions intégrées et variables globales, avec leurs types.
function dwarfInfo(info,abbrev,str,lineStr,ranges,elf){
 const top=byteReader(info),dies=new Map(),tables=new Map()
 const pooled=(pool,at)=>{try{return pool?byteReader(pool,at).text():''}catch{return ''}}
 const table=at=>{
  if(tables.has(at))return tables.get(at)
  const r=byteReader(abbrev,at),t=new Map();tables.set(at,t)
  for(let code;r.at<abbrev.length&&(code=r.uleb());){
   const tag=r.uleb(),children=r.u8(),attrs=[]
   for(;;){const a=r.uleb(),f=r.uleb(),k=f===0x21?r.sleb():0;if(!a&&!f)break;attrs.push([a,f,k])}
   t.set(code,{tag,children,attrs})
  }
  return t
 }
 const keep={3:'name',0x0b:'size',0x11:'low',0x12:'high',0x49:'type',2:'location',0x31:'origin',0x47:'spec',0x55:'ranges',0x2f:'upper',0x37:'count',0x38:'offset',0x3e:'encoding',0x1c:'value',0x3b:'line',0x3a:'file',0x58:'callFile',0x59:'callLine',0x10:'table',0x3c:'declaration'}
 let count=0
 while(top.at+11<info.length){
  const start=top.at,size=top.u32(),end=top.at+size
  if(size>=0xfffffff0||end>info.length)throw Error('format 64 bits ou table coupée.')
  const r=byteReader(info,top.at,end);top.at=end
  const version=r.u16()
  if(version<2||version>5)continue
  if(version===5)r.u8()
  let wide,at
  if(version===5){wide=r.u8();at=r.u32()}else{at=r.u32();wide=r.u8()}
  const kinds=table(at),stack=[]
  let unit=null
  function form(f,k){
   switch(f){
    case 1:return wide===2?r.u16():wide===4?r.u32():r.u64()
    case 3:return r.take(r.u16());case 4:return r.take(r.u32());case 9:case 0x18:return r.take(r.uleb());case 0x0a:return r.take(r.u8())
    case 5:case 0x12:{const v=r.u16();return f===5?v:start+v}
    case 6:return r.u32();case 0x13:return start+r.u32();case 7:return r.u64();case 0x14:return start+r.u64()
    case 8:return r.text();case 0x0b:case 0x0c:return r.u8();case 0x11:return start+r.u8();case 0x15:return start+r.uleb()
    case 0x0d:return r.sleb();case 0x0e:return pooled(str,r.u32());case 0x1f:return pooled(lineStr,r.u32())
    case 0x0f:case 0x1a:case 0x1b:case 0x22:case 0x23:return r.uleb()
    case 0x10:return version===2?wide===2?r.u16():r.u32():r.u32()
    case 0x16:return form(r.uleb(),0);case 0x17:return r.u32();case 0x19:return 1;case 0x1e:return r.take(16);case 0x20:r.skip(8);return null;case 0x21:return k
    case 0x25:case 0x29:return r.u8();case 0x26:case 0x2a:return r.u16();case 0x27:case 0x2b:return r.u24();case 0x28:case 0x2c:return r.u32()
   }
   throw Error('forme DWARF 0x'+f.toString(16)+' inconnue.')
  }
  while(r.at<end){
   const here=r.at,code=r.uleb()
   if(!code){stack.pop();if(!stack.length)break;continue}
   const kind=kinds.get(code)
   if(!kind)throw Error('abréviation DWARF absente.')
   if(++count>dieLimit)throw Error('programme trop grand.')
   const die={at:here,tag:kind.tag,parent:stack.at(-1)||null,unit}
   for(const [a,f,k] of kind.attrs){
    const v=form(f,k),name=keep[a]
    if(name){die[name]=v;if(a===0x12)die.relative=f!==1}
   }
   if(!unit){unit=die;die.unit=die}
   dies.set(here,die)
   if(kind.children){die.children=[];stack.push(die)}
   const up=die.parent
   if(up&&[0x0d,0x21,0x28].includes(die.tag))up.children.push(die)
   if(!stack.length)break
  }
 }
 // Remonte d'une copie à sa déclaration, sans boucler sur un fichier abîmé.
 const chase=(d,key)=>{for(let n=0;d&&n<8;n++){if(d[key]!=null)return d[key];d=dies.get(d.origin??d.spec)}}
 const root=d=>{for(let n=0;d&&n<8;n++){const up=dies.get(d.origin??d.spec);if(!up)return d;d=up}return d}
 const scoped=d=>{
  const own=chase(d,'name'),out=[own&&/^_Z|\.(?:part|constprop|isra)\./.test(own)?plainName(own).split('::').pop():own],top=root(d)
  for(let p=top?.parent,n=0;p&&n<8;p=p.parent,n++)if([2,0x13,0x39].includes(p.tag)&&p.name)out.unshift(p.name)
  return out[0]==null?'':out.join('::')
 }
 const spans=d=>{
  if(d.low!=null&&d.high!=null)return [[d.low,d.relative?d.low+d.high:d.high]]
  if(d.ranges==null||!ranges)return []
  const out=[],r=byteReader(ranges,d.ranges);let base=d.unit?.low||0
  for(let n=0;n<2000&&r.at+8<=ranges.length;n++){const a=r.u32(),b=r.u32();if(!a&&!b)break;if(a===0xffffffff)base=b;else if(b>a)out.push([base+a,base+b])}
  return out
 }
 const inlined=[],variables=[],byStart=new Map(elf.functions.map(f=>[f.from,f]))
 for(const d of dies.values()){
  if(d.tag===0x2e){
   const name=scoped(d)
   if(name&&d.low!=null){const f=byStart.get(d.low);if(f&&!/^Interruption/.test(f.name))f.name=name}
  }else if(d.tag===0x1d){
   const name=scoped(d)
   if(name)for(const [from,to] of spans(d))inlined.push({name,from,to,depth:depthOf(d),file:elf.files.get(d.unit?.table)?.[d.callFile]||'',line:d.callLine||0})
  }else if(d.tag===0x34&&d.location instanceof Uint8Array&&d.location[0]===3&&d.location.length===5){
   const address=d.location[1]+d.location[2]*256+d.location[3]*65536+d.location[4]*16777216
   const name=chase(d,'name'),fn=ownerOf(d)
   if(name)variables.push({name:(fn?fn+' · ':'')+scoped(d),address,type:describeType(dies,chase(d,'type')),line:chase(d,'line')||0,file:elf.files.get(root(d)?.unit?.table)?.[chase(d,'file')]||''})
  }
 }
 function depthOf(d){let n=0;for(let p=d.parent;p&&n<60;p=p.parent)n++;return n}
 function ownerOf(d){for(let p=d.parent,n=0;p&&n<60;p=p.parent,n++)if(p.tag===0x2e||p.tag===0x1d)return scoped(p);return ''}
 inlined.sort((a,b)=>a.depth-b.depth)
 const known=new Set()
 return {inlined,variables:variables.filter(v=>{const k=v.name+'@'+v.address;return !known.has(k)&&known.add(k)})}
}

// Réduit un type DWARF à ce qu'il faut pour lire sa valeur en mémoire.
function describeType(dies,at,depth=0){
 const d=dies.get(at)
 if(!d||depth>6)return {kind:'inconnu',name:'?',size:0}
 const inner=()=>describeType(dies,d.type,depth+1)
 switch(d.tag){
  case 0x24:return {kind:({2:'bool',4:'float',5:'int',6:'char',7:'uint',8:'uchar'})[d.encoding]||'uint',name:d.name||'',size:d.size||1}
  case 0x16:{const t=inner();return {...t,name:t.kind==='struct'||!d.name?t.name:d.name}}
  case 0x26:case 0x35:return inner()
  case 0x0f:case 0x10:case 0x42:return {kind:'pointer',name:(d.type==null?'void':inner().name)+(d.tag===0x0f?' *':' &'),size:d.size||2}
  case 0x04:return {kind:'enum',name:d.name||'enum',size:d.size||2,values:(d.children||[]).filter(c=>c.tag===0x28).slice(0,200).map(c=>[c.value,c.name])}
  case 0x01:{
   let t=inner()
   for(const c of (d.children||[]).filter(c=>c.tag===0x21).reverse()){const n=c.count??(c.upper==null?0:c.upper+1);t={kind:'array',name:t.name+'[]',of:t,count:n,size:n*t.size}}
   return t
  }
  case 0x13:case 0x02:case 0x17:return {kind:'struct',name:d.name||'struct',size:d.size||0,members:(d.children||[]).filter(c=>c.tag===0x0d&&c.name&&c.declaration==null).slice(0,60).map(c=>({name:c.name,offset:typeof c.offset==='number'?c.offset:c.offset instanceof Uint8Array&&c.offset[0]===0x23?byteReader(c.offset,1).uleb():0,type:describeType(dies,c.type,depth+1)}))}
 }
 return {kind:'inconnu',name:d.name||'?',size:d.size||0}
}
// Valeur d'une variable, lue dans la mémoire de la puce.
function readTyped(t,memory,at,depth=0){
 if(at<0||at+(t.size||1)>memory.length)return 'hors mémoire'
 const num=(n,signed)=>{let v=0;for(let i=n;i--;)v=v*256+memory[at+i];return signed&&v>=2**(8*n-1)?v-2**(8*n):v}
 switch(t.kind){
  case 'bool':return !!memory[at]
  case 'int':return num(t.size,true)
  case 'char':case 'uchar':{const v=num(1,t.kind==='char');return v>31&&v<127?v+" '"+String.fromCharCode(v)+"'":v}
  case 'uint':return num(t.size)
  case 'float':{if(t.size!==4)return '?';const b=new DataView(new ArrayBuffer(4));for(let i=0;i<4;i++)b.setUint8(i,memory[at+i]);return Number(b.getFloat32(0,true).toPrecision(7))}
  case 'pointer':{const v=num(t.size);return v?'0x'+v.toString(16):'nul'}
  case 'enum':{const v=num(t.size),n=t.values.find(x=>x[0]===v);return n?n[1]:v}
  case 'array':{
   if(/char/.test(t.of.kind)&&t.of.size===1){let s='';for(let i=0;i<Math.min(200,t.count)&&memory[at+i];i++)s+=String.fromCharCode(memory[at+i]);if(!/[^\x20-\x7e\n\r\t]/.test(s))return s}
   if(depth>3)return '…'
   return Array.from({length:Math.min(32,t.count)},(_,i)=>readTyped(t.of,memory,at+i*t.of.size,depth+1)).concat(t.count>32?['…']:[])
  }
  case 'struct':{
   const m=n=>t.members.find(x=>x.name===n)
   if(t.name==='String'&&m('buffer')&&m('len')){const p=memory[at+m('buffer').offset]|memory[at+m('buffer').offset+1]<<8,n=memory[at+m('len').offset]|memory[at+m('len').offset+1]<<8;return p&&p+n<=memory.length?utf8Text(String.fromCharCode(...memory.subarray(p,p+Math.min(400,n)))):''}
   if(depth>3)return '…'
   return Object.fromEntries(t.members.map(x=>[x.name,readTyped(x.type,memory,at+x.offset,depth+1)]))
  }
 }
 return '?'
}

// Symboles prêts pour un ATmega328P : adresses en mots pour le programme, en octets pour la mémoire.
function avrSymbols(input){
 const elf=elfRead(input)
 if(elf.machine!==83)throw Error('Ce fichier est prévu pour une puce '+elf.machineName+'. Choisis un programme Uno ou Nano.')
 const flash=new Uint8Array(32768).fill(255);let count=0
 for(const s of elf.segments){
  if(!s.size||s.physical>=0x800000)continue
  if(s.physical+s.size>flash.length||s.offset+s.size>elf.bytes.length)throw Error('Programme trop grand pour un ATmega328P.')
  flash.set(elf.bytes.subarray(s.offset,s.offset+s.size),s.physical);count+=s.size
 }
 if(!count)throw Error('Ce fichier ne contient pas de programme.')
 const places=[null],placeAt=new Uint16Array(16384),heads=new Uint8Array(16384),known=new Map()
 for(let i=0;i<elf.lines.length;i++){
  const x=elf.lines[i],next=elf.lines[i+1]
  if(x.end||!x.line||!next||next.address<=x.address||x.address>=32768)continue
  const key=x.file+':'+x.line
  let n=known.get(key)
  if(!n){if(places.length>65000)break;n=places.length;known.set(key,n);places.push({file:x.file,line:x.line})}
  for(let a=x.address>>1;a<Math.min(next.address,32768)>>1;a++)placeAt[a]=n
 }
 const sketch=[...elf.inlined.map(f=>f.file),...places.slice(1).map(p=>p.file)].find(f=>/\.ino$/i.test(f))||''
 const fnAt=new Uint16Array(16384)
 elf.functions.slice(0,65000).forEach((f,i)=>{for(let a=f.from>>1;a<Math.min(f.to,32768)>>1;a++)fnAt[a]=i+1})
 for(const f of elf.functions)if(f.exact&&f.from<32768)heads[f.from>>1]=1
 const inAt=new Uint16Array(16384)
 elf.inlined.slice(0,65000).forEach((f,i)=>{for(let a=f.from>>1;a<Math.min(f.to,32768)>>1;a++)inAt[a]=i+1})
 // Ligne du croquis à chaque adresse. Quand le compilateur fond une fonction dans une autre, c'est la ligne de l'appel qui compte.
 const ownAt=new Uint16Array(16384),begins=new Uint8Array(16384)
 if(sketch){
  for(const f of elf.inlined)if(f.file===sketch&&f.line<65536)for(let a=f.from>>1;a<Math.min(f.to,32768)>>1;a++)ownAt[a]=f.line
  for(let a=0;a<16384;a++){const p=places[placeAt[a]];if(p?.file===sketch&&p.line<65536)ownAt[a]=p.line;if(ownAt[a]&&ownAt[a]!==ownAt[a-1])begins[a]=1}
 }
 const data=elf.variables.filter(v=>v.address>=0x800100&&v.address<0x800900).map(v=>({...v,address:v.address-0x800000}))
 if(!elf.variables.length)for(const o of elf.objects)if(o.address>=0x800100&&o.address<0x800900)data.push({name:o.name,address:o.address-0x800000,line:0,type:{kind:o.size>4||!o.size?'array':'uint',name:'octets',size:o.size,count:o.size,of:{kind:'uint',name:'octet',size:1}}})
 const s={flash,count,functions:elf.functions,variables:data.sort((a,b)=>a.address-b.address),begins,heads,sketch,warnings:elf.warnings,lines:ownAt.reduce((m,n)=>Math.max(m,n),0)}
 // Où en est le programme : fonction, ligne, et fonction d'accueil quand le compilateur l'a intégrée.
 s.at=pc=>{const f=elf.functions[fnAt[pc]-1],i=elf.inlined[inAt[pc]-1],p=places[placeAt[pc]];return {fn:i?.name||f?.name||'',host:i&&f&&i.name!==f.name?f.name:'',offset:f?pc*2-f.from:0,file:p?.file||'',line:p?.line||0,own:!!p&&p.file===sketch,from:ownAt[pc]}}
 s.nameAt=pc=>elf.functions[fnAt[pc]-1]?.name||'0x'+(pc*2).toString(16)
 s.lineAt=pc=>ownAt[pc]||0
 s.linesWithCode=()=>[...new Set(ownAt)].filter(Boolean).sort((a,b)=>a-b)
 // Adresses où s'arrêter pour une ligne. Une ligne sans code renvoie à la suivante qui en a.
 s.stops=line=>{
  const real=s.linesWithCode().find(n=>n>=line)
  if(!real)return {line:0,at:[]}
  const out=[]
  for(let a=0;a<16384;a++)if(begins[a]&&ownAt[a]===real)out.push(a)
  return {line:real,at:out}
 }
 s.values=memory=>Object.fromEntries(s.variables.map(v=>[v.name,readTyped(v.type,memory,v.address)]))
 s.matches=image=>{for(let i=0;i<count;i++)if(image[i]!==flash[i])return false;return true}
 return s
}
