// Bibliothèques de fichiers d'Arduino, sur les volumes de files.js : LittleFS, SPIFFS et SD, avec File.
// « fs::FS » et « fs::File » deviennent JzFS et File à la lecture du programme (cpp.js).

const fsNames={LittleFS:'FileSystem',SPIFFS:'FileSystem',FFat:'FileSystem',SD:'FileSystem',SD_MMC:'FileSystem'}
const fsClasses=['FileSystem','File']
const fsAlias={JzFS:'FileSystem',LittleFSFS:'FileSystem',SPIFFSFS:'FileSystem',SDFS:'FileSystem',SDClass:'FileSystem',F_Fat:'FileSystem',SDLibFile:'File'}
const fsConstants={SeekSet:0,SeekCur:1,SeekEnd:2,CARD_NONE:0,CARD_MMC:1,CARD_SD:2,CARD_SDHC:3,CARD_UNKNOWN:4}
const isEspModel=model=>typeof wifiBoards!=='undefined'&&wifiBoards.has(model)&&!/^pico/.test(model)||model==='h2'
// Sur ESP32, FILE_WRITE vaut "w" et efface ; ailleurs, c'est une suite d'options qui ajoute à la fin.
// Broche CS du port SPI de chaque carte, prise par SD.begin() et par la constante SS.
const defaultCS=model=>({mega:53,s3:10,s3cam:10,c3:7,c6:18,h2:0,s2:34,s2m:34})[model]??(isEspModel(model)?5:/^pico/.test(model)?17:10)
const spiNames=model=>{const s=typeof spiPins==='undefined'?null:spiPins[model];return s?{MOSI:s[0],SCK:s[1],MISO:s[2],SS:defaultCS(model)}:{}}
const fileConstants=model=>isEspModel(model)?{FILE_READ:'r',FILE_WRITE:'w',FILE_APPEND:'a'}:{FILE_READ:1,FILE_WRITE:23,O_READ:1,O_RDONLY:1,O_WRITE:2,O_WRONLY:2,O_RDWR:3,O_APPEND:4,O_CREAT:16,O_EXCL:32,O_TRUNC:64}

function fsType(cls,op){
 const T=cppTypes
 if(cls==='File'){
  if(op==='openNextFile')return {k:'net',cls:'File'}
  if(/^(?:name|path)$/.test(op))return {k:'string',lit:true}
  if(/^(?:readString|readStringUntil|getNextFileName)$/.test(op))return T.string
  if(/^(?:isDirectory|seek|find|setBufferSize|seekDir)$/.test(op))return T.bool
  return op==='parseFloat'?T.float:/^(?:close|flush|rewindDirectory|setTimeout)$/.test(op)?T.void:/^(?:size|position)$/.test(op)?T.ulong:op==='parseInt'||op==='getLastWrite'?T.long:T.int
 }
 return op==='open'?{k:'net',cls:'File'}:/^(?:totalBytes|usedBytes|cardSize)$/.test(op)?{k:'int',bits:64,un:1}:op==='cardType'||op==='numSectors'||op==='sectorSize'?T.int:op==='end'?T.void:T.bool
}
const fsNew=cls=>cls==='File'?{open:false,path:''}:{name:''}
const fsObject=(vm,name)=>(vm.fsObjects??={})[name]??=new NetObject('FileSystem',{name,vol:null})

// Pièce qui porte la mémoire flash : la carte elle-même. Sans montage, la machine garde la sienne.
const flashHost=vm=>typeof parts!=='undefined'&&parts.find(p=>p.id===netOwner(vm))||(vm.flash??={})
const fsTip=(vm,text)=>{const p=flashHost(vm);if(p.id)partTip(vm,p.id,text)}
const fsTime=vm=>typeof clockNow==='function'?Math.floor(clockNow(vm)/1000):0

// ── Monter un volume ───────────────────────────────────────────────────
function flashBegin(vm,s,format){
 const esp=isEspModel(vm.model||'esp'),pico=/^pico/.test(vm.model||''),name=s.name,kind=name==='SPIFFS'?'spiffs':'littlefs'
 s.asked=true
 if(name==='SD_MMC'){fsTip(vm,'SD_MMC utilise six fils de données. Ce lecteur est câblé en SPI : prends la bibliothèque SD.');return 0}
 if(!esp&&!pico)throw Error(name+' range des fichiers dans la mémoire flash d’un ESP32. Avec cette carte, ajoute un lecteur microSD et la bibliothèque SD.')
 if(name==='FFat'){fsTip(vm,'Le découpage mémoire par défaut n’a pas de zone FFat. Prends LittleFS.');return 0}
 if(s.vol)return 1
 const vol=diskVolume(flashHost(vm))
 if(vol.kind!==kind){
  // Le Pico formate tout seul ; l'ESP32 seulement avec begin(true).
  if(!format&&!pico){
   fsTip(vm,vol.kind?'La mémoire est au format '+diskKinds[vol.kind]+', et le programme demande '+name+'. '+name+'.begin(true) la reformate et efface ses fichiers.':'La mémoire de fichiers n’a jamais été formatée. Écris '+name+'.begin(true), ou ajoute un fichier avec « Fichiers de la carte ».')
   return 0
  }
  if(vol.kind&&vol.files.size)fsTip(vm,name+'.begin(true) a reformaté la mémoire : les fichiers rangés en '+diskKinds[vol.kind]+' sont effacés.')
  diskFormat(vol,kind);vm.dirty=true
 }
 s.vol=vol;return 1
}
function sdWhy(vm,cs){
 const list=(typeof parts==='undefined'?[]:parts).filter(p=>p.type==='sd'),[mosi,sck]=vm.spi||[]
 for(const p of list){
  const bad=[['CS',cs],['DI',mosi],['DO',vm.miso],['SCK',sck]].filter(([k,n])=>signalPin(p,k,vm.port)!==n).map(([k,n])=>k+' sur '+n)
  partTip(vm,p.id,bad.length?'SD.begin('+cs+') ne trouve pas la carte. Le programme attend '+bad.join(', ')+'.':'SD.begin('+cs+') ne trouve pas la carte. Vérifie son alimentation : VCC et GND.')
 }
 if(!list.length)fsTip(vm,'SD.begin() ne trouve pas de carte : ajoute un lecteur microSD au montage.')
}
function sdBegin(vm,s,args){
 const esp=isEspModel(vm.model||''),bus=args.map(a=>a?.get&&!a.net?a.get():a).find(a=>a?.net),cs=typeof args[0]==='number'?args[0]:defaultCS(vm.model||'')
 return onBus(vm,bus,()=>{
  if(!vm.spi)vm.call('SPI.begin',[])
  const found=spiPorts8(vm).find(p=>p.t==='sd'&&p.cs===cs),part=found&&parts.find(p=>p.id===found.id)
  if(!part){s.vol=null;sdWhy(vm,cs);return 0}
  vm.tips?.delete(part.id)
  const vol=diskVolume(part);vol.kind='fat';s.vol=vol;return 1
 })
}

// ── Ouvrir ─────────────────────────────────────────────────────────────
function openMode(m){
 if(m==null)return {read:true}
 if(typeof m==='number')return {read:!!(m&1)||!(m&2),write:!!(m&2),append:!!(m&4),create:!!(m&16),clear:!!(m&64)}
 const k=String(m).replace('b','').replace('t',''),plus=k.includes('+')
 if(!/^[rwa]\+?$/.test(k))throw Error('Mode « '+m+' » inconnu. Lire : "r". Écrire en remplaçant : "w". Ajouter à la fin : "a".')
 return {read:k[0]==='r'||plus,write:k[0]!=='r'||plus,append:k[0]==='a',create:k[0]!=='r',clear:k[0]==='w'}
}
const closedFile=()=>new NetObject('File',fsNew('File'))
const shortName=/^[A-Z0-9!#$%&'()\-@^_`{}~]{1,8}(?:\.[A-Z0-9!#$%&'()\-@^_`{}~]{0,3})?$/
// Chemin demandé par le programme : absolu sur ESP32, court et en majuscules sur une carte AVR.
function fsPath(vm,s,p){
 let path=cppText(p)
 const esp=isEspModel(vm.model||'esp'),tell=text=>s.name==='SD'&&s.vol?.host.id?partTip(vm,s.vol.host.id,text):fsTip(vm,text)
 if(path[0]!=='/'){if(esp){tell('Un chemin commence par « / » : écris "/'+path+'".');return null}path='/'+path}
 path=path.replace(/\/{2,}/g,'/');if(path.length>1)path=path.replace(/\/$/,'')
 if(path==='/')return path
 if(s.vol?.kind==='spiffs'&&path.length>31){tell('SPIFFS accepte 31 caractères au plus, avec le « / ». « '+path.slice(0,40)+' » en compte '+path.length+'.');return null}
 if(s.name==='SD'&&!esp&&!/^pico/.test(vm.model||'')){
  const long=path.slice(1).toUpperCase().split('/').find(x=>!shortName.test(x))
  if(long){tell('Sur cette carte, un nom compte 8 caractères et 3 pour l’extension. « '+long.slice(0,40)+' » est trop long.');return null}
  path=path.toUpperCase()
 }
 if(!diskPath(path)){tell('Nom de fichier refusé : « '+path.slice(0,40)+' ». Le studio accepte 64 caractères par nom, sans « .. ».');return null}
 return s.vol?diskFind(s.vol,path):path
}
function fsOpen(vm,s,p,mode,create){
 const m=openMode(mode),vol=s.vol
 // Quand begin() a échoué, sa raison reste affichée.
 if(!vol){if(!s.asked)fsTip(vm,'Appelle '+s.name+'.begin() avant d’ouvrir un fichier, et vérifie sa réponse.');return closedFile()}
 const path=fsPath(vm,s,p);if(!path)return closedFile()
 const base={vm,vol,fs:s,path,pos:0,open:true}
 if(path==='/'||vol.dirs.has(path)&&!vol.files.has(path))return new NetObject('File',{...base,dir:true,list:diskList(vol,path),k:0})
 fsFlushAll(vm,vol,path)
 if(!vol.files.has(path)){
  if(!m.create)return closedFile()
  const parent=parentOf(path)
  if(vol.kind!=='spiffs'&&parent!=='/'&&!vol.dirs.has(parent)&&!create){
   fsTip(vm,'Le dossier « '+parent+' » n’existe pas. Crée-le avec '+s.name+'.mkdir("'+parent+'").');return closedFile()
  }
  diskPut(vol,path,'',fsTime(vm));vm.dirty=true
 }
 const data=m.clear?'':vol.files.get(path).data,h={...base,read:m.read,write:m.write,append:m.append,data,dirty:!!m.clear&&!!vol.files.get(path).data,pos:m.append?data.length:0}
 if(h.write)(vm.fsOpen??=new Set()).add(h)
 return new NetObject('File',h)
}
// Écrit pour de bon ce qui attend : à flush(), à close(), ou quand le même fichier est ouvert de nouveau.
function fsCommit(vm,h){if(!h.dirty)return;h.dirty=false;h.since=null;diskPut(h.vol,h.path,h.data,fsTime(vm));vm.dirty=true}
// Fin d'une fonction : ses fichiers locaux se ferment seuls. Un fichier global attend close() ou flush().
function filesLeft(vm,list){for(const v of list)if(v?.cls==='File'&&v.s?.write){fsCommit(vm,v.s);vm.fsOpen.delete(v.s)}}
function fsFlushAll(vm,vol,path){for(const h of vm.fsOpen||[])if(h.vol===vol&&h.path===path){fsCommit(vm,h);if(isEspModel(vm.model||'esp'))vm.fsOpen.delete(h)}}

function fsMethod(vm,o,op,args){
 const s=o.s,[a,b,c]=args,sd=s.name==='SD',esp=isEspModel(vm.model||'esp')
 if(op==='begin')return sd?sdBegin(vm,s,args):flashBegin(vm,s,!!a)
 if(op==='end'){s.vol=null;return 0}
 if(op==='open')return fsOpen(vm,s,a,b,c)
 if(op==='format'){
  if(sd)unknownNet('SD',op)
  const vol=diskVolume(flashHost(vm));diskFormat(vol,s.name==='SPIFFS'?'spiffs':'littlefs');vm.dirty=true;return 1
 }
 const vol=s.vol
 if(op==='cardType')return sd&&vol?3:0
 if(op==='cardSize')return sd&&vol?7948206080:0
 if(op==='totalBytes')return !vol?0:sd?7944011776:s.name==='SPIFFS'?1318001:flashSize
 if(op==='usedBytes')return vol?diskUsed(vol):0
 if(op==='numSectors')return vol?15523840:0
 if(op==='sectorSize')return vol?512:0
 if(sd&&!esp&&op==='rename'&&!/^pico/.test(vm.model||''))throw Error('La bibliothèque SD de cette carte ne sait pas renommer. Copie le fichier, puis efface l’ancien.')
 if(!['exists','remove','rename','mkdir','rmdir'].includes(op))unknownNet(s.name||'Ce système de fichiers',op)
 if(!vol){if(!s.asked)fsTip(vm,'Appelle '+s.name+'.begin() avant '+op+'(), et vérifie sa réponse.');return 0}
 const path=fsPath(vm,s,a);if(!path)return 0
 const file=vol.files.has(path),dir=path==='/'||vol.dirs.has(path)
 if(op==='exists')return +(file||dir)
 vm.dirty=true
 if(op==='remove'){if(!file)return 0;vol.files.delete(path);for(let p=parentOf(path);p!=='/';p=parentOf(p))vol.dirs.add(p);diskStore(vol);return 1}
 if(op==='rename'){
  const to=fsPath(vm,s,b);if(!to||!file||vol.kind==='fat'&&vol.files.has(to)||vol.kind!=='spiffs'&&parentOf(to)!=='/'&&!vol.dirs.has(parentOf(to)))return 0
  const n=vol.files.get(path);vol.files.delete(path);vol.files.set(to,n);for(let p=parentOf(path);p!=='/';p=parentOf(p))vol.dirs.add(p);diskStore(vol);return 1
 }
 if(vol.kind==='spiffs'){fsTip(vm,'SPIFFS n’a pas de dossiers. Un nom peut contenir « / », ou prends LittleFS.');return 0}
 if(op==='mkdir'){
  if(file)return 0;if(dir)return 1
  if(esp&&parentOf(path)!=='/'&&!vol.dirs.has(parentOf(path)))return 0
  for(let p=path;p!=='/';p=parentOf(p))vol.dirs.add(p)
  diskStore(vol);return 1
 }
 if(!dir||path==='/'||diskList(vol,path).length)return 0
 vol.dirs.delete(path);diskStore(vol);return 1
}

// ── File : un fichier ouvert, ou un dossier ────────────────────────────
function* fileMethod(vm,o,op,args){
 const h=o.s,[a,b]=args,live=h.open&&!h.dir,esp=isEspModel(vm.model||'esp')
 // Un fichier ouvert en lecture suit ce que les autres ont enregistré.
 if(live&&!h.write&&h.vol.files.has(h.path))h.data=h.vol.files.get(h.path).data
 const rest=()=>live&&h.read?h.data.length-h.pos:0
 const take=n=>{const x=rest()>0?h.data.slice(h.pos,h.pos+n):'';h.pos+=x.length;return x}
 // Au bout du fichier, la bibliothèque des cartes AVR attend encore une seconde ; celle de l'ESP32 non.
 const wait=function*(){const ms=h.timeout??(esp?0:1000);if(live&&ms)yield* netSleep(vm,ms)}
 const put=bytes=>{
  if(!h.open){if(h.path!==undefined)fsTip(vm,'Le programme écrit dans un fichier fermé, ou qui ne s’est pas ouvert. Teste if (!fichier) après open().');return 0}
  if(!live||!h.write){fsTip(vm,'« '+h.path+' » est ouvert en lecture : ouvre-le avec '+(esp?'FILE_WRITE ou FILE_APPEND':'FILE_WRITE')+' pour écrire.');return 0}
  if(h.append)h.pos=h.data.length
  if(h.data.length+bytes.length>diskMax)diskRoom(h.vol,h.path,h.data.length+bytes.length)
  h.data=h.data.slice(0,h.pos)+bytes+h.data.slice(h.pos+bytes.length);h.pos+=bytes.length;h.dirty=true;(vm.fsOpen??=new Set()).add(h)
  h.since??=vm.now;if(vm.now-h.since>3000)fsTip(vm,'« '+h.path+' » n’est pas encore enregistré : une coupure perdrait ces lignes. Ajoute flush() ou close() après l’écriture.')
  return bytes.length
 }
 const until=function*(end){
  if(!live)return {text:'',hit:false}
  const k=h.data.indexOf(end,h.pos),hit=k>=0&&rest()>0,x=take(hit?k-h.pos:Infinity)
  if(hit)h.pos+=end.length;else yield* wait()
  return {text:x,hit}
 }
 const fill=(to,x)=>{const list=to?.get&&!Array.isArray(to)?to.get():to;for(let k=0;k<x.length;k++)list[k]=x.charCodeAt(k);return x.length}
 const code=c=>typeof c==='number'?String.fromCharCode(c&255):rawBytes(cppText(c))
 switch(op){
  case 'available':return rest()
  case 'size':return live?h.data.length:0
  case 'position':return live?h.pos:0
  case 'availableForWrite':return live&&h.write?512:0
  case 'peek':return rest()>0?h.data.charCodeAt(h.pos):-1
  case 'read':
   if(a==null){const x=take(1);return x?x.charCodeAt(0):-1}
   return fill(a,take(b??a.length))
  case 'readBytes':return fill(a,take(+b||0))
  case 'readBytesUntil':{const end=code(a),n=+args[2]||0,k=rest()>0?h.data.indexOf(end,h.pos):-1,size=k<0?n:Math.min(n,k-h.pos),x=take(size);if(k===h.pos)h.pos++;return fill(b,x)}
  case 'readString':{const x=take(Infinity);yield* wait();return utf8Text(x)}
  case 'readStringUntil':return utf8Text((yield* until(code(a))).text)
  case 'find':return +(yield* until(code(a))).hit
  case 'parseInt':case 'parseFloat':{
   const m=live&&rest()>0?h.data.slice(h.pos).match(op==='parseInt'?/-?\d+/:/-?(?:\d+\.?\d*|\.\d+)/):null
   if(!m){take(Infinity);yield* wait();return 0}
   h.pos+=m.index+m[0].length;if(!rest())yield* wait();return +m[0]
  }
  case 'print':return put(Array.isArray(a)?netStr(a):rawBytes(netStr(a)))
  case 'write':return put(typeof a==='number'?String.fromCharCode(a&255):Array.isArray(a)?String.fromCharCode(...a.slice(0,b??a.length).map(x=>x&255)):rawBytes(netStr(a)).slice(0,b))
  case 'seek':{if(!live)return 0;const at=(b===1?h.pos:b===2?h.data.length:0)+(+a||0);if(at<0||at>h.data.length)return 0;h.pos=at;return 1}
  case 'flush':fsCommit(vm,h);return 0
  case 'close':if(h.open){fsCommit(vm,h);h.open=false;vm.fsOpen?.delete(h)}return 0
  case 'name':{const x=baseOf(h.path)||'/';return h.path==='/'?'/':!esp&&h.vol?.kind==='fat'&&!/^pico/.test(vm.model||'')?x.toUpperCase():x}
  case 'path':return h.path
  case 'isDirectory':return +!!h.dir
  case 'openNextFile':{
   while(h.dir&&h.k<h.list.length){const p=h.list[h.k++];if(h.vol.files.has(p)||h.vol.dirs.has(p))return fsOpen(vm,h.fs,p,a??null)}
   return closedFile()
  }
  case 'getNextFileName':return h.dir&&h.k<h.list.length?h.list[h.k++]:''
  case 'rewindDirectory':if(h.dir){h.k=0;h.list=diskList(h.vol,h.path)}return 0
  case 'getLastWrite':return live?h.vol.files.get(h.path)?.t||0:0
  case 'setTimeout':h.timeout=Math.max(0,+a||0);return 0
  case 'setBufferSize':return +!!h.open
 }
 unknownNet('File',op)
}
// Contenu complet d'un fichier, pour un serveur Web. null : absent ou vide.
function fsServe(vm,fs,path){
 const s=fs?.get&&!fs.net?fs.get().s:fs?.s;if(!s?.vol)return null
 const f=s.vol.files.get(diskFind(s.vol,path));return f?.data.length?f.data:null
}
