// Exécuter avec node tests/echange.cjs. Import Wokwi (81), connexions à l'aller-retour (82), champs gardés (83).
const { readFileSync, readdirSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const base=readFileSync(join(__dirname,'accueil.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
// L'ordre des scripts est celui de index.html.
const order=[...readFileSync(join(root,'index.html'),'utf8').matchAll(/js\/([\w-]+)\.js/g)].map(m=>m[1])
const wanted=new Set([...base,'cross','fixtures','share','net-examples','formats','import-check','module-wasm','native'])
const source=order.filter(n=>wanted.has(n)).map(n=>readFileSync(join(root,'js',n+'.js'),'utf8')).join('\n;\n')
const store={getItem:()=>null,setItem(){},removeItem(){},length:0,key:()=>null}
const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):e.name==='diagram.json'?[join(d,e.name)]:[])
const diagrams=[...walk(join(root,'exemples')),...walk(join(root,'Natif'))].map(f=>[f.slice(root.length+1),JSON.parse(readFileSync(f,'utf8'))])
runInNewContext(source+';let code={value:""},vm=null,io=null;('+verify+')()',{console,assert,diagrams,localStorage:store,sessionStorage:store,crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,TextEncoder,TextDecoder,atob,btoa})

function verify(){
 const plain=v=>JSON.parse(JSON.stringify(v)),same=(a,b,m)=>assert.deepEqual(plain(a),plain(b),m)
 // ── 81. Aperçu : reconnu, partiel, inconnu, champs sans effet, liaisons mises de côté ──
 const odd={version:1,author:'Essai',editor:'wokwi',theme:'nuit',
  parts:[{type:'board-esp32-devkit-c-v4',id:'esp',top:0,left:0,attrs:{flashSize:'16'}},
   {type:'wokwi-led',id:'led 1',top:-60,left:200,attrs:{color:'red',label:'Alerte',gamma:'2.2'},hide:true},
   {type:'wokwi-resistor',id:'r1',top:20,left:200,attrs:{value:'330'}},
   {type:'wokwi-membrane-keypad',id:'pad',top:300,left:0,attrs:{columns:'5'}},
   {type:'board-ssd1306',id:'ecran',top:-60,left:0,attrs:{i2cAddress:'0x3d'}},
   {type:'chip-laser-v2',id:'laser',top:0,left:500,attrs:{puissance:'5'}}],
  connections:[['esp:15','r1:1','green',['h10','v-5']],['r1:2','led 1:A','green',[]],['led 1:C','esp:GND.1','black',[]],['esp:TX','$serialMonitor:RX','',[]],
   ['laser:OUT','esp:4','teal',['v10'],{note:'futur'}],['laser:GND','esp:GND.2','black',[]],['pad:R1','esp:16','blue',[]],['esp:99','r1:1','red',[]],['ecran:SDA','esp:21','green',[]],['ecran:SCL','esp:22','green',[]]],
  dependencies:{}}
 const sources={'sketch.ino':'void setup(){}\nvoid loop(){}','libraries.txt':'# commentaire\nServo\n','wokwi.toml':'[wokwi]\nversion = 1\n','laser.chip.c':'int x;'}
 const r=importReport(odd,sources)
 const at=id=>r.pieces.find(p=>p.id===id)
 same([r.full,r.partial,r.unknown],[3,1,2])
 assert.equal(at('laser').level,'unknown');assert.match(at('laser').text,/2 bornes gardées/)
 assert.equal(at('pad').level,'unknown');assert.match(at('pad').text,/4 × 3 ou 4 × 4/)
 assert.equal(at('ecran').level,'partial');assert.match(at('ecran').trial,/60/)
 same(r.kept.map(k=>k.slice(0,2).join(' ')),['esp flashSize','led 1 label','led 1 gamma','led 1 hide','pad columns','laser puissance'])
 same(r.top,['theme']);assert.equal(r.serial,1);same(r.libs,['Servo']);same(r.files,['sketch.ino']);same(r.annexes,['wokwi.toml','laser.chip.c'])
 same(r.links.map(l=>[l.index,l.link]),[[7,'esp:99 ↔ r1:1']]);assert.match(r.links[0].why,/esp:99/)
 same(r.renamed,[['led 1','p_led1']])
 assert.equal(r.data.parts.find(p=>p.type==='oled').address,0x3d)
 // Sans relevé, l'ancien comportement reste : une borne inconnue refuse l'import.
 assert.throws(()=>fromDiagram({...odd,parts:odd.parts.filter(p=>!/ /.test(p.id)&&p.id!=='pad'),connections:[['esp:99','r1:1','red',[]]]}),/Broche inconnue/)
 for(const [bad,why] of [[null,/format/],[{version:2,parts:[],connections:[]},/format/],[{version:1,parts:[{type:'wokwi-led',id:'a'},{type:'wokwi-led',id:'a'}],connections:[]},/même nom/],[{version:1,parts:[{type:'wokwi-led',id:'a:b'}],connections:[]},/nom lisible/]])assert.throws(()=>importReport(bad),why)
 assert.equal(importReport({version:1,parts:[{type:'wokwi-led',id:'d',left:'x'}],connections:[['d:A'],'rien']}).links.length,2)

 // ── 83. Rien ne se perd : retour intact, puis après une modification ──
 const saved=validateProject(JSON.parse(JSON.stringify(r.data)))
 same(diagramData(saved,false),odd,'un import non modifié repart à l’identique')
 saved.parts.find(p=>p.id==='r1').value=470;saved.parts.find(p=>p.id==='p_led1').x+=72
 const out=diagramData(saved,false),part2=id=>out.parts.find(p=>p.id===id)
 assert.equal(part2('r1').attrs.value,'470');assert.equal(part2('led 1').attrs.label,'Alerte');assert.equal(part2('led 1').attrs.gamma,'2.2');assert.equal(part2('led 1').hide,true)
 same(part2('laser').attrs,{puissance:'5'});same(part2('pad').attrs,{columns:'5'});assert.equal(out.theme,'nuit')
 assert.ok(out.connections.some(w=>w[0]==='esp:99'),'la liaison mise de côté repart')
 same(out.connections.find(w=>w[0]==='laser:OUT').slice(2),['teal',['v10'],{note:'futur'}])
 assert.ok(out.connections.some(w=>w.includes('$serialMonitor:RX')))
 same(saved.lab.annexes,{'wokwi.toml':sources['wokwi.toml'],'laser.chip.c':'int x;'})
 // Pièce retirée : ses liaisons mises de côté partent avec elle.
 const fewer=validateProject(JSON.parse(JSON.stringify(r.data)));fewer.parts=fewer.parts.filter(p=>p.id!=='r1');fewer.wires=fewer.wires.filter(w=>!w.slice(0,2).some(k=>k.startsWith('r1:')))
 assert.ok(!diagramData(fewer,false).connections.some(w=>w[0]==='esp:99'))
 // Carte que Wokwi connaît sous une autre référence : le profil du studio, puis la référence d'origine au retour.
 const p4=diagrams.find(d=>/esp32-p4/.test(d[0]))[1],board=importReport(p4)
 assert.equal(board.data.parts[0].type,'p4');assert.equal(board.unknown,0)
 const back4=validateProject(JSON.parse(JSON.stringify(board.data)));back4.parts[1].x+=40
 assert.equal(diagramData(back4,false).parts[0].type,'board-esp32-p4-function-ev');same(diagramData(back4,false).parts[0].attrs,{chipRevision:'1.0'})

 // ── 82. Aller-retour : tous les exemples, montages d'essai et diagrammes fournis ──
 let trips=0
 const trip=(name,data)=>{const t=roundTrip(data);assert.ok(t.ok,name+' · '+(t.impossible||JSON.stringify(t.gaps)));trips++;return t}
 for(const e of exampleList())trip(e.id,validateProject(e.make()))
 for(const id of Object.keys(crossTests()))trip('croisé '+id,crossProject(id))
 for(const id of Object.keys(catalog))if(id!=='jonction'&&id!=='s3cam'&&!onlyHere.includes(id))trip('essai '+id,validateProject(testProject(id)))
 for(const [f,d] of diagrams)trip(f,importReport(d).data)
 assert.match(roundTrip(validateProject(testProject('s3cam'))).impossible,/Échange indisponible/)
 for(const id of onlyHere)assert.match(roundTrip(validateProject(testProject(id))).impossible,/Wokwi n’a pas de (?:diode|bobine|touche tactile)/)
 // LED posée sur la plaque : bornes, polarité, réseaux comptés.
 const led=trip('LED et bouton',validateProject(exampleList()[0].make()))
 assert.ok(led.ends>=8&&led.nets>=4&&led.poles===1,JSON.stringify(led))
 assert.match(tripText(led),/identiques.*1 polarité/)
 // Point de jonction et rails coupés : ils survivent au passage par Wokwi.
 const dot=validateProject({name:'j',parts:[{id:'J1',type:'jonction',x:50,y:50,joined:[['u:t4','r:1',1,[],''],['r:2','u:t5',1,[],'']]},{id:'u',type:'uno',x:0,y:0},{id:'r',type:'res',value:220,x:400,y:0},{id:'b',type:'full',x:0,y:400,splitRails:true}],
  wires:[['u:t4','J1:J',2,[]],['J1:J','r:1',2,[]],['r:2','J1:J',2,[]],['u:t5','b:+0',0,[]],['r:1','b:+40',0,[]]],files:{'sketch.ino':'void setup(){}void loop(){}'}})
 assert.ok(dot.parts[0].joined.length===2&&dot.parts[3].splitRails)
 assert.equal(trip('jonction',dot).dots,1)
 const again=fromDiagram(plain(diagramData(dot,false)));assert.equal(again.parts[0].type,'jonction');assert.equal(again.parts[3].splitRails,true)
 // Le contrôle voit vraiment les défauts : fil coupé, contact en trop, LED retournée, jonction perdue.
 const good=validateProject(exampleProject(0)),spoil=fn=>{const d=validateProject(JSON.parse(JSON.stringify(good)));fn(d);return compareWiring(good,d)}
 assert.ok(compareWiring(good,good).ok)
 assert.match(spoil(d=>{d.wires.pop()}).gaps[0].text,/ne sont plus reliés/)
 assert.match(spoil(d=>{d.wires.push(['D:A','D:K',0,[]])}).gaps[0].text,/se touchent maintenant/)
 const turned=spoil(d=>{for(const w of d.wires)for(const i of [0,1])if(w[i].startsWith('D:'))w[i]=w[i]==='D:A'?'D:K':'D:A'})
 assert.ok(turned.gaps.some(g=>g.kind==='polarité'),JSON.stringify(turned.gaps))
 assert.ok(!compareWiring(dot,{...dot,parts:dot.parts.map(p=>p.id==='J1'?{...p,type:'caption'}:p),wires:[]}).ok)
 // Pièce dupliquée : un nouveau nom, sa place, et les attributs que le studio ne lit pas.
 {
  const got=fromDiagram(odd,sources,{report:newReport()}),led=got.parts.find(p=>p.rawId==='led 1');lab=got.lab
  const twin=copyPart(led,'copie');twin.x+=64;assert.equal(twin.rawId,undefined);assert.equal(twin.like,'led 1')
  const again=copyPart(twin,'copie2');again.x+=128;assert.equal(again.like,'led 1')
  const out=diagramData(validateProject({...got,name:'x',parts:[...got.parts,twin,again]}),false),find=id=>out.parts.filter(p=>p.id===id)
  same([find('led 1').length,find('copie').length,find('copie2').length],[1,1,1])
  assert.equal(find('copie')[0].attrs.gamma,'2.2');assert.equal(find('copie2')[0].hide,true);assert.notEqual(find('copie')[0].left,find('led 1')[0].left)
  assert.equal(find('led 1')[0].left,200)
 }
 console.log('Import Wokwi, champs gardés et '+trips+' allers-retours vérifiés.')
}
