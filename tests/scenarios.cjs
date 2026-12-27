// Exécuter avec node tests/scenarios.cjs. Essais automatiques (js/scenario.js) : gestes enregistrés, rejoués,
// vérifications datées, anciens essais en texte, erreurs, projet laissé intact.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=false,selected='',frame=0,pressed=new Set(),saves=0;let markStep=()=>{},controls=()=>{},state=()=>{},save=()=>{saves++},halt=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,performance,TextEncoder,TextDecoder})

function checks(){
 let count=0
 const group=(name,fn)=>{fn();count++;console.log('·',name)}
 const same=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,...(m?[m]:[]))
 const pin=(type,n)=>pins[type].find(p=>p.num===n).id
 const rail=(type,re)=>pins[type].find(p=>re.test(p.name||p.id)).id
 // Uno : bouton sur D2, LED sur D8 à travers 220 Ω, potentiomètre sur A0.
 function start(source,extra=[],links=[]){
  files={'sketch.ino':source};activeFile='sketch.ino';code.value=source;lab={};pressed.clear();vm=null
  parts=[{id:'cpu',type:'uno',x:0,y:0,rot:0,active:true},{id:'B',type:'smallButton',x:400,y:0,rot:0},{id:'R',type:'res',x:400,y:100,rot:0,value:220},{id:'D',type:'led',x:400,y:200,rot:0},{id:'P',type:'pot',x:400,y:300,rot:0,value:20},...extra]
  const u=n=>'cpu:'+pin('uno',n),gnd='cpu:'+rail('uno',/^GND/),b=pins.smallButton.map(p=>p.id)
  wires=[[u(2),'B:'+b[0],0,[]],['B:'+b.find(k=>k!==b[0]&&network(new Set()).root('B:'+k)!==network(new Set()).root('B:'+b[0])),gnd,0,[]],[u(8),'R:1',0,[]],['R:2','D:'+pins.led[0].id,0,[]],['D:'+pins.led[1].id,gnd,0,[]],...links]
  const lit=network(new Set());lit.level[8]=1
 }
 const slow=ms=>`int n = 0; bool avant = false;
void setup() { Serial.begin(9600); pinMode(2, INPUT_PULLUP); pinMode(8, OUTPUT); Serial.println("prêt"); }
void loop() {
  bool bas = digitalRead(2) == LOW;
  if (bas && !avant) { n++; delay(${ms}); digitalWrite(8, HIGH); Serial.print("appui "); Serial.println(n); }
  if (!bas) digitalWrite(8, LOW);
  avant = bas;
  if (Serial.available()) { String m = Serial.readStringUntil('\\n'); Serial.println("reçu " + m); }
  delay(1);
}`
 const press=[{t:200,id:'B',key:'press',value:1},{t:600,id:'B',key:'press',value:0}],one=(events,...tests)=>cleanScenarios([{name:'x',events,tests}])[0]
 const words=r=>r.list.map(x=>(x.ok?'+ ':'- ')+x.text)
 if(!wiresOk())throw Error('montage de test')
 function wiresOk(){start(slow(20));const net=network(new Set());return parts.length===5&&wires.length===5&&!!net}

 group('« La LED s’allume moins de 100 ms après un appui »',()=>{
  const s=ms=>{start(slow(ms));return runScenario(one(press,{what:'led',at:'D',mode:'avant',from:0,span:100},{what:'led',at:'D',is:false,mode:'avant',from:1,span:50},{what:'led',at:'D',is:false,mode:'toujours',t:0,span:190}))}
  const fast=s(20);assert.equal(fast.ok,true,JSON.stringify(fast));assert.match(fast.list[0].text,/^au bout de 2\d ms$/);assert.equal(fast.list[0].what,'D1 est allumée, en moins de 100 ms après le geste 1')
  const late=s(150);assert.equal(late.ok,false);assert.equal(late.passed,2);assert.equal(late.list[0].text,'toujours pas après 100 ms · éteinte')
 })
 group('Tension, état, courant, série, variable, clignotement',()=>{
  start(slow(20));const at=n=>'cpu:'+pin('uno',n)
  const r=runScenario(one([...press,{t:700,id:'serie',key:'texte',value:'bonjour à toi'}],{what:'niveau',at:at(2),is:true,mode:'a',t:100},{what:'tension',at:at(8),min:4.5,max:5.1,mode:'a',from:0,t:100},{what:'courant',at:'D',min:5,max:20,mode:'a',from:0,t:100},{what:'serie',text:'prêt',mode:'a',t:50},{what:'serie',text:'reçu bonjour à toi',mode:'avant',from:2,span:50},{what:'calcul',text:'n == 1',mode:'a',t:900},{what:'calcul',text:'n > 1',mode:'jamais',t:0,span:900}))
  same(words(r),['+ état haut','+ '+r.list[1].text,'+ '+r.list[2].text,'+ dernière ligne « prêt »','+ '+r.list[4].text,'+ n = 1','+ n = 1']);assert.match(r.list[1].text,/^[45],\d\d V$/);assert.match(r.list[2].text,/^1\d,\d mA$/)
  start('void setup(){pinMode(8,OUTPUT);}\nvoid loop(){digitalWrite(8,!digitalRead(8));delay(250);}')
  const f=runScenario(one([],{what:'rythme',at:'D',min:1.9,max:2.1,t:0,span:2000},{what:'rythme',at:at(8),min:3,t:0,span:2000}));same(words(f),['+ 2,00 Hz','- 2,00 Hz'])
 })
 group('Réponses claires : déjà vrai, pièce retirée, erreur du programme, calcul interdit',()=>{
  start('void setup(){pinMode(8,OUTPUT);digitalWrite(8,HIGH);}\nvoid loop(){delay(5);}')
  const r=runScenario(one(press,{what:'led',at:'D',mode:'avant',from:0,span:100},{what:'led',at:'Z',mode:'a',t:10},{what:'calcul',text:'digitalWrite(8,LOW)',mode:'a',t:10}));same(words(r),['- déjà le cas avant : ce geste n’y change rien','- LED retirée du montage','- digitalWrite() pourrait agir sur le programme. Surveille plutôt une variable.'])
  start('int t[2];int k=0;\nvoid setup(){}\nvoid loop(){\n  delay(100);k++;t[k*4]=1;}')
  const e=runScenario(one([],{what:'calcul',text:'k == 0',mode:'a',t:50},{what:'calcul',text:'k == 9',mode:'a',t:950}));assert.equal(e.ok,false);assert.equal(e.list[0].ok,true);assert.match(e.error,/^Le programme s’est arrêté ligne 4 : /);assert.equal(e.list[1].text,e.error)
 })
 group('Le montage, les réglages et la mémoire ne bougent pas',()=>{
  start(slow(20));lab.scenarios=cleanScenarios([{name:'x',events:[...press,{t:50,id:'P',key:'value',value:80}],tests:[{what:'led',at:'D',mode:'a',t:300}]}]);lab.debug={stops:[{file:'sketch.ino',line:4}],watch:[]}
  const before=JSON.stringify([parts,wires,lab]),n=saves;const r=runScenario(lab.scenarios[0]);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(JSON.stringify([parts,wires,lab]),before);assert.equal(saves,n);assert.equal(vm,null);assert.equal(pressed.size,0)
 })
 group('Enregistrer puis rejouer : appuis, curseur, texte envoyé',()=>{
  start('void setup(){Serial.begin(9600);pinMode(2,INPUT_PULLUP);}\nvoid loop(){Serial.print(digitalRead(2));Serial.print(\' \');Serial.println(analogRead(A0));if(Serial.available())Serial.println(Serial.readStringUntil(\'\\n\'));delay(20);}')
  const u=pins.uno.find(p=>/A0/.test(p.name||p.id)).id,pot=pins.pot.map(p=>p.id);wires.push(['P:'+pot.find(k=>/SIG|W/.test(k)),'cpu:'+u,0,[]],['P:'+pot.find(k=>/VCC|\+/.test(k)),'cpu:'+rail('uno',/^5V/),0,[]],['P:'+pot.find(k=>/GND|-/.test(k)),'cpu:'+rail('uno',/^GND/),0,[]])
  recording=true;prepareRun();const to=t=>{while(vm.now<t)runTo(t,false)}
  to(100);pressed.add('B');to(300);pressed.delete('B');for(let k=0;k<30;k++){part('P').value=20+k*2;to(300+k*10)};to(700);vm.rx+='salut\n';recordText('salut');to(900)
  recording=false;const live=vm.log.map(l=>l.text).join(''),events=gestures.slice().sort((a,b)=>a.t-b.t)
  assert.equal(events[0].key,'value');assert.equal(events[0].value,20);same(events.filter(g=>g.key==='press').map(g=>[Math.floor(g.t/50)*50,g.value]),[[100,1],[300,0]]);assert.equal(events.filter(g=>g.key==='value').at(-1).value,78);assert.ok(events.filter(g=>g.key==='value').length<10,'un curseur garde peu de points')
  same(events.filter(g=>g.key==='texte').map(g=>g.value),['salut'])
  part('P').value=55;vm=null;pendingTrial=newTrial(cleanScenarios([{events,tests:[]}])[0]);prepareRun();while(vm.now<900)runTo(900,false)
  const again=vm.log.map(l=>l.text).join('').replace('› salut\n',''),tail=s=>s.split('\n').slice(-6).join('|');assert.equal(tail(again),tail(live));assert.match(again,/salut/)
 })
 group('Anciens essais en texte et écriture en lignes',()=>{
  start(slow(20));lab.events='250 B press 1\n750 B press 0\n800 Z press 1';lab.assertions='300 D on\n790 D off'
  const [s]=scenarioList();same(s.events.map(g=>[g.t,g.id,g.value]),[[250,'B',1],[750,'B',0]]);assert.equal(s.auto,true);assert.equal(runScenario(s).ok,true)
  assert.equal(writeSteps(s.events),'250 B press 1\n750 B press 0');same(parseSteps('10 serie texte un deux'),[{t:10,id:'serie',key:'texte',value:'un deux'}])
  pendingTrial=null;prepareRun();assert.equal(liveTrial.auto,true);assert.equal(liveTrial.tests.length,2,'refaites à chaque lancement');lab={};prepareRun();assert.equal(liveTrial,null)
 })
 group('Projet : scénarios gardés, valeurs abîmées écartées',()=>{
  const raw=[{name:'A',events:press,tests:[{what:'led',at:'D',mode:'avant',from:0,span:100},{what:'zzz'},{what:'serie',mode:'toujours',text:'x',from:9}]},null,{events:[{t:-1,id:'B',key:'press',value:1},{t:1,id:'a b',key:'press',value:1},{t:2,id:'B',key:'press',value:'<b>'}]}]
  const s=cleanScenarios(raw);assert.equal(s.length,2);assert.equal(s[0].tests.length,2);assert.equal(s[0].tests[1].mode,'avant');assert.equal(s[0].tests[1].from,undefined);assert.equal(s[1].events.length,0);assert.equal(s[1].name,'Essai 2')
  const project={version:2,name:'Essai',parts:[{id:'cpu',type:'uno',x:0,y:0,rot:0,active:true}],wires:[],files:{'sketch.ino':'void setup(){}\nvoid loop(){}'},activeFile:'sketch.ino',lab:{scenarios:raw}}
  same(validateProject(project).lab.scenarios,JSON.parse(JSON.stringify(s)))
 })
 console.log(count+' groupes : essais automatiques OK')
}
