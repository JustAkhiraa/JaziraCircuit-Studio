// Python des cartes Linux : spidev, smbus et smbus2, pyserial. Les échanges passent par les broches du studio.
// Numéros de bus et de ports : ceux de Linux sur chaque carte. Les broches viennent de pinmux.js, ou de rp1.js pour le Raspberry Pi 5.
// Sources : py-spidev (spidev_module.c), overlays du noyau Raspberry Pi (README), pilotes Linux i2c-bcm2835, i2c-rk3x, i2c-mv64xxx et i2c-omap.
const linuxModules=['spidev','smbus','smbus2','serial']
const linuxBoards=new Set(['pi4','pi5','orange3','orange5','berry','banana0','bone','green'])
// Bus I²C : /dev/i2c-n → SDA et SCL. Sur les Pi, broches choisies d'office par dtoverlay=i2cN.
const linuxI2c={
 pi4:{0:[0,1],1:[2,3],3:[4,5],4:[8,9],5:[12,13],6:[22,23]},pi5:{0:[0,1],1:[2,3],2:[4,5],3:[6,7]},
 orange3:{3:[229,228]},orange5:{1:[29,28],3:[48,49],5:[47,46]},berry:{2:[3,5],3:[27,28]},banana0:{0:[3,5],1:[27,28]},bone:{1:[918,917],2:[920,919]}
}
// Bus SPI : /dev/spidevN.M → SCK, MISO, MOSI, puis une broche de sélection par M.
const linuxSpi={
 pi4:{0:[11,9,10,8,7],1:[21,19,20,18,17,16],3:[3,1,2,0,24],4:[7,5,6,4,25],5:[15,13,14,12,26],6:[21,19,20,18,27]},
 pi5:{0:[11,9,10,8,7],1:[21,19,20,18,17,16],2:[3,1,2,0,24],3:[7,5,6,4,25],5:[15,13,14,12,26]},
 orange3:{1:[230,232,231,null,233]},orange5:{4:[50,48,49,null,52]},berry:{0:[23,21,19,24],1:[12,10,8,16]},banana0:{0:[23,21,19,24],1:[10,12,16,8]},
 bone:{0:[922,921,918,917],1:[931,929,930,928]}
}
// Ports série : /dev/… → TX et RX.
const linuxTty={
 pi4:{serial0:[14,15],ttyS0:[14,15],ttyAMA0:[14,15],ttyAMA2:[0,1],ttyAMA3:[4,5],ttyAMA4:[8,9],ttyAMA5:[12,13]},
 pi5:{serial0:[14,15],ttyAMA0:[14,15],ttyAMA1:[0,1],ttyAMA2:[4,5],ttyAMA3:[8,9],ttyAMA4:[12,13]},
 orange3:{ttyS5:[226,227]},orange5:{ttyS0:[131,132],ttyS1:[46,47],ttyS3:[49,48],ttyS4:[58,59]},
 berry:{ttyS2:[8,10],ttyS4:[37,40],ttyS5:[38,36],ttyS7:[11,13]},banana0:{ttyS2:[13,11],ttyS3:[8,10]},
 bone:{ttyS1:[924,926],ttyS2:[921,922],ttyS4:[913,911],ttyS5:[37,38]}
}
for(const map of [linuxI2c,linuxSpi,linuxTty])map.green=map.bone
// Python complet : les horloges que MicroPython n'a pas. Elles comptent depuis le lancement.
const linuxTime=(V,vm,fn)=>linuxBoards.has(vm.model)?{
 monotonic:fn('monotonic',()=>V.Flo(vm.now/1000)),perf_counter:fn('perf_counter',()=>V.Flo(vm.now/1000)),
 monotonic_ns:fn('monotonic_ns',()=>V.Ent(Math.round(vm.now*1e6))),perf_counter_ns:fn('perf_counter_ns',()=>V.Ent(Math.round(vm.now*1e6)))
}:{}
const linuxBad=(V,errno,text,l,type='OSError')=>{throw new V.Erreur('[Errno '+errno+'] '+text,l,type)}
// Module Python réservé à ces cartes : ailleurs, le message donne l'équivalent MicroPython.
const linuxInstead={spidev:'from machine import SPI, Pin',smbus:'from machine import I2C, Pin',smbus2:'from machine import I2C, Pin',serial:'from machine import UART'}
// Numéro d'erreur d'une adresse muette : EREMOTEIO (121) pour les pilotes bcm2835, designware et omap ; ENXIO (6) pour rk3x et mv64xxx.
const linuxNack=type=>['pi4','pi5','bone','green'].includes(type)?[121,'Remote I/O error']:[6,'No such device or address']
function linuxModule(name,vm,fn,n,getRun){
 if(!linuxModules.includes(name))return null
 const V=PYMINI.valeurs,type=vm.model
 if(!linuxBoards.has(type))throw new V.Erreur(name+' est fait pour une carte Linux. Sur cette carte, emploie « '+linuxInstead[name]+' ».',0,'ModuleNotFoundError')
 const none=(path,list,l)=>linuxBad(V,2,'No such file or directory: \''+path+'\' · Sur cette carte : '+list.join(', ')+'.',l,'FileNotFoundError')
 const bytes=(x,l)=>{
  const list=x?.t==='list'||x?.t==='tuple'?x.v.map(e=>n(e,l)):x?.t==='bytes'?[...x.v]:x?.t==='str'?utf8(x.v):null
  if(!list)throw new V.Erreur('Il faut une liste de nombres ou des octets.',l,'TypeError')
  if(list.some(b=>!Number.isInteger(b)||b<0||b>255))throw new V.Erreur('Un octet va de 0 à 255.',l,'ValueError')
  return list
 }
 const list=a=>V.Lst(a.map(V.Ent))
 if(name==='spidev')return {vars:{
  _spi_noeud:fn('_spi_noeud',([bus,dev],_,l)=>{
   const b=n(bus,l),d=n(dev,l),set=linuxSpi[type][b],ce=set?.[3+d]
   if(ce==null)none('/dev/spidev'+b+'.'+d,Object.entries(linuxSpi[type]).flatMap(([k,s])=>s.slice(3).flatMap((c,i)=>c==null?[]:['/dev/spidev'+k+'.'+i])),l)
   return V.Tup([...set.slice(0,3),ce].map(V.Ent))
  }),
  // Prend le bus et met la sélection au repos, à 1.
  _spi_prendre:fn('_spi_prendre',([sck,miso,mosi,ce,hz],_,l)=>{
   const p=[sck,miso,mosi].map(x=>n(x,l)),want=[p[2],p[0],p[1]]
   if(String([...(vm.spi||[]),vm.miso])!==String(want))vm.call('SPI.begin',p)
   vm.call('SPI.setFrequency',[n(hz,l)])
   const c=n(ce,l);if(c>=0&&vm.port.modes[c]!==1){vm.call('pinMode',[c,1]);vm.call('digitalWrite',[c,1])}
  }),
  _spi_choisir:fn('_spi_choisir',([ce,v],_,l)=>{if(n(ce,l)>=0)vm.call('digitalWrite',[n(ce,l),V.vrai(v)?1:0])}),
  _spi_octets:fn('_spi_octets',([data],_,l)=>list(bytes(data,l).map(x=>vm.call('SPI.transfer',[x])&255))),
  _spi_refuse:fn('_spi_refuse',([what],_,l)=>linuxBad(V,22,'Invalid argument · '+what.v,l))
 },source:spidevSource}
 if(name==='serial')return {vars:{
  _port:fn('_port',([path],_,l)=>{
   const p=path?.t==='str'?path.v:'',own=linuxTty[type],pair=own[p.replace(/^\/dev\//,'').replace(/^ttyO(?=\d$)/,'ttyS')]
   if(!pair)none(p,Object.keys(own).map(k=>'/dev/'+k),l)
   // Le terminal du studio lâche ces broches : print() ne part pas sur le port ouvert par le programme.
   if(vm.serialMain&&pair.some(k=>k===vm.serialMain.rxPin||k===serialUnits[type]?.[0]?.[0])){serialHub(lanOf(vm)).ends.delete(vm.serialMain.id);vm.serialMain=null}
   return V.Tup(pair.map(V.Ent))
  }),
  _port_libre:fn('_port_libre',()=>{const used=new Set((vm.pySerial||[]).flatMap((e,i)=>e?[i]:[]));let k=0;while(used.has(k))k++;return V.Ent(k)}),
  _port_ouvrir:fn('_port_ouvrir',([k,path,baud,bits,parity,stop,tx,rx],_,l)=>{
   const b=n(baud,l);if(!(b>0))throw new V.Erreur('La vitesse doit être positive.',l,'ValueError')
   vm.pySerial??=[];const old=vm.pySerial[n(k,l)]
   vm.pySerial[n(k,l)]=serialOpen(vm,path.v,{baud:b,format:{bits:n(bits,l),parity:parity.v,stop:n(stop,l)===2?2:1},tx:n(tx,l),rx:n(rx,l),limit:4096,keep:!!old})
  })
 },source:pyserialSource}
 // smbus et smbus2 : octets sur le bus, réponse muette signalée par le numéro d'erreur du pilote de la carte.
 const nack=l=>{const [e,text]=linuxNack(type);linuxBad(V,e,text+' · Personne ne répond à cette adresse. Vérifie SDA, SCL et l’alimentation.',l)}
 const pick=(sda,scl,l)=>{vm.wire=[n(sda,l),n(scl,l)];vm.wireHz=100000}
 return {vars:{
  _i2c_noeud:fn('_i2c_noeud',([bus],_,l)=>{
   const b=bus?.t==='str'?+(bus.v.match(/^\/dev\/i2c-(\d+)$/)?.[1]??NaN):n(bus,l),pair=linuxI2c[type][b]
   if(!pair)none(bus?.t==='str'?bus.v:'/dev/i2c-'+b,Object.keys(linuxI2c[type]).map(k=>'/dev/i2c-'+k),l)
   vm.call('Wire.begin',pair);return V.Tup(pair.map(V.Ent))
  }),
  _i2c_ecrire:fn('_i2c_ecrire',([sda,scl,address,data,stop],_,l)=>{
   const a=n(address,l);if(a<0||a>127)throw new V.Erreur('Une adresse I²C va de 0x00 à 0x7F.',l,'ValueError')
   pick(sda,scl,l);vm.call('Wire.beginTransmission',[a]);vm.tx.push(...bytes(data,l))
   const r=vm.call('Wire.endTransmission',[V.vrai(stop)?1:0]);if(r===2||r===4)nack(l)
  }),
  _i2c_lire:fn('_i2c_lire',([sda,scl,address,count],_,l)=>{
   const k=n(count,l);pick(sda,scl,l);if(!vm.call('Wire.requestFrom',[n(address,l),k,1]))nack(l)
   const out=vm.rxWire.slice(0,k);vm.rxWire=[];while(out.length<k)out.push(255);return list(out)
  }),
  _i2c_liste:fn('_i2c_liste',([x],_,l)=>list(bytes(x,l)))
 },source:smbusSource}
}
const spidevSource=`
class SpiDev:
    def __init__(self, bus=None, client=None):
        self._ouvert = False
        self._mode = 0
        self._hz = 125000000
        self._mots = 8
        self._haut = False
        self._sans = False
        self._broches = (-1, -1, -1, -1)
        if bus is not None:
            self.open(bus, 0 if client is None else client)
    def open(self, bus, device):
        self._broches = _spi_noeud(bus, device)
        self._ouvert = True
        self._prendre()
        _spi_choisir(self._broches[3], not self._haut)
    def open_path(self, chemin):
        nom = chemin.replace("/dev/spidev", "").split(".")
        self.open(int(nom[0]), int(nom[1]))
    def close(self):
        self._ouvert = False
    def fileno(self):
        return 3 if self._ouvert else -1
    def __enter__(self):
        return self
    def __exit__(self, a, b, c):
        self.close()
    def _prendre(self):
        if not self._ouvert:
            raise OSError("[Errno 9] Bad file descriptor · Appelle open(bus, device) avant l'échange.")
        s = self._broches
        _spi_prendre(s[0], s[1], s[2], -1 if self._sans else s[3], self._hz)
    def _bloc(self, valeurs, vitesse):
        garde = self._hz
        if vitesse:
            self._hz = vitesse
        self._prendre()
        self._hz = garde
        if not self._sans:
            _spi_choisir(self._broches[3], self._haut)
        lu = _spi_octets(valeurs)
        if not self._sans:
            _spi_choisir(self._broches[3], not self._haut)
        return lu
    def xfer(self, valeurs, speed_hz=0, delay_usecs=0, bits_per_word=0):
        if len(valeurs) == 0:
            raise TypeError("Il faut au moins un octet.")
        if len(valeurs) > 4096:
            raise OverflowError("Une liste de 4096 octets au plus. Emploie xfer3().")
        lu = self._bloc(valeurs, speed_hz)
        # Comme le vrai module : une liste reçoit la réponse à la place des octets envoyés.
        if isinstance(valeurs, list):
            for k in range(len(lu)):
                valeurs[k] = lu[k]
            return valeurs
        return tuple(lu) if isinstance(valeurs, tuple) else lu
    def xfer2(self, valeurs, speed_hz=0, delay_usecs=0, bits_per_word=0):
        return self.xfer(valeurs, speed_hz)
    def xfer3(self, valeurs, speed_hz=0, delay_usecs=0, bits_per_word=0):
        return tuple(self._bloc(valeurs, speed_hz))
    def writebytes(self, valeurs):
        self._bloc(valeurs, 0)
    def writebytes2(self, valeurs):
        self._bloc(valeurs, 0)
    def readbytes(self, n):
        return self._bloc([0] * n, 0)
    @property
    def max_speed_hz(self):
        return self._hz
    @max_speed_hz.setter
    def max_speed_hz(self, hz):
        self._hz = int(hz)
    @property
    def mode(self):
        return self._mode
    @mode.setter
    def mode(self, m):
        if m < 0 or m > 3:
            raise TypeError("Le mode SPI va de 0 à 3.")
        self._mode = m
    @property
    def bits_per_word(self):
        return self._mots
    @bits_per_word.setter
    def bits_per_word(self, n):
        if n not in (0, 8):
            _spi_refuse("le studio échange des mots de 8 bits.")
        self._mots = 8
    @property
    def cshigh(self):
        return self._haut
    @cshigh.setter
    def cshigh(self, v):
        self._haut = bool(v)
        if self._ouvert:
            _spi_choisir(self._broches[3], not self._haut)
    @property
    def no_cs(self):
        return self._sans
    @no_cs.setter
    def no_cs(self, v):
        self._sans = bool(v)
    @property
    def lsbfirst(self):
        return False
    @lsbfirst.setter
    def lsbfirst(self, v):
        if v:
            _spi_refuse("le bit de poids fort part toujours le premier.")
    @property
    def threewire(self):
        return False
    @threewire.setter
    def threewire(self, v):
        if v:
            _spi_refuse("la liaison à trois fils n'est pas simulée.")
    @property
    def loop(self):
        return False
    @loop.setter
    def loop(self, v):
        if v:
            _spi_refuse("ce pilote n'a pas de boucle interne. Relie MOSI à MISO par un fil.")
`
const smbusSource=`
class i2c_msg:
    def __init__(self, adresse, valeurs, lecture, n):
        self.addr = adresse
        self.flags = 1 if lecture else 0
        self.len = n
        self._v = valeurs
    @staticmethod
    def write(address, buf):
        v = _i2c_liste(buf)
        return i2c_msg(address, v, False, len(v))
    @staticmethod
    def read(address, length):
        return i2c_msg(address, [0] * length, True, length)
    def __iter__(self):
        return iter(self._v)
    def __len__(self):
        return self.len
    def __getitem__(self, i):
        return self._v[i]

class SMBus:
    def __init__(self, bus=None, force=False):
        self._sda = None
        if bus is not None:
            self.open(bus)
    def open(self, bus):
        self._sda, self._scl = _i2c_noeud(bus)
    def close(self):
        self._sda = None
    def __enter__(self):
        return self
    def __exit__(self, a, b, c):
        self.close()
    def _ecrire(self, adresse, octets, fin=True):
        if self._sda is None:
            raise OSError("[Errno 9] Bad file descriptor · Le bus est fermé.")
        _i2c_ecrire(self._sda, self._scl, adresse, octets, fin)
    def _lire(self, adresse, registre, n):
        if registre is not None:
            self._ecrire(adresse, [registre & 255], False)
        elif self._sda is None:
            raise OSError("[Errno 9] Bad file descriptor · Le bus est fermé.")
        return _i2c_lire(self._sda, self._scl, adresse, n)
    def write_quick(self, i2c_addr, force=None):
        self._ecrire(i2c_addr, [])
    def read_byte(self, i2c_addr, force=None):
        return self._lire(i2c_addr, None, 1)[0]
    def write_byte(self, i2c_addr, value, force=None):
        self._ecrire(i2c_addr, [value])
    def read_byte_data(self, i2c_addr, register, force=None):
        return self._lire(i2c_addr, register, 1)[0]
    def write_byte_data(self, i2c_addr, register, value, force=None):
        self._ecrire(i2c_addr, [register, value])
    def read_word_data(self, i2c_addr, register, force=None):
        v = self._lire(i2c_addr, register, 2)
        return v[0] | v[1] << 8
    def write_word_data(self, i2c_addr, register, value, force=None):
        self._ecrire(i2c_addr, [register, value & 255, value >> 8 & 255])
    def _borne(self, n):
        if n > 32:
            raise ValueError("Un bloc SMBus va jusqu'à 32 octets.")
    def read_i2c_block_data(self, i2c_addr, register, length=32, force=None):
        self._borne(length)
        return self._lire(i2c_addr, register, length)
    def write_i2c_block_data(self, i2c_addr, register, data, force=None):
        v = _i2c_liste(data)
        self._borne(len(v))
        self._ecrire(i2c_addr, [register] + v)
    def i2c_rdwr(self, *i2c_msgs):
        for k in range(len(i2c_msgs)):
            m = i2c_msgs[k]
            if m.flags:
                m._v = self._lire(m.addr, None, m.len)
            else:
                self._ecrire(m.addr, m._v, k == len(i2c_msgs) - 1)
`
const pyserialSource=`
import machine as _m
PARITY_NONE, PARITY_EVEN, PARITY_ODD = "N", "E", "O"
STOPBITS_ONE, STOPBITS_TWO = 1, 2
FIVEBITS, SIXBITS, SEVENBITS, EIGHTBITS = 5, 6, 7, 8

class SerialException(OSError):
    pass
class SerialTimeoutException(SerialException):
    pass
class PortNotOpenError(SerialException):
    pass

class Serial:
    def __init__(self, port=None, baudrate=9600, bytesize=8, parity="N", stopbits=1, timeout=None, xonxoff=False, rtscts=False, write_timeout=None, dsrdtr=False, inter_byte_timeout=None, exclusive=None):
        self.port = port
        self.name = port
        self.timeout = timeout
        self.write_timeout = write_timeout
        self.is_open = False
        self._baud = baudrate
        self._forme = (bytesize, parity, stopbits)
        if parity not in ("N", "E", "O"):
            raise ValueError("Parité : N, E ou O.")
        if bytesize not in (5, 6, 7, 8):
            raise ValueError("Taille : 5 à 8 bits.")
        if port is not None:
            self.open()
    def open(self):
        if self.is_open:
            raise SerialException("Le port est déjà ouvert.")
        try:
            self._tx, self._rx = _port(self.port)
        except OSError as e:
            raise SerialException("could not open port " + str(self.port) + ": " + str(e))
        self._k = _port_libre()
        self.is_open = True
        self._regler()
    def _regler(self):
        f = self._forme
        _port_ouvrir(self._k, self.port, self._baud, f[0], f[1], f[2], self._tx, self._rx)
    def _pret(self):
        if not self.is_open:
            raise PortNotOpenError("Attempting to use a port that is not open · Le port est fermé.")
    @property
    def baudrate(self):
        return self._baud
    @baudrate.setter
    def baudrate(self, v):
        self._baud = v
        if self.is_open:
            self._regler()
    def close(self):
        if self.is_open:
            _m._serie_fermer(self._k)
        self.is_open = False
    def isOpen(self):
        return self.is_open
    def __enter__(self):
        if self.port is not None and not self.is_open:
            self.open()
        return self
    def __exit__(self, a, b, c):
        self.close()
    @property
    def in_waiting(self):
        self._pret()
        return _m._serie_dispo(self._k)
    def inWaiting(self):
        return self.in_waiting
    def readable(self):
        return True
    def writable(self):
        return True
    def _attendre(self, assez):
        debut = _m._serie_heure()
        while not assez():
            if self.timeout is not None and _m._serie_heure() - debut >= self.timeout * 1000:
                return
            _m._pause(1)
    def read(self, size=1):
        self._pret()
        k = self._k
        self._attendre(lambda: _m._serie_dispo(k) >= size)
        return _m._serie_prendre(k, size)
    def read_all(self):
        return self.read(self.in_waiting)
    def read_until(self, expected=b"\\n", size=None):
        self._pret()
        k = self._k
        self._attendre(lambda: _m._serie_dispo(k) >= (size or 1000000) or expected in _m._serie_voir(k))
        vu = _m._serie_voir(k)
        i = vu.find(expected)
        n = len(vu) if i < 0 else i + len(expected)
        return _m._serie_prendre(k, n if size is None else min(n, size))
    def readline(self, size=None):
        return self.read_until(b"\\n", size)
    def readlines(self):
        lignes = []
        while True:
            x = self.readline()
            if not x:
                return lignes
            lignes.append(x)
    def write(self, data):
        self._pret()
        if isinstance(data, str):
            raise TypeError("unicode strings are not supported, please encode to bytes · Écris b\\"texte\\" ou texte.encode().")
        return _m._serie_ecrire(self._k, data)
    def flush(self):
        self._pret()
        _m._pause(_m._serie_reste(self._k))
    @property
    def out_waiting(self):
        return int(_m._serie_reste(self._k) * self._baud / 10000)
    def reset_input_buffer(self):
        self._pret()
        _m._serie_prendre(self._k, _m._serie_dispo(self._k))
    def flushInput(self):
        self.reset_input_buffer()
    def reset_output_buffer(self):
        self._pret()
`
