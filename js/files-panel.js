// Écran « Fichiers de la carte » : voir, écrire, ajouter et effacer ce que garde une carte ou une carte microSD.
let filesHost='',filesOpen=''
const filesHosts=()=>parts.filter(p=>isBoard(p)&&!/^(?:uno|nano|mega)$/.test(p.type)||p.type==='sd')
const filesSize=n=>n<1024?n+' octet'+(n>1?'s':''):String(Math.round(n/102.4)/10).replace('.',',')+' Ko'
const filesImage=path=>/^image\//.test(webType(path))
// Une mémoire vierge prend le format que le programme attend.
const filesKind=p=>p.type==='sd'?'fat':/\bSPIFFS\s*\./.test(Object.values(files).join('\n')+(p.source||''))?'spiffs':'littlefs'
const filesWhere=p=>p.type==='sd'?'Carte microSD '+p.id:partLabel(p)
function filesRow(v,path){
 const n=v.files.get(path).data.length
 return '<li><button type="button" class="fileName" data-open="'+esc(path)+'"'+(path===filesOpen?' aria-current="true"':'')+'><b>'+esc(path)+'</b><small>'+filesSize(n)+'</small></button>'+
  '<button type="button" data-save="'+esc(path)+'" aria-label="Télécharger '+esc(path)+'" title="Télécharger">'+icon('download')+'</button><button type="button" data-drop="'+esc(path)+'" aria-label="Effacer '+esc(path)+'" title="Effacer">'+icon('trash')+'</button></li>'
}
const filesList=v=>v.files.size||v.dirs.size?'<ul class="fileList">'+[...v.files.keys()].sort().map(p=>filesRow(v,p)).join('')+[...v.dirs].filter(d=>![...v.files.keys()].some(p=>p.startsWith(d+'/'))).sort().map(d=>'<li><span class="fileName"><b>'+esc(d)+'/</b><small>dossier vide</small></span></li>').join('')+'</ul>':note('Aucun fichier. Le programme peut en écrire, ou tu peux en ajouter un ici.')
function filesEditor(v){
 const f=v.files.get(filesOpen);if(!f)return ''
 const text=plainBytes(f.data)
 if(text!=null)return '<label>Contenu de '+esc(filesOpen)+'<textarea id="flText" rows="9" spellcheck="false" autocapitalize="off">'+esc(text)+'</textarea></label>'+action('flKeep','Enregistrer ce fichier','save','primary')
 return filesImage(filesOpen)?'<p><img class="fileImage" alt="'+esc(baseOf(filesOpen))+'" src="data:'+webType(filesOpen)+';base64,'+base64(f.data)+'"></p>':note('Ce fichier n’est pas du texte. Télécharge-le pour l’ouvrir.')
}
function filesPanel(id=filesHost){
 const list=filesHosts()
 if(!list.length){panel('Fichiers de la carte',note('Il faut une carte qui garde des fichiers, comme une ESP32, ou une carte microSD.')+action('flEx','Exemples','book'));$('flEx').onclick=()=>exampleGallery();return}
 const p=list.find(x=>x.id===id)||list.find(x=>x===controller())||list[0],v=diskVolume(p)
 filesHost=p.id;if(!v.files.has(filesOpen))filesOpen=''
 const kind=v.kind||filesKind(p)
 panel('Fichiers de la carte',note('Ces fichiers restent quand la carte s’éteint. Ils sont enregistrés dans le projet.')+
  (list.length>1?pick('flHost','Mémoire',list.map(x=>[x.id,filesWhere(x)]),p.id):'')+
  '<p id="flState">'+esc((v.kind?diskKinds[kind]:'Mémoire vierge')+' · '+v.files.size+' fichier'+(v.files.size>1?'s':'')+' · '+filesSize(diskTotal(v)))+' sur 400 Ko</p>'+
  '<div id="flList">'+filesList(v)+'</div>'+filesEditor(v)+
  '<h3>Ajouter</h3>'+pair(input('flName','Nouveau fichier','','text','placeholder="/index.html" maxlength="120" spellcheck="false" autocapitalize="off" autocorrect="off"'),action('flNew','Créer','plus'))+
  input('flUp','Ou choisir des fichiers sur cet appareil','','file','multiple')+
  (v.kind?action('flWipe','Vider cette mémoire','trash'):''),true)
 filesActions(p,v,kind)
}
// Un changement fait à la main : annulable, et vu tout de suite par le programme.
function filesChange(p,run,say){
 const v=diskVolume(p)
 try{remember();v.kind??=filesKind(p);run(v);save();render();filesPanel(p.id);notice(say)}catch(e){notice(e.message)}
}
function filesActions(p,v,kind){
 if($('flHost'))$('flHost').onchange=()=>{filesOpen='';filesPanel(val('flHost'))}
 $('flList').onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  const {open,save:keep,drop}=b.dataset
  if(open){filesOpen=filesOpen===open?'':open;filesPanel(p.id);$('flText')?.focus()}
  else if(keep){const d=v.files.get(keep)?.data;if(d!=null)filesDownload(keep,d)}
  else if(drop)filesChange(p,v=>{v.files.delete(drop);diskStore(v)},drop+' effacé. Annuler le remet.')
 }
 if($('flKeep'))$('flKeep').onclick=()=>{const text=$('flText').value;filesChange(p,v=>diskPut(v,filesOpen,rawBytes(text),0),filesOpen+' enregistré.')}
 const add=()=>{
  let name=val('flName').trim();if(name&&name[0]!=='/')name='/'+name
  if(!diskPath(name)){$('flName').setAttribute('aria-invalid','true');return notice('Écris un nom comme /index.html ou /data/mesures.csv.')}
  if(v.files.has(name)){filesOpen=name;filesPanel(p.id);return notice(name+' existe déjà : le voici.')}
  filesChange(p,v=>{diskPut(v,name,'',0);filesOpen=name},name+' créé. Écris son contenu, puis enregistre.');$('flText')?.focus()
 }
 $('flNew').onclick=add
 $('flName').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add()}}
 $('flUp').onchange=async()=>{
  const got=[]
  for(const f of $('flUp').files){
   const name='/'+f.name.normalize('NFC').replace(/[\/\\\x00-\x1f\x7f]/g,'_').slice(-60)
   if(f.size>diskMax)return notice(f.name+' est trop grand : le studio garde 400 Ko par mémoire.')
   const b=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192))
   got.push([name,s])
  }
  if(got.length)filesChange(p,v=>{for(const [name,s] of got)diskPut(v,name,s,0)},got.length>1?got.length+' fichiers ajoutés.':got[0][0]+' ajouté.')
 }
 if($('flWipe'))$('flWipe').onclick=()=>{filesOpen='';filesChange(p,v=>diskFormat(v,kind),'Mémoire vidée. Annuler la remet comme avant.')}
 // Le programme écrit pendant que l'écran est ouvert : la liste suit, sans toucher au texte en cours.
 let seen=p.disk
 livePanel('notice',()=>{if(p.disk===seen||$('flList')?.contains(document.activeElement))return;seen=p.disk;const now=diskVolume(p);$('flList').innerHTML=filesList(now);$('flState').textContent=diskKinds[now.kind||kind]+' · '+now.files.size+' fichier'+(now.files.size>1?'s':'')+' · '+filesSize(diskTotal(now))+' sur 400 Ko'})
}
function filesDownload(path,data){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([Uint8Array.from(data,c=>c.charCodeAt(0))],{type:'application/octet-stream'}));a.download=baseOf(path);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
register('Simulation','Fichiers de la carte',()=>filesPanel(),'folder','LittleFS SPIFFS SD microSD fichier page html css image journal csv mémoire flash data os open')
