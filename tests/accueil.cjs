// Exécuter avec node tests/accueil.cjs. Accueil, projets, corbeille, renommage et sélection de groupe.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','pymini','micro-async','micro-bus','ble-python','pi-python','linux-python','micropython','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','analysis-tools','routing','projects','oled-lib','display-bus','lcd-view','home','autosave','selection','circuit-read']
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n')
// Stockage local simulé, avec une limite pour provoquer un échec.
function memoryStorage(limit=Infinity){
 const data=new Map()
 return {get length(){return data.size},key:i=>[...data.keys()][i]??null,getItem:k=>data.has(k)?data.get(k):null,
  setItem(k,v){v=String(v);if([...data.values()].reduce((n,s)=>n+s.length,0)+v.length>limit)throw Error('QuotaExceededError');data.set(k,v)},removeItem:k=>data.delete(k),clear:()=>data.clear()}
}
const localStorage=memoryStorage(),sessionStorage=memoryStorage(),messages=[]
runInNewContext(source+'\n('+verify.toString()+')()',{assert,localStorage,sessionStorage,crypto:globalThis.crypto,toast:m=>messages.push(m),setTimeout,clearTimeout,console})
console.log('Accueil, exemples, étiquettes, corbeille, brouillons, renommage, sélection, groupe et lecture du circuit vérifiés.')

function verify(){
 // 1. Projet vide : aucune pièce, aucun fil, deux programmes minimaux.
 const blank=blankProject()
 assert.equal(blank.parts.length,0)
 assert.equal(blank.wires.length,0)
 assert.deepEqual(Object.keys(blank.files),['sketch.ino','main.py'])
 assert.ok(!blank.files['sketch.ino'].includes('LED'))
 assert.equal(validateProject(blank).parts.length,0)

 // 3. Chaque exemple se construit, se valide et garde son niveau et son langage.
 const list=exampleList()
 assert.equal(list.length,13)
 assert.equal(new Set(list.map(e=>e.id)).size,list.length)
 for(const item of list){
  const data=validateProject(item.make())
  assert.ok(data.parts.length>0,item.id)
  assert.ok(exampleLevels[item.level],item.id)
  assert.ok(/C\+\+|MicroPython/.test(item.lang),item.id)
 }
 const esp=validateProject(list[0].make())
 assert.equal(esp.parts.length,5)
 assert.equal(esp.wires.length,6)
 assert.equal(esp.files['sketch.ino'],initialCode)
 // La copie de l'exemple ne dépend pas du montage ouvert.
 parts.length=0
 assert.equal(validateProject(list[0].make()).parts.length,5)
 parts=JSON.parse(exampleCircuit).parts;wires=JSON.parse(exampleCircuit).wires

 // 10. Étiquettes nettoyées et filtres par cours, carte, langage et statut.
 assert.deepEqual(cleanTags(' Physique, Groupe B,,Physique '),['Physique','Groupe B'])
 assert.equal(cleanTags(Array.from({length:12},(_,i)=>'t'+i)).length,8)
 const kept=validateProject({...blank,tags:['Cours A'],status:'done'})
 assert.deepEqual([kept.tags,kept.status],[['Cours A'],'done'])
 assert.equal(validateProject({...blank,status:'inconnu'}).status,'')
 const save=(key,data)=>localStorage.setItem(key,JSON.stringify(data))
 save(projectPrefix+'a',{...list[0].make(),name:'Feu tricolore',tags:['Techno 4e'],status:'doing',savedAt:3})
 save(projectPrefix+'b',{...list[2].make(),tags:['Techno 4e','Groupe B'],status:'done',savedAt:2})
 save(projectPrefix+'c',{...list[6].make(),savedAt:1})
 save('ocs-prefs',{})
 const all=savedProjects()
 assert.deepEqual(all.map(p=>p.key.slice(-1)),['a','b','c'])
 assert.deepEqual(all.map(p=>p.board),['ESP32','ESP32','Arduino'])
 assert.deepEqual(all.map(p=>p.lang),['C++','MicroPython','C++'])
 assert.equal(filterProjects(all,{tag:'Techno 4e'}).length,2)
 assert.equal(filterProjects(all,{tag:'Groupe B',status:'done'}).length,1)
 assert.equal(filterProjects(all,{lang:'MicroPython'})[0].key,projectPrefix+'b')
 assert.equal(filterProjects(all,{board:'Arduino'}).length,1)
 assert.equal(filterProjects(all,{status:''}).length,1)
 assert.equal(filterProjects(all,{q:'tricolore'}).length,1)

 // Projets vides : cachés, jamais effacés. Au moindre contenu, le projet reste visible.
 const vide=blankProject(),visible=plus=>!isBlankProject({...vide,...plus})
 assert.ok(isBlankProject(vide));assert.ok(isBlankProject({...vide,name:'Sans titre',lab:{net:{}},tags:[],status:'',profiles:[],enabledLibs:['Servo'],savedAt:5}))
 assert.ok(isBlankProject(JSON.parse(JSON.stringify(validateProject(vide)))),'un projet vide relu reste vide')
 assert.ok(visible({name:'Robot'}));assert.ok(visible({files:{...vide.files,'sketch.ino':'// essai'}}));assert.ok(visible({files:{...vide.files,'notes.h':'#define A 1'}}))
 assert.ok(visible({tags:['Cours']}));assert.ok(visible({status:'todo'}));assert.ok(visible({lab:{notes:'à finir'}}));assert.ok(visible({parts:[{id:'a',type:'led'}]}));assert.ok(visible({garde:{inconnu:1}}))
 for(const bad of [null,{},{parts:[],wires:[]},{...vide,parts:'x'},{...vide,files:null}])assert.equal(isBlankProject(bad),false,'un projet abîmé reste visible')
 save(projectPrefix+'v1',vide);save(projectPrefix+'v2',vide);save('ocs-history-'+projectPrefix+'v2',[{label:'Hier',data:list[0].make()}])
 const everyone=savedProjects();assert.equal(everyone.length,5)
 assert.deepEqual(everyone.filter(emptyProject).map(p=>p.key),[projectPrefix+'v1'],'un projet vidé qui garde une version remplie reste visible')
 for(const k of [projectPrefix+'v1',projectPrefix+'v2','ocs-history-'+projectPrefix+'v2'])localStorage.removeItem(k)

 // 7. Corbeille : retrait, restauration au même emplacement, suppression définitive.
 assert.ok(trashProject(projectPrefix+'a'))
 assert.equal(localStorage.getItem(projectPrefix+'a'),null)
 assert.equal(trashItems().length,1)
 assert.equal(trashItems()[0].data.wires.length,6)
 assert.equal(restoreTrash(0),projectPrefix+'a')
 assert.equal(JSON.parse(localStorage.getItem(projectPrefix+'a')).name,'Feu tricolore')
 assert.equal(trashItems().length,0)
 trashProject(projectPrefix+'c')
 save(projectPrefix+'c',blank)
 const restored=restoreTrash(0)
 assert.notEqual(restored,projectPrefix+'c')
 assert.ok(restored.startsWith(projectPrefix))
 trashProject(projectPrefix+'b')
 const old=readStore(trashKey,[]);old[0].deletedAt-=31*864e5;persist(trashKey,old)
 assert.equal(trashItems().length,0)
 trashProject(restored)
 assert.ok(eraseTrash(0))
 assert.equal(trashItems().length,0)

 // 9. Renommage : inclusions et imports reconnus, autres mentions signalées.
 const sources={'sketch.ino':'#include "capteur.h"\n#include <capteur.h>\n// capteur.h lit la sonde\nvoid setup(){}','capteur.h':'// capteur.h\nint lire(){return 1;}','main.py':'from outils import lire\nimport outils\nprint(outils.lire())\n# outils : module local','outils.py':'def lire():\n    return 1'}
 const c=renameReferences(sources,'capteur.h','sonde.h')
 assert.ok(!('capteur.h' in c.files))
 assert.equal(c.files['sketch.ino'].split('\n')[0],'#include "sonde.h"')
 assert.deepEqual(c.updated,[{file:'sketch.ino',line:1}])
 assert.deepEqual(c.check.map(r=>r.file+':'+r.line),['sketch.ino:2','sketch.ino:3','sonde.h:1'])
 assert.equal(c.files['main.py'],sources['main.py'])
 const p=renameReferences(sources,'outils.py','aides.py')
 assert.deepEqual(p.files['main.py'].split('\n').slice(0,3),['from aides import lire','import aides','print(aides.lire())'])
 assert.deepEqual(p.updated.map(r=>r.line),[1,2,3])
 assert.deepEqual(p.check.map(r=>r.line),[4])
 const mixed=renameReferences(sources,'capteur.h','capteur.py')
 assert.equal(mixed.updated.length,0)
 assert.ok(mixed.check.some(r=>r.line===1&&r.file==='sketch.ino'))
 const alias=renameReferences({'main.py':'import outils as o\nprint(o.lire())','outils.py':''},'outils.py','aides.py')
 assert.equal(alias.files['main.py'],'import aides as o\nprint(o.lire())')

 // 6. Brouillons : gardés seulement s'ils diffèrent de la version enregistrée.
 const project=()=>JSON.parse(JSON.stringify({name:'Brouillon',parts,wires,files,activeFile}))
 globalThis.project=project
 globalThis.storageKey=projectPrefix+'brouillon'
 save(storageKey,{...project(),savedAt:1})
 keepDraft(true)
 assert.equal(pendingDrafts().length,0)
 parts.pop()
 keepDraft(true)
 assert.equal(pendingDrafts().length,1)
 assert.equal(pendingDrafts()[0].data.parts.length,4)
 assert.equal(bareProject({a:1,savedAt:5}),bareProject({a:1,savedAt:9}))
 save(storageKey,{...project(),savedAt:2})
 assert.equal(pendingDrafts().length,0)

 // 5. Après une panne, le premier enregistrement réussi retire le brouillon de secours.
 parts.pop()
 keepDraft(true)
 saveRecovered()
 assert.equal(pendingDrafts().length,1,'sans panne, le brouillon reste')
 saveFailed=true
 saveRecovered()
 assert.equal(pendingDrafts().length,0)
 assert.equal(saveFailed,false)
 parts=JSON.parse(exampleCircuit).parts

 // 11 à 16. Rectangle, inclusion ou recouvrement, Maj, déplacement et suppression en bloc.
 const items=[{item:'A',rect:[10,10,20,20]},{item:'B',rect:[15,15,60,60]},{item:'W',points:[[0,30],[100,30]]},{item:'V',points:[[5,5],[25,5],[25,25]]}]
 assert.deepEqual(boxHits([0,0,40,40],items,true),['A','V'])
 assert.deepEqual(boxHits([0,0,40,40],items,false),['A','B','W','V'])
 assert.deepEqual(boxHits([40,0,50,25],items,false),['B'])
 assert.deepEqual(boxHits([40,25,50,35],items,false),['B','W'])
 assert.equal(segmentInBox([0,0],[10,10],[4,6,5,7]),false)
 assert.equal(segmentInBox([0,0],[10,10],[4,4,5,5]),true)
 const ids=new Set(['D','R'])
 const before=JSON.stringify(wires.filter(w=>!wireEnds(w).every(id=>ids.has(id))))
 const origin=groupOrigin(ids)
 const [dx,dy]=[part('D').x-part('R').x,part('D').y-part('R').y]
 moveGroup(origin,48,-32)
 assert.deepEqual([part('D').x-part('R').x,part('D').y-part('R').y],[dx,dy])
 assert.equal(part('D').x,origin.parts.get('D')[0]+48)
 assert.equal(JSON.stringify(wires.filter(w=>!wireEnds(w).every(id=>ids.has(id)))),before)
 wires.push(['D:K','R:1',1,[[10,10]]])
 const moved=groupOrigin(ids)
 moveGroup(moved,16,16)
 assert.deepEqual(wires.at(-1)[3],[[26,26]])
 assert.ok(!wires.slice(0,-1).some(w=>moved.wires.has(w)))
 multi.add('D');multi.add('B');multiWires.add(wires[0])
 assert.equal(groupSize(),3)
 const [n,w]=deleteGroup(new Set(multi),new Set(multiWires))
 assert.equal(n,2)
 assert.ok(w>=2)
 assert.ok(!parts.some(p=>p.id==='D'||p.id==='B'))
 assert.ok(!wires.some(x=>wireEnds(x).some(id=>id==='D'||id==='B')))
 pruneGroup()
 assert.equal(groupSize(),0)

 // 7. Aligner, répartir et tourner un groupe : les connexions ne changent pas.
 parts=[{type:'led',id:'L1',x:0,y:0},{type:'led',id:'L2',x:100,y:40},{type:'led',id:'L3',x:300,y:10}]
 wires=[['L1:A','L2:C',0,[[50,50]]],['L2:A','L3:C',1,[]]]
 const g=new Set(['L1','L2','L3']),refs=JSON.stringify(wires.map(x=>x.slice(0,2)))
 assert.ok(alignGroup(g,'top')>=2)
 const tops=[...g].map(id=>partBox(part(id))[1])
 assert.ok(tops.every(v=>v===tops[0]),'alignés en haut')
 assert.equal(alignGroup(g,'top'),0,'déjà alignés')
 distributeGroup(g,'x')
 const rang=[...g].map(id=>partBox(part(id))).sort((a,b)=>a[0]-b[0])
 assert.ok(Math.abs((rang[1][0]-rang[0][2])-(rang[2][0]-rang[1][2]))<=1,'espaces égaux')
 assert.equal(distributeGroup(new Set(['L1','L2']),'x'),0,'trois pièces au moins')
 const avant=JSON.stringify(parts.map(p=>[p.x,p.y]))
 rotateGroup(g,1)
 assert.ok(parts.every(p=>p.rot===90),'quart de tour')
 rotateGroup(g,-1)
 assert.ok(parts.every(p=>(p.rot||0)===0))
 assert.ok(parts.every((p,i)=>JSON.parse(avant)[i].every((v,k)=>Math.abs(v-[p.x,p.y][k])<=1)),'retour au départ')
 assert.equal(JSON.stringify(wires.map(x=>x.slice(0,2))),refs,'connexions intactes')

 // 8. Lecture du circuit : plaque, rails coupés, valeurs communes, référence, jonction, longueurs.
 parts=[{type:'full',id:'bb',x:0,y:0},{type:'led',id:'L1',x:500,y:500,color:'#ff0000'},{type:'res',id:'R1',x:700,y:500,value:220}]
 wires=[]
 assert.equal(continuity('bb:a1','bb:e1').same,true,'même rangée')
 assert.equal(continuity('bb:a1','bb:f1').same,false,'de part et d\'autre de la rainure')
 assert.equal(peersOf('bb:a1').length,5)
 assert.equal(continuity('bb:+0','bb:+49').same,true,'rail continu')
 part('bb').splitRails=true
 assert.equal(continuity('bb:+0','bb:+49').same,false,'rail coupé')
 assert.equal(continuity('bb:+0','bb:+24').same,true)
 for(const [a,b] of railJumpers(part('bb')))wires.push([a,b,0,[],''])
 assert.equal(continuity('bb:+0','bb:+49').same,true,'cavaliers posés')
 assert.equal(applyCommon(new Set(['R1','L1']),{value:1000,color:'#00ff00'}),2)
 assert.equal(part('R1').value,1000)
 assert.equal(applyCommon(new Set(['R1','L1']),{value:1000,color:'#00ff00'}),0)
 wires=[['L1:K','R1:1',1,[],'']]
 const reference=keepReference()
 assert.equal(lab.reference,undefined,'le schéma ne doit pas écraser la référence de l\'ADC')
 assert.deepEqual(lab.schemaRef,reference)
 assert.ok(reference.includes('L1:K ↔ R1:1'))
 wires=[]
 assert.deepEqual(compareToReference(reference),{missing:['L1:K ↔ R1:1'],extra:[]})
 parts.push({type:'res',id:'R2',x:600,y:300,value:220},{type:'res',id:'R3',x:600,y:700,value:220})
 wires=[['L1:A','R1:2',0,[],''],['R2:1','R3:1',1,[],'']]
 assert.equal(continuity('L1:A','R2:1').same,false,'croisement sans contact')
 const jonction=addJunction(0,1,[600,500])
 assert.equal(continuity('L1:A','R2:1').same,true,'jonction')
 assert.equal(wires.length,4)
 assert.ok(removeJunction(jonction))
 assert.equal(continuity('L1:A','R2:1').same,false,'jonction retirée')
 assert.equal(wires.length,2)
 assert.deepEqual(crossings([[0,0],[10,10]],[[0,10],[10,0]]),[[5,5]])
 assert.ok(wireLength(wires[0])>=10)
}
