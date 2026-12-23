// Réseau en MicroPython (points 71 à 80) : network, urequests, socket, umqtt et json.
// Les classes sont écrites en Python. Elles appellent les mêmes fonctions que le C++ (net-arduino.js).
// Une fonction qui dure est lancée, puis relancée jusqu'à sa fin : le montage et les autres cartes vivent pendant ce temps.
const netModules=['network','urequests','requests','socket','usocket','umqtt','json','ujson','ntptime']
function netModule(name,vm,fn){
 if(typeof netCall!=='function'||!netModules.includes(name.split('.')[0]))return null
 const V=PYMINI.valeurs,objects=vm.pyNet??=[],jobs=vm.pyJobs??=new Map()
 const fromPy=x=>!x||x.t==='none'?null:x.t==='bool'?+!!x.v:['int','float','str'].includes(x.t)?x.v:x.t==='bytes'?pyText(V,x.v):x.t==='tuple'||x.t==='list'?x.v.map(fromPy):V.ecrire(x)
 const toPy=x=>x==null?V.Nul:typeof x==='number'?Number.isInteger(x)?V.Ent(x):V.Flo(x):typeof x==='boolean'?V.Bool(x):typeof x==='string'?V.Str(x):Array.isArray(x)?V.Lst(x.map(toPy)):x.net?V.Ent(objects.push(x)-1):V.Nul
 const natives={
  ...(name==='ntptime'?{_depart:V.Ent(pyClock(vm).base/1000)}:{}),
  _objet:fn('_objet',([cls,...args])=>V.Ent(objects.push(netNew(cls.v,args.map(fromPy)))-1)),
  _lancer:fn('_lancer',([target,op,args])=>{
   const list=args.v.map(fromPy),o=target.t==='none'?null:objects[target.v],id=(vm.pyJob=(vm.pyJob||0)+1)
   jobs.set(id,{g:o?netMethod(vm,o,op.v,list):netCall(vm,op.v,list),r:undefined});return V.Ent(id)
  }),
  _pret:fn('_pret',([id])=>{const j=jobs.get(id.v),r=j.g.next();if(r.done)j.r=r.value;return V.Bool(!!r.done)}),
  _rendu:fn('_rendu',([id])=>{const r=jobs.get(id.v).r;jobs.delete(id.v);return toPy(r)}),
  _etat:fn('_etat',([what,id])=>{
   const s=netStation(vm),o=id&&objects[id.v],t=netClock(vm);lanOf(vm).run(t)
   if(what.v==='raison')return V.Ent(s.phase==='linked'?1010:s.phase==='idle'||s.phase==='off'?1000:s.phase==='failed'||s.reason&&s.phase!=='dhcp'&&s.reason!==8&&s.reason!==36?s.reason===15?202:s.reason||1000:1001)
   if(what.v==='erreur')return V.Ent(netErrno(lanOf(vm).journal.findLast(e=>e.owner===s.owner&&e.error)?.error||''))
   if(what.v==='entetes')return V.Dic(new Map((o.s.got?.list||[]).map(([k,v])=>{const c=V.Str(k);return [V.empreinte(c),{cle:c,val:V.Str(v)}]})))
   if(what.v==='reseaux')return V.Lst((vm.networks||[]).map(p=>V.Tup([V.Oct(V.utf8Octets(p.ssid)),V.Oct(macOf(p).split(':').map(x=>parseInt(x,16))),V.Ent(p.channel),V.Ent(p.rssi),V.Ent(p.key?3:0),V.Bool(false)])))
   if(what.v==='fini')return V.Bool(!o.s.conn||o.s.conn.ended(o.s.side,t)&&!o.s.conn.size(o.s.side,t))
   if(what.v==='ms')return V.Ent(Math.floor(t))
   return V.Nul
  }),
  _json_lire:fn('_json_lire',([s],_,l)=>{try{return jsonPy(V,JSON.parse(s.t==='bytes'?V.octetsUtf8(s.v,l):s.v))}catch{throw new V.Erreur('syntax error in JSON',l,'ValueError')}}),
  _json_ecrire:fn('_json_ecrire',([x],_,l)=>V.Str(pyJson(V,x,l)))
 }
 const key=name.replace(/^u(?=requests$|socket$|json$)/,''),code=key==='ntptime'?ntptimeSource:netPython[key]
 return code?{vars:natives,source:(key==='json'?'':netPythonBase)+code}:null
}
const netErrno=why=>/aucun service|nom inconnu|Internet/.test(why)?-202:/refusée/.test(why)?111:/pas de Wi-Fi/.test(why)?118:/liaison perdue|Wi-Fi perdu/.test(why)?104:116
// Des octets reçus d'un programme : du texte UTF-8, sinon un signe par octet.
const pyText=(V,bytes)=>{try{return V.octetsUtf8(bytes,0)}catch{return V.texteLatin(bytes)}}
function jsonPy(V,x){
 if(x===null)return V.Nul
 if(typeof x==='boolean')return V.Bool(x)
 if(typeof x==='number')return Number.isInteger(x)?V.Ent(x):V.Flo(x)
 if(typeof x==='string')return V.Str(x)
 if(Array.isArray(x))return V.Lst(x.map(v=>jsonPy(V,v)))
 return V.Dic(new Map(Object.entries(x).map(([k,v])=>{const c=V.Str(k);return [V.empreinte(c),{cle:c,val:jsonPy(V,v)}]})))
}
function pyJson(V,x,l){
 if(!x||x.t==='none')return 'null'
 if(x.t==='bool')return x.v?'true':'false'
 if(x.t==='int')return String(x.v)
 if(x.t==='float')return V.ecrire(x)
 if(x.t==='str')return JSON.stringify(x.v)
 if(x.t==='list'||x.t==='tuple')return '['+x.v.map(v=>pyJson(V,v,l)).join(', ')+']'
 if(x.t==='dict')return '{'+[...x.m.values()].map(e=>JSON.stringify(e.cle.t==='str'?e.cle.v:V.ecrire(e.cle))+': '+pyJson(V,e.val,l)).join(', ')+'}'
 throw new V.Erreur('Un '+V.typeNom(x)+' ne s’écrit pas en JSON.',l,'TypeError')
}
const netPythonBase=`def _faire(cible, op, *args):
    j = _lancer(cible, op, args)
    while not _pret(j):
        pass
    return _rendu(j)

`
const netPython={
network:`STA_IF = 0
AP_IF = 1
STAT_IDLE = 1000
STAT_CONNECTING = 1001
STAT_GOT_IP = 1010
STAT_NO_AP_FOUND = 201
STAT_WRONG_PASSWORD = 202
STAT_BEACON_TIMEOUT = 200
STAT_ASSOC_FAIL = 203
STAT_HANDSHAKE_TIMEOUT = 204
AUTH_OPEN = 0
AUTH_WPA2_PSK = 3
AUTH_WPA_WPA2_PSK = 4

def hostname(nom=None):
    if nom is None:
        return _faire(None, 'WiFi.getHostname')
    _faire(None, 'WiFi.setHostname', nom)

def country(code=None):
    return code

class WLAN:
    IF_STA = 0
    IF_AP = 1
    def __init__(self, interface=0):
        self._ap = interface == 1
        self._nom = 'ESP_0001'
        self._cle = ''
        self._canal = 1
        self._actif = False
    def active(self, on=None):
        mode = _faire(None, 'WiFi.getMode')
        bit = 1
        if self._ap:
            bit = 2
        if on is None:
            return (mode & bit) != 0
        if on:
            mode = mode | bit
        else:
            mode = mode & ~bit
        _faire(None, 'WiFi.mode', mode)
        self._actif = bool(on)
        if self._ap and on:
            _faire(None, 'WiFi.softAP', self._nom, self._cle, self._canal)
        return bool(on)
    def connect(self, ssid=None, key=None, bssid=None, password=None):
        if not self.active():
            raise OSError('Wifi Not Started')
        if key is None:
            key = password
        if ssid is None:
            _faire(None, 'WiFi.begin')
        else:
            _faire(None, 'WiFi.begin', ssid, key)
    def disconnect(self):
        _faire(None, 'WiFi.disconnect')
    def isconnected(self):
        if self._ap:
            return _faire(None, 'WiFi.softAPgetStationNum') > 0
        return _faire(None, 'WiFi.isConnected') == 1
    def ifconfig(self, reglage=None):
        if reglage is not None:
            if reglage != 'dhcp':
                _faire(None, 'WiFi.config', reglage[0], reglage[2], reglage[1], reglage[3])
            return
        if self._ap:
            ip = _faire(None, 'WiFi.softAPIP')
            return (ip, '255.255.255.0', ip, ip)
        return (_faire(None, 'WiFi.localIP'), _faire(None, 'WiFi.subnetMask'), _faire(None, 'WiFi.gatewayIP'), _faire(None, 'WiFi.dnsIP'))
    def ipconfig(self, champ=None, **reglages):
        if champ == 'addr4':
            r = self.ifconfig()
            return (r[0], r[1])
        if champ == 'gw4':
            return self.ifconfig()[2]
        return None
    def status(self, champ=None):
        if champ == 'rssi':
            return _faire(None, 'WiFi.RSSI')
        if champ == 'stations':
            return [None] * _faire(None, 'WiFi.softAPgetStationNum')
        return _etat('raison')
    def scan(self):
        _faire(None, 'WiFi.scanNetworks')
        return _etat('reseaux')
    def config(self, champ=None, **reglages):
        if champ is None:
            for k in reglages:
                v = reglages[k]
                if k == 'essid' or k == 'ssid':
                    self._nom = v
                elif k == 'password' or k == 'key':
                    self._cle = v
                elif k == 'channel':
                    self._canal = v
                elif k == 'dhcp_hostname' or k == 'hostname':
                    hostname(v)
                elif k == 'reconnects':
                    _faire(None, 'WiFi.setAutoReconnect', v != 0)
            if self._ap and self._actif:
                _faire(None, 'WiFi.softAP', self._nom, self._cle, self._canal)
            return
        if champ == 'mac':
            return bytes([int(x, 16) for x in _faire(None, 'WiFi.softAPmacAddress' if self._ap else 'WiFi.macAddress').split(':')])
        if champ == 'essid' or champ == 'ssid':
            if self._ap:
                return self._nom
            return _faire(None, 'WiFi.SSID')
        if champ == 'channel':
            return _faire(None, 'WiFi.channel')
        if champ == 'dhcp_hostname' or champ == 'hostname':
            return hostname()
        raise ValueError('unknown config param')
`,
requests:`import json as _json

class Response:
    def __init__(self, objet, code):
        self.status_code = code
        self.headers = _etat('entetes', objet)
        self.text = _faire(objet, 'getString')
        self.content = self.text.encode()
        self.reason = _faire(objet, 'errorToString', code)
        self.encoding = 'utf-8'
        _faire(objet, 'end')
    def json(self):
        return _json.loads(self.text)
    def close(self):
        pass
    def __enter__(self):
        return self
    def __exit__(self, a, b, c):
        pass

def request(method, url, data=None, json=None, headers=None, stream=None, auth=None, timeout=None, parse_headers=True):
    h = _objet('HTTPClient')
    if not _faire(h, 'begin', url):
        raise ValueError('Unsupported protocol: ' + url)
    _faire(h, 'setReuse', False)
    _faire(h, 'setFollowRedirects', 2)
    _faire(h, 'setUserAgent', 'MicroPython')
    if timeout is None:
        _faire(h, 'setTimeout', 60000)
        _faire(h, 'setConnectTimeout', 18000)
    else:
        _faire(h, 'setTimeout', timeout * 1000)
        _faire(h, 'setConnectTimeout', timeout * 1000)
    if auth is not None:
        _faire(h, 'setAuthorization', auth[0], auth[1])
    if json is not None:
        data = _json.dumps(json)
        _faire(h, 'addHeader', 'Content-Type', 'application/json')
    if headers is not None:
        for k in headers:
            _faire(h, 'addHeader', k, headers[k])
    code = _faire(h, 'sendRequest', method, data)
    if code < 0:
        raise OSError(_etat('erreur'))
    return Response(h, code)

def head(url, **kw):
    return request('HEAD', url, **kw)

def get(url, **kw):
    return request('GET', url, **kw)

def post(url, **kw):
    return request('POST', url, **kw)

def put(url, **kw):
    return request('PUT', url, **kw)

def patch(url, **kw):
    return request('PATCH', url, **kw)

def delete(url, **kw):
    return request('DELETE', url, **kw)
`,
socket:`import time as _time
AF_INET = 2
SOCK_STREAM = 1
SOCK_DGRAM = 2
SOL_SOCKET = 4095
SO_REUSEADDR = 4
IPPROTO_TCP = 6

def getaddrinfo(hote, port, *reste):
    if not _faire(None, 'WiFi.hostByName', hote):
        raise OSError(-202)
    return [(AF_INET, SOCK_STREAM, 0, '', (hote, port))]

class socket:
    def __init__(self, famille=2, genre=1, proto=0):
        self._udp = genre == 2
        self._o = None
        self._port = 0
        self._delai = None
        if self._udp:
            self._o = _objet('WiFiUDP')
    def settimeout(self, t):
        self._delai = t
    def setblocking(self, oui):
        self._delai = None if oui else 0
    def setsockopt(self, *a):
        pass
    def connect(self, adresse):
        self._o = _objet('WiFiClient')
        t = 18000
        if self._delai:
            t = int(self._delai * 1000)
        if not _faire(self._o, 'connect', adresse[0], adresse[1], t):
            raise OSError(_etat('erreur'))
    def bind(self, adresse):
        self._port = adresse[1]
        if self._udp:
            _faire(self._o, 'begin', self._port)
    def listen(self, n=1):
        self._o = _objet('WiFiServer', self._port)
        _faire(self._o, 'begin')
    def _attendre(self, op):
        debut = _etat('ms')
        while not _faire(self._o, op):
            if op == 'available' and _etat('fini', self._o):
                return False
            if self._delai is not None:
                if self._delai == 0:
                    raise OSError(11)
                if _etat('ms') - debut >= self._delai * 1000:
                    raise OSError(116)
            _time.sleep_ms(2)
        return True
    def accept(self):
        self._attendre('hasClient')
        c = socket()
        c._o = _faire(self._o, 'accept')
        return (c, (_faire(c._o, 'remoteIP'), _faire(c._o, 'remotePort')))
    def send(self, texte):
        return _faire(self._o, 'write', texte)
    def sendall(self, texte):
        _faire(self._o, 'write', texte)
    def write(self, texte):
        return _faire(self._o, 'write', texte)
    def recv(self, n):
        if self._udp:
            return self.recvfrom(n)[0]
        if not self._attendre('available'):
            return b''
        recu = bytearray()
        while len(recu) < n and _faire(self._o, 'available'):
            recu.append(_faire(self._o, 'read'))
        return bytes(recu)
    def read(self, n=None):
        texte = b''
        while n is None or len(texte) < n:
            m = self.recv(512 if n is None else n - len(texte))
            if not m:
                break
            texte = texte + m
        return texte
    def readline(self):
        texte = b''
        while not texte.endswith(b'\\n'):
            c = self.recv(1)
            if not c:
                break
            texte = texte + c
        return texte
    def readinto(self, tampon, n=None):
        m = self.recv(len(tampon) if n is None else n)
        tampon[0:len(m)] = m
        return len(m)
    def makefile(self, *a):
        return self
    def sendto(self, texte, adresse):
        _faire(self._o, 'beginPacket', adresse[0], adresse[1])
        _faire(self._o, 'write', texte)
        _faire(self._o, 'endPacket')
        return len(texte)
    def recvfrom(self, n):
        self._attendre('parsePacket')
        return (_faire(self._o, 'readString').encode()[:n], (_faire(self._o, 'remoteIP'), _faire(self._o, 'remotePort')))
    def close(self):
        if self._o is not None:
            _faire(self._o, 'stop')
    def __enter__(self):
        return self
    def __exit__(self, a, b, c):
        self.close()
`,
'umqtt.simple':`import time as _time

class MQTTException(Exception):
    pass

class MQTTClient:
    def __init__(self, client_id, server, port=0, user=None, password=None, keepalive=0, ssl=None, ssl_params=None):
        self.client_id = client_id
        self.server = server
        self.port = port or 1883
        self.user = user
        self.pswd = password
        self.keepalive = keepalive
        self.cb = None
        self._fin = None
        self._c = _objet('PubSubClient')
    def set_callback(self, f):
        self.cb = f
    def set_last_will(self, topic, msg, retain=False, qos=0):
        self._fin = (topic, msg, retain, qos)
    def connect(self, clean_session=True, timeout=None):
        _faire(self._c, 'setServer', self.server, self.port)
        _faire(self._c, 'setKeepAlive', self.keepalive)
        _faire(self._c, 'setBufferSize', 65535)
        if self._fin:
            ok = _faire(self._c, 'connect', self.client_id, self.user, self.pswd, self._fin[0], self._fin[3], self._fin[2], self._fin[1])
        else:
            ok = _faire(self._c, 'connect', self.client_id, self.user, self.pswd)
        if not ok:
            r = _faire(self._c, 'state')
            if r > 0:
                raise MQTTException(r)
            raise OSError(_etat('erreur'))
        return 0
    def disconnect(self):
        _faire(self._c, 'disconnect')
    def ping(self):
        self._verifier()
    def _verifier(self):
        if not _faire(self._c, 'connected'):
            raise OSError(-1)
    def publish(self, topic, msg, retain=False, qos=0):
        self._verifier()
        _faire(self._c, 'publish', topic, msg, retain)
    def subscribe(self, topic, qos=0):
        self._verifier()
        _faire(self._c, 'subscribe', topic)
    def check_msg(self):
        self._verifier()
        m = _faire(self._c, 'take')
        if m is not None and self.cb:
            self.cb(m[0].encode(), m[1].encode())
    def wait_msg(self):
        while True:
            self._verifier()
            m = _faire(self._c, 'take')
            if m is not None:
                if self.cb:
                    self.cb(m[0].encode(), m[1].encode())
                return
            _time.sleep_ms(5)
`,
json:`def loads(texte):
    return _json_lire(texte)

def dumps(objet, separators=None):
    return _json_ecrire(objet)

def load(flux):
    return _json_lire(flux.read())

def dump(objet, flux, separators=None):
    flux.write(_json_ecrire(objet))
`}
netPython['umqtt.robust']=netPython['umqtt.simple']+`    def reconnect(self):
        while True:
            try:
                return self.connect(False)
            except OSError:
                _time.sleep(2)
`
