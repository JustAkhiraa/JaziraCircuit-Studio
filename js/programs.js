const pyExample=`from machine import Pin
from time import sleep_ms

led = Pin(4, Pin.OUT)
bouton = Pin(18, Pin.IN, Pin.PULL_UP)

while True:
    if bouton.value() == 0:
        led.value(1)
        print("LED allumée")
    else:
        led.value(0)
    sleep_ms(50)`
let files={'sketch.ino':initialCode,'main.py':pyExample},activeFile='sketch.ino'
let enabledLibs=['Servo','DHT','OLED','RFID','Sonar']
const isPy=()=>activeFile.endsWith('.py')
function saveFile(){files[activeFile]=code.value}
function switchFile(name){
 if(typeof firmware7!=='undefined'&&firmware7)setFirmware(null)
 halt()
 saveFile()
 activeFile=name
 code.value=files[name]
 code.setSelectionRange(0,0)
 $('editor').scrollTop=0
 syntax();fileLabels();save();lint()
}
function fileLabels(){
 $('file').innerHTML='<b>'+(isPy()?'Py':'C++')+'</b><span>'+escapeText(activeFile)+'</span>'+icon('down')
 $('language').value=isPy()?'py':'ino'
 if($('quickLang'))$('quickLang').textContent=isPy()?'→ Arduino':'→ MicroPython'
}
function programs(){
 $('libs').insertAdjacentHTML('beforebegin',b('quickLang','Changer de langage · chaque programme garde son propre code','',''))
 $('quickLang').onclick=()=>switchFile(isPy()?'sketch.ino':'main.py')
 $('language').outerHTML='<select id="language" aria-label="Langage"><option value="ino">C++ (Arduino)</option><option value="py">MicroPython</option></select>'
 $('language').onchange=e=>switchFile(e.target.value==='py'?'main.py':'sketch.ino')
 $('file').onclick=()=>{
 const d=popup('Fichiers du projet',Object.keys(files).map((name,i)=>`<button class="filePick" data-index="${i}">${icon('code')}${escapeText(name)}${name===activeFile?icon('check'):''}</button>`).join(''))
 d.querySelector('section').insertAdjacentHTML('beforeend',action('manageFiles','Gérer ou importer des sources','layers'))
 $('manageFiles').onclick=manageFiles
 d.querySelectorAll('button.filePick').forEach(el=>el.onclick=()=>{
 d.close();switchFile(Object.keys(files)[el.dataset.index])
 })
 }
 $('addFile').onclick=()=>{
 const d=popup('Nouveau fichier','<form id="newFile" class="row"><input id="filename" placeholder="capteur.h" required maxlength="45" aria-label="Nom de fichier"><button class="action">Créer</button></form><p id="fileNote">Formats acceptés : .ino, .h, .cpp et .py.</p>')
 $('filename').focus()
 $('newFile').onsubmit=e=>{
 e.preventDefault()
 let name=$('filename').value.trim()
 if(!/^[a-zA-Z0-9_-]+\.(ino|h|cpp|py)$/.test(name)||Object.hasOwn(files,name)){
 $('fileNote').textContent='Choisis un nom unique, sans espaces, avec son extension.'
 return
 }
 files[name]='';d.close();switchFile(name);code.focus()
 }
 }
 $('libs').onclick=()=>{
 const libs={Servo:'servoWrite(broche, angle)',DHT:'temperature() · humidity()',OLED:'display("Bonjour") · drawPixel(x,y,1)',RFID:'badge()',Sonar:'distance()'}
 const d=popup('Bibliothèques simulées',Object.entries(libs).map(([name,label])=>`<label class="lib"><input type="checkbox" value="${name}" ${enabledLibs.includes(name)?'checked':''}><span>${name}<small>${label}</small></span></label>`).join('')+'<p>Ces fonctions locales agissent sur les modules du montage. Elles utilisent une syntaxe simplifiée.</p>'+(typeof librariesPanel==='function'?action('libsReal','Versions et dépendances pour une vraie carte','layers'):''))
 if($('libsReal'))$('libsReal').onclick=librariesPanel
 d.querySelector('section').onchange=()=>{enabledLibs=[...d.querySelectorAll('input:checked')].map(e=>e.value);halt();save()}
 }
 $('editor').insertAdjacentHTML('beforeend','<div id="suggest" hidden></div>')
 code.addEventListener('input',()=>{saveFile();suggest()})
 code.addEventListener('blur',()=>{$('suggest').hidden=true})
 code.addEventListener('keydown',e=>{
 if(e.ctrlKey&&e.key===' '){e.preventDefault();suggest(true);return}
 const box=$('suggest')
 if(box.hidden)return
 let idx=[...box.children].findIndex(x=>x.classList.contains('chosen'))
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
 e.preventDefault()
 box.children[idx].classList.remove('chosen')
 box.children[(idx+(e.key==='ArrowDown'?1:-1)+box.children.length)%box.children.length].classList.add('chosen')
 }else if(['Tab','Enter'].includes(e.key)){
 e.preventDefault();e.stopImmediatePropagation();box.children[idx].click()
 }else if(e.key==='Escape'){box.hidden=true;e.stopPropagation()}
 else if(e.key.startsWith('Arrow'))box.hidden=true
 },true)
 fileLabels()
}
function suggest(force=false){
 const box=$('suggest'),before=code.value.slice(0,code.selectionStart)
 const prefix=before.match(/[a-zA-Z_.]+$/)?.[0]||''
 const items=(isPy()?'Pin Pin.OUT Pin.IN Pin.PULL_UP sleep_ms print ticks_ms while PWM I2C len':'pinMode digitalWrite digitalRead analogWrite analogRead Serial.begin Serial.print Serial.println Serial.available Serial.read Serial.readString delay millis OUTPUT INPUT INPUT_PULLUP HIGH LOW').split(' ')
 const pinCall=before.match(/(pinMode|digitalRead|digitalWrite|analogRead|analogWrite|Pin)\(\s*$/)
 const free=pinCall?freePins(pinCall[1]):[]
 const choices=free.length?free:items.concat(['random','randomSeed','screenAt','screenCell','readPart','pixelAt','wifiConnected','temperature','humidity','servoWrite','display','drawPixel','clearDisplay','distance','badge']).filter(s=>s.toLowerCase().startsWith(prefix.toLowerCase())&&s!==prefix).slice(0,6)
 box.hidden=(!force&&!free.length&&prefix.length<2)||!choices.length
 if(box.hidden)return
 box.innerHTML=choices.map((s,i)=>'<button class="'+(i?'':'chosen')+'">'+s+'</button>').join('')
 const line=$('highlight').children[before.split('\n').length-1]
 const r=line.getBoundingClientRect()
 box.style.top=Math.max(0,Math.min(innerHeight-box.offsetHeight-10,r.bottom+3))+'px'
 box.style.left=Math.min(innerWidth-box.offsetWidth-5,r.left+Math.min(110,before.split('\n').at(-1).length*6))+'px'
 for(const btn of box.children){
 btn.onmousedown=e=>e.preventDefault()
 btn.onclick=()=>{
 code.setRangeText(btn.textContent,code.selectionStart-prefix.length,code.selectionEnd,'end')
 code.dispatchEvent(new Event('input'));box.hidden=true;code.focus()
 }
 }
}
// Sous-ensemble pédagogique de MicroPython, transcrit vers le même arbre.
function pythonSource(text){
 if(/^async def /m.test(text))return cooperativeSource(text)
 if(typeof convertPython==='function'&&!/^def /m.test(text))return convertPython(text)
 const functions=[]
 text=text.replace(/^def (\w+)\(([^)]*)\):\s*\n((?:[ \t]+[^\n]*\n?)+)/gm,(_,name,args,body)=>{
 const operations=body.trim().split('\n').map(l=>l.trim().replace(/\bprint\(/g,'Serial.println(')+';')
 functions.push('int '+name+'('+args+'){'+operations.join(' ')+'}')
 return ''
 })

 const alias=new Map(),out=['void setup(){','Serial.begin(115200);']
 let indent=[],loop=false
 for(const [index,line] of text.split('\n').entries()){
 const s=line.trim(),spaces=line.length-line.trimStart().length
 if(!s||s.startsWith('#')||/^(from|import) /.test(s))continue
 while(indent.length&&indent.at(-1)>=spaces){out.push('}');indent.pop()}
 let m=s.match(/^(\w+)\s*=\s*Pin\((\d+)\s*,\s*Pin\.(OUT|IN)(.*)\)$/)
 if(m){alias.set(m[1],m[2]);out.push('pinMode('+m[2]+','+(m[3]==='OUT'?'OUTPUT':m[4].includes('PULL_UP')?'INPUT_PULLUP':'INPUT')+');');continue}
 if(s==='while True:'){loop=true;out.push('} void loop(){');continue}
 const exp=s.replace(/(\w+)\.value\(([^)]*)\)/g,(_,name,value)=>value?'digitalWrite('+alias.get(name)+','+value+')':'digitalRead('+alias.get(name)+')')
 .replace(/\bprint\(/g,'Serial.println(').replace(/(?:time\.)?sleep_ms\(/g,'delay(').replace(/(?:time\.)?ticks_ms\(/g,'millis(').replace(/(?:time\.)?sleep\(([^)]+)\)/g,'delay(1000*($1))').replaceAll("'",'"').replace(/\bTrue\b/g,'1').replace(/\bFalse\b/g,'0')
 if(s.startsWith('if ')&&s.endsWith(':')){indent.push(spaces);out.push('if ('+exp.slice(3,-1)+'){')}
 else if(s==='else:'){indent.push(spaces);out.push('else {')}
 else if(s.endsWith(':'))throw Object.assign(Error('Bloc Python non pris en charge.'),{line:index+1})
 else out.push(exp+';')
 }
 while(indent.length){indent.pop();out.push('}')}
 out.push('}')
 if(!loop)out.push('void loop(){delay(1000);}')
 return [...functions,...out].join('\n')
}
// Versions du cœur Arduino ESP32 pris pour modèle (3.3.12) et de sa bibliothèque ESP-IDF (5.5.5).
const espVersion=(major,minor,patch,name)=>({[name+'_MAJOR']:major,[name+'_MINOR']:minor,[name+'_PATCH']:patch,[name]:major<<16|minor<<8|patch,[name+'_VAL(a,b,c)']:'(((a) << 16) | ((b) << 8) | (c))'})
const espVersions={...espVersion(3,3,12,'ESP_ARDUINO_VERSION'),...espVersion(5,5,5,'ESP_IDF_VERSION')}
// Symboles connus du préprocesseur : #ifdef ESP32, #if defined(ARDUINO_ARCH_AVR)…
function cppDefines(t=controller()?.type||''){
 const avr=['uno','nano','mega','tiny','latte','delta'].includes(t)
 // Formats de printf d'inttypes.h, et famille de la puce pour les #if des exemples.
 const formats={PRIu8:'"u"',PRIu16:'"u"',PRIu32:'"lu"',PRIi32:'"li"',PRId32:'"ld"',PRIx32:'"lx"',PRIX32:'"lX"'}
 const chip=/^(?:s3|x3)/.test(t)?'S3':/^s2/.test(t)?'S2':/^(?:c3|xC3)$/.test(t)?'C3':/^(?:c6|xC6)$/.test(t)?'C6':/^(?:c2|c5|h2|p4)$/.test(t)?t.toUpperCase():/^esp/.test(t)?'':null
 // Date de compilation, écrite comme par le compilateur : « Jan  5 2026 ».
 const day=new Date(),stamp=[day.getHours(),day.getMinutes(),day.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':')
 const born={__DATE__:'"'+'JanFebMarAprMayJunJulAugSepOctNovDec'.substr(day.getMonth()*3,3)+' '+String(day.getDate()).padStart(2)+' '+day.getFullYear()+'"',__TIME__:'"'+stamp+'"',__FILE__:'"sketch.ino"'}
 return {ARDUINO:10819,...born,...formats,...(avr?{__AVR__:1,ARDUINO_ARCH_AVR:1,F_CPU:'16000000L',...(typeof avrDefines==='undefined'?{}:avrDefines)}:t.startsWith('pico')?{ARDUINO_ARCH_RP2040:1}:t.startsWith('stm')?{ARDUINO_ARCH_STM32:1}:{ESP32:1,ARDUINO_ARCH_ESP32:1,...espVersions,...(chip==null?{}:{['CONFIG_IDF_TARGET_ESP32'+chip]:1})}),...(t==='uno'||t==='nano'?{__AVR_ATmega328P__:1}:{}),...(t==='mega'?{__AVR_ATmega2560__:1}:{}),...(t==='latte'||t==='delta'?{__AVR_ATmega32U4__:1}:{}),...(t==='tiny'?{__AVR_ATtiny85__:1}:{})}
}
function executable(){
 saveFile()
 if(isPy()){
 // PyMini exécute le vrai Python ; la traduction ci-dessous reste en secours.
 if(typeof micropython==='function'&&pyminiReady(files))return micropython(files)
 const text=((files['boot.py']?files['boot.py']+'\n':'')+files['main.py']).replace(/^import (\w+)\s*$/gm,(s,name)=>files[name+'.py']??s).replace(/^from (\w+) import \*\s*$/gm,(s,name)=>files[name+'.py']??s)
 return pythonSource(Object.keys(files).filter(k=>k.endsWith('.py')&&k!=='main.py').reduce((s,k)=>s.replaceAll(k.slice(0,-3)+'.',''),text))
 }
 return cppSource(files,controller()?.type||'')
}
// Programme d'une carte secondaire : même lecture que la carte active, en C++ ou en MicroPython.
function boardProgram(p){
 const text=p.source||'void setup(){}\nvoid loop(){delay(10);}'
 return p.python?micropython({'main.py':text}):cppSource({'sketch.ino':text},p.type)
}
const libraryHeader=path=>typeof kitHeads!=='undefined'&&Object.hasOwn(kitHeads,path)||typeof imitated!=='undefined'&&(Object.hasOwn(imitated,path)||plainHeaders.has(path.split('/')[0].replace(/\.h$/,''))||Object.values(coreHeaders).some(l=>l.includes(path.split('/')[0].replace(/\.h$/,''))))
// Place d'une ligne du texte assemblé dans les fichiers du projet. Les derniers textes suffisent.
const sourcePlaces=new Map()
function placeOf(source,line){const rows=sourcePlaces.get(source);return rows?rows[line-1]||rows.at(-1):{file:'sketch.ino',line}}
function cppSource(files,type){
 const seen=new Set(),rows=[]
 function expand(name){
 if(seen.has(name))return []
 seen.add(name)
 return files[name].split('\n').flatMap((text,k)=>{
 const found=text.match(/^\s*#\s*include\s+"([^"]+)"/)
 if(found&&Object.hasOwn(files,found[1]))return expand(found[1])
 rows.push({file:name,line:k+1})
 // Comme le compilateur : un fichier absent du projet est cherché parmi les bibliothèques.
 // S'il n'y est pas non plus, le préprocesseur le dira, sauf dans une partie écartée par un #if.
 return found&&libraryHeader(found[1])?[text.replace('"'+found[1]+'"','<'+found[1]+'>')]:[text]
 })
 }
 const plain=text=>typeof cppPreprocess==='function'?cppPreprocess(text,{...cppDefines(type),...typeof airDefines==='function'?airDefines(text):{},...typeof kitDefines==='function'?kitDefines(text,type):{}},false,rows):text.replace(/^\s*#include\s+<[^>]+>/gm,'').replace(/^[ \t]*#define[ \t]+(\w+)[ \t]+([^/\n]+?)[ \t]*(?=\/\/|$)/gm,'const int $1=$2;')
 const screen=typeof tftSetup==='function'?tftSetup(files):''
 const names=Object.keys(files),all=['sketch.ino',...names.filter(n=>n.endsWith('.ino')&&n!=='sketch.ino'),...names.filter(n=>/\.(?:cpp|c)$/.test(n))].flatMap(expand).join('\n')
 let ready;try{ready=plain(all)}catch(e){if(e.line)e.place=rows[e.line-1];throw e}
 const source=(typeof adaptRfid==='function'?adaptRfid:t=>t)(ready)+screen+(typeof kitNote==='function'?kitNote(all):'')
 if(sourcePlaces.size>7)sourcePlaces.delete(sourcePlaces.keys().next().value)
 sourcePlaces.set(source,rows)
 return source
}
