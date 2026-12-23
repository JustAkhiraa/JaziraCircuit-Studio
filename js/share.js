// Partage sans clés (point 79) : repère les valeurs sensibles, les remplace par <<NOM>>, puis les redemande à l'ouverture.
// Tout se passe dans la page. La copie d'origine ne change pas.
const secretMark=/<<([A-Z][A-Z0-9_]{1,40})>>/g
const secretWord=/pass(?:word|wd|phrase|e)?$|pass(?:word|wd|phrase)|(?:^|[_-])pass|pwd|mdp|mot_?de_?passe|secret|token|jeton|api[_-]?key|(?:^|[_-])key\d*$|[a-z]Key\d*$|(?:^|[_-])cle\d*(?:$|[_-])|[a-z]Cle\d*$|clé|psk|authorization|credential|bearer|appid/i
const secretUser=/^(?:.*[_-])?(?:user(?:name)?|login|utilisateur|identifiant)$|[a-z]User(?:name)?$/i,secretSsid=/ssid|nom_?(?:du_?)?(?:wifi|reseau)|wifi_?name/i
const secretKinds={cle:'Clé ou mot de passe',reseau:'Nom de réseau',utilisateur:'Nom d’utilisateur'}
// Tous les textes du projet qui peuvent contenir une valeur : programmes, réglages, pièces.
function secretTexts(data){
 const out=Object.entries(data.files||{}).map(([name,text])=>({where:name,text}))
 for(const p of data.parts||[])if(typeof p.source==='string')out.push({where:'Programme de la carte '+p.id,text:p.source})
 for(const p of data.parts||[])for(const [path,text] of Object.entries(p.disk?.files||{}))if(typeof text==='string')out.push({where:'Fichier '+path+' de '+p.id,text})
 // Fichiers et champs gardés sans être lus : eux aussi peuvent contenir une valeur.
 for(const [name,text] of Object.entries(data.lab?.annexes||{}))out.push({where:name,text})
 const kept=[data.garde,data.lab?.garde,...(data.parts||[]).map(p=>p.garde)].filter(Boolean)
 if(kept.length)out.push({where:'Champs gardés',text:JSON.stringify(kept)})
 return out
}
function splitArgs(text,from){ // Arguments d'un appel, à partir de la parenthèse ouvrante.
 const out=[];let depth=0,part='',quote=''
 for(let i=from;i<Math.min(text.length,from+2000);i++){
  const c=text[i]
  if(quote){part+=c;if(c==='\\')part+=text[++i]??'';else if(c===quote)quote='';continue}
  if(c==='"'||c==="'"){quote=c;part+=c;continue}
  if('([{'.includes(c)&&depth++===0)continue
  if(')]}'.includes(c)&&--depth===0){out.push(part.trim());return out}
  if(c===','&&depth===1){out.push(part.trim());part='';continue}
  part+=c
 }
 return out
}
const secretLine=(text,at)=>text.slice(0,at).split('\n').length
function findSecrets(data){
 const list=[],texts=secretTexts(data),all=texts.map(t=>t.text).join('\n')
 const add=(value,label,kind,where)=>{
  value=String(value??'')
  if(!value.trim()||/^<<[A-Z0-9_]+>>$/.test(value)||value.length>8000)return
  const old=list.find(s=>s.value===value)
  if(old){if(!old.where.includes(where))old.where.push(where);if(kind==='cle')old.kind='cle';return}
  list.push({value,label,kind,where:[where]})
 }
 const literal=s=>s?.match(/^(?:F\s*\(\s*|String\s*\(\s*|b)?(["'])((?:(?!\1)[^\\\n]|\\.)*)\1\s*\)?$/)?.[2]
 // La valeur elle-même, ou celle de la variable passée à la fonction.
 const valueOf=arg=>{
  const direct=literal(arg);if(direct!=null)return direct
  const name=arg?.match(/^(?:\w+\s*=\s*)?([A-Za-z_]\w*)(?:\.c_str\(\))?$/)?.[1];if(!name)return literal(arg?.replace(/^\w+\s*=\s*/,''))
  return all.match(new RegExp('(?:\\b'+name+'\\s*(?:\\[[^\\]]*\\]\\s*)?=\\s*|#\\s*define\\s+'+name+'\\s+)(?:F\\(|String\\(|b)?(["\'])((?:(?!\\1)[^\\\\\\n]|\\\\.)*)\\1'))?.[2]
 }
 for(const {where,text} of texts){
  const at=i=>where+', ligne '+secretLine(text,i)
  let m
  const calls=/\b(?:WiFi\s*\.\s*(?:begin|softAP)|WiFiMulti\w*\s*\.\s*addAP|\w+\s*\.\s*(?:connect|addAP|setAuthorization|authenticate)|MQTTClient)\s*(?=\()/g
  while((m=calls.exec(text))){
   const args=splitArgs(text,m.index+m[0].length),call=m[0].replace(/\s/g,''),wifi=/WiFi|addAP/.test(call)||/wlan|sta|wifi|ap\./i.test(call.split('.')[0]+'.')
   if(/setAuthorization|authenticate/.test(call)){if(args.length>1)add(valueOf(args[0]),'Utilisateur du service Web','utilisateur',at(m.index));add(valueOf(args.at(-1)),'Clé du service Web','cle',at(m.index))}
   else if(/MQTTClient$/.test(call)){for(const a of args){if(/^user\s*=/.test(a))add(valueOf(a),'Utilisateur MQTT','utilisateur',at(m.index));if(/^password\s*=/.test(a))add(valueOf(a),'Clé MQTT','cle',at(m.index))}}
   else if(wifi){add(valueOf(args[0]),'Nom du réseau Wi-Fi','reseau',at(m.index));if(args[1]&&!/^\d/.test(args[1]))add(valueOf(args[1]),'Clé Wi-Fi','cle',at(m.index))}
   else if(args.length>=3&&!/^\d/.test(args[1])){add(valueOf(args[1]),'Utilisateur MQTT','utilisateur',at(m.index));add(valueOf(args[2]),'Clé MQTT','cle',at(m.index))}
  }
  // Une variable, une constante ou un en-tête dont le nom annonce une valeur sensible.
  const named=/([A-Za-zÀ-ÿ_][\wÀ-ÿ-]*)["']?\s*(?:\[[^\]\n]*\]\s*)?(?:=(?!=)|:|,|(?<=#\s*define\s+[A-Za-z_]\w*)\s)\s*(?:F\(\s*|String\(\s*|b)?(["'])((?:(?!\2)[^\\\n]|\\.)+)\2/g
  while((m=named.exec(text))){
   const [,name,,value]=m
   if(secretWord.test(name))add(value.replace(/^Bearer\s+/i,''),name,'cle',at(m.index))
   else if(secretUser.test(name))add(value,name,'utilisateur',at(m.index))
   else if(secretSsid.test(name))add(value,name,'reseau',at(m.index))
   named.lastIndex=m.index+m[0].length-1 // « "clé", "valeur" » : la valeur peut aussi annoncer la suivante.
  }
  const urls=/[?&]([\w-]+)=([^&"'\s\\]+)/g
  while((m=urls.exec(text)))if(secretWord.test(m[1])||/^(?:key|k|sig|auth)$/i.test(m[1]))add(m[2],'Clé dans une adresse ('+m[1]+')','cle',at(m.index))
  const login=/:\/\/([^/@\s"':]+):([^/@\s"']+)@/g
  while((m=login.exec(text))){add(m[1],'Utilisateur dans une adresse','utilisateur',at(m.index));add(m[2],'Clé dans une adresse','cle',at(m.index))}
  const bearer=/\b(?:Bearer|Basic|Token)\s+([\w.~+/=-]{8,})/g
  while((m=bearer.exec(text)))add(m[1],'Jeton d’accès','cle',at(m.index))
  const pem=/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g
  while((m=pem.exec(text)))add(m[0],'Clé privée','cle',at(m.index))
  // Longue suite sans espace, avec des lettres et des chiffres : probablement un jeton.
  const long=/["']([A-Za-z0-9_-]{24,200})["']/g
  while((m=long.exec(text)))if(/\d/.test(m[1])&&/[a-z]/i.test(m[1])&&!/^0x|^[01]+$/.test(m[1]))add(m[1],'Longue suite de caractères','cle',at(m.index))
 }
 for(const p of data.parts||[])if(p.type==='wifi'){add(p.demoKey,'Clé du point d’accès','cle','Point d’accès '+p.id);add(p.note,'Nom du point d’accès','reseau','Point d’accès '+p.id)}
 const net=data.lab?.net
 if(net){
  add(net.mqtt?.user,'Utilisateur MQTT','utilisateur','Écran Réseau');add(net.mqtt?.pass,'Clé MQTT','cle','Écran Réseau')
  for(const e of [...(net.events||[]),...(net.saved||[]).flatMap(s=>s.events||[])])if(e.do==='cle')add(e.value,'Clé d’un scénario réseau','cle','Scénario réseau')
 }
 for(const [space,box] of Object.entries(data.lab?.nvs||{}))for(const [k,v] of Object.entries(box||{}))if(typeof v==='string'){if(secretWord.test(k))add(v,'Preferences · '+k,'cle','Mémoire '+space);else if(secretSsid.test(k))add(v,'Preferences · '+k,'reseau','Mémoire '+space)}
 // Un nom court et parlant pour chaque valeur.
 const used=new Set()
 for(const s of list){
  const plain=s.label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'_').replace(/([a-z])([A-Z])/g,'$1_$2').replace(/^_+|_+$/g,'').toUpperCase().replace(/^(\d)/,'V$1').slice(0,32)||'VALEUR'
  let name=plain,n=2;while(used.has(name))name=plain+'_'+n++;used.add(name);s.name=name
 }
 return list
}
// Remplace partout. Une clé se cherche dans tout le texte ; un nom de réseau, seulement entre guillemets ou seul dans un champ.
function hideSecrets(text,list){
 if(typeof text!=='string'||!text)return text
 for(const s of [...list].sort((a,b)=>b.value.length-a.value.length)){
  const mark='<<'+s.name+'>>'
  if(text===s.value){text=mark;continue}
  const plain=s.value.replace(/\\(.)/g,'$1')
  for(const v of new Set([s.value,plain])){
   if(s.kind==='cle'&&v.length>=4)text=text.replaceAll(v,mark)
   else for(const [a,z] of [['"','"'],["'","'"],['« ',' »']])text=text.replaceAll(a+v+z,a+mark+z)
  }
 }
 return text
}
// Copie du projet à partager. « list » : les valeurs à cacher, toutes par défaut.
function shareCopy(data,list=findSecrets(data)){
 const out=structuredClone(data),hide=t=>hideSecrets(t,list),deep=v=>typeof v==='string'?hide(v):Array.isArray(v)?v.map(deep):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,deep(x)])):v
 out.files=Object.fromEntries(Object.entries(out.files||{}).map(([k,v])=>[k,hide(v)]))
 if(typeof out.code==='string')out.code=hide(out.code)
 for(const p of out.parts||[]){for(const k of ['source','note','demoKey'])if(typeof p[k]==='string')p[k]=hide(p[k]);if(p.disk)p.disk=deep(p.disk)}
 for(const o of [out,...(out.parts||[])])if(o.garde)o.garde=deep(o.garde)
 for(const w of out.wires||[])for(const k of [4,5])if(typeof w[k]==='string')w[k]=hide(w[k])
 if(out.lab){
  // Les destinations de la passerelle sont propres à ton réseau : elles restent chez toi.
  if(out.lab.net)delete out.lab.net.allow
  out.lab=deep(out.lab)
 }
 const need=neededValues(out)
 if(list.length)out.params=list.filter(s=>need.includes(s.name)).map(s=>({name:s.name,label:s.label,kind:s.kind}))
 return out
}
// Noms des valeurs à renseigner encore présents dans un projet.
function neededValues(data){
 const found=new Set(),text=JSON.stringify([data.files,data.code,(data.parts||[]).map(p=>[p.source,p.note,p.demoKey,p.disk?.files]),data.lab])
 for(const m of text.matchAll(secretMark))found.add(m[1])
 return [...found]
}
function fillValues(data,values){
 const out=structuredClone(data),put=(t,code)=>typeof t==='string'?t.replace(secretMark,(all,k)=>values[k]?code?String(values[k]).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\n/g,'\\n'):String(values[k]):all):t,deep=v=>typeof v==='string'?put(v):Array.isArray(v)?v.map(deep):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,deep(x)])):v
 out.files=Object.fromEntries(Object.entries(out.files||{}).map(([k,v])=>[k,put(v,true)]))
 for(const p of out.parts||[]){p.source=put(p.source,true);for(const k of ['note','demoKey'])if(p[k])p[k]=put(p[k]);if(p.disk)p.disk=deep(p.disk)}
 if(out.lab)out.lab=deep(out.lab)
 return out
}
const cleanParams=list=>(Array.isArray(list)?list:[]).filter(p=>/^[A-Z][A-Z0-9_]{1,40}$/.test(p?.name||'')).slice(0,60).map(p=>({name:p.name,label:String(p.label||'').slice(0,80),kind:Object.hasOwn(secretKinds,p.kind)?p.kind:'cle'}))
const maskValue=v=>v.length<4?'••••':v[0]+'•'.repeat(Math.min(10,v.length-2))+v.at(-1)

// ── Écrans ─────────────────────────────────────────────────────────────
function sharePanel(){
 saveFile()
 const data=project(),list=findSecrets(data)
 panel('Partager sans les clés',note('Les valeurs cochées deviennent des noms entre << et >>, dans la copie seulement. La personne qui ouvre la copie saisit les siennes.')+
  (list.length?list.map((s,i)=>'<section class="netCard">'+check('shPick'+i,'Cacher · '+secretKinds[s.kind],true)+'<div><p><code id="shVal'+i+'">'+esc(s.kind==='reseau'?s.value:maskValue(s.value))+'</code> devient <code>&lt;&lt;'+esc(s.name)+'&gt;&gt;</code></p><p>'+esc(s.where.slice(0,4).join(' · ')+(s.where.length>4?' et '+(s.where.length-4)+' autres':''))+'</p></div></section>').join('')+action('shSee','Montrer les valeurs','eye')
   :note('Aucune valeur sensible trouvée. Relis quand même ton programme : une clé peut porter un nom inattendu.'))+
  '<div class="pair">'+action('shSave','Télécharger la copie','download','primary')+action('shText','Voir le programme de la copie','code')+'</div><div id="shOut"></div>'+
  note('Relis la copie avant de l’envoyer. Le studio cherche les noms courants (password, clé, token…), les appels Wi-Fi et MQTT, les adresses Web et les longues suites. Il peut manquer une valeur.'),true)
 const chosen=()=>list.filter((s,i)=>$('shPick'+i).checked)
 if($('shSee'))$('shSee').onclick=()=>list.forEach((s,i)=>$('shVal'+i).textContent=s.value.length>60?s.value.slice(0,60)+'…':s.value)
 $('shText').onclick=()=>{const copy=shareCopy(data,chosen());$('shOut').innerHTML=Object.entries(copy.files).filter(([k])=>k===activeFile||/<</.test(copy.files[k])).map(([k,v])=>'<h3>'+esc(k)+'</h3><pre>'+esc(v)+'</pre>').join('')}
 $('shSave').onclick=()=>{
  const copy=shareCopy(data,chosen())
  download(new Blob([JSON.stringify(exportable(copy),null,1)],{type:'application/json'}),'json',(val('title').trim()||'montage')+'-a-partager')
  const n=chosen().length;notice(n?n+' valeur'+(n>1?'s':'')+' remplacée'+(n>1?'s':'')+' dans la copie. Ton projet n’a pas changé.':'Copie téléchargée sans remplacement.')
 }
}
// Champs à remplir, à l'ouverture d'une copie ou plus tard.
function valueFields(names,params){
 return names.map(n=>{const p=params.find(p=>p.name===n)||{label:n,kind:'cle'};return input('fv'+n,p.label+' ('+n+')','',p.kind==='cle'?'password':'text','maxlength="4000" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"')}).join('')
}
const readValues=names=>Object.fromEntries(names.map(n=>[n,$('fv'+n)?.value||'']).filter(([,v])=>v))
function valuesPanel(){
 saveFile()
 const data=project(),names=neededValues(data)
 if(!names.length){panel('Valeurs à renseigner',note('Ce projet n’attend aucune valeur.'));return}
 panel('Valeurs à renseigner',note('Ce projet a été partagé sans ses clés. Écris les tiennes. Elles restent dans ce navigateur, avec le projet.')+valueFields(names,lab.params||[])+action('fvSave','Enregistrer ces valeurs','save','primary'))
 $('fvSave').onclick=()=>{
  const values=readValues(names);if(!Object.keys(values).length)return notice('Écris au moins une valeur.')
  remember();halt()
  const next=fillValues(data,values);files=next.files;code.value=files[activeFile]
  next.parts.forEach(p=>{const q=part(p.id);if(q)for(const k of ['source','note','demoKey'])if(p[k]!==undefined)q[k]=p[k]})
  if(next.lab)Object.assign(lab,next.lab)
  if(!neededValues({files,parts,lab}).length)delete lab.params
  syntax();changed();closePanel();toast('Valeurs enregistrées.')
 }
}
register('Projet','Partager sans les clés',()=>sharePanel(),'download','exporter secret mot de passe Wi-Fi token copie json')
register('Projet','Valeurs à renseigner',()=>valuesPanel(),'pen','clé mot de passe copie reçue paramètres')
