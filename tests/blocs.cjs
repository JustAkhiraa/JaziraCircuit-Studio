// Exécuter avec node tests/blocs.cjs. Blocs reliés au texte (js/blocks.js) et bibliothèques du projet (js/libraries.js).
const { readFileSync, readdirSync, statSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..'),files=eval(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=(\[.*?\])/)[1]).concat('library-index','libraries','blocks')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
const sketches=[];(function walk(dir){for(const n of readdirSync(dir)){const p=join(dir,n);if(statSync(p).isDirectory())walk(p);else if(n.endsWith('.ino'))sketches.push([n,readFileSync(p,'utf8')])}})(join(root,'exemples'))
for(const c of JSON.parse(readFileSync(join(__dirname,'cpp-cas.json'),'utf8')))sketches.push([c.nom,c.code])
runInNewContext(source+"\n;let code={value:''},io;("+verify.toString()+')(sketches)',{sketches,assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout})

function verify(sketches){
 const src=`#include <Wire.h>
#define LED 13 // la LED rouge
int compteur = 0;   // nombre d'appuis
const int BOUTON = 4;

void clignote(int fois) {
  for (int i = 0; i < fois; i++) {
    digitalWrite(LED, HIGH); // allume
    delay(100);
    digitalWrite(LED, LOW);
    delay(100);
  }
}

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  // Lecture du bouton
  if (digitalRead(BOUTON) == LOW) {
    compteur++;
    clignote(3);
  } else if (compteur > 10) compteur = 0;
  else {
    Serial.println("Appuis : " + String(compteur));
  }
  switch (compteur) { case 1: break; }
  delay(50);
}
`
 const t=blockTree(src),fn=name=>blockTree(cur).functions.find(f=>f.name===name).body;let cur=src
 assert.equal(t.error,null)
 assert.deepEqual(t.functions.map(f=>f.name).join(),'clignote,setup,loop')
 assert.deepEqual(t.globals.map(g=>g.title+'='+g.fields.at(-1).value).join('|'),'Constante LED=13|Créer une variable int=0|Créer une variable const int=4')
 const loop=t.functions[2].body
 assert.equal(loop.items.map(b=>b.kind).join(),'logique,texte,temps');assert.equal(t.texts.length,1);assert.match(t.texts[0].title,/switch/);assert.equal(t.texts[0].line,29)
 assert.equal(loop.items[0].fields[0].value,'digitalRead(BOUTON) == LOW');assert.equal(loop.items[0].bodies[1].items[0].title,'Si')
 assert.equal(t.functions[0].body.items[0].title,'Répéter avec i');assert.equal(t.functions[0].body.items[0].fields.map(f=>f.value).join(),'0,fois')
 // Changer une valeur ne touche que cette valeur.
 const ok=r=>{assert.equal(r.error,undefined,r.error);cur=r.text;return r.text}
 let next=ok(blockSetField(src,loop.items[2].fields[0],'75'));assert.equal(next,src.replace('delay(50)','delay(75)'))
 next=ok(blockSetField(src,t.globals[0].fields[0],'25'));assert.equal(next,src.replace('LED 13 //','LED 25 //'))
 next=ok(blockSetField(src,t.functions[1].body.items[0].fields[1],'INPUT'));assert.equal(next,src.replace('LED, OUTPUT','LED, INPUT'))
 for(const wrong of ['','1; delay(5)','a b','(3','1 // x','{'])assert.ok(blockSetField(src,loop.items[2].fields[0],wrong).error,'refus attendu : '+wrong)
 assert.equal(blockSetField(src,loop.items[0].bodies[1].items[0].bodies[1].items[0].fields[0],'"a;b // c"').error,undefined)
 // Retirer, déplacer, copier, ajouter.
 cur=src;ok(blockRemove(cur,fn('clignote').items[0].bodies[0],0));assert.equal(cur,src.replace('    digitalWrite(LED, HIGH); // allume\n',''))
 cur=src;ok(blockMove(cur,fn('setup'),0,1));assert.equal(cur,src.replace('  pinMode(LED, OUTPUT);\n  Serial.begin(115200);\n','  Serial.begin(115200);\n  pinMode(LED, OUTPUT);\n'))
 ok(blockMove(cur,fn('setup'),1,-1));assert.equal(cur,src);assert.match(blockMove(cur,fn('setup'),1,1).error,/au bout/)
 cur=src;ok(blockDuplicate(cur,fn('setup'),1));assert.equal(cur,src.replace('  Serial.begin(115200);\n','  Serial.begin(115200);\n  Serial.begin(115200);\n'))
 cur=src;ok(blockInsert(cur,fn('loop'),0,'delay(1);'));assert.equal(cur,src.replace('  if (digitalRead','  delay(1);\n  if (digitalRead'))
 cur=src;ok(blockInsert(cur,fn('loop'),3,'if (compteur) {\n}'));assert.equal(cur,src.replace('  delay(50);\n}','  delay(50);\n  if (compteur) {\n  }\n}'))
 ok(blockInsert(cur,fn('loop').items[3].bodies[0],0,'compteur--;'));assert.match(cur,/  if \(compteur\) \{\n    compteur--;\n  \}\n\}/)
 // « else if (…) compteur = 0; » n'a pas d'accolades : l'ajout les met, le retrait laisse un contenu vide.
 cur=src;const alone=()=>fn('loop').items[0].bodies[1].items[0].bodies[0];assert.equal(alone().braces,false)
 ok(blockInsert(cur,alone(),1,'delay(5);'));assert.equal(alone().braces,true);assert.equal(alone().items.length,2)
 cur=src;ok(blockRemove(cur,alone(),0));assert.equal(alone().items.length,0)
 // Fonction vide et programme abîmé.
 cur='void setup() {}\nvoid loop() {}\n';ok(blockInsert(cur,fn('loop'),0,'delay(10);'));assert.equal(cur,'void setup() {}\nvoid loop() {\n  delay(10);\n}\n')
 assert.match(blockTree('void setup(){ delay(1) }\nvoid loop(){}').error,/Ligne 1 .*point-virgule/)
 // Chaque bloc proposé s'ajoute et se relit comme un vrai bloc, jamais comme un bloc texte.
 for(const [,label,snippet] of blockPalette){cur='void setup() {\n}\nvoid loop() {\n}\n';ok(blockInsert(cur,fn('loop'),0,snippet));const b=fn('loop').items[0];assert.ok(b&&b.kind!=='texte',label)}
 // Tous les croquis du projet : lecture complète, chaque bloc couvre exactement son texte, copies et retraits réversibles.
 let blocks=0,texts=0
 for(const [name,text] of sketches){
  const tree=blockTree(text);assert.equal(tree.error,null,name+' · '+tree.error);texts+=tree.texts.length
  const visit=parent=>{let end=parent.from;for(const [i,b] of parent.items.entries()){
   blocks++;assert.ok(b.from>=end&&b.to<=parent.to&&b.to>b.from,name+' ligne '+b.line);end=b.to
   for(const f of b.fields)assert.ok(f.from>=b.from&&f.to<=b.to&&f.value.trim()&&f.value===text.slice(f.from,f.to),name+' ligne '+b.line+' '+f.label)
   if(parent.braces&&blocks%7===0){
    const twice=blockDuplicate(text,parent,i);assert.equal(twice.error,undefined,name+' ligne '+b.line+' '+twice.error)
    const gone=blockRemove(text,parent,i);assert.equal(gone.error,undefined,name+' ligne '+b.line)
   }
   b.bodies.forEach(visit)}}
  tree.functions.forEach(f=>visit(f.body))
 }
 // --- Bibliothèques.
 const plan=(text,list,board='s3')=>libraryPlan({'sketch.ino':text},list,board),names=p=>p.items.map(w=>w.name+'@'+w.version)
 const oled=plan('#include <Wire.h>\n#include <Adafruit_GFX.h>\n#include <Adafruit_SSD1306.h>\n// #include <DHT.h>')
 assert.deepEqual(oled.items.map(w=>w.name).join(),'Adafruit BusIO,Adafruit GFX Library,Adafruit SSD1306');assert.equal(oled.issues.length,0);assert.ok(oled.headers[0].core)
 assert.equal(oled.items[0].by.join(),'Adafruit GFX Library');assert.ok(oled.items.every(w=>w.version===w.latest))
 // Version choisie à la main, gardée dans la liste et dans la commande.
 const old=libraryIndex['Adafruit GFX Library'].v[3][0],fixed=plan('#include <Adafruit_SSD1306.h>','Adafruit GFX Library@'+old)
 assert.ok(names(fixed).includes('Adafruit GFX Library@'+old));assert.ok(installCommand(fixed).includes('"Adafruit GFX Library@'+old+'"'));assert.ok(fixed.text.endsWith('\n'))
 assert.match(plan('','DHT sensor library@0.0.9').issues[0].text,/absente de l’index/)
 // Contraintes de version.
 for(const [v,rule,want] of [['1.2.9','>=1.2.9 && <2.0.0',true],['2.0.0','>=1.2.9 && <2.0.0',false],['1.0.6','=1.0.6',true],['2.4.0','^2.1.0',true],['3.0.0','^2.1.0',false],['1.0.0','',true],['2.8','>=2.8.0',true]])assert.equal(versionFits(v,rule),want,v+' '+rule)
 libraryIndex['Essai A']={h:['EssaiA.h'],arch:['*'],v:[['1.0.0',[['Essai B','>=2.0.0']]]]};libraryIndex['Essai B']={h:['EssaiB.h'],arch:['*'],v:[['2.1.0',[]],['1.5.0',[['Essai A','']]]]}
 assert.match(plan('#include <EssaiA.h>','Essai B@1.5.0').issues[0].text,/Essai A demande Essai B >=2\.0\.0, mais la version 1\.5\.0/)
 assert.deepEqual(names(plan('#include <EssaiA.h>')).join(),'Essai B@2.1.0,Essai A@1.0.0')
 // Bibliothèques reconnues : étape à intervalle, et deux fonctions de même nom.
 {const b=blockTree('#include <FastLED.h>\nCRGBArray<8> leds;\nint f(int a){return a;}\nint f(float a){return 2;}\nvoid setup(){}\nvoid loop(){EVERY_N_MILLIS(20){leds.fadeToBlackBy(4);}}');assert.equal(b.error,null);assert.equal(b.functions.filter(f=>f.name==='f').length,2);const e=b.functions.at(-1).body.items[0];assert.equal(e.title,'Répéter à intervalle régulier');assert.equal(e.fields[0].value,'20');assert.equal(e.bodies[0].items.length,1)}
 // Carte et fichiers inconnus.
 assert.match(plan('#include <Servo.h>').issues[0].text,/ESP32Servo/);assert.equal(plan('#include <Servo.h>','','uno').issues.length,0)
 assert.match(plan('#include <Machin.h>').issues[0].text,/Machin\.h : bibliothèque inconnue/);assert.equal(libraryPlan({'sketch.ino':'#include "capteur.h"','capteur.h':''},'','s3').headers.length,0)
 console.log(sketches.length+' croquis, '+blocks+' blocs relus à leur place exacte ('+texts+' en texte). Modifications, '+(Object.keys(libraryIndex).length-2)+' bibliothèques et leurs dépendances vérifiées.')
}
