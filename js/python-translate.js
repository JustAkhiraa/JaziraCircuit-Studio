// Traduction d'un sous-ensemble MicroPython. Jamais d'exécution de code hôte.
function convertPython(text){
 const lines=adaptSensors(text).replace(/\t/g,'    ').split('\n')
 const aliases=new Map(),sensors=new Map(),defs=new Map()
 const code=[],levels=[],lineMap=[]
 let main=false,hasDHT=false
 const emit=(s,n)=>{code.push(s);lineMap.push(n)}
 const pin=value=>defs.get(value.trim())??value.trim()
 function expr(s){
  return s.replace(/(\w+)\.value\(\s*([^)]*)\)/g,(_,obj,arg)=>arg.trim()?'digitalWrite('+aliases.get(obj)+','+arg+')':'digitalRead('+aliases.get(obj)+')')
  .replace(/(\w+)\.(on|off|high|low)\(\s*\)/g,(_,obj,op)=>'digitalWrite('+aliases.get(obj)+','+(['on','high'].includes(op)?1:0)+')')
  .replace(/(\w+)\.(temperature|humidity)\(\s*\)/g,(_,obj,m)=>'dht'+m+'('+sensors.get(obj)+')')
  .replace(/\bTrue\b/g,'1').replace(/\bFalse\b/g,'0').replace(/\bnot\s+/g,'!').replace(/\band\b/g,'&&').replace(/\bor\b/g,'||')
  .replace(/(?:time\.)?ticks_ms\(\)/g,'millis()').replace(/(?:time\.)?ticks_diff\(([^,]+),\s*([^)]+)\)/g,'($1-$2)')
  .replaceAll("'",'"')
 }
 function printExpression(line){
  const raw=line.slice(line.indexOf('(')+1,line.lastIndexOf(')')).trim()
  const fm=raw.match(/^(['"])(.*?)\1\s*%\s*(.*)$/)
  const brace=raw.match(/^(['"])(.*?)\1\.format\((.*)\)$/)
  const fs=raw.match(/^f(['"])(.*)\1$/)
  let args=[],idx=0
  if(fm||brace)args=(fm||brace)[3].replace(/^\((.*)\)$/,'$1').split(',').map(s=>s.trim())
  if(fm||brace||fs){
   const fmt=(fm||brace||fs)[2]
   const re=fm?/%%|%[0-9]*(?:\.(\d+))?([dfs])/g:/\{([^}:]*)(?::\.?(\d+)f)?\}/g
   let pos=0,items=[]
   for(const m of fmt.matchAll(re)){
    items.push(JSON.stringify(fmt.slice(pos,m.index)))
    if(m[0]==='%%')items.push('"%"')
    else{
     let value=fs?m[1]:args[idx++],precision=fm?m[1]:m[2]
     if(!value)throw Error('Indique une valeur pour chaque champ à afficher.')
     items.push(precision?'fixed('+expr(value)+','+precision+')':'('+expr(value)+')')
    }
    pos=m.index+m[0].length
   }
   items.push(JSON.stringify(fmt.slice(pos)))
   return items.join('+')
  }
  if(!raw)return '""'
  const items=[];let depth=0,quote='',start=0
  for(let i=0;i<raw.length;i++){
   const c=raw[i]
   if(quote){if(c===quote)quote='';continue}
   if(c==='"'||c==="'")quote=c
   else if(c==='(')depth++
   else if(c===')')depth--
   else if(c===','&&!depth){items.push(raw.slice(start,i));start=i+1}
  }
  items.push(raw.slice(start))
  return items.map(x=>expr(x.trim())).join('+" "+')
 }
 emit('void setup(){',1);emit('Serial.begin(115200);',1)
 for(let i=0;i<lines.length;i++){
  const line=lines[i],n=i+1,indent=line.length-line.trimStart().length
  let s=line.trim().replace(/\s+#.*$/,'')
  if(!s||s.startsWith('#'))continue
  if(/____|----/.test(s))throw Object.assign(Error('Complète les blancs avant de démarrer.'),{line:n})
  if(/^(import |from )/.test(s)){if(/\bdht\b/.test(s))hasDHT=true;continue}
  if(s.startsWith('elif '))s='else if '+s.slice(5)
  while(levels.length&&levels.at(-1)>=indent){levels.pop();emit('}',n)}
  let m
  if((m=s.match(/^(\w+)\s*=\s*(\d+)$/)))defs.set(m[1],m[2])
  if((m=s.match(/^(\w+)\s*=\s*(?:machine\.)?Pin\(\s*(\w+)\s*,\s*Pin\.(IN|OUT)(.*)\)$/))){
   aliases.set(m[1],pin(m[2]));emit('pinMode('+pin(m[2])+','+(m[3]==='OUT'?'OUTPUT':m[4].includes('PULL_UP')?'INPUT_PULLUP':m[4].includes('PULL_DOWN')?'INPUT_PULLDOWN':'INPUT')+');',n)
   continue
  }
  if((m=s.match(/^(\w+)\s*=\s*(?:dht\.)?DHT22\(\s*(?:machine\.)?Pin\(\s*(\w+)(?:,\s*Pin.IN)?\s*\)\s*\)$/))){
   if(!hasDHT)throw Object.assign(Error('Ajoute import dht.'),{line:n})
   sensors.set(m[1],pin(m[2]));continue
  }
  if(/^while\s+(True|1)\s*:$/.test(s)&&!indent){emit('} void loop(){',n);main=true;continue}
  if(s==='try:'){
   const measure=lines.slice(i+1).find(l=>/\.measure\(/.test(l))?.match(/(\w+)\.measure/)
   if(!measure)throw Object.assign(Error('Place la lecture du DHT22 dans le bloc try.'),{line:n})
   levels.push(indent);emit('if(dhtRead('+sensors.get(measure[1])+')){',n);continue
  }
  if((m=s.match(/^(\w+)\.measure\(\s*\)$/))){
   if(!levels.length)emit('dhtRequire('+sensors.get(m[1])+');',n)
   continue
  }
  if((m=s.match(/^(if|else if|while)\s+(.+):$/))){
   levels.push(indent);emit(m[1]+' ('+expr(m[2])+'){',n);continue
  }
  if(s==='else:'||/^except OSError(?: as \w+)?:/.test(s)){levels.push(indent);emit('else {',n);continue}
  if((m=s.match(/^(?:time\.)?(sleep|sleep_ms)\((.+)\)$/))){emit('delay('+expr(m[2])+(m[1]==='sleep'?'*1000':'')+');',n);continue}
  if(s==='pass'){emit('delay(0);',n);continue}
  if(s.startsWith('print(')){emit('Serial.println('+printExpression(s)+');',n);continue}
  if(s.endsWith(':'))throw Object.assign(Error('Bloc Python non pris en charge.'),{line:n})
  emit(expr(s)+';',n)
 }
 while(levels.length){levels.pop();emit('}',lines.length)}
 emit('}',lines.length)
 if(!main)emit('void loop(){delay(1000);}',lines.length)
 pythonRows=lineMap
 return code.join('\n')
}
let pythonRows=[]
function readDHT(machine,pin,throwOnError=false){
 const net=io,ctrl=controller()
 const gpio=pins[ctrl.type].find(p=>p.num===pin)
 const p=parts.find(p=>p.type==='dht'&&gpio&&net.root(p.id+':DATA')===net.root(ctrl.id+':'+gpio.id))
 const good=p&&net.voltage(p.id+':VCC')>=3&&net.voltage(p.id+':GND')===0&&!p.unplugged&&enabledLibs.includes('DHT')
 if(!good){
  machine.measurement=null
  if(throwOnError)throw Error('OSError · DHT22 inaccessible. Vérifie DATA, 3V3 et GND.')
  return 0
 }
 // Un DHT11 arrondit au degré ; la pièce garde sa valeur exacte.
 const bytes=dhtBytes(p),kind=p.kind==='DHT11'?11:22,near=v=>Math.round(v*10)/10
 machine.measurement={t:machine.now,temp:near(dhtTemp(kind,bytes)),hum:near(dhtHum(kind,bytes)),part:p,bytes}
 return 1
}
