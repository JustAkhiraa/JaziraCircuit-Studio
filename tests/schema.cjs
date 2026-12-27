// Exécuter avec node tests/schema.cjs. Schéma modifiable : réseaux, placement, tracé, gestes reportés sur le montage.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..'),read=n=>readFileSync(join(root,'js',n+'.js'),'utf8')
const base=eval(readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=(\[.*?\])/)[1])
const order=[...readFileSync(join(root,'index.html'),'utf8').matchAll(/js\/([\w-]+)\.js/g)].map(m=>m[1])
const wanted=new Set([...base,'version','formats','plan','plan-edit','home','net-examples','esp32-examples','esp32-projects','memory-examples','pi5-projects','tft-examples','ble-examples','air-examples','uno-examples','starters'])
const source=order.filter(n=>wanted.has(n)).map(read).join('\n;\n')
const helpers=`
let code={value:''},io,vm,running=false,selected='',drag=null,mode='select',space=false,said=[],saved=0,zoomed=0
var viewOnly=false
const pressed=new Set(),escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const $=()=>null,toast=t=>said.push(t),guide=()=>{},hideGuide=()=>{},render=()=>{},save=()=>saved++,changed=()=>{},wireColor=()=>2
const snapshot=()=>JSON.stringify({parts,wires}),steps=[],remember=(b=snapshot())=>steps.push(b),freeSpot=p=>{p.x+=900}
`
runInNewContext(source+helpers+'\n;('+check+')()',{assert,console,crypto:globalThis.crypto,performance,structuredClone,TextEncoder,TextDecoder,setTimeout,clearTimeout,localStorage:{getItem:()=>null,setItem(){},removeItem(){}},toastless:true})
function check(){
 const load=d=>{({parts,wires}=JSON.parse(JSON.stringify(d)));lab={};sheet='';selected='';planNet=planStart=''}
 const joined=(a,b)=>{const n=network(new Set());return n.root(a)===n.root(b)}
 const P=(id,type,x,y,more={})=>({id,type,x,y,rot:0,color:'#f3262c',value:220,...more})

 // 1. Mêmes réseaux que le moteur, plaque comprise, sur l'exemple de base.
 load(JSON.parse(exampleCircuit))
 const nets=planNets(),real=network(new Set()),refs=parts.flatMap(p=>(layoutPins(p)||[]).map(q=>p.id+':'+q.id)).filter(r=>!r.startsWith('board:'))
 for(let i=0;i<refs.length;i+=3)for(const b of ['R:1','R:2','D:A','D:K','B:1'])assert.equal(nets.root(refs[i])===nets.root(b),real.root(refs[i])===real.root(b),refs[i]+' '+b)
 const scene=planScene()
 assert.deepEqual(scene.items.map(i=>i.p.id).sort().join(),parts.filter(p=>!planSkip.has(p.type)).map(p=>p.id).sort().join(),'la plaque n’est pas dessinée')

 // 2. Placement : aucune pièce sur une autre, aucun fil à travers une pièce, sur tous les exemples.
 const list=exampleList()
 assert.ok(list.length>8)
 for(const e of list){
  const d=e.make();load(d)
  const s=planScene(),boxes=s.items.map(i=>[i.x-i.shape.w/2,i.y-i.shape.h/2,i.x+i.shape.w/2,i.y+i.shape.h/2])
  boxes.forEach((a,i)=>boxes.slice(i+1).forEach(b=>assert.ok(!planHit(a,b),e.id+' : deux pièces se recouvrent')))
  let drawn=0
  for(const l of s.lines.values()){
   if(l.net.kind||l.pins.length<2)continue
   assert.ok(l.paths.length||l.flags.length,e.id+' : liaison absente')
   drawn+=l.paths.length
   for(const pts of l.paths)for(let i=1;i<pts.length;i++){
    const [[x1,y1],[x2,y2]]=[pts[i-1],pts[i]];assert.ok(x1===x2||y1===y2,'angles droits')
    boxes.forEach(b=>assert.ok(!(Math.min(x1,x2)<b[2]&&Math.max(x1,x2)>b[0]&&Math.min(y1,y2)<b[3]&&Math.max(y1,y2)>b[1]),e.id+' : un fil traverse une pièce'))
   }
   // Toutes les bornes du réseau se touchent par le dessin, ou portent une étiquette.
   const ends=l.pins.map(q=>q.x+','+q.y),seen=new Set(l.flags.map(q=>q.x+','+q.y))
   for(const q of ends)assert.ok(seen.has(q)||l.paths.some(p=>p[0].join()===q||p.at(-1).join()===q||p.some((c,i)=>i&&q.split(',').every((v,k)=>+v>=Math.min(p[i-1][k],c[k])&&+v<=Math.max(p[i-1][k],c[k])))),e.id+' : borne non reliée '+q)
  }
  assert.ok(!/NaN|undefined/.test(planSVG()),e.id+' : dessin invalide')
 }

 // 3. Relier deux bornes crée un vrai fil ; la même liaison deux fois n'en crée pas.
 load({parts:[P('u','esp',0,0,{active:true}),P('r','res',300,0),P('d','led',500,0)],wires:[]})
 const gpio=pins.esp.find(q=>q.num===4).id,gnd=pins.esp.find(q=>q.label==='GND').id
 planConnect('u:'+gpio,'r:1');planConnect('r:2','d:A');planConnect('d:K','u:'+gnd)
 assert.equal(wires.length,3);assert.ok(joined('u:'+gpio,'r:1'))
 planConnect('r:1','u:'+gpio);assert.equal(wires.length,3);assert.match(said.at(-1),/déjà reliées/)
 assert.equal(planScene().nets.of('d:K').kind,'gnd')

 // 4. Déplacer une pièce : les autres gardent leur place, la grille est de 10, l'export du projet la garde.
 const before=new Map(planScene().items.map(i=>[i.p.id,[i.x,i.y]]))
 planFreeze();planMovePart(part('d'),before.get('d')[0]+103,before.get('d')[1]+58)
 for(const it of planScene().items)if(it.p.id!=='d')assert.equal(it.x+','+it.y,before.get(it.p.id).join(),it.p.id+' n’a pas bougé')
 assert.ok(part('d').plan.every(n=>n%10===0))
 const kept=validateProject({format:projectFormat,name:'x',parts,wires,files:{'sketch.ino':''},activeFile:'sketch.ino',lab:{}})
 assert.equal(kept.parts.find(p=>p.id==='d').plan.join(),part('d').plan.join())
 for(const bad of [[1,2],[1,2,45],['a',0,0],[1e9,0,0],{}])assert.equal(validateProject({format:projectFormat,name:'x',parts:[{...part('r'),plan:bad}],wires:[],files:{'sketch.ino':''},activeFile:'sketch.ino',lab:{}}).parts[0].plan,undefined)
 // Un symbole tourné garde ses bornes et ses liaisons.
 planTurnPart(part('r'));assert.equal(part('r').plan[2],90);assert.equal(part('r').rot,0,'la pièce du montage ne tourne pas')
 assert.ok(planScene().items.find(i=>i.p.id==='r').shape.pins.every(q=>q.x===0&&Math.abs(q.y)===40))

 // 5. Débrancher une borne au milieu d'une chaîne : les autres restent reliées.
 load({parts:[P('a','res',0,0),P('b','res',200,0),P('c','res',400,0)],wires:[['a:1','b:1',2,[]],['b:1','c:1',2,[]]]})
 planUnplug('b:1');assert.ok(joined('a:1','c:1'));assert.ok(!joined('a:1','b:1'))
 planCut(planNets().root('a:1'));assert.ok(!joined('a:1','c:1'))

 // 6. Une patte enfoncée dans la plaque : la pièce sort, ses autres pattes gardent leur liaison.
 load(JSON.parse(exampleCircuit))
 const mates=refs.filter(r=>r!=='R:2'&&joined(r,'R:1')),had=joined('R:2','D:A')
 assert.ok(had);planUnplug('R:2')
 assert.ok(!joined('R:2','D:A'));for(const r of mates)assert.ok(joined(r,'R:1'),r+' a perdu R:1')

 // 7. Nom d'une liaison : porté par ses fils, retiré quand il est vide.
 load({parts:[P('a','res',0,0),P('b','res',200,0)],wires:[['a:1','b:1',2,[]]]})
 planRename(planNets().root('a:1'),'  Horloge ');assert.equal(wires[0][4],'Horloge');assert.match(planSVG(),/Horloge/)
 planRename(planNets().root('a:1'),'');assert.equal(wires[0][4],'')

 // 8. Feuilles : une liaison qui continue ailleurs porte une étiquette avec le nom de l'autre feuille.
 part('a').sheet='Alim';part('b').sheet='Commande'
 assert.deepEqual(planSheets().join(),'Alim,Commande');assert.equal(planScene('Alim').items.length,1);assert.match(planArt('Alim'),/→ Commande/)
 assert.match(planArt('Vide'),/Aucune pièce/)

 // 9. Une pièce ajoutée à un schéma rangé à la main ne recouvre personne.
 load({parts:[P('u','esp',0,0,{active:true}),P('r','res',300,0)],wires:[['u:'+gpio,'r:1',2,[]]]});planFreeze()
 for(let i=0;i<6;i++)parts.push(P('n'+i,'dht',600+i*200,0))
 const full=planScene().items.map(i=>[i.x-i.shape.w/2,i.y-i.shape.h/2,i.x+i.shape.w/2,i.y+i.shape.h/2])
 full.forEach((a,i)=>full.slice(i+1).forEach(b=>assert.ok(!planHit(a,b),'recouvrement après ajout')))

 // 10. Un texte reçu reste du texte.
 load({parts:[P('a','res',0,0,{note:'<img src=x onerror=1>'}),P('b','res',200,0)],wires:[['a:1','b:1',2,[],'"><script>']]})
 assert.ok(!/<img|<script>/.test(planSVG()))

 // 11. Grand montage : le tracé reste rapide.
 parts=[P('u','mega',0,0,{active:true})];wires=[]
 pins.mega.filter(q=>q.num!=null).slice(0,50).forEach((q,i)=>{parts.push(P('r'+i,'res',300,i*40),P('d'+i,'led',500,i*40));wires.push(['u:'+q.id,'r'+i+':1',2,[]],['r'+i+':2','d'+i+':A',2,[]],['d'+i+':K','u:'+pins.mega.find(q=>q.label==='GND').id,1,[]])})
 const t=performance.now(),big=planScene(),ms=performance.now()-t
 assert.equal(big.items.length,101);assert.ok(ms<1500,'trop lent : '+ms)
 // Déplacer une seule pièce ne retrace que ses fils.
 planFreeze();planScene();part('d3').plan[0]+=40
 const t2=performance.now(),again=planScene(),fast=performance.now()-t2
 assert.ok(fast<ms/2+20,'déplacement trop lent : '+fast);assert.equal([...again.lines.values()].filter(l=>l.pins.length>1&&!l.net.kind&&!l.paths.length&&!l.flags.length).length,0)
 console.log('Schéma : '+list.length+' exemples, gestes et feuilles OK · 101 pièces en '+Math.round(ms)+' ms, déplacement '+Math.round(fast)+' ms')
}
