// Exécuter avec node tests/confort.cjs. Points 95 à 99 : descriptions lues, animations réduites, disposition, fluidité.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const base=eval(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=(\[.*?\])/)[1])
const order=[...readFileSync(join(root,'index.html'),'utf8').matchAll(/js\/([\w-]+)\.js/g)].map(m=>m[1])
const wanted=new Set([...base,'version','projects','home','autosave','selection','circuit-read','electric-lab','chip-run','trace-panel','faults-panel','formats','exercises','exercise-list','describe','motion','fluidity','workspace'])
const source=order.filter(n=>wanted.has(n)).map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+`\n;let code={value:''},io,vm,samples=[],lastSample,lastLog,lastPress,running=false,firmware7=null;const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),pressed=new Set(),testButton=()=>parts.find(p=>p.type==='button'),testLED=()=>part('D'),storageKey='essai',$=id=>id==='title'?{value:'Essai'}:null,project=()=>({lab,profiles,name:'Essai',parts,wires,files,activeFile,code:code.value}),save=()=>{};saveFile=()=>{files[activeFile]=code.value};(${verify.toString()})()`,{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,TextEncoder,structuredClone,performance,navigator:{userAgent:'Essai'}})
// Deux scripts de la même page ne déclarent jamais la même fonction : la seconde remplacerait la première sans erreur.
// (Le 22 décembre, « pinRole » et « modelPanel » ouvraient le mauvais écran pour cette raison.)
{
 const seen=new Map(),twice=[]
 for(const n of order){for(const m of readFileSync(join(root,'js',n+'.js'),'utf8').matchAll(/^(?:async )?function ([\w$]+)/gm)){if(seen.has(m[1]))twice.push(m[1]+' : '+seen.get(m[1])+' et '+n);else seen.set(m[1],n)}}
 assert.deepEqual(twice,[],'fonctions déclarées deux fois')
}
// Même chose pour const et let : le navigateur refuserait le second script entier. (Le 24 décembre, « trial » existait déjà.)
for(const page of ['index.html','Natif.html','Comparaisons.html']){
 const scripts=[...readFileSync(join(root,page),'utf8').matchAll(/src="(js\/[^"]+)"/g)].map(m=>readFileSync(join(root,m[1]),'utf8'))
 assert.doesNotThrow(()=>new (require('node:vm').Script)(scripts.join('\n;\n')),page+' : un nom est déclaré deux fois')
}
// Un libellé reçu (nom de fil, de projet) ne sort jamais de l'attribut d'un bouton. Faille trouvée le 22 décembre dans « Gérer les fils ».
{
 const out=runInNewContext(readFileSync(join(root,'js','icons.js'),'utf8')+';[button("x\\" onclick=\\"1","\\"><img src=x onerror=alert(1)> · R1","close","texte"),button("y","Mettre « A &quot;B&quot; » à la corbeille","")]',{document:{getElementById:()=>null}})
 assert.doesNotMatch(out[0],/<img|" onclick=/);assert.match(out[0],/title="&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt; · R1"/);assert.match(out[1],/title="Mettre « A &quot;B&quot; » à la corbeille"/)
}
console.log('Descriptions de toutes les pièces, clignotements limités, disposition, tracés gardés, plaques dessinées par blocs et montage de référence vérifiés.')

function verify(){
 const load=d=>{vm=null;pressed.clear();clearFaults();({parts,wires,files,activeFile,lab}=validateProject(JSON.parse(JSON.stringify(d))));code.value=files[activeFile]}
 // ── 95. Chaque type de pièce a une fonction lisible ; chaque borne, un nom et une fonction ──
 const types=Object.keys(catalog).filter(t=>pins[t])
 for(const t of types){
  const p={id:'x',type:t,x:0,y:0,anodeRight:true,rowContacts:true,value:220}
  parts=[p];wires=[]
  if(isBoard(p))assert.match(partRole(p),/^carte programmable/,t);else assert.ok(partRoles[t],'fonction manquante : '+t)
  assert.ok(describePart(p).length>20,t)
  for(const pin of (layoutPins(p)||[]).slice(0,60)){const d=describePin('x:'+pin.id);assert.ok(/\. .+\. Reliée à/.test(d),t+' '+pin.id+' : '+d);assert.doesNotMatch(d,/undefined|NaN|null/,t)}
 }
 // Un montage réel : la LED dit sa couleur, son état et à quoi ses pattes mènent.
 load(exampleList()[0].make())
 assert.match(describePart(part('D')),/^D1, LED, couleur rouge\. diode électroluminescente/)
 assert.match(describePin('D:A'),/^A · Anode \(\+\)|^A, D1\. anode, côté plus\. Reliée à/)
 assert.match(describePin('cpu:b4'),/GPIO 4, entrée analogique possible\. Reliée à R1 · 1\./)
 assert.match(describePin('cpu:b1'),/masse, 0 V\. Reliée à .*SW1/)
 pressed.add('B');assert.match(describePart(part('B')),/appuyé/);pressed.clear()
 const lines=describeCircuit();assert.match(lines[0],/^5 pièces, 6 fils, simulation arrêtée\.$/);assert.match(lines.at(-1),/^Liaisons : /)

 // ── 97. Une LED qui change d'état six fois en une seconde garde un éclairage fixe ──
 const log=new Map();let t=0,steady=false
 for(let k=0;k<12;k++){t+=40;steady=steadyLight(log,'D',k%2===0,t)}
 assert.equal(steady,true,'25 Hz')
 const slow=new Map();t=0;for(let k=0;k<12;k++){t+=400;steady=steadyLight(slow,'D',k%2===0,t)}
 assert.equal(steady,false,'1,25 Hz reste visible')
 t+=1500;assert.equal(steadyLight(log,'D',true,t),false,'le clignotement s’arrête : la LED revient à son état')
 prefs.motion='reduce';assert.equal(calmMode(),true);prefs.motion='full';assert.equal(calmMode(),false);delete prefs.motion
 load(referenceCircuit(2));const out=calmLights({D0:1,D1:0},1000);assert.deepEqual([out.D0,out.D1],[1,0])

 // ── 98. Une disposition reçue est nettoyée champ par champ ──
 const l=cleanLayout({zoom:99,dx:'a',dy:1e9,size:'<b>',tool:'constructor',view:'edit',code:1,grid:false,file:{},line:-4,at:5})
 assert.deepEqual([l.zoom,l.dx,l.dy,l.size,l.tool,l.view,l.code,l.grid,l.file,l.line],[5,0,1e5,'','program','edit',true,false,'',0])
 assert.equal(cleanLayout(null),null);assert.equal(cleanLayout('x'),null)

 // ── 99. Montage de référence : valide, sans erreur de câblage, et toutes ses LED s'allument ──
 for(const n of [1,25,50,100]){
  load(referenceCircuit(n));assert.equal(parts.length,1+Math.ceil(n/25)+2*n);assert.equal(wires.length,5*n+Math.ceil(n/25))
  assert.deepEqual(diagnoseNodes(network(new Set())).map(x=>x.issue),[],'référence '+n)
 }
 load(referenceCircuit(10));prepareRun()
 for(const ms of [10,30]){const end=vm.now+ms;while(vm.now<end)runTo(end,false)}
 const lit=io.lights(),on=Object.keys(lit).filter(k=>lit[k]>.1).length;assert.equal(on,5,'une LED sur deux à la fois : '+on)
 vm=null
 // Fluidité : seuils lus dans le bon sens.
 assert.deepEqual([fluidGrade('render',80),fluidGrade('render',200),fluidGrade('render',400),fluidGrade('speed',1),fluidGrade('speed',.7),fluidGrade('speed',.3)],['ok','moyen','lent','ok','moyen','lent'])

 // Les racines raccourcies ne changent pas les réseaux : même partage des bornes qu'un calcul naïf.
 load(referenceCircuit(30))
 const net=network(new Set()),parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent.set(a,b)}
 const keys=parts.flatMap(p=>(layoutPins(p)||[]).map(q=>p.id+':'+q.id)),byRoot=new Map()
 for(const k of keys){const r=net.root(k);byRoot.set(r,[...byRoot.get(r)||[],k])}
 for(const list of byRoot.values())for(const k of list.slice(1))join(list[0],k)
 const again=network(new Set());for(const k of keys)assert.equal(net.root(k),again.root(k),'racine stable : '+k)
 assert.equal(new Set(keys.map(find)).size,byRoot.size)

 // Tracés gardés d'un affichage à l'autre : identiques à un calcul complet, même après un déplacement ou un fil ajouté.
 const fresh=()=>{latestRoutes={place:'',keys:[],points:[],ends:[],segments:[]};return JSON.stringify(routes())}
 load(referenceCircuit(20))
 const first=fresh();assert.equal(JSON.stringify(routes()),first,'repris tel quel')
 part('D3').x+=48;const moved=JSON.stringify(routes());assert.equal(moved,fresh(),'après un déplacement')
 wires.push(['cpu:t3','BB0:j40',2,[]]);const added=JSON.stringify(routes());assert.equal(added,fresh(),'après un fil ajouté')
 wires.splice(3,1);const removed=JSON.stringify(routes());assert.equal(removed,fresh(),'après un fil retiré')

 // Pièce tournée : aucun fil ne longe ses broches ni ne se superpose à un autre. Sans rotation, les coudes restent.
 {
  const keep=JSON.stringify([parts,wires])
  const montage=rot=>{
   parts.length=wires.length=0
   parts.push({id:'cpu',type:'esp38',x:220,y:490,rot:270},{id:'S',type:'dht',x:42,y:95,rot})
   wires.push(['S:VCC','cpu:t18',0,[[78,265],[182,265],[182,150]]],['S:DATA','cpu:t8',2,[[94,320]]],['S:GND','cpu:t5',1,[[126,371]]])
  }
  montage(0);const bends=wires.map(w=>[w[3][0][0],endpoint(w[0])[0]])
  for(const [i,[,x]] of bends.entries())wires[i][3][0][0]=x
  assert.equal(straightenTurned(new Set(['S'])),0,'coudes gardés sans rotation')
  for(const rot of [90,180,270]){
   montage(rot);wires.forEach((w,i)=>w[3][0][0]=endpoint(w[0])[0])
   assert.ok(straightenTurned(new Set(['S']))>0,'fils retracés à '+rot+'°')
   const segs=routes().map(r=>r.slice(1).map((q,i)=>[r[i],q]))
   for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)for(const [a,b] of segs[i])for(const [c,d] of segs[j])for(const k of [0,1]){
    if(a[k]!==b[k]||c[k]!==d[k]||Math.abs(a[k]-c[k])>1)continue
    const o=1-k,common=Math.min(Math.max(a[o],b[o]),Math.max(c[o],d[o]))-Math.max(Math.min(a[o],b[o]),Math.min(c[o],d[o]))
    assert.ok(common<=1,'fils '+i+' et '+j+' superposés à '+rot+'°')
   }
  }
  const [p,w]=JSON.parse(keep);parts.length=wires.length=0;parts.push(...p);wires.push(...w)
 }

 // Trous des plaques : les blocs du motif couvrent chaque trou une fois, et rien d'autre.
 for(const t of ['full','half','miniBB']){
  const cells=new Set()
  for(const m of plateHoles(t).matchAll(/translate\(([-\d.]+) ([-\d.]+)\)"\s*>\s*<rect x="0" y="0" width="(\d+)" height="(\d+)"/g)){
   const [x,y,w,h]=m.slice(1).map(Number)
   for(let i=0;i<w/16;i++)for(let j=0;j<h/16;j++){const k=(x+8+16*i)+','+(y+8+16*j);assert.ok(!cells.has(k),t+' : trou dessiné deux fois '+k);cells.add(k)}
  }
  assert.deepEqual([...cells].sort(),pins[t].map(p=>p.x+','+p.y).sort(),t)
 }
}

// Message « écran d'accueil » : chaque appareil reçoit ses étapes, et un ordinateur n'en reçoit pas.
{
 const w={navigator:{userAgent:'',platform:'',maxTouchPoints:0},addEventListener(){},register(){},matchMedia:()=>({matches:false})}
 const {homeDevice,homeSteps}=runInNewContext(readFileSync(join(root,'js','home-screen.js'),'utf8')+';({homeDevice,homeSteps})',w)
 const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
 assert.equal(homeDevice(iphone+' Version/26.0 Mobile/15E148 Safari/604.1','iPhone',5),'apple')
 assert.equal(homeDevice(iphone+' Mobile/15E148','iPhone',5),'apple-integre','navigateur intégré')
 assert.equal(homeDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.0 Safari/605.1.15','MacIntel',5),'apple','iPad')
 assert.equal(homeDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.0 Safari/605.1.15','MacIntel',0),'','Mac')
 assert.equal(homeDevice('Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile Safari/537.36','Linux armv8l',5),'android')
 assert.equal(homeDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36','Win32',10),'')
 for(const d of ['apple','apple-integre','android'])assert.equal(homeSteps(d).length,3,d)
 assert.match(homeSteps('apple-integre')[0][1],/Safari/)
}
