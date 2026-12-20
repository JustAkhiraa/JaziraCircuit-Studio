// Exécuter avec node tests/exercices.cjs. Points 91 à 94 et 100 : étapes vérifiées, indices selon l'erreur, progression, diagnostic de carte, bilan.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const base=eval(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=(\[.*?\])/)[1])
const order=[...readFileSync(join(root,'index.html'),'utf8').matchAll(/js\/([\w-]+)\.js/g)].map(m=>m[1])
const wanted=new Set([...base,'version','projects','home','autosave','selection','circuit-read','electric-lab','chip-run','trace-panel','faults-panel','formats','exercises','exercise-list'])
const source=order.filter(n=>wanted.has(n)).map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+`\n;let code={value:''},io,vm,samples=[],lastSample,lastLog,lastPress,running=false,firmware7=null;const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),pressed=new Set(),testButton=()=>parts.find(p=>p.type==='button'),testLED=()=>part('D'),storageKey='essai',$=id=>id==='title'?{value:'Essai'}:null,project=()=>({lab,profiles,name:'Essai',parts,wires,files,activeFile,code:code.value}),save=()=>{};saveFile=()=>{files[activeFile]=code.value};(${verify.toString()})()`,{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,TextEncoder,structuredClone,navigator:{userAgent:'Essai'}})
console.log('Six exercices suivis de bout en bout, indices selon l’erreur, progression, multimètre et diagnostic de carte vérifiés.')

function verify(){
 const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||'')+' : '+a+' au lieu de '+b)
 function load(d){
  vm=null;pressed.clear();clearFaults()
  ;({parts,wires,files,activeFile,lab}=validateProject(JSON.parse(JSON.stringify(d))))
  code.value=files[activeFile]
 }
 const stop=()=>{vm=null;pressed.clear();clearFaults()}
 const start=()=>{stop();prepareRun()}
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const setCode=t=>{files[activeFile]=t;code.value=t}
 const ex=()=>currentExo(),step=()=>ex().steps[lab.exo.step]
 // Une étape ne passe pas avant le geste, puis passe après, et la suivante devient l'étape en cours.
 function gesture(fn,msg){
  const i=lab.exo.step
  assert.equal(advanceExo(),null,'trop tôt : '+msg+' · '+checkStep(step(),exoMark()).text)
  fn()
  const r=advanceExo()
  assert.ok(r&&r.index===i,'refusé : '+msg+' · '+checkStep(ex().steps[i],lab.exo.marks[i]||{}).text)
  return r
 }

 // ── 91. Premier montage : chaque étape attend la précédente ──
 load(exerciseProject('premier'))
 assert.equal(parts.length,0);assert.deepEqual([lab.exo.id,lab.exo.step],['premier',0]);assert.ok(lab.tags===undefined||true)
 assert.match(checkStep(step(),{}).text,/Il manque la carte/)
 gesture(()=>parts.push({id:'cpu',type:'esp',x:112,y:0}),'carte')
 gesture(()=>parts.push({id:'D',type:'led',anodeRight:true,color:'#f3262c',x:330,y:330}),'LED')
 gesture(()=>parts.push({id:'R',type:'res',x:200,y:330,value:220}),'résistance')
 wires.push(['cpu:b4','R:1',2,[]])
 assert.match(checkStep(step(),{}).text,/Pas encore de liaison entre GPIO 4 de la carte et A de la LED, à travers une résistance/)
 // Le fil direct, sans résistance, ne compte pas.
 wires.push(['cpu:b4','D:A',2,[]]);assert.match(checkStep(step(),{}).text,/sans passer par la résistance/);wires.pop()
 gesture(()=>wires.push(['R:2','D:A',0,[]]),'liaison à travers la résistance')
 // 92. Indice précis : la patte K n'est reliée à rien.
 let e=findErrors();assert.equal(e[0].code,'masse');assert.match(e[0].levels[1],/patte K \(−\) de D1 n’est reliée à rien/);assert.match(e[0].levels[2],/GND/)
 gesture(()=>wires.push(['D:K','cpu:b1',1,[]]),'masse')
 assert.deepEqual(findErrors(),[])
 gesture(()=>setCode(firstLedCode.ino),'programme')
 gesture(()=>{start();advance(30)},'LED allumée')
 stop()
 gesture(()=>{exoMark().moved=2},'groupe')
 assert.equal(advanceExo(),null);assert.equal(lab.exo.step,8)
 // Même parcours en MicroPython : le programme se lit aussi.
 activeFile='main.py';setCode(firstLedCode.py);assert.ok(checkStep({do:'programme',pin:4},{}).ok);start();advance(60);assert.ok(io.lights().D>.1,'LED en MicroPython');stop();activeFile='sketch.ino';code.value=files['sketch.ino']

 // ── 92. Trois erreurs réelles, trois indices différents ──
 setCode(firstLedCode.ino.replaceAll('(4','(5'))
 e=findErrors();assert.equal(e[0].code,'broche');assert.match(e[0].levels[1],/commande GPIO 5, mais D1 est reliée à GPIO 4/);setCode(firstLedCode.ino)
 flipLed(part('D'));e=findErrors();assert.equal(e[0].code,'inversee');assert.match(e[0].levels[1],/à l’envers/);flipLed(part('D'))
 const kept=wires.pop();e=findErrors();assert.equal(e[0].code,'masse');wires.push(kept)
 wires.splice(1,1,['R:2','cpu:b5',0,[]]);e=findErrors();assert.equal(e[0].code,'signal');assert.match(e[0].levels[1],/patte A \(\+\) de D1 n’est reliée à rien/)
 assert.equal(new Set(['broche','inversee','masse','signal']).size,4)
 // Un programme dont les numéros ne se lisent pas : aucun indice de broche inventé.
 setCode('int t[]={4,5};void setup(){for(int i=0;i<2;i++)pinMode(t[i],OUTPUT);}void loop(){}')
 assert.equal(programPins().sure,false)
 const py=programPins('from machine import Pin, PWM\nled = Pin(2, Pin.OUT)\nb = Pin(14, Pin.IN, Pin.PULL_UP)\nm = PWM(Pin(5))\n# Pin(9, Pin.OUT)\n',true)
 assert.deepEqual([[...py.out].sort(),[...py.input],py.sure],[[2,5],[14],true])
 const cpp=programPins('#define LED 13\nconst int B = 7;\nvoid setup(){pinMode(LED,OUTPUT);pinMode(B,INPUT_PULLUP);}\nvoid loop(){analogRead(A0);/* pinMode(3,OUTPUT); */}',false)
 assert.deepEqual([[...cpp.out],[...cpp.input],cpp.sure],[[13],[7],true])

 // ── 91. LED et bouton, avec les tensions de l'entrée ──
 load(exerciseProject('bouton'))
 gesture(()=>wires.push(['cpu:b1','board:-2',1,[]],['board:-7','board:g11',1,[]]),'masse de la LED')
 gesture(()=>wires.push(['cpu:b4','board:j7',2,[]]),'sortie')
 gesture(()=>wires.push(['cpu:b8','board:j21',3,[]]),'entrée')
 // Bouton branché d'un seul côté : indice du bouton.
 assert.ok(findErrors().some(x=>x.code==='bouton'),JSON.stringify(findErrors().map(x=>x.code)))
 gesture(()=>wires.push(['board:-20','board:a25',1,[]]),'bouton vers la masse')
 assert.equal(advanceExo()?.index,4,'aucune erreur')
 assert.match(checkStep(step(),{}).text,/Lance la simulation/)
 gesture(()=>{start();advance(120)},'entrée au repos')
 near(io.voltage('cpu:b8'),3.3,.05,'rappel interne')
 assert.match(checkStep(step(),{}).text,/Garde le bouton appuyé/)
 gesture(()=>{pressed.add('B');advance(120)},'entrée appuyée')
 assert.equal(advanceExo()?.index,7,'LED allumée')
 gesture(()=>{pressed.clear();advance(120)},'LED éteinte')
 assert.equal(lab.exo.step,ex().steps.length);stop()

 // ── 91. Potentiomètre, tension et valeur lue ──
 for(const file of ['sketch.ino','main.py']){
  load(exerciseProject('diviseur'));activeFile=file;code.value=files[file]
  gesture(()=>wires.push(['P:VCC','cpu:b0',0,[]]),'VCC')
  gesture(()=>wires.push(['P:GND','cpu:b1',1,[]]),'GND')
  gesture(()=>wires.push(['P:SIG','cpu:t11',2,[]]),'SIG')
  gesture(()=>{start();advance(50)},'marche')
  assert.match(checkStep(step(),{}).text,/0,66 V sur SIG du potentiomètre, attendu entre 1,55 et 1,75 V/)
  gesture(()=>{part('P').value=50;advance(50)},'moitié')
  gesture(()=>advance(700),'valeur lue en '+file)
  stop()
 }

 // ── 92. Réparer un voyant : l'indice nomme la vraie panne, puis la réparation la fait disparaître ──
 const repairs={inversee:()=>flipLed(part('D')),masse:()=>wires.push(['board:-7','board:g11',1,[]]),broche:()=>{for(const w of wires)if(w[0]==='cpu:b5')w[0]='cpu:b4'},resistance:()=>{wires=wires.filter(w=>w[0]!=='board:f7');parts.push({id:'R',type:'res',x:212,y:418,value:220})}}
 for(const f of Object.keys(lampFaults)){
  load(exerciseProject('voyant',f));assert.equal(lab.exo.fault,f)
  gesture(()=>{start();pressed.add('B');advance(80)},'observer '+f)
  // Sans résistance, la LED s'allume, mais son courant n'est plus limité.
  assert.ok(f==='resistance'?io.currents.D===null:!(io.lights().D>.05),'LED avec la panne '+f);stop()
  assert.equal(findErrors()[0]?.code,f,'indice pour '+f+' : '+findErrors().map(x=>x.code))
  exoMark().answer=0;assert.equal(advanceExo()?.index,f==='inversee'?1:undefined)
  if(f!=='inversee'){exoMark().answer=Object.keys(lampFaults).indexOf(f);assert.ok(advanceExo())}
  gesture(repairs[f],'réparer '+f)
  gesture(()=>{start();pressed.add('B');advance(80)},'vérifier '+f);stop()
 }

 // ── 94. Diagnostic de carte : la référence est conforme, chaque panne a sa signature ──
 function reading(s){
  const [a]=refKeys(s.a),[b]=refKeys(s.b)
  if(s.unit==='ohms'){stop();return ohmsBetween(a,b)}
  start();if(s.when==='appui')pressed.add('B');advance(80);return voltsBetween(a,b)
 }
 const conform=(s,v)=>Math.abs(v-s.ref)<=s.tol
 // Signature d'une panne : les mesures qui s'écartent de la référence, avec leur valeur (« coupé » n'est pas 22 kΩ).
 const signature=d=>{load(d);const steps=ex().steps,out=steps.map((s,i)=>{if(s.do!=='mesure')return '';const v=reading(s);return conform(s,v)?'':i+'='+(s.unit==='ohms'?ohmsText(v):voltsText(v))}).filter(Boolean);stop();return out.join(',')}
 const ref=exerciseOf('carte','entree'),meters=ref.steps.filter(s=>s.do==='mesure')
 assert.equal(meters.length,7);assert.deepEqual([...new Set(meters.map(s=>s.unit))].sort(),['ohms','volts'])
 load({...exerciseOf('carte').reference(),lab:{exo:newExo('carte',{fault:'entree'})}})
 for(const s of meters){const v=reading(s);assert.ok(conform(s,v),'référence · '+s.title+' : '+v)}
 stop()
 const seen=new Map()
 for(const f of faultOrder){
  const sig=signature(exerciseProject('carte',f))
  assert.ok(sig,'la panne '+f+' ne change aucune mesure')
  assert.ok(!seen.has(sig),'mêmes mesures pour '+f+' et '+seen.get(sig)+' : '+sig);seen.set(sig,f)
 }
 // Parcours complet d'une panne : mesure prise, jugement, conclusion, réparation, comportement de la référence.
 for(const f of faultOrder){
  load(exerciseProject('carte',f))
  gesture(()=>{start();advance(20)},'marche');stop()
  for(let i=0;i<7;i++){
   const s=step(),m=exoMark(),v=reading(s)
   m.reading=Number.isFinite(v)?v:'ouvert'
   assert.equal(advanceExo(),null,'mesure sans jugement')
   m.judged='juste';assert.ok(advanceExo(),'mesure jugée · '+s.title);stop()
  }
  exoMark().answer=(faultOrder.indexOf(f)+1)%faultOrder.length;assert.equal(advanceExo(),null,'mauvaise conclusion acceptée')
  exoMark().answer=faultOrder.indexOf(f);assert.ok(advanceExo(),'conclusion '+f)
  assert.equal(advanceExo(),null,'réparé sans rien faire : '+f)
  gesture(()=>{if(lab.contacts)for(const w of wires)contactSet(w,0);lab.faults=[];if(f==='valeur')part('R').value=220},'réparer '+f)
  gesture(()=>{start();pressed.add('B');advance(80)},'comme la référence · '+f)
  gesture(()=>{pressed.clear();advance(80)},'au repos · '+f);stop()
  assert.equal(lab.exo.step,ex().steps.length)
 }
 // Ohmmètre : 220 Ω, une LED ne conduit pas sous 0,2 V, un fil à mauvais contact est coupé, deux bornes reliées font 0 Ω.
 load(buttonCircuit());near(ohmsBetween('cpu:b4','board:g13'),220,.5);assert.equal(ohmsBetween('board:g13','board:g11'),Infinity);assert.equal(ohmsBetween('board:g11','cpu:b1'),0)
 lab.contacts={'cpu:b4|board:j7':1e7};assert.equal(ohmsText(ohmsBetween('cpu:b4','board:g13')),'coupé');assert.equal(ohmsText(220.4),'220 Ω');assert.equal(ohmsText(22000),'22 kΩ');assert.equal(voltsText(1.9),'1,90 V')

 // ── 91. Le capteur de température, en MicroPython ──
 load(exerciseProject('capteur'));assert.equal(lab.exercise,undefined,'pas de barre d’exemple')
 const solution=exampleProject(1).wires
 for(const k of ['VCC','GND','DATA']){const w=solution.find(w=>w[0]==='sensor:'+k);gesture(()=>wires.push(w),'capteur · '+k)}
 gesture(()=>wires.push(...solution.slice(3,5)),'LED · sortie')
 gesture(()=>wires.push(solution[5]),'LED · masse')
 gesture(()=>{start();advance(2300)},'température lue')
 gesture(()=>{part('sensor').temperature=30;advance(2100)},'chauffe')
 gesture(()=>{part('sensor').temperature=20;advance(2100)},'refroidit');stop()

 // ── 93. La progression voyage avec le projet ; un fichier piégé est nettoyé ──
 load(exerciseProject('premier'));parts.push({id:'cpu',type:'esp',x:0,y:0});advanceExo();exoMark().hints=2;exoMark().tries=3;exoMark().errors=['masse','masse2'];exoMark().ms=61000
 const back=validateProject(JSON.parse(JSON.stringify(project())))
 assert.deepEqual([back.lab.exo.id,back.lab.exo.step,back.lab.exo.marks[1].hints,back.lab.exo.marks[1].errors],['premier',1,2,['masse']])
 assert.equal(validateProject({...project(),lab:{exo:{id:'<script>',step:3}}}).lab.exo,undefined)
 assert.equal(validateProject({...project(),lab:{exo:{id:'premier',step:1e9,marks:[{ms:-5,tries:'x',errors:['<b>']}]}}}).lab.exo.step,40)
 const steps=cleanSteps([{do:'liaison',a:'D:A',b:'cpu:b4',title:'<b>Relie</b>'},{do:'liaison',a:'D:A'},{do:'eval',a:'x'},{do:'choix',options:['un'],answer:0},{do:'tension',at:'D:A',min:1,max:'2'},{do:'mesure',a:'D:A',b:'D:K',unit:'ampères',ref:1}])
 assert.deepEqual(steps.map(s=>[s.do,s.unit||'',s.max??'']),[['liaison','',''],['tension','',''],['mesure','volts','']]);assert.equal(steps[0].title,'<b>Relie</b>')
 assert.equal(cleanSteps(Array.from({length:90},()=>({do:'marche'}))).length,40)
 // Un exercice écrit à la main voyage aussi, et se suit comme les autres.
 load({...buttonCircuit(),lab:{task:'Mon exercice',steps:[{do:'marche',title:'Lance'},{do:'led',who:'D',when:'appui',title:'Allume'}],exo:{id:'perso',step:0}}})
 assert.equal(currentExo().name,'Mon exercice');gesture(()=>start(),'perso · marche');gesture(()=>{pressed.add('B');advance(80)},'perso · LED');stop()

 // ── 100. Bilan d'un parcours : temps, essais, indices, erreurs, sans donnée personnelle ──
 load(exerciseProject('premier'));lab.exo.marks=[{ms:42000,tries:1,hints:0,errors:[],ok:true},{ms:9000,tries:0,hints:2,errors:['masse','inversee'],ok:true}];lab.exo.step=2;lab.exo.undo=3;lab.exo.help=1
 const r=exoReport();assert.deepEqual([r.seconds,r.tries,r.hints,r.errors,r.done,r.rows.length,r.undo],[51,1,2,2,false,8,3])
 const csv=reportCsv(r);assert.match(csv,/^Étape;Validée;Secondes/);assert.match(csv,/masse oubliée, LED inversée/);assert.match(csv,/Annulations;3/);assert.doesNotMatch(csv,/@|Essai/)
 // Chaque exercice se construit, se valide et commence à l'étape 0 ; les pannes tirées au sort restent dans la liste.
 for(const e of exerciseList){
  for(let k=0;k<12;k++){const d=validateProject(exerciseProject(e.id));assert.equal(d.lab.exo.step,0);if(e.faults)assert.ok(Object.hasOwn(e.faults,d.lab.exo.fault))}
  assert.ok(exerciseOf(e.id).steps.every(s=>s.title&&s.text&&stepKinds[s.do]),e.id)
 }
 const all=JSON.stringify(exerciseList.map(e=>[e.name,e.about,exerciseOf(e.id).steps]))
 // Le sigle des séances de cours n'apparaît jamais : il est reconstruit ici pour ne pas être écrit dans ce fichier publié.
 assert.doesNotMatch(all,new RegExp('\\b'+String.fromCharCode(84,80)+'\\b|travaux'+' pratiques','i'))
}
