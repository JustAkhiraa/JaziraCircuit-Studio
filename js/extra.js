// Modules pédagogiques. Les données restent dans le circuit virtuel.
const extras={
 capacitor:['Condensateur','1 2'],diode:['Diode','A K'],inductor:['Bobine','1 2'],matrix:['Matrice LED','VCC GND DIN DOUT'],lcd:['LCD 16 × 2','VCC GND SDA SCL'],
 keypad:['Clavier 4 × 4','R1 R2 R3 R4 C1 C2 C3 C4'],stick:['Joystick','VCC GND X Y SW'],ldr:['Photorésistance','VCC GND SIG DO'],
 encoder:['Encodeur','VCC GND A B SW'],relay:['Relais','VCC GND SIG COM NO NC'],motor:['Moteur CC','VCC GND IN1 IN2 PWM'],stepper:['Pilote STEP/DIR','VCC GND STEP DIR'],bipolar:['Pas à pas bipolaire','A- A+ B+ B-'],touchPad:['Touche tactile','1']
}
// Pièces à deux pattes, posées comme une résistance.
const twoLegs=['capacitor','diode','inductor']
library.push(['Modules supplémentaires',...Object.entries(extras).map(([type,[name,contacts]])=>{
 const box=twoLegs.includes(type)?'-52 -34 104 68':type==='touchPad'?'-34 -40 68 88':'-6 -6 140 126'
 catalog[type]={name,box}
 const labels=contacts.split(' ')
 pins[type]=labels.map((id,i)=>({id,name:id,x:type==='touchPad'?0:twoLegs.includes(type)?i*96-48:64+(i-(labels.length-1)/2)*16,y:type==='touchPad'?36:twoLegs.includes(type)?0:108}))
 if(!twoLegs.includes(type)&&type!=='touchPad')connector[type]=contacts
 return [type,name,box]
})])
Object.assign(ranges,{inductor:[['inductance','Inductance',1,1000,100,'mH'],['ohms','Résistance du fil',1,1000,70,'Ω']],capacitor:[['capacitance','Capacité',1,2200,100,'µF']],ldr:[['lux','Lumière',0,1000,500,'lx']],encoder:[['position','Position',0,80,0,'pas']],matrix:[['rows','Lignes',1,12,8,''],['columns','Colonnes',1,16,8,'']],stepper:[['turns','Micro-pas',1,16,1,'']]})
function initializeExtra(p){
 for(const [key,,, ,v] of ranges[p.type]||[])p[key]=v
}
function extraArt(p){
 if(typeof modulesV4!=='undefined'&&modulesV4[p.type])return extendedArt(p)
 if(logicTable[p.type])return logicArt(p.type)
 const type=p.type
 if(type==='capacitor')return path('M-48 0H48','#9a9da7',5)+rect(-19,-24,38,48,'#245296',6)+rect(8,-24,6,48,'#cad9ef')+txt(-4,3,(p.capacitance||100)+'µ',8)
 // L'anneau clair marque la cathode, comme sur la vraie pièce.
 if(type==='diode')return path('M-48 0H48','#9a9da7',5)+rect(-24,-12,48,24,p.kind?.startsWith('zener')?'#b5552b':'#24262e',5)+rect(11,-12,7,24,'#dfe3ea')+rect(-22,-9,44,3,'#fff3',2)
 if(type==='inductor')return path('M-48 0H48','#9a9da7',5)+rect(-30,-15,60,30,'#2f3440',6)+seq(7,i=>rect(-25+i*7.4,-17,5,34,i%2?'#c9743a':'#de8c4d',2.5))+rect(-28,-11,56,3,'#fff3',2)
 // Une pastille de cuivre sur sa petite plaque : un seul fil, aucune alimentation.
 if(type==='touchPad')return rect(-28,-34,56,66,'#1b5e4b',7)+rect(-25,-31,50,60,'#23715a',5)+dot(0,-6,20,'#8f5a26')+dot(0,-6,18.5,'#d08a45','class="copper"')+dot(0,-6,13,'#dd9d5c')+path('M0 13V34','#c9743a',4)+dot(0,34,4,'#d9dde4')
 let s=rect(1,1,126,97,'#20595c',8)+rect(5,5,118,87,'#123b42',6)+connectorArt(type,layoutPins(p))
 if(type==='matrix')s+=rect(11,7,106,76,'#15141c',4)+seq(64,i=>dot(22+(i%8)*12,13+Math.floor(i/8)*9,3.8,'#773156','class="pixel"'))
 if(type==='lcd')s+=rect(8,15,112,60,'#9cc565',4,'class="lcdFace"')+lcdArt(p,['JaziraCircuit','16 × 2'])
 if(type==='keypad')s+=seq(16,i=>p.columns===3&&i%4===3?'':group(25+i%4*26,15+Math.floor(i/4)*19,rect(-11,-8,22,17,i%4===3?'#d56839':'#e5e9ec',3)+txt(0,4,'123A456B789C*0#D'[i],12,'#191a23'),'data-pad="'+i+'" style="cursor:pointer"'))
 if(type==='ldr')s+=dot(64,44,35,'#d9b469')+path('M39 32h42v8H44v9h37v9H39','#a94d25',4)
 if(type==='relay')s+=rect(12,14,61,60,'#1978c6',3)+txt(42,48,'RELAY',12)+path('M87 22v51m0-25 22-18','#eee',4,'class="relayContact"')
 if(type==='encoder')s=rect(1,1,126,97,'#15222d',5)+rect(29,9,71,74,alu,8)+smd(104,38,2)+connectorArt(type)
 if(type==='motor')s=rect(19,5,90,90,alu,14)+rect(28,78,72,19,'#ebc357',4)+seq(2,i=>dot(31+i*66,83,4,ink))+connectorArt(type)
 if(type==='stepper'||type==='bipolar')s=rect(13,0,102,100,type==='stepper'?'#853047':ink,7)+seq(4,i=>dot(23+i%2*82,i<2?10:89,6,alu)+dot(23+i%2*82,i<2?10:89,3,ink))+txt(64,92,type==='stepper'?'STEP / DIR':'BIPOLAR',9)+connectorArt(type)
 if(['encoder','motor','stepper','bipolar','stick'].includes(type))s+=dot(64,45,36,'url(#steel)')+dot(64,45,31,type==='motor'?'url(#black)':type==='encoder'?'#494b52':'#171a20')+seq(type==='encoder'?20:4,i=>dot(64+27*Math.sin(i*Math.PI/10),45-27*Math.cos(i*Math.PI/10),1,'#85898b'))+dot(64,45,8,alu)+
 (type==='stick'?dot(64,45,19,'url(#black)','class="stickBall"'):path('M64 45V19','#fbd597',5,'class="shaft"'))+txt(64,66,'',9,'#eee','class="rpm"')
 return s
}
function moduleSettings(p){
 if(p.type==='diode')return pick('diodeKind','Type de diode',Object.entries(diodeKinds).map(([k,d])=>[k,d.name+' · '+String(d.drop).replace('.',',')+' V dans le sens passant']),p.kind||'si')+note('L’anneau clair est du côté de la cathode K. Le courant passe de A vers K.'+(diodeKind(p).back?' Dans l’autre sens, elle laisse passer au-delà de '+String(diodeKind(p).back).replace('.',',')+' V.':''))
 if(p.type==='touchPad')return note('Une simple surface de cuivre, reliée par un seul fil. Pendant la simulation, garde le doigt dessus : touchRead() change de valeur. Elle ne marche que sur une broche tactile : '+(typeof touchChip==='function'&&touchChip(controller()?.type)?touchPins(touchChip(controller().type)).join(', ')+' sur cette carte.':'cette carte n’en a pas.'))
 if(p.type==='inductor')return note('Une bobine refuse un arrêt brusque de son courant. Sans diode, la tension monte à la coupure jusqu’à '+coilBreak+' V dans ce simulateur. Mets une diode en parallèle, K du côté plus.')
 if(['gridLed','matrix'].includes(p.type))return (p.sizeMissing?note('Le diagramme ne précise ni rows ni cols. Cette matrice reste éteinte jusqu’à validation de ses dimensions.')+action('fixSize8','Activer la matrice 8 × 8','bolt'):'')+check('snake7','Serpentin · inverser une ligne sur deux',p.serpentine)
 if(['strip','ring'].includes(p.type))return input('pixels7','Nombre de pixels (1 à 192)',pixelCount(p),'number','min="1" max="192" step="1"')
 if(p.type==='meter')return note('La jauge de référence mesure le premier pixel après deux envois. Consulte les paramètres physiques pour le bilan de la trame complète.')
 if(['caption','logoMark','wifi'].includes(p.type))return input('partNote',p.type==='wifi'?'Nom du réseau simulé':'Texte affiché',p.note||({wifi:'MyNetwork',logoMark:'OC',caption:'Note'})[p.type],'text','maxlength="32"')+(p.type==='wifi'?input('apChannel9','Canal',p.channel||6,'number','min="1" max="13"')+input('apKey9','Clé fictive de l’exemple',p.demoKey||'','text','maxlength="63" autocomplete="off"')+input('apSignal','Force du signal (dBm)',p.rssi??-55,'number','min="-100" max="-20"')+note('Sous -92 dBm, la carte ne voit plus le réseau. La clé figure en clair dans les exports : passe par « Partager sans les clés ».')+action('apNet','Ouvrir l’écran Réseau','wifi')+check('localAP','Activer dans le simulateur hors ligne',p.enabled):input('borderColor','Couleur du cadre',p.color||'#5848b5','color'))
 if(p.type==='customChip'&&p.wasm)return chipSettings(p)
 if(p.type==='customChip')return pick('logicMode','Logique locale · P1 et P2 vers P3',[['','Inactive'],'NOT','AND','OR','XOR'],p.logic||'')+note('Pour une puce importée, P1, P2 et P3 suivent l’ordre des premiers contacts du fichier.')+(typeof chipPanel==='function'?action('chipOpen','Utiliser un programme .wasm','chip'):'')
 if(typeof i2cDefaults!=='undefined'&&Object.hasOwn(i2cDefaults,p.type))return input('i2cAddress','Adresse I²C décimale (8 à 119)',p.address??i2cDefaults[p.type],'number','min="8" max="119"')+(p.type==='lcd'?check('screenLight','Rétroéclairage',p.light!=='off')+input('cursorPos','Curseur (0 à 31)',p.position||0,'number'):'')
 if(p.type==='rfid')return input('badgeID','Numéro du badge',p.uid||'A001','text','list="badgeList" maxlength="32" spellcheck="false" autocapitalize="characters"')+'<datalist id="badgeList">'+['A001','B002','C003','ADMIN','04 A2 2B 7C'].map(v=>'<option value="'+v+'">').join('')+'</datalist>'+note('Pour la bibliothèque MFRC522 : quatre, sept ou dix octets en hexadécimal, comme 04 A2 2B 7C. Un autre texte donne le code de ses lettres.')+pair(action('useBadge','Présenter ce badge'),action('badgeMem','Mémoire du badge','chip'))
 if(p.type==='lcd')return check('screenLight','Rétroéclairage',p.light!=='off')+input('cursorPos','Curseur (0 à 31)',p.position||0,'number')
 if(p.type==='stick'||p.type==='encoder')return action('pushSwitch','Presser le bouton central')
 return ''
}
function bindModuleSettings(p){
 if($('diodeKind'))$('diodeKind').onchange=()=>{remember();p.kind=val('diodeKind');if(p.kind==='si')delete p.kind;changed()}
 if($('fixSize8'))$('fixSize8').onclick=()=>{remember();p.sizeMissing=false;p.rows=8;p.columns=8;changed();closePanel();notice('Dimensions ajoutées. Relance la simulation.')}
 if($('snake7'))$('snake7').onchange=()=>{remember();p.serpentine=$('snake7').checked;changed()}
 if($('pixels7'))$('pixels7').onchange=()=>{
 const n=Number(val('pixels7'))
 if(!Number.isInteger(n)||n<1||n>192)return notice('Choisis de 1 à 192 pixels.')
 remember();p.pixels=n;changed()
 }
 if($('partNote'))$('partNote').onchange=()=>{remember();p.note=val('partNote');changed()}
 if($('borderColor'))$('borderColor').onchange=()=>{remember();p.color=val('borderColor');changed()}
 if($('apNet'))$('apNet').onclick=()=>netPanel('cartes')
 if($('apSignal'))$('apSignal').onchange=()=>{const n=+val('apSignal');if(!Number.isFinite(n)||n<-100||n>-20)return notice('Choisis une valeur de -100 à -20 dBm.');p.rssi=Math.round(n);save()}
 if($('apChannel9'))$('apChannel9').onchange=()=>{const n=+val('apChannel9');if(!Number.isInteger(n)||n<1||n>13)return notice('Choisis un canal de 1 à 13.');remember();p.channel=n;changed()}
 if($('apKey9'))$('apKey9').onchange=()=>{remember();p.demoKey=val('apKey9');changed()}
 if($('localAP'))$('localAP').onchange=()=>{remember();p.enabled=$('localAP').checked;changed()}
 if(p.type==='customChip'&&p.wasm)bindChipSettings(p)
 else if($('chipOpen'))$('chipOpen').onclick=chipPanel
 if($('logicMode'))$('logicMode').onchange=()=>{remember();p.logic=val('logicMode');changed()}
 if($('i2cAddress'))$('i2cAddress').onchange=()=>{const n=Number(val('i2cAddress'));if(!Number.isInteger(n)||n<8||n>119)return notice('Adresse attendue entre 8 et 119.');remember();p.address=n;changed()}
 if($('badgeMem'))$('badgeMem').onclick=()=>badgePanel(p.id)
 if(p.type==='rfid')$('useBadge').onclick=()=>{p.uid=val('badgeID').trim().slice(0,32)||'A001';save();closePanel();$('badge').click()}
 if(p.type==='lcd'){
 $('screenLight').onchange=()=>{if($('screenLight').checked)delete p.light;else p.light='off';updateModules();save()}
 $('cursorPos').oninput=()=>{p.position=Math.min(31,Math.max(0,+val('cursorPos')));updateModules();save()}
 }
 if($('pushSwitch'))$('pushSwitch').onclick=()=>{p.down=true;notice('Appui en cours');setTimeout(()=>{p.down=false;notice('Bouton relâché')},550)}
}
function drawExtra(p,el,get,powered){
 const type=p.type,t=vm?.now||0
 if(modulesV4[type])return drawPeripheral(p,el,get)
 if(logicTable[type]){
 const v=get('Q')
 el.querySelector('.logicState').setAttribute('fill',v==null?'#676e81':v>1.5?'#4ef1a3':'#13141b')
 return
 }
 if(type==='matrix'){
 powered=powered&&(vm?.frames?.has(p.id)||signalPin(p,'DIN')!=null)
 const rows=Math.min(12,Math.max(1,p.rows||8)),cols=Math.min(16,Math.max(1,p.columns||8))
 const key=rows+'-'+cols+'-'+(vm?.matrixVersion||0)+'-'+powered
 if(key!==el.dataset.paint){
 el.dataset.paint=key
 el.querySelectorAll('.pixel').forEach(node=>node.remove())
 const radius=Math.min(50/cols,35/rows)
 el.insertAdjacentHTML('beforeend',seq(rows*cols,i=>dot(12+(i%cols+.5)*104/cols,8+(Math.floor(i/cols)+.5)*75/rows,radius*.84,powered&&(vm.frames?.get(p.id)||vm.matrix)?.[pixelOrder(p,i)]||'#382531','class="pixel"')))
 }
 }
 if(type==='lcd'){
 drawLcd(p,el,powered&&busReady(p))
 }
 if(type==='stick')el.querySelector('.stickBall').setAttribute('transform','translate('+((p.xAxis??50)-50)*.4+' '+((p.yAxis??50)-50)*.4+')')
 if(type==='relay')el.querySelector('.relayContact').setAttribute('d',p.closed?'M87 22v51m0-25 22 18':'M87 22v51m0-25 22-18')
 if(['encoder','motor','stepper','bipolar'].includes(type)){
 let angle=type==='encoder'?(p.position||0)*9:p.angle||0
 if(type==='motor'){
 // Point 50 : la vitesse rejoint sa valeur finale avec la mise en vitesse du moteur.
 const dir=powered?((+(get('IN1')>1.5))-(+(get('IN2')>1.5))):0,duty=Math.max(0,Math.min(1,(get('PWM')??logicVoltage())/logicVoltage())),dt=Math.max(0,t-(p.lastTime||0))
 const rpm=typeof dcMotorStep==='function'?dcMotorStep(p,dir*duty,(lab.load||0)/100,dt,lab):dir*Math.round(180*Math.max(0,duty-(lab.load||0)/100))
 angle=p.angle=(angle+rpm*.006*dt)%360
 p.lastTime=t
 el.querySelector('.rpm').textContent=(powered&&dir&&duty&&(lab.load||0)/100>=duty?'Bloqué':Math.round(rpm)+' tr/min')
 }
 if(type==='stepper'||type==='bipolar')el.querySelector('.rpm').textContent=type==='bipolar'?Math.round(angle/1.8)+' pas':angle.toFixed(1)+'°'+(p.lost?' · '+p.lost+' perdus':'')
 el.querySelector('.shaft').setAttribute('transform','rotate('+angle+' 64 45)')
 }
}
function extraCall(name,args,vm){
 const [a,b,c,d]=args
 if(name.startsWith('ledc')||/^analogWrite(?:Resolution|Freq(?:uency)?)$/.test(name))return ledcCall(name,args,vm)
 if(['sensorValue','screenPrint','setPixel','irRead','cardWrite','cardRead'].includes(name))return peripheralCall(name,args,vm)
 switch(name){
 case 'pixelBrightness':case 'pixelBus':case 'pixelQueue':case 'pixelFlush':return pixelLibrary(name,args,vm)
 case 'screenAt':case 'screenCell':case 'pixelAt':case 'readPart':case 'wifiConnected':return localHardware(name,args,vm)
 case 'tftPins':vm.tftPins=args;return 0
 case 'len':return a.length
 case 'scanBus':case 'oneScan':case 'oneConvert':case 'oneRead':case 'pulseDuty':case 'pulseNs':case 'pyFloat':return serialBusCall(name,args,vm)
 case 'pixel':
 vm.matrix??={}
 if(a>=0&&a<192)vm.matrix[a]='rgb('+[b,c,d].map(n=>Math.max(0,Math.min(255,Number(n)||0))).join(',')+')'
 vm.matrixVersion=(vm.matrixVersion||0)+1;return 0
 case 'lcdPrint':vm.lcd=String(a).padEnd(16)+String(b??'');return 0
 case 'keypad':return parts.find(p=>p.type==='keypad'&&moduleReady(p))?.key||''
 case 'badgeId':return parts.find(p=>p.type==='rfid'&&p.badge&&moduleReady(p))?.uid||''
 case 'encoder':return parts.find(p=>p.type==='encoder'&&moduleReady(p))?.position||0
 default:return moduleCall(name,a,b,vm.port,vm,c)
 }
}
function modulePress(e,p){
 if(!p||!running)return false
 if(p.type==='touch'){
 const [px,py]=point(e),a=-(p.rot||0)*Math.PI/180
 const x=(px-p.x)*Math.cos(a)-(py-p.y)*Math.sin(a)-10
 const y=(px-p.x)*Math.sin(a)+(py-p.y)*Math.cos(a)-12
 const w=modulesV4.touch.width-20
 if(x>=0&&x<w&&y>=0&&y<54){
 p.xAxis=Math.floor(x*240/w);p.yAxis=Math.floor(y*320/54)
 toast('Écran tactile · '+p.xAxis+', '+p.yAxis)
 window.addEventListener('pointerup',()=>{p.xAxis=p.yAxis=-1},{once:true})
 return true
 }
 }
 if(modulesV4[p.type]&&pressPeripheral(e,p))return true
 if(p.type==='keypad'){
 const k=e.target.closest('[data-pad]')
 if(k){p.key='123A456B789C*0#D'[k.dataset.pad];toast('Touche '+p.key);setTimeout(()=>{p.key=''},500);return true}
 }
 if(!['stick','encoder'].includes(p.type))return false
 const [cx,cy]=position(p,64,45)
 if(p.type==='stick'){
 const [x,y]=point(e)
 p.down=Math.hypot(x-cx,y-cy)<9
 }
 const move=ev=>{
 const [x,y]=point(ev)
 if(p.type==='stick'){
 const a=-(p.rot||0)*Math.PI/180
 const axis=n=>Math.round(Math.max(0,Math.min(100,50+n*1.5)))
 p.xAxis=axis((x-cx)*Math.cos(a)-(y-cy)*Math.sin(a))
 p.yAxis=axis((x-cx)*Math.sin(a)+(y-cy)*Math.cos(a))
 }else p.position=Math.round(20+20*Math.atan2(x-cx,cy-y)/Math.PI)
 }
 move(e)
 stage.setPointerCapture(e.pointerId)
 stage.addEventListener('pointermove',move)
 const release=()=>{
 stage.removeEventListener('pointermove',move)
 if(p.type==='stick'){p.down=false;p.xAxis=p.yAxis=50}
 }
 stage.addEventListener('lostpointercapture',release,{once:true})
 return true
}
