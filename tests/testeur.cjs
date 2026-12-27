// Exécuter avec node tests/testeur.cjs. Défauts trouvés par les scénarios d'utilisateurs (outils/qa-liste.mjs) : un contrôle par défaut corrigé.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..'),read=n=>readFileSync(join(root,n),'utf8')
const base=eval(read('tests/references.cjs').match(/const files=(\[.*?\])/)[1])
const order=[...read('index.html').matchAll(/js\/([\w-]+)\.js/g)].map(m=>m[1])
const wanted=new Set([...base,'version','projects','home','autosave','selection','circuit-read','electric-lab','formats','wiring','board-notes','net-examples','ble-examples','air-examples','tft-examples','pi5-projects','esp32-projects','memory-examples'])
const source=order.filter(n=>wanted.has(n)).map(n=>read('js/'+n+'.js')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
const said=[]
runInNewContext(source+`\n;let code={value:''},io,vm,samples=[],lastSample,lastLog,lastPress,running=false,firmware7=null;const escapeText=s=>s,pressed=new Set(),testButton=()=>parts.find(p=>p.type==='button'),testLED=()=>part('D'),storageKey='essai',$=()=>null,save=()=>{},remember=()=>{},changed=()=>{};saveFile=()=>{files[activeFile]=code.value};(${verify.toString()})()`,{assert,console,said,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:t=>said.push(t),setTimeout,clearTimeout,TextEncoder,structuredClone,navigator:{userAgent:'Essai'}})
// Atelier : chaque commande a une place, une seule, et les plus utiles sont en haut.
{
 const names=order.map(n=>[n,read('js/'+n+'.js')]),made=names.flatMap(([,s])=>[...s.matchAll(/register\('([^']+)','([^']+)'/g)].map(([,group,title])=>({group,title,help:''})))
 const c={list:made};runInNewContext("const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');"+read('js/workshop-order.js')+';this.all=orderedActions(list);this.names=workshopOrder;this.find=q=>findActions(list,q).map(x=>x.action.title);this.extra=orderedActions([...list,{group:"Montage",title:"Nouvel outil"},{group:"Autre",title:"À part"}])',c)
 const titles=[...c.names].flatMap(([,t])=>[...t]),known=new Set(made.map(m=>m.title))
 assert.equal(new Set(titles).size,titles.length,'une commande est rangée deux fois')
 assert.deepEqual(made.filter(m=>!titles.includes(m.title)).map(m=>m.title),[],'commandes sans place dans workshop-order.js')
 assert.deepEqual(titles.filter(t=>!known.has(t)),[],'commandes rangées qui n’existent plus')
 assert.equal(c.all.length,made.length);assert.equal(new Set(c.all.map(x=>x.place)).size,made.length)
 assert.ok(c.all.every(x=>made[x.place].title===x.action.title),'un bouton ouvrirait une autre commande')
 const heads=c.all.map(x=>x.group).filter((g,i,l)=>g!==l[i-1]);assert.equal(new Set(heads).size,heads.length,'un groupe revient deux fois')
 assert.equal(heads[0],'Souvent utiles')
 const extra=c.extra.filter(x=>x.group==='Montage');assert.equal(extra.at(-1).action.title,'Nouvel outil');assert.equal(c.extra.at(-1).action.title,'À part')
 assert.equal(c.find('wifi')[0],'Réseau Wi-Fi et services');assert.equal(c.find('debog')[0],'Débogueur');assert.equal(c.find("l'exercice")[0],'Bilan de l’exercice')
 assert.equal(c.find('fils ranger')[0],'Ranger les fils');assert.deepEqual([...c.find('zzz')],[])
}
console.log('Commandes de l’Atelier, éditeur rapide, LED à l’envers, broche oubliée, fil en double, trous de plaque, niveaux des exemples, liaisons des cartes et journal après la veille vérifiés.')

function verify(){
 // Seules les lignes changées se redessinent.
 assert.deepEqual([...changedRows(['a','b','c'],['a','x','c'])],[1,1])
 assert.deepEqual([...changedRows(['a','b'],['a','b'])],[2,0])
 assert.deepEqual([...changedRows(['a','a'],['a','a','a'])],[2,0])
 assert.deepEqual([...changedRows([],['a','b'])],[0,0])
 assert.deepEqual([...changedRows(['a','b','c','d'],['a','d'])],[1,1])

 const pin=(type,test)=>pins[type].find(test).id,io8='U:'+pin('uno',p=>p.num===8),io7='U:'+pin('uno',p=>p.num===7),gnd='U:'+pin('uno',p=>p.label==='GND')
 const text=n=>'void setup(){ pinMode('+n+',OUTPUT); digitalWrite('+n+',HIGH); }\nvoid loop(){ delay(10); }'
 const build=(list,links,src)=>{
  vm=null;pressed.clear();lab={};files={'sketch.ino':src};activeFile='sketch.ino';code.value=src
  parts=[{id:'U',type:'uno',x:0,y:0,rot:0,active:true},...list.map((p,i)=>({x:400+90*i,y:400,rot:0,...p}))]
  wires=links.map(([a,b])=>[a,b,0,[]])
 }
 const run=ms=>{prepareRun();while(vm.now<ms-1e-9)runTo(ms,false)}
 const issues=()=>diagnoseNodes(vm?io:network(pressed)).map(x=>x.issue).join(' | ')
 const led={id:'D',type:'led',color:'#f3262c'},res={id:'R',type:'res',value:220}

 // LED à l'envers : le message parle de polarité, avec ou sans résistance, avant et pendant la simulation.
 for(const links of [[[io8,'R:1'],['R:2','D:K'],['D:A',gnd]],[[io8,'D:K'],['D:A','R:1'],['R:2',gnd]]]){
  build([res,led],links,text(8));assert.match(issues(),/Polarité inversée/);assert.doesNotMatch(issues(),/Cathode sans retour/)
  run(20);assert.match(issues(),/Polarité inversée/)
 }
 // Bien montée, elle ne reproche rien à la polarité. Sans masse, le message garde son sens.
 build([res,led],[[io8,'R:1'],['R:2','D:A'],['D:K',gnd]],text(8));run(20)
 assert.doesNotMatch(issues(),/Polarité|Cathode|jamais commandée/)
 build([res,led],[[io8,'R:1'],['R:2','D:A']],text(8));assert.match(issues(),/Cathode sans retour/);assert.doesNotMatch(issues(),/Polarité/)
 // Entre deux broches, les deux sens sont possibles : aucune accusation.
 build([res,led],[[io8,'R:1'],['R:2','D:A'],['D:K',io7]],text(8));assert.doesNotMatch(issues(),/Polarité/)

 // Programme sur la broche 7, LED sur la 8 : la broche oubliée est nommée.
 build([res,led],[[io8,'R:1'],['R:2','D:A'],['D:K',gnd]],text(7));run(20)
 assert.match(issues(),/GPIO 8 jamais commandée/);assert.equal(ledPin(io,part('D')),8);assert.equal(pinIdle(io,8),true);assert.equal(pinIdle(io,7),false)

 // Le même fil ne se pose pas deux fois, dans un sens comme dans l'autre.
 assert.equal(sameWire(io8,'R:1'),true);assert.equal(sameWire('R:1',io8),true);assert.equal(sameWire(io8,'R:2'),false)
 assert.equal(sameWire(io8,'R:1',0),false,'un fil peut se modifier')
 said.length=0;assert.equal(alreadyWired(io8,'R:1'),true);assert.match(said[0],/déjà reliées/)

 // Copie : la pièce, sa valeur et les fils internes suivent, l'original reste.
 multi.clear();selected='';multi.add('R');multi.add('D');assert.equal(duplicateSelection(),true)
 assert.equal(parts.length,5);assert.equal(wires.length,4);assert.equal(parts[3].value,220);assert.equal(parts[3].x-parts[1].x,32);assert.notEqual(parts[3].id,'R')
 assert.equal(wires[3][0].split(':')[0],parts[3].id);multi.clear();selected='';assert.equal(duplicateSelection(),false)

 // Montage vide : une erreur que l'écran sait traiter.
 parts=[];wires=[];vm=null
 assert.throws(()=>prepareRun(),e=>e.empty===true&&/vide/.test(e.message))

 // Chaque exemple a un niveau connu, et aucun ne plante deux conducteurs dans le même trou.
 for(const e of exampleList()){
  assert.ok(exampleLevels[e.level],e.name+' : niveau inconnu')
  const d=e.make();vm=null;pressed.clear();lab=d.lab||{};parts=d.parts;wires=d.wires;files=d.files;activeFile=d.activeFile;code.value=files[activeFile]
  assert.doesNotMatch(issues(),/occupé/,e.name)
 }
 // Un trou vraiment occupé deux fois porte le nom écrit sur la plaque.
 parts=[{id:'P',type:'half',x:0,y:0,rot:0}];const hole=pins.half.find(q=>q.id==='g11')
 wires=[['P:g11','P:a1',0,[]],['P:g11','P:a2',0,[]]];code.value=''
 assert.match(issues(),new RegExp('Trou '+hole.name.replace(/[^\w ]/g,'.')+' occupé 2 fois'))

 // Une carte annonce les liaisons que le studio simule.
 assert.match(simulatedRadios('esp'),/Wi-Fi, Bluetooth LE/);assert.match(simulatedRadios('c6'),/Zigbee et Thread/);assert.equal(simulatedRadios('uno'),'GPIO, série')

 // Après un réveil, le débit reste celui du programme : le journal ne disparaît pas.
 const nap='void setup(){ Serial.begin(115200); Serial.println("ok"); esp_sleep_enable_timer_wakeup(200000); esp_deep_sleep_start(); }\nvoid loop(){}'
 vm=null;lab={};files={'sketch.ino':nap};activeFile='sketch.ino';code.value=nap;parts=[{id:'U',type:'esp',x:0,y:0,rot:0,active:true}];wires=[]
 prepareRun();let wakes=0
 for(let t=5;t<=1500;t+=5){runTo(t,false);assert.ok(t<60||vm.baud===115200,'débit perdu à '+t+' ms : '+vm.baud);wakes=vm.naps?.length||0}
 assert.ok(wakes>=2,'réveils : '+wakes)
}
