// Lecture seule (point 86) et liens de démonstration (point 87).
// Le montage voyage dans la partie du lien placée après « # » : le navigateur ne l'envoie à aucun serveur.
let viewOnly=null
const viewKey='ocs-vue'
const viewNames={montage:'Câblage',schema:'Schéma',code:'Code',serie:'Moniteur série',instruments:'Instruments'}
const viewTools={reseau:'Réseau Wi-Fi et services',analyseur:'Analyseur logique',brochage:'Brochage des composants',blocs:'Blocs reliés au texte et temps par fonction',fiche:'Nomenclature et câblage',verification:'Vérifier le montage',broches:'État des broches',mesures:'Mesures et chronologie',rapport:'Rapport de diagnostic'}
// Commandes proposées en lecture seule : regarder, mesurer, essayer. Le reste demande une copie.
const viewActions=new Set([...Object.values(viewTools),'Bluetooth et téléphone virtuel','Zigbee et Thread','Écran en grand','Mémoire du badge','Fichiers de la carte','Liaisons série','Fiche de la carte','Continuité entre deux bornes','Longueur des fils','Point de repos avant le programme','Charge d’un condensateur (RC)','Pont diviseur avec une charge','Effet de l’instrument de mesure','Seuils logiques des entrées','Moteurs sous charge','Pannes pendant la simulation','Courbe attendue et tolérance','Redémarrer','Débogueur','Broches par fonction','Exporter les sources ZIP','Mes projets','Exemples de montages','Confort et accessibilité','Écran et zones sûres','Catalogue des modèles','Version et mode hors ligne','Modules et firmwares Wokwi','Galerie et mesures Wokwi','Exemples Uno et essais comparés','Ordinateur hôte et microcontrôleur (LattePanda)','Commandes sur un deuxième écran'])

// ── Texte du lien ──────────────────────────────────────────────────────
const to64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')}
const from64=text=>{try{return Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))}catch{throw Error('Lien abîmé ou incomplet.')}}
// Décompression « deflate » (RFC 1951). La sortie est plafonnée : un lien piégé ne peut pas remplir la mémoire.
function inflateRaw(bytes,limit=3000000){
 let at=0,hold=0,held=0,out=new Uint8Array(Math.min(limit,Math.max(4096,bytes.length*6))),n=0
 const fail=()=>{throw Error('Lien abîmé ou incomplet.')}
 const bits=k=>{while(held<k){if(at>=bytes.length)fail();hold|=bytes[at++]<<held;held+=8}const v=hold&(1<<k)-1;hold>>>=k;held-=k;return v}
 const put=v=>{if(n>=limit)throw Error('Ce projet est trop volumineux pour un lien.');if(n===out.length){const more=new Uint8Array(Math.min(limit,out.length*2));more.set(out);out=more}out[n++]=v}
 const table=lengths=>{const count=new Uint16Array(16),offs=new Uint16Array(17),symbol=[];for(const l of lengths)count[l]++;count[0]=0;for(let i=1;i<16;i++)offs[i+1]=offs[i]+count[i];lengths.forEach((l,s)=>{if(l)symbol[offs[l]++]=s});return {count,symbol}}
 const read=({count,symbol})=>{let code=0,first=0,index=0;for(let len=1;len<16;len++){code|=bits(1);const c=count[len];if(code-c<first)return symbol[index+code-first];index+=c;first=(first+c)<<1;code<<=1}return fail()}
 const lens=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],lenBits=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0]
 const dists=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],distBits=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13]
 let last=false
 while(!last){
  last=!!bits(1);const type=bits(2)
  if(type===0){
   hold=held=0
   if(at+4>bytes.length)fail()
   const size=bytes[at]|bytes[at+1]<<8;if((size^0xffff)!==(bytes[at+2]|bytes[at+3]<<8))fail()
   at+=4;if(at+size>bytes.length)fail()
   for(let i=0;i<size;i++)put(bytes[at++])
   continue
  }
  let codes,far
  if(type===1){codes=table([...Array(144).fill(8),...Array(112).fill(9),...Array(24).fill(7),...Array(8).fill(8)]);far=table(Array(30).fill(5))}
  else if(type===2){
   const nl=bits(5)+257,nd=bits(5)+1,nc=bits(4)+4,order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],small=Array(19).fill(0)
   for(let i=0;i<nc;i++)small[order[i]]=bits(3)
   const codeLengths=table(small),all=[]
   while(all.length<nl+nd){
    const s=read(codeLengths)
    if(s<16)all.push(s)
    else{const v=s===16?all.at(-1):0,times=s===16?3+bits(2):s===17?3+bits(3):11+bits(7);if(v===undefined)fail();for(let i=0;i<times;i++)all.push(v)}
   }
   if(all.length!==nl+nd)fail()
   codes=table(all.slice(0,nl));far=table(all.slice(nl))
  }else fail()
  for(;;){
   const s=read(codes)
   if(s===256)break
   if(s===undefined||s>285)fail()
   if(s<256){put(s);continue}
   const length=lens[s-257]+bits(lenBits[s-257]),d=read(far)
   if(d===undefined||d>29)fail()
   const back=dists[d]+bits(distBits[d]);if(back>n)fail()
   for(let i=0;i<length;i++)put(out[n-back])
  }
 }
 return out.subarray(0,n)
}
async function packSnapshot(data){
 const bytes=new TextEncoder().encode(JSON.stringify(data))
 try{
  const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return 'z'+to64(new Uint8Array(await new Response(stream).arrayBuffer()))
 }catch{return 'j'+to64(bytes)} // Navigateur ancien : le lien est plus long, il marche quand même.
}
function unpackSnapshot(text){
 const bytes=from64(String(text).slice(1)),raw=text[0]==='z'?inflateRaw(bytes):text[0]==='j'?bytes:null
 if(!raw)throw Error('Lien d’un format inconnu. Demande un nouveau lien.')
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{throw Error('Lien abîmé ou incomplet.')}
}
// Copie à montrer : sans clés, sans doublons, et sans les valeurs que le studio remet seul.
function snapshotOf(data,{light=true,list=findSecrets(data)}={}){
 const out=exportable(shareCopy(data,list)),none=v=>v===''||v===false||v==null||Array.isArray(v)&&!v.length
 for(const k of ['code','savedAt','tags','status','enabledLibs'])delete out[k]
 if(light&&out.lab){delete out.lab.origin;delete out.lab.annexes}
 for(const p of out.parts)for(const k of Object.keys(p))if(partRuntime.includes(k)||none(p[k])&&!['anodeRight','rowContacts'].includes(k))delete p[k]
 out.wires=out.wires.map(w=>{const x=w.slice();while(x.length>4&&none(x.at(-1)))x.pop();return x})
 for(const [name,text] of [['main.py',pyExample],['sketch.ino',initialCode]])if(name!==out.activeFile&&out.files[name]===text)delete out.files[name]
 if(!out.profiles?.length)delete out.profiles
 if(out.lab&&!Object.keys(out.lab).length)delete out.lab
 out.vue='lecture'
 return out
}
// Lien → réglages. Tout ce qui n'est pas reconnu est ignoré.
function parseView(hash){
 if(!/^#voir(?:&|$)/.test(hash))return null
 const q=new URLSearchParams(hash.slice(6)),get=k=>(q.get(k)||'').trim()
 const line=get('ligne').match(/^(\d{1,5})(?:-(\d{1,5}))?$/),at=Number(get('temps').replace(',','.'))
 return {example:/^[\w-]{1,60}$/.test(get('exemple'))?get('exemple'):'',data:get('projet'),saved:q.has('fichier-local'),
  view:Object.hasOwn(viewNames,get('vue'))?get('vue'):'',file:/^[\w-]{1,60}\.(py|ino|cpp|h)$/.test(get('fichier'))?get('fichier'):'',
  lines:line?[+line[1],Math.max(+line[1],+(line[2]||line[1]))]:null,piece:/^[\w-]{1,81}$/.test(get('piece'))?get('piece'):'',
  run:get('marche')==='1',at:Number.isFinite(at)&&at>0?Math.min(600,at)*1000:0,tool:Object.hasOwn(viewTools,get('outil'))?get('outil'):'',text:get('texte').slice(0,200)}
}
function viewLink(base,o){
 const q=new URLSearchParams()
 if(o.example)q.set('exemple',o.example);else if(o.data)q.set('projet',o.data)
 for(const [k,v] of [['vue',o.view],['fichier',o.file],['ligne',o.lines],['piece',o.piece],['outil',o.tool],['texte',o.text]])if(v)q.set(k,v)
 if(o.at)q.set('temps',String(o.at/1000));else if(o.run)q.set('marche','1')
 return base+'#voir&'+q
}
// Projet désigné par un lien, prêt à afficher. Lève une erreur lisible si le lien ne mène à rien.
function viewProject(link){
 let raw
 if(link.example){
  const item=exampleList().find(e=>e.id===link.example)
  if(!item)throw Error('Cet exemple n’existe pas dans cette version du studio.')
  raw=item.make()
 }else if(link.data)raw=unpackSnapshot(link.data)
 else if(link.saved){try{raw=JSON.parse(sessionStorage.getItem(viewKey))}catch{}if(!raw)throw Error('Instantané introuvable. Ouvre de nouveau le fichier.')}
 else throw Error('Ce lien ne contient aucun montage.')
 const data=validateProject(migrateProject(raw).data)
 // Un montage reçu ne choisit jamais les adresses que la passerelle peut joindre.
 if(data.lab.net)delete data.lab.net.allow
 return data
}
function openView(raw){
 try{sessionStorage.setItem(viewKey,JSON.stringify(raw));location.hash='#voir&fichier-local=1&n='+Date.now().toString(36)}
 catch{notice('Fichier trop volumineux pour ce navigateur. Ouvre plutôt une copie.')}
}

// ── Protection du montage ──────────────────────────────────────────────
// Les capteurs et les commandes bougent librement. Les pièces, les fils et les programmes reviennent à leur état d'origine.
// Ce que le programme écrit dans un badge ou un fichier vit aussi le temps de la visite.
const viewLive=['cards','disk','value','temperature','humidity','distance','lux','position','xAxis','yAxis','light','angle','enabled','rssi','frequency']
const viewFields=p=>partFields.filter(k=>!['garde','uid'].includes(k)&&(!viewLive.includes(k)||k==='value'&&['res','capacitor','button','led'].includes(p.type)))
const viewState=()=>JSON.stringify([parts.map(p=>viewFields(p).map(k=>p[k]??null)),wires.map(w=>w.slice(0,4)),files])
function viewStart(link){viewOnly={link,base:JSON.stringify({parts,wires,files}),key:viewState()}}
function viewGuard(){
 if(!viewOnly)return false
 saveFile()
 if(viewState()===viewOnly.key)return false
 const base=JSON.parse(viewOnly.base),live=new Map(parts.map(p=>[p.id,p]))
 parts=base.parts.map(p=>{const now=live.get(p.id);if(now)for(const k of [...viewLive,...partRuntime])if(now[k]!==undefined&&!viewFields(p).includes(k))p[k]=now[k];return p})
 wires=base.wires;files=base.files
 if(!files[activeFile])activeFile=Object.keys(files)[0]
 previous.length=next.length=0;drawing=null;selected='';clearGroup()
 code.value=files[activeFile];syntax()
 toast('Lecture seule. Choisis « Créer ma copie » pour modifier.')
 return true
}
function leaveView(){if(/^#voir/.test(location.hash))try{history.replaceState(null,'',location.pathname+location.search)}catch{}}

// ── Écran ──────────────────────────────────────────────────────────────
function installView(link){
 document.body.classList.add('viewOnly')
 code.readOnly=true;$('title').readOnly=true
 $('top').insertAdjacentHTML('afterend','<section id="viewBar" aria-label="Lecture seule">'+icon('eye')+'<p><strong>Lecture seule</strong><span>'+esc(link.text||'Lance et essaie ce montage. Rien n’est enregistré.')+'</span></p>'+action('viewCopy','Créer ma copie','layers','primary')+action('viewQuit','Mes projets','box')+'</section>')
 $('viewCopy').onclick=()=>{try{copyProject(project(),' · ma copie')}catch(err){toast(err.message)}}
 $('viewQuit').onclick=()=>{leaveView();location.reload()}
 $('saved').innerHTML=icon('eye')+'Lecture seule';$('saved').title='Rien n’est enregistré dans ce navigateur.'
 if(link.file&&files[link.file]&&link.file!==activeFile)switchFile(link.file)
 if(link.view==='schema'){mobileView('work');switchView(true)}
 if(link.view==='code')innerWidth<=1010?mobileView('edit'):document.body.classList.contains('focusCode')||focusCode()
 if(link.view==='serie'||link.view==='instruments'){if(innerWidth<=1010)mobileView('edit');openTool(link.view==='serie'?'serial':'scope')}
 if(link.lines)pointLines(link.lines)
 requestAnimationFrame(()=>{
  centerAll()
  if(link.piece&&part(link.piece)&&!schematic){selected=link.piece;render()}
  if(link.at)freezeAt(link.at);else if(link.run&&!running)$('run').click()
  if(link.tool)actions.find(a=>a.title===viewTools[link.tool])?.handler()
 })
}
// Lignes à montrer : elles restent surlignées et visibles.
function pointLines([from,to]){
 const rows=[...$('highlight').children].slice(from-1,to)
 rows.forEach(r=>r.classList.add('pointed'))
 if(rows[0])$('editor').scrollTop=Math.max(0,rows[0].offsetTop-60)
}
// Avance la simulation jusqu'à un instant précis, puis s'y arrête : tout le monde voit la même image.
function freezeAt(ms){
 try{prepareRun()}catch(e){return failure(e)}
 state('Préparation…');controls()
 const go=()=>{
  if(!vm)return
  try{const until=performance.now()+30;while(vm.now<ms&&performance.now()<until)runTo(Math.min(ms,vm.now+20),false)}catch(e){return failure(e)}
  lights(shownLights(io));updateExampleBar();clock(vm.now);updateProbes();faultMarks()
  if(vm.now<ms)frame=requestAnimationFrame(go);else{state('Arrêt à '+(ms/1000).toLocaleString('fr-FR',{maximumFractionDigits:3})+' s');controls()}
 }
 frame=requestAnimationFrame(go)
}
async function copyText(text,field){
 try{await navigator.clipboard.writeText(text);return true}
 catch{field?.focus();field?.select();try{return document.execCommand('copy')}catch{return false}}
}
function viewPanel(){
 saveFile()
 const data=project(),secrets=findSecrets(data),here=location.href.split('#')[0],web=location.protocol==='https:'
 const names=Object.keys(files),sources=[['','Ce projet'],...exampleList().map(e=>[e.id,'Exemple · '+e.name])]
 panel('Partager en lecture seule',note('La personne ouvre le montage, le simule et regarde le programme. Pour le modifier, elle crée sa propre copie. Ton projet ne change jamais.')+
  '<div class="exGridForm">'+pick('vlWhat','Montage à montrer',sources,'')+pick('vlView','Ouvrir sur',[['','Montage (par défaut)'],...Object.entries(viewNames).slice(1)],'')+
  '<div id="vlFileBox"></div>'+input('vlLine','Lignes à surligner','','text','inputmode="numeric" placeholder="12 ou 12-18" autocomplete="off"')+
  pick('vlRun','Au départ',[['','Simulation arrêtée'],['run','Lancer tout de suite'],['at','Montrer un instant précis']],'')+input('vlAt','Instant, en secondes','2','text','inputmode="decimal"')+
  pick('vlTool','Écran ouvert en plus',[['','Aucun'],...Object.entries(viewTools)],'')+'<div id="vlPieceBox"></div></div>'+
  input('vlText','Consigne affichée en haut','','text','maxlength="200" placeholder="Appuie sur le bouton et regarde la LED."')+
  (web?'':pick('vlBase','Adresse du studio',[[appSite,'Site public'],[here,'Cette page, sur cet ordinateur']],appSite))+
  '<div id="vlSecrets"></div><label>Lien<textarea id="vlLink" rows="4" readonly spellcheck="false"></textarea></label><p id="vlSize" role="status"></p>'+
  '<div class="pair">'+action('vlCopy','Copier le lien','wire','primary')+action('vlTry','Essayer ici','play')+'</div>'+action('vlFile','Télécharger l’instantané (fichier)','download')+
  note('Le montage est écrit dans le lien lui-même, après le signe #. Aucun serveur ne le reçoit. Un lien envoyé ne peut pas être repris.'),true)
 let turn=0,current=''
 const other=()=>val('vlWhat')?exampleList().find(e=>e.id===val('vlWhat')).make():null
 function fill(){
  const d=other(),list=d?Object.keys(validateProject(d).files):names,active=d?d.activeFile:activeFile
  $('vlFileBox').innerHTML=pick('vlName','Fichier montré',list,active)
  $('vlPieceBox').innerHTML=pick('vlPiece','Pièce mise en avant',[['','Aucune'],...(d?d.parts.map(p=>[p.id,p.id+' · '+(catalog[p.type]?.name||p.type)]):parts.map(p=>[p.id,partLabel(p)]))],'')
  $('vlSecrets').innerHTML=!d&&secrets.length?'<p>'+esc('Caché dans la copie : '+secrets.map(s=>s.label||s.name).join(', ')+'. ')+'Relis la copie avant de l’envoyer : le studio peut manquer une valeur.</p>'+action('vlSecretList','Voir les valeurs cachées','eye'):''
  if($('vlSecretList'))$('vlSecretList').onclick=sharePanel
  for(const id of ['vlName','vlPiece'])$(id).onchange=build
  build()
 }
 async function build(){
  const mine=++turn,example=val('vlWhat')
  $('vlAt').closest('label').hidden=val('vlRun')!=='at'
  const at=Number(val('vlAt').replace(',','.')),lines=val('vlLine').trim()
  if(lines&&!/^\d{1,5}(-\d{1,5})?$/.test(lines))return $('vlSize').textContent='Écris une ligne (12) ou un intervalle (12-18).'
  if(val('vlRun')==='at'&&!(at>0&&at<=600))return $('vlSize').textContent='Écris un instant entre 0 et 600 secondes.'
  const packed=example?'':await packSnapshot(snapshotOf(data,{list:secrets}))
  if(mine!==turn||!$('vlLink'))return
  const active=example?other().activeFile:activeFile
  current=viewLink('',{example,data:packed,view:val('vlView'),file:val('vlName')!==active?val('vlName'):'',lines,piece:val('vlPiece'),run:val('vlRun')==='run',at:val('vlRun')==='at'?at*1000:0,tool:val('vlTool'),text:val('vlText').trim()})
  const link=($('vlBase')?val('vlBase'):here)+current
  $('vlLink').value=link
  $('vlSize').textContent=link.length.toLocaleString('fr-FR')+' caractères. '+(link.length>60000?'Trop long pour un lien : envoie plutôt le fichier.':link.length>2000?'Certaines messageries coupent les liens de plus de 2 000 caractères. Le fichier passe partout.':'Ce lien passe dans la plupart des messageries.')+(!web&&val('vlBase')===here?' Il ne marche que sur cet ordinateur.':'')
 }
 for(const id of ['vlView','vlRun','vlTool'])$(id).onchange=build
 for(const id of ['vlLine','vlAt','vlText'])$(id).oninput=()=>{clearTimeout(build.timer);build.timer=setTimeout(()=>{if($('vlLink'))build()},250)}
 if($('vlBase'))$('vlBase').onchange=build
 $('vlWhat').onchange=fill
 $('vlCopy').onclick=async()=>{const ok=await copyText($('vlLink').value,$('vlLink'));notice(ok?'Lien copié.':'Copie refusée par le navigateur. Le lien est sélectionné : copie-le au clavier.')}
 $('vlTry').onclick=()=>window.open(here+current,'_blank','noopener')
 $('vlFile').onclick=()=>{
  const d=other(),copy=snapshotOf(d?validateProject(d):data,{light:false,list:d?[]:secrets})
  download(new Blob([JSON.stringify(copy,null,1)],{type:'application/json'}),'json',(copy.name||'montage')+'-lecture-seule')
  notice('Fichier téléchargé. Il s’ouvre par « Importer un projet JSON », en lecture seule ou en copie.')
 }
 fill()
}
register('Projet','Partager en lecture seule ou par un lien',()=>viewPanel(),'eye','instantané démonstration montrer url copier exercice résultat')
if(typeof addEventListener==='function')addEventListener('hashchange',()=>{if(/^#voir/.test(location.hash))location.reload()})
