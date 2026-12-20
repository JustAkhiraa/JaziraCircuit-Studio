// asyncio (uasyncio) sur PyMini : tâches, attentes, événements, verrous. L'ordre est celui de MicroPython :
// la tâche dont l'heure est la plus ancienne passe d'abord, et garde la main jusqu'à son prochain await.
const asyncModules=['asyncio','uasyncio']
function asyncModule(name,vm,fn,getRun){
 if(!asyncModules.includes(name))return null
 const V=PYMINI.valeurs,s=vm.pyAsync??={tasks:new Set(),seq:0,now:null},ms=()=>Math.max(vm.now,vm.wake)
 const box=(kind,x)=>({t:'natif',nom:kind,fn:()=>V.Nul,box:x}),coro=(nom,body)=>({t:'generateur',coroutine:true,nom,it:body(),fini:false,id:0})
 const at=(t,time)=>{t.at=time;t.seq=++s.seq}
 const wake=t=>{t.on?.waiters.delete(t);t.on=null;at(t,ms())}
 const cancelled=()=>{const e=new V.Erreur('Tâche annulée.',0,'CancelledError','');e.famille=['CancelledError','BaseException'];return e}
 function spawn(c,l){
  if(c?.t!=='generateur'||!c.coroutine)throw new V.Erreur('Une tâche se crée avec une fonction async appelée : create_task(clignoter()).',l,'TypeError')
  if(c.demarre)throw new V.Erreur('Cette coroutine a déjà servi : rappelle la fonction.',l,'RuntimeError')
  c.demarre=true
  const t={coro:c,name:c.nom,done:false,value:V.Nul,error:null,raise:null,waiters:new Set(),on:null,ctx:[[],[]]}
  at(t,ms());s.tasks.add(t);return t
 }
 function finish(t,value,error){
  t.done=true;t.value=value;t.error=error;t.coro.fini=true;s.tasks.delete(t)
  if(error&&!t.main&&!t.waiters.size&&error.classe!=='CancelledError')vm.log.push({t:ms(),text:"Task exception wasn't retrieved\n"+t.name+'()'+(error.ligne?', ligne '+error.ligne:'')+' · '+error.classe+' : '+error.message+'\n'})
  for(const w of [...t.waiters])wake(w)
 }
 // Attendre un signal ou la fin d'une tâche, avec ou sans limite.
 function* hold(on,limit){yield {attend:{on,at:limit??Infinity}}}
 function* loop([first],named,l){
  if(s.now)throw new V.Erreur('asyncio.run() tourne déjà. Dans une tâche, emploie await.',l,'RuntimeError')
  const run=getRun(),base=run.contexte.hauteur(),main=first?spawn(first,l):{done:false};main.main=true
  try{
   while(!main.done){
    const now=ms();let best=null,next=Infinity,listening=false
    for(const t of s.tasks){
     if(t.at<=now+1e-9){if(!best||t.at<best.at||t.at===best.at&&t.seq<best.seq)best=t}
     else{next=Math.min(next,t.at);if(t.on)listening=true}
    }
    if(!best){
     // Une interruption peut lever un signal : on regarde alors chaque milliseconde.
     vm.wake=Math.max(vm.now,Math.min(next,now+(listening?1:next<Infinity?Infinity:10)))
     yield {repos:true};continue
    }
    best.on?.waiters.delete(best);best.on=null;best.at=Infinity;best.started=true
    s.now=best;run.contexte.remettre(best.ctx)
    let r
    try{
     for(;;){
      const error=best.raise;best.raise=null
      r=error?best.coro.it.throw(error):best.coro.it.next()
      if(r.done||r.value?.attend)break
      yield r.value
     }
    }catch(e){
     if(!e?.estPy)throw e
     run.contexte.retirer(base);finish(best,V.Nul,e);continue
    }finally{s.now=null}
    best.ctx=run.contexte.retirer(base)
    if(r.done)finish(best,r.value||V.Nul,null)
    else{const w=r.value.attend;best.on=w.on||null;w.on?.waiters.add(best);at(best,w.at)}
   }
  }finally{s.now=null}
  // Comme sur la carte, run() s'arrête avec sa tâche. L'oubli est fréquent : le studio le signale.
  const idle=[...s.tasks].filter(t=>!t.started)
  if(idle.length)vm.log.push({t:ms(),text:'asyncio.run() est fini avant '+idle.map(t=>t.name+'()').join(', ')+'. Termine main() par un await qui dure : await asyncio.gather(…).\n'})
  if(main.error)throw main.error
  return main.value
 }
 const time=(x,l,k)=>{if(!x||!V.estNombre(x))throw new V.Erreur('sleep() attend un nombre.',l,'TypeError');return Math.max(0,V.num(x)*k)}
 const vars={
  _courir:{...fn('_courir',(_,__,l)=>{throw new V.Erreur('asyncio.run() s’écrit seul sur sa ligne.',l,'RuntimeError')}),pas:loop},
  _creer:fn('_creer',([c],_,l)=>box('tâche',spawn(c,l))),
  _nom:fn('_nom',([c])=>V.Str(c.nom||'')),
  _ici:fn('_ici',()=>s.now?box('tâche',s.now):V.Nul),
  sleep:fn('sleep',([t],_,l)=>{const d=time(t,l,1000);return coro('sleep',function*(){yield {attend:{at:ms()+d}};return V.Nul})}),
  sleep_ms:fn('sleep_ms',([t],_,l)=>{const d=time(t,l,1);return coro('sleep_ms',function*(){yield {attend:{at:ms()+d}};return V.Nul})}),
  _finie:fn('_finie',([t])=>V.Bool(t.box.done)),
  _annuler:fn('_annuler',([t])=>{const x=t.box;if(x.done||x===s.now)return V.Bool(false);x.raise=cancelled();wake(x);return V.Bool(true)}),
  // Rend False si la limite est passée avant la fin de la tâche.
  _rejoindre:fn('_rejoindre',([t,limit])=>coro('attente',function*(){
   const x=t.box,end=limit&&V.estNombre(limit)?ms()+V.num(limit):Infinity
   while(!x.done&&ms()<end-1e-9)yield* hold(x,end)
   return V.Bool(x.done)
  })),
  _resultat:fn('_resultat',([t])=>{if(t.box.error)throw t.box.error;return t.box.value}),
  _signal:fn('_signal',()=>box('signal',{set:false,waiters:new Set()})),
  _lever:fn('_lever',([e,on])=>{e.box.set=V.vrai(on);if(e.box.set)for(const w of [...e.box.waiters])wake(w)}),
  _suivant:fn('_suivant',([e])=>{const w=[...e.box.waiters][0];if(w)wake(w)}),
  _leve:fn('_leve',([e])=>V.Bool(e.box.set)),
  _attendre:fn('_attendre',([e])=>coro('attente',function*(){yield* hold(e.box);return V.Nul})),
  ticks:fn('ticks',()=>V.Ent(Math.floor(ms()))),
  ticks_add:fn('ticks_add',([a,b],_,l)=>V.Ent(V.num(a)+V.num(b))),
  ticks_diff:fn('ticks_diff',([a,b],_,l)=>V.Ent(V.num(a)-V.num(b)))
 }
 return {vars,source:asyncSource+(typeof asyncStreams==='string'?asyncStreams:'')}
}
const asyncSource=`class CancelledError(BaseException):
    pass
class TimeoutError(Exception):
    pass
class Task:
    def __init__(self, tache, coro):
        self._t = tache
        self.coro = coro
    def done(self):
        return _finie(self._t)
    def cancel(self):
        return _annuler(self._t)
    async def __await__(self):
        await _rejoindre(self._t, None)
        return _resultat(self._t)
def create_task(coro):
    return Task(_creer(coro), coro)
def current_task():
    t = _ici()
    if t is None:
        raise RuntimeError("no running event loop")
    return Task(t, None)
def run(coro):
    return _courir(coro)
async def wait_for_ms(coro, delai):
    t = coro if isinstance(coro, Task) else create_task(coro)
    if delai is None:
        return await t
    ok = await _rejoindre(t._t, delai)
    if not ok:
        t.cancel()
        await _rejoindre(t._t, None)
        raise TimeoutError()
    return _resultat(t._t)
def wait_for(coro, timeout):
    return wait_for_ms(coro, None if timeout is None else timeout * 1000)
async def gather(*coros, return_exceptions=False):
    taches = [c if isinstance(c, Task) else create_task(c) for c in coros]
    valeurs = []
    for t in taches:
        try:
            v = await t
        except Exception as e:
            if not return_exceptions:
                raise
            v = e
        valeurs.append(v)
    return valeurs
class Event:
    def __init__(self):
        self._e = _signal()
    def is_set(self):
        return _leve(self._e)
    def set(self):
        _lever(self._e, True)
    def clear(self):
        _lever(self._e, False)
    async def wait(self):
        while not _leve(self._e):
            await _attendre(self._e)
        return True
class ThreadSafeFlag(Event):
    async def wait(self):
        while not _leve(self._e):
            await _attendre(self._e)
        _lever(self._e, False)
class Lock:
    def __init__(self):
        self._pris = False
        self._e = _signal()
    def locked(self):
        return self._pris
    async def acquire(self):
        while self._pris:
            await _attendre(self._e)
        self._pris = True
        return True
    def release(self):
        if not self._pris:
            raise RuntimeError("Lock not acquired")
        self._pris = False
        _suivant(self._e)
    async def __aenter__(self):
        await self.acquire()
        return self
    async def __aexit__(self, a, b, c):
        self.release()
class Loop:
    def create_task(self, coro):
        return create_task(coro)
    def run_until_complete(self, coro):
        return _courir(coro)
    def run_forever(self):
        return _courir(None)
    def stop(self):
        pass
    def close(self):
        pass
def get_event_loop():
    return Loop()
def new_event_loop():
    return Loop()
`
