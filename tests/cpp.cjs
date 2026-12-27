// Exécuter avec node tests/cpp.cjs. Interpréteur C++ (js/cpp.js).
// cpp-cas.json : programmes et sorties produites le 21 décembre 2026 par un vrai compilateur C++ (clang), avec des entiers de 32 bits.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=eval(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=(\[.*?\])/)[1])
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
const cases=JSON.parse(readFileSync(join(__dirname,'cpp-cas.json'),'utf8')),carte=JSON.parse(readFileSync(join(__dirname,'carte-s3.json'),'utf8'))
// Fonctions anonymes, std::function et static_cast : sorties de clang, produites par outils/cpp-captures.py.
cases.push(...JSON.parse(readFileSync(join(__dirname,'cpp-captures.json'),'utf8')))
// Modèles, opérateurs, héritage, surcharges et bibliothèque standard : outils/cpp-classes.py.
cases.push(...JSON.parse(readFileSync(join(__dirname,'cpp-classes.json'),'utf8')))
runInNewContext(source+"\n;let code={value:''},io;("+verify.toString()+')(cases,carte)',{cases,carte,assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout})

function verify(cases,carte){
 const start=(text,board='s3',setup={})=>{
  parts=[{id:'U',type:board,x:0,y:0,rot:0},...(setup.parts||[])];wires=setup.wires||[];lab=setup.lab||{}
  files={'sketch.ino':text};activeFile='sketch.ino';code.value=text;io=network(new Set());return machine(executable(),io)
 }
 const out=m=>m.log.map(x=>x.text).join('')
 const run=(text,ms=50,board)=>{const m=start(text,board);m.advance(ms);return out(m)}
 let lines=0
 for(const c of cases){const got=run(c.code,3000);assert.equal(got,c.attendu,c.nom);lines+=c.attendu.split('\n').length-1}
 // Relevés de la vraie carte : textes, nombres et calculs exécutés par la puce, courbe analogique, noms des broches.
 const capture=(text,board)=>{const m=start(text,board);let all='';const old=m.call;m.call=(n,a)=>{if(n==='Serial.print'||n==='Serial.println')all+=a[0]+(n.endsWith('ln')?'\n':'');return old(n,a)};m.advance(3000);return all}
 let real=0
 for(const part of [carte.textes,carte.calculs]){assert.equal(capture(part.code),part.attendu);real+=part.attendu.split('\n').length-1}
 // Même épreuve avec des entiers de 16 bits : programme compilé pour Uno par avr-gcc, exécuté par le moteur AVR du studio.
 assert.equal(capture(carte.uno.code,'uno'),carte.uno.attendu)
 for(const c of carte.courbes)c.mv.forEach((mv,k)=>assert.equal(s3Millivolts(k*carte.pasBrut,c.unite,c.attenuation),mv,'courbe '+c.unite+' '+c.attenuation+' '+k))
 const pinsNow=start('void setup(){}\nvoid loop(){}').vars;assert.deepEqual([pinsNow.A0,pinsNow.A19,pinsNow.LED_BUILTIN,pinsNow.RGB_BUILTIN],[carte.noms.A0,carte.noms.A19,carte.noms.LED,carte.noms.RVB])
 const body=(text,board)=>run('void setup(){'+text+'}\nvoid loop(){}',50,board).trim()
 // Une variable oubliée entre les crochets, changée par erreur, ou globale : le message dit quoi écrire.
 assert.throws(()=>body('int a=2;auto f=[](){return a;};f();'),/Écris \[a\].*\[&a\]/);assert.throws(()=>body('int a=2;auto f=[a](){a=3;};f();'),/emportée par copie/)
 assert.throws(()=>run('int a=2;\nvoid setup(){auto f=[a](){return a;};}\nvoid loop(){}'),/variable globale/);assert.throws(()=>run('static Machin x;\nvoid setup(){}\nvoid loop(){}'),/type non reconnu : Machin/)
 // Des milliers de fonctions créées en boucle : la mémoire reste bornée, le résultat juste.
 assert.equal(run('int n=0;\nvoid setup(){for(int i=0;i<1500;i++){auto f=[i](){n+=i;};f();}Serial.println(n);}\nvoid loop(){}').trim(),'1124250')
 assert.equal(body('Serial.println(strlen_P("abcd"));Serial.printf("%" PRIu32 " %" PRIx32,(uint32_t)42,(uint32_t)255);'),'4\n42 ff')
 // Entiers de 16 bits sur les cartes AVR, de 32 bits ailleurs.
 assert.equal(body('int a=32767;a++;Serial.println(a);Serial.println(1000*60);Serial.println(1000L*60);Serial.println(sizeof(int));','uno'),'-32768\n-5536\n60000\n2')
 assert.equal(body('int a=32767;a++;Serial.println(a);Serial.println(1000*60);Serial.println(sizeof(int));'),'32768\n60000\n4')
 assert.equal(body('Serial.println(round(2.5));','uno'),'3');assert.equal(body('Serial.println(round(2.5));'),'3.00')
 // delay() dans une fonction : le temps passe pendant l'appel, la broche change vraiment.
 const blink=start('void eclat(int n){for(int i=0;i<n;i++){digitalWrite(4,HIGH);delay(100);digitalWrite(4,LOW);delay(100);}}\nvoid setup(){pinMode(4,OUTPUT);}\nvoid loop(){eclat(2);delay(400);}')
 const seen=[];for(const t of [50,150,250,350,500,850]){blink.advance(t);seen.push(+(io.level[4]>0))}
 assert.deepEqual(seen,[1,0,1,0,0,1])
 assert.equal(blink.stats.get('eclat').calls,2)
 // loop() vide, boucle d'arrêt et attente active : la simulation reste vivante.
 const stopped=start('void setup(){Serial.println("fin");while(1){}}\nvoid loop(){}');for(let t=16;t<400;t+=16)stopped.advance(t);assert.equal(out(stopped),'fin\n')
 const wait=start('void setup(){unsigned long t=millis();while(millis()-t<200){}Serial.println(millis());}\nvoid loop(){}');for(let t=16;t<400;t+=16)wait.advance(t);assert.ok(Math.abs(+out(wait)-200)<=2,out(wait))
 // Interruption, variable volatile et minuterie matérielle.
 const irq=start('volatile int n=0;\nvoid IRAM_ATTR top(){n++;}\nvoid setup(){pinMode(5,OUTPUT);attachInterrupt(digitalPinToInterrupt(5),top,RISING);}\nvoid loop(){digitalWrite(5,HIGH);delay(5);digitalWrite(5,LOW);delay(5);}')
 irq.advance(42);assert.equal(irq.vars.n,5)
 const lambda=start('int n=0;\nvoid setup(){pinMode(5,OUTPUT);attachInterrupt(5,[](){n+=2;},RISING);}\nvoid loop(){digitalWrite(5,HIGH);delay(5);digitalWrite(5,LOW);delay(5);}')
 lambda.advance(12);assert.equal(lambda.vars.n,4)
 // Deux entrées changent au même instant : la plus petite broche passe d'abord, quel que soit l'ordre du programme.
 const both=start('String s;\nvoid a(){s+="7";}\nvoid b(){s+="5";}\nvoid setup(){pinMode(5,INPUT_PULLUP);pinMode(7,INPUT_PULLUP);attachInterrupt(7,a,FALLING);attachInterrupt(5,b,FALLING);}\nvoid loop(){delay(10);}','s3',{parts:[{id:'B',type:'button',x:0,y:0}],wires:[]})
 const at=n=>'U:'+pins.s3.find(p=>p.num===n).id,gnd='U:'+pins.s3.find(p=>p.label==='GND').id
 wires=[['B:1',at(5),0,[]],['B:1',at(7),0,[]],['B:2',gnd,0,[]]];Object.assign(io,network(new Set(),-1,io));both.advance(20)
 Object.assign(io,network(new Set(['B']),-1,io));both.advance(40);assert.equal(both.vars.s,'57')
 // Port série : lecture jusqu'à un caractère, nombres, réponse à une commande.
 const talk=start('void setup(){Serial.begin(9600);}\nvoid loop(){if(Serial.available()){String c=Serial.readStringUntil(\'\\n\');c.trim();if(c.startsWith("LED"))Serial.println("OK "+c.substring(4));else Serial.println(c.toInt()*2);}delay(5);}')
 talk.rx='LED 1 \n21\n';talk.advance(30);assert.equal(out(talk),'OK 1\n42\n')
 // Preferences : la valeur survit au redémarrage, puis clear() l'efface.
 const memory='#include <Preferences.h>\nPreferences p;\nvoid setup(){p.begin("essai",false);int n=p.getInt("n",0)+1;p.putInt("n",n);p.putString("nom","carte");Serial.print(n);Serial.println(p.getString("nom"));p.end();}\nvoid loop(){delay(50);if(millis()>60)ESP.restart();}'
 let m=start(memory);const box=lab;m.advance(20);assert.equal(out(m),'1carte\n')
 for(let t=40;t<400&&!out(m).includes('3carte');t+=20)m=m.advance(t)||m
 assert.match(out(m),/1carte\nRedémarrage · ESP\.restart\(\)\n2carte\nRedémarrage/)
 assert.equal(JSON.stringify(box.nvs.essai.nom),'"carte"')
 // Erreurs : message utile et numéro de ligne.
 const error=(text,pattern,line,board)=>{let e=null;try{run(text,50,board)}catch(x){e=x}assert.ok(e,'erreur attendue : '+text);assert.match(e.message,pattern);if(line)assert.equal(e.line,line,text)}
 const end='\nvoid loop(){}'
 error('void setup(){\n int a=1\n a++;\n}'+end,/point-virgule/,2)
 error('void setup(){\n b=3;\n}'+end,/Déclare la variable b/,2)
 error('#include <Machin.h>\nMachin m;\nvoid setup(){}'+end,/Bibliothèque ou type non reconnu : Machin/,2)
 error('int t[3];\nvoid setup(){\n t[3]=1;\n}'+end,/indice 3, le tableau a 3 cases/,3)
 error('void f(int a){}\nvoid setup(){\n f();\n}'+end,/f\(\) attend 1 valeur, pas 0/,3)
 error('void setup(){\n int a=5/0;\n}'+end,/Division par zéro/,2)
 error('const int A=1;\nvoid setup(){\n A=2;\n}'+end,/constante/,3)
 error('int f(int n){return f(n+1);}\nvoid setup(){f(0);}'+end,/Trop d’appels imbriqués/)
 error('void setup(){\n char t[4];\n strcpy(t,"abcdef");\n}'+end,/dépasse le tableau/,3)
 error('void setup(){\n Serial.println("a");\n'+end,/accolade } avant la fonction loop/,4)
 error('void setup(){}',/loop/)
 // Origine du message : programme, bibliothèque ou carte.
 const origin=(text,board)=>{try{run(text,50,board)}catch(e){return cppOrigin(e)}}
 assert.equal(origin('void setup(){\n b=3;\n}'+end),'Programme');assert.equal(origin('Machin m;\nvoid setup(){}'+end),'Bibliothèque');assert.equal(origin('void setup(){analogRead(38);}'+end),'Carte')
 // Import d'un projet : les préférences simples sont gardées, le reste est écarté.
 const kept=validateProject({parts:[],wires:[],files:{'sketch.ino':'void setup(){} void loop(){}'},activeFile:'sketch.ino',lab:{nvs:{essai:{n:3,nom:'x',mauvais:{a:1}}}}}).lab.nvs
 assert.equal(JSON.stringify(kept),'{"essai":{"n":3,"nom":"x"}}')
 // Un nom local ne se voit pas ailleurs, et une variable locale ne change pas la globale.
 error('void f(){int cache=1;}\nvoid setup(){\n f();\n cache=2;\n}'+end,/Déclare la variable cache/,4)
 const shade=start('int x=1;\nvoid setup(){int x=5;x++;}\nvoid loop(){}');shade.advance(5);assert.equal(shade.vars.x,1)
 assert.equal(run('int a=1;\n'+Array(30).fill('// ligne').join('\n')+'\n#define DEUX 2\nvoid setup(){Serial.println(a+DEUX);}\nvoid loop(){}').trim(),'3')
 console.log(cases.length+' programmes, '+lines+' lignes identiques à un vrai compilateur C++, '+real+' lignes et 128 mesures identiques à une vraie ESP32-S3, '+(carte.uno.attendu.split('\n').length-1)+' lignes identiques à un binaire Uno. Temps, interruptions, mémoire et erreurs vérifiés.')
}
