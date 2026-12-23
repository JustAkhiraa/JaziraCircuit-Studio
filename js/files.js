// Fichiers gardés par une pièce : mémoire flash d'une carte (LittleFS, SPIFFS) et carte microSD.
// Le projet les range dans p.disk = {kind:'littlefs', files:{'/page.html':'texte' ou {b:'base64'}}, dirs:['/journal']}.
// Pendant la simulation, un contenu est une suite d'octets : un caractère de 0 à 255 par octet.

const diskMax=400*1024,diskCount=64
const diskKinds={littlefs:'LittleFS',spiffs:'SPIFFS',fat:'FAT'}
const flashSize=1441792 // Zone de fichiers du découpage mémoire par défaut des ESP32 de 4 Mo.

// ── Octets et textes ───────────────────────────────────────────────────
function rawBytes(text){
 const b=utf8(String(text));let out=''
 for(let i=0;i<b.length;i+=8192)out+=String.fromCharCode(...b.slice(i,i+8192))
 return out
}
function unbase64(text){
 const k='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let out='',n=0,bits=0
 for(const c of String(text).replace(/=+$/,'')){
  const v=k.indexOf(c);if(v<0)return null
  n=(n<<6|v)&0xffffff;bits+=6
  if(bits>=8){bits-=8;out+=String.fromCharCode(n>>bits&255)}
 }
 return out
}
// Un texte lisible reste un texte dans le projet ; le reste passe en base64.
const plainBytes=bytes=>{if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(bytes))return null;const text=utf8Text(bytes);return rawBytes(text)===bytes?text:null}
const packBytes=bytes=>plainBytes(bytes)??{b:base64(bytes)}
const unpackBytes=v=>typeof v==='string'?rawBytes(v):typeof v?.b==='string'?unbase64(v.b):null

// ── Chemins ────────────────────────────────────────────────────────────
const diskPath=p=>typeof p==='string'&&p.length<=200&&/^(?:\/[^\/\\\x00-\x1f\x7f]{1,64}){1,8}$/.test(p)&&!/\/\.{1,2}(?:\/|$)/.test(p)
const parentOf=p=>p.slice(0,p.lastIndexOf('/'))||'/'
const baseOf=p=>p.slice(p.lastIndexOf('/')+1)

// Fichiers relus d'un projet : on ne garde que ce qui est bien écrit.
function cleanDisk(d){
 if(!d||typeof d!=='object'||Array.isArray(d))return null
 const out={kind:Object.hasOwn(diskKinds,d.kind)?d.kind:'littlefs',files:{}};let total=0
 for(const [path,v] of Object.entries(d.files&&typeof d.files==='object'?d.files:{}).slice(0,diskCount)){
  const bytes=diskPath(path)?unpackBytes(v):null
  if(bytes==null||total+bytes.length>diskMax)continue
  total+=bytes.length;out.files[path]=packBytes(bytes)
 }
 const dirs=[...new Set((Array.isArray(d.dirs)?d.dirs:[]).filter(diskPath))].slice(0,diskCount)
 if(dirs.length)out.dirs=dirs
 return out
}

// ── Volume : les fichiers d'une pièce, prêts à lire ────────────────────
const diskCache=new WeakMap()
function diskVolume(host){
 let v=diskCache.get(host)
 if(v&&v.disk===host.disk)return v
 v={host,disk:host.disk,kind:host.disk?.kind||null,files:new Map(),dirs:new Set(host.disk?.dirs||[])}
 for(const [path,x] of Object.entries(host.disk?.files||{}))v.files.set(path,{data:unpackBytes(x)??'',t:0})
 for(const path of v.files.keys())for(let p=parentOf(path);p!=='/';p=parentOf(p))v.dirs.add(p)
 diskCache.set(host,v);return v
}
function diskFormat(v,kind){v.kind=kind;v.files.clear();v.dirs.clear();diskStore(v)}
function diskStore(v){
 const disk={kind:v.kind||'littlefs',files:{}}
 for(const [path,n] of v.files)disk.files[path]=n.packed??=packBytes(n.data)
 // Un dossier qui contient un fichier se déduit du chemin : seuls les dossiers vides se rangent.
 const empty=[...v.dirs].filter(d=>![...v.files.keys(),...v.dirs].some(p=>p.startsWith(d+'/')))
 if(empty.length)disk.dirs=empty
 v.host.disk=v.disk=disk
}
const diskTotal=v=>[...v.files.values()].reduce((n,f)=>n+f.data.length,0)
function diskRoom(v,path,size){
 const n=v.files.get(path),total=diskTotal(v)-(n?.data.length||0)+size
 if(total>diskMax)throw Error('Le studio garde 400 Ko de fichiers par mémoire. Efface un fichier, ou raccourcis celui-ci.')
 if(!n&&v.files.size>=diskCount)throw Error('Le studio garde '+diskCount+' fichiers par mémoire. Efface un fichier.')
}
function diskPut(v,path,data,t=0){
 diskRoom(v,path,data.length)
 const n=v.files.get(path)
 if(n){n.data=data;n.packed=null;n.t=t}else v.files.set(path,{data,t})
 for(let p=parentOf(path);p!=='/';p=parentOf(p))v.dirs.add(p)
 diskStore(v)
}
// FAT ne distingue pas les majuscules ; LittleFS et SPIFFS si.
function diskFind(v,path){
 if(path==='/'||v.files.has(path)||v.dirs.has(path)||v.kind!=='fat')return path
 const low=path.toLowerCase();return [...v.files.keys(),...v.dirs].find(p=>p.toLowerCase()===low)||path
}
// Contenu d'un dossier : LittleFS range par nom, FAT dans l'ordre d'écriture, SPIFFS n'a pas de dossiers.
function diskList(v,dir){
 const start=dir==='/'?'/':dir+'/',flat=v.kind==='spiffs',all=[...(flat?[]:v.dirs),...v.files.keys()].filter(p=>p.startsWith(start)&&(flat||!p.slice(start.length).includes('/')))
 return v.kind==='fat'?all:all.sort((a,b)=>a<b?-1:1)
}
// Place occupée, comme la compte chaque format : blocs de 4 096 octets, pages de 251 octets ou groupes de 4 096.
function diskUsed(v){
 const sizes=[...v.files.values()].map(f=>f.data.length)
 if(v.kind==='spiffs')return sizes.reduce((n,s)=>n+251*(1+Math.ceil(s/251)),0)
 if(v.kind==='fat')return sizes.reduce((n,s)=>n+Math.ceil(s/4096)*4096,0)+v.dirs.size*4096
 return 8192+v.dirs.size*8192+sizes.reduce((n,s)=>n+(s>512?Math.ceil(s/4096)*4096:0),0)
}

// ── Types de contenu servis par un serveur Web ─────────────────────────
const webTypes={html:'text/html',htm:'text/html',css:'text/css',txt:'text/plain',js:'application/javascript',json:'application/json',png:'image/png',gif:'image/gif',jpg:'image/jpeg',ico:'image/x-icon',svg:'image/svg+xml',ttf:'application/x-font-ttf',otf:'application/x-font-opentype',woff:'application/font-woff',woff2:'application/font-woff2',eot:'application/vnd.ms-fontobject',sfnt:'application/font-sfnt',xml:'text/xml',pdf:'application/pdf',zip:'application/zip',gz:'application/x-gzip'}
const webType=path=>webTypes[(path.match(/\.([^./]+)$/)||[])[1]]||'application/octet-stream'
// Un texte repart en texte ; une image garde ses octets.
const webBody=bytes=>plainBytes(bytes)??bytes
