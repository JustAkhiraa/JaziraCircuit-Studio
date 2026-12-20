// Heure de la carte et heure par Internet (NTP) : configTime(), getLocalTime(), time.h, NTPClient, ntptime.
// Au démarrage, une carte ne connaît pas l'heure : elle compte depuis 1970 (C++) ou depuis la date de son module (MicroPython).
// L'heure servie est celle de l'ordinateur au lancement, ou la date fixe choisie dans l'écran Réseau.

const ntpNames=/(?:^|\.)(?:s?ntp|time|clock|pool)[\w-]*\./i
const ntpDays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],ntpMonths=['January','February','March','April','May','June','July','August','September','October','November','December']
const ntpGap=2208988800 // Secondes entre 1900 (NTP) et 1970.
const lanDate=(lan,t)=>lan.clock+t
const cleanDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)&&+v.slice(0,4)>=2017&&+v.slice(0,4)<2038&&Number.isFinite(Date.parse(v+':00Z'))?v:''
// Horloge d'une carte, en millisecondes depuis 1970. « origin » : ce qu'elle affiche à l'allumage.
const clockNow=(vm,origin=0)=>vm.clock?vm.clock.epoch+netClock(vm)-vm.clock.at:origin+netClock(vm)
function clockSet(vm,epoch,at=netClock(vm)){vm.clock={epoch,at}}

// ── Fuseaux : règles « CET-1CEST,M3.5.0,M10.5.0/3 » ────────────────────
function zoneRead(text){
 const gap=s=>{const m=/^([+-]?)(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?$/.exec(s||'');return m?(m[1]==='-'?-1:1)*(+m[2]*3600+(+m[3]||0)*60+(+m[4]||0)):0}
 const m=/^(<[^>]+>|[A-Za-z]{3,})([+-]?\d{1,2}(?::\d{2}){0,2})(?:(<[^>]+>|[A-Za-z]{3,})([+-]?\d{1,2}(?::\d{2}){0,2})?(?:,([^,]+),([^,]+))?)?$/.exec(String(text||'').trim())
 if(!m)return {name:'UTC',offset:0}
 const name=s=>s.replace(/[<>]/g,''),out={name:name(m[1]),offset:-gap(m[2])}
 if(!m[3])return out
 const rule=s=>{const [d,h]=s.split('/'),r=/^M(\d{1,2})\.(\d)\.(\d)$/.exec(d);return {at:h?gap(h):7200,...(r?{m:+r[1],w:+r[2],d:+r[3]}:d[0]==='J'?{j:+d.slice(1)}:{n:+d})}}
 // Sans règle écrite, la carte applique les dates des États-Unis : 2e dimanche de mars, 1er dimanche de novembre.
 return {...out,summer:{name:name(m[3]),offset:m[4]?-gap(m[4]):out.offset+3600,from:rule(m[5]||'M3.2.0'),to:rule(m[6]||'M11.1.0')}}
}
function zoneEdge(year,r){
 const day=86400000
 if(r.m){
  const first=Date.UTC(year,r.m-1,1),shift=(r.d-new Date(first).getUTCDay()+7)%7,size=new Date(Date.UTC(year,r.m,0)).getUTCDate()
  let d=1+shift+(r.w-1)*7;while(d>size)d-=7
  return Date.UTC(year,r.m-1,d)+r.at*1000
 }
 const leap=new Date(Date.UTC(year,1,29)).getUTCMonth()===1
 return Date.UTC(year,0,1)+(r.j!=null?r.j-1+(leap&&r.j>59?1:0):r.n)*day+r.at*1000
}
// Été ou hiver à cet instant ? Les dates des règles sont en heure locale.
function zoneAt(zone,ms){
 const s=zone.summer;if(!s)return {name:zone.name,offset:zone.offset,dst:0}
 const year=new Date(ms+zone.offset*1000).getUTCFullYear(),from=zoneEdge(year,s.from)-zone.offset*1000,to=zoneEdge(year,s.to)-s.offset*1000
 const on=from<to?ms>=from&&ms<to:ms>=from||ms<to
 return on?{name:s.name,offset:s.offset,dst:1}:{name:zone.name,offset:zone.offset,dst:0}
}

// ── struct tm ──────────────────────────────────────────────────────────
const timeStructs={tm:['tm_sec','tm_min','tm_hour','tm_mday','tm_mon','tm_year','tm_wday','tm_yday','tm_isdst'],timeval:['tv_sec','tv_usec']}
const timeStruct=name=>({name,fields:timeStructs[name].map(f=>({name:f,type:{k:'int',bits:f==='tv_sec'?64:0,un:0}})),methods:new Map(),ctors:[]})
function tmOf(ms,offset=0,dst=0,out={$:'tm'}){
 const d=new Date(Math.floor(ms/1000)*1000+offset*1000)
 return Object.assign(out,{tm_sec:d.getUTCSeconds(),tm_min:d.getUTCMinutes(),tm_hour:d.getUTCHours(),tm_mday:d.getUTCDate(),tm_mon:d.getUTCMonth(),tm_year:d.getUTCFullYear()-1900,tm_wday:d.getUTCDay(),tm_yday:Math.round((Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-Date.UTC(d.getUTCFullYear(),0,1))/86400000),tm_isdst:dst})
}
const tmUtc=o=>Date.UTC(1900+o.tm_year,o.tm_mon,o.tm_mday,o.tm_hour,o.tm_min,o.tm_sec)
function tmLocal(vm,ms,out){const z=zoneAt(vm.zone??=zoneRead(''),ms);return tmOf(ms,z.offset,z.dst,out)}
// mktime() : la carte suit tm_isdst quand le programme l'a rempli, et remet la date en ordre.
function tmBack(vm,o){
 const zone=vm.zone??=zoneRead(''),raw=tmUtc(o);if(!Number.isFinite(raw))return -1
 let ms=raw-zone.offset*1000
 if(zone.summer&&(o.tm_isdst>0||o.tm_isdst<0&&zoneAt(zone,raw-zone.summer.offset*1000).dst))ms=raw-zone.summer.offset*1000
 tmLocal(vm,ms,o);return ms/1000
}
function timeText(vm,format,o){
 const two=(v,c='0')=>String(v).padStart(2,c),year=o.tm_year+1900,h12=o.tm_hour%12||12,day=ntpDays[o.tm_wday]||'?',month=ntpMonths[o.tm_mon]||'?',half=o.tm_hour<12?'AM':'PM'
 const zone=vm.zone??=zoneRead(''),z=o.tm_isdst>0&&zone.summer||zone
 // Semaine ISO : celle du jeudi.
 const iso=()=>{const d=new Date(Date.UTC(year,o.tm_mon,o.tm_mday));d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));return [d.getUTCFullYear(),Math.ceil(((d-Date.UTC(d.getUTCFullYear(),0,1))/86400000+1)/7)]}
 const gap=()=>{const m=Math.abs(z.offset)/60;return (z.offset<0?'-':'+')+two(Math.floor(m/60))+two(m%60)}
 const one=c=>({a:day.slice(0,3),A:day,b:month.slice(0,3),h:month.slice(0,3),B:month,c:()=>text('%a %b %e %H:%M:%S %Y'),C:two(Math.floor(year/100)),d:two(o.tm_mday),D:()=>text('%m/%d/%y'),e:two(o.tm_mday,' '),F:()=>text('%Y-%m-%d'),
  g:()=>two(iso()[0]%100),G:()=>String(iso()[0]),H:two(o.tm_hour),I:two(h12),j:String(o.tm_yday+1).padStart(3,'0'),k:two(o.tm_hour,' '),l:two(h12,' '),m:two(o.tm_mon+1),M:two(o.tm_min),n:'\n',p:half,P:half.toLowerCase(),r:()=>text('%I:%M:%S %p'),R:()=>text('%H:%M'),
  s:()=>String(tmUtc(o)/1000-z.offset),S:two(o.tm_sec),t:'\t',T:()=>text('%H:%M:%S'),u:String(o.tm_wday||7),U:two(Math.floor((o.tm_yday+7-o.tm_wday)/7)),V:()=>two(iso()[1]),w:String(o.tm_wday),W:two(Math.floor((o.tm_yday+7-(o.tm_wday+6)%7)/7)),x:()=>text('%m/%d/%y'),X:()=>text('%H:%M:%S'),
  y:two(year%100),Y:String(year),z:gap,Z:z.name,'%':'%'})[c]
 const text=f=>String(f).replace(/%[EO]?(.)/g,(all,c)=>{const v=one(c);return v==null?all:typeof v==='function'?v():v})
 return text(format)
}

// ── Échange NTP ────────────────────────────────────────────────────────
// Une question et sa réponse. done(instant, heure reçue ou null, raison).
function ntpAsk(lan,s,host,t,done,limit=15000){
 const name=String(host).toLowerCase(),note=(u,ms,error)=>{log(lan,{t,owner:s.owner,proto:'NTP',dest:name+':123',what:'Demande de l’heure',ms:u-t,out:48,...(error?{error}:{status:new Date(ms).toISOString().slice(0,19).replace('T',' ')+' UTC'})});done(u,error?null:ms,error)}
 const to=linked(s)?lookup(lan,s,name,123):{error:'pas de Wi-Fi'}
 if(to.error)return lan.at(t+1,u=>note(u,0,to.error))
 const ask=u=>{
  const out=fate(lan,s.owner+'>'+name+':123',u)
  if(to.kind!=='ntp'||out.lost)return lan.at(t+limit,v=>note(v,0,'pas de réponse'))
  lan.at(u+out.ms,v=>{
   const back=fate(lan,name+':123>'+s.owner,v),served=lanDate(lan,v)
   if(back.lost||v+back.ms>t+limit)return lan.at(t+limit,w=>note(w,0,'pas de réponse'))
   lan.at(v+back.ms,w=>linked(s)?note(w,served):note(w,0,'Wi-Fi perdu'))
  })
 }
 if(isIp(name)||lan.known?.has(name))return ask(t)
 // Le nom d'abord : une question perdue repart après une seconde, quatre fois au plus.
 let n=0
 const find=u=>{
  const go=fate(lan,s.owner+'>dns',u),back=fate(lan,'dns>'+s.owner,u)
  if(go.lost||back.lost)return lan.at(u+1000,v=>++n>3?note(v,0,'nom sans réponse'):find(v))
  ;(lan.known??=new Set()).add(name);lan.at(u+go.ms+back.ms,ask)
 }
 find(t)
}
// Paquet NTP de 48 octets, pour un programme qui écrit lui-même sa question en UDP.
function ntpPacket(ms,question=''){
 const b=new Array(48).fill(0),put=(at,x)=>{for(let k=0;k<4;k++)b[at+k]=Math.floor(x/2**(24-8*k))&255},stamp=(at,x)=>{put(at,Math.floor(x/1000)+ntpGap);put(at+4,Math.floor(x%1000/1000*2**32))}
 b[0]=36;b[1]=2;b[2]=6;b[3]=236;stamp(16,ms-8000)
 for(let k=0;k<8;k++)b[24+k]=question.charCodeAt(40+k)||0
 stamp(32,ms);stamp(40,ms);return String.fromCharCode(...b)
}
// Suivi lancé par configTime() : un essai, puis un autre après 15 s, 30 s… jusqu'à 150 s. Une fois à l'heure, une demande par heure.
function ntpFollow(vm,servers){
 const s=netStation(vm),lan=lanOf(vm),run=s.sntp={servers:servers.filter(Boolean)},alive=()=>lan.stations.get(s.owner)===s&&s.sntp===run
 let wait=15000
 const ask=(t,k=0)=>{
  if(!alive()||!run.servers.length)return
  ntpAsk(lan,s,run.servers[k],t,(u,ms)=>{
   if(!alive())return
   if(ms==null){if(k+1<run.servers.length)return ask(u,k+1);lan.at(u+wait,v=>ask(v));wait=Math.min(150000,wait*2);return}
   clockSet(vm,ms,u);run.done=u;wait=15000
   if(run.call)(vm.timeCalls??=[]).push({t:u,name:run.call,args:[{$:'timeval',tv_sec:Math.floor(ms/1000),tv_usec:Math.floor(ms%1000)*1000}]})
   lan.at(u+3600000,v=>ask(v))
  })
 }
 run.call=vm.timeCall
 lan.at(netClock(vm),t=>ask(t))
}

// ── Fonctions du programme C++ ─────────────────────────────────────────
const timePointer={k:'ptr',of:{k:'obj',name:'tm'}}
const timeTypes={configTime:'void',configTzTime:'void',getLocalTime:'bool',time:'long64',localtime:'tm',gmtime:'tm',localtime_r:'tm',gmtime_r:'tm',mktime:'long64',strftime:'int',asctime:'chars',ctime:'chars',difftime:'float',setenv:'int',tzset:'void',settimeofday:'int',gettimeofday:'int',
 sntp_set_time_sync_notification_cb:'void',esp_sntp_set_time_sync_notification_cb:'void',sntp_get_sync_status:'int',sntp_set_sync_interval:'void',sntp_restart:'bool',sntp_stop:'void',esp_sntp_stop:'void',sntp_enabled:'bool',esp_sntp_enabled:'bool'}
const timeType=name=>timeTypes[name]==='tm'?timePointer:timeTypes[name]==='long64'?{k:'int',bits:64,un:0}:cppTypes[timeTypes[name]]
const timeZoneSet=(vm,text)=>{vm.env=text;vm.zone=zoneRead(text)}
function* timeCall(vm,name,args){
 const [a,b,c,d]=args,ref=x=>x?.get&&!x.$?x.get():x,date=x=>{const o=ref(x);if(!o||typeof o!=='object')throw Error(name+'() attend une date : struct tm.');return o},text=x=>x==null||x===0?'':netStr(x),secs=x=>(+ref(x)||0)*1000
 switch(name){
  case 'configTime':{
   const zone=n=>{n=Math.trunc(n);const h=Math.trunc(n/3600),r=Math.abs(n%3600);return h+(r?':'+String(Math.floor(r/60)).padStart(2,'0')+':'+String(r%60).padStart(2,'0'):'')}
   ntpFollow(vm,[c,d,args[4]].map(text));timeZoneSet(vm,'UTC'+zone(-a)+'DST'+(+b===3600?'':zone(-a-b)));return 0
  }
  case 'configTzTime':ntpFollow(vm,[b,c,d].map(text));timeZoneSet(vm,text(a));return 0
  case 'getLocalTime':{ // La fonction relit l'heure toutes les 10 ms, au plus pendant 5 secondes.
   const limit=netClock(vm)+(b==null?5000:+b),out=date(a);let ok
   while(true){lanOf(vm).run(netClock(vm));tmLocal(vm,clockNow(vm),out);ok=out.tm_year>116;if(ok||netClock(vm)>limit)return +ok;yield* netSleep(vm,10)}
  }
  case 'time':{lanOf(vm).run(netClock(vm));const v=Math.floor(clockNow(vm)/1000);if(a?.set)a.set(v);return v}
  case 'localtime':return tmLocal(vm,secs(a))
  case 'gmtime':return tmOf(secs(a))
  case 'localtime_r':return tmLocal(vm,secs(a),date(b))
  case 'gmtime_r':return tmOf(secs(a),0,0,date(b))
  case 'mktime':return tmBack(vm,date(a))
  case 'strftime':{const s=timeText(vm,text(c),date(d));if(!Array.isArray(a))throw Error('strftime() écrit dans un tableau : char texte[32];');if(s.length+1>Math.min(+b,a.length))return 0;for(let k=0;k<=s.length;k++)a[k]=k<s.length?s.charCodeAt(k):0;return s.length}
  case 'asctime':return timeText(vm,'%a %b %e %H:%M:%S %Y\n',date(a))
  case 'ctime':return timeText(vm,'%a %b %e %H:%M:%S %Y\n',tmLocal(vm,secs(a)))
  case 'difftime':return +a-+b
  case 'setenv':if(text(a)==='TZ')vm.env=text(b);return 0
  case 'tzset':vm.zone=zoneRead(vm.env||'');return 0
  case 'settimeofday':{const v=date(a);clockSet(vm,v.tv_sec*1000+v.tv_usec/1000);return 0}
  case 'gettimeofday':{const v=date(a),now=clockNow(vm);v.tv_sec=Math.floor(now/1000);v.tv_usec=Math.floor(now%1000*1000);return 0}
  case 'sntp_set_time_sync_notification_cb':case 'esp_sntp_set_time_sync_notification_cb':{vm.timeCall=String(a);const s=netStation(vm);if(s.sntp)s.sntp.call=vm.timeCall;return 0}
  case 'sntp_get_sync_status':return +(netStation(vm).sntp?.done!=null)
  case 'sntp_restart':{const s=netStation(vm);if(s.sntp)ntpFollow(vm,s.sntp.servers);return +!!s.sntp}
  case 'sntp_stop':case 'esp_sntp_stop':netStation(vm).sntp=null;return 0
  case 'sntp_enabled':case 'esp_sntp_enabled':return +!!netStation(vm).sntp
 }
 return 0
}

// ── Bibliothèque NTPClient ─────────────────────────────────────────────
function* ntpMethod(vm,s,op,args,o){
 const t=netClock(vm),[a]=args,now=()=>s.offset+s.epoch+Math.floor((netClock(vm)-s.last)/1000),two=v=>String(v).padStart(2,'0'),day=()=>((now()%86400)+86400)%86400
 function* ask(){
  s.open=true;let got
  ntpAsk(lanOf(vm),netStation(vm),s.host,t,(u,ms)=>got={ms},1010)
  yield* netUntil(vm,()=>got,t+1010)
  if(got?.ms==null)return 0
  s.last=netClock(vm);s.epoch=Math.floor(got.ms/1000);s.set=true;return 1
 }
 switch(op){
  case 'begin':s.open=true;return 0
  case 'end':s.open=false;return 0
  case 'update':return !s.set||t-s.last>=s.every?yield* ask():0
  case 'forceUpdate':return yield* ask()
  case 'isTimeSet':return +!!s.set
  case 'getEpochTime':return now()
  case 'getDay':return (Math.floor(now()/86400)+4)%7
  case 'getHours':return Math.floor(day()/3600)
  case 'getMinutes':return Math.floor(day()/60)%60
  case 'getSeconds':return day()%60
  case 'getFormattedTime':return [day()/3600,day()/60%60,day()%60].map(v=>two(Math.floor(v))).join(':')
  case 'setTimeOffset':s.offset=+a||0;return 0
  case 'setUpdateInterval':s.every=+a||0;return 0
  case 'setPoolServerName':s.host=netStr(a);return 0
  case 'setRandomPort':return 0
 }
 unknownNet(o.cls,op)
}

// ── MicroPython : time, machine.RTC et ntptime ─────────────────────────
// Le module compte depuis 2000 sur ESP32 et depuis 1970 sur Pico, qui s'allume le 1er janvier 2021.
const pyClock=vm=>/^pico/.test(vm.model||'')?{base:0,origin:Date.UTC(2021,0,1)}:{base:Date.UTC(2000,0,1),origin:Date.UTC(2000,0,1)}
function pyTime(V,vm,fn,n){
 const c=pyClock(vm),now=()=>clockNow(vm,c.origin),tuple=ms=>{const o=tmOf(ms);return V.Tup([o.tm_year+1900,o.tm_mon+1,o.tm_mday,o.tm_hour,o.tm_min,o.tm_sec,(o.tm_wday+6)%7,o.tm_yday+1].map(V.Ent))}
 const split=([t],_,l)=>tuple(!t||t.t==='none'?now():n(t,l)*1000+c.base)
 return {
  time:fn('time',()=>V.Ent(Math.floor((now()-c.base)/1000))),
  time_ns:fn('time_ns',()=>V.Ent(Math.floor(now()-c.base)*1e6)),
  localtime:fn('localtime',split),gmtime:fn('gmtime',split),
  mktime:fn('mktime',([t],_,l)=>{if(!t||!['tuple','list'].includes(t.t)||t.v.length<8)throw new V.Erreur('mktime() attend 8 valeurs : année, mois, jour, heure, minute, seconde, jour de la semaine, jour de l’année.',l,'TypeError');const v=t.v.map(x=>n(x,l));return V.Ent((Date.UTC(v[0],v[1]-1,v[2],v[3],v[4],v[5])-c.base)/1000)})
 }
}
function pyRtc(V,vm,fn,n){
 const c=pyClock(vm)
 return {
  _rtc_lire:fn('_rtc_lire',()=>{const ms=clockNow(vm,c.origin),o=tmOf(ms);return V.Tup([o.tm_year+1900,o.tm_mon+1,o.tm_mday,(o.tm_wday+6)%7,o.tm_hour,o.tm_min,o.tm_sec,c.base?Math.floor(ms%1000*1000):0].map(V.Ent))}),
  _rtc_regler:fn('_rtc_regler',([t],_,l)=>{
   if(!t||!['tuple','list'].includes(t.t)||t.v.length!==8)throw new V.Erreur('datetime() attend 8 valeurs : année, mois, jour, jour de la semaine, heure, minute, seconde, fraction.',l,'TypeError')
   const v=t.v.map(x=>n(x,l));clockSet(vm,Date.UTC(v[0],v[1]-1,v[2],v[4],v[5],v[6])+(c.base?v[7]/1000:0))
  })
 }
}
const pyRtcSource=`
class RTC:
    _memoire = b''
    def __init__(self, id=0, datetime=None):
        if datetime is not None:
            self.init(datetime)
    def datetime(self, date=None):
        if date is None:
            return _rtc_lire()
        _rtc_regler(date)
    def init(self, date):
        _rtc_regler(date)
    def memory(self, data=None):
        if data is None:
            return RTC._memoire
        RTC._memoire = data.encode() if isinstance(data, str) else bytes(data)
`
const ntptimeSource=`import time as _temps
host = 'pool.ntp.org'
timeout = 1

def time():
    r = _faire(None, 'ntp.demande', host, timeout * 1000)
    if r < 0:
        raise OSError(r if r == -202 else -r)
    return r - _depart

def settime():
    import machine
    tm = _temps.gmtime(time())
    machine.RTC().datetime((tm[0], tm[1], tm[2], tm[6] + 1, tm[3], tm[4], tm[5], 0))
`
// Demande d'un programme MicroPython : secondes depuis 1970, ou un code d'erreur négatif.
function* ntpDirect(vm,host,limit){
 const t=netClock(vm);let got
 ntpAsk(lanOf(vm),netStation(vm),netStr(host),t,(u,ms,why)=>got={ms,why},limit)
 yield* netUntil(vm,()=>got,t+limit+4100)
 return got?.ms!=null?Math.floor(got.ms/1000):netErrno(got?.why||'')===-202||/nom|pas de Wi-Fi/.test(got?.why||'')?-202:-116
}
