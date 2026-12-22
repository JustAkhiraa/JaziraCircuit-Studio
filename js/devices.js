// Les mémoires appartiennent au périphérique ciblé, pas au type d'afficheur.
const screens=['lcd','lcdParallel','lcdWide','lcd20','grove','nokia','tft','paper','touch','oled','tm','tmDP']
const pixelsPerDevice={matrix:64,maxLed:64,pixel:1,ring:16,strip:8,gridLed:64,meter:8}
function localHardware(name,args,m){
 const [id,a,b,c,d]=args,net=m.port
 if(name==='wifiConnected'||name==='wifiList'){
 const aps=parts.filter(p=>p.type==='wifi')
 const networks=aps.filter(p=>p.enabled).map(p=>({ssid:p.note||'MyNetwork',password:p.demoKey||'',channel:p.channel||6}))
 if(!aps.length&&m.port.config?.origin&&controller()?.type==='s3')networks.push({ssid:'Wokwi-GUEST',password:'',channel:6})
 if(name==='wifiList')return networks
 return +networks.some(p=>p.ssid===id&&p.password===String(a??'')&&(!b||p.channel===+b))
 }
 const p=parts.find(p=>p.id===id)
 if(!p)throw Error('Composant absent du montage.')
 const t=p.type
 const ready=requiredBus[t]?peripheralReady(p,net):moduleReady(p,net)
 const wired=msg=>{throw Error(id+' · '+msg)}
 if(name==='readPart'){
 if(!ready)wired('Vérifie les signaux et l’alimentation.')
 if(t==='rfid')return p.badge?p.uid||'':'' 
 if(t==='keypad')return p.key||''
 if(t==='encoder')return p.position||0
 if(t==='rtc')return Math.floor(m.now*(1+(m.port.config?.ppm||0)/1e6)/1000)
 if(t==='ir')return parts.find(q=>q.type==='remote'&&(!a||q.id===a))?.value||0
 if(t==='touch')return net.voltage(id+':GND')===0&&signalPin(p,'SDA',net)!=null&&signalPin(p,'SCL',net)!=null&&signalPin(p,'SCL',net)!==signalPin(p,'SDA',net)?(a==='x'?p.xAxis:p.yAxis)??-1:-1
 if(t==='load5'||t==='load50')return Math.max(0,Math.min(t==='load5'?5000:50000,p.value))-(+a||0)-(net.config?.tare||0)+Math.sin(Math.floor(m.now/100)*19.31)*(net.config?.noise||0)
 if(sensorLevels[t])return p[sensorLevels[t][0]]
 wired('Ce module ne fournit pas de lecture.')
 }
 if(!ready)wired('Vérifie les signaux et l’alimentation.')
 if(name==='pixelAt'){
 if(!Object.hasOwn(pixelsPerDevice,t)||t==='matrix'&&signalPin(p,'DIN',net)==null)wired('Entrée DIN requise.')
 const count=pixelCount(p)
 if(!Number.isInteger(a)||a<0||a>=count)wired('Indice de pixel hors limites.')
 m.frames??=new Map()
 if(!m.frames.has(id))m.frames.set(id,[])
 m.frames.get(id)[a]='rgb('+[b,c,d].map(v=>Math.max(0,Math.min(255,Math.round(Number(v)||0)))).join(',')+')'
 m.matrixVersion=(m.matrixVersion||0)+1;return 0
 }
 if(!screens.includes(t)||['lcd','oled'].includes(t)&&!busReady(p))wired('Écran ou bus indisponible.')
 m.screens??=new Map()
 const width=['lcd20','lcdWide'].includes(t)?20:['tm','tmDP'].includes(t)?4:16
 const height=width===20?4:width===4?1:2
 const lines=m.screens.get(id)||Array(height).fill('')
 if(name==='screenAt'){
 for(let i=0;i<height;i++)lines[i]=String(args[i+1]??'').slice(0,width)
 }else if(name==='screenCell'){
 if(!Number.isInteger(a)||a<0||a>=width||!Number.isInteger(b)||b<0||b>=height)wired('Curseur hors de l’écran.')
 const full=lines[b].padEnd(width)
 lines[b]=(full.slice(0,a)+String(c)+full.slice(a+String(c).length)).slice(0,width)
 }
 m.screens.set(id,lines);m.version=(m.version||0)+1
 return 0
}
function adaptLCD(text){
 const objects=new Map()
 const source=text.replace(/\b(LiquidCrystal_I2C|LiquidCrystal|TM1637Display)\s+(\w+)\s*\(([^;]+)\)\s*;/g,(_,type,id,params)=>{
 const keys=params.split(',').map(s=>s.trim())
 objects.set(id,type)
 return 'int '+id+'=findScreen("'+type+'",'+keys.join(',')+');'
 })
 return source.replace(/\b(\w+)\.(init|begin|backlight|clear|setCursor|print|showNumberDec|setBrightness)\s*\(([^;]*)\)\s*;/g,(raw,id,op,args)=>{
 if(!objects.has(id))return raw
 return 'screenOp('+id+',"'+op+'"'+(args.trim()?','+args:'')+');'
 })
}
function libraryScreen(name,[type,...args],m){
 if(name==='findScreen'){
 const candidates=parts.filter(p=>{
 if(type==='LiquidCrystal_I2C')return ['lcd','lcd20'].includes(p.type)&&(p.address??39)===args[0]&&moduleReady(p,m.port)&&busReady(p)
 const tm=type==='TM1637Display'
 if(!(tm?['tm','tmDP']:['lcdParallel','lcdWide']).includes(p.type)||!peripheralReady(p,m.port))return false
 return requiredBus[p.type].split(' ').every((k,i)=>signalPin(p,k,m.port)===args[i])
 })
 if(candidates.length!==1)throw Error('Vérifie l’adresse ou le brochage de l’afficheur.')
 return candidates[0].id
 }
 const id=type,[operation,x,y]=args
 m.cursors??=new Map()
 const screen=parts.find(p=>p.id===id)
 if(screen&&typeof lcdBus==='function'&&screen.type.startsWith('lcd'))lcdBus(m,screen,operation,x,y)
 if(operation==='clear'||operation==='init'||operation==='begin'){m.cursors.set(id,[0,0]);return localHardware('screenAt',[id],m)}
 if(operation==='setCursor')m.cursors.set(id,[x,y])
 if(operation==='setBrightness'){m.brightness??=new Map();m.brightness.set(id,(Math.min(7,Math.max(0,+x))+1)/8);return 0}
 if(operation==='showNumberDec'){const text=String(x).padStart(4,y?'0':' ');if(screen&&typeof tmBus==='function')tmBus(m,screen,text);return localHardware('screenAt',[id,text],m)}
 if(operation==='print'){
 const [col,row]=m.cursors.get(id)||[0,0]
 localHardware('screenCell',[id,col,row,x],m)
 m.cursors.set(id,[col+String(x).length,row])
 }
 return 0
}
function chipOutputs(p,map,root,drive){
 if(p.type!=='customChip')return
 if(p.wasm)return typeof chipDrive==='function'?chipDrive(p,drive):undefined
 if(!p.logic)return
 const read=n=>map.get(root(p.id+':P'+n))
 if(read(1)==null||p.logic!=='NOT'&&read(2)==null)return
 const a=read(1)>1.5,b=read(2)>1.5
 if(layoutPins(p).some(k=>k.id==='P3'))drive(p.id+':P3',({AND:a&&b,OR:a||b,XOR:a!==b,NOT:!a})[p.logic]?logicVoltage():0)
}

// Une trame est transmise sur DIN et le reste est envoyé sur DOUT.
function pixelCount(p){
 return ['matrix','gridLed'].includes(p.type)?(p.rows||8)*(p.columns||8):p.pixels||pixelsPerDevice[p.type]
}
function pixelPower(p,net){
 const get=k=>net.voltage(p.id+':'+k)
 return (get('VCC')??get('VDD'))>2&&(get('GND')??get('VSS'))===0
}
function pixelOrder(p,i){
 const width=p.columns||8
 return p.serpentine&&Math.floor(i/width)%2?i+width-1-2*(i%width):i
}
// Un module RVB est-il relié à cette broche ?
function pixelWired(pin,m){
 return parts.some(p=>Object.hasOwn(pixelsPerDevice,p.type)&&p.type!=='maxLed'&&signalPin(p,'DIN',m.port)===pin)
}
function flushPixels(pin,list,m){
 if(typeof rgbPins!=='undefined'&&pin===rgbPins[controller()?.type]){
  const light=m.luminance?.get(pin)??1
  m.onboard=(list[0]||[0,0,0]).map(v=>Math.max(0,Math.min(255,Math.round((Number(v)||0)*light))))
  if(!pixelWired(pin,m))return 0
 }
 const net=m.port,items=parts.filter(p=>Object.hasOwn(pixelsPerDevice,p.type)&&p.type!=='maxLed')
 const todo=items.filter(p=>signalPin(p,'DIN',net)===pin).map(p=>[p,0]),visited=new Set()
 if(!todo.length)throw Error('Aucun DIN sur la broche '+pin+'.')
 const frames=new Map()
 for(const [p,offset] of todo){
 if(visited.has(p.id))throw Error('Boucle ou double commande sur DIN · '+p.id)
 visited.add(p.id)
 if(!pixelPower(p,net))throw Error(p.id+' · Vérifie l’alimentation du ruban.')
 // Sur ces deux matrices importées, le dessin par défaut est visible mais le décodeur ne démarre pas sans dimensions.
 if(p.sizeMissing&&['gridLed','matrix'].includes(p.type)){
  frames.set(p.id,[])
  continue
 }
 const count=pixelCount(p),frame=m.frames?.get(p.id)?.slice(0,count)||[]
 const limit=p.type==='meter'?list.length:Math.min(count,list.length-offset)
 for(let i=0;i<limit&&offset+i<list.length;i++){
 const color=list[offset+i].map(v=>Math.max(0,Math.min(255,Math.round((Number(v)||0)*(m.luminance?.get(pin)??1)))))
 frame[i]='rgb('+color.join(',')+')'
 }
 frames.set(p.id,frame)
 const tail=net.root(p.id+':DOUT')
 for(const next of items)if(net.root(next.id+':DIN')===tail)todo.push([next,offset+(p.type==='meter'?0:count)])
 }
 m.frames??=new Map();m.pixelTimes??=new Map()
 for(const [id,frame] of frames){
 m.frames.set(id,frame)
 const times=m.pixelTimes.get(id)||[]
 if(times.at(-1)!==m.now)times.push(m.now)
 if(times.length>12)times.shift()
 m.pixelTimes.set(id,times)
 }
 m.matrixVersion=(m.matrixVersion||0)+1
 return 0
}
// Étalonnage de la jauge par défaut à 10 Hz. Le bilan de charge reste indépendant.
function pixelMeter(m,id){
 const times=m?.pixelTimes?.get(id)||[]
 if(times.length<2||m.now-times.at(-1)>1000)return {hz:0,watts:0}
 const hz=(times.length-1)*1000/(times.at(-1)-times[0])
 const [r,g,b]=(m.frames.get(id)?.[0]||'rgb(0,0,0)').match(/\d+/g).map(Number)
 return {hz,watts:(r*.08+g*.065+b*.065)/255}
}
function adaptPixels(source,python){
 const objects=new Set()
 if(python)return source.split('\n').map(line=>{
 const m=line.match(/^(\s*)(\w+)\s*=\s*(?:neopixel\.)?NeoPixel\((?:machine\.)?Pin\((\w+)\),\s*(\w+)\)\s*$/)
 if(m){objects.add(m[2]);return m[1]+m[2]+' = pixelBus('+m[3]+','+m[4]+')'}
 return line.replace(/^(\s*)(\w+)\[([^\]]+)\]\s*=\s*\((.+)\)\s*$/,(s,indent,id,index,rgb)=>objects.has(id)?indent+'pixelQueue('+id+','+index+','+rgb+')':s)
 .replace(/^(\s*)(\w+)\.(fill|write)\((.*)\)\s*$/,(s,indent,id,op,rgb)=>objects.has(id)?indent+(op==='write'?'pixelFlush('+id+')':'pixelQueue('+id+',-1,'+rgb.replace(/^\((.*)\)$/,'$1')+')'):s)
 }).join('\n')
 return source.replace(/\bAdafruit_NeoPixel\s+(\w+)\s*(?:=\s*Adafruit_NeoPixel\s*)?\(\s*([^,;]+?)\s*,\s*([^,;)]+?)\s*(?:,[^;]*)?\)\s*;/g,(_,id,n,pin)=>{
 objects.add(id);return 'int '+id+'=pixelBus('+pin+','+n+');'
 }).replace(/\b(\w+)\.(begin|clear|show|setPixelColor|fill|setBrightness)\s*\(([^;]*)\)\s*;/g,(raw,id,op,params)=>{
 if(!objects.has(id))return raw
 const rgb=params.replace(/\b\w+\.Color\(([^()]*)\)/,'$1')
 if(op==='begin')return 'delay(0);'
 if(op==='show')return 'pixelFlush('+id+');'
 if(op==='setBrightness')return 'pixelBrightness('+id+','+params+');'
 if(op==='clear')return 'pixelQueue('+id+',-1,0,0,0);'
 return 'pixelQueue('+id+','+(op==='fill'?'-1,':'')+rgb+');'
 })
}
function pixelLibrary(name,[pin,index,r,g,b],m){
 m.pixelBuffers??=new Map()
 if(name==='pixelBus'){
 if(!Number.isInteger(index)||index<1||index>192)throw Error('Choisis entre 1 et 192 pixels.')
 m.pixelBuffers.set(pin,Array.from({length:index},()=>[0,0,0]))
 return pin
 }
 const list=m.pixelBuffers.get(pin)
 if(!list)throw Error('Initialise le ruban avant de l’utiliser.')
 if(name==='pixelBrightness'){
 m.luminance??=new Map();m.luminance.set(pin,Math.min(255,Math.max(0,index))/255);return 0
 }
 if(name==='pixelQueue'){
 if(g==null){const value=r;r=(value>>>16)&255;g=(value>>>8)&255;b=value&255}
 if(index===-1)list.fill([r,g,b])
 else if(Number.isInteger(index)&&index>=0&&index<list.length)list[index]=[r,g,b]
 else throw Error('Numéro de pixel absent du ruban.')
 return 0
 }
 if(typeof pixelBus8==='function')pixelBus8(m,pin,list,m.luminance?.get(pin)??1)
 return flushPixels(pin,list,m)
}

// Les octets SPI sont distribués en fonction des fils et du niveau de sélection.
function spiPorts8(m){
 const io=m.port
 if(!io.root)return []
 if(m.spiNet===io.root&&m.spiPins===String(m.spi))return m.links
 m.spiNet=io.root;m.spiPins=String(m.spi)
 m.links=[]
 m.spiFast=!parts.some(p=>['maxLed',...registers].includes(p.type)||p.type.startsWith('df'))
 for(const p of parts){
 const t=p.type
 if(!['rfid','sd','tft','touch','nokia','paper'].includes(t))continue
 const pin=k=>signalPin(p,k,io),display=['tft','touch','nokia','paper'].includes(t)
 const data=pin(t==='sd'?'DI':t==='paper'||t==='nokia'?'DIN':'MOSI')
 const clk=pin(t==='nokia'||t==='paper'?'CLK':'SCK')
 const cs=pin(t==='nokia'?'CE':t==='rfid'?'SDA':'CS')
 const dc=pin(t==='tft'||t==='touch'?'D/C':'DC')
 if(data!==m.spi[0]||clk!==m.spi[1]||cs==null)continue
 if(!display&&pin(t==='sd'?'DO':'MISO')!==m.miso)continue
 if(display&&dc==null)continue
 if(t==='rfid'?!moduleReady(p,io):!peripheralReady(p,io))continue
 m.links.push({id:p.id,t,cs,dc,rst:pin('RST')})
 }
 return m.links
}
// ── Mémoire d'image d'un écran SPI ─────────────────────────────────────
function spiRaster(m,id,t){
 m.rasters??=new Map()
 if(!m.rasters.has(id)){
  const [w,h]=t==='tft'||t==='touch'?[240,320]:t==='nokia'?[84,48]:[296,128]
  m.rasters.set(id,{w,h,pixels:new Uint32Array(w*h),version:1,col:0,row:0,x:0,y:0,right:w-1,bottom:h-1})
 }
 return m.rasters.get(id)
}
// ILI9341 : case de l'image pour une colonne et une ligne. Le registre 0x36 échange (32), retourne en largeur (64) ou en hauteur (128).
function rasterCell(f,x,y){
 const m=f.mad||0;if(m&32)[x,y]=[y,x]
 if(!(m&64))x=239-x
 if(m&128)y=319-y
 return x<0||x>239||y<0||y>319?-1:y*240+x
}
// Un point de 16 bits, puis la case suivante de la fenêtre. Sans le bit 8 du registre 0x36, rouge et bleu sont échangés.
function rasterPlot(f,n){
 const r=Math.round((n>>11)*255/31),g=Math.round((n>>5&63)*255/63),b=Math.round((n&31)*255/31),i=rasterCell(f,f.col,f.row)
 if(i>=0)f.pixels[i]=f.mad&8?r<<16|g<<8|b:b<<16|g<<8|r
 f.version++
 if(++f.col>f.right){f.col=f.x;if(++f.row>f.bottom)f.row=f.y}
}
function rasterRead(f,x,y){
 const v=f.pixels[rasterCell(f,x,y)]||0,[r,b]=f.mad&8?[v>>16,v&255]:[v&255,v>>16]
 return Math.round(r*31/255)<<11|Math.round((v>>8&255)*63/255)<<5|Math.round(b*31/255)
}
// Commande de l'ILI9341 et ses valeurs, appliquée dès que la dernière valeur est là.
function rasterCommand(f,cmd,a=[]){
 const n=a.length,word=k=>(a[k]&255)*256+(a[k+1]&255)
 if(n===0){
  if(cmd===1){f.mad=0;f.flip=f.off=false;f.scroll=0}
  if(cmd===32||cmd===33)f.flip=cmd===33
  if(cmd===16||cmd===40)f.off=true
  if(cmd===17||cmd===41)f.off=false
  if(cmd===44){f.col=f.x;f.row=f.y}
 }
 if(cmd===54&&n===1)f.mad=a[0]&255
 if(cmd===55&&n===2)f.scroll=word(0)%320
 if((cmd===42||cmd===43)&&n===4){
  const x=cmd===42,limit=x!==!!((f.mad||0)&32)?239:319
  f[x?'x':'y']=Math.min(limit,word(0));f[x?'right':'bottom']=Math.min(limit,word(2))
 }
 f.version++
}
// Image montrée : écran éteint, couleurs inversées et défilement ne changent pas la mémoire.
function rasterShown(f){
 if(f.off)return new Uint32Array(f.pixels.length)
 if(!f.flip&&!f.scroll)return f.pixels
 const out=new Uint32Array(f.pixels.length),shift=(f.scroll||0)*f.w
 for(let i=0;i<out.length;i++){const v=f.pixels[(i+shift)%out.length];out[i]=f.flip?v^0xffffff:v}
 return out
}
function spiByte8(m,b){
 let response=0
 const level=m.port.level
 for(const port of spiPorts8(m)){
 const {id,t,cs,dc,rst}=port
 if(level[cs]!==0||rst!=null&&level[rst]===0)continue
 if(t==='sd'){response=255;continue}
 if(t==='rfid'){
  if(port.address==null)port.address=b
  else{
   const addr=(port.address>>1)&63
   port.reg??=new Uint8Array(64)
   if(port.address&128)response=addr===55?146:port.reg[addr]
   else port.reg[addr]=b
   port.address=null
  }
  continue
 }
 const f=spiRaster(m,id,t),color=t==='tft'||t==='touch'
 if(t==='nokia'){
  if(!level[dc]){
   if((b&248)===32)f.ext=b&1
   else if(!f.ext&&b&128)f.col=(b&127)%84
   else if(!f.ext&&b&64)f.row=(b&7)%6
   else if(!f.ext&&(b&248)===8)f.invert=b===13
  }else{
   for(let j=0;j<8;j++)f.pixels[(47-f.row*8-j)*84+83-f.col]=((b>>j&1)^+!!f.invert)?0:0xffffff
   if(++f.col===84){f.col=0;f.row=(f.row+1)%6}
   f.version++
  }
  continue
 }
 if(!level[dc]){
  f.cmd=b;f.args=[];f.hi=null
  if(color)rasterCommand(f,b)
  if(t==='paper'){
   if(b===18){f.ram=new Uint8Array(4736).fill(255);f.col=f.row=0;f.right=15;f.bottom=295;f.dir=0}
   if(b===32&&f.ram){
    for(let i=0;i<4736;i++)for(let j=0;j<8;j++)f.pixels[((i%16)*8+j)*296+(i>>4)]=f.ram[i]&(128>>j)?0xffffff:0
    f.version++
   }
  }
  continue
 }
 const a=f.args||[]
 if(a.length<4)a.push(b)
 if(t==='paper'){
  if(f.cmd===17)f.dir=b
  if(f.cmd===68&&a.length===2){f.x=a[0]%16;f.right=a[1]%16}
  if(f.cmd===69&&a.length===4){f.y=(a[0]+256*a[1])%296;f.bottom=(a[2]+256*a[3])%296}
  if(f.cmd===78)f.col=b%16
  if(f.cmd===79&&a.length===2)f.row=(a[0]+256*a[1])%296
  if(f.cmd===36){
   f.ram??=new Uint8Array(4736).fill(255)
   f.ram[f.row*16+f.col]=b
   f.col+=f.dir&1?1:-1
   if(f.col>f.right||f.col<f.x){
    f.col=f.dir&1?f.x:f.right;f.row+=f.dir&2?1:-1
    if(f.row>f.bottom||f.row<f.y)f.row=f.dir&2?f.y:f.bottom
   }
  }
 }else{
  if(f.cmd===44){
   if(f.hi==null){f.hi=b;continue}
   rasterPlot(f,f.hi*256+b);f.hi=null
  }else if(a.length<=4&&f.done!==a.length+f.cmd*8){f.done=a.length+f.cmd*8;rasterCommand(f,f.cmd,a)}
 }
 }
 return response
}
function cardAction8(m,call,vars,args){
 const [a,b]=args
 if(call==='SD.begin'){
  m.spi??=controller()?.type==='mega'?[51,52]:['uno','nano'].includes(controller()?.type)?[11,13]:[23,18]
  m.miso??=controller()?.type==='mega'?50:m.spi[0]===11?12:19
  const p=spiPorts8(m).find(p=>p.t==='sd'&&p.cs===(a??10))
  m.storage??=new Map()
  if(p&&!m.storage.has(p.id))m.storage.set(p.id,new Map())
  m.card=p&&m.storage.get(p.id)
  return +!!p
 }
 if(call==='SD.exists')return +!!m.card?.has(a)
 if(call==='SD.remove')return +!!m.card?.delete(a)
 if(call==='SD.open'){
  if(!m.card||!b&&!m.card.has(a))return 0
  if(m.card.size>=128&&!m.card.has(a))throw Error('Carte virtuelle pleine.')
  if(!m.card.has(a))m.card.set(a,'')
  m.handles??=new Set()
  const file={key:a,pos:0,write:!!b,card:m.card}
  m.handles.add(file);return file
 }
 const [name,op]=call.split('.'),file=vars[name]
 if(!file?.card)throw Error('Fichier SD fermé.')
 const s=file.card.get(file.key)??''
 if(op==='close'){m.handles.delete(file);vars[name]=0;return 0}
 if(op==='available')return s.length-file.pos
 if(op==='read')return file.pos<s.length?s.charCodeAt(file.pos++):-1
 if(op==='size')return s.length
 if(op==='peek')return file.pos<s.length?s.charCodeAt(file.pos):-1
 if(op==='readString'){const text=s.slice(file.pos);file.pos=s.length;return text}
 if(op==='readStringUntil'){const end=typeof a==='number'?String.fromCharCode(a):String(a),k=s.indexOf(end,file.pos),text=s.slice(file.pos,k<0?s.length:k);file.pos=k<0?s.length:k+1;return text}
 if(['write','print','println'].includes(op)&&file.write){
  const value=(op==='write'&&typeof a==='number'?String.fromCharCode(a&255):String(a??''))+(op==='println'?'\r\n':'')
  if(s.length+value.length>65536)throw Error('Fichier supérieur à 64 Kio.')
  file.card.set(file.key,s+value);return value.length
 }
 throw Error('Commande SD indisponible ou fichier en lecture seule.')
}
