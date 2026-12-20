// Exercices guidés (points 91, 94 et 100). Chaque étape est vérifiée sur le montage avant la suivante.
// Les montages de départ sont construits ici ; aucun texte ne vient d'un cours.

const firstLedCode={
 ino:'// Allume la LED reliée à GPIO 4.\nvoid setup() {\n  pinMode(4, OUTPUT);\n  digitalWrite(4, HIGH);\n}\n\nvoid loop() {\n  delay(100);\n}\n',
 py:'# Allume la LED reliée à GPIO 4.\nfrom machine import Pin\nfrom time import sleep_ms\n\nled = Pin(4, Pin.OUT)\nled.on()\n\nwhile True:\n    sleep_ms(100)\n'
}
const knobCode={
 ino:'// Lit la tension du potentiomètre sur GPIO 34 (0 à 4095).\nvoid setup() {\n  Serial.begin(115200);\n}\n\nvoid loop() {\n  Serial.println(analogRead(34));\n  delay(200);\n}\n',
 py:'# Lit la tension du potentiomètre sur GPIO 34 (0 à 4095).\nfrom machine import ADC, Pin\nfrom time import sleep_ms\n\nadc = ADC(Pin(34))\nadc.atten(ADC.ATTN_11DB)\n\nwhile True:\n    print(adc.read())\n    sleep_ms(200)\n'
}
// Le montage LED et bouton de la galerie, sans ses fils, ou avec.
const buttonCircuit=(keep=true)=>{const d=JSON.parse(exampleCircuit);return {name:'LED et bouton',parts:d.parts,wires:keep?d.wires:[],files:{'sketch.ino':initialCode,'main.py':pyExample},activeFile:'sketch.ino'}}

// Diagnostic de carte (point 94) : six pannes possibles, une seule tirée au sort. Le montage de référence est celui de la galerie.
const boardFaults={
 entree:{text:'Le fil de l’entrée GPIO 18 est coupé',make:d=>{d.lab.contacts={'cpu:b8|board:j21':1e7}},fixed:()=>ohmsBetween('cpu:b8','board:j21')<1},
 sortie:{text:'Le fil de la sortie GPIO 4 est coupé',make:d=>{d.lab.contacts={'cpu:b4|board:j7':1e7}},fixed:()=>ohmsBetween('cpu:b4','board:j7')<1},
 masse:{text:'La masse de la LED est coupée',make:d=>{d.lab.contacts={'board:-7|board:g11':1e7}},fixed:()=>ohmsBetween('board:g11','cpu:b1')<1},
 led:{text:'La LED est grillée',make:d=>{d.lab.faults=[{id:'f1',at:0,for:0,every:0,kind:'cut',part:'D'}]},fixed:()=>!(lab.faults||[]).some(f=>f.part==='D')},
 broche:{text:'La sortie GPIO 4 de la carte ne répond plus',make:d=>{d.lab.faults=[{id:'f1',at:0,for:0,every:0,kind:'low',wires:['cpu:b4|cpu:b4'],end:'cpu:b4'}]},fixed:()=>!(lab.faults||[]).some(f=>f.end==='cpu:b4')},
 valeur:{text:'La résistance n’a pas la bonne valeur',make:d=>{d.parts.find(p=>p.id==='R').value=22000},fixed:()=>Math.abs((part('R')?.value||0)-220)<=22}
}
const faultOrder=Object.keys(boardFaults)
const meter=(title,text,unit,a,b,ref,tol,when)=>({do:'mesure',title,text,unit,a,b,ref,tol,...(when?{when}:{})})

const lampFaults={inversee:'La LED est à l’envers',masse:'La masse de la LED est oubliée',broche:'La LED est sur la mauvaise broche',resistance:'La résistance a été remplacée par un fil'}
const exerciseList=[
 {id:'premier',name:'Premier montage',level:0,minutes:10,about:'Un canevas vide, une LED qui s’allume, puis un groupe que l’on déplace.',
  start:()=>({...blankProject('Premier montage')}),
  steps:[
   {do:'piece',kind:'carte',title:'Pose une carte',text:'Ouvre Composants, famille ESP32, puis choisis ESP32 DevKit V1. Une autre carte convient si elle a une broche GPIO 4.'},
   {do:'piece',kind:'led',title:'Pose une LED',text:'Ajoute une LED près de la carte.'},
   {do:'piece',kind:'resistance',title:'Pose une résistance',text:'Ajoute une résistance. 220 Ω protège la LED.'},
   {do:'liaison',a:'carte:GPIO4',b:'led:A',via:'resistance',title:'Relie la sortie à la LED',text:'Touche la broche GPIO 4 de la carte, puis une patte de la résistance. Relie l’autre patte à la patte A (+) de la LED.'},
   {do:'liaison',a:'led:K',b:'carte:GND',title:'Ferme le circuit',text:'Relie la patte K (−) de la LED à une borne GND de la carte.'},
   {do:'programme',pin:4,fill:firstLedCode,title:'Donne le programme',text:'Le programme met GPIO 4 à l’état haut. Touche « Mettre le programme », ou écris-le.'},
   {do:'led',who:'led',title:'Allume la LED',text:'Lance la simulation. La LED doit s’allumer.'},
   {do:'groupe',n:2,title:'Déplace la LED et sa résistance',text:'Arrête la simulation. Entoure la LED et la résistance d’un rectangle, puis fais-les glisser ensemble. Au doigt : maintiens, puis glisse. Au clavier : flèches.'}
  ]},
 {id:'bouton',name:'LED commandée par un bouton',level:0,minutes:15,about:'Câbler une entrée avec rappel interne, puis mesurer ses deux tensions.',
  start:()=>({...buttonCircuit(false),name:'LED et bouton · à câbler'}),
  steps:[
   {do:'liaison',a:'carte:GND',b:'led:K',title:'Masse de la LED',text:'Relie une borne GND au rail « − » de la plaque, puis le rail à la rangée de la patte K.'},
   {do:'liaison',a:'carte:GPIO4',b:'led:A',via:'resistance',title:'Sortie vers la LED',text:'Relie GPIO 4 à la rangée de la résistance. La résistance mène à la patte A.'},
   {do:'liaison',a:'carte:GPIO18',b:'bouton:*',title:'Entrée vers le bouton',text:'Relie GPIO 18 à un côté du bouton.'},
   {do:'liaison',a:'carte:GND',b:'bouton:*',title:'Bouton vers la masse',text:'Relie l’autre côté du bouton à la masse.'},
   {do:'propre',title:'Aucune erreur',text:'Le studio ne doit plus trouver d’erreur. Touche « Indice » si une étape bloque.'},
   {do:'tension',at:'carte:GPIO18',min:3,max:3.4,when:'repos',title:'Entrée au repos',text:'Lance la simulation sans appuyer. Le rappel interne tient GPIO 18 près de 3,3 V.'},
   {do:'tension',at:'carte:GPIO18',max:.3,when:'appui',title:'Entrée appuyée',text:'Garde le bouton appuyé (touche B, ou le doigt sur le bouton). GPIO 18 tombe à 0 V.'},
   {do:'led',who:'led',when:'appui',title:'La LED répond',text:'Bouton appuyé, la LED s’allume.'},
   {do:'led',who:'led',on:false,when:'repos',title:'La LED s’éteint',text:'Relâche le bouton : la LED s’éteint.'}
  ]},
 {id:'diviseur',name:'Mesurer une tension',level:1,minutes:15,about:'Un potentiomètre, une entrée analogique et le moniteur série.',
  start:()=>({name:'Potentiomètre et entrée analogique',parts:[{id:'cpu',type:'esp',x:112,y:0},{id:'P',type:'pot',x:240,y:300,value:20}],wires:[],files:{'sketch.ino':knobCode.ino,'main.py':knobCode.py},activeFile:'sketch.ino'}),
  steps:[
   {do:'liaison',a:'potentiometre:VCC',b:'carte:3V3',title:'Alimente le potentiomètre',text:'Relie VCC du potentiomètre à 3V3 de la carte.'},
   {do:'liaison',a:'potentiometre:GND',b:'carte:GND',title:'Masse du potentiomètre',text:'Relie GND du potentiomètre à GND de la carte.'},
   {do:'liaison',a:'potentiometre:SIG',b:'carte:GPIO34',title:'Signal vers l’entrée',text:'Relie SIG, la patte du milieu, à GPIO 34.'},
   {do:'marche',title:'Lance la simulation',text:'Ouvre aussi le moniteur série : une valeur s’affiche toutes les 200 ms.'},
   {do:'tension',at:'potentiometre:SIG',min:1.55,max:1.75,title:'Règle la moitié',text:'Touche le potentiomètre, puis règle sa position jusqu’à 1,65 V environ sur SIG.'},
   {do:'serie',min:1900,max:2200,title:'Lis la valeur',text:'Le moniteur série doit afficher une valeur proche de 2 048, la moitié de 4 095.'}
  ]},
 {id:'voyant',name:'Réparer un voyant',level:0,minutes:10,about:'Une panne au hasard : LED inversée, masse oubliée, mauvaise broche ou résistance retirée.',
  faults:lampFaults,
  start:f=>{
   const d={...buttonCircuit(),name:'Voyant en panne'}
   if(f==='inversee'){const p=d.parts.find(p=>p.id==='D');p.anodeRight=!p.anodeRight}
   if(f==='masse')d.wires=d.wires.filter(w=>w[1]!=='board:g11')
   if(f==='broche')for(const w of d.wires)if(w[0]==='cpu:b4')w[0]='cpu:b5'
   if(f==='resistance'){d.parts=d.parts.filter(p=>p.id!=='R');d.wires.push(['board:f7','board:f13',2,[]])}
   return d
  },
  steps:f=>[
   {do:'marche',title:'Observe',text:'Lance la simulation et appuie sur le bouton (touche B). Quelque chose ne va pas : regarde la LED et les messages.'},
   {do:'choix',options:Object.values(lampFaults),answer:Object.keys(lampFaults).indexOf(f),title:'Trouve la panne',text:'Regarde le montage et le programme. Touche « Indice » si tu hésites : l’indice dépend de l’erreur réelle.'},
   {do:'propre',title:'Répare',text:'Corrige le montage. Le studio ne doit plus trouver d’erreur.'},
   {do:'led',who:'led',when:'appui',title:'Vérifie avec le bouton',text:'Bouton appuyé, la LED s’allume.'}
  ]},
 {id:'carte',name:'Diagnostic de carte',level:1,minutes:20,about:'Mesure l’entrée, la sortie et la continuité, compare au montage de référence, puis répare.',
  faults:Object.fromEntries(faultOrder.map(k=>[k,boardFaults[k].text])),
  reference:()=>buttonCircuit(),
  start:f=>{const d={...buttonCircuit(),name:'Carte à diagnostiquer',lab:{}};boardFaults[f].make(d);return d},
  steps:f=>[
   {do:'marche',title:'Observe la panne',text:'Lance la simulation et appuie sur le bouton (touche B). Sur la référence, la LED s’allume.'},
   meter('Entrée au repos','Bouton relâché, pointe rouge sur GPIO 18, pointe noire sur GND.','volts','carte:GPIO18','carte:GND',3.3,.2,'repos'),
   meter('Entrée appuyée','Même mesure, bouton appuyé (garde la touche B enfoncée).','volts','carte:GPIO18','carte:GND',0,.2,'appui'),
   meter('Sortie, bouton appuyé','Pointe rouge sur GPIO 4, pointe noire sur GND, bouton appuyé.','volts','carte:GPIO4','carte:GND',3.3,.2,'appui'),
   meter('Tension de la LED','Bouton appuyé : pointe rouge sur la rangée de la patte A (g13), noire sur la rangée de la patte K (g11).','volts','board:g13','board:g11',1.9,.2,'appui'),
   meter('Résistance du trajet de sortie','Arrête la simulation. Ohmmètre entre GPIO 4 et la rangée de la patte A (g13).','ohms','carte:GPIO4','board:g13',220,22),
   meter('Continuité de la masse','Toujours hors tension : entre la rangée de la patte K (g11) et GND.','ohms','board:g11','carte:GND',0,2),
   meter('Continuité de l’entrée','Hors tension : entre GPIO 18 et le côté du bouton relié à l’entrée (f21).','ohms','carte:GPIO18','board:f21',0,2),
   {do:'choix',options:faultOrder.map(k=>boardFaults[k].text),answer:faultOrder.indexOf(f),title:'Conclus',text:'Quelle mesure s’écarte de la référence ? Elle désigne la pièce en panne.'},
   {do:'repare',test:()=>boardFaults[f].fixed(),title:'Répare',text:'Refais le fil, change la valeur, ou remplace la pièce : sélectionne-la, puis « Remplacer par une pièce neuve ».'},
   {do:'led',who:'led',when:'appui',title:'Comme la référence',text:'Bouton appuyé, la LED s’allume.'},
   {do:'led',who:'led',on:false,when:'repos',title:'Et au repos',text:'Bouton relâché, elle s’éteint.'}
  ]},
 {id:'capteur',name:'Alerte de température',level:1,minutes:20,about:'Câbler un DHT22 et une LED, puis faire varier la température.',
  start:()=>{const d=exampleProject(1,'wire');delete d.lab;d.name='Alerte de température · à câbler';return d},
  steps:[
   {do:'liaison',a:'temperature:VCC',b:'carte:3V3',title:'Alimente le capteur',text:'Relie VCC du DHT22 à 3V3.'},
   {do:'liaison',a:'temperature:GND',b:'carte:GND',title:'Masse du capteur',text:'Relie GND du DHT22 à GND.'},
   {do:'liaison',a:'temperature:DATA',b:'carte:GPIO27',title:'Données du capteur',text:'Relie DATA à GPIO 27.'},
   {do:'liaison',a:'carte:GPIO15',b:'led:A',via:'resistance',title:'Sortie vers la LED',text:'GPIO 15, la résistance, puis la patte A de la LED.'},
   {do:'liaison',a:'led:K',b:'carte:GND',title:'Masse de la LED',text:'La patte K de la LED va à GND.'},
   {do:'serie',find:'°C',title:'Lis la température',text:'Lance la simulation et ouvre le moniteur série. Une mesure arrive toutes les 2 secondes.'},
   {do:'led',who:'led',title:'Chauffe',text:'Sélectionne le capteur et monte la température à 30 °C. Au-dessus de 25 °C, la LED s’allume.'},
   {do:'led',who:'led',on:false,title:'Refroidis',text:'Redescends à 20 °C : la LED s’éteint à la mesure suivante.'}
  ]}
]
// Un exercice prêt à suivre : ses étapes dépendent parfois de la panne tirée.
function exerciseOf(id,fault){
 const e=exerciseList.find(x=>x.id===id)
 if(!e)return null
 const f=e.faults&&Object.hasOwn(e.faults,fault)?fault:e.faults?Object.keys(e.faults)[0]:''
 const steps=(typeof e.steps==='function'?e.steps(f):e.steps).map(s=>({...s,text:s.text||'',title:s.title||stepKinds[s.do]}))
 return {...e,fault:f,steps}
}
// Projet de départ, avec sa progression à zéro. Une panne non choisie est tirée au sort.
function exerciseProject(id,fault){
 const e=exerciseList.find(x=>x.id===id),keys=e.faults?Object.keys(e.faults):[]
 const f=keys.includes(fault)?fault:keys.length?keys[Math.floor(Math.random()*keys.length)]:''
 const d=e.start(f)
 d.lab={...d.lab,exo:newExo(id,f?{fault:f}:{})}
 d.tags=[...new Set([...(d.tags||[]),'Exercice'])]
 return d
}
