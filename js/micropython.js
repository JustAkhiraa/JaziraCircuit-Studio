// MicroPython sur PyMini (pymini.js). Les modules de la carte appellent les fonctions du moteur (engine.js).
// Ce qui n'est pas couvert ici reste traduit vers le C++ par python-translate.js, en secours.
const pyminiModules=[...(typeof piModules==='undefined'?[]:piModules),...(typeof linuxModules==='undefined'?[]:linuxModules),'machine','time','utime','dht','neopixel','onewire','ds18x20','random','urandom','math','sys','gc','micropython',...(typeof netModules==='undefined'?[]:netModules),...(typeof asyncModules==='undefined'?[]:asyncModules),...(typeof microModules==='undefined'?[]:microModules),...(typeof bleModules==='undefined'?[]:bleModules),...(typeof fileModules==='undefined'?[]:fileModules),...(typeof sleepModules==='undefined'?[]:sleepModules)]

// Le programme peut-il tourner sur PyMini ? Sinon, l'ancienne traduction prend le relais.
function pyminiReady(sources=files){
 if(typeof PYMINI==='undefined')return false
 const names=Object.keys(sources).filter(k=>k.endsWith('.py'))
 const text=names.map(k=>sources[k]).join('\n')
 // Les blancs à compléter gardent leurs messages et leur traduction.
 if(/____/.test(text))return false
 const local=new Set(names.map(k=>k.slice(0,-3)))
 for(const m of text.matchAll(/^[ \t]*(?:import[ \t]+([\w., \t]+)|from[ \t]+([\w.]+)[ \t]+import\b)/gm)){
  const wanted=m[2]?[m[2]]:m[1].split(',').map(s=>s.trim().split(/\s+as\s+/)[0])
  for(const name of wanted){
   const base=name.split('.')[0]
   if(base&&!pyminiModules.includes(base)&&!local.has(base))return false
  }
 }
 return true
}

// Programme Python pour machine() : une fonction qui reçoit la machine et rend son pas.
function micropython(sources=files,mainFile='main.py'){
 const main=sources[mainFile]??''
 return vm=>{
  vm.baud=115200
  // Débogueur : lignes du programme, variables de l'appel, lecture d'une expression (debugger.js).
  let run,passed=false
  const lines=new Map()
  Object.assign(vm,{py:true,mainFile,codeLines:lines,
   pyLocals:rank=>{const p=run.portees()[rank];return p?Object.entries(p).map(([name,v])=>({name,v})):[]},
   globalsOf:()=>Object.entries(run.globales).filter(([k,v])=>!k.startsWith('__')&&!['native','natif','module','fonction','classe'].includes(v?.t)).map(([name,v])=>({name,v})),
   evaluate:(text,at)=>{let tree;try{tree=run.arbre(text)}catch(e){throw Error('Expression non comprise : '+text)}pyOnlyReads(tree);const was=[vm.wake,vm.line];try{return {v:run.lire(text,at?.rank??0)}}catch(e){throw Error(e.message)}finally{[vm.wake,vm.line]=was}},
   pyChange:(text,rank)=>{try{run.changer(text,rank)}catch(e){throw Error(e.message)}}})
  const options={
   pas:true,fichier:mainFile,
   ...(typeof pyDisk==='function'?{disque:(vm.pyDisk=pyDisk(vm,sources)).table,octets:{lire:n=>vm.pyDisk.bytes(n),poser:(n,b)=>vm.pyDisk.put(n,b)}}:{}),
   avant:mainFile==='main.py'&&sources['boot.py']?[{source:sources['boot.py'],fichier:'boot.py'}]:[],
   sortie:text=>{
    vm.log.push({t:Math.max(vm.now,vm.wake),text:text+'\n'})
    if(vm.port?.trace)vm.sendSerial(utf8(text+'\r\n'))
    if(vm.log.length>500)vm.log.shift()
   },
   modules:name=>pyModule(name,vm,sources,()=>run),
   // Un tour de boucle while sans pause compte 1 ms, comme loop() en C++.
   // Durée de chaque fonction du programme (point 67).
   appel:(nom,l)=>{const c=vm.enter?.(nom,l);if(c)c.at=l,c.file=null;return c},
   ligne:(f,l)=>{if(!lines.has(f))lines.set(f,new Set());lines.get(f).add(l)},
   retour:c=>{if(c)vm.leave(c)},
   tour:()=>vm.wake,
   tourFini:before=>{if(vm.wake<=before)vm.wake=Math.max(vm.wake,vm.now)+1},
   lireLigne:()=>{
    const i=vm.rx.indexOf('\n')
    if(i<0)return null
    const line=vm.rx.slice(0,i).replace(/\r$/,'');vm.rx=vm.rx.slice(i+1)
    return line
   }
  }
  run=PYMINI.executer(main,options)
  let current=pyStep(run,vm,mainFile,null,sources),finished=current===null
  return ()=>{
   if(finished){vm.wake=Math.max(vm.wake,vm.now+10);return}
   // Arrêt demandé : l'instruction attend le pas suivant.
   if(vm.dbg&&!passed&&current!==run.ATTENDRE&&!current.repos&&sources[current.fichier]!=null&&vm.dbg(current.l,null,null,current.fichier)){passed=true;return}
   passed=false
   if(current!==run.ATTENDRE&&!current.repos){vm.line=current.fichier===mainFile?current.l:vm.line;vm.file=current.fichier;if(sources[current.fichier]!=null)vm.pyLast=current}
   const next=pyStep(run,vm,mainFile,current,sources)
   if(next===null){finished=true;vm.pyEnd?.();vm.wake=Math.max(vm.wake,vm.now+10);return}
   // Saisie absente : on relit le moniteur série toutes les 10 ms.
   if(next===run.ATTENDRE)vm.wake=Math.max(vm.wake,vm.now+10)
   current=next
  }
 }
}
// Une surveillance lit, sans agir : pas d'affectation, seulement des fonctions connues pour ne rien changer.
const pyReaders=new Set('len abs int float str round min max sum repr type bool hex bin sorted list tuple dict set any all ord chr isinstance value read read_u16 read_uv duty freq get keys values items count index upper lower strip split startswith endswith find join ticks_ms ticks_us ticks_diff temperature humidity'.split(' '))
function pyOnlyReads(n){
 if(!n||typeof n!=='object')return
 if(Array.isArray(n))return n.forEach(pyOnlyReads)
 if(n.k==='appel'){const name=n.f?.v||n.f?.nom||n.f?.brut||'';if(!pyReaders.has(name)||['value','duty','freq'].includes(name)&&n.args?.length)throw Error((name||'Cette fonction')+'() pourrait agir sur le programme. Surveille plutôt une variable.')}
 for(const k in n)if(k!=='l')pyOnlyReads(n[k])
}
// Une instruction. Une erreur d'un autre fichier garde son nom et sa ligne dans le message.
// Une erreur levée dans un module de la carte montre la ligne du projet qui l'a appelé.
function pyStep(run,vm,mainFile,current,sources){
 try{return run.suivant()}
 catch(e){
  if(e&&e.stop)return null
  if(e instanceof Error&&e.fichier&&!sources[e.fichier]&&vm.pyLast){e.fichier=vm.pyLast.fichier;e.line=vm.pyLast.l}
  if(e instanceof Error&&e.fichier&&e.fichier!==mainFile){
   e.message=e.fichier+', ligne '+e.line+' · '+e.message
   e.line=undefined
  }
  throw e
 }
}

// Les modules : d'abord ceux de la carte, puis les fichiers .py du projet.
function pyModule(name,vm,sources,getRun){
 const V=PYMINI.valeurs
 const n=(x,l)=>{
  if(!x||!V.estNombre(x))throw new V.Erreur('Un nombre est attendu, pas un '+V.typeNom(x||V.Nul)+'.',l,'TypeError')
  return V.num(x)
 }
 // Fonction native : les erreurs de la carte deviennent des OSError que try/except peut attraper.
 const fn=(name,body)=>V.natif(name,(args,named,l)=>{
  try{const r=body(args,named||{},l);return r===undefined?V.Nul:r}
  catch(e){
   if(e&&(e.estPy||e.stop))throw e
   throw new V.Erreur(String(e?.message||e).replace(/^OSError · /,''),l,'OSError')
  }
 })
 const hw=(call,args)=>vm.call(call,args)
 const ms=()=>Math.max(vm.now,vm.wake)
 const sleep=t=>{const from=ms();vm.wake=from+Math.max(0,t);vm.waited?.('sleep',from)}
 const pin=(x,l)=>{
  if(x&&x.t==='str'){
   const s=x.v.trim(),num=s.match(/^(?:GPIO|GP|D|P)?(\d+)$/i)
   if(num)return +num[1]
   if(vm.vars&&Number.isInteger(vm.vars[s]))return vm.vars[s]
   throw new V.Erreur('Broche « '+s+' » inconnue sur cette carte.',l,'ValueError')
  }
  const v=n(x,l)
  if(!Number.isInteger(v)||v<0)throw new V.Erreur('Numéro de broche invalide : '+v+'.',l,'ValueError')
  return v
 }
 const float=v=>Number.isInteger(v)?V.Flo(v):V.Flo(v)
 const list=items=>V.Lst(items)
 const modules={
  machine:()=>({vars:{
   _broche:fn('_broche',([x],_,l)=>V.Ent(pin(x,l))),
   _mode:fn('_mode',([p,mode,pull],_,l)=>{
    const m=n(mode,l),u=n(pull,l)
    if((m===3||m===7)&&pinInputOnly(vm.model||'esp',n(p,l)))throw new V.Erreur('pin can only be input : GPIO '+n(p,l)+' est une entrée seulement. Choisis une autre broche.',l,'ValueError')
    hw('pinMode',[n(p,l),m===3||m===7?1:u===2?2:u===1?3:0])
   }),
   _ecrire:fn('_ecrire',([p,v],_,l)=>{hw('digitalWrite',[n(p,l),V.vrai(v)?1:0])}),
   _lire:fn('_lire',([p],_,l)=>V.Ent(hw('digitalRead',[n(p,l)]))),
   _irq:fn('_irq',([p,trigger,handler,self],_,l)=>{
    const id=n(p,l)
    if(!handler||handler.t==='none'){vm.detach(id);return}
    const t=n(trigger,l)
    vm.attach(id,t===1?3:t===2?2:1,()=>getRun().appeler(handler,[self]),'irq')
   }),
   _pwm:fn('_pwm',([p,f,d,max],_,l)=>{hw('pulseDuty',[n(p,l),n(f,l),n(d,l),n(max,l)])}),
   _pwm_ns:fn('_pwm_ns',([p,f,d],_,l)=>{hw('pulseNs',[n(p,l),n(f,l),n(d,l)])}),
   _touche:fn('_touche',([p,seuil],_,l)=>{
    const id=n(p,l),c=typeof touchChip==='function'?touchChip(vm.model):null
    if(!c)throw new V.Erreur('Cette puce n’a pas de capteur tactile.',l,'AttributeError')
    if(touchNumber(c,id)<0)throw new V.Erreur('invalid pin for touchpad. Broches tactiles : '+touchPins(c).join(', ')+'.',l,'ValueError')
    if(seuil&&seuil.t!=='none')(touchOf(vm).pads??=new Map()).set(id,n(seuil,l))
    return V.Ent(touchRead(vm,id))
   }),
   _adc:fn('_adc',([p],_,l)=>V.Ent(hw('analogRead',[n(p,l)]))),
   _scan:fn('_scan',([sda,scl],_,l)=>list(hw('scanBus',[n(sda,l),n(scl,l)]).map(V.Ent))),
   _impulsion:fn('_impulsion',([p,level,timeout],_,l)=>V.Ent(Math.round(hw('pulseIn',[n(p,l),n(level,l),n(timeout,l)])))),
   freq:fn('freq',()=>V.Ent(240000000)),
   _serie_ouvrir:fn('_serie_ouvrir',([id,baud,bits,parity,stop,tx,rx,size],_,l)=>{
    const k=n(id,l),pico=/^pico/.test(vm.model||''),count=pico?2:serialCount[vm.model],own=pico?[[0,1],[4,5]][k]:[null,[10,9],[17,16]][k]
    if(k<0||count!=null&&k>=count)throw new V.Erreur('Cette carte n’a pas d’UART '+k+'.',l,'ValueError')
    const pair=/^esp/.test(vm.model||'')||pico?own:null,out=n(tx,l)>=0?n(tx,l):pair?.[0],into=n(rx,l)>=0?n(rx,l):pair?.[1]
    if(out==null&&into==null)throw new V.Erreur('Précise les broches : UART('+k+', 9600, tx=…, rx=…).',l,'ValueError')
    vm.pySerial??=[];vm.pySerial[k]=serialOpen(vm,'UART('+k+')',{baud:n(baud,l),format:{bits:n(bits,l),parity:['E','O'][n(parity,l)]||'N',stop:n(stop,l)===2?2:1},tx:out,rx:into,limit:Math.max(32,n(size,l))})
    return V.Ent(k)
   }),
   _serie_dispo:fn('_serie_dispo',([k],_,l)=>{lanOf(vm).run(netClock(vm));return V.Ent(vm.pySerial?.[n(k,l)]?.buf.length||0)}),
   _serie_voir:fn('_serie_voir',([k],_,l)=>V.Oct([...(vm.pySerial?.[n(k,l)]?.buf||'')].map(c=>c.charCodeAt(0)))),
   _serie_prendre:fn('_serie_prendre',([k,count],_,l)=>{const e=vm.pySerial?.[n(k,l)],x=(e?.buf||'').slice(0,n(count,l));if(e)e.buf=e.buf.slice(x.length);return V.Oct([...x].map(c=>c.charCodeAt(0)))}),
   _serie_ecrire:fn('_serie_ecrire',([k,data],_,l)=>{
    const e=vm.pySerial?.[n(k,l)],bytes=data.t==='bytes'?data.v:data.t==='str'?utf8(data.v):data.t==='list'||data.t==='tuple'?data.v.map(x=>n(x,l)&255):null
    if(!bytes)throw new V.Erreur('write() attend un texte.',l,'TypeError')
    if(e)serialSend(lanOf(vm),e,bytes,netClock(vm));return V.Ent(bytes.length)
   }),
   _serie_reste:fn('_serie_reste',([k],_,l)=>V.Flo(Math.max(0,(vm.pySerial?.[n(k,l)]?.busy||0)-netClock(vm)))),
   _serie_fermer:fn('_serie_fermer',([k],_,l)=>{const e=vm.pySerial?.[n(k,l)];if(e){serialHub(lanOf(vm)).ends.delete(e.id);delete vm.pySerial[n(k,l)]}}),
   _serie_heure:fn('_serie_heure',()=>V.Flo(netClock(vm))),
   _pause:fn('_pause',([t],_,l)=>{sleep(n(t,l))}),
   idle:fn('idle',()=>{}),
   ...(typeof pySleep==='function'?pySleep(V,vm,fn,n):{}),
   ...pyRtc(V,vm,fn,n),
   ...microHardware(vm,fn,n,getRun)
  },source:machineSource+microHardwareSource+pyRtcSource}),
  time:()=>({vars:{
   sleep:fn('sleep',([t],_,l)=>{sleep(n(t,l)*1000)}),
   sleep_ms:fn('sleep_ms',([t],_,l)=>{sleep(n(t,l))}),
   sleep_us:fn('sleep_us',([t],_,l)=>{sleep(n(t,l)/1000)}),
   ticks_ms:fn('ticks_ms',()=>V.Ent(Math.floor(ms()-(vm.born||0)-(vm.still||0)))),
   ticks_us:fn('ticks_us',()=>V.Ent(Math.floor((ms()-(vm.born||0)-(vm.still||0))*1000))),
   ticks_cpu:fn('ticks_cpu',()=>V.Ent(Math.floor(ms()*240000))),
   ticks_diff:fn('ticks_diff',([a,b],_,l)=>V.Ent(n(a,l)-n(b,l))),
   ticks_add:fn('ticks_add',([a,b],_,l)=>V.Ent(n(a,l)+n(b,l))),
   ...pyTime(V,vm,fn,n),
   ...(typeof linuxTime==='function'?linuxTime(V,vm,fn):{})
  }}),
  dht:()=>({vars:{
   _dht_mesurer:fn('_dht_mesurer',([p],_,l)=>{hw('dhtRequire',[n(p,l)]);return V.Oct(vm.measurement.bytes)}),
  },source:dhtSource}),
  neopixel:()=>({vars:{
   _ruban:fn('_ruban',([p,count],_,l)=>V.Ent(hw('pixelBus',[n(p,l),n(count,l)]))),
   _pixel:fn('_pixel',([id,i,c],_,l)=>{
    if(!c||(c.t!=='tuple'&&c.t!=='list')||c.v.length<3)throw new V.Erreur('Une couleur s’écrit (rouge, vert, bleu).',l,'TypeError')
    hw('pixelQueue',[n(id,l),n(i,l),...c.v.slice(0,3).map(x=>n(x,l))])
   }),
   _afficher:fn('_afficher',([id],_,l)=>{hw('pixelFlush',[n(id,l)])})
  },source:neopixelSource}),
  onewire:()=>({vars:oneWireNatives(),source:oneWireSource}),
  ds18x20:()=>({vars:oneWireNatives(),source:dsSource}),
  random:()=>({vars:{
   seed:fn('seed',([s],_,l)=>{hw('randomSeed',[s?n(s,l):1])}),
   random:fn('random',()=>V.Flo(hw('random',[0,1e9])/1e9)),
   randint:fn('randint',([a,b],_,l)=>V.Ent(hw('random',[n(a,l),n(b,l)+1]))),
   randrange:fn('randrange',([a,b,c],_,l)=>{
    const lo=b?n(a,l):0,hi=b?n(b,l):n(a,l),step=c?n(c,l):1
    const count=Math.ceil((hi-lo)/step)
    if(count<=0)throw new V.Erreur('randrange() : intervalle vide.',l,'ValueError')
    return V.Ent(lo+step*hw('random',[0,count]))
   }),
   uniform:fn('uniform',([a,b],_,l)=>V.Flo(n(a,l)+(n(b,l)-n(a,l))*hw('random',[0,1e9])/1e9)),
   choice:fn('choice',([seq],_,l)=>{
    const items=seq?.t==='str'?[...seq.v].map(V.Str):seq?.v
    if(!Array.isArray(items)||!items.length)throw new V.Erreur('choice() veut une suite non vide.',l,'IndexError')
    return items[hw('random',[0,items.length])]
   }),
   getrandbits:fn('getrandbits',([k],_,l)=>V.Ent(hw('random',[0,2**Math.min(30,n(k,l))])))
  }}),
  math:()=>({vars:mathNatives(fn,n)}),
  sys:()=>({vars:{
   exit:fn('exit',()=>{throw {stop:true}}),
   platform:V.Str('esp32'),
   maxsize:V.Ent(2147483647)
  }}),
  gc:()=>({vars:{
   collect:fn('collect',()=>{}),
   mem_free:fn('mem_free',()=>V.Ent(110000)),
   mem_alloc:fn('mem_alloc',()=>V.Ent(8000))
  }}),
  micropython:()=>({vars:{const:fn('const',([x])=>x)}})
 }
 modules.utime=modules.time;modules.urandom=modules.random
 function oneWireNatives(){return {
  _broche:modules.machine().vars._broche,
  _ow_scan:fn('_ow_scan',([p],_,l)=>list(hw('oneScan',[n(p,l)]).map(V.Str))),
  _ow_convertir:fn('_ow_convertir',([p],_,l)=>{hw('oneConvert',[n(p,l)])}),
  _ow_lire:fn('_ow_lire',([p,rom],_,l)=>float(hw('oneRead',[n(p,l),V.ecrire(rom)])))
 }}
 const net=typeof netModule==='function'?netModule(name,vm,fn):null
 if(net)return net
 const tasks=typeof asyncModule==='function'?asyncModule(name,vm,fn,getRun):null
 if(tasks)return tasks
 const radio=typeof bleModule==='function'&&sources[name+'.py']==null?bleModule(name,vm,fn,getRun):null
 if(radio)return radio
 const pi=typeof piModule==='function'&&sources[name+'.py']==null?piModule(name,vm,fn,n,getRun):null
 if(pi)return pi
 const linux=typeof linuxModule==='function'&&sources[name+'.py']==null?linuxModule(name,vm,fn,n,getRun):null
 if(linux)return linux
 if(modules[name])return modules[name]()
 const nap=typeof sleepModule==='function'&&sources[name+'.py']==null?sleepModule(name,vm,fn,n,V):null
 if(nap)return nap
 const disk=typeof filesModule==='function'&&sources[name+'.py']==null?filesModule(name,vm,fn,n,sources):null
 if(disk)return disk
 const micro=sources[name+'.py']==null?microModule(name,vm,fn,n):null
 if(micro)return micro
 if(sources[name+'.py']!=null)return {source:sources[name+'.py'],fichier:name+'.py'}
 return null
}
function mathNatives(fn,n){
 const V=PYMINI.valeurs
 const one=(name,f)=>fn(name,([x],_,l)=>V.Flo(f(n(x,l))))
 const vars={pi:V.Flo(Math.PI),e:V.Flo(Math.E),tau:V.Flo(2*Math.PI),inf:V.Flo(Infinity),nan:V.Flo(NaN)}
 for(const k of ['sqrt','sin','cos','tan','asin','acos','atan','exp','log10','log2'])vars[k]=one(k,Math[k])
 vars.fabs=one('fabs',Math.abs)
 vars.degrees=one('degrees',x=>x*180/Math.PI)
 vars.radians=one('radians',x=>x*Math.PI/180)
 for(const k of ['floor','ceil','trunc'])vars[k]=fn(k,([x],_,l)=>V.Ent(Math[k](n(x,l))))
 vars.log=fn('log',([x,b],_,l)=>V.Flo(b?Math.log(n(x,l))/Math.log(n(b,l)):Math.log(n(x,l))))
 vars.pow=fn('pow',([x,y],_,l)=>V.Flo(n(x,l)**n(y,l)))
 vars.atan2=fn('atan2',([y,x],_,l)=>V.Flo(Math.atan2(n(y,l),n(x,l))))
 vars.fmod=fn('fmod',([x,y],_,l)=>V.Flo(n(x,l)%n(y,l)))
 vars.isnan=fn('isnan',([x],_,l)=>V.Bool(Number.isNaN(n(x,l))))
 vars.isinf=fn('isinf',([x],_,l)=>V.Bool(Math.abs(n(x,l))===Infinity))
 return vars
}

// Les classes des modules, écrites en Python sur les fonctions natives ci-dessus.
const machineSource=`class Pin:
    IN = 1
    OUT = 3
    OPEN_DRAIN = 7
    PULL_UP = 2
    PULL_DOWN = 1
    IRQ_RISING = 1
    IRQ_FALLING = 2
    def __init__(self, id, mode=-1, pull=-1, value=None, hold=None):
        self._id = _broche(id)
        self.init(mode, pull, value, hold)
    def init(self, mode=-1, pull=-1, value=None, hold=None):
        if hold is False:
            _tenir(self._id, False)
        if mode != -1:
            _mode(self._id, mode, pull)
        if value is not None:
            _ecrire(self._id, value)
        if hold:
            _tenir(self._id, True)
    def value(self, v=None):
        if v is None:
            return _lire(self._id)
        _ecrire(self._id, v)
    def on(self):
        _ecrire(self._id, 1)
    def off(self):
        _ecrire(self._id, 0)
    def high(self):
        _ecrire(self._id, 1)
    def low(self):
        _ecrire(self._id, 0)
    def toggle(self):
        _ecrire(self._id, 1 - _lire(self._id))
    def irq(self, handler=None, trigger=3):
        _irq(self._id, trigger, handler, self)
    def __repr__(self):
        return "Pin(" + str(self._id) + ")"

def _id_de(x):
    if hasattr(x, "_id"):
        return x._id
    return _broche(x)

class PWM:
    def __init__(self, dest, freq=50, duty=None, duty_u16=None, duty_ns=None):
        self._id = _id_de(dest)
        self._freq = freq
        self._duty = 0
        self._ns = None
        self.init(None, duty, duty_u16, duty_ns)
    def init(self, freq=None, duty=None, duty_u16=None, duty_ns=None):
        if freq is not None:
            self._freq = freq
        if duty is not None:
            self.duty(duty)
        elif duty_u16 is not None:
            self.duty_u16(duty_u16)
        elif duty_ns is not None:
            self.duty_ns(duty_ns)
    def freq(self, f=None):
        if f is None:
            return self._freq
        self._freq = f
        self._appliquer()
    def _appliquer(self):
        if self._ns is not None:
            _pwm_ns(self._id, self._freq, self._ns)
        else:
            _pwm(self._id, self._freq, self._duty, 1023)
    def duty(self, d=None):
        if d is None:
            return self._duty
        self._duty = d
        self._ns = None
        _pwm(self._id, self._freq, d, 1023)
    def duty_u16(self, d=None):
        if d is None:
            return self._duty * 64
        self._duty = d // 64
        self._ns = None
        _pwm(self._id, self._freq, d, 65535)
    def duty_ns(self, ns=None):
        if ns is None:
            if self._ns is None:
                return 0
            return self._ns
        self._ns = ns
        _pwm_ns(self._id, self._freq, ns)
    def deinit(self):
        _ecrire(self._id, 0)

class TouchPad:
    def __init__(self, pin):
        self._id = _id_de(pin)
        _touche(self._id)
    def read(self):
        return _touche(self._id)
    def config(self, seuil):
        _touche(self._id, seuil)

class ADC:
    ATTN_0DB = 0
    ATTN_2_5DB = 1
    ATTN_6DB = 2
    ATTN_11DB = 3
    WIDTH_9BIT = 0
    WIDTH_10BIT = 1
    WIDTH_11BIT = 2
    WIDTH_12BIT = 3
    def __init__(self, pin, atten=None):
        self._id = _id_de(pin)
    def read(self):
        return _adc(self._id)
    def read_u16(self):
        return _adc(self._id) * 65535 // 4095
    def read_uv(self):
        return _adc(self._id) * 3300000 // 4095
    def atten(self, a):
        pass
    def width(self, w):
        pass

class UART:
    def __init__(self, id, baudrate=9600, bits=8, parity=None, stop=1, tx=None, rx=None, timeout=0, timeout_char=0, rxbuf=256, txbuf=256):
        self._k = id
        self._tx = -1
        self._rx = -1
        self.init(baudrate, bits, parity, stop, tx, rx, timeout, timeout_char, rxbuf, txbuf)
    def init(self, baudrate=9600, bits=8, parity=None, stop=1, tx=None, rx=None, timeout=0, timeout_char=0, rxbuf=256, txbuf=256):
        if tx is not None:
            self._tx = _id_de(tx)
        if rx is not None:
            self._rx = _id_de(rx)
        self._delai = timeout
        self._suite = max(timeout_char, 1)
        _serie_ouvrir(self._k, baudrate, bits, -1 if parity is None else parity, stop, self._tx, self._rx, rxbuf)
    def any(self):
        return _serie_dispo(self._k)
    def _attendre(self, n, ligne):
        debut = _serie_heure()
        vu = _serie_dispo(self._k)
        while vu < n and not (ligne and b"\\n" in _serie_voir(self._k)):
            if _serie_heure() - debut >= (self._delai if vu == 0 else max(self._delai, self._suite)):
                break
            _pause(1)
            maintenant = _serie_dispo(self._k)
            if maintenant > vu:
                debut = _serie_heure()
                vu = maintenant
    def read(self, n=-1):
        self._attendre(n if n > 0 else 1000000, False) if self._delai else None
        vu = _serie_dispo(self._k)
        if vu == 0:
            return None
        return _serie_prendre(self._k, vu if n < 0 else n)
    def readline(self):
        self._attendre(1000000, True) if self._delai else None
        texte = _serie_voir(self._k)
        if not texte:
            return None
        i = texte.find(b"\\n")
        return _serie_prendre(self._k, len(texte) if i < 0 else i + 1)
    def write(self, donnees):
        return _serie_ecrire(self._k, donnees)
    def txdone(self):
        return _serie_reste(self._k) == 0
    def flush(self):
        _pause(_serie_reste(self._k))
    def deinit(self):
        _serie_fermer(self._k)

def time_pulse_us(pin, pulse_level, timeout_us=1000000):
    return _impulsion(_id_de(pin), pulse_level, timeout_us)
`
// Les cinq octets du capteur, lus comme dans dht.py de MicroPython : un DHT11 ne donne que des nombres entiers.
const dhtSource=`class DHTBase:
    def __init__(self, pin):
        self._id = pin._id
        self.buf = [0, 0, 0, 0, 0]
    def measure(self):
        self.buf = _dht_mesurer(self._id)
class DHT11(DHTBase):
    def humidity(self):
        return self.buf[0]
    def temperature(self):
        return self.buf[2]
class DHT22(DHTBase):
    def humidity(self):
        return round((self.buf[0] << 8 | self.buf[1]) * 0.1, 1)
    def temperature(self):
        t = round(((self.buf[2] & 0x7F) << 8 | self.buf[3]) * 0.1, 1)
        return -t if self.buf[2] & 0x80 else t
`
const neopixelSource=`class NeoPixel:
    def __init__(self, pin, n, bpp=3, timing=1):
        self.n = n
        self._id = _ruban(pin._id, n)
        self._couleurs = [(0, 0, 0)] * n
    def __len__(self):
        return self.n
    def __setitem__(self, i, couleur):
        self._couleurs[i] = couleur
        _pixel(self._id, i, couleur)
    def __getitem__(self, i):
        return self._couleurs[i]
    def fill(self, couleur):
        for i in range(self.n):
            self._couleurs[i] = couleur
        _pixel(self._id, -1, couleur)
    def write(self):
        _afficher(self._id)
`
const oneWireSource=`class OneWire:
    def __init__(self, pin):
        if hasattr(pin, "_id"):
            self._id = pin._id
        else:
            self._id = _broche(pin)
    def scan(self):
        return _ow_scan(self._id)
`
const dsSource=`class DS18X20:
    def __init__(self, ow):
        self._id = ow._id
    def scan(self):
        return _ow_scan(self._id)
    def convert_temp(self):
        _ow_convertir(self._id)
    def read_temp(self, rom):
        return _ow_lire(self._id, rom)
`
