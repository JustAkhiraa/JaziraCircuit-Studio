// Exécuter avec node tests/formats.cjs. Migration des anciens projets (84), champs gardés d'un projet (83), catalogue des modèles (85).
const { readFileSync, readdirSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const { execFileSync }=require('node:child_process')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const base=readFileSync(join(__dirname,'accueil.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const order=[...readFileSync(join(root,'index.html'),'utf8').matchAll(/js\/([\w-]+)\.js/g)].map(m=>m[1])
const wanted=new Set(['version',...base,'cross','fixtures','share','net-examples','formats','import-check','module-wasm','native','trace-panel','view-link','model-versions','model-catalogue'])
const source=order.filter(n=>wanted.has(n)&&n!=='trace-panel').map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')
const store={getItem:()=>null,setItem(){},removeItem(){},length:0,key:()=>null}
const old=Object.fromEntries(readdirSync(join(__dirname,'anciens')).filter(f=>f.endsWith('.json')).map(f=>[f.slice(0,-5),JSON.parse(readFileSync(join(__dirname,'anciens',f),'utf8'))]))
runInNewContext(source+';let code={value:""},vm=null,io=null,lastSample,lastLog,samples,lastPress;const pressed=new Set();('+verify+')()',{console,assert,old,localStorage:store,sessionStorage:store,crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,TextEncoder,TextDecoder,URLSearchParams,atob,btoa})
// Chaque modèle a une fiche, et son empreinte correspond au code.
console.log(execFileSync('node',[join(root,'scripts','modeles.mjs')],{encoding:'utf8'}).trim())

function verify(){
 const plain=v=>JSON.parse(JSON.stringify(v)),same=(a,b,m)=>assert.deepEqual(plain(a),plain(b),m)
 const open=raw=>{const m=migrateProject(raw),data=validateProject(m.data);return {m,data,audit:auditProject(m.data,data)}}
 const load=d=>{vm=null;pressed.clear();({parts,wires,files,activeFile,lab}=JSON.parse(JSON.stringify(d)));code.value=files[activeFile];prepareRun()}
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end)runTo(end,false)}
 assert.equal(Object.keys(old).length,5)
 // ── 84. Chaque ancien format s'ouvre, garde son câblage et fonctionne ──
 for(let n=1;n<=5;n++){
  const raw=old['format-'+n],copy=JSON.stringify(raw),{m,data,audit}=open(raw)
  assert.equal(JSON.stringify(raw),copy,'le fichier reçu n’est pas modifié')
  assert.equal(m.from,n,'format '+n);assert.equal(m.to,projectFormat);assert.equal(data.format,projectFormat)
  assert.equal(data.parts.length,raw.parts.length);assert.equal(data.wires.length,raw.wires.length);assert.equal(data.name,raw.name)
  same(data.wires.map(w=>w.slice(0,4)),raw.wires.map(w=>w.slice(0,4)))
  same(audit.fixed,[],'format '+n+' : rien de perdu');same(audit.kept,[])
  if(n<4)assert.equal(data.files['sketch.ino'],raw.files?.['sketch.ino']??raw.code)
  // Une seconde ouverture ne change plus rien.
  const twice=open(exportable(data));same(twice.m.log,[]);same(twice.data,data,'format '+n+' : stable')
  if(n===5)continue
  load(data);advance(200);assert.equal(io.lights().D||0,0,'format '+n+' : éteinte')
  pressed.add('B');Object.assign(io,network(pressed,-1,io));advance(200);assert.ok(io.lights().D>.1,'format '+n+' : le bouton allume la LED')
 }
 const text=n=>{const {m,audit}=open(old['format-'+n]);return migrationText(m,audit)}
 assert.match(text(1),/Déplacé · code → files › sketch\.ino \(\d+ lignes\)/);assert.match(text(1),/Précisé · sens implicite → anodeRight, rowContacts \(2 LED et boutons/)
 assert.match(text(3),/contact par la position → explicitOnly \(1 pièce posée/);assert.ok(!/Déplacé|Précisé/.test(text(4)))
 // Le potentiomètre du format 3 touche des trous aujourd'hui : sans migration, un contact apparaîtrait.
 const naive=netsOf(validateProject(old['format-3'])).nets.flat(),kept=netsOf(open(old['format-3']).data).nets.flat()
 assert.ok(naive.some(k=>k.startsWith('p1:')));assert.ok(!kept.some(k=>k.startsWith('p1:')))
 // Aucun exemple actuel n'est pris pour un ancien projet.
 for(const e of exampleList()){const {m,audit}=open(e.make());assert.ok(!m.log.some(l=>l.what!=='Ajouté'),e.id);same(audit.kept,[],e.id);same(audit.fixed,[],e.id)}
 for(const bad of [null,{},{parts:1,wires:[]},[]])assert.throws(()=>validateProject(migrateProject(bad).data),/montage/)

 // ── 83. Projet d'une version future : tout ce qui n'est pas compris revient à l'export ──
 const later={...exampleProject(0),format:9,theme:{nom:'nuit',niveaux:[1,2,3]},code:'x'}
 later.parts=later.parts.map(p=>p.id==='D'?{...p,brillance:.8,halo:{rayon:3}}:p).concat({id:'L',type:'laser',x:900,y:0,puissance:5})
 later.wires=later.wires.concat([['L:SORTIE','cpu:l4',2,[]]]);later.lab={...later.lab,orage:true};later.files={...later.files,'notes.md':'# Notes','schema.svg':'<svg/>'}
 const {m,data,audit}=open(later)
 assert.equal(m.from,9);assert.ok(m.log.some(l=>l.what==='Gardé'&&/laser/.test(l.info)))
 same(data.parts.find(p=>p.id==='D').garde,{brillance:.8,halo:{rayon:3}});assert.equal(data.parts.find(p=>p.id==='L').type,'customChip')
 assert.ok(!('notes.md' in data.files));same(audit.kept.map(k=>k.field).sort(),['@type','brillance','halo','notes.md','orage','puissance','schema.svg','theme'].filter(k=>k!=='@type'))
 const back=exportable(validateProject(plain(data)))
 for(const k of ['theme'])same(back[k],later[k]);assert.equal(back.lab.orage,true);assert.equal(back.files['notes.md'],'# Notes');assert.equal(back.files['schema.svg'],'<svg/>')
 same(back.parts.find(p=>p.id==='D').halo,{rayon:3})
 const laser=back.parts.find(p=>p.id==='L');assert.equal(laser.type,'laser');assert.equal(laser.puissance,5);assert.ok(!laser.ports&&!laser.rawType&&!laser.garde)
 assert.ok(back.wires.some(w=>w[0]==='L:SORTIE'&&w[1]==='cpu:l4'));assert.ok(!JSON.stringify(back).includes('"garde"'))
 // Une valeur gardée ne remplace jamais une valeur du studio, et reste bornée.
 const sly=validateProject({...exampleProject(0),garde:{parts:[],name:'faux',files:{'sketch.ino':'mauvais'}},lab:{garde:{net:{allow:['http://x.test']}}}})
 assert.notEqual(exportable(sly).name,'faux');assert.equal(exportable(sly).parts.length,4);assert.notEqual(exportable(sly).files['sketch.ino'],'mauvais');assert.equal(exportable(sly).lab.net,undefined)
 const big=validateProject({...exampleProject(0),poids:'x'.repeat(30000),profond:JSON.parse('{"a":'.repeat(12)+'1'+'}'.repeat(12)),['__proto__x']:1})
 assert.equal(big.garde?.poids,undefined);assert.ok(auditProject({...exampleProject(0),poids:'x'.repeat(30000)},big).fixed.some(f=>f.field==='poids'&&f.after==='refusé'))
 assert.equal(validateProject(JSON.parse('{"parts":[],"wires":[],"files":{},"__proto__":{"x":1},"constructor":{"y":1}}')).garde,undefined)
 // Valeur refusée ou corrigée : elle se voit dans l'inventaire.
 const wrong=open({...exampleProject(0),parts:exampleProject(0).parts.map(p=>p.id==='D'?{...p,color:'rouge',rot:45}:p)}).audit.fixed
 same(wrong.map(f=>[f.field,f.before,f.after]).sort(),[['color','rouge','#f3262c'],['rot','45','0']])
 // Aucune valeur de travail de la simulation n'est gardée.
 for(const id of ['relay','encoder','stepper','motor','twoAxis','keypad','stick','mux16','rfid']){
  load(validateProject(testProject(id)));try{advance(150)}catch{}
  const clean=validateProject({name:'x',parts,wires,files,activeFile,lab});assert.ok(clean.parts.every(p=>!p.garde),id+' '+JSON.stringify(clean.parts.map(p=>p.garde).filter(Boolean)))
 }

 // L'ESP32-E22 est mis de côté : plus proposé, mais un ancien projet qui l'emploie s'ouvre et garde ses fils.
 assert.ok(library.every(g=>g.slice(1).every(x=>x[0]!=='e22')),'E22 encore proposé')
 const radio=open({name:'Ancien',parts:[{id:'E',type:'e22',x:0,y:0,rot:0},{id:'cpu',type:'esp',x:300,y:0,rot:0}],wires:[['E:EN','cpu:'+pins.esp.find(p=>p.num===4).id,0,[]]],files:{'sketch.ino':'void setup(){}void loop(){}'},activeFile:'sketch.ino'}).data
 assert.equal(radio.parts.find(p=>p.id==='E').type,'e22');assert.equal(radio.wires.length,1)

 // ── 85. Catalogue : révision, licence, journal, révisions gardées avec le projet ──
 for(const t of Object.keys(catalog).filter(t=>pins[t])){const m=modelVersions[t];assert.ok(m&&m.r.length,t+' sans fiche');assert.ok(m.r.every(([s,x],i)=>modelSteps[s]&&x&&(!i||s>=m.r[i-1][0])),t)}
 for(const [d,v] of modelSteps)assert.ok(/^\d{4}-\d\d-\d\d$/.test(d)&&v)
 // Une version qui ne change aucun modèle n'ajoute pas d'étape : la dernière ne doit pas dépasser celle du studio.
 const rank=v=>v.split('.').reduce((n,x)=>n*1000+ +x,0)
 assert.ok(rank(modelSteps.at(-1)[1])<=rank(appVersion),'une étape des modèles dépasse la version du studio')
 same(usedRevisions([{type:'led'},{type:'led'},{type:'inconnu'}]),{led:modelRevision('led')})
 same(revisionChanges({led:modelRevision('led')}),[])
 const news=revisionChanges({bone:3,led:99,laser:2});same(news.map(n=>[n.type,n.from,n.to]),[['bone',3,modelRevision('bone')],['led',99,modelRevision('led')]]);assert.match(news[0].text,/46 broches ajoutées/);assert.match(news[1].text,/plus récent/)
 same(validateProject({...exampleProject(0),modeles:{led:2,s3:3,'<b>':1,x:'1'}}).modeles,{led:2,s3:3})
 for(const t of Object.keys(modelVersions))for(const [name,url] of modelSources(t))assert.ok(name&&/^https:\/\//.test(url))
 console.log('5 anciens formats ouverts et essayés, champs inconnus gardés, '+Object.keys(modelVersions).length+' fiches de modèles.')
}
