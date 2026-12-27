// Description en mots de chaque pièce et de chaque borne (point 95) : un nom, une fonction, un état.
// Ces textes servent au lecteur d'écran, à la liste des pièces et à la description du montage. Aucun accès à la page ici.

// Fonction de chaque type de pièce, en une phrase courte.
const partRoles={
 led:'diode électroluminescente : s’allume quand le courant va de A vers K',rgb:'LED trois couleurs, rouge, vert et bleu',bar:'barre de dix LED',
 res:'résistance : limite le courant',touchPad:'touche tactile : une surface de cuivre qui sent le doigt',capacitor:'condensateur : stocke une charge et lisse une tension',diode:'diode : laisse passer le courant de A vers K seulement',inductor:'bobine : s’oppose aux changements brusques du courant',
 button:'bouton poussoir : relie ses deux côtés tant qu’il est appuyé',smallButton:'petit bouton poussoir : relie ses deux côtés tant qu’il est appuyé',toggle:'interrupteur à deux positions',dip:'huit petits interrupteurs',
 pot:'potentiomètre : donne sur SIG une tension réglable',slider:'potentiomètre linéaire : donne sur SIG une tension réglable',stick:'joystick : deux tensions réglables et un bouton',encoder:'encodeur rotatif : compte les crans',keypad:'clavier de seize touches',
 dht:'capteur de température et d’humidité',ds:'sonde de température numérique',ntc:'thermistance : sa résistance suit la température',ldr:'photorésistance : capteur de lumière',sonar:'capteur de distance à ultrasons',motion:'détecteur de mouvement infrarouge',gas:'capteur de gaz',
 load5:'capteur de poids jusqu’à 5 kg',load50:'capteur de poids jusqu’à 50 kg',imu:'accéléromètre et gyroscope',baro:'capteur de pression et de température',rtc:'horloge temps réel',ir:'récepteur infrarouge',remote:'télécommande infrarouge',rfid:'lecteur de badges sans contact',
 oled:'écran OLED de 128 sur 64 points',grove:'écran OLED',nokia:'écran graphique',tft:'écran couleur',touch:'écran couleur tactile',paper:'écran à encre électronique',lcd:'écran de deux lignes de seize caractères',lcd20:'écran de quatre lignes',lcdParallel:'écran de deux lignes, en parallèle',lcdWide:'écran de quatre lignes, en parallèle',
 seven:'afficheur à sept segments',quad:'afficheur de quatre chiffres',tm:'afficheur de quatre chiffres piloté par deux fils',tmDP:'afficheur de quatre chiffres avec points',matrix:'matrice de LED',maxLed:'pilote de matrice de LED',
 pixel:'LED adressable',ring:'anneau de LED adressables',strip:'ruban de LED adressables',gridLed:'matrice de LED adressables',meter:'jauge de LED adressables',
 servo:'servomoteur : tourne à l’angle demandé',motor:'moteur à courant continu avec son pilote',stepper:'pilote de moteur pas à pas',bipolar:'moteur pas à pas',twoAxis:'moteur à deux axes',driver:'pilote de moteur pas à pas',
 relay:'relais : un interrupteur commandé par la carte',dualRelay:'relais double',buzz:'buzzer : sonne quand SIG est à l’état haut',
 inv:'porte logique NON',and2:'porte logique ET',or2:'porte logique OU',xor2:'porte logique OU exclusif',nand2:'porte logique NON-ET',nor2:'porte logique NON-OU',xnor2:'porte logique NON-OU exclusif',mux:'aiguillage de deux entrées',dff:'bascule D',dfr:'bascule D avec remise à zéro',dfsr:'bascule D avec mise à un et à zéro',osc:'horloge : un signal carré',
 shiftOut:'registre à décalage : huit sorties par trois fils',shiftIn:'registre à décalage : huit entrées par trois fils',nlsf:'registre à décalage',mux16:'multiplexeur de seize voies',
 supply:'alimentation de 5 V',ground:'masse, 0 V',jonction:'jonction : deux fils qui se touchent',junction:'jonction de fils',probe8:'analyseur logique de huit voies',
 sd:'carte mémoire',caption:'texte affiché sur le montage',logoMark:'repère graphique',wifi:'point d’accès Wi-Fi simulé',customChip:'puce personnalisée',e22:'module radio ESP32',
 full:'plaque d’essai de 830 trous : les cinq trous d’une colonne sont reliés',half:'plaque d’essai de 400 trous : les cinq trous d’une colonne sont reliés',miniBB:'petite plaque d’essai : les cinq trous d’une colonne sont reliés'
}
const partRole=p=>isBoard(p)?'carte programmable : exécute le programme, en '+String(boardVoltage(p)).replace('.',',')+' V':partRoles[p.type]||catalog[p.type]?.name||p.type
// Fonction d'une borne, d'après son nom.
const pinRoles={GND:'masse, 0 V',AGND:'masse analogique',VSS:'masse, 0 V','3V3':'alimentation 3,3 V','3.3V':'alimentation 3,3 V','5V':'alimentation 5 V',VIN:'entrée d’alimentation',VBUS:'alimentation USB, 5 V',VSYS:'alimentation de la carte',VCC:'alimentation',VDD:'alimentation',VMOT:'alimentation du moteur',
 SDA:'données I²C',SCL:'horloge I²C',XDA:'données I²C auxiliaires',XCL:'horloge I²C auxiliaire',MOSI:'données SPI vers le module',MISO:'données SPI vers la carte',SCK:'horloge SPI',CLK:'horloge',CS:'sélection du module',CE:'sélection du module',DIN:'entrée de données',DOUT:'sortie de données',DI:'entrée de données',DO:'sortie de données',
 TX:'émission série',RX:'réception série',SIG:'signal',DATA:'données',DQ:'données',DAT:'données',OUT:'sortie',EN:'mise en marche',RST:'remise à zéro',RESET:'remise à zéro',RUN:'remise à zéro',NC:'non reliée',AREF:'référence analogique',REF:'référence analogique',
 COM:'commun',NO:'contact ouvert au repos',NC1:'contact fermé au repos',TRIG:'déclenchement',ECHO:'écho',IRQ:'interruption',INT:'interruption',PWM:'vitesse, en largeur d’impulsion',IN1:'sens 1',IN2:'sens 2',STEP:'un pas par impulsion',DIR:'sens de rotation',Q:'sortie',D:'donnée',S:'choix de l’entrée',A:'entrée A',B:'entrée B'}
function pinPurpose(p,pin){
 if(p.type==='led'||p.type==='diode')return pin.id==='A'?'anode, côté plus':'cathode, côté moins'
 if(['res','capacitor','inductor'].includes(p.type))return 'patte '+pin.id
 if(roleTypes.bouton.includes(p.type))return 'contact du côté '+(pin.net==='L'||['1','3'].includes(pin.id)?'gauche':'droit')
 if(breadboardTypes.includes(p.type))return /^[+\-PN]/.test(pin.id)?'rail '+(/^[+P]/.test(pin.id)?'plus':'moins'):'trou de la colonne '+pin.id.slice(1)+', rangées '+('abcde'.includes(pin.id[0])?'a à e':'f à j')
 if(isBoard(p)&&pin.num!=null){
  const analog=(typeof analogNames!=='undefined'&&analogNames[p.type]?.includes(pin.num))||/^A\d/.test(pin.label||'')
  return 'entrée ou sortie numérique, GPIO '+pin.num+(analog?', entrée analogique possible':'')
 }
 const label=pin.label||pin.id
 return pinRoles[label]||pinRoles[label.replace(/[.\d]+$/,'')]||'borne '+label
}
const pinName=(p,pin)=>(pin.name||pin.label||pin.id).split(' · ')[0]
// État lisible d'une pièce, simulation lancée ou non. lit : luminosité des LED, si connue.
function partState(p,lit={}){
 const v=k=>vm&&io?io.voltage(p.id+':'+k):undefined,list=[]
 if(p.type==='led'){
  if(vm)list.push(lit[p.id]>.05?'allumée':'éteinte')
  if(vm&&Number.isFinite(io.currents?.[p.id]))list.push((io.currents[p.id]*1000).toFixed(1).replace('.',',')+' mA')
  list.push('couleur '+(colorWords[p.color]||p.color))
 }
 if(p.type==='res')list.push(p.value>=1000?(p.value/1000).toLocaleString('fr-FR')+' kΩ':p.value+' Ω')
 if(roleTypes.bouton.includes(p.type))list.push(pressed.has(p.id)?'appuyé':'relâché')
 if(p.type==='touchPad')list.push(pressed.has(p.id)?'touchée':'sans doigt')
 if(['pot','slider'].includes(p.type))list.push('position '+(p.value??50)+' %')
 if(vm?.tips?.has(p.id))list.push(vm.tips.get(p.id))
 if(['lcd','lcd20','lcdParallel','lcdWide','tm','tmDP'].includes(p.type)&&vm?.screens?.has(p.id)){const seen=vm.screens.get(p.id).filter(s=>s.trim()).map(s=>'« '+s.trim()+' »');list.push(seen.length?'affiche '+seen.join(' puis '):'n’affiche rien')}
 if(p.type==='dht')list.push(p.kind||'DHT22',(p.temperature??22)+' °C',(p.humidity??54)+' % d’humidité')
 if(p.type==='servo')list.push('angle '+(p.angle??90)+'°')
 if(p.type==='capacitor')list.push((p.capacitance||100)+' µF')
 if(p.type==='diode'){list.push(diodeKind(p).name.toLowerCase());if(vm&&Number.isFinite(io.currents?.[p.id]))list.push(Math.abs(io.currents[p.id])>1e-6?'passante, '+(io.currents[p.id]*1000).toFixed(1).replace('.',',')+' mA':'bloquée')}
 if(p.type==='inductor'){list.push((p.inductance||100)+' mH',(p.ohms||70)+' Ω');if(vm&&Number.isFinite(io.currents?.[p.id]))list.push((io.currents[p.id]*1000).toFixed(1).replace('.',',')+' mA');if(vm&&io.capState?.[p.id]?.peak>1)list.push('pic de '+Math.round(io.capState[p.id].peak)+' V à la coupure')}
 if(p.type==='ldr')list.push((p.lux??500)+' lux')
 if(p.type==='sonar')list.push((p.distance??40)+' cm')
 if(p.type==='relay')list.push(p.closed?'contact fermé':'contact ouvert')
 if(vm&&(p.type==='tft'||p.type==='touch')){const text=vm.rasters?.get(p.id)?.said?.split('\n').map(s=>s.trim()).filter(Boolean).slice(-4).join(', ');list.push(text?'affiche : '+text:'aucun texte affiché')}
 if(isBoard(p))list.push(p===controller()?(vm?.sleep?vm.sleep.deep?'en veille profonde':'en veille légère':vm?'programme en marche':'carte active'):'carte secondaire')
 if(p.locked)list.push('verrouillée')
 return list.join(', ')
}
const colorWords={'#f3262c':'rouge','#13d4e5':'bleu clair','#4ade80':'verte','#facc15':'jaune','#ffffff':'blanche'}
// Bornes reliées à une borne, hors trous de plaque : « R1 · 1, U1 · GPIO 4 ».
function linkedText(key,nets){
 const [id]=key.split(':'),peers=(nets?nets.nets.get(nets.root(key)):peersOf(key))||[]
 const named=peers.filter(k=>{const p=part(k.split(':')[0]);return k!==key&&p&&p.id!==id&&!breadboardTypes.includes(p.type)&&p.type!=='jonction'})
 return named.length?named.slice(0,4).map(pinLabel).join(', ')+(named.length>4?' et '+(named.length-4)+' autres':''):'aucune autre pièce'
}
function describePin(key,nets){
 const [id,k]=key.split(':'),p=part(id),pin=p&&layoutPins(p).find(q=>q.id===k)
 if(!pin)return key
 const v=vm&&io?io.voltage(key):undefined
 return pinName(p,pin)+', '+tag(p)+'. '+pinPurpose(p,pin)+'. Reliée à '+linkedText(key,nets)+'.'+(vm?' '+(Number.isFinite(v)?v.toFixed(2).replace('.',',')+' V.':'En l’air.'):'')
}
function describePart(p,lit){
 const state=partState(p,lit)
 return tag(p)+', '+(catalog[p.type]?.name||p.type)+(state?', '+state:'')+'. '+partRole(p)+'.'
}
// Le montage entier, en quelques phrases : pièces, puis liaisons entre pièces.
function describeCircuit(lit={}){
 const shown=parts.filter(p=>p.type!=='jonction')
 if(!shown.length)return ['Canevas vide.']
 const out=[shown.length+' pièce'+(shown.length>1?'s':'')+', '+wires.length+' fil'+(wires.length>1?'s':'')+(vm?', simulation en marche.':', simulation arrêtée.')]
 for(const p of shown)out.push(describePart(p,lit))
 const pairs=componentPairs()
 if(pairs.length)out.push('Liaisons : '+pairs.slice(0,60).map(x=>x.split(' ↔ ').map(pinLabel).join(' avec ')).join(' ; ')+(pairs.length>60?' ; et '+(pairs.length-60)+' autres.':'.'))
 return out
}
