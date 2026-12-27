// Bibliothèques du projet (point 57) : versions choisies et dépendances en cascade, montrées avant toute installation.
// Le studio n'installe rien : il prépare libraries.txt et la commande pour une vraie carte. Index local, sans connexion.
const libraryKey=name=>Object.keys(libraryIndex).find(k=>k.toLowerCase()===String(name).trim().toLowerCase())
const coreHeaders={esp:'Wire SPI WiFi Preferences EEPROM SD SD_MMC FS LittleFS SPIFFS WebServer HTTPClient HTTPUpdate Update Ticker Zigbee ZigbeeCore ZigbeeEP OThread OThreadCLI OThreadCLI_Util OThreadUDP OThreadCoAP OThreadScan OThreadDNSSD BLEDevice BLEServer BLEUtils BLEClient BLEScan BLEAdvertisedDevice BLE2901 BLE2902 DNSServer ESPmDNS ArduinoOTA AsyncUDP Network NetworkClientSecure WiFiClientSecure WiFiUdp USB BluetoothSerial Ethernet ESP_I2S esp_now esp_sleep esp_pm esp_system esp_task_wdt esp_timer esp_err esp_mac rom esp_sntp esp_wifi sntp driver soc freertos'.split(' '),avr:'Wire SPI EEPROM HID SoftwareSerial avr util'.split(' '),pico:'Wire SPI EEPROM WiFi LittleFS WebServer HTTPClient Updater pico hardware'.split(' ')}
const plainHeaders=new Set('Arduino stdio stdlib stdint stdbool string math time sys ctype limits'.split(' '))
// Ce que le studio sait imiter, par fichier d'en-tête.
const imitated={'LowPower.h':'veille des cartes AVR','Keypad.h':'clavier matriciel, vraiment balayé','Bounce2.h':'boutons sans rebonds','Stepper.h':'moteur pas à pas, quatre fils','AccelStepper.h':'moteurs pas à pas avec accélération','MultiStepper.h':'plusieurs moteurs ensemble','Encoder.h':'encodeur rotatif','Ticker.h':'actions répétées sur ESP32','OneWire.h':'bus à un fil et sondes DS18B20','DallasTemperature.h':'sondes de température DS18B20','HX711.h':'capteur de poids','RTClib.h':'horloges DS1307 et DS3231, dates','Adafruit_MPU6050.h':'accéléromètre et gyroscope MPU6050','Adafruit_BMP085.h':'pression et température BMP180','IRremote.h':'réception infrarouge, code NEC','IRremote.hpp':'réception infrarouge, code NEC','FastLED.h':'rubans et modules à LED RVB','LedControl.h':'matrices et chiffres MAX7219','MD_MAX72xx.h':'matrices MAX7219','Zigbee.h':'réseau Zigbee simulé','OThread.h':'réseau Thread simulé','OThreadCLI.h':'commandes d’OpenThread, les plus courantes','OThreadCLI_Util.h':'commandes d’OpenThread, les plus courantes','OThreadUDP.h':'messages UDP sur Thread','OThreadCoAP.h':'demandes CoAP sur Thread, sans chiffrement DTLS','OThreadScan.h':'recherche de réseaux Thread','Servo.h':'Servo','ESP32Servo.h':'Servo','DHT.h':'DHT11 et DHT22','DHT_U.h':'DHT11 et DHT22','LiquidCrystal_I2C.h':'écran LCD','LiquidCrystal.h':'écran LCD','TM1637Display.h':'afficheur TM1637','Adafruit_NeoPixel.h':'LED RVB','Adafruit_SSD1306.h':'écran OLED','Adafruit_GFX.h':'dessins des écrans','Adafruit_ILI9341.h':'écran couleur ILI9341','TFT_eSPI.h':'écran couleur ILI9341, grandes polices remplacées','Adafruit_FT6206.h':'écran tactile','Adafruit_Sensor.h':'avec le DHT','Wire.h':'bus I²C','SPI.h':'bus SPI','SD.h':'fichiers de la carte microSD','FS.h':'fichiers de la carte','LittleFS.h':'fichiers gardés dans l’ESP32','SPIFFS.h':'fichiers gardés dans l’ESP32','HTTPClient.h':'demandes HTTP du réseau simulé','WebServer.h':'pages servies par la carte','PubSubClient.h':'échanges MQTT simulés','WiFiUdp.h':'messages UDP simulés','ArduinoJson.h':'documents JSON','ESPAsyncWebServer.h':'serveur web asynchrone','AsyncTCP.h':'avec ESPAsyncWebServer','WebSocketsClient.h':'client WebSocket simulé','WebSocketsServer.h':'serveur WebSocket simulé','MFRC522.h':'numéro et mémoire des badges RC522','NTPClient.h':'heure par Internet, simulée','WiFiClientSecure.h':'liaisons https simulées, sans vrai chiffrement','ESPmDNS.h':'noms en .local','esp_now.h':'messages directs entre cartes','WiFi.h':'réseau local simulé','WiFiMulti.h':'réseau local simulé','esp_sleep.h':'veille des ESP32','Preferences.h':'mémoire de l’ESP32','EEPROM.h':'EEPROM'}
const boardArch=t=>['uno','nano','mega','tiny','latte','delta'].includes(t)?'avr':/^pico/.test(t||'')?'rp2040':/^stm/.test(t||'')?'stm32':'esp32'
const versionParts=v=>String(v).match(/\d+/g)?.slice(0,3).map(Number)||[0]
function compareVersions(a,b){const x=versionParts(a),y=versionParts(b);for(let i=0;i<3;i++){const d=(x[i]||0)-(y[i]||0);if(d)return Math.sign(d)}return 0}
// Contrainte de l'index : « >=1.2.9 && <2.0.0 », « =1.0.6 », « ^2.1.0 », ou rien.
function versionFits(v,rule){
 return String(rule||'').split('||').some(any=>any.split('&&').every(part=>{
  const m=part.trim().match(/^(>=|<=|>|<|=|\^|~|!=)?\s*(\d[\w.]*)$/);if(!m)return !part.trim()
  const c=compareVersions(v,m[2]),x=versionParts(v),y=versionParts(m[2])
  return {'>=':c>=0,'<=':c<=0,'>':c>0,'<':c<0,'!=':c!==0,'^':c>=0&&x[0]===y[0],'~':c>=0&&x[0]===y[0]&&(x[1]||0)===(y[1]||0)}[m[1]]??c===0
 }))
}
// libraries.txt : une bibliothèque par ligne, « Nom » ou « Nom@version ».
function parseLibraryList(text){
 return String(text||'').split('\n').map(l=>l.replace(/#.*$/,'').trim()).filter(Boolean).map(l=>{const i=l.lastIndexOf('@');return i>0?{name:l.slice(0,i).trim(),version:l.slice(i+1).trim()}:{name:l,version:''}})
}
// #include du programme : fichier du projet, cœur de la carte, bibliothèque connue ou inconnue.
function sketchHeaders(sources,board){
 const seen=new Map(),arch=boardArch(board),core=coreHeaders[arch==='avr'?'avr':arch==='rp2040'?'pico':'esp']
 for(const [file,text] of Object.entries(sources))if(!file.endsWith('.py'))for(const m of text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'').matchAll(/^\s*#\s*include\s*[<"]([^>"]+)[>"]/gm)){
  const header=m[1],stem=header.replace(/\.h(?:pp)?$/,'').split('/')[0]
  if(seen.has(header)||Object.hasOwn(sources,header)||plainHeaders.has(stem))continue
  const lib=Object.keys(libraryIndex).find(k=>libraryIndex[k].h.includes(header))
  seen.set(header,{header,lib:core.includes(stem)?null:lib||null,core:core.includes(stem),known:core.includes(stem)||!!lib,imitated:imitated[header]||''})
 }
 return [...seen.values()]
}
// Plan complet : version retenue pour chaque bibliothèque, qui la demande, et problèmes à régler avant d'installer.
function libraryPlan(sources,list,board){
 const headers=sketchHeaders(sources,board),arch=boardArch(board),wanted=new Map(),issues=[],asked=new Map()
 for(const item of parseLibraryList(list)){const k=libraryKey(item.name);if(k)asked.set(k,item.version);else issues.push({level:'info',text:item.name+' : absente de l’index local. Le studio la garde dans la liste, sans connaître ses dépendances.',name:item.name,version:item.version})}
 const add=(name,by,rule='')=>{
  const k=libraryKey(name);if(!k){issues.push({level:'warn',text:by+' demande '+name+', absente de l’index local.',name});return}
  const old=wanted.get(k);if(old){old.by.push(by);if(rule)old.rules.push([rule,by]);return}
  wanted.set(k,{name:k,by:[by],rules:rule?[[rule,by]]:[],direct:false})
 }
 for(const h of headers)if(h.lib)add(h.lib,'#include <'+h.header+'>')
 for(const k of asked.keys())if(!wanted.has(k))add(k,'liste du projet')
 for(const w of wanted.values())w.direct=true
 // Chaque passage choisit les versions, puis ajoute les dépendances ; on s'arrête quand plus rien ne change.
 for(let pass=0;pass<20;pass++){
  const size=wanted.size
  for(const w of wanted.values()){
   const all=libraryIndex[w.name].v,fixed=asked.get(w.name)
   const entry=fixed?all.find(([v])=>compareVersions(v,fixed)===0):all.find(([v])=>w.rules.every(([r])=>versionFits(v,r)))
   w.version=fixed||entry?.[0]||all[0][0];w.fixed=!!fixed;w.known=!!entry;w.latest=all[0][0];w.needs=(entry||all[0])[1].map(d=>[libraryKey(d[0])||d[0],d[1]])
  }
  for(const w of [...wanted.values()])for(const [dep,rule] of w.needs){const d=wanted.get(dep);if(d?.by.includes(w.name))continue;add(dep,w.name,rule)}
  if(wanted.size===size)break
 }
 for(const w of wanted.values()){
  for(const [rule,by] of w.rules)if(!versionFits(w.version,rule))issues.push({level:'error',text:by+' demande '+w.name+' '+rule+', mais la version '+w.version+' est choisie.'})
  if(w.fixed&&!w.known)issues.push({level:'warn',text:w.name+' '+w.version+' : version absente de l’index local (dernière connue : '+w.latest+').'})
  const a=libraryIndex[w.name].arch;if(!a.includes('*')&&!a.some(x=>x.toLowerCase().startsWith(arch.slice(0,5))))issues.push({level:w.name==='Servo'&&arch==='esp32'?'error':'warn',text:w.name+' n’annonce pas cette carte.'+(w.name==='Servo'&&arch==='esp32'?' Sur ESP32, utilise ESP32Servo.':' À vérifier avant d’installer.')})
 }
 for(const h of headers)if(!h.known)issues.push({level:'warn',text:h.header+' : bibliothèque inconnue de l’index local. Ajoute son nom à la main.'})
 // Dépendances d'abord, puis les bibliothèques demandées par le programme.
 const order=[],visit=w=>{if(order.includes(w)||w.busy)return;w.busy=true;for(const [d] of w.needs)if(wanted.has(d))visit(wanted.get(d));delete w.busy;order.push(w)}
 for(const w of wanted.values())visit(w)
 const extra=issues.filter(i=>i.name&&i.version!==undefined).map(i=>({name:i.name,version:i.version}))
 return {headers,items:order,issues,text:[...order.map(w=>w.name+'@'+w.version),...extra.map(e=>e.name+(e.version?'@'+e.version:''))].join('\n')+(order.length+extra.length?'\n':'')}
}
const installCommand=plan=>plan.items.length?'arduino-cli lib install --no-deps '+plan.items.map(w=>'"'+w.name+'@'+w.version+'"').join(' '):''
function librariesPanel(){
 saveFile()
 const board=controller()?.type,plan=libraryPlan(files,lab.libraries||'',board),known=new Set(plan.items.map(w=>w.name))
 let body=note('Bibliothèques demandées par le programme, avec celles dont elles ont besoin. Le studio n’installe rien : il prépare la liste pour une vraie carte.')
 if(!plan.headers.length&&!plan.items.length)body+=note('Aucune bibliothèque pour l’instant. Écris #include dans le programme, ou ajoute un nom plus bas.')
 if(plan.issues.length)body+='<ul class="libIssues">'+plan.issues.map(i=>'<li class="'+i.level+'">'+(i.level==='error'?'À régler · ':i.level==='warn'?'À vérifier · ':'')+esc(i.text)+'</li>').join('')+'</ul>'
 if(plan.items.length)body+='<h3>À installer sur une vraie carte · '+plan.items.length+'</h3><div class="libList">'+plan.items.slice().reverse().map(w=>{
  const all=libraryIndex[w.name].v.map(([v])=>v),list=all.includes(w.version)?all:[w.version,...all],sim=libraryIndex[w.name].h.map(h=>imitated[h]).find(Boolean)
  return '<div class="libRow"><div><b>'+esc(w.name)+'</b><small>'+esc((w.direct?'Demandée par ':'Nécessaire à ')+[...new Set(w.by)].join(', '))+'</small><small>'+(sim?'Imitée dans le studio : '+esc(sim):w.direct?'Pas imitée dans le studio':'Utile seulement sur une vraie carte')+'</small></div><label>Version<select data-lib="'+esc(w.name)+'"><option value="">Automatique · '+esc(w.fixed?w.latest:w.version)+'</option>'+list.map(v=>'<option value="'+esc(v)+'"'+(w.fixed&&v===w.version?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label></div>'
 }).join('')+'</div>'
 const core=plan.headers.filter(h=>h.core);if(core.length)body+=note('Déjà fournies avec la carte : '+core.map(h=>h.header).join(', ')+'.')
 body+='<div class="pair">'+pick('libAdd','Ajouter une bibliothèque',[['','Choisir…'],...Object.keys(libraryIndex).filter(k=>!known.has(k)).sort((a,b)=>a.localeCompare(b,'fr'))],'')+'<div class="libGo">'+action('libPut','Ajouter à la liste','plus')+'</div></div>'
 if(plan.items.length){
  body+='<label>Commande pour Arduino CLI<textarea id="libCommand" rows="3" readonly>'+esc(installCommand(plan))+'</textarea></label>'+pair(action('libCopy','Copier la commande','save'),action('libSave','Télécharger libraries.txt','download'))
  if(lab.libraries)body+=action('libReset','Revenir aux versions automatiques','undo')
 }
 body+=note('Index local du '+libraryIndexDate.split('-').reverse().join('/')+'. Une version plus récente peut exister.')
 panel('Bibliothèques du projet',body,true)
 // La liste du projet ne garde que les choix faits à la main.
 const keep=change=>{const map=new Map(parseLibraryList(lab.libraries).map(i=>[libraryKey(i.name)||i.name,i.version]));change(map);lab.libraries=[...map].map(([n,v])=>n+(v?'@'+v:'')).join('\n');if(!lab.libraries)delete lab.libraries;save();librariesPanel()}
 for(const s of document.querySelectorAll('[data-lib]'))s.onchange=()=>keep(map=>{const n=s.dataset.lib,direct=plan.headers.some(h=>h.lib===n)||plan.items.find(w=>w.name===n)?.by.some(b=>libraryIndex[b]);if(s.value)map.set(n,s.value);else if(direct)map.delete(n);else map.set(n,'')})
 $('libPut').onclick=()=>{const n=val('libAdd');if(!n)return notice('Choisis d’abord un nom.');keep(map=>map.set(n,map.get(n)||''))}
 if($('libCopy'))$('libCopy').onclick=async()=>{try{await navigator.clipboard.writeText(val('libCommand'));notice('Commande copiée.')}catch{$('libCommand').select();notice('Copie avec le clavier : le texte est sélectionné.')}}
 if($('libSave'))$('libSave').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([plan.text],{type:'text/plain'}));a.download='libraries.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 if($('libReset'))$('libReset').onclick=()=>{delete lab.libraries;save();librariesPanel()}
}
register('Programme','Bibliothèques du projet',librariesPanel,'layers','dépendances versions libraries.txt include installer arduino')
