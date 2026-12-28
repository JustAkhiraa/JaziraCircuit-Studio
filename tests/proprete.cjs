// Exécuter avec node tests/proprete.cjs. Empêche le code de s'emmêler à nouveau : code mort, fonctions réécrites, copies, fonctions géantes.
const { readFileSync,readdirSync,existsSync }=require('node:fs')
const { join }=require('node:path')
const { spawnSync }=require('node:child_process')
const assert=require('node:assert/strict')
// L'analyse se sert du lecteur JavaScript livré avec Node. Il ne s'ouvre qu'avec cette option.
if(!process.execArgv.includes('--expose-internals')){
 const r=spawnSync(process.execPath,['--expose-internals',__filename],{stdio:'inherit'})
 process.exit(r.status??1)
}
const { parse }=require('internal/deps/acorn/acorn/dist/acorn')
const { fullAncestor }=require('internal/deps/acorn/acorn-walk/dist/walk')
const racine=join(__dirname,'..'),lire=(...p)=>readFileSync(join(racine,...p),'utf8')
// Fichiers fabriqués par un script, et PyMini, qui vient d'un autre projet : on ne les range pas ici.
const generes=new Set(['pymini.js','results.js','cross-results.js','adaptations-results.js','observations.js','firmwares-locaux.js','library-index.js','references-results.js','model-versions.js','avr-names.js','module-wasm.js'])
// Fonctions longues admises, avec la raison.
const longues={avrMachine:'une puce entière, exécutée des millions de fois par seconde',crossTests:'une liste d’essais, sans calcul'}
// Une fonction seule, puis une partie qui en réunit plusieurs petites (function f(cx){…}).
const LIMITE=170,PARTIE=300
const fichiers=readdirSync(join(racine,'js')).filter(f=>f.endsWith('.js'))
const texte=Object.fromEntries(fichiers.map(f=>[f,lire('js',f)])),arbre=Object.fromEntries(fichiers.map(f=>[f,parse(texte[f],{ecmaVersion:'latest',locations:true})]))
const noms=new Map(),fautes=[]
const refus=(titre,liste)=>{if(liste.length)fautes.push(titre+' :\n  '+liste.join('\n  '))}
// Noms déclarés par un motif : a, {b}, [c], {d:e=1}.
const lus=p=>!p?[]:p.type==='Identifier'?[p.name]:p.type==='ObjectPattern'?p.properties.flatMap(q=>lus(q.value||q.argument)):p.type==='ArrayPattern'?p.elements.flatMap(lus):lus(p.left||p.argument)
for(const f of fichiers)for(const n of arbre[f].body){
 const pose=(nom,genre,noeud)=>{if(!noms.has(nom))noms.set(nom,[]);noms.get(nom).push({f,genre,noeud})}
 if(n.type==='FunctionDeclaration'||n.type==='ClassDeclaration')pose(n.id.name,'function',n)
 if(n.type==='VariableDeclaration')for(const d of n.declarations)for(const nom of lus(d.id))pose(nom,n.kind,d)
}
const emplois=new Map(),geantes=[],reecrites=[],gardes=[],copies=new Map()
for(const f of fichiers)fullAncestor(arbre[f],(n,parents)=>{
 const haut=parents.at(-2)
 if(n.type==='Identifier'){
  if(haut?.type==='MemberExpression'&&haut.property===n&&!haut.computed||haut?.type==='Property'&&haut.key===n&&!haut.shorthand)return
  if(haut?.type==='AssignmentExpression'&&haut.left===n&&haut.operator==='='){if(noms.get(n.name)?.some(d=>d.genre==='function'&&d.f!==f)&&!local(parents[1],n.name))reecrites.push(n.name+' dans '+f);return}
  if(!emplois.has(n.name))emplois.set(n.name,[]);emplois.get(n.name).push({f,a:n.start});return
 }
 if(generes.has(f))return
 if(n.type==='UnaryExpression'&&n.operator==='typeof'&&n.argument.type==='Identifier'&&haut?.type==='BinaryExpression'&&haut.right.value==='undefined'&&noms.has(n.argument.name)&&n.argument.name!=='PYMINI')gardes.push(n.argument.name+' dans '+f+':'+n.loc.start.line)
 if(/Function/.test(n.type)){
  const nom=n.id?.name||'',tout=n.loc.end.line-n.loc.start.line+1
  const lignes=tout-(n.body.type==='BlockStatement'?n.body.body.filter(b=>b.type==='FunctionDeclaration').reduce((s,b)=>s+b.loc.end.line-b.loc.start.line+1,0):0)
  if((lignes>LIMITE||tout>PARTIE)&&!longues[nom])geantes.push((nom||'(sans nom)')+', '+tout+' lignes, '+f+':'+n.loc.start.line)
  if(n.end-n.start>260){const cle=texte[f].slice(n.body.start,n.body.end).replace(/\s+/g,'');copies.set(cle,[...copies.get(cle)||[],(nom||'(sans nom)')+' '+f+':'+n.loc.start.line])}
 }
})
// Vrai si le nom est une variable de la fonction, pas celui d'un autre fichier.
function local(bloc,nom){let vu=false;fullAncestor(bloc,n=>{if(n.type==='VariableDeclarator'&&lus(n.id).includes(nom)||/Function/.test(n.type)&&n.params.some(q=>lus(q).includes(nom)))vu=true});return vu}
refus('Fonctions trop longues ('+LIMITE+' lignes au plus, '+PARTIE+' pour une partie). Les partager par rôle',geantes)
refus('Fonctions d’un autre fichier réécrites. Ajouter plutôt une étape dans hooks.js',reecrites)
refus('Vérifications inutiles : ce nom existe toujours, l’ordre des scripts le garantit',gardes)
refus('Fonctions recopiées. En garder une seule',[...copies.values()].filter(l=>l.length>1).map(l=>l.join(' = ')))
// ── Code mort : un nom que personne ne lit, ni un autre script, ni une page, ni un essai.
{
 const dehors=[...readdirSync(racine).filter(f=>f.endsWith('.html')).map(f=>lire(f)),...['tests','scripts','Natif'].filter(d=>existsSync(join(racine,d))).flatMap(d=>readdirSync(join(racine,d)).filter(f=>/\.(c?js|mjs|py)$/.test(f)).map(f=>lire(d,f)))].join('\n')
 const mots=new Set(dehors.match(/[\w$]+/g)),morts=[]
 for(const [nom,ou] of noms){
  if((emplois.get(nom)||[]).some(e=>!ou.some(d=>d.f===e.f&&e.a>=d.noeud.start&&e.a<d.noeud.end))||mots.has(nom))continue
  // Un bouton écrit dans un texte peut encore l'appeler : onclick="nom()".
  const mot=new RegExp('(?<![\\w$])'+nom.replace(/\$/g,'\\$')+'(?![\\w$])')
  if(fichiers.some(f=>{let t=texte[f];for(const d of ou)if(d.f===f)t=t.slice(0,d.noeud.start)+' '.repeat(d.noeud.end-d.noeud.start)+t.slice(d.noeud.end);return mot.test(t)}))continue
  if(ou.some(d=>generes.has(d.f)))continue
  morts.push(nom+' ('+ou[0].f+')')
 }
 refus('Noms que plus rien n’utilise. Les retirer',morts)
}
// ── Crochets (hooks.js) : chaque étape existe, quelqu'un l'annonce et quelqu'un l'écoute.
{
 const tout=fichiers.map(f=>texte[f]).join('\n'),prises=re=>new Set([...tout.matchAll(re)].map(m=>m[1]))
 const etapes=[...lire('js','hooks.js').matchAll(/^ (\w+):'/gm)].map(m=>m[1]),annonces=prises(/\b(?:run|ask)Step\('(\w+)'/g),ecoutes=prises(/\bonStep\('(\w+)'/g)
 assert(etapes.length>5,'liste des étapes illisible')
 refus('Étapes absentes de hooks.js',[...annonces,...ecoutes].filter(e=>!etapes.includes(e)))
 refus('Étapes que personne n’annonce ou n’écoute',etapes.filter(e=>!annonces.has(e)||!ecoutes.has(e)))
}
// ── Grandes fonctions partagées en parties : tout ce qu'une partie lit dans « cx », une autre l'y met.
{
 const groupes={'cppParse':'cpp.js','cppRun':'cpp.js','machine':'engine.js','network':'electric.js','analyserPanel':'trace-panel.js'}
 const enTete=n=>texte[n.f].slice(n.noeud.start,n.noeud.end)
 for(const nom in groupes){
  const chef=enTete(noms.get(nom)[0]),parties=[...chef.matchAll(/\b(\w+)\(cx\)/g)].map(m=>m[1])
  assert(parties.length>1,nom+' : parties introuvables')
  for(const p of parties)assert(noms.get(p),nom+' : partie '+p+' absente')
  const corps=[chef,...parties.map(p=>enTete(noms.get(p)[0]))].join('\n')
  const donne=new Set([...corps.matchAll(/(?:const cx=|Object\.assign\(cx,)\{([^}]*)\}/g)].flatMap(m=>m[1].split(',').map(x=>x.trim())))
  for(const m of corps.matchAll(/\bcx\.(\w+)=(?!=)/g))donne.add(m[1])
  const lit=new Set([...corps.matchAll(/\bcx\.(\w+)/g)].map(m=>m[1]).concat([...corps.matchAll(/const \{([^}]*)\}=cx\b/g)].flatMap(m=>m[1].split(',').map(x=>x.trim()))))
  refus(nom+' : noms lus dans cx, jamais posés',[...lit].filter(x=>x&&!donne.has(x)))
 }
}
assert.equal(fautes.length,0,'\n'+fautes.join('\n'))
console.log(fichiers.length+' scripts : aucun nom inutile, aucune fonction réécrite, recopiée ou de plus de '+LIMITE+' lignes, crochets et parties reliés.')
