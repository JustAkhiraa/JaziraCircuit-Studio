// Aperçu d'un import Wokwi (point 81) et contrôle des connexions à l'aller-retour (point 82).
// Ce fichier ne touche ni à la page ni au montage ouvert : il lit des projets et rend des relevés.
const attrNames={color:'couleur',key:'touche du clavier',bounce:'rebonds',label:'étiquette',labelColor:'couleur de l’étiquette',background:'fond',lightColor:'couleur de la lumière',brightness:'luminosité',gamma:'gamma',fps:'images par seconde',hz:'fréquence',serialInterface:'port série',psramSize:'mémoire PSRAM',flashSize:'mémoire Flash',builder:'compilateur',env:'environnement',arrow:'flèche',units:'unités',gearRatio:'rapport',size:'taille',text:'texte',horn:'palonnier',hornColor:'couleur du palonnier',colon:'deux-points',chain:'chaînage',channelNames:'noms des voies',bufferSize:'mémoire de mesure',triggerMode:'déclenchement',triggerPin:'voie de déclenchement',filename:'nom du fichier',thickness:'épaisseur',keys:'touches',display:'affichage',beta:'coefficient bêta',rl10:'résistance à 10 lux',volume:'volume',mode:'mode',tubeColor:'couleur du tube',innerDiameter:'diamètre',pixelate:'pixels carrés',animation:'animation',uid:'identifiant',initTime:'heure de départ'}
const modeNames={D4:'niveau logique sur D4','D4 D5':'niveaux logiques sur D4 et D5','D2 D3':'commande des broches',ADC:'valeur analogique','I²C':'adresse I²C',Visuel:'affichage',Boucle:'lecture d’un pont GPIO','Boucle LED':'pont GPIO et LED','Pixel 0':'premier pixel',LCD:'texte affiché',Chiffres:'chiffres affichés'}
const supportText={Signal:'Signal simulé',GPIO:'Entrées et sorties simulées','Simplifié':'Commandes courantes seulement',Structure:'Dessin et câblage, sans simulation',Interface:'Interface virtuelle, sans radio',Virtuel:'Profil virtuel',Local:'Modèle propre au studio'}
let trialCache=null
// Ce qui a été comparé à Wokwi pour ce modèle, d'après les montages d'essai du projet.
function trialOf(type){
 if(!trialCache)try{trialCache=typeof crossTests==='function'?crossTests():{}}catch{trialCache={}}
 const c=trialCache[type];return c?(modeNames[c.mode]||c.mode.toLowerCase())+' : '+c.result:''
}
function importReport(diagram,sources={}){
 const report=newReport(),data=fromDiagram(diagram,sources,{report}),byId=new Map(data.parts.map(p=>[p.id,p]))
 const pieces=report.parts.map(r=>{
  const p=byId.get(r.name),support=r.known?fixtureSupport(r.type):'',own=r.known&&typeof chipType9==='function'&&chipType9(r.ref)
  const level=!r.known?'unknown':['Signal','GPIO'].includes(support)&&!p?.sizeMissing?'full':'partial'
  return {...r,level,label:r.known?catalog[r.type]?.name||r.type:r.ref.replace(/^(wokwi|board|chip)-/,''),text:r.why?r.why:!r.known?'Pièce inconnue : '+(p?.ports?.length||0)+' borne'+((p?.ports?.length||0)>1?'s':'')+' gardée'+((p?.ports?.length||0)>1?'s':'')+', sans simulation':own?'Module personnalisé du studio':p?.sizeMissing?'Dimensions absentes : ouvre les options pour choisir 8 × 8':supportText[support]||support,trial:level==='partial'?trialOf(r.type):''}
 })
 const top=Object.keys(diagram).filter(k=>!['version','author','editor','parts','connections','dependencies'].includes(k))
 const serial=diagram.connections.filter(w=>Array.isArray(w)&&w.some(k=>typeof k==='string'&&k.startsWith('$serialMonitor:'))).length
 const text=Object.values(sources).join('\n'),libs=(sources['libraries.txt']||'').split('\n').map(l=>l.trim()).filter(l=>l&&!l.startsWith('#'))
 return {data,pieces,top,serial,links:report.links,renamed:report.renamed,libs,
  hidden:data.wires.filter(w=>w[8]).length,boards:data.parts.filter(isBoard).length,
  files:Object.keys(sources).filter(k=>/\.(py|ino|cpp|h)$/.test(k)),annexes:Object.keys(data.lab.annexes||{}),code:!!text.trim(),
  full:pieces.filter(p=>p.level==='full').length,partial:pieces.filter(p=>p.level==='partial').length,unknown:pieces.filter(p=>p.level==='unknown').length,
  kept:pieces.flatMap(p=>[...p.kept.map(k=>[p.id,k,p]),...p.fields.map(k=>[p.id,k,p])])}
}
// Réseaux d'un projet, sans simulation : fils, contacts internes et pièces posées sur une plaque.
const plates=['half','full','miniBB']
function netsOf(data){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent.set(a,b)}
 const holes=new Map(),ends=[]
 for(const p of data.parts)for(const pin of layoutPins(p)||[]){
  const key=p.id+':'+pin.id
  if(pin.net)join(key,p.id+'@'+pinNet(p,pin))
  if(plates.includes(p.type)){if(!p.explicitOnly)holes.set(position(p,pin.x,pin.y).join(),key)}
  else ends.push([key,p.type==='customChip'&&p.ports?p.id+':'+(pin.port||pin.id):key])
 }
 for(const p of data.parts)if(!p.explicitOnly&&socketTypes.includes(p.type))for(const pin of layoutPins(p)){
  const hole=holes.get(position(p,pin.x,pin.y).join());if(hole)join(hole,p.id+':'+pin.id)
 }
 for(const w of data.wires)join(w[0],w[1])
 const groups=new Map(),part=new Map(data.parts.map(p=>[p.id,p]))
 // Une puce inconnue se compare par le nom de ses bornes : leur ordre dépend des fils lus.
 for(const [k,name] of ends){const r=find(k);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(name)}
 // Un réseau qui ne relie que les bornes d'une même pièce (ses masses, par exemple) ne dit rien du câblage.
 const nets=[...groups.values()].filter(g=>new Set(g.map(k=>k.split(':')[0])).size>1).map(g=>g.sort())
 return {nets,find,part}
}
const polarPins={led:['A','K'],diode:['A','K'],capacitor:['1','2'],buzz:['SIG','GND'],motor:['1','2']}
// Compare deux projets qui doivent avoir le même câblage. « names » relie les pièces de l'un à celles de l'autre.
function compareWiring(a,b,names=new Map()){
 const A=netsOf(a),B=netsOf(b),to=k=>{const i=k.indexOf(':'),id=k.slice(0,i);return (names.get(id)||id)+k.slice(i)},gaps=[]
 const say=k=>{const [id,pin]=[k.slice(0,k.indexOf(':')),k.slice(k.indexOf(':')+1)],p=A.part.get(id)||B.part.get(id),q=p&&layoutPins(p)?.find(x=>x.id===pin);return id+' '+(q?.port||q?.label||q?.name||pin)}
 const sets=(list,map=k=>k)=>new Map(list.nets.flatMap(g=>{const s=g.map(map).sort();return s.map(k=>[k,s])}))
 const one=sets(A,to),two=sets(B),cut=new Set(),fresh=new Set()
 for(const [k,net] of one)for(const other of net)if(other>k&&!(two.get(k)||[]).includes(other)){const id=[...net].join();if(!cut.has(id)){cut.add(id);gaps.push({kind:'réseau',text:say(k)+' et '+say(other)+' ne sont plus reliés'})}}
 for(const [k,net] of two)for(const other of net)if(other>k&&!(one.get(k)||[]).includes(other)){const id=[...net].join();if(!fresh.has(id)){fresh.add(id);gaps.push({kind:'réseau',text:say(k)+' et '+say(other)+' se touchent maintenant'})}}
 for(const k of one.keys())if(!two.has(k)&&B.part.has(k.split(':')[0])===false)gaps.push({kind:'borne',text:say(k)+' : pièce absente'})
 let poles=0
 for(const p of a.parts){
  const pair=polarPins[p.type];if(!pair)continue
  const [x,y]=pair.map(n=>to(p.id+':'+n));if(!one.has(x)&&!one.has(y))continue
  poles++
  const rest=(m,k)=>(m.get(k)||[]).filter(o=>o.split(':')[0]!==k.split(':')[0]).join()
  if(rest(one,x)!==rest(one,y)&&rest(one,x)===rest(two,y)&&rest(one,y)===rest(two,x))gaps.push({kind:'polarité',text:say(x).split(' ')[0]+' : les deux pattes sont inversées'})
 }
 const dots=d=>d.parts.filter(p=>['junction','jonction'].includes(p.type)).length
 if(dots(a)!==dots(b))gaps.push({kind:'jonction',text:dots(a)+' jonction'+(dots(a)>1?'s':'')+' avant, '+dots(b)+' après'})
 return {ok:!gaps.length,gaps,ends:one.size,nets:A.nets.length,poles,dots:dots(a)}
}
// Projet → diagram.json → projet. L'export est refait en entier, sans s'appuyer sur le fichier d'origine.
function roundTrip(data){
 const bare={...data,lab:{...data.lab}};delete bare.lab.origin
 try{
  const clean=validateProject(bare),modules=typeof module9==='function'&&clean.parts.some(module9)
  const diagram=diagramData(clean,String(clean.activeFile).endsWith('.py'),modules)
  const back=fromDiagram(JSON.parse(JSON.stringify(diagram)),{},{report:newReport()})
  return {...compareWiring(clean,back,new Map(back.parts.filter(p=>p.rawId).map(p=>[p.rawId,p.id]))),diagram}
 }catch(e){return {ok:false,impossible:e.message,gaps:[],ends:0,nets:0,poles:0,dots:0}}
}
const tripText=r=>r.impossible?r.impossible:(r.ok?'Connexions identiques après un aller-retour':r.gaps.length+' écart'+(r.gaps.length>1?'s':'')+' après un aller-retour')+' : '+[[r.ends,'borne'],[r.poles,'polarité'],[r.dots,'jonction'],[r.nets,'réseau','réseaux']].map(([n,s,m])=>n+' '+(n>1?m||s+'s':s)).join(', ')+'.'
