// MicroPython (suite de micropython.js) : I²C et SPI octet par octet, minuteries, struct, binascii, framebuf et ssd1306.
// Les trames partent sur les broches comme celles du C++ : l'analyseur les lit, et l'écran ne montre que ce qu'il reçoit.
const microModules=['struct','ustruct','binascii','ubinascii','framebuf','ssd1306']
const microBytes=(V,x,l,what='des octets')=>{
 if(x?.t==='bytes')return x.v
 if(x?.t==='str')return V.utf8Octets(x.v)
 throw new V.Erreur('Il faut '+what+' : bytes, bytearray ou b"…".',l,'TypeError')
}
// Broches d'office de I2C(0) et I2C(1), d'après la documentation de MicroPython.
function microWire(model,id){
 if(/^pico/.test(model))return id===1?[6,7]:[4,5]
 if(/^esp(38)?$/.test(model))return id===1?[26,25]:[19,18]
 return (typeof wirePins==='undefined'?null:wirePins[model])||[21,22]
}
function microHardware(vm,fn,n,getRun){
 const V=PYMINI.valeurs,hw=(call,args)=>vm.call(call,args)
 const missing=l=>{throw new V.Erreur('[Errno 19] ENODEV · Personne ne répond à cette adresse. Vérifie SDA, SCL, l’alimentation et scan().',l,'OSError')}
 const bus=(sda,scl,hz,l)=>{vm.wire=[n(sda,l),n(scl,l)];vm.wireHz=Math.max(1000,Math.min(5e6,n(hz,l)));vm.wireFree=true}
 const place=(reg,size,l)=>{const r=n(reg,l);return n(size,l)===16?[r>>8&255,r&255]:[r&255]}
 const send=(address,bytes,stop,l)=>{
  if(address<0||address>127)throw new V.Erreur('Une adresse I²C va de 0x00 à 0x7F.',l,'ValueError')
  hw('Wire.beginTransmission',[address]);vm.tx.push(...bytes)
  const r=hw('Wire.endTransmission',[+stop])
  if(r===2||r===4)missing(l)
  return r===3?0:bytes.length
 }
 const read=(address,count,stop,l)=>{
  const got=hw('Wire.requestFrom',[address,count,+stop])
  if(!got)missing(l)
  const out=vm.rxWire.slice(0,count);vm.rxWire=[]
  while(out.length<count)out.push(255)
  return out
 }
 const timers=vm.pyTimers??=new Map()
 return {
  _bus_defaut:fn('_bus_defaut',([id],_,l)=>V.Tup(microWire(vm.model||'',n(id,l)).map(V.Ent))),
  // Créer I2C() reprend les broches du bus, même après un Pin() sur l'une d'elles.
  _bus_ouvrir:fn('_bus_ouvrir',([sda,scl],_,l)=>{if(vm.mux)muxOpen(vm,'I2C',{SDA:n(sda,l),SCL:n(scl,l)})}),
  // SoftI2C : bus fait par le programme, permis sur toutes les broches.
  _bus_doux:fn('_bus_doux',([sda,scl],_,l)=>{(vm.softWire??=new Set()).add(n(sda,l)+','+n(scl,l))}),
  _bus_ecrire:fn('_bus_ecrire',([sda,scl,hz,address,data,stop],_,l)=>{
   bus(sda,scl,hz,l);const bytes=data.t==='list'||data.t==='tuple'?data.v.flatMap(x=>microBytes(V,x,l)):microBytes(V,data,l)
   return V.Ent(send(n(address,l),bytes,V.vrai(stop),l))
  }),
  _bus_lire:fn('_bus_lire',([sda,scl,hz,address,count,stop],_,l)=>{bus(sda,scl,hz,l);return V.Oct(read(n(address,l),n(count,l),V.vrai(stop),l))}),
  _bus_ecrire_mem:fn('_bus_ecrire_mem',([sda,scl,hz,address,reg,data,size],_,l)=>{bus(sda,scl,hz,l);send(n(address,l),[...place(reg,size,l),...microBytes(V,data,l)],true,l)}),
  _bus_lire_mem:fn('_bus_lire_mem',([sda,scl,hz,address,reg,count,size],_,l)=>{bus(sda,scl,hz,l);send(n(address,l),place(reg,size,l),false,l);return V.Oct(read(n(address,l),n(count,l),true,l))}),
  _remplir:fn('_remplir',([to,from],_,l)=>{
   if(to?.t!=='bytes'||!to.change)throw new V.Erreur('Il faut un bytearray pour recevoir la lecture.',l,'TypeError')
   from.v.forEach((x,i)=>{if(i<to.v.length)to.v[i]=x})
  }),
  _spi_ouvrir:fn('_spi_ouvrir',([id,hz,sck,miso,mosi],_,l)=>{
   let pins=[sck,miso,mosi].map(x=>n(x,l))
   if(pins[0]<0&&/^esp(38)?$/.test(vm.model||''))pins=n(id,l)===2?[18,19,23]:[14,12,13]
   hw('SPI.begin',pins[0]<0?[]:pins);hw('SPI.setFrequency',[n(hz,l)])
  }),
  _spi:fn('_spi',([data],_,l)=>V.Oct(microBytes(V,data,l).map(x=>hw('SPI.transfer',[x])&255))),
  _minuterie:fn('_minuterie',([id,period,repeat,callback,self],_,l)=>{
   const old=timers.get(n(id,l)),ms=n(period,l);old?.stop()
   if(ms<=0)throw new V.Erreur('La période d’une minuterie doit être positive.',l,'ValueError')
   if(callback.t!=='none')timers.set(n(id,l),vm.addTimer(ms,V.vrai(repeat),()=>getRun().appeler(callback,[self])))
  }),
  _minuterie_fin:fn('_minuterie_fin',([id],_,l)=>{timers.get(n(id,l))?.stop();timers.delete(n(id,l))}),
  _garde:fn('_garde',([ms],_,l)=>{hw('wdt_enable',[n(ms,l)])}),
  _garde_nourrir:fn('_garde_nourrir',()=>{hw('wdt_reset',[])}),
  reset:fn('reset',()=>{vm.restart='machine.reset()';vm.wake=Math.max(vm.wake,vm.now)+1}),
  soft_reset:fn('soft_reset',()=>{vm.restart='machine.soft_reset()';vm.wake=Math.max(vm.wake,vm.now)+1}),
  unique_id:fn('unique_id',()=>V.Oct(typeof macOf==='function'&&typeof netStation==='function'&&/^esp/.test(vm.model||'')?macOf({ssid:netOwner(vm)}).split(':').map(x=>parseInt(x,16)):[0xE6,0x61,0x40,0x31,0x07,0x1B,0x5C,0x21]))
 }
}
const microHardwareSource=`
class I2C:
    def __init__(self, id=0, scl=None, sda=None, freq=400000, timeout=50000):
        broches = _bus_defaut(id if id == 1 else 0)
        self._sda = broches[0] if sda is None else _id_de(sda)
        self._scl = broches[1] if scl is None else _id_de(scl)
        self._hz = freq
        _bus_ouvrir(self._sda, self._scl)
    def init(self, scl=None, sda=None, freq=400000):
        if scl is not None:
            self._scl = _id_de(scl)
        if sda is not None:
            self._sda = _id_de(sda)
        self._hz = freq
        _bus_ouvrir(self._sda, self._scl)
    def deinit(self):
        pass
    def scan(self):
        return _scan(self._sda, self._scl)
    def writeto(self, addr, buf, stop=True):
        return _bus_ecrire(self._sda, self._scl, self._hz, addr, buf, stop)
    def writevto(self, addr, vector, stop=True):
        return _bus_ecrire(self._sda, self._scl, self._hz, addr, vector, stop)
    def readfrom(self, addr, nbytes, stop=True):
        return _bus_lire(self._sda, self._scl, self._hz, addr, nbytes, stop)
    def readfrom_into(self, addr, buf, stop=True):
        _remplir(buf, _bus_lire(self._sda, self._scl, self._hz, addr, len(buf), stop))
    def writeto_mem(self, addr, memaddr, buf, addrsize=8):
        _bus_ecrire_mem(self._sda, self._scl, self._hz, addr, memaddr, buf, addrsize)
    def readfrom_mem(self, addr, memaddr, nbytes, addrsize=8):
        return _bus_lire_mem(self._sda, self._scl, self._hz, addr, memaddr, nbytes, addrsize)
    def readfrom_mem_into(self, addr, memaddr, buf, addrsize=8):
        _remplir(buf, _bus_lire_mem(self._sda, self._scl, self._hz, addr, memaddr, len(buf), addrsize))

class SoftI2C(I2C):
    def __init__(self, scl, sda, freq=400000, timeout=50000):
        _bus_doux(_id_de(sda), _id_de(scl))
        super().__init__(0, scl, sda, freq)

class SPI:
    MSB = 0
    LSB = 1
    CONTROLLER = 0
    def __init__(self, id=1, baudrate=1000000, polarity=0, phase=0, bits=8, firstbit=0, sck=None, mosi=None, miso=None):
        self._id = id
        self.init(baudrate, polarity, phase, bits, firstbit, sck, mosi, miso)
    def init(self, baudrate=1000000, polarity=0, phase=0, bits=8, firstbit=0, sck=None, mosi=None, miso=None):
        _spi_ouvrir(self._id, baudrate, -1 if sck is None else _id_de(sck), -1 if miso is None else _id_de(miso), -1 if mosi is None else _id_de(mosi))
    def deinit(self):
        pass
    def write(self, buf):
        _spi(buf)
    def read(self, nbytes, write=0):
        return _spi(bytes([write]) * nbytes)
    def readinto(self, buf, write=0):
        _remplir(buf, _spi(bytes([write]) * len(buf)))
    def write_readinto(self, write_buf, read_buf):
        _remplir(read_buf, _spi(write_buf))

SoftSPI = SPI

class Timer:
    ONE_SHOT = 0
    PERIODIC = 1
    _suivant = -100
    def __init__(self, id=-1, mode=1, period=-1, freq=None, callback=None):
        if id == -1:
            Timer._suivant = Timer._suivant - 1
            id = Timer._suivant
        self._id = id
        if period != -1 or freq is not None:
            self.init(mode, period, freq, callback)
    def init(self, mode=1, period=-1, freq=None, callback=None):
        if freq is not None:
            period = 1000 / freq
        _minuterie(self._id, period, mode == 1, callback, self)
    def deinit(self):
        _minuterie_fin(self._id)

class WDT:
    def __init__(self, id=0, timeout=5000):
        _garde(timeout)
    def feed(self):
        _garde_nourrir()
`
// Une lettre de struct : taille, signe. L'alignement naturel vaut pour « @ » et sans préfixe.
const structSizes={x:1,b:1,B:1,'?':1,c:1,h:2,H:2,i:4,I:4,l:4,L:4,q:8,Q:8,f:4,d:8,s:1}
function structPlan(V,fmt,l){
 const m=/^([@=<>!]?)((?:\s*\d*[xbB?chHiIlLqQfds])*)\s*$/.exec(fmt)
 if(!m)throw new V.Erreur('Format de struct inconnu : « '+fmt+' ».',l,'ValueError')
 const little=m[1]!=='>'&&m[1]!=='!',native=!m[1]||m[1]==='@',items=[];let at=0
 for(const [,count,kind] of m[2].matchAll(/(\d*)([a-zA-Z?])/g)){
  const size=structSizes[kind],times=count===''?1:+count
  if(times>65536)throw new V.Erreur('Format de struct trop long.',l,'ValueError')
  if(native&&size>1)at=Math.ceil(at/size)*size
  if(kind==='s'){items.push({kind,at,size:times});at+=times;continue}
  for(let i=0;i<times;i++){if(kind!=='x')items.push({kind,at,size});at+=size}
 }
 return {items,size:at,little}
}
function microModule(name,vm,fn,n){
 if(!microModules.includes(name))return null
 const V=PYMINI.valeurs,E=(m,l,c='ValueError')=>{throw new V.Erreur(m,l,c)}
 if(name==='struct'||name==='ustruct'){
  const pack=(fmt,values,l)=>{
   const p=structPlan(V,fmt.v,l),view=new DataView(new ArrayBuffer(p.size))
   if(values.length!==p.items.length)E('struct : '+p.items.length+' valeur(s) attendue(s), '+values.length+' reçue(s).',l)
   p.items.forEach((it,i)=>{
    const x=values[i]
    if(it.kind==='s'){const b=microBytes(V,x,l);for(let k=0;k<Math.min(b.length,it.size);k++)view.setUint8(it.at+k,b[k]);return}
    if(it.kind==='c'){view.setUint8(it.at,microBytes(V,x,l)[0]);return}
    const v=n(x,l)
    if(it.kind==='f')view.setFloat32(it.at,v,p.little)
    else if(it.kind==='d')view.setFloat64(it.at,v,p.little)
    else{const b=BigInt.asUintN(it.size*8,BigInt(Math.trunc(v)));for(let k=0;k<it.size;k++)view.setUint8(it.at+(p.little?k:it.size-1-k),Number(b>>BigInt(8*k)&255n))}
   })
   return [...new Uint8Array(view.buffer)]
  }
  const unpack=(fmt,bytes,at,l)=>{
   const p=structPlan(V,fmt.v,l)
   if(bytes.length-at<p.size)E('struct : il faut '+p.size+' octets, il y en a '+Math.max(0,bytes.length-at)+'.',l)
   const view=new DataView(Uint8Array.from(bytes.slice(at,at+p.size)).buffer)
   return V.Tup(p.items.map(it=>{
    if(it.kind==='s'||it.kind==='c')return V.Oct(bytes.slice(at+it.at,at+it.at+it.size))
    if(it.kind==='f')return V.Flo(view.getFloat32(it.at,p.little))
    if(it.kind==='d')return V.Flo(view.getFloat64(it.at,p.little))
    let b=0n;for(let k=0;k<it.size;k++)b|=BigInt(view.getUint8(it.at+(p.little?k:it.size-1-k)))<<BigInt(8*k)
    const v=Number(/[bhilq]/.test(it.kind)?BigInt.asIntN(it.size*8,b):b)
    return it.kind==='?'?V.Bool(!!v):V.Ent(v)
   }))
  }
  return {vars:{
   calcsize:fn('calcsize',([f],_,l)=>V.Ent(structPlan(V,f.v,l).size)),
   pack:fn('pack',([f,...values],_,l)=>V.Oct(pack(f,values,l))),
   unpack:fn('unpack',([f,data],_,l)=>unpack(f,microBytes(V,data,l),0,l)),
   unpack_from:fn('unpack_from',([f,data,at],_,l)=>unpack(f,microBytes(V,data,l),at?n(at,l):0,l)),
   pack_into:fn('pack_into',([f,to,at,...values],_,l)=>{
    if(to?.t!=='bytes'||!to.change)E('pack_into() écrit dans un bytearray.',l,'TypeError')
    const out=pack(f,values,l),from=n(at,l);if(from<0||from+out.length>to.v.length)E('pack_into() : le tampon est trop petit.',l)
    out.forEach((x,i)=>{to.v[from+i]=x})
   })
  }}
 }
 if(name==='binascii'||name==='ubinascii'){
  const digits='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',ascii=s=>V.Oct([...s].map(c=>c.charCodeAt(0)))
  return {vars:{
   hexlify:fn('hexlify',([data,sep],_,l)=>ascii(microBytes(V,data,l).map(x=>x.toString(16).padStart(2,'0')).join(sep?V.texteLatin(microBytes(V,sep,l)):''))),
   unhexlify:fn('unhexlify',([data],_,l)=>{const s=V.texteLatin(microBytes(V,data,l));if(s.length%2||/[^0-9a-f]/i.test(s))E('unhexlify() veut un nombre pair de chiffres hexadécimaux.',l);return V.Oct(s.match(/../g)?.map(x=>parseInt(x,16))||[])}),
   b2a_base64:fn('b2a_base64',([data],named,l)=>{
    const b=microBytes(V,data,l);let out=''
    for(let i=0;i<b.length;i+=3){const x=b[i]<<16|(b[i+1]||0)<<8|(b[i+2]||0);out+=digits[x>>18]+digits[x>>12&63]+(i+1<b.length?digits[x>>6&63]:'=')+(i+2<b.length?digits[x&63]:'=')}
    return ascii(out+(named.newline&&!V.vrai(named.newline)?'':'\n'))
   }),
   a2b_base64:fn('a2b_base64',([data],_,l)=>{
    const s=V.texteLatin(microBytes(V,data,l)).replace(/[^A-Za-z0-9+/]/g,''),out=[]
    if(s.length%4===1)E('Texte base64 incorrect.',l)
    for(let i=0;i<s.length;i+=4){const q=[0,1,2,3].map(k=>Math.max(0,digits.indexOf(s[i+k]||'A'))),x=q[0]<<18|q[1]<<12|q[2]<<6|q[3];out.push(x>>16);if(i+2<s.length)out.push(x>>8);if(i+3<s.length)out.push(x)}
    return V.Oct(out)
   })
  }}
 }
 if(name==='ssd1306')return {source:ssd1306Source}
 // framebuf : trois rangements de points, ceux des petits écrans et des images 1 bit, et la couleur sur 16 bits.
 const frame=(f,l)=>{const [buf,w,h,kind,stride]=f.v;return {b:buf.v,w:w.v,h:h.v,k:kind.v,s:stride.v}}
 const put=(f,x,y,c)=>{
  if(x<0||y<0||x>=f.w||y>=f.h)return
  if(f.k===0){const i=(y>>3)*f.s+x,m=1<<(y&7);f.b[i]=c?f.b[i]|m:f.b[i]&~m}
  else if(f.k===1){const i=(y*f.s+x)*2;f.b[i]=c&255;f.b[i+1]=c>>8&255}
  else{const i=y*(f.s>>3)+(x>>3),m=f.k===3?128>>(x&7):1<<(x&7);f.b[i]=c?f.b[i]|m:f.b[i]&~m}
 }
 const get=(f,x,y)=>x<0||y<0||x>=f.w||y>=f.h?0:f.k===0?f.b[(y>>3)*f.s+x]>>(y&7)&1:f.k===1?f.b[(y*f.s+x)*2]|f.b[(y*f.s+x)*2+1]<<8:f.b[y*(f.s>>3)+(x>>3)]>>(f.k===3?7-(x&7):x&7)&1
 const line=(f,x0,y0,x1,y1,c)=>{
  const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;let e=dx+dy
  for(let guard=0;guard<20000;guard++){put(f,x0,y0,c);if(x0===x1&&y0===y1)return;const t=2*e;if(t>=dy){e+=dy;x0+=sx}if(t<=dx){e+=dx;y0+=sy}}
 }
 const area=(f,x,y,w,h,c)=>{for(let j=Math.max(0,y);j<Math.min(f.h,y+h);j++)for(let i=Math.max(0,x);i<Math.min(f.w,x+w);i++)put(f,i,j,c)}
 const ints=(args,l)=>args.map(x=>Math.trunc(n(x,l))),draw=(key,body)=>fn(key,([f,...args],named,l)=>body(frame(f,l),ints(args,l),l))
 return {source:framebufSource,vars:{
  _taille:fn('_taille',([buf,need],_,l)=>{if(buf?.t!=='bytes'||!buf.change)E('FrameBuffer() dessine dans un bytearray.',l,'TypeError');if(buf.v.length<n(need,l))E('Le tampon est trop petit : il faut '+n(need,l)+' octets.',l)}),
  _fb_point:fn('_fb_point',([f,x,y,c],_,l)=>{const F=frame(f,l),[X,Y]=ints([x,y],l);if(c.t==='none')return V.Ent(get(F,X,Y));put(F,X,Y,n(c,l))}),
  _fb_ligne:draw('_fb_ligne',(f,[x0,y0,x1,y1,c])=>line(f,x0,y0,x1,y1,c)),
  _fb_plein:draw('_fb_plein',(f,[x,y,w,h,c])=>area(f,x,y,w,h,c)),
  _fb_ellipse:draw('_fb_ellipse',(f,[cx,cy,rx,ry,c,full,mask])=>{
   const inside=(x,y)=>(rx?x*x/(rx*rx):x?2:0)+(ry?y*y/(ry*ry):y?2:0)<=1+.5/Math.max(1,rx,ry)
   for(let y=-ry;y<=ry;y++)for(let x=-rx;x<=rx;x++){
    if(!(mask&(y<=0?x>=0?1:2:x<0?4:8)))continue
    if(inside(x,y)&&(full||!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1)))put(f,cx+x,cy+y,c)
   }
  }),
  _fb_texte:fn('_fb_texte',([f,s,x,y,c],_,l)=>{
   const F=frame(f,l),[X,Y,C]=ints([x,y,c],l)
   ;[...V.ecrire(s)].forEach((ch,i)=>{const code=ch.charCodeAt(0);drawGlyph((a,b,v)=>put(F,a,b,v),X+i*8+1,Y,code<128?code:127,C,null,1)})
  }),
  _fb_defiler:draw('_fb_defiler',(f,[dx,dy])=>{
   for(let j=0;j<f.h;j++)for(let i=0;i<f.w;i++){const y=dy>0?f.h-1-j:j,x=dx>0?f.w-1-i:i;if(x-dx>=0&&x-dx<f.w&&y-dy>=0&&y-dy<f.h)put(f,x,y,get(f,x-dx,y-dy))}
  }),
  _fb_coller:fn('_fb_coller',([f,from,x,y,key],_,l)=>{const A=frame(f,l),B=frame(from,l),[X,Y,K]=ints([x,y,key],l);for(let j=0;j<B.h;j++)for(let i=0;i<B.w;i++){const c=get(B,i,j);if(c!==K)put(A,X+i,Y+j,c)}})
 }}
}
const framebufSource=`MONO_VLSB = 0
MVLSB = 0
RGB565 = 1
MONO_HLSB = 3
MONO_HMSB = 4
class FrameBuffer:
    def __init__(self, buffer, width, height, format, stride=None):
        if format not in (0, 1, 3, 4):
            raise ValueError('invalid format')
        pas = width if stride is None else stride
        if format >= 3:
            pas = (pas + 7) & ~7
        _taille(buffer, pas * ((height + 7) // 8) if format == 0 else pas * height * 2 if format == 1 else pas // 8 * height)
        self._f = (buffer, width, height, format, pas)
    def fill(self, c):
        _fb_plein(self._f, 0, 0, self._f[1], self._f[2], c)
    def pixel(self, x, y, c=None):
        return _fb_point(self._f, x, y, c)
    def hline(self, x, y, w, c):
        _fb_plein(self._f, x, y, w, 1, c)
    def vline(self, x, y, h, c):
        _fb_plein(self._f, x, y, 1, h, c)
    def line(self, x1, y1, x2, y2, c):
        _fb_ligne(self._f, x1, y1, x2, y2, c)
    def rect(self, x, y, w, h, c, f=False):
        if f:
            _fb_plein(self._f, x, y, w, h, c)
        elif w > 0 and h > 0:
            _fb_plein(self._f, x, y, w, 1, c)
            _fb_plein(self._f, x, y + h - 1, w, 1, c)
            _fb_plein(self._f, x, y, 1, h, c)
            _fb_plein(self._f, x + w - 1, y, 1, h, c)
    def fill_rect(self, x, y, w, h, c):
        _fb_plein(self._f, x, y, w, h, c)
    def ellipse(self, x, y, xr, yr, c, f=False, m=15):
        _fb_ellipse(self._f, x, y, xr, yr, c, f, m)
    def text(self, s, x, y, c=1):
        _fb_texte(self._f, s, x, y, c)
    def scroll(self, xstep, ystep):
        _fb_defiler(self._f, xstep, ystep)
    def blit(self, fbuf, x, y, key=-1, palette=None):
        _fb_coller(self._f, fbuf._f, x, y, key)
`
// Le module ssd1306 du studio : mêmes noms que celui qu'on copie sur la carte. Un fichier ssd1306.py du projet passe avant lui.
const ssd1306Source=`import framebuf as _framebuf
class SSD1306(_framebuf.FrameBuffer):
    def __init__(self, width, height, external_vcc=False):
        self.width = width
        self.height = height
        self.external_vcc = external_vcc
        self.pages = height // 8
        self.buffer = bytearray(self.pages * width)
        super().__init__(self.buffer, width, height, _framebuf.MONO_VLSB)
        self.init_display()
    def init_display(self):
        pompe = 0x10 if self.external_vcc else 0x14
        ponts = 0x02 if self.height == 32 else 0x12
        for c in (0xAE, 0x20, 0x00, 0x40, 0xA1, 0xA8, self.height - 1, 0xC8, 0xD3, 0x00, 0xDA, ponts, 0xD5, 0x80, 0xD9, 0xF1, 0xDB, 0x30, 0x81, 0xFF, 0xA4, 0xA6, 0x8D, pompe, 0xAF):
            self.write_cmd(c)
        self.fill(0)
        self.show()
    def poweroff(self):
        self.write_cmd(0xAE)
    def poweron(self):
        self.write_cmd(0xAF)
    def contrast(self, contrast):
        self.write_cmd(0x81)
        self.write_cmd(contrast)
    def invert(self, invert):
        self.write_cmd(0xA7 if invert else 0xA6)
    def rotate(self, rotate):
        self.write_cmd(0xC8 if rotate else 0xC0)
        self.write_cmd(0xA1 if rotate else 0xA0)
    def show(self):
        debut = (128 - self.width) // 2
        for c in (0x21, debut, debut + self.width - 1, 0x22, 0, self.pages - 1):
            self.write_cmd(c)
        self.write_data(self.buffer)
class SSD1306_I2C(SSD1306):
    def __init__(self, width, height, i2c, addr=0x3C, external_vcc=False):
        self.i2c = i2c
        self.addr = addr
        super().__init__(width, height, external_vcc)
    def write_cmd(self, cmd):
        self.i2c.writeto(self.addr, bytes([0x80, cmd]))
    def write_data(self, buf):
        self.i2c.writevto(self.addr, (b"\\x40", buf))
`
