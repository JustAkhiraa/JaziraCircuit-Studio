// Exercices (points 91 à 94) : points de contrôle, indices selon l'erreur, progression, multimètre.
// Ce fichier ne touche pas à la page : tout se teste sans navigateur. L'écran est dans exercise-panel.js, les exercices dans exercise-list.js.

// ── Désigner une borne ─────────────────────────────────────────────────
// « D:A » vise une pièce précise. « led:A » vise n'importe quelle LED, « led2:A » la deuxième, « carte:GPIO4 » la carte active.
const roleTypes={led:['led'],resistance:['res'],bouton:['button','smallButton'],potentiometre:['pot','slider'],temperature:['dht'],plaque:['half','full','miniBB'],condensateur:['capacitor'],servo:['servo'],buzzer:['buzz']}
const roleNames={carte:'la carte',led:'la LED',resistance:'la résistance',bouton:'le bouton',potentiometre:'le potentiomètre',temperature:'le capteur DHT22',plaque:'la plaque d’essai',condensateur:'le condensateur',servo:'le servo',buzzer:'le buzzer'}
function roleParts(role){
 const exact=part(role)
 if(exact)return [exact]
 const [,name,rank]=String(role).match(/^([a-zA-Z]+?)(\d*)$/)||[]
 if(!name)return []
 const list=name==='carte'?[controller()].filter(Boolean):parts.filter(p=>Object.hasOwn(roleTypes,name)?roleTypes[name].includes(p.type):p.type===role||p.type===name)
 return rank&&!parts.some(p=>p.type===role)?list.slice(+rank-1,+rank):list
}
function refKeys(ref){
 const [role,pin]=String(ref).split(':')
 return roleParts(role).flatMap(p=>(layoutPins(p)||[]).filter(k=>pin==='*'||k.id===pin||k.label===pin||k.name===pin||/^GPIO\d+$/.test(pin)&&k.num===+pin.slice(4)).map(k=>p.id+':'+k.id))
}
// Nom court d'une borne demandée : « GPIO 4 de la carte », « A de la LED ».
function refText(ref){
 const [role,pin]=String(ref).split(':'),p=part(role),name=p?tag(p):roleNames[String(role).replace(/\d+$/,'')]||role
 const shown=pin==='*'?'une borne':/^GPIO\d+$/.test(pin)?'GPIO '+pin.slice(4):p&&layoutPins(p).find(k=>k.id===pin)?.label||pin
 return shown+(p?' de '+name:name.startsWith('la ')?' de '+name:name.startsWith('le ')?' du '+name.slice(3):' de '+name)
}

// ── Ce que fait le programme ───────────────────────────────────────────
// Broches écrites et lues, d'après le texte. « sure » est faux dès qu'un numéro ne se lit pas : dans ce cas, on ne conclut rien.
// Numéro d'une broche : écrit tel quel, ou donné par #define, une constante ou une variable.
function pinValue(name,src){
 if(/^\d+$/.test(name))return +name
 if(!/^[A-Za-z_]\w*$/.test(name))return NaN
 const m=src.match(new RegExp('#define\\s+'+name+'\\s+(\\d+)\\b'))||src.match(new RegExp('\\b'+name+'\\s*=\\s*(?:Pin\\(\\s*)?(\\d+)\\b'))
 return m?+m[1]:NaN
}
function programPins(source=files[activeFile]||'',python=isPy()){
 const out=new Set(),input=new Set();let sure=true
 const clean=source.replace(python?/#.*$/gm:/\/\/.*$|\/\*[\s\S]*?\*\//gm,'')
 const note=(set,name)=>{const n=name==='LED_BUILTIN'?null:pinValue(name,clean);if(n===null)return;if(Number.isInteger(n))set.add(n);else sure=false}
 if(python){
  for(const m of clean.matchAll(/\bPin\s*\(\s*(\w+)\s*,\s*(?:mode\s*=\s*)?Pin\.(OUT|IN)/g))note(m[2]==='OUT'?out:input,m[1])
  for(const m of clean.matchAll(/\b(?:PWM|NeoPixel)\s*\(\s*Pin\s*\(\s*(\w+)/g))note(out,m[1])
  for(const m of clean.matchAll(/\bADC\s*\(\s*(?:Pin\s*\(\s*)?(\w+)/g))note(input,m[1])
 }else{
  for(const m of clean.matchAll(/\bpinMode\s*\(\s*([\w[\]]+)\s*,\s*(\w+)/g))note(m[2]==='OUTPUT'?out:input,m[1])
  for(const m of clean.matchAll(/\b(?:analogWrite|ledcAttach\w*|digitalWrite)\s*\(\s*([\w[\]]+)/g))note(out,m[1])
  for(const m of clean.matchAll(/\b(?:analogRead|digitalRead)\s*\(\s*([\w[\]]+)/g)){const a=m[1].match(/^A(\d)$/);if(!a)note(input,m[1])}
 }
 return {out,input,sure}
}

// ── Reconnaître une erreur réelle (point 92) ───────────────────────────
const supplyLabels=['3V3','5V','VIN','VBUS'],groundLabels=['GND','AGND']
// Suit les fils et traverse les résistances, comme on le fait du doigt sur un montage.
function reachFrom(net,start){
 const seen=new Set([start]),ends=parts.filter(p=>p.type==='res').map(r=>[net.root(r.id+':1'),net.root(r.id+':2')])
 let crossed=false
 for(const k of seen)for(const [a,b] of ends)if(a!==b&&(a===k||b===k)){crossed=true;seen.add(a===k?b:a)}
 return {nets:seen,resistor:crossed}
}
function circuitMap(net){
 const grounds=new Set(),supplies=new Set(),gpio=new Map()
 for(const p of parts.filter(isBoard))for(const pin of pins[p.type]){
  const r=net.root(p.id+':'+pin.id)
  if(groundLabels.includes(pin.label))grounds.add(r)
  else if(supplyLabels.includes(pin.label))supplies.add(r)
  else if(pin.num!=null&&p===controller())gpio.set(r,[...gpio.get(r)||[],pin])
 }
 for(const p of parts){if(p.type==='supply')supplies.add(net.root(p.id+':VCC'));if(p.type==='ground')grounds.add(net.root(p.id+':GND'))}
 return {grounds,supplies,gpio}
}
const touches=(set,map)=>[...set].find(k=>map.has(k))
const alone=(net,ref)=>!wires.some(w=>w.slice(0,2).some(k=>k!==ref&&net.root(k)===net.root(ref)))&&!parts.some(p=>p.id!==ref.split(':')[0]&&!breadboardTypes.includes(p.type)&&layoutPins(p)?.some(k=>net.root(p.id+':'+k.id)===net.root(ref)))
// Chaque erreur a trois indices : où regarder, ce qui ne va pas, quoi faire. On ne donne le suivant que si la personne le demande.
function findErrors(net=network(new Set()),failure=null){
 const list=[],add=(code,p,levels,more={})=>list.push({code,id:p?.id||'',levels,...more})
 const board=controller(),{grounds,supplies,gpio}=circuitMap(net),{out,input,sure}=programPins()
 try{net.lights()}catch(err){
  add('court',part(err.short),['Un chemin relie directement le plus à la masse. Suis les fils rouges et noirs un par un.','Court-circuit près de '+(part(err.short)?tag(part(err.short)):'la carte')+' : deux niveaux différents se touchent.','Retire le dernier fil posé, puis relance. Le « + » et GND ne doivent jamais se toucher.'])
  return list
 }
 if(failure)add('programme',null,['Le programme ne démarre pas. Regarde la ligne soulignée dans l’éditeur.',failure.line?'Ligne '+failure.line+' : '+failure.message:failure.message,'Corrige cette ligne, ou recharge le programme de l’étape.'],{line:failure.line})
 for(const p of parts.filter(p=>p.type==='led')){
  const A=p.id+':A',K=p.id+':K',a=reachFrom(net,net.root(A)),k=reachFrom(net,net.root(K)),name=tag(p)
  const aGround=touches(a.nets,grounds),kGround=touches(k.nets,grounds),aPlus=touches(a.nets,supplies),kPlus=touches(k.nets,supplies),aPin=touches(a.nets,gpio),kPin=touches(k.nets,gpio)
  if(net.root(A)===net.root(K)){add('pattes',p,['Les deux pattes de '+name+' sont-elles vraiment séparées ?','Les pattes A et K de '+name+' sont dans la même rangée : le courant passe à côté de la LED.','Place chaque patte dans une colonne différente de la plaque.']);continue}
  if(aGround!=null&&kGround==null&&(kPin!=null||kPlus!=null)){
   add('inversee',p,['Une LED ne laisse passer le courant que dans un sens. Compare ses deux pattes au dessin.','Sur '+name+', la patte A (+) va à GND et la patte K (−) va au signal : elle est à l’envers.','Sélectionne '+name+' et touche « ± », ou échange ses deux fils. A va vers le signal, K vers GND.']);continue}
  if(kGround==null&&kPin==null){
   const free=alone(net,K)
   add('masse',p,['Le courant doit revenir à la carte. Suis le trajet depuis la patte K de '+name+'.',free?'La patte K (−) de '+name+' n’est reliée à rien.':'La patte K (−) de '+name+' ne rejoint aucune borne GND.','Pose un fil entre la patte K de '+name+' et une borne GND de la carte.'],{ref:K});continue}
  if(aPin==null&&aPlus==null){
   const free=alone(net,A)
   add('signal',p,['D’où vient le courant de '+name+' ? Suis le trajet depuis la patte A.',free?'La patte A (+) de '+name+' n’est reliée à rien.':'La patte A (+) de '+name+' ne rejoint ni une broche de la carte, ni une alimentation.','Relie la broche du programme à la résistance, puis la résistance à la patte A de '+name+'.'],{ref:A});continue}
  if(!a.resistor&&!k.resistor){
   add('resistance',p,['Une pièce protège la LED. Est-elle sur le trajet ?','Aucune résistance n’est en série avec '+name+' : le courant n’est pas limité.','Ajoute une résistance de 220 Ω entre la broche et la patte A de '+name+'.']);continue}
  if(aPin!=null&&aPlus==null&&sure&&out.size){
   const used=[...a.nets].flatMap(n=>gpio.get(n)||[]).map(q=>q.num)
   if(!used.some(n=>out.has(n))){
    const want=[...out].join(' ou ')
    add('broche',p,['Le programme et le montage parlent-ils de la même broche ?','Le programme commande GPIO '+want+', mais '+name+' est reliée à GPIO '+used.join(', ')+'.','Déplace le fil de GPIO '+used[0]+' vers GPIO '+want+', ou change le numéro dans le programme.'],{ref:board?board.id+':'+gpio.get(aPin)[0].id:''})
   }
  }
 }
 for(const p of parts.filter(p=>roleTypes.bouton.includes(p.type))){
  const sides=[p.id+':1',p.id+':2'],name=tag(p),free=sides.map(r=>alone(net,r))
  if(net.root(sides[0])===net.root(sides[1])){add('pont',p,['Le bouton est-il encore utile ? Regarde ce qui relie ses deux côtés.','Les deux côtés de '+name+' sont déjà reliés : il paraît toujours appuyé.','Tourne '+name+' d’un quart de tour, ou déplace un de ses fils de l’autre côté.']);continue}
  if(free[0]!==free[1]){
   const count=wires.filter(w=>w.slice(0,2).some(k=>[0,1].some(i=>!free[i]&&net.root(k)===net.root(sides[i])))).length
   add('bouton',p,['Un bouton relie deux côtés. Les deux sont-ils branchés ?',count>1?'Les fils de '+name+' arrivent du même côté : appuyer ne change rien.':'Un seul côté de '+name+' est branché.','Branche un côté de '+name+' à la broche, et l’autre côté à GND.'],{ref:free[0]?sides[0]:sides[1]});continue}
  if(free[0])continue
  const near=new Set(sides.flatMap(r=>[...reachFrom(net,net.root(r)).nets])),used=[...near].flatMap(n=>gpio.get(n)||[]).map(q=>q.num)
  if(used.length&&sure&&input.size&&!used.some(n=>input.has(n)))add('brocheBouton',p,['Quelle broche le programme lit-il pour le bouton ?','Le programme lit GPIO '+[...input].join(' ou ')+', mais '+name+' est relié à GPIO '+used.join(', ')+'.','Déplace le fil de '+name+' vers GPIO '+[...input][0]+', ou change le numéro dans le programme.'])
  else if(used.length&&!touches(near,grounds)&&!touches(near,supplies))add('masseBouton',p,['Quand on appuie, vers quoi la broche est-elle tirée ?','Aucun côté de '+name+' ne rejoint GND : appuyer ne change pas la tension.','Relie le côté libre de '+name+' à une borne GND.'])
 }
 for(const p of parts)if(!isBoard(p)&&!['supply','ground'].includes(p.type)&&board){
  const list=layoutPins(p)||[],gnd=list.find(k=>['GND','VSS'].includes(k.id)),vcc=list.find(k=>['VCC','VDD','3V3'].includes(k.id))
  if(gnd&&![...reachFrom(net,net.root(p.id+':'+gnd.id)).nets].some(n=>grounds.has(n)))add('masse',p,['Un module a besoin de la même masse que la carte. L’as-tu reliée ?','La borne '+gnd.id+' de '+tag(p)+' ne rejoint aucune borne GND de la carte.','Pose un fil entre '+gnd.id+' de '+tag(p)+' et GND de la carte.'],{ref:p.id+':'+gnd.id})
  if(vcc&&![...reachFrom(net,net.root(p.id+':'+vcc.id)).nets].some(n=>supplies.has(n)||gpio.has(n)))add('alimentation',p,['Le module est-il alimenté ?','La borne '+vcc.id+' de '+tag(p)+' ne reçoit aucune tension.','Relie '+vcc.id+' de '+tag(p)+' à 3V3 ou 5V, selon sa fiche.'],{ref:p.id+':'+vcc.id})
 }
 return list
}

// ── Multimètre ─────────────────────────────────────────────────────────
// Ohmmètre, hors tension : 0,2 V entre les pointes, trop peu pour allumer une LED. Rend des ohms, ou Infinity.
function ohmsBetween(a,b){
 const net=network(new Set()),ra=net.root(a),rb=net.root(b)
 if(ra===rb)return 0
 const extra=wires.map((w,i)=>({id:'w'+i,a:net.root(w[0]),b:net.root(w[1]),r:contactOhm(w,lab)})).filter(e=>e.r>0)
 const flow=calculateCircuit(new Map([[ra,.2],[rb,0]]),net.root,1e9,{},{extra,skip:new Set(parts.filter(p=>p.type==='capacitor').map(p=>p.id))}).total
 return flow>1e-10?.2/flow:Infinity
}
// Au-delà d'un mégohm, le testeur ne sonne pas : le chemin est coupé.
const ohmsText=r=>r>1e6?'coupé':r<1?'0 Ω':r>=1000?(r/1000).toLocaleString('fr-FR',{maximumFractionDigits:1})+' kΩ':Math.round(r)+' Ω'
const voltsText=v=>Number.isFinite(v)?v.toFixed(2).replace('.',',')+' V':'en l’air'
function voltsBetween(a,b){
 if(!vm)return NaN
 const x=io.voltage(a),y=io.voltage(b)
 return Number.isFinite(x)&&Number.isFinite(y)?x-y:NaN
}

// ── Étapes ─────────────────────────────────────────────────────────────
const stepKinds={repare:'Réparer',piece:'Ajouter une pièce',liaison:'Relier deux bornes',separation:'Ne pas relier deux bornes',programme:'Commander une broche',tension:'Obtenir une tension',led:'Allumer ou éteindre une LED',courant:'Limiter un courant',serie:'Lire un message ou une valeur',mesure:'Mesurer puis juger',choix:'Répondre à une question',propre:'Ne laisser aucune erreur',marche:'Lancer la simulation',groupe:'Déplacer un groupe'}
const within=(v,s)=>Number.isFinite(v)&&v>=(s.min??-Infinity)-1e-9&&v<=(s.max??Infinity)+1e-9
const rangeText=(s,unit)=>s.min!=null&&s.max!=null?'entre '+String(s.min).replace('.',',')+' et '+String(s.max).replace('.',',')+unit:s.min!=null?'au moins '+String(s.min).replace('.',',')+unit:'au plus '+String(s.max).replace('.',',')+unit
// Vérifie une étape sur le montage ouvert. Rend {ok, text} : ce qui est observé, en une phrase.
function checkStep(s,memo={}){
 const net=vm?io:network(new Set()),no=text=>({ok:false,text}),yes=text=>({ok:true,text})
 if(s.do==='repare')return s.test?.()?yes('La panne est réparée.'):no('La panne est encore là.')
 if(s.when&&['tension','led','courant','serie'].includes(s.do)){
  if(!vm)return no('Lance la simulation pour vérifier.')
  if((s.when==='appui')!==pressed.size>0)return no(s.when==='appui'?'Garde le bouton appuyé pendant la mesure.':'Relâche le bouton pour cette mesure.')
 }
 if(s.do==='piece'){
  const n=roleParts(s.kind).length,want=s.n||1,name=roleNames[s.kind]||catalog[s.kind]?.name||s.kind
  return n>=want?yes('Pièce posée.'):no(want>1?n+' sur '+want+'.':'Il manque '+name+'.')
 }
 if(s.do==='liaison'||s.do==='separation'){
  const a=refKeys(s.a),b=refKeys(s.b)
  if(!a.length||!b.length)return no('Il manque '+(roleNames[(a.length?s.b:s.a).split(':')[0].replace(/\d+$/,'')]||'une pièce')+' sur le montage.')
  const goals=new Set(b.map(k=>net.root(k))),bad=k=>wires.some(w=>contactOhm(w,lab)>1000&&w.slice(0,2).includes(k))
  const linked=a.some(k=>{const r=net.root(k);if(goals.has(r))return s.via!=='resistance';if(s.via!=='resistance')return false;return parts.filter(p=>p.type==='res').some(p=>{const e=[net.root(p.id+':1'),net.root(p.id+':2')];return e[0]===r&&goals.has(e[1])||e[1]===r&&goals.has(e[0])})})
  if(s.do==='separation')return linked?no(refText(s.a)+' et '+refText(s.b)+' se touchent.'):yes('Les deux bornes sont séparées.')
  if(linked)return yes('Liaison trouvée.')
  if(s.via==='resistance'&&a.some(k=>goals.has(net.root(k))))return no('Les deux bornes se touchent sans passer par la résistance.')
  return no([...a,...b].some(bad)?'Un fil est posé, mais son contact est mauvais.':'Pas encore de liaison entre '+refText(s.a)+' et '+refText(s.b)+(s.via==='resistance'?', à travers une résistance.':'.'))
 }
 if(s.do==='programme'){
  const {out,input}=programPins(),set=s.sens==='entree'?input:out
  return set.has(s.pin)?yes('Le programme '+(s.sens==='entree'?'lit':'commande')+' GPIO '+s.pin+'.'):no(set.size?'Le programme '+(s.sens==='entree'?'lit':'commande')+' GPIO '+[...set].join(', ')+', pas GPIO '+s.pin+'.':'Le programme ne '+(s.sens==='entree'?'lit':'commande')+' encore aucune broche.')
 }
 if(s.do==='marche')return vm?yes('La simulation tourne.'):no('La simulation est arrêtée.')
 if(s.do==='propre'){
  const list=findErrors(vm?network(new Set()):net)
  return list.length?no('Il reste '+list.length+' erreur'+(list.length>1?'s':'')+' dans le montage.'):yes('Aucune erreur trouvée.')
 }
 if(s.do==='groupe')return (memo.moved||0)>=(s.n||2)?yes(memo.moved+' pièces déplacées ensemble.'):no('Entoure au moins '+(s.n||2)+' pièces, puis déplace-les ensemble.')
 if(s.do==='mesure')return memo.judged==='juste'?yes('Mesure faite et bien jugée.'):no(memo.reading==null?'Place les deux pointes du multimètre.':'Compare ta mesure à la référence.')
 if(s.do==='choix')return memo.answer===s.answer?yes('Bonne réponse.'):no(memo.answer==null?'Choisis une réponse.':'Ce n’est pas ça. Relis tes mesures.')
 if(!vm)return no('Lance la simulation pour vérifier.')
 if(s.do==='tension'){
  const keys=refKeys(s.at),v=keys.map(k=>net.voltage(k)).find(Number.isFinite)
  return within(v,s)?yes(voltsText(v)+' sur '+refText(s.at)+'.'):no(voltsText(v)+' sur '+refText(s.at)+', attendu '+rangeText(s,' V')+'.')
 }
 if(s.do==='led'){
  const list=roleParts(s.who||'led'),lit=net.lights(),on=list.filter(p=>lit[p.id]>.05)
  return s.on===false?(on.length?no(tag(on[0])+' est encore allumée.'):list.length?yes('La LED est éteinte.'):no('Il manque la LED.')):on.length?yes(tag(on[0])+' est allumée.'):no(list.length?tag(list[0])+' est éteinte.':'Il manque la LED.')
 }
 if(s.do==='courant'){
  const p=roleParts(s.who||'led')[0],i=p&&net.lights()&&net.currents[p.id]
  return Number.isFinite(i)&&within(i*1000,s)?yes((i*1000).toFixed(1).replace('.',',')+' mA dans '+tag(p)+'.'):no(p?(Number.isFinite(i)?(i*1000).toFixed(1).replace('.',',')+' mA dans '+tag(p):'Courant non limité dans '+tag(p))+', attendu '+rangeText(s,' mA')+'.':'Il manque la pièce à mesurer.')
 }
 if(s.do==='serie'){
  const lines=vm.log.map(l=>l.text).join('').split('\n').map(t=>t.trim()).filter(Boolean),last=lines.at(-1)||''
  if(s.find)return lines.some(l=>l.includes(s.find))?yes('Message reçu : « '+s.find+' ».'):no('Le moniteur série n’a pas encore affiché « '+s.find+' ».')
  const n=Number((last.match(/-?\d+(?:[.,]\d+)?/g)||[]).at(-1)?.replace(',','.'))
  return within(n,s)?yes('Valeur lue : '+n+'.'):no(Number.isFinite(n)?'Valeur lue : '+n+', attendue '+rangeText(s,'')+'.':'Aucune valeur dans le moniteur série.')
 }
 return no('Étape inconnue.')
}

// ── Progression (point 93) ─────────────────────────────────────────────
// Rangée avec le projet dans lab.exo : elle revient avec lui, même après fermeture de la page.
const newExo=(id,more={})=>({id,step:0,marks:[],...more})
const exoOf=l=>l?.exo?.id==='perso'?(l.steps?.length?{id:'perso',name:l.task||'Exercice',about:'',steps:l.steps}:null):l?.exo?exerciseOf(l.exo.id,l.exo.fault):null
const currentExo=()=>exoOf(lab)
const exoMark=()=>{const e=lab.exo;return e.marks[e.step]??={ms:0,tries:0,hints:0,errors:[]}}
// Avance si l'étape en cours est réussie. Rend l'étape validée, ou null.
function advanceExo(){
 const ex=currentExo(),e=lab.exo
 if(!ex||e.step>=ex.steps.length)return null
 const mark=exoMark(),r=checkStep(ex.steps[e.step],mark)
 if(!r.ok)return null
 mark.ok=true;e.step++
 return {step:ex.steps[e.step-1],index:e.step-1,text:r.text,done:e.step>=ex.steps.length}
}
// Une étape déjà validée peut ne plus être vraie : on le signale, sans faire perdre la progression.
function brokenSteps(){
 const ex=currentExo()
 return ex?ex.steps.slice(0,lab.exo.step).map((s,i)=>[s,i]).filter(([s])=>['piece','liaison','separation','programme'].includes(s.do)&&!checkStep(s,lab.exo.marks[lab.exo.step]||{}).ok).map(([,i])=>i):[]
}
// Bilan : temps, essais, indices et erreurs rencontrées à chaque étape. Aucune donnée personnelle.
function exoReport(l=lab){
 const ex=exoOf(l)
 if(!ex)return null
 const rows=ex.steps.map((s,i)=>{const m=l.exo.marks[i]||{};return {title:s.title,ok:!!m.ok,seconds:Math.round((m.ms||0)/1000),tries:m.tries||0,hints:m.hints||0,errors:m.errors||[]}})
 const sum=k=>rows.reduce((n,r)=>n+r[k],0)
 return {name:ex.name,rows,done:l.exo.step>=ex.steps.length,step:l.exo.step,seconds:sum('seconds'),tries:sum('tries'),hints:sum('hints'),errors:rows.reduce((n,r)=>n+r.errors.length,0),undo:l.exo.undo||0,help:l.exo.help||0}
}
const errorNames={court:'court-circuit',programme:'programme refusé',pattes:'pattes dans la même rangée',inversee:'LED inversée',masse:'masse oubliée',signal:'signal non relié',resistance:'résistance oubliée',broche:'mauvaise broche',pont:'bouton court-circuité',bouton:'bouton branché d’un seul côté',brocheBouton:'mauvaise broche du bouton',masseBouton:'bouton sans masse',alimentation:'module non alimenté'}
function reportCsv(r){
 const cell=v=>{const t=String(v);return /[;"\n]/.test(t)?'"'+t.replaceAll('"','""')+'"':t}
 return [['Étape','Validée','Secondes','Vérifications ratées','Indices','Erreurs'],...r.rows.map(x=>[x.title,x.ok?'oui':'non',x.seconds,x.tries,x.hints,x.errors.map(c=>errorNames[c]||c).join(', ')]),['Total',r.done?'oui':'non',r.seconds,r.tries,r.hints,r.errors],['Annulations',r.undo],['Aides ouvertes',r.help]].map(row=>row.map(cell).join(';')).join('\n')
}

// ── Nettoyage d'un exercice reçu ───────────────────────────────────────
function cleanSteps(list){
 const word=v=>typeof v==='string'&&/^[\w-]{1,81}$/.test(v),ref=v=>typeof v==='string'&&/^[\w-]{1,81}:(?:\*|[\w+.\/-]{1,48})$/.test(v),text=(v,n)=>typeof v==='string'?v.slice(0,n):'',num=v=>Number.isFinite(v)?Math.max(-1e6,Math.min(1e6,v)):undefined
 return (Array.isArray(list)?list:[]).slice(0,40).map(s=>{
  if(!s||!Object.hasOwn(stepKinds,s.do))return null
  const out={do:s.do,title:text(s.title,80)||stepKinds[s.do],text:text(s.text,400)}
  for(const k of ['a','b','at'])if(ref(s[k]))out[k]=s[k]
  for(const k of ['kind','who'])if(word(s[k]))out[k]=s[k]
  for(const k of ['min','max','n','pin','ref','tol'])if(num(s[k])!==undefined)out[k]=num(s[k])
  if(s.do==='mesure')out.unit=s.unit==='ohms'?'ohms':'volts'
  if(s.via==='resistance')out.via='resistance'
  if(['appui','repos'].includes(s.when))out.when=s.when
  if(s.sens==='entree')out.sens='entree'
  if(s.on===false)out.on=false
  if(s.do==='serie'&&s.find)out.find=text(s.find,80)
  if(s.do==='choix'){out.options=(Array.isArray(s.options)?s.options:[]).filter(o=>typeof o==='string').slice(0,8).map(o=>o.slice(0,120));out.answer=Number.isInteger(s.answer)?s.answer:0;if(out.options.length<2)return null}
  const need={liaison:['a','b'],separation:['a','b'],tension:['at'],mesure:['a','b'],programme:['pin'],piece:['kind']}[s.do]||[]
  return need.every(k=>out[k]!==undefined)?out:null
 }).filter(Boolean)
}
function cleanExo(e){
 if(!e||typeof e!=='object'||typeof e.id!=='string'||!/^[a-z]{1,20}$/.test(e.id))return null
 const int=(v,max)=>Number.isInteger(v)?Math.max(0,Math.min(max,v)):0
 const marks=(Array.isArray(e.marks)?e.marks:[]).slice(0,40).map(m=>{
  const out={ms:Number.isFinite(m?.ms)?Math.max(0,Math.min(1e9,m.ms)):0,tries:int(m?.tries,9999),hints:int(m?.hints,9999),errors:(Array.isArray(m?.errors)?m.errors:[]).filter(c=>Object.hasOwn(errorNames,c)).slice(0,20)}
  if(m?.ok)out.ok=true
  if(Number.isFinite(m?.reading)||m?.reading==='ouvert')out.reading=m.reading
  if(m?.judged==='juste')out.judged='juste'
  if(Number.isInteger(m?.answer))out.answer=int(m.answer,20)
  if(Number.isInteger(m?.moved))out.moved=int(m.moved,250)
  return out
 })
 return {id:e.id,step:int(e.step,40),marks,...(typeof e.fault==='string'&&/^[a-zA-Z]{1,20}$/.test(e.fault)?{fault:e.fault}:{}),...(int(e.undo,9999)?{undo:int(e.undo,9999)}:{}),...(int(e.help,9999)?{help:int(e.help,9999)}:{}),...(int(e.swaps,999)?{swaps:int(e.swaps,999)}:{})}
}
const exoActive=()=>!viewOnly&&!!lab.exo&&!!currentExo()
// Pendant un diagnostic, les réglages qui trahiraient la panne restent cachés.
const exoHides=()=>exoActive()&&!!currentExo().faults&&lab.exo.step<currentExo().steps.length
