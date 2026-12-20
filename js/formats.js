// Formats successifs d'un projet (point 84). Un ancien fichier est mis à niveau ici, avec l'inventaire de ce qui a bougé.
// Le montage d'origine n'est jamais modifié : migrateProject() travaille sur une copie.
const projectFormat=6
const formatNames={
 1:'Première maquette · 15 décembre 2026',
 2:'Plusieurs fichiers · 15 décembre 2026',
 3:'Réglages et cartes ajoutées · 17 décembre 2026',
 4:'Échange Wokwi · 17 décembre 2026',
 5:'Étiquettes et sauvegarde datée · 20 décembre 2026',
 6:'Version, révisions des modèles et champs gardés · 21 décembre 2026'
}
// Avant l'échange Wokwi, une LED et un bouton ne disaient pas leur sens, et seules quatre pièces touchaient la plaque par leur position.
const oldSockets=['led','button','res','capacitor']
const oldPose=p=>p?.type==='led'&&!('anodeRight' in p)||p?.type==='button'&&!('rowContacts' in p)
function formatOf(data){
 if(Number.isInteger(data?.format)&&data.format>0)return data.format
 // Les premiers studios écrivaient toujours « code ». Un fichier sans version ni « code » a été écrit pour une version récente.
 if(typeof data?.code!=='string'||['tags','status','savedAt'].some(k=>k in data))return 5
 if('lab' in data)return (data.parts||[]).some(oldPose)?3:4
 return data.files?2:1
}
const countText=(n,one,many=one+'s')=>n+' '+(n>1?many:one)
// Rend { data, from, to, log }. Chaque ligne du journal : [action, champ d'avant, champ d'après, précision].
function migrateProject(raw){
 const data=JSON.parse(JSON.stringify(raw??{})),from=formatOf(data),log=[]
 const add=(what,before,after,info='')=>log.push({what,before,after,info})
 if(!Array.isArray(data.parts)||!Array.isArray(data.wires))return {data,from,to:from,log}
 if(from<2&&!data.files){
  data.files={'sketch.ino':data.code};data.activeFile='sketch.ino'
  add('Déplacé','code','files › sketch.ino',countText(data.code.split('\n').length,'ligne'))
 }
 if(from<3&&!data.lab){data.lab={};add('Ajouté','','lab','Réglages par défaut')}
 if(from<4){
  const turned=data.parts.filter(oldPose)
  for(const p of turned)p[p.type==='led'?'anodeRight':'rowContacts']=false
  if(turned.length)add('Précisé','sens implicite','anodeRight, rowContacts',countText(turned.length,'LED ou bouton','LED et boutons')+' : même sens qu’avant')
  // Ces pièces ne touchaient pas la plaque dans l'ancien studio : la position seule ne doit pas créer un contact aujourd'hui.
  const holes=new Set(data.parts.filter(p=>['half','full','miniBB'].includes(p.type)).flatMap(p=>pins[p.type].map(k=>position(p,k.x,k.y).join())))
  const near=data.parts.filter(p=>socketTypes.includes(p.type)&&!oldSockets.includes(p.type)&&!('explicitOnly' in p)&&(layoutPins(p)||[]).some(k=>holes.has(position(p,k.x,k.y).join())))
  for(const p of near)p.explicitOnly=true
  if(near.length)add('Précisé','contact par la position','explicitOnly',countText(near.length,'pièce')+' posée'+(near.length>1?'s':'')+' sur la plaque : contact par les fils seulement, comme avant')
 }
 if(from<5&&!('tags' in data)){data.tags=[];data.status='';add('Ajouté','','tags, status','Aucune étiquette')}
 // Type inconnu ici : la pièce reste visible comme une puce sans simulation, avec ses bornes câblées.
 const known=new Set((data.profiles||[]).map(d=>d?.type)),map=new Map(),strange=[]
 for(const p of data.parts){
  if(!p||typeof p.type!=='string'||typeof p.id!=='string'||Object.hasOwn(pins,p.type)||known.has(p.type)||!/^[\w.-]{1,100}$/.test(p.type))continue
  const names=[...new Set(data.wires.flatMap(w=>Array.isArray(w)?w.slice(0,2):[]).filter(k=>typeof k==='string'&&k.startsWith(p.id+':')).map(k=>k.slice(p.id.length+1)))].slice(0,32)
  names.forEach((name,i)=>map.set(p.id+':'+name,p.id+':P'+(i+1)))
  p.garde={...(p.garde&&typeof p.garde==='object'?p.garde:{}),'@type':p.type}
  strange.push(p.type);p.rawType=p.type;p.type='customChip';p.ports=names
 }
 if(strange.length){
  for(const w of data.wires)if(Array.isArray(w))for(const i of [0,1])w[i]=map.get(w[i])||w[i]
  add('Gardé','type',strange.length>1?'pièces inconnues':'pièce inconnue',[...new Set(strange)].join(', ')+' : câblage conservé, sans simulation')
 }
 if(from!==projectFormat&&from<projectFormat){data.format=projectFormat;add('Ajouté','','format',String(projectFormat))}
 return {data,from,to:projectFormat,log}
}
// Compare le fichier reçu au projet nettoyé : champs gardés sans être compris, valeurs corrigées ou refusées.
function auditProject(raw,clean){
 const kept=[],fixed=[],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const empty=v=>v===''||v===false||v==null||Array.isArray(v)&&!v.length||typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length
 const show=v=>{const t=typeof v==='string'?v:JSON.stringify(v)??'';return t.length>40?t.slice(0,40)+'…':t}
 const look=(before,after,known,where)=>{
  for(const [k,v] of Object.entries(before||{})){
   if(k==='garde'||empty(v))continue
   if(!known.includes(k)){if(after?.garde&&k in after.garde)kept.push({where,field:k,value:show(v)});else fixed.push({where,field:k,before:show(v),after:'refusé'})}
   else if(!same(v,after?.[k])&&!(typeof v==='object'&&!empty(after?.[k])))fixed.push({where,field:k,before:show(v),after:empty(after?.[k])?'retiré':show(after[k])})
  }
 }
 const byId=new Map(clean.parts.map(p=>[p.id,p]))
 for(const p of raw.parts||[])look(Object.fromEntries(Object.entries(p).filter(([k])=>!partRuntime.includes(k))),byId.get(p.id),partFields,p.id)
 look(raw.lab,clean.lab,labFields,'Réglages')
 look(Object.fromEntries(Object.entries(raw).filter(([k])=>!['parts','wires','files','code','savedAt','params','format','lab'].includes(k))),clean,projectFields,'Projet')
 for(const name of Object.keys(raw.files||{}))if(!(name in clean.files)&&clean.garde?.files?.[name]!=null)kept.push({where:'Fichiers',field:name,value:raw.files[name].length+' caractères'})
 return {kept,fixed}
}
// Texte de l'inventaire, pour l'aperçu et pour un fichier à garder.
function migrationText(m,audit){
 const lines=['Format '+m.from+(formatNames[m.from]?' · '+formatNames[m.from]:' · version plus récente que ce studio'),'Ouvert au format '+projectFormat,'']
 for(const e of m.log)lines.push(e.what+' · '+[e.before,e.after].filter(Boolean).join(' → ')+(e.info?' ('+e.info+')':''))
 for(const k of audit.kept)lines.push('Gardé sans être lu · '+k.where+' › '+k.field+' = '+k.value)
 for(const k of audit.fixed)lines.push((k.after==='refusé'||k.after==='retiré'?'Non repris':'Corrigé')+' · '+k.where+' › '+k.field+' : '+k.before+(['refusé','retiré'].includes(k.after)?'':' → '+k.after))
 return lines.join('\n')
}
