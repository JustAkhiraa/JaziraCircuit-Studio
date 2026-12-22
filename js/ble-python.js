// Bluetooth LE en MicroPython : module bluetooth (ESP32 et Raspberry Pi Pico W), posé sur la radio de ble.js.
// Le programme reçoit ses événements par irq(), comme sur la carte. La bibliothèque aioble n'est pas imitée.
const bleModules=['bluetooth','ubluetooth']
function bleModule(name,vm,fn,getRun){
 if(!bleModules.includes(name)||typeof bleNode!=='function')return null
 const V=PYMINI.valeurs,S=vm.pyRadio??={on:false,handler:null,data:[],answer:[],conns:new Map(),uuid:null,rx:256}
 const oops=(text,l,kind='OSError')=>{throw new V.Erreur(text,l,kind)}
 const lost=l=>oops('[Errno 128] ENOTCONN · Cette liaison n’existe plus.',l),none=x=>!x||x.t==='none'
 const int=(x,l,what='un nombre entier')=>{if(x?.t!=='int'&&x?.t!=='bool')oops('Il faut '+what+'.',l,'TypeError');return V.num(x)}
 const bytes=(x,l)=>x?.t==='bytes'?x.v.slice():x?.t==='str'?V.utf8Octets(x.v):oops('Il faut des octets : bytes, bytearray ou b"…".',l,'TypeError')
 const seq=(x,l)=>x?.t==='tuple'||x?.t==='list'?x.v:oops('Un service s’écrit (UUID, ((UUID, drapeaux),)). N’oublie pas la virgule d’un tuple à un seul élément.',l,'TypeError')
 const uuidOf=(x,l)=>{try{if(x?.t==='objet'){const [text,bits]=getRun().appeler(S.texte,[x]).v;return {text:text.v,bits:bits.v}}return bleUuid(x?.t==='bytes'?bleUuidFrom(x.v).text:x?.v)}catch(e){if(e instanceof V.Erreur)throw e;oops(e.message,l,'ValueError')}}
 const uuidPy=u=>getRun().appeler(S.uuid,[u.bits===16?V.Ent(parseInt(u.text.slice(4,8),16)):V.Str(u.text)])
 const mac=n=>V.Oct(macBytes(n.mac)),kind=n=>V.Ent(+n.random)
 function radio(l,off=false){
  if(!bleBoards[vm.model])oops('no module named \'bluetooth\' · Cette carte n’a pas de Bluetooth LE. Choisis un ESP32 (sauf les S2 et P4) ou un Pico W.',l,'ImportError')
  if(!S.on&&!off)oops('[Errno 19] ENODEV · Allume d’abord la radio : ble.active(True).',l)
  vm.pyBle=true;const node=bleOf(vm);node.manual=true;return node
 }
 // Un événement appelle la fonction donnée à irq(), avec son numéro et ses valeurs.
 const tell=(node,t,event,values)=>bleTell(node,t,()=>{if(S.handler)getRun().appeler(S.handler,[V.Ent(event),V.Tup(values())])})
 const link=(node,x,l)=>{const k=S.conns.get(int(x,l));return k?.up?k:lost(l)}
 function hooks(node){
  node.hook={
   connect(k,t){S.conns.set(k.id,k);tell(node,t,1,()=>[V.Ent(k.id),kind(k.central),mac(k.central)])},
   mtu(k,mtu,t){tell(node,t,21,()=>[V.Ent(k.id),V.Ent(mtu)])},
   disconnect(k,why,t){tell(node,t,2,()=>[V.Ent(k.id),kind(k.central),mac(k.central)])},
   read(c,k,t){tell(node,t,4,()=>[V.Ent(k.id),V.Ent(c.handle)])},
   write(c,k,t){tell(node,t,3,()=>[V.Ent(k.id),V.Ent(c.handle)])}
  }
 }
 const lan=()=>lanOf(vm),now=()=>netClock(vm)
 const acts={
  active(l,x){
   const node=radio(l,true)
   if(none(x))return V.Bool(S.on)
   if(V.vrai(x)&&!S.on){S.on=true;hooks(node)}
   else if(!V.vrai(x)&&S.on){S.on=false;bleOff(lan(),node.owner,now());S.conns.clear()}
   return V.Bool(S.on)
  },
  irq(l,h){S.handler=none(h)?null:h;return V.Nul},
  lire(l,key){
   const node=radio(l)
   switch(key.v){
    case 'mac':return V.Tup([V.Ent(0),mac(node)])
    case 'mtu':return V.Ent(node.mtu)
    case 'gap_name':return V.Oct(V.utf8Octets(node.gap||'MPY'))
    case 'rxbuf':return V.Ent(S.rx)
    case 'addr_mode':return V.Ent(0)
   }
   oops('config() ne connaît pas « '+key.v+' ». Réglages imités : mac, mtu, gap_name, rxbuf, addr_mode.',l,'ValueError')
  },
  regler(l,key,x){
   const node=radio(l)
   if(key.v==='mtu'){const v=int(x,l);if(v<23||v>517)oops('[Errno 22] EINVAL · mtu va de 23 à 517.',l);node.mtu=v}
   else if(key.v==='gap_name')node.gap=x.t==='str'?x.v:bleText(bytes(x,l))
   else if(key.v==='rxbuf')S.rx=int(x,l)
   else if(['bond','mitm','le_secure','io','addr_mode'].includes(key.v))node.notes.add('L’appairage et les adresses privées ne sont pas imités : « '+key.v+' » est sans effet.')
   else oops('config() ne connaît pas « '+key.v+' ».',l,'ValueError')
   return V.Nul
  },
  annoncer(l,every,data,answer,connectable){
   const node=radio(l)
   if(none(every)){bleStop(lan(),node,now());return V.Nul}
   for(const [k,x] of [['data',data],['answer',answer]])if(!none(x)){const b=bytes(x,l);if(b.length>31)oops('[Errno 22] EINVAL · Une annonce porte 31 octets au plus. Ici : '+b.length+'. Mets une partie dans resp_data.',l);S[k]=b}
   if(node.links.length>=3)oops('[Errno 12] ENOMEM · Trop d’appareils reliés.',l)
   node.name=bleRead([...S.data,...S.answer]).name||node.gap||''
   bleStart(lan(),node,{data:S.data,answer:S.answer.length?S.answer:null,every:Math.max(20,int(every,l)/1000),connectable:V.vrai(connectable),scannable:V.vrai(connectable)||S.answer.length>0},now())
   return V.Nul
  },
  chercher(l,ms,every,window,active){
   const node=radio(l)
   if(none(ms)){bleScanStop(lan(),node,now());return V.Nul}
   if(node.scan)bleScanStop(lan(),node,now())
   const t=now(),d=int(ms,l)
   bleScanStart(lan(),node,{until:d?t+d:Infinity,interval:int(every,l)/1000,window:int(window,l)/1000,active:V.vrai(active),again:true,
    found:r=>{const send=(type,b)=>tell(node,r.t,5,()=>[V.Ent(+r.random),V.Oct(macBytes(r.mac)),V.Ent(type),V.Ent(r.rssi),V.Oct(b)]);send(r.connectable?0:r.scannable?2:3,r.data);if(r.answer)send(4,r.answer)},
    done:u=>tell(node,u,6,()=>[])},t)
   return V.Nul
  },
  relier(l,type,addr,ms){
   const node=radio(l),b=bytes(addr,l),t=now();if(b.length!==6)oops('Une adresse Bluetooth a 6 octets.',l,'ValueError')
   if(node.want)oops('[Errno 114] EALREADY · Une connexion est déjà en cours.',l)
   bleConnect(lan(),node,macText(b),t,t+int(ms,l),(u,k)=>{
    if(!k)return tell(node,u,8,()=>[V.Ent(65535),V.Ent(255),V.Oct([0,0,0,0,0,0])])
    S.conns.set(k.id,k)
    k.on={down:(q,why,v)=>tell(node,v,8,()=>[V.Ent(k.id),kind(k.peer),mac(k.peer)]),notify:(c,data,confirm,v)=>tell(node,v,confirm?19:18,()=>[V.Ent(k.id),V.Ent(c.handle),V.Oct(data.slice())])}
    tell(node,u,7,()=>[V.Ent(k.id),kind(k.peer),mac(k.peer)])
   })
   return V.Nul
  },
  couper(l,id){const node=radio(l),k=S.conns.get(int(id,l));if(!k?.up)return V.Bool(false);bleClose(lan(),k,node,now());return V.Bool(true)},
  services(l,list){
   const node=radio(l),out=[]
   node.services=[];node.handles=15
   for(const s of seq(list,l)){
    const [u,chars]=seq(s,l),handles=[],made=[]
    for(const c of seq(chars,l)){
     const [cu,flags,extra]=seq(c,l),props=int(flags,l),descs=none(extra)?[]:seq(extra,l).map(d=>({uuid:uuidOf(seq(d,l)[0],l),value:[]}))
     if(props&48&&!descs.some(d=>bleSame(d.uuid,'2902')))descs.unshift({uuid:bleUuid('2902'),value:[0,0],own:true})
     made.push({uuid:uuidOf(cu,l),props:props&63,value:[],descs,max:20})
    }
    bleAdd(node,{uuid:uuidOf(u,l),chars:made})
    for(const c of made){handles.push(V.Ent(c.handle));for(const d of c.descs)if(!d.own)handles.push(V.Ent(d.handle))}
    out.push(V.Tup(handles))
   }
   return V.Tup(out)
  },
  valeur(l,h,data,send){
   const node=radio(l),c=bleAttr(node,int(h,l));if(!c)oops('[Errno 22] EINVAL · Aucune caractéristique ne porte le numéro '+h.v+'. Il vient de gatts_register_services().',l)
   if(none(data)){const v=c.value.slice();if(c.append)c.value=[];return V.Oct(v)}
   c.value=bytes(data,l);c.max=Math.max(c.max||20,c.value.length)
   if(V.vrai(send))for(const k of node.links)if(k.peer===node){const s=k.subs.get(c.handle)||0;if(s)bleSend(lan(),node,c,k,c.value,!(s&1),now())}
   return V.Ent(c.value.length)
  },
  tampon(l,h,size,append){const c=bleAttr(radio(l),int(h,l));if(!c)oops('[Errno 22] EINVAL',l);c.max=int(size,l);c.append=V.vrai(append);return V.Nul},
  avertir(l,id,h,data,confirm){
   const node=radio(l),k=link(node,id,l),c=bleAttr(node,int(h,l));if(!c)oops('[Errno 22] EINVAL · Numéro de caractéristique inconnu.',l)
   bleSend(lan(),node,c,k,none(data)?c.value:bytes(data,l),V.vrai(confirm),now(),v=>tell(node,v,20,()=>[id,h,V.Ent(0)]));return V.Nul
  },
  decouvrir(l,what,id,a,b,u){
   const node=radio(l),k=link(node,id,l),want=none(u)?null:uuidOf(u,l),from=none(a)?0:int(a,l),to=none(b)?65535:int(b,l),t=now()
   const list=what.v==='service'?k.peer.services:what.v==='caracteristique'?k.peer.services.flatMap(s=>s.chars):k.peer.services.flatMap(s=>s.chars.flatMap(c=>c.descs))
   const got=list.filter(x=>x.handle>=from&&x.handle<=to&&(!want||bleSame(x.uuid,want))),done={service:10,caracteristique:12,descripteur:14}[what.v]
   bleDiscover(lan(),k,got.length,t,(v,ok)=>{
    if(ok)for(const x of got)tell(node,v,done-1,()=>what.v==='service'?[id,V.Ent(x.handle),V.Ent(x.last),uuidPy(x.uuid)]:what.v==='caracteristique'?[id,V.Ent(x.descs.at(-1)?.handle||x.handle),V.Ent(x.handle),V.Ent(x.props),uuidPy(x.uuid)]:[id,V.Ent(x.handle),uuidPy(x.uuid)])
    tell(node,v,done,()=>[id,V.Ent(ok?0:7)])
   });return V.Nul
  },
  demander(l,id,h){const node=radio(l),k=link(node,id,l);bleGet(lan(),k,int(h,l),now(),(v,r)=>{if(r.bytes)tell(node,v,15,()=>[id,h,V.Oct(r.bytes)]);tell(node,v,16,()=>[id,h,V.Ent(r.error?256+r.error:0)])});return V.Nul},
  ecrire(l,id,h,data,mode){const node=radio(l),k=link(node,id,l),answer=int(mode,l)===1;blePut(lan(),k,int(h,l),bytes(data,l),answer,now(),(v,r)=>{if(answer)tell(node,v,17,()=>[id,h,V.Ent(r.error?256+r.error:0)])});return V.Nul},
  taille(l,id){const node=radio(l),k=link(node,id,l);k.ask=node.mtu;lan().at(bleSlot(k,bleSlot(k,now())),v=>{if(k.up)bleAgree(lan(),k,v)});return V.Nul}
 }
 const natives={
  _ble:fn('_ble',([op,...args],_,l)=>acts[op.v](l,...args)),
  _uuid:fn('_uuid',([x],_,l)=>{const u=uuidOf(x,l);return V.Tup([V.Str(u.text),V.Ent(u.bits),V.Oct(bleUuidBytes(u))])}),
  _relie_uuid:fn('_relie_uuid',([cls,text])=>{S.uuid=cls;S.texte=text})
 }
 return {vars:natives,source:blePython}
}
const blePython=`FLAG_BROADCAST = 0x01
FLAG_READ = 0x02
FLAG_WRITE_NO_RESPONSE = 0x04
FLAG_WRITE = 0x08
FLAG_NOTIFY = 0x10
FLAG_INDICATE = 0x20
class UUID:
    def __init__(self, valeur):
        self._t, self._n, self._b = _uuid(valeur)
    def __eq__(self, autre):
        return isinstance(autre, UUID) and self._t == autre._t
    def __hash__(self):
        return hash(self._t)
    def __bytes__(self):
        return self._b
    def __len__(self):
        return len(self._b)
    def __repr__(self):
        return "UUID(0x" + self._t[4:8] + ")" if self._n == 16 else "UUID('" + self._t + "')"
_relie_uuid(UUID, lambda u: (u._t, u._n))
class BLE:
    def active(self, actif=None):
        return _ble("active", actif)
    def config(self, nom=None, **reglages):
        if nom is not None:
            return _ble("lire", nom)
        for cle in reglages:
            _ble("regler", cle, reglages[cle])
    def irq(self, handler=None, trigger=None):
        _ble("irq", handler)
    def gap_advertise(self, interval_us, adv_data=None, resp_data=None, connectable=True):
        _ble("annoncer", interval_us, adv_data, resp_data, connectable)
    def gap_scan(self, duration_ms, interval_us=1280000, window_us=11250, active=False):
        _ble("chercher", duration_ms, interval_us, window_us, active)
    def gap_connect(self, addr_type, addr, scan_duration_ms=2000, min_conn_interval_us=None, max_conn_interval_us=None):
        _ble("relier", addr_type, addr, scan_duration_ms)
    def gap_disconnect(self, conn_handle):
        return _ble("couper", conn_handle)
    def gatts_register_services(self, services):
        return _ble("services", services)
    def gatts_read(self, handle):
        return _ble("valeur", handle, None, False)
    def gatts_write(self, handle, data, send_update=False):
        return _ble("valeur", handle, data, send_update)
    def gatts_set_buffer(self, handle, len, append=False):
        _ble("tampon", handle, len, append)
    def gatts_notify(self, conn_handle, handle, data=None):
        _ble("avertir", conn_handle, handle, data, False)
    def gatts_indicate(self, conn_handle, handle, data=None):
        _ble("avertir", conn_handle, handle, data, True)
    def gattc_discover_services(self, conn_handle, uuid=None):
        _ble("decouvrir", "service", conn_handle, None, None, uuid)
    def gattc_discover_characteristics(self, conn_handle, start_handle, end_handle, uuid=None):
        _ble("decouvrir", "caracteristique", conn_handle, start_handle, end_handle, uuid)
    def gattc_discover_descriptors(self, conn_handle, start_handle, end_handle):
        _ble("decouvrir", "descripteur", conn_handle, start_handle, end_handle, None)
    def gattc_read(self, conn_handle, value_handle):
        _ble("demander", conn_handle, value_handle)
    def gattc_write(self, conn_handle, value_handle, data, mode=0):
        _ble("ecrire", conn_handle, value_handle, data, mode)
    def gattc_exchange_mtu(self, conn_handle):
        _ble("taille", conn_handle)
`
