function installLabTools(){
 register('Apprentissage','Montages guidés · bus et capteurs',()=>{
  const d=panel('Montages guidés',note('Chaque essai ouvre une copie indépendante. Lance la simulation puis observe la carte ou le moniteur série.')+Object.entries(lessonList).map(([k,[name,tip]])=>action('lessonProject'+k,name,'play')+note(tip)).join(''),true)
  for(const k of Object.keys(lessonList))d.querySelector('#lessonProject'+k).onclick=()=>copyProject(lessonProject(k),'')
 },'book','MAX7219 SPI MPU6050 RTC DS1307 I²C WiFi NeoPixel matrice')

 register('Programme','Programme compilé et symboles',firmwarePanel,'chip','Exécuter un firmware AVR .hex .elf Arduino Uno Nano ATmega328P binaire Intel fonctions lignes adresses')
 register('Programme','Compiler sur cet ordinateur',()=>builderPanel(),'bolt','Arduino CLI vrai compilateur erreurs versions cœur recompiler taille')
 $('file').insertAdjacentHTML('beforebegin','<button id="hexMode" hidden style="background:#fde68a;color:#402000;font-weight:bold" title="Firmware actif. Cliquer pour revenir au code.">HEX ×</button>')
 $('hexMode').onclick=()=>{halt();setFirmware(null);toast('Retour au code.')}
 code.addEventListener('input',()=>{if(loadedFirmware){halt();setFirmware(null);toast('Programme compilé retiré · le code édité sera exécuté.')}})
 register('Comparer','Modules et firmwares Wokwi',()=>window.open('Natif.html','_blank','noopener'),'wire','GPIO ESP32 C61 S31 19 profils')
 register('Comparer','Galerie et mesures Wokwi',()=>window.open('Comparaisons.html','_blank','noopener'),'wave','composants 125 tests')
 register('Comparer','Deux essais ou programmes',comparePanel,'code','VCD série diagramme réseaux montages chronologie Arduino')
 register('Comparer','Archiver un échec',()=>download(sourceZip({'montage.json':JSON.stringify(project()),'diagnostic.txt':[...previousProblems,...testsRun.map(t=>JSON.stringify(t)),vm?.log.map(l=>l.text).join('')||''].join('\n'),...files}),'zip','reproduction'),'download')
 register('Programme','Blocs reliés au texte et temps par fonction',blockPanel,'code','blocs pas à pas profilage glisser visuel scratch')
 register('Programme','EEPROM et vecteur RESET',memoryPanel,'chip','AVR hex firmware')
 register('Simulation','Paramètres physiques avancés',physicsPanel,'bolt','batterie charge tare dérive résistance bruit Schmitt micros millis')
 register('Apprentissage','Variante aléatoire du bouton Uno',randomExercise,'book','exemple Arduino broches')
 register('Apprentissage','Quiz et statistiques des dés',()=>window.open('Exemples-Uno.html#quiz','_blank','noopener'),'book')
 register('Apprentissage','Exporter les notes anonymes des tests',()=>download(new Blob(['Test;Temps en ms;Score sur 1\n'+testsRun.map((r,i)=>[i+1,r.t,+r.success].join(';')).join('\n')]),'csv','resultats'),'download')
 register('Montage','Outils de précision',precisionPanel,'wire','loupe voix lecture broches aligner fils bus règle étiquettes imprimer verso')
 register('Simulation','Commandes sur un deuxième écran',remoteControl,'play')
 stage.addEventListener('pointermove',magnify)
 stage.addEventListener('pointerleave',()=>$('pinZoom')?.remove())
}
function replayPair(source,events){
 const old=[parts,wires,io,lab,vm],down=new Set(),messages=[]
 try{
  parts=structuredClone(parts);lab=structuredClone(lab);wires=structuredClone(wires)
  io=network(down)
  vm=machine(source.replace(/^\s*#include.*$/gm,''),io)
  let prev='',index=0
  for(let t=0;t<=2000;t+=10){
   while(events[index]?.t<=t){
    const {id,key,value}=events[index++]
    if(key==='press'){if(value)down.add(id);else down.delete(id)}
    else part(id)[key]=value
    Object.assign(io,network(down,-1,io))
   }
   io.setTime(t);vm=vm.advance(t)??vm
   const signal=JSON.stringify(io.values())
   if(signal!==prev)messages.push(t+' ms '+signal)
   prev=signal
   if(vm.log.length){messages.push(...vm.log.map(v=>v.t+' ms '+v.text));vm.log=[]}
  }
  return messages
 }finally{[parts,wires,io,lab,vm]=old}
}
function comparePanel(){
 const rows=['Moniteurs série','VCD scalaires','Deux diagram.json','Programmes Arduino · 2 s']
 const area=k=>'<label>Essai '+k+'<textarea id="side'+k+'" rows="8"></textarea><input type="file" id="file'+k+'"></label>'
 panel('Comparer deux essais',pick('kind','Type de comparaison',rows)+pair(area('A'),area('B'))+'<label id="eventLine" hidden>Actions en ms · temps, identifiant, action, valeur<textarea id="ev6" rows="3"></textarea></label>'+action('doCompare','Comparer','wave','primary'),true)
 for(const x of ['A','B'])$('file'+x).onchange=async()=>{
  const file=$('file'+x).files[0]
  if(!file||file.size>3000000)return notice('Choisis un fichier de moins de 3 Mo.')
  $('side'+x).value=await file.text()
 }
 $('kind').onchange=()=>{
  const i=$('kind').selectedIndex
  $('eventLine').hidden=i!==3
  $('ev6').value=lab.events||(testButton()?'250 '+testButton().id+' press 1\n750 '+testButton().id+' press 0':'')
  $('sideB').value=''
  try{
   $('sideA').value=i===0?vm?.log.map(v=>v.text).join('')||'':i===1?makeVCD(signals,Object.keys(signals.at(-1)?.values||{}).slice(0,8)):i===2?JSON.stringify(diagramData(project(),isPy()),null,2):files['sketch.ino']
  }catch(err){$('sideA').value='';notice(err.message)}
 }
 $('kind').onchange()
 $('doCompare').onclick=()=>{
  try{
   const i=$('kind').selectedIndex
   const fn=[normalizeLog,edgesVCD,topology,s=>replayPair(s,parseSteps(val('ev6')))][i]
   notice(firstDiff(fn(val('sideA')),fn(val('sideB'))))
  }catch(err){notice(err.message)}
 }
}
function physicsPanel(){
 const settings=[
  ['internalR','Pile · résistance interne (Ω)',0,0,500],['watts','Résistance · puissance (W)',.25,.01,100],['load','Moteur et servo · charge (%)',0,0,100],['stall','Moteur bloqué (mA)',700,1,10000],['inertia','Moteur · mise en vitesse (ms)',120,1,10000],['stepMax','Pas à pas · vitesse maximale (pas/s)',800,1,100000],['ppm','DS1307 · dérive (ppm)',0,-100000,100000],['bitsDS','DS18B20 · bits',12,9,12],['warm','MQ-2 · préchauffage (s)',0,0,600],['tare','HX711 · tare (g)',0,0,50000],['noise','HX711 · bruit (g)',0,0,100]]
 panel('Paramètres physiques',note('Modèles pédagogiques. Les mesures sous charge et l’échauffement sont des estimations.')+settings.map(([k,label,d,min,max],i)=>(i%2?'':'<div class="pair">')+input('x'+k,label,lab[k]??d,'number','min="'+min+'" max="'+max+'" step="'+(k==='bitsDS'?1:'any')+'" required')+(i%2||i===settings.length-1?'</div>':'')).join('')+
  check('sch6','Seuils Schmitt à 32 % et 68 %',lab.schmitt)+check('wrap6','Débordement de millis après une seconde',lab.wrap)+check('lock6','Verrouiller les valeurs des résistances',lab.lockRes)+check('adc6','ESP32-S3 · vraie courbe de l’entrée analogique',lab.adcReal)+note('Réglage relevé sur une vraie puce : 1,65 V donne 1 990 au lieu de 2 048, et la lecture plafonne dès 3,12 V. analogReadMilliVolts() corrige la courbe. analogSetAttenuation() devient actif.')+action('apply6','Appliquer et arrêter','check','primary')+'<div id="metrics6"></div>',true)
 $('apply6').onclick=()=>{
  for(const [k] of settings)if(!$('x'+k).reportValidity())return
  for(const [k] of settings)lab[k]=+val('x'+k)
  Object.assign(lab,{schmitt:+$('sch6').checked,wrap:+$('wrap6').checked,lockRes:+$('lock6').checked,adcReal:+$('adc6').checked})
  closePanel();changed()
 }
 livePanel('metrics6',el=>el.innerHTML=(vm?.metrics||['Lance la simulation pour consulter les estimations.']).map(note).join(''))
}
function livePanel(id,fn){
 const node=$(id);fn(node)
 const timer=setInterval(()=>{if(!node.isConnected||!node.closest('dialog[open]'))clearInterval(timer);else fn(node)},150)
}
// Réglage lu au démarrage : le dire quand une simulation est en cours.
const savedForNext=text=>notice(vm?'Pris en compte au prochain démarrage : arrête la simulation, puis relance.':text)
// Bouton d'un écran qui démarre, met en pause ou reprend la simulation, et le dit.
function runButton(id){
 $(id).onclick=()=>$('run').click()
 livePanel(id,el=>{const text=running?'Pause':vm?'Reprendre':'Démarrer';if(el.dataset.t!==text){el.dataset.t=text;el.innerHTML=icon(running?'pause':'play')+'<span>'+text+'</span>'}})
}
// Valeurs gardées par la bibliothèque Preferences, et remises à zéro explicites.
function nvsRows(){
 const list=Object.entries(lab.nvs||{}).flatMap(([space,box])=>Object.entries(box).map(([k,v])=>[space,k,v]))
 return '<h3>Preferences (ESP32)</h3>'+(list.length?elTable(['Espace','Clé','Valeur'],list.map(r=>r.map(v=>esc(String(v)))))+action('nvsClear','Effacer les préférences','trash'):note('Aucune valeur. Un programme en écrit avec la bibliothèque Preferences : elles survivent au redémarrage.'))+
  '<h3>EEPROM</h3>'+(lab.eeprom?action('eeClear','Effacer l’EEPROM','trash'):'')
}
function memoryPanel(){
 panel('Mémoire du projet',note('EEPROM.read, write et update utilisent 1 024 octets. Les cases vierges valent FF.')+nvsRows()+input('memory6','Charger une image binaire','','file','accept=".bin"')+action('dump6','Exporter EEPROM','download')+input('reset6','Vérifier le vecteur RESET d’un fichier Intel HEX','','file','accept=".hex"')+note('Le contrôle décode le premier saut AVR. Pour lancer un binaire, utilise le simulateur ATmega328P.')+action('openAvr','Exécuter un firmware AVR','chip'))
 $('openAvr').onclick=firmwarePanel
 if($('nvsClear'))$('nvsClear').onclick=()=>{halt();delete lab.nvs;save();memoryPanel();toast('Préférences effacées.')}
 if($('eeClear'))$('eeClear').onclick=()=>{halt();delete lab.eeprom;save();memoryPanel();toast('EEPROM effacée.')}
 $('memory6').onchange=async()=>{
  const file=$('memory6').files[0];if(!file||file.size>1024)return notice('Image trop grande.')
  const bytes=new Uint8Array(await file.arrayBuffer());lab.eeprom=Array.from(bytes);save();notice(bytes.length+' octets chargés.')
 }
 $('dump6').onclick=()=>download(new Blob([Uint8Array.from({length:1024},(_,i)=>lab.eeprom?.[i]??255)]),'bin','EEPROM')
 $('reset6').onchange=async()=>{
  try{const file=$('reset6').files[0];if(!file||file.size>3000000)return notice('Fichier absent ou trop grand.');notice(resetVector(await file.text()))}catch(err){notice(err.message)}
 }
}
function randomExercise(){
 const data=atelierProject('bouton'),a=2+Math.floor(Math.random()*4),b=9+Math.floor(Math.random()*3)
 const cpu=n=>'cpu:'+pins.uno.find(k=>k.num===n).id
 for(const w of data.wires)for(const i of [0,1])w[i]=w[i]===cpu(8)?cpu(a):w[i]===cpu(12)?cpu(b):w[i]
 data.files['sketch.ino']=data.files['sketch.ino'].replace(/\b8\b/g,String(a)).replace(/\b12\b/g,String(b))
 data.name='Bouton D'+b+' et LED D'+a
 copyProject(data,'')
}
function precisionPanel(){
 panel('Outils de précision',note('Alt + flèche déplace la sélection de 0,8 unité. Le pas de la plaque vaut 16 unités pour 2,54 mm.')+
  check('zoom6','Loupe au pointeur',prefs.zoom6)+check('voice6','Lire les broches au survol',prefs.voice6)+check('rule6','Règle sur la première plaque',prefs.rule6)+
  action('prefs6','Appliquer','check','primary')+pair(action('align6','Aligner les LED'),action('bundle6','Espacer les faisceaux'))+pair(action('flip6','Vue de dessous'),action('labels6','Imprimer les étiquettes')))
 $('prefs6').onclick=()=>{for(const k of ['zoom6','voice6','rule6'])prefs[k]=$(k).checked;persist('ocs-prefs',prefs);closePanel();render()}
 $('flip6').onclick=()=>underside(controller()?.type)
 $('labels6').onclick=()=>printLabels()
 $('bundle6').onclick=()=>{
  const set=wires.filter(w=>w[5]&&!w[9])
  if(!set.length)return notice('Crée un faisceau dans Gérer les fils.')
  remember()
  const lanes=new Map()
  for(const w of set){
   const a=outlet(w[0]),b=outlet(w[1]),i=lanes.get(w[5])||0
   lanes.set(w[5],i+1)
   const d=Math.abs(a[0]-b[0])>Math.abs(a[1]-b[1])?0:1
   const u=a.slice(),v=b.slice()
   const lane=lanes[w[5]+'-'+d]??=(a[d]+b[d])/2
   u[d]=v[d]=lane+i*10;w[3]=[a,u,v,b];w[6]=true
  }
  closePanel();changed()
 }
 $('align6').onclick=()=>{
  const bb=parts.find(p=>['full','half','miniBB'].includes(p.type)&&!p.rot&&!p.explicitOnly),leds=parts.filter(p=>p.type==='led'&&!p.locked&&(!multi.size||multi.has(p.id)))
  if(!bb||!leds.length)return notice('Il faut des LED libres et une plaque horizontale avec contacts automatiques.')
  const row=pins[bb.type].filter(q=>/^j\d+$/.test(q.id))
  const busy=new Set(wires.flatMap(w=>w.slice(0,2)))
  const occupied=new Set()
  for(const p of parts)if(!leds.includes(p)&&!p.explicitOnly&&socketTypes.includes(p.type)){
   for(const q of layoutPins(p))occupied.add(position(p,q.x,q.y).join())
  }
  const slots=[]
  for(let i=1;i<row.length-1;i++){
   if(row.slice(i-1,i+2).some(q=>busy.has(bb.id+':'+q.id)||occupied.has(position(bb,q.x,q.y).join())))continue
   slots.push(row[i]);i+=3
  }
  if(leds.length>slots.length)return notice('Pas assez de trous libres sur la rangée J.')
  remember()
  leds.forEach((p,i)=>{const q=slots[i];Object.assign(p,{x:bb.x+q.x,y:bb.y+q.y-16,rot:0,explicitOnly:false})})
  closePanel();changed()
 }
}
function ruleArt(){
 const bb=parts.find(p=>['full','half','miniBB'].includes(p.type))
 if(!bb||!prefs.rule6)return ''
 const n=pins[bb.type].filter(q=>/^a\d+$/.test(q.id)).length
 return group(bb.x,bb.y,'<g transform="rotate('+(bb.rot||0)+') translate(32 -15)">'+path('M0 0h'+(16*(n-1)),ink,1)+seq(n,i=>path('M'+16*i+' 0v-'+(i%5?5:10),ink,1)+(i%5?'':txt(i*16,-15,(2.54*i).toFixed(1),10,ink)))+txt(-18,1,'mm',10,ink)+'</g>','pointer-events="none"')
}
function underside(t){
 if(!t)return notice('Ajoute une carte.')
 const [x,y,w,h]=catalog[t].box.split(' ').map(Number)
 panel('Vue de dessous · '+catalog[t].name,note('Repérage en miroir des soudures. Les composants du verso ne sont pas représentés.')+
  '<svg style="width:100%" viewBox="'+[x-20,y-25,w+40,h+50].join(' ')+'">'+rect(x,y,w,h,'#145447',8)+pins[t].map(q=>{
   const px=2*x+w-q.x
   return dot(px,q.y,5.5,alu)+dot(px,q.y,2,ink)+txt(px,q.y+2.6,q.alias||q.label||q.id,6,'#111')
  }).join('')+'</svg>'+pick('board6','Modèle',models.map(k=>[k,catalog[k].name]),t),true)
 $('board6').onchange=()=>underside(val('board6'))
}
let lastPinState=''
function magnify(e){
 if(prefs.zoom6){
  let lens=$('pinZoom')
  if(!lens){
   lens=document.createElementNS(stage.namespaceURI,'svg');lens.id='pinZoom'
   lens.style='background:#f8fafc;pointer-events:none;position:fixed;z-index:90;width:145px;height:145px;border:3px solid #7356ca;border-radius:50%;box-shadow:0 6px 15px #16172642'
   lens.innerHTML='<use href="#world"/>'
   document.body.append(lens)
  }
  const r=stage.getBoundingClientRect()
  lens.style.left=Math.min(innerWidth-155,e.clientX+18)+'px';lens.style.top=Math.max(6,e.clientY-155)+'px'
  lens.setAttribute('viewBox',[e.clientX-r.left-25,e.clientY-r.top-25,50,50].join(' '))
 }
 const pin=e.target.closest('.pin')?.dataset.key||''
 if(pin&&pin!==lastPinState&&prefs.voice6&&window.speechSynthesis){
  const volts=io&&vm?io.voltage(pin):null
  speechSynthesis.cancel()
  const voice=new SpeechSynthesisUtterance(pinLabel(pin)+(volts!=null?' '+volts.toFixed(2)+' volts':''))
  voice.lang='fr-FR';speechSynthesis.speak(voice)
 }
 lastPinState=pin
}
function printLabels(){
 const page=window.open('','_blank')
 if(!page)return notice('Autorise la fenêtre d’impression.')
 page.document.title='Étiquettes du montage'
 page.document.body.innerHTML=wires.map(w=>'<div style="display:inline-block;font:12px monospace;border:1px dashed #888;margin:4px;padding:8px;border-left:6px solid '+palette[w[2]]+'">'+esc((w[4]||w[5]||'')+' '+pinLabel(w[0])+' ↔ '+pinLabel(w[1]))+'</div>').join('')
 page.print()
}
function remoteControl(){
 const page=window.open('','_blank','popup,width=530,height=300')
 if(!page)return toast('Autorise la fenêtre des commandes.')
 const body=page.document.body
 page.document.title='Commandes · JaziraCircuit'
 body.style='font:18px system-ui;color:white;background:#181920;padding:25px'
 body.innerHTML='<h2>Simulation</h2><p></p>'
 for(const [key,name] of [['run','Lecture / pause'],['step','Pas à pas'],['stop','Arrêter'],['tryButton','Bouton']]){
  const b=page.document.createElement('button');b.textContent=name;b.style='padding:12px;border:0;border-radius:8px;margin:3px;background:#a99af7;color:#141420;font-size:16px'
  b.onclick=()=>$(key).click();body.append(b)
 }
 const cycle=setInterval(()=>{if(page.closed)return clearInterval(cycle);body.querySelector('p').textContent=$('title').value+' · '+$('time').textContent},200)
}
