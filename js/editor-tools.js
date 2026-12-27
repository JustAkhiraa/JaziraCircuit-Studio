function freePins(call){
 const p=controller()
 if(!p)return []
 // Les broches réservées (mémoire, démarrage) et l'ADC partagé avec le Wi-Fi viennent en dernier.
 const last=pin=>+pinCan(p.type,pin,'garde')*2+ +(call==='analogRead'&&p.type.startsWith('esp')&&pin.num<32)
 return pins[p.type].filter(pin=>pin.num!=null&&!wires.some(w=>w.slice(0,2).includes(p.id+':'+pin.id))&&
 (call!=='analogRead'||pinCan(p.type,pin,'adc'))&&(call!=='analogWrite'||pinCan(p.type,pin,'pwm'))&&
 (!['digitalWrite','analogWrite'].includes(call)||!pinInputOnly(p.type,pin.num))).map((pin,i)=>[last(pin),i,String(pin.num)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]).filter((x,i,a)=>a.indexOf(x)===i).slice(0,6)
}
function replacePanel(){
 panel('Rechercher et remplacer',input('seek','Recherche',code.value.slice(code.selectionStart,code.selectionEnd))+input('sub','Remplacement')+check('whole','Renommer un identifiant entier',true)+
 '<div id="matches"></div>'+action('replaceAll','Remplacer dans les fichiers','pen','primary'))
 function preview(){
 const word=val('seek')
 const ident=$('whole').checked
 const valid=!ident||/^[A-Za-z_]\w*$/.test(word)
 const results=[]
 const changes={}
 if(word&&valid)for(const [file,text] of Object.entries(files)){
 changes[file]=text.split('\n').map((line,i)=>{
 const next=ident?line.replace(/"(?:\\.|[^"\\])*"|'[^']*'|\/\/.*|#.*|\b[A-Za-z_]\w*\b/g,x=>x===word?val('sub'):x):line.replaceAll(word,()=>val('sub'))
 if(next!==line)results.push(note(file+' · '+(i+1)+' · '+line+' → '+next))
 return next
 }).join('\n')
 }
 $('matches').innerHTML=results.slice(0,60).join('')||note('Aucun remplacement à effectuer.')
 $('replaceAll').disabled=!results.length||ident&&!/^[A-Za-z_]\w*$/.test(val('sub'))
 $('replaceAll').onclick=()=>{
 if(!checkpoint('Avant remplacement'))return
 files=changes;code.value=files[activeFile];syntax();halt();save();closePanel()
 }
 }
 for(const id of ['seek','sub','whole'])$(id).oninput=preview
 preview()
}
function examplesPanel(){
 const examples={'Servo':'servoWrite(4, 90)','DHT':'temperature()','OLED':'display("Bonjour")','RFID':'badgeId()','Sonar':'distance()','Matrice':'pixel(0,255,0,50)','LCD':'lcdPrint("Bonjour","Studio")','Clavier':'keypad()','Encodeur':'encoder()'}
 panel('Exemples de code',note('Place le curseur dans le programme, puis choisis une instruction.')+Object.entries(examples).map(([name,s],i)=>action('ex'+i,name+' · '+s,'code')).join(''))
 Object.values(examples).forEach((s,i)=>$('ex'+i).onclick=()=>{
 closePanel()
 code.setRangeText(s+(isPy()?'':';'),code.selectionStart,code.selectionEnd,'end')
 code.dispatchEvent(new Event('input'));code.focus()
 })
}
// Erreur d'écriture du C++ signalée une demi-seconde après la dernière frappe.
let checkTimer
function checkLater(){
 clearTimeout(checkTimer)
 if(isPy()||typeof cppProblem!=='function')return
 checkTimer=setTimeout(()=>{
  const problem=cppProblem(),row=problem&&(problem.file||'sketch.ino')===activeFile&&$('highlight').children[problem.line-1]
  if(row){row.classList.add('unknown');$('lines').children[problem.line-1].title=problem.text}
 },500)
}
// Fonctions que les modules du studio prennent en charge : heure, JSON, réseau, PWM des ESP32.
const cppKnows=name=>typeof sleepKnows==='function'&&sleepKnows(name)||typeof avrWords!=='undefined'&&avrWords.has(name)||typeof fsNames!=='undefined'&&Object.hasOwn(fsNames,name.split('.')[0])||typeof airGlobals!=='undefined'&&Object.hasOwn(airGlobals,name.split('.')[0])||typeof timeTypes!=='undefined'&&Object.hasOwn(timeTypes,name)||typeof jsonGlobals!=='undefined'&&jsonGlobals.has(name)||typeof netGlobal==='function'&&(!!netGlobal(name)||netClasses.has(name)||Object.hasOwn(netAlias,name))||/^(?:ledc[A-Z]|analogWrite(?:Resolution|Freq))/.test(name)
function lint(){
 checkLater()
 drawBreakpoints()
 // Un nom peut être déclaré dans un autre fichier du croquis.
 const all=isPy()?code.value:Object.entries(files).filter(([n])=>n!==activeFile&&/\.(?:ino|h|hpp|c|cpp)$/.test(n)).map(x=>x[1]).join('\n')+'\n'+code.value
 const known=new Set(('if for while switch setup loop pinMode digitalWrite analogWrite digitalRead analogRead delay millis Serial.available Serial.read Serial.readString Serial.print Serial.println Serial.begin display drawPixel clearDisplay temperature humidity badge badgeId distance servoWrite lcdPrint encoder pixel keypad Pin sleep sleep_ms print time.sleep time.sleep_ms ticks_ms ticks_diff dht.DHT22 range isnan tone noTone micros delayMicroseconds pulseIn Wire.begin Wire.beginTransmission Wire.endTransmission Wire.write Wire.read Wire.requestFrom Wire.available SD.begin SD.open SD.exists SD.remove SPI.begin SPI.transfer WiFi.mode WiFi.begin WiFi.status WiFi.SSID WiFi.localIP WiFi.disconnect bitRead lowByte highByte int16_t uint8_t len I2C SoftI2C PWM machine.I2C machine.PWM onewire.OneWire ds18x20.DS18X20 random randomSeed shiftIn shiftOut sensorValue cardWrite cardRead irRead screenPrint setPixel screenAt pixelAt neopixel.NeoPixel NeoPixel Adafruit_NeoPixel readPart screenCell wifiConnected attachInterrupt digitalPinToInterrupt rgbLedWrite neopixelWrite analogReadMilliVolts analogSetAttenuation analogSetPinAttenuation wdt_enable wdt_disable wdt_reset EEPROM.read EEPROM.write EEPROM.update EEPROM.put EEPROM.get EEPROM.begin EEPROM.commit EEPROM.length EEPROM.end asyncio.create_task asyncio.sleep_ms asyncio.sleep').split(' '))
 for(const m of all.matchAll(/(?:int|def|float|bool|long|void|DHT|Servo|LiquidCrystal(?:_I2C)?|TM1637Display|Adafruit_NeoPixel|Adafruit_SSD1306)\s+(\w+)\s*\(/g))known.add(m[1])
 // C++ : fonctions du langage, celles du croquis, et méthodes des variables qu'il déclare.
 const own=new Set(['Serial0','Serial1','Serial2','Serial3','Serial4','Serial5'])
 if(!isPy()&&typeof cppMath!=='undefined'){
 for(const k of [...Object.keys(cppMath),...Object.keys(cppInts),...'String sizeof return sprintf snprintf strcpy strncpy strcat itoa ltoa dtostrf memset memcpy bitSet bitClear bitWrite bitToggle swap defined Serial.printf Serial.write Serial.readStringUntil Serial.parseInt Serial.parseFloat Serial.peek Serial.flush Serial.setTimeout ESP.restart ESP.getFreeHeap noInterrupts interrupts cli sei vTaskDelay catch'.split(' ')])known.add(k)
 for(const m of all.matchAll(/\b(\w+)\s*\([^;{}]*\)\s*(?:const\s*)?(?::[^{;]*)?\{/g))known.add(m[1])
 for(const m of all.matchAll(/^\s*#\s*define\s+(\w+)\(/gm))known.add(m[1])
 for(const m of all.matchAll(/\b(?:String|char|struct|class|Preferences|File|[A-Z]\w*)\b[\s*&]+(\w+)/g))own.add(m[1])
 for(const m of all.matchAll(/\b(?:struct|class)\s+(\w+)/g))known.add(m[1])
 // Bibliothèques incluses dans le projet : leurs fonctions, leurs classes, leurs objets, leurs mots.
 if(typeof kitOf==='function'){
  const text=Object.values(files).join('\n')+'\n'+code.value,kit=kitOf(text)
  for(const part of [kit.names,kit.types,kit.structs,kit.calls])for(const k of part.keys())known.add(k)
  for(const k of [...kit.globals.keys(),...kit.names.keys()])own.add(k)
  for(const k of Object.keys(kitDefines(text,controller()?.type)))known.add(k.replace(/\(.*/,''))
  if(kit.globals.has('FastLED'))for(const m of code.value.matchAll(/\bEVERY_N_\w+|\bDEFINE_GRADIENT_PALETTE\b|\bfl\b/g)){known.add(m[0]);own.add(m[0])}
 }
 // Variables qui contiennent une fonction : auto f=[…], std::function<…> f.
 for(const m of all.matchAll(/\bauto\s+(\w+)\s*=\s*\[|\bstd::function\s*<[^;{}]*?\)\s*>\s*[&*]?\s*(\w+)/g))known.add(m[1]||m[2])
 }
 // Python : fonctions intégrées, classes du fichier et noms importés. Les appels pointés (objet.méthode) ne sont pas vérifiés.
 const py=isPy()
 if(py){
 for(const k of 'in and or not is if elif else return yield lambda while for assert del print input len int float str repr bool abs round min max sum range list tuple set dict enumerate zip sorted reversed type isinstance hasattr getattr setattr super open map filter any all chr ord divmod pow hex bin oct id callable bytes bytearray memoryview iter next vars const Exception ValueError TypeError KeyError IndexError OSError RuntimeError ZeroDivisionError NameError AttributeError NotImplementedError AssertionError'.split(' '))known.add(k)
 for(const m of code.value.matchAll(/^\s*class\s+(\w+)/gm))known.add(m[1])
 for(const m of code.value.matchAll(/^\s*from\s+[\w.]+\s+import\s+(?:\(([\w\s,]+)\)|([\w \t,]+))/gm))for(const item of (m[1]||m[2]).split(','))known.add(item.trim().split(/\s+as\s+/).at(-1))
 }
 // Texte brut R"( … )" : une page Web ou du JSON, pas du code.
 const plain=py?code.value:code.value.replace(/\bR"(\w*)\(([\s\S]*?)\)\1"/g,s=>'""'+s.replace(/[^\n]/g,''))
 plain.split('\n').forEach((line,i)=>{
 const row=$('highlight').children[i]
 if(!row)return
 // Une méthode appelée sur un résultat, comme f().g() ou p->g(), dépend de l’objet : elle se vérifie au lancement.
 const name=[...line.replace(/"[^"]*"|'[^']*'|\/\/.*|#.*|\bstd::function\s*<[^;{}]*?\)\s*>/g,'').matchAll(/(->\s*|::\s*|[)\]]\s*\.)?([\w.]+)\s*\(/g)].filter(m=>!m[1]).map(m=>m[2]).find(n=>!known.has(n)&&!(!py&&cppKnows(n))&&!(py&&n.includes('.'))&&!own.has(n.split('.')[0])&&!/\.(clearDisplay|display|drawPixel|drawFastHLine|drawFastVLine|drawLine|drawRect|drawRoundRect|fillRect|fillRoundRect|fillScreen|drawCircle|fillCircle|invertDisplay|setTextSize|setTextColor|println|getCursorX|getCursorY|width|height|dim|fill|show|Color|setPixelColor|init|backlight|clear|setCursor|print|setBrightness|showNumberDec|on|off|attach|write|scan|read_temp|convert_temp|duty|duty_ns|duty_u16|value|measure|temperature|humidity|format|high|low|begin|readTemperature|readHumidity)$/.test(n))
 row.classList.toggle('unknown',!!name)
 $('lines').children[i].title=name?name+' · fonction non reconnue dans ce fichier':''
 })
}
function installEditorTools(){
 installDebugger()
 code.addEventListener('input',lint)
 lint()
 document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key==='f'&&e.target===code){e.preventDefault();replacePanel()}
 })
}
// Archive ZIP sans compression. Chaque entrée garde son nom de fichier.
function sourceZip(sources){
 const chunks=[],entries=[],enc=new TextEncoder()
 let offset=0
 const nums=(...values)=>new Uint8Array(values.flatMap(([n,v])=>Array.from({length:n},(_,i)=>(v>>>(8*i))&255)))
 const u=v=>[2,v],l=v=>[4,v]
 for(const [name,value] of Object.entries(sources)){
 const nameBytes=enc.encode(name),data=value instanceof Uint8Array?value:enc.encode(value)
 let crc=0xffffffff
 for(const x of data){crc^=x;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const fields=[u(20),u(2048),u(0),u(0),u(33),l(~crc),l(data.length),l(data.length),u(nameBytes.length),u(0)]
 const head=nums(l(0x04034b50),...fields)
 chunks.push(head,nameBytes,data)
 entries.push(nums(l(0x02014b50),u(20),...fields,u(0),u(0),u(0),l(0),l(offset)),nameBytes)
 offset+=head.length+nameBytes.length+data.length
 }
 const count=entries.length/2
 return new Blob([...chunks,...entries,nums(l(0x06054b50),u(0),u(0),u(count),u(count),l(entries.reduce((n,c)=>n+c.length,0)),l(offset),u(0))],{type:'application/zip'})
}
function zipCode(){saveFile();download(sourceZip({...files,...Object.fromEntries(parts.filter(p=>p.source).map(p=>['cartes/'+tag(p)+'.ino',p.source]))}),'zip')}

// Renommage d'une source. Seules les inclusions et imports reconnus changent, le reste est signalé.
function renameReferences(sources,old,name){
 const rx=s=>s.replace(/[.*+?^${}()|[\]\\-]/g,'\\$&')
 const stem=f=>f.replace(/\.\w+$/,''),oldBase=stem(old),newBase=stem(name)
 const py=f=>f.endsWith('.py'),same=py(old)===py(name)
 const include=new RegExp('(#\\s*include\\s*")'+rx(old)+'"','g'),mention=new RegExp('(^|[^\\w])'+rx(oldBase)+'(?![\\w])')
 const next={},updated=[],check=[]
 for(const [file,source] of Object.entries(sources)){
  const target=file===old?name:file
  // « import capteur » sans alias impose aussi « capteur.fonction() ».
  const plain=py(file)&&new RegExp('^\\s*import\\s+(?:\\w+\\s*,\\s*)*'+rx(oldBase)+'\\s*(?:,|#|$)','m').test(source)
  next[target]=source.split('\n').map((line,i)=>{
   let out=line
   if(same&&!py(old)&&!py(file))out=out.replace(include,'$1'+name+'"')
   if(same&&py(old)&&py(file)){
    out=out.replace(new RegExp('^(\\s*from\\s+)'+rx(oldBase)+'(\\s+import\\b)'),'$1'+newBase+'$2')
    if(/^\s*import\s/.test(out))out=out.replace(new RegExp('\\b'+rx(oldBase)+'\\b','g'),newBase)
    else if(plain)out=out.replace(new RegExp('\\b'+rx(oldBase)+'\\.','g'),newBase+'.')
   }
   if(out!==line)updated.push({file:target,line:i+1})
   else if(line.includes(old)||mention.test(line))check.push({file:target,line:i+1,text:line.trim().slice(0,70)})
   return out
  }).join('\n')
 }
 return {files:next,updated,check}
}
function renameReport(old,name,{updated,check}){
 const row=(r,i,kind)=>`<button class="filePick" data-${kind}="${i}">${icon('code')}<span><b>${esc(r.file)} · ligne ${r.line}</b>${r.text?'<small>'+esc(r.text)+'</small>':''}</span></button>`
 panel('Fichier renommé',note(old+' devient '+name+'.')+
  (updated.length?'<h3>'+updated.length+' référence'+(updated.length>1?'s':'')+' mise'+(updated.length>1?'s':'')+' à jour</h3>'+updated.map((r,i)=>row(r,i,'done')).join(''):note('Aucune inclusion ni import à modifier.'))+
  (check.length?'<h3>'+check.length+' ligne'+(check.length>1?'s':'')+' à vérifier</h3>'+note('Ces lignes citent encore l’ancien nom : commentaire, texte ou inclusion avec <>. Elles n’ont pas été modifiées.')+check.map((r,i)=>row(r,i,'todo')).join(''):'')+
  action('renameDone','Fermer','check','primary'),true)
 $('renameDone').onclick=closePanel
 $('popup').querySelector('section').onclick=e=>{
  const btn=e.target.closest('[data-done],[data-todo]')
  if(!btn)return
  const r=btn.dataset.done!=null?updated[+btn.dataset.done]:check[+btn.dataset.todo]
  closePanel();switchFile(r.file)
  const start=code.value.split('\n').slice(0,r.line-1).reduce((n,s)=>n+s.length+1,0)
  code.focus();code.setSelectionRange(start,start+code.value.split('\n')[r.line-1].length)
 }
}
function manageFiles(){
 saveFile()
 panel('Fichiers du programme',pick('pathPick','Source',Object.keys(files),activeFile)+input('renamed','Nouveau nom',activeFile)+pair(action('renameFile','Renommer','pen'),action('archiveFile','Archiver','box'))+
 note('Les fichiers principaux restent dans le projet. Une version est créée avant toute modification. Un changement de nom met à jour les #include "…" et les imports Python reconnus, puis liste les lignes à vérifier.')+
 input('uploadCode','Importer des fichiers locaux','','file','accept=".ino,.py,.cpp,.h" multiple')+
 check('overwriteCode','Autoriser le remplacement des fichiers de même nom')+action('importCode','Importer et ouvrir','download','primary')+action('listFiles','Voir les fichiers','code'))
 const valid=name=>/^[a-zA-Z0-9_-]{1,60}\.(py|ino|cpp|h)$/.test(name)
 $('pathPick').onchange=()=>{
 const locked=['main.py','sketch.ino'].includes(val('pathPick'))
 $('renamed').value=val('pathPick')
 for(const id of ['renamed','renameFile','archiveFile'])$(id).disabled=locked
 }
 $('pathPick').onchange()
 function update(next,file){
 if(!checkpoint('Avant modification des sources'))return false
 halt();files=next;activeFile=file;code.value=files[file];fileLabels();syntax();lint();save();closePanel()
 return true
 }
 $('renameFile').onclick=()=>{
 const name=val('renamed').trim(),old=val('pathPick')
 if(!valid(name)||Object.hasOwn(files,name))return notice('Choisis un nom libre en .py, .ino, .cpp ou .h, sans espaces.')
 const result=renameReferences(files,old,name)
 if(update(result.files,name))renameReport(old,name,result)
 }
 $('archiveFile').onclick=()=>{
 const next={...files},old=val('pathPick')
 delete next[old]
 update(next,old===activeFile?(isPy()?'main.py':'sketch.ino'):activeFile)
 }
 $('importCode').onclick=async()=>{
 const selected=[...$('uploadCode').files]
 if(!selected.length)return notice('Sélectionne les fichiers à importer.')
 const next={...files}
 const btn=$('importCode'),overwrite=$('overwriteCode').checked
 try{
 let total=0
 for(const file of selected){
 total+=file.size
 if(!valid(file.name)||file.size>=250000||total>2500000)throw Error('Vérifie le nom, le format et la taille de chaque source (moins de 250 ko).')
 if(Object.hasOwn(next,file.name)&&!overwrite)throw Error(file.name+' existe déjà. Coche la case pour le remplacer.')
 next[file.name]=await file.text()
 }
 if(btn.isConnected&&$('popup').open)update(next,selected[0].name)
 }catch(err){notice(err.message)}
 }
 $('listFiles').onclick=()=>$('file').click()
}
function pinStatePanel(){
 const cpu=controller()
 if(!cpu||!vm)return toast('Démarre la simulation pour examiner les broches.')
 if(running)$('run').click()
 const rows=pins[cpu.type].filter(p=>p.num!=null).map(p=>{
 const v=io.voltage(cpu.id+':'+p.id),mode=io.modes[p.num]
 const state=v==null?'Z':v>logicVoltage()/2?'HIGH':'LOW'
 return '<tr><th>'+esc(p.name)+'</th><td>'+(['Entrée','Sortie','Pull-up','Pull-down'][mode]||'Libre')+'</td><td>'+state+'</td><td>'+(v==null?'—':v.toFixed(2)+' V')+'</td></tr>'
 })
 panel('État des broches · pause',note('Carte active · '+catalog[cpu.type].name+' · '+Math.round(vm.now)+' ms. Z indique une broche flottante.')+action('resumeCPU','Reprendre','play','primary')+'<table><tr><th>Broche</th><th>Mode</th><th>État</th><th>Tension</th></tr>'+rows.join('')+'</table>',true)
 $('resumeCPU').onclick=()=>{closePanel();$('run').click()}
}
