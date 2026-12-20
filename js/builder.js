// Compilation par le compilateur local (points 54 et 55) : cible, versions gardées dans le projet, écarts entre deux compilations.
// Aucun accès à la page. Le service est scripts/compilateur.py ; il ne tourne que si l'utilisateur le lance.
const buildTargets={uno:'arduino:avr:uno',nano:'arduino:avr:nano',mega:'arduino:avr:mega',esp:'esp32:esp32:esp32',esp38:'esp32:esp32:esp32',s3:'esp32:esp32:esp32s3',s3cam:'esp32:esp32:esp32s3',x3:'esp32:esp32:XIAO_ESP32S3',s2:'esp32:esp32:esp32s2',s2m:'esp32:esp32:esp32s2',c3:'esp32:esp32:esp32c3',xC3:'esp32:esp32:XIAO_ESP32C3',c5:'esp32:esp32:esp32c5',c6:'esp32:esp32:esp32c6',xC6:'esp32:esp32:XIAO_ESP32C6',h2:'esp32:esp32:esp32h2',p4:'esp32:esp32:esp32p4'}
const runnableBuild=type=>type==='uno'||type==='nano'
// Ce qui part au compilateur : les sources C++ du projet, sans le Python, avec les bibliothèques choisies.
function buildRequest(sources,type,list=''){
 const target=buildTargets[type]
 if(!target)return null
 const plan=typeof libraryPlan==='function'?libraryPlan(sources,list,type):{items:[]}
 // Une bibliothèque se demande par son nom ; sa version seulement si le projet l'a fixée.
 return {cible:target,fichiers:Object.fromEntries(Object.entries(sources).filter(([n])=>/\.(ino|h|hpp|c|cpp)$/.test(n))),bibliotheques:plan.items.map(w=>w.fixed?w.name+'@'+w.version:w.name)}
}
// Fiche de compilation gardée dans lab.build : de quoi refaire le même programme.
function cleanBuild(b){
 if(!b||typeof b!=='object')return null
 const word=(v,n=60)=>typeof v==='string'&&v.length<=n&&/^[\w .:=,&()'+@-]+$/.test(v)?v:''
 const out={target:word(b.target,120),core:word(b.core),version:word(b.version,30),tool:word(b.tool,30),hash:/^[\da-f]{24}$/.test(b.hash)?b.hash:'',libs:(Array.isArray(b.libs)?b.libs:[]).slice(0,60).map(l=>({name:word(l?.name,80),version:word(l?.version,30)})).filter(l=>l.name)}
 if(!out.target||!out.core||!out.version)return null
 if(Number.isFinite(b.size)&&b.size>0)out.size=Math.min(1e8,Math.round(b.size))
 return out
}
const buildRecord=r=>cleanBuild({target:r.construction?.cible,core:r.construction?.coeur,version:r.construction?.version,tool:r.construction?.outil,hash:r.construction?.empreinte,libs:(r.construction?.bibliotheques||[]).map(l=>({name:l.nom,version:l.version})),size:r.taille?.find(s=>s.nom==='text')?.octets})
// Différences entre la compilation gardée et l'outillage présent sur cet ordinateur.
function buildDrift(old,now){
 if(!old||!now)return []
 const out=[]
 if(old.target!==now.target)out.push('Carte : '+old.target+' avant, '+now.target+' maintenant.')
 else if(old.version!==now.version)out.push('Cœur '+old.core+' : '+old.version+' avant, '+now.version+' maintenant.')
 if(old.tool!==now.tool)out.push('Arduino CLI : '+old.tool+' avant, '+now.tool+' maintenant.')
 const have=new Map(now.libs.map(l=>[l.name,l.version])),had=new Map(old.libs.map(l=>[l.name,l.version]))
 for(const [n,v] of had)if(!have.has(n))out.push('Bibliothèque '+n+' : absente cette fois.');else if(have.get(n)!==v)out.push('Bibliothèque '+n+' : '+(v||'?')+' avant, '+(have.get(n)||'?')+' maintenant.')
 for(const n of have.keys())if(!had.has(n))out.push('Bibliothèque '+n+' : nouvelle.')
 return out
}
// Commandes pour retrouver les versions d'une compilation gardée.
const buildRestore=b=>['arduino-cli core install '+b.core+'@'+b.version,...(b.libs.length?['arduino-cli lib install --no-deps '+b.libs.map(l=>'"'+l.name+(l.version?'@'+l.version:'')+'"').join(' ')]:[])]
function bytesFrom64(text){const raw=atob(text),out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out}
