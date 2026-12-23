// Fichiers en Python : open() et le module os, sur la mémoire de la carte (files.js).
// Les programmes du projet (main.py, boot.py…) y figurent aussi, comme sur une vraie carte.
const fileModules=['os','uos']

function pyDisk(vm,sources){
 const vol=()=>diskVolume(flashHost(vm)),linux=typeof noAnalog!=='undefined'&&(noAnalog.has(vm.model)||/^(?:bone|green)$/.test(vm.model||''))
 const at=n=>{let p='/'+String(n);p=p.replace(/\/\.(?=\/|$)/g,'').replace(/\/{2,}/g,'/');if(p.length>1)p=p.replace(/\/$/,'');return diskFind(vol(),p)}
 const code=n=>{const k=at(n).slice(1);return Object.hasOwn(sources,k)&&k.endsWith('.py')&&!vol().files.has('/'+k)?k:null}
 const bytes=n=>vol().files.get(at(n))?.data??(code(n)?rawBytes(sources[code(n)]):undefined)
 function put(n,data){
  const v=vol(),p=at(n),up=parentOf(p)
  if(!diskPath(p))throw Error('[Errno 22] Nom de fichier refusé : '+n)
  if(v.dirs.has(p))throw Error('[Errno 21] '+n+' est un dossier')
  if(!linux&&v.kind!=='spiffs'&&up!=='/'&&!v.dirs.has(up))throw Error('[Errno 2] Le dossier '+up+' n’existe pas : crée-le avec os.mkdir()')
  v.kind??='littlefs';diskPut(v,p,data,fsTime(vm));vm.dirty=true
 }
 const table=new Proxy({},{
  has:(_,n)=>bytes(n)!==undefined,
  get:(_,n)=>{if(typeof n!=='string')return undefined;const b=bytes(n);return b===undefined?undefined:webBody(b)},
  set:(_,n,text)=>{put(n,rawBytes(text));return true}
 })
 return {vol,at,code,bytes,put,table}
}
function filesModule(name,vm,fn,n,sources){
 if(!fileModules.includes(name))return null
 const V=PYMINI.valeurs,d=vm.pyDisk??=pyDisk(vm,sources),v=()=>d.vol(),text=(x,l)=>{if(x?.t!=='str')throw new V.Erreur('Un nom de fichier est attendu.',l,'TypeError');return x.v}
 const missing=x=>Error('[Errno 2] ENOENT : '+x+' n’existe pas'),save=()=>{v().kind??='littlefs';diskStore(v());vm.dirty=true}
 const names=x=>{const dir=d.at(x);if(dir!=='/'&&!v().dirs.has(dir))throw missing(x);const own=dir==='/'?Object.keys(sources).filter(k=>k.endsWith('.py')&&!v().files.has('/'+k)):[];return [...own,...diskList(v(),dir).map(p=>v().kind==='spiffs'?p.slice(1):baseOf(p))]}
 const isDir=x=>d.at(x)==='/'||v().dirs.has(d.at(x)),keep=p=>{for(let k=parentOf(p);k!=='/';k=parentOf(k))v().dirs.add(k)}
 const remove=fn('remove',([a],_,l)=>{const x=text(a,l),p=d.at(x);if(!v().files.has(p)){if(d.code(x))throw Error('Le programme '+x+' s’efface dans « Fichiers du programme ».');throw missing(x)}v().files.delete(p);keep(p);save()})
 return {vars:{
  _noms:fn('_noms',([a],_,l)=>V.Lst(names(a?.t==='str'?a.v:'/').map(V.Str))),
  _dossier:fn('_dossier',([a],_,l)=>V.Bool(isDir(text(a,l)))),
  _taille:fn('_taille',([a],_,l)=>{const x=text(a,l),b=d.bytes(x);if(b===undefined&&!isDir(x))throw missing(x);return V.Ent(b===undefined?0:b.length)}),
  _date:fn('_date',([a],_,l)=>V.Ent(v().files.get(d.at(text(a,l)))?.t||0)),
  _existe:fn('_existe',([a],_,l)=>{const x=text(a,l);return V.Bool(d.bytes(x)!==undefined||isDir(x))}),
  _place:fn('_place',()=>V.Ent(Math.max(0,Math.floor((2097152-diskUsed(v()))/4096)))),
  remove,unlink:remove,
  mkdir:fn('mkdir',([a],_,l)=>{const x=text(a,l),p=d.at(x),up=parentOf(p);if(!diskPath(p))throw Error('[Errno 22] Nom refusé : '+x);if(isDir(x)||d.bytes(x)!==undefined)throw Error('[Errno 17] EEXIST : '+x+' existe déjà');if(up!=='/'&&!v().dirs.has(up))throw missing(up);v().dirs.add(p);save()}),
  rmdir:fn('rmdir',([a],_,l)=>{const x=text(a,l),p=d.at(x);if(!v().dirs.has(p))throw missing(x);if(diskList(v(),p).length)throw Error('[Errno 39] Le dossier '+x+' n’est pas vide');v().dirs.delete(p);save()}),
  rename:fn('rename',([a,b],_,l)=>{const x=text(a,l),from=d.at(x),to=d.at(text(b,l)),f=v().files.get(from);if(!f)throw missing(x);if(!diskPath(to)||parentOf(to)!=='/'&&!v().dirs.has(parentOf(to)))throw missing(parentOf(to));v().files.delete(from);v().files.set(to,f);keep(from);save()}),
  getcwd:fn('getcwd',()=>V.Str('/')),sync:fn('sync',()=>{}),
  urandom:fn('urandom',([k],_,l)=>V.Oct(Array.from({length:n(k,l)},()=>vm.call('random',[0,256]))))
 },source:osSource}
}
const osSource=`
def listdir(chemin='/'):
    return _noms(chemin)
def ilistdir(chemin='/'):
    base = chemin if chemin.endswith('/') else chemin + '/'
    return [(x, 0x4000, 0, 0) if _dossier(base + x) else (x, 0x8000, 0, _taille(base + x)) for x in _noms(chemin)]
def stat(chemin):
    t = _taille(chemin)
    d = _date(chemin)
    return (0x4000 if _dossier(chemin) else 0x8000, 0, 0, 0, 0, 0, t, d, d, d)
def statvfs(chemin='/'):
    libre = _place()
    return (4096, 4096, 512, libre, libre, 0, 0, 0, 0, 255)
class _Chemin:
    def exists(self, x):
        return _existe(x)
    def isfile(self, x):
        return _existe(x) and not _dossier(x)
    def isdir(self, x):
        return _dossier(x)
    def getsize(self, x):
        return _taille(x)
    def basename(self, x):
        return x.split('/')[-1]
    def join(self, a, b):
        return b if b.startswith('/') else (a if a.endswith('/') else a + '/') + b
path = _Chemin()
`
