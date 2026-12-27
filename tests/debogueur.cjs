// Exécuter avec node tests/debogueur.cjs. Débogueur (js/debugger.js) : arrêts avec condition, passages et message,
// surveillances, variables de chaque appel, pas à pas, plusieurs fichiers, seconde carte, C++ et MicroPython.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0,said='';const markStep=()=>{},controls=()=>{},state=s=>{said=s},save=()=>{},halt=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,performance,TextEncoder,TextDecoder})

function checks(){
 let count=0
 const group=(name,fn)=>{fn();count++;console.log('·',name)}
 const same=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,...(m?[m]:[]))
 function start(set,{debug={},board='uno',more=[],links=[]}={}){
  files=typeof set==='string'?{'sketch.ino':set}:set;activeFile=files['main.py']!=null&&files['sketch.ino']==null?'main.py':'sketch.ino';code.value=files[activeFile]
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...more];wires=links.map(([a,b])=>[a,b,'#2563eb',[]]);lab={debug:cleanDebug(debug)};pressed=new Set();vm=null;prepareRun()
 }
 const paused=()=>vm.stopped||others.map(o=>o.run).find(r=>r.stopped)?.stopped
 function go(kind,ms=2000){
  if(kind)debugStep(vm,kind);else for(const r of debugRuns())debugFree(r)
  const end=vm.now+ms;while(!paused()&&vm.now<end)runTo(end,false)
  const s=paused();return s?s.file+':'+s.line:''
 }
 const locals=(k=0)=>Object.fromEntries(vm.stopped.frames[k].vars.map(v=>[v.name,v.text]))
 const names=()=>vm.stopped.frames.map(f=>f.name+':'+f.line).join(' < ')
 const read=x=>debugText(vm,vm.evaluate(x,vm.stopped))
 const sketch=`struct P { int r; float v; };
int total = 0; int t[4] = {1, 2, 3, 4}; P p = {3, 1.5};
int ajoute(int a, int b) {
  int s = a + b;
  return s;
}
void setup() {
  for (int i = 0; i < 4; i++) {
    total = ajoute(total, t[i]);
  }
  delay(500);
  total = 100;
}
void loop() {
  char mot[] = "abc";
  total++; delay(100);
}`

 group('Arrêt avant la ligne, condition, variables de chaque appel',()=>{
  start(sketch,{debug:{stops:[{file:'sketch.ino',line:9,when:'i == 2'}]}})
  assert.equal(go(),'sketch.ino:9');assert.equal(said,'Point d’arrêt · ligne 9');same(locals(),{i:'2'});assert.equal(vm.vars.total,3)
  assert.equal(go('into'),'sketch.ino:4');same(locals(),{a:'3',b:'3'});assert.equal(names(),'ajoute:4 < setup:9')
  assert.equal(go('into'),'sketch.ino:5');same(locals(),{s:'6',a:'3',b:'3'});same(locals(1),{i:'2'})
  assert.equal(go('out'),'sketch.ino:8');assert.equal(go('over'),'sketch.ino:9')
  assert.equal(go('over'),'sketch.ino:8','la fonction est traversée d’un coup');assert.equal(vm.vars.total,10)
  assert.equal(go('over'),'sketch.ino:11');assert.equal(go('over'),'sketch.ino:12');assert.equal(Math.round(vm.now),500)
 })
 group('Lecture des valeurs : types, tableaux, structures, texte',()=>{
  start(sketch,{debug:{stops:[{file:'sketch.ino',line:16}]}});assert.equal(go(),'sketch.ino:16')
  same(locals(),{mot:'"abc"'});same([read('p.v * 2'),read('t[1] + t[2]'),read('total > 50'),read('mot[0]')],['3','5','true',"97 · 'a'"])
  assert.equal(read('t'),'4 valeurs · 1, 2, 3, 4');assert.equal(read('p'),'P · r = 3, v = 1.5')
  const g=debugGlobals(vm);same(g.map(x=>x.name),['total','t','p']);same(g[2].kids.map(k=>k.name+k.text),['r3','v1.5'])
  for(const [x,why] of [['total = 3',/lit seulement/],['total++',/lit seulement/],['digitalWrite(3, 1)',/pourrait agir/],['ajoute(1, 2)',/pourrait agir/],['zut',/Déclare la variable zut/],['3 +',/non comprise/],['',/Écris une expression/]])assert.throws(()=>vm.evaluate(x,vm.stopped),why)
  debugSet(vm,'total','6 * 7',vm.stopped.frames[0]);assert.equal(vm.vars.total,42);debugSet(vm,'t[2]','9',vm.stopped.frames[0]);assert.equal(read('t[2]'),'9')
  assert.throws(()=>debugSet(vm,'t[2]','loop()',vm.stopped.frames[0]),/pourrait agir/);assert.throws(()=>debugSet(vm,'loop();x','1'),/variable simple/)
 })
 group('Passages, message sans arrêt, condition illisible, surveillance',()=>{
  start(sketch,{debug:{stops:[{file:'sketch.ino',line:16,after:3},{file:'sketch.ino',line:9,log:'i = {i}, somme {total + t[i]}'}]}})
  assert.equal(go(),'sketch.ino:16');assert.equal(vm.vars.total,103)
  same(vm.log.map(x=>x.text.trim()),['Ligne 9 · i = 0, somme 1','Ligne 9 · i = 1, somme 3','Ligne 9 · i = 2, somme 6','Ligne 9 · i = 3, somme 10'])
  start(sketch,{debug:{stops:[{file:'sketch.ino',line:9,when:'zut > 1'}]}});assert.equal(go(),'sketch.ino:9');assert.match(vm.stopped.why,/Condition à revoir · Déclare la variable zut/)
  start(sketch,{debug:{watch:[{text:'total',stop:true},{text:'i * 2'}]}});assert.equal(go(),'sketch.ino:5'.replace('5','8'));assert.equal(vm.stopped.why,'total : 0 → 1')
  const seen=new Map();same(debugWatch(vm,vm.stopped.frames[0],seen).map(w=>[w.text,w.changed]),[['1',false],['0',false]]);go();same(debugWatch(vm,vm.stopped.frames[0],seen).map(w=>[w.text,w.changed]),[['3',true],['2',true]])
 })
 group('Plusieurs fichiers, ligne vide, arrêts qui suivent le texte',()=>{
  start({'sketch.ino':'#include "calcul.h"\nint r;\nvoid setup() {\n  r = double_(4);\n}\nvoid loop() { delay(5); }','calcul.h':'// Calcul\n\nint double_(int n) {\n\n  return n * 2;\n}'},{debug:{stops:[{file:'calcul.h',line:3}]}})
  assert.equal(go(),'calcul.h:5');assert.equal(said,'Point d’arrêt · calcul.h, ligne 5');assert.equal(names(),'double_:5 < setup:4')
  lab.debug=cleanDebug({stops:[{file:'sketch.ino',line:4},{file:'sketch.ino',line:2},{file:'sketch.ino',line:6}]})
  moveStops('sketch.ino','a\nb\nc\nd\ne\nf','a\nb\nnouveau\nc\nd\ne\nf');same(lab.debug.stops.map(s=>s.line),[5,2,7])
  moveStops('sketch.ino','a\nb\nn\nc\nd\ne\nf','a\nb\nn\nc\ne\nf');same(lab.debug.stops.map(s=>s.line),[2,6],'une ligne effacée emporte son arrêt')
  assert.equal(toggleStop('sketch.ino',2),false);assert.equal(toggleStop('sketch.ino',3),true);same([...breakpoints].sort(),[3,6])
 })
 group('Interruption : la fonction finit, puis le programme s’arrête',()=>{
  start('volatile int n = 0;\nvoid IRAM_ATTR top() {\n  n = n + 1;\n  n = n * 10;\n}\nvoid setup() { hw_timer_t* t = timerBegin(1000000); timerAttachInterrupt(t, &top); timerAlarm(t, 20000, true, 0); }\nvoid loop() { delay(1); }',{board:'esp',debug:{stops:[{file:'sketch.ino',line:3}]}})
  assert.equal(go(),'sketch.ino:3');assert.equal(vm.stopped.late,true);assert.equal(vm.vars.n,10)
 })
 group('Seconde carte : son propre arrêt arrête tout',()=>{
  const link=n=>pins.uno.find(p=>p.num===n).id
  start('void setup() {}\nvoid loop() { delay(1); }',{more:[{id:'B',type:'uno',x:600,y:0,rot:0,enabled:true,source:'int k = 0;\nvoid setup() {}\nvoid loop() {\n  k++;\n  delay(10);\n}'}],links:[['A:'+link(2),'B:'+link(2)]],debug:{stops:[{file:'sketch.ino',line:4,board:'B',when:'k == 3'}]}})
  assert.equal(others.length,1);assert.equal(go(),'sketch.ino:4');assert.equal(vm.stopped??null,null);const b=others[0].run
  assert.equal(b.stopped.frames[0].name,'loop');assert.equal(debugText(b,b.evaluate('k',b.stopped)),'3');assert.ok(Math.abs(vm.now-b.now)<=5)
 })
 group('MicroPython : arrêts, variables, pas à pas, valeur changée',()=>{
  start({'main.py':'import time\nliste = [1, 2]\ndef ajoute(n):\n    m = n * 2\n    liste.append(m)\n    return m\nn = 0\nwhile True:\n    n += 1\n    ajoute(n)\n    time.sleep(0.1)\n'},{board:'esp',debug:{stops:[{file:'main.py',line:4,when:'n > 2'}]}})
  assert.equal(go(),'main.py:4');same(locals(),{n:'3'});assert.equal(names(),'ajoute:4 < programme:10')
  assert.equal(go('over'),'main.py:5');same(locals(),{n:'3',m:'6'});assert.equal(read('liste[-1] + m'),'10');assert.equal(debugTree(vm,vm.evaluate('liste')).kids.length,4)
  assert.throws(()=>vm.evaluate('liste.append(3)',{rank:0}),/pourrait agir/);assert.throws(()=>vm.evaluate('m = 3',{rank:0}),/expression/i)
  debugSet(vm,'m','40 + 2',vm.stopped.frames[0]);assert.equal(go('out'),'main.py:11');same(debugGlobals(vm).map(g=>g.name+' '+g.text),['liste [1, 2, 2, 4, 42]','n 3'])
 })
 group('Projet : arrêts et surveillances gardés, valeurs abîmées écartées',()=>{
  const d=cleanDebug({stops:[{file:'sketch.ino',line:4,when:'x>1',after:2},{file:'../../x',line:0},{file:'sketch.ino',line:4},{file:'a.h',line:2,log:'ici',off:true},null,7],watch:[{text:' x '},{text:'x'},{text:''},{text:'y',stop:true}]})
  same(d,{stops:[{file:'sketch.ino',line:4,when:'x>1',after:2},{file:'a.h',line:2,log:'ici',off:true}],watch:[{text:'x'},{text:'y',stop:true}]})
  const project={version:2,name:'Essai',parts:[{id:'A',type:'uno',x:0,y:0,rot:0,active:true}],wires:[],files:{'sketch.ino':'void setup(){}\nvoid loop(){}'},activeFile:'sketch.ino',lab:{debug:d}}
  same(validateProject(JSON.parse(JSON.stringify(project))).lab.debug,JSON.parse(JSON.stringify(d)))
 })
 console.log(count+' groupes : débogueur OK')
}
