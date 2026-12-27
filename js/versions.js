// Les imports sont reconstruits champ par champ avant ouverture.
// Étiquettes : au plus huit textes courts, sans doublon.
function cleanTags(list){
 return [...new Set((Array.isArray(list)?list:String(list||'').split(',')).filter(t=>typeof t==='string').map(t=>t.trim().slice(0,30)).filter(Boolean))].slice(0,8)
}
// Champs enregistrés avec une pièce, valeurs de travail de la simulation (jamais gardées), réglages et champs du projet.
// Tout autre champ vient d'une version plus récente ou d'un autre outil : il est mis de côté dans « garde » et revient à sa place à l'export.
const partFields='plan cards disk id type x y rot color value distance temperature humidity angle cx cy rows columns position lux tolerance bounces currentMax supply limit capacitance inductance ohms kind turns frequency xAxis yAxis address threshold sheet note uid active locked enabled light activeLow explicitOnly splitRails joined channel demoKey rssi logic rawType rawId like ports wasm chipLabel controls attrs display serpentine sizeMissing pixels anodeRight rowContacts common source python garde'.split(' ')
const partRuntime='badgeHeld cardSeen down closed stalled speed seen prevStep moving lost key commanded phase lastTime lastStep stepTime short axes out unplugged badge mode'.split(' ')
const labFields='eeprom lockRes wrap schmitt datasheet inertia stepMax adcReal chipSteps chipPages busTime internalR watts load ppm bitsDS warm tare noise stall watch origin libraries annexes exercise notes observed expected bits reference pwmHz bounce variation limit supply tolerance deadline task events assertions nvs contacts names scope faults curve net params schemaRef autoReplay predict exo steps build debug scenarios power garde'.split(' ')
const projectFields='lab profiles name parts wires files activeFile enabledLibs code tags status savedAt params format modeles garde vue'.split(' ')
// Copie d'une valeur JSON inconnue, bornée en taille et en profondeur. Rend undefined si elle ne peut pas être gardée.
function keepValue(v,depth=0){
 if(v===null||typeof v==='boolean'||Number.isFinite(v))return v
 if(typeof v==='string')return v.length<=20000?v:undefined
 if(typeof v!=='object'||depth>6)return
 if(Array.isArray(v)){const out=v.slice(0,2000).map(x=>keepValue(x,depth+1));return out.some(x=>x===undefined)?undefined:out}
 return Object.fromEntries(Object.entries(v).slice(0,200).filter(([k])=>keepName(k)).map(([k,x])=>[k,keepValue(x,depth+1)]).filter(([,x])=>x!==undefined))
}
const keepName=k=>k.length<=80&&!['__proto__','constructor','prototype'].includes(k)
function unknownFields(source,known,size=60000){
 const out={}
 for(const [k,v] of [...Object.entries(source.garde&&typeof source.garde==='object'&&!Array.isArray(source.garde)?source.garde:{}),...Object.entries(source).filter(([k])=>!known.includes(k))]){
  if(!keepName(k)||known.includes(k)&&k!=='files')continue
  const kept=keepValue(v)
  if(kept!==undefined)out[k]=kept
 }
 return Object.keys(out).length&&JSON.stringify(out).length<=size?out:null
}
// Projet prêt à quitter le studio : les champs mis de côté reprennent leur place d'origine.
function exportable(data){
 const out=JSON.parse(JSON.stringify(data)),back=o=>{const g=o.garde;delete o.garde;for(const [k,v] of Object.entries(g||{}))if(!k.startsWith('@')&&!(k in o))o[k]=v;return g||{}}
 const names=new Map()
 for(const p of out.parts||[]){
  const ports=p.ports,kept=back(p)
  // Pièce d'une version plus récente : elle retrouve son vrai type et ses vraies bornes.
  if(typeof kept['@type']==='string'){p.type=kept['@type'];(ports||[]).forEach((name,i)=>names.set(p.id+':P'+(i+1),p.id+':'+name));delete p.ports;delete p.rawType}
 }
 if(names.size)for(const w of out.wires||[])for(const i of [0,1])w[i]=names.get(w[i])||w[i]
 if(out.lab)back(out.lab)
 const {files}=back(out)
 if(files&&out.files)out.files={...files,...out.files}
 return out
}
function validateProject(data){
 const requireValid=(v,what)=>{if(!v)throw Error('Impossible de lire '+what+'. Vérifie le fichier JSON.')}
 requireValid(data&&Array.isArray(data.parts)&&Array.isArray(data.wires)&&data.parts.length<=250&&data.wires.length<=1500,'le montage')
 const coord=n=>Number.isFinite(n)&&Math.abs(n)<1e6
 const validCode=t=>typeof t==='string'&&t.length<250000
 const string=t=>typeof t==='string'?t.slice(0,120):''
 const seen=new Set(),refs=new Set()
 const profiles=(data.profiles||[]).map(validateProfile)
 const extra=Object.fromEntries(profiles.map(profile=>[profile.type,profile.pins]))
 const pieces=data.parts.map(p=>{
 requireValid(typeof p.id==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,80}$/.test(p.id)&&!seen.has(p.id)&&typeof p.type==='string'&&(Object.hasOwn(pins,p.type)||Object.hasOwn(extra,p.type))&&coord(p.x)&&coord(p.y),'un composant')
 seen.add(p.id)
 const q={id:p.id,type:p.type,x:p.x,y:p.y,rot:[0,90,180,270].includes(p.rot)?p.rot:0,color:typeof p.color==='string'&&/^#[a-f0-9]{6}$/i.test(p.color)?p.color:'#f3262c',value:220}
 for(const field of ['value','distance','temperature','humidity','angle','cx','cy','rows','columns','position','lux','tolerance','bounces','currentMax','supply','limit','capacitance','inductance','ohms','turns','frequency','xAxis','yAxis','address','threshold'])if(Number.isFinite(p[field]))q[field]=Math.min(1e8,Math.max(-1e8,p[field]))
 for(const field of ['sheet','note','uid'])q[field]=string(p[field])
 // Place de la pièce sur le schéma : x, y, rotation du symbole.
 if(Array.isArray(p.plan)&&p.plan.length===3&&p.plan.every(coord)&&[0,90,180,270].includes(p.plan[2]))q.plan=[...p.plan]
 for(const field of ['active','locked','enabled','activeLow','explicitOnly'])q[field]=!!p[field]
 if(p.type==='rfid'){const cards=cleanCards(p.cards);if(cards)q.cards=cards}
 // Fichiers de la mémoire flash d'une carte, ou d'une carte microSD.
 if(p.type==='sd'||isBoard(p)){const disk=cleanDisk(p.disk);if(disk)q.disk=disk}
 // Cavalier du rétroéclairage retiré. Les anciens projets notaient « false » sans que personne l'ait choisi : on l'ignore.
 if(p.type==='lcd'&&p.light==='off')q.light='off'
 if(p.splitRails)q.splitRails=true
 if(typeof outsideBoards!=='undefined'&&Object.hasOwn(outsideBoards,p.rawType||'')&&outsideBoards[p.rawType]===p.type)q.rawType=p.rawType
 for(const k of ['rawId','like'])if(typeof p[k]==='string'&&p[k]&&p[k].length<=80)q[k]=p[k]
 // Fils d'origine d'une jonction : ils reviennent quand on la retire.
 const plainWire=w=>Array.isArray(w)&&w.slice(0,2).every(k=>typeof k==='string'&&/^[\w-]{1,81}:[\w+.\/-]{1,48}$/.test(k))&&Number.isInteger(w[2])&&palette[w[2]]&&Array.isArray(w[3])&&w[3].length<=500&&w[3].every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(coord))
 if(p.type==='jonction'&&Array.isArray(p.joined)&&p.joined.length===2&&p.joined.every(plainWire))q.joined=p.joined.map(w=>[w[0],w[1],w[2],w[3],string(w[4]),string(w[5]),typeof w[6]==='boolean'?w[6]:undefined])
 const more=unknownFields(p,[...partFields,...partRuntime])
 if(more)q.garde=more
 if(p.type==='wifi'){q.channel=Number.isInteger(p.channel)&&p.channel>=1&&p.channel<=13?p.channel:6;q.demoKey=string(p.demoKey).slice(0,63);if(Number.isFinite(p.rssi))q.rssi=Math.max(-100,Math.min(-20,Math.round(p.rssi)))}
 if(p.type==='customChip'&&['NOT','AND','OR','XOR'].includes(p.logic))q.logic=p.logic
 if(p.type==='diode'&&Object.hasOwn(diodeKinds,p.kind||'')||p.type==='dht'&&p.kind==='DHT11')q.kind=p.kind
 if(p.type==='customChip'&&p.rawType){
 requireValid(/^[a-zA-Z0-9._-]{1,100}$/.test(p.rawType)&&Array.isArray(p.ports)&&p.ports.length<=32&&p.ports.every(k=>typeof k==='string'&&/^[a-zA-Z0-9._+/-]{1,48}$/.test(k)),'la puce')
 q.ports=p.ports;q.rawType=p.rawType
 // Puce exécutable : fichier .wasm en base64, réglages et écran.
 if(typeof p.wasm==='string'&&p.wasm.length<=350000&&/^[A-Za-z0-9+/]+=*$/.test(p.wasm)){
 q.wasm=p.wasm;q.chipLabel=string(p.chipLabel).slice(0,40)
 q.controls=(Array.isArray(p.controls)?p.controls:[]).slice(0,12).filter(c=>/^\w{1,40}$/.test(c?.id||'')).map(c=>({id:c.id,label:string(c.label).slice(0,40),min:+c.min||0,max:+c.max||100,step:+c.step||1}))
 q.attrs=Object.fromEntries(Object.entries(p.attrs||{}).slice(0,16).filter(([k,v])=>/^\w{1,40}$/.test(k)&&(Number.isFinite(v)||typeof v==='string'&&v.length<=200)))
 if(p.display&&[p.display.width,p.display.height].every(n=>Number.isInteger(n)&&n>0&&n<=320))q.display={width:p.display.width,height:p.display.height}
 }
 }
 if(['matrix','gridLed'].includes(p.type)){
 q.rows=Math.trunc(Math.max(1,Math.min(12,q.rows||8)));q.columns=Math.trunc(Math.max(1,Math.min(16,q.columns||8)))
 q.serpentine=!!p.serpentine;q.sizeMissing=!!p.sizeMissing
 }
 if(['ring','strip'].includes(p.type)&&Number.isInteger(p.pixels)&&p.pixels>0&&p.pixels<=192)q.pixels=p.pixels
 if(p.type==='led'&&typeof p.anodeRight==='boolean')q.anodeRight=p.anodeRight
 if(['button','smallButton'].includes(p.type))q.rowContacts=!!p.rowContacts
 if(['anode','cathode'].includes(p.common))q.common=p.common
 if(validCode(p.source)){q.source=p.source;q.python=!!p.python}
 for(const pin of extra[p.type]||layoutPins(q))refs.add(p.id+':'+pin.id)
 if(p.type==='res')requireValid(q.value>=1,'la résistance')
 return q
 })
 const links=data.wires.map(w=>{
 requireValid(Array.isArray(w)&&refs.has(w[0])&&refs.has(w[1])&&Number.isInteger(w[2])&&palette[w[2]]&&Array.isArray(w[3])&&w[3].length<=500&&w[3].every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(coord)),'un fil')
 return [w[0],w[1],w[2],w[3],string(w[4]),string(w[5]),typeof w[6]==='boolean'?w[6]:undefined,...(Number.isInteger(w[7])?[w[7],!!w[8]]:[undefined,false]),!!w[9]]
 })
 const sources={'sketch.ino':validCode(data.code)?data.code:initialCode,'main.py':pyExample},otherFiles={}
 for(const [name,source] of Object.entries(data.files||{})){
 // Un fichier d'un autre genre est gardé pour l'export, sans être affiché ni exécuté.
 if(/^[\wÀ-ÿ-][\wÀ-ÿ .-]{0,79}$/.test(name)&&!/\.(py|ino|cpp|h)$/.test(name)&&typeof source==='string'&&source.length<=20000&&keepName(name)){otherFiles[name]=source;continue}
 requireValid(/^[a-zA-Z0-9_-]{1,60}\.(py|ino|cpp|h)$/.test(name)&&validCode(source),'un programme')
 sources[name]=source
 }
 const config={}
 if(data.lab){
 if(Array.isArray(data.lab.eeprom))config.eeprom=Array.from(data.lab.eeprom.slice(0,1024),n=>Number.isInteger(n)?n&255:255)
 for(const k of ['lockRes','wrap','schmitt','datasheet','inertia','stepMax','adcReal','chipSteps','chipPages','busTime','internalR','watts','load','ppm','bitsDS','warm','tare','noise','stall','watch'])if(Number.isFinite(data.lab[k]))config[k]=Math.max(-1e6,Math.min(1e6,data.lab[k]))
 if(typeof data.lab.origin==='string'&&data.lab.origin.length<3000000)config.origin=data.lab.origin
 const annexes=cleanAnnexes(data.lab.annexes)
 if(annexes)config.annexes=annexes
 const more=unknownFields(data.lab,labFields)
 if(more)config.garde=more
 if(validCode(data.lab.libraries))config.libraries=data.lab.libraries
 if([0,1,2,3].includes(data.lab.exercise)){
 config.exercise=data.lab.exercise
 if(validCode(data.lab.notes))config.notes=data.lab.notes
 for(const field of ['observed','expected'])if(data.lab[field])config[field]=Array.from({length:5},(_,i)=>['Allumée','Éteinte'].includes(data.lab[field][i])?data.lab[field][i]:'')
 }
 for(const k of ['bits','reference','pwmHz','bounce','variation','limit','supply','tolerance','deadline'])if(Number.isFinite(data.lab[k]))config[k]=data.lab[k]
 // Essais automatiques : gestes et vérifications.
 if(Array.isArray(data.lab.scenarios)&&typeof cleanScenarios==='function')config.scenarios=cleanScenarios(data.lab.scenarios)
 for(const k of ['task','events','assertions'])if(validCode(data.lab[k]))config[k]=data.lab[k]
 // Preferences : espaces et valeurs simples seulement.
 if(data.lab.nvs&&typeof data.lab.nvs==='object')config.nvs=Object.fromEntries(Object.entries(data.lab.nvs).slice(0,16).filter(([k,v])=>k.length<=15&&v&&typeof v==='object').map(([k,v])=>[k,Object.fromEntries(Object.entries(v).slice(0,64).filter(([n,x])=>n.length<=15&&(Number.isFinite(x)||typeof x==='string'&&x.length<=4000)))]))
 // Mauvais contacts (« borne|borne » → ohms) et schéma de référence de la lecture du circuit.
 if(data.lab.contacts&&typeof data.lab.contacts==='object'){
 const list=Object.entries(data.lab.contacts).filter(([k,v])=>typeof k==='string'&&k.length<200&&k.includes('|')&&Number.isFinite(v)&&v>0).slice(0,500)
 if(list.length)config.contacts=Object.fromEntries(list.map(([k,v])=>[k,Math.min(1e7,v)]))
 }
 // Points 61 à 69 : noms des mesures, réglages de l'analyseur, pannes prévues, courbe attendue.
 if(typeof cleanScope==='function')Object.assign(config,cleanScope(data.lab))
 // Points 72 à 79 : réseau simulé, et valeurs attendues par une copie partagée sans ses clés.
 const net=typeof cleanNet==='function'?cleanNet(data.lab.net):null
 if(net)config.net=net
 if(typeof cleanParams==='function'&&data.lab.params)config.params=cleanParams(data.lab.params)
 // Points 91 à 94 : exercice en cours et points de contrôle écrits pour ce montage.
 const exo=typeof cleanExo==='function'?cleanExo(data.lab.exo):null
 if(exo)config.exo=exo
 // Points d'arrêt et surveillances du débogueur.
 const debug=typeof cleanDebug==='function'?cleanDebug(data.lab.debug):null
 if(debug&&(debug.stops.length||debug.watch.length))config.debug=debug
 const steps=typeof cleanSteps==='function'?cleanSteps(data.lab.steps):[]
 if(steps.length)config.steps=steps
 // Points 54 et 55 : versions utilisées par la dernière compilation.
 const build=typeof cleanBuild==='function'?cleanBuild(data.lab.build):null
 if(build)config.build=build
 const power=typeof cleanPower==='function'?cleanPower(data.lab.power):null
 if(power)config.power=power
 if(Array.isArray(data.lab.schemaRef))config.schemaRef=data.lab.schemaRef.filter(s=>typeof s==='string'&&s.length<200).slice(0,2000)
 }
 if(typeof cleanParams==='function'&&Array.isArray(data.params))config.params=cleanParams(data.params)
 const more=unknownFields(Object.keys(otherFiles).length?{...data,garde:{...data.garde,files:{...data.garde?.files,...otherFiles}}}:data,projectFields,400000)
 return {name:string(data.name)||'Projet importé',parts:pieces,wires:links,files:sources,activeFile:typeof data.activeFile==='string'&&Object.hasOwn(sources,data.activeFile)?data.activeFile:'sketch.ino',enabledLibs:Array.isArray(data.enabledLibs)?data.enabledLibs.filter(x=>['Servo','DHT','OLED','RFID','Sonar'].includes(x)):undefined,lab:config,profiles,
 tags:cleanTags(data.tags),status:['todo','doing','done'].includes(data.status)?data.status:'',...(typeof projectFormat==='undefined'?{}:{format:projectFormat}),...(data.modeles&&typeof data.modeles==='object'?{modeles:cleanRevisions(data.modeles)}:{}),...(more?{garde:more}:{})}
}
// Fichiers texte d'un import Wokwi que le studio ne lit pas (wokwi.toml, puces en C…). Ils repartent avec l'export ZIP.
function cleanAnnexes(list){
 const kept=Object.entries(list&&typeof list==='object'?list:{}).filter(([k,v])=>/^[\w][\w .-]{0,79}$/.test(k)&&keepName(k)&&typeof v==='string'&&v.length<=100000).slice(0,20)
 return kept.length&&kept.reduce((n,[,v])=>n+v.length,0)<=300000?Object.fromEntries(kept):null
}
const cleanRevisions=list=>Object.fromEntries(Object.entries(list).slice(0,300).filter(([k,v])=>/^\w{1,40}$/.test(k)&&keepName(k)&&Number.isInteger(v)&&v>0&&v<10000))
function copyProject(source,suffix=' · copie'){
 const data=validateProject(typeof migrateProject==='function'?migrateProject(source).data:source)
 data.name=(data.name+suffix).slice(0,60)
 const key=projectPrefix+idFor()
 if(!persist(key,data))return
 try{localStorage.setItem(activeStorage,key);if(typeof leaveView==='function')leaveView();location.reload()}catch{notice('Ouverture impossible. Vérifie le stockage local.')}
}
// Inventaire d'un import : ce qui a changé de place, ce qui est gardé sans être lu, ce qui n'a pas pu être repris (points 83 à 85).
function inventoryHtml(m,audit,moved=[]){
 const list=(items,cls='')=>'<ul class="exList'+(cls?' '+cls:'')+'">'+items.map(t=>'<li>'+t+'</li>').join('')+'</ul>',some=(title,items,cls)=>items.length?'<details open><summary>'+esc(title)+' ('+items.length+')</summary>'+list(items.slice(0,40),cls)+(items.length>40?note('Et '+(items.length-40)+' autres, dans le fichier d’inventaire.'):'')+'</details>':''
 const steps=m.from<4||m.log.some(e=>e.what!=='Ajouté')?m.log.map(e=>'<b>'+esc(e.what)+'</b> · '+esc([e.before,e.after].filter(Boolean).join(' → '))+(e.info?'<small>'+esc(e.info)+'</small>':'')):[]
 return '<div class="exInventory">'+(m.from>projectFormat?'<p class="warn">'+esc('Ce projet vient d’une version plus récente du studio (format '+m.from+'). Ce que je ne comprends pas est gardé pour l’export.')+'</p>':'')+
  (steps.length?note('Format '+m.from+' · '+(formatNames[m.from]||'')+'. Mis à niveau vers le format '+projectFormat+'.'):'')+
  some('Champs déplacés ou ajoutés',steps)+
  some('Gardé sans être lu',audit.kept.map(k=>'<b>'+esc(k.where)+'</b> · <code>'+esc(k.field)+'</code> = <code>'+esc(k.value)+'</code>'))+
  some('Corrigé ou non repris',audit.fixed.map(k=>'<b>'+esc(k.where)+'</b> · <code>'+esc(k.field)+'</code> : '+esc(k.before)+(['refusé','retiré'].includes(k.after)?' ('+k.after+')':' → '+esc(k.after))),'warn')+
  some('Modèles modifiés depuis l’enregistrement',moved.map(r=>'<b>'+esc(r.name)+'</b> · révision '+r.from+' → '+r.to+'<small>'+esc(r.text)+'</small>'))+
  (steps.length||audit.kept.length||audit.fixed.length?action('inventorySave','Télécharger l’inventaire','download'):'')+'</div>'
}
function importDialog(){
 panel('Importer un projet',note('Une nouvelle copie sera créée. Ton projet actuel sera conservé.')+input('upload','Projet au format JSON','','file','accept=".json,application/json"')+'<div id="preview"></div>'+action('accept','Ouvrir une copie','box','primary'),true)
 $('accept').disabled=true
 $('upload').onchange=async e=>{
 const file=e.target.files[0]
 $('accept').disabled=true;$('preview').innerHTML=''
 try{
 if(!file||file.size>3000000)throw Error('Choisis un fichier de moins de 3 Mo.')
 const raw=JSON.parse(await file.text())
 if(raw&&Array.isArray(raw.connections)&&!raw.wires){
 $('preview').innerHTML=note('Ce fichier est un diagramme Wokwi. Ouvre-le par l’échange Wokwi : tu verras ce qui sera repris.')+action('toWokwi','Échange Wokwi','wire','primary')
 $('toWokwi').onclick=()=>{exchangePanel();$('exPaste').open=true;$('diagramSource').value=JSON.stringify(raw,null,2);$('diagramSource').oninput()}
 return notice('')
 }
 const m=migrateProject(raw),d=validateProject(m.data),audit=auditProject(m.data,d)
 const need=typeof neededValues==='function'?neededValues(d):[],moved=typeof revisionChanges==='function'?revisionChanges(d.modeles):[]
 $('preview').innerHTML=note(d.name+' · '+countText(d.parts.length,'composant')+' · '+countText(d.wires.length,'fil'))+projectPreview(d,d.name)+(d.lab.task?note(d.lab.task):'')+inventoryHtml(m,audit,moved)+(need.length?'<h3>Valeurs à renseigner</h3>'+note('Ce projet a été partagé sans ses clés. Écris les tiennes, ou laisse vide pour le faire plus tard.')+valueFields(need,d.lab.params||[]):'')+
 (raw.vue==='lecture'?note('Ce fichier est un instantané en lecture seule. Tu peux le regarder et le simuler sans rien enregistrer, ou en faire ta copie.')+action('acceptView','Ouvrir en lecture seule','eye'):'')
 if($('inventorySave'))$('inventorySave').onclick=()=>download(new Blob([migrationText(m,audit)+'\n'],{type:'text/plain'}),'txt','inventaire-'+(d.name||'projet'))
 if($('acceptView'))$('acceptView').onclick=()=>openView(raw)
 notice('')
 $('accept').disabled=false
 $('accept').onclick=()=>{const filled=need.length?fillValues(d,readValues(need)):d;if(need.length&&!neededValues(filled).length)delete filled.lab.params;copyProject(filled,' · import')}
 }catch(error){notice(error instanceof SyntaxError?'JSON invalide. Vérifie la syntaxe.':error.message)}
 }
}
function checkpoint(label,template=false){
 const key=template?'ocs-templates':'ocs-history-'+storageKey
 const versions=readStore(key,[])
 versions.unshift({label:label||new Date().toLocaleString('fr-FR'),data:project()})
 return persist(key,versions)
}
function historyTool(){
 const entries=readStore('ocs-history-'+storageKey,[]).concat(readStore('ocs-templates',[]))
 panel('Versions et modèles',input('versionName','Nom de la version')+pair(action('checkpoint','Créer une version','save'),action('template','Créer un modèle','box'))+(entries.length?pick('version','Versions et modèles disponibles',entries.map((item,i)=>[i,item.label]))+'<div id="diff"></div>'+action('recover','Restaurer dans une copie','undo','primary'):note('Une version garde le montage et les programmes. Un modèle est disponible dans tous tes projets.')),true)
 for(const id of ['template','checkpoint'])$(id).onclick=()=>{if(checkpoint(val('versionName'),id==='template'))historyTool()}
 if(!entries.length)return
 $('version').onchange=()=>{
 const saved=entries[+val('version')].data
 const list=(d)=>Object.fromEntries([...d.parts.map(p=>[p.id,[catalog[p.type]?.name||p.type,p]]),...d.wires.map((w,i)=>['wire'+i,['Fil '+(i+1),w]]),...Object.entries(d.files||{}).map(([k,v])=>[k,[k,v]])])
 const a=list(saved),z=list(project())
 const changes=[...new Set([...Object.keys(a),...Object.keys(z)])].filter(k=>JSON.stringify(a[k])!==JSON.stringify(z[k]))
 const pts=saved.parts
 const x=Math.min(0,...pts.map(p=>p.x)),y=Math.min(0,...pts.map(p=>p.y))
 const w=Math.max(600,...pts.map(p=>p.x+300))-x,h=Math.max(608,...pts.map(p=>p.y+180))-y
 const drawing=pts.filter(p=>catalog[p.type]).map(p=>component(p)).join('')
 const lineArt=saved.wires.map(w=>{
 const pt=s=>{const [id,k]=s.split(':'),p=pts.find(a=>a.id===id),pin=layoutPins(p)?.find(a=>a.id===k);return pin?position(p,pin.x,pin.y):[0,0]}
 const points=[pt(w[0]),...w[3],pt(w[1])]
 return path(wireD((w[6]??prefs.orthogonal)?manualPath(points):points),palette[w[2]],3.7)
 }).join('')
 $('diff').innerHTML=`<svg class="drawing" viewBox="${x-55} ${y-55} ${w+110} ${h+110}">${drawing+lineArt}</svg>`+
 (changes.length?changes.map(k=>`<p class="${!a[k]?'ok':!z[k]?'warn':''}">${!a[k]?'Ajouté':!z[k]?'Retiré':'Modifié'} · ${esc((a[k]||z[k])[0])}</p>`).join(''):note('Identique au projet ouvert.'))
 $('recover').onclick=()=>copyProject(saved,' · version restaurée')
 }
 $('version').onchange()
}
