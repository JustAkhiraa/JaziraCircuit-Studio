// Python du Raspberry Pi : gpiozero, RPi.GPIO et signal.pause(), écrits sur les broches du studio.
// Comme sur la carte, les broches sont relâchées quand le programme se termine : une LED s'éteint sans pause().
const piModules=['gpiozero','signal','RPi.GPIO','RPi']
const piBoards=new Set(['pi4','pi5'])
function piModule(name,vm,fn,n,getRun){
 if(!piModules.includes(name))return null
 const V=PYMINI.valeurs
 if(name==='signal')return {source:'import time as _time\nSIGINT = 2\nSIGTERM = 15\ndef signal(numero, action):\n    return None\ndef pause():\n    while True:\n        _time.sleep(0.01)\n'}
 if(name==='RPi')return {source:''}
 if(!piBoards.has(vm.model))throw new V.Erreur(name+' est faite pour le Raspberry Pi. Sur cette carte, emploie « from machine import Pin ».',0,'ModuleNotFoundError')
 vm.pyEnd=()=>{for(const t of vm.piTimers||[])t.stop();vm.piTimers=null;for(const p of vm.piPins||[]){vm.detach(p);vm.call('digitalWrite',[p,0]);vm.call('pinMode',[p,0])}vm.piPins=null}
 const pin=(x,l)=>{
  // 17, "GPIO17", "BCM17" ou "BOARD11".
  const s=x?.t==='str'?x.v.trim().toUpperCase():null,board=s?.match(/^(?:BOARD|J8:)(\d+)$/),v=board?pins[vm.model][board[1]-1]?.num:s?+(s.match(/^(?:GPIO|BCM)?(\d+)$/)?.[1]??NaN):n(x,l)
  if(v==null||!pins[vm.model].some(p=>p.num===v))throw new V.Erreur('La broche '+(s||v)+' n’existe pas. Choisis un numéro GPIO de 0 à 27.',l,'ValueError')
  ;(vm.piPins??=new Set()).add(v);return v
 }
 // Nombre de valeurs attendues par une fonction : gpiozero donne l'objet seulement à celles qui le demandent.
 const wants=f=>f?.t==='lie'?wants(f.f)-1:f?.t==='fonction'?f.params.filter(p=>!p.reste&&!p.kw&&p.defaut==null).length:0
 const vars={
  _broche:fn('_broche',([x],_,l)=>V.Ent(pin(x,l))),
  _physique:fn('_physique',([x],_,l)=>pin(V.Str('BOARD'+n(x,l)),l)&&V.Ent(pin(V.Str('BOARD'+n(x,l)),l))),
  _sortie:fn('_sortie',([p],_,l)=>{vm.call('pinMode',[n(p,l),1])}),
  // 0 : sans rappel, 1 : rappel vers 3,3 V, 2 : rappel vers la masse.
  _entree:fn('_entree',([p,pull],_,l)=>{vm.call('pinMode',[n(p,l),[0,2,3][n(pull,l)]])}),
  _ecrire:fn('_ecrire',([p,v],_,l)=>{vm.call('digitalWrite',[n(p,l),V.vrai(v)?1:0])}),
  _lire:fn('_lire',([p],_,l)=>V.Ent(vm.call('digitalRead',[n(p,l)]))),
  // PWM par logiciel, comme RPi.GPIO : chaque broche garde son propre signal (pinmux.js).
  _pwm:fn('_pwm',([p,f,d],_,l)=>{(vm.softPwm??=new Set()).add(n(p,l));vm.call('pulseDuty',[n(p,l),n(f,l),Math.round(Math.max(0,Math.min(1,n(d,l)))*10000),10000])}),
  _largeur:fn('_largeur',([p,s],_,l)=>{const t=n(s,l);if(t>0)vm.call('pulseNs',[n(p,l),50,Math.round(t*1e9)]);else vm.call('digitalWrite',[n(p,l),0])}),
  _echo:fn('_echo',([t,e],_,l)=>{const a=n(t,l);vm.call('digitalWrite',[a,1]);vm.wake=Math.max(vm.now,vm.wake)+.01;vm.call('digitalWrite',[a,0]);return V.Flo(vm.call('pulseIn',[n(e,l),1,40000])/1e6)}),
  _surveiller:fn('_surveiller',([p,f],_,l)=>{const id=n(p,l);if(f.t==='none')vm.detach(id);else vm.attach(id,1,()=>getRun().appeler(f,[]),'gpio')}),
  _apres:fn('_apres',([t,again,f],_,l)=>{const timer=vm.addTimer(Math.max(1,n(t,l)*1000),V.vrai(again),()=>getRun().appeler(f,[]));(vm.piTimers??=new Set()).add(timer);return {t:'natif',nom:'minuterie',fn:()=>{timer.stop();vm.piTimers?.delete(timer);return V.Nul}}}),
  _demande:fn('_demande',([f])=>V.Ent(wants(f))),
  _dire:fn('_dire',([x])=>{const text=x.v;if(!(vm.piSaid??=new Set()).has(text)){vm.piSaid.add(text);vm.log.push({t:Math.max(vm.now,vm.wake),text:text+'\n'})}}),
  _pi5:V.Bool?V.Bool(vm.model==='pi5'):V.Ent(+(vm.model==='pi5'))
 }
 return {vars,source:name==='gpiozero'?piZeroSource:piGpioSource}
}
const piZeroSource=`import time as _time

def _appeler(action, objet):
    if action is not None:
        if _demande(action) > 0:
            action(objet)
        else:
            action()

class Device:
    def __init__(self):
        self.closed = False
    def close(self):
        self.closed = True
    def __enter__(self):
        return self
    def __exit__(self, a, b, c):
        self.close()

class OutputDevice(Device):
    def __init__(self, pin, active_high=True, initial_value=False):
        self.closed = False
        self._pin = _broche(pin)
        self._haut = active_high
        self._valeur = 0
        self._minuterie = None
        self._reste = None
        _sortie(self._pin)
        if initial_value is not None:
            self._poser(1 if initial_value else 0)
    def _poser(self, v):
        self._valeur = v
        _ecrire(self._pin, bool(v) == self._haut)
    def _arreter(self):
        if self._minuterie is not None:
            self._minuterie()
            self._minuterie = None
    def on(self):
        self._arreter()
        self._poser(1)
    def off(self):
        self._arreter()
        self._poser(0)
    def toggle(self):
        self._arreter()
        self._poser(0 if self._valeur else 1)
    @property
    def value(self):
        return self._valeur
    @value.setter
    def value(self, v):
        self._arreter()
        self._poser(1 if v else 0)
    @property
    def is_active(self):
        return bool(self._valeur)
    @property
    def pin(self):
        return 'GPIO' + str(self._pin)
    def close(self):
        self._arreter()
        self._poser(0)
        _entree(self._pin, 0)
        self.closed = True
    # Suite d'étapes (durée, valeur), répétée n fois ou sans fin.
    def _suite(self, etapes, n, background):
        self._arreter()
        etapes = [e for e in etapes if e[0] > 0]
        if background:
            self._etapes = etapes
            self._rang = 0
            self._reste = n
            self._avancer()
        else:
            tour = 0
            while n is None or tour < n:
                for duree, v in etapes:
                    self._poser(v)
                    _time.sleep(duree)
                tour += 1
            self._poser(0)
    def _avancer(self):
        self._minuterie = None
        if self._rang >= len(self._etapes):
            self._rang = 0
            if self._reste is not None:
                self._reste -= 1
                if self._reste <= 0:
                    self._poser(0)
                    return
        duree, v = self._etapes[self._rang]
        self._rang += 1
        self._poser(v)
        self._minuterie = _apres(duree, False, self._avancer)

class DigitalOutputDevice(OutputDevice):
    def blink(self, on_time=1, off_time=1, n=None, background=True):
        self._suite([(on_time, 1), (off_time, 0)], n, background)

class LED(DigitalOutputDevice):
    @property
    def is_lit(self):
        return bool(self._valeur)

class Buzzer(DigitalOutputDevice):
    def beep(self, on_time=1, off_time=1, n=None, background=True):
        self.blink(on_time, off_time, n, background)

class PWMOutputDevice(OutputDevice):
    def __init__(self, pin, active_high=True, initial_value=0, frequency=100):
        self._frequence = frequency
        OutputDevice.__init__(self, pin, active_high, None)
        self._poser(initial_value or 0)
    def _poser(self, v):
        if v < 0 or v > 1:
            raise ValueError('La valeur va de 0 à 1.')
        self._valeur = v
        _pwm(self._pin, self._frequence, v if self._haut else 1 - v)
    def toggle(self):
        self._arreter()
        self._poser(1 - self._valeur)
    @property
    def value(self):
        return self._valeur
    @value.setter
    def value(self, v):
        self._arreter()
        self._poser(v)
    @property
    def frequency(self):
        return self._frequence
    @frequency.setter
    def frequency(self, f):
        self._frequence = f
        self._poser(self._valeur)
    def blink(self, on_time=1, off_time=1, fade_in_time=0, fade_out_time=0, n=None, background=True):
        etapes = []
        for i in range(int(fade_in_time * 25)):
            etapes.append((0.04, i / (fade_in_time * 25)))
        etapes.append((on_time, 1))
        for i in range(int(fade_out_time * 25)):
            etapes.append((0.04, 1 - i / (fade_out_time * 25)))
        etapes.append((off_time, 0))
        self._suite(etapes, n, background)
    def pulse(self, fade_in_time=1, fade_out_time=1, n=None, background=True):
        self.blink(0, 0, fade_in_time, fade_out_time, n, background)

class PWMLED(PWMOutputDevice):
    @property
    def is_lit(self):
        return self._valeur > 0

class RGBLED(Device):
    def __init__(self, red, green, blue, active_high=True, initial_value=(0, 0, 0), pwm=True):
        self.closed = False
        self._leds = [PWMLED(p, active_high) for p in (red, green, blue)]
        self.color = initial_value
    @property
    def color(self):
        return tuple([l.value for l in self._leds])
    @color.setter
    def color(self, c):
        for i in range(3):
            self._leds[i].value = c[i]
    @property
    def value(self):
        return self.color
    @value.setter
    def value(self, c):
        self.color = c
    @property
    def is_lit(self):
        return any(self.color)
    def on(self):
        self.color = (1, 1, 1)
    def off(self):
        self.color = (0, 0, 0)
    def toggle(self):
        self.color = tuple([1 - v for v in self.color])

class LEDBoard(Device):
    def __init__(self, *pins, pwm=False, active_high=True, initial_value=False):
        self.closed = False
        self.leds = [PWMLED(p, active_high) if pwm else LED(p, active_high, initial_value) for p in pins]
    def __len__(self):
        return len(self.leds)
    def __getitem__(self, i):
        return self.leds[i]
    def __iter__(self):
        return iter(self.leds)
    def on(self, *rangs):
        for i in rangs or range(len(self.leds)):
            self.leds[i].on()
    def off(self, *rangs):
        for i in rangs or range(len(self.leds)):
            self.leds[i].off()
    def toggle(self, *rangs):
        for i in rangs or range(len(self.leds)):
            self.leds[i].toggle()
    def blink(self, on_time=1, off_time=1, n=None, background=True):
        for i in range(len(self.leds)):
            self.leds[i].blink(on_time, off_time, n, background or i < len(self.leds) - 1)
    @property
    def value(self):
        return tuple([l.value for l in self.leds])
    @value.setter
    def value(self, v):
        for i in range(len(self.leds)):
            self.leds[i].value = v[i]

class TrafficLights(LEDBoard):
    def __init__(self, red, amber, green, pwm=False):
        LEDBoard.__init__(self, red, amber, green, pwm=pwm)
        self.red = self.leds[0]
        self.amber = self.leds[1]
        self.yellow = self.leds[1]
        self.green = self.leds[2]

class Servo(Device):
    def __init__(self, pin, initial_value=0, min_pulse_width=0.001, max_pulse_width=0.002, frame_width=0.02):
        self.closed = False
        self._pin = _broche(pin)
        self._bas = min_pulse_width
        self._haut = max_pulse_width
        _sortie(self._pin)
        self.value = initial_value
    @property
    def value(self):
        return self._valeur
    @value.setter
    def value(self, v):
        if v is not None and (v < -1 or v > 1):
            raise ValueError('La position va de -1 à 1.')
        self._valeur = v
        _largeur(self._pin, 0 if v is None else self._bas + (v + 1) / 2 * (self._haut - self._bas))
    def min(self):
        self.value = -1
    def mid(self):
        self.value = 0
    def max(self):
        self.value = 1
    def detach(self):
        self.value = None

class AngularServo(Servo):
    def __init__(self, pin, initial_angle=0, min_angle=-90, max_angle=90, min_pulse_width=0.001, max_pulse_width=0.002, frame_width=0.02):
        self.min_angle = min_angle
        self.max_angle = max_angle
        Servo.__init__(self, pin, None, min_pulse_width, max_pulse_width, frame_width)
        self.angle = initial_angle
    @property
    def angle(self):
        if self._valeur is None:
            return None
        return self.min_angle + (self._valeur + 1) / 2 * (self.max_angle - self.min_angle)
    @angle.setter
    def angle(self, a):
        self.value = None if a is None else (a - self.min_angle) / (self.max_angle - self.min_angle) * 2 - 1

class Motor(Device):
    def __init__(self, forward, backward, enable=None, pwm=True):
        self.closed = False
        self._avant = PWMOutputDevice(forward)
        self._arriere = PWMOutputDevice(backward)
        self._marche = OutputDevice(enable, True, True) if enable is not None else None
    def forward(self, speed=1):
        self._arriere.off()
        self._avant.value = speed
    def backward(self, speed=1):
        self._avant.off()
        self._arriere.value = speed
    def stop(self):
        self._avant.off()
        self._arriere.off()
    def reverse(self):
        self.value = -self.value
    @property
    def value(self):
        return self._avant.value - self._arriere.value
    @value.setter
    def value(self, v):
        if v >= 0:
            self.forward(v)
        else:
            self.backward(-v)
    @property
    def is_active(self):
        return self.value != 0

class DigitalInputDevice(Device):
    def __init__(self, pin, pull_up=False, active_state=None, bounce_time=None):
        if pull_up is None and active_state is None:
            raise ValueError('Avec pull_up=None, précise active_state=True ou False.')
        self.closed = False
        self._pin = _broche(pin)
        self._niveau = (not pull_up) if active_state is None else active_state
        self._rebond = bounce_time or 0
        self._quand = None
        self._fin = None
        self._heure = -1000000
        self._depuis = _time.ticks_ms()
        _entree(self._pin, 0 if pull_up is None else 1 if pull_up else 2)
        self._dernier = self.is_active
        _surveiller(self._pin, self._change)
    @property
    def is_active(self):
        return bool(_lire(self._pin)) == self._niveau
    @property
    def value(self):
        return 1 if self.is_active else 0
    @property
    def pin(self):
        return 'GPIO' + str(self._pin)
    def _change(self):
        t = _time.ticks_ms()
        actif = self.is_active
        if actif == self._dernier or t - self._heure < self._rebond * 1000:
            return
        self._heure = t
        self._depuis = t
        self._dernier = actif
        self._apres(actif)
        _appeler(self._quand if actif else self._fin, self)
    def _apres(self, actif):
        pass
    def _attendre(self, etat, timeout):
        debut = _time.ticks_ms()
        while self.is_active != etat:
            if timeout is not None and _time.ticks_ms() - debut >= timeout * 1000:
                return False
            _time.sleep(0.002)
        return True
    @property
    def active_time(self):
        return (_time.ticks_ms() - self._depuis) / 1000 if self.is_active else None
    @property
    def inactive_time(self):
        return None if self.is_active else (_time.ticks_ms() - self._depuis) / 1000
    def wait_for_active(self, timeout=None):
        return self._attendre(True, timeout)
    def wait_for_inactive(self, timeout=None):
        return self._attendre(False, timeout)
    @property
    def when_activated(self):
        return self._quand
    @when_activated.setter
    def when_activated(self, f):
        self._quand = f
    @property
    def when_deactivated(self):
        return self._fin
    @when_deactivated.setter
    def when_deactivated(self, f):
        self._fin = f
    def close(self):
        _surveiller(self._pin, None)
        self.closed = True

class Button(DigitalInputDevice):
    def __init__(self, pin, pull_up=True, active_state=None, bounce_time=None, hold_time=1, hold_repeat=False):
        self.hold_time = hold_time
        self.hold_repeat = hold_repeat
        self._tenu = None
        self._garde = None
        DigitalInputDevice.__init__(self, pin, pull_up, active_state, bounce_time)
    def _apres(self, actif):
        if self._garde is not None:
            self._garde()
            self._garde = None
        if actif and self._tenu is not None:
            self._garde = _apres(self.hold_time, self.hold_repeat, self._maintenu)
    def _maintenu(self):
        if self.is_active:
            _appeler(self._tenu, self)
    @property
    def is_pressed(self):
        return self.is_active
    @property
    def is_held(self):
        return self.is_active and self.active_time >= self.hold_time
    @property
    def held_time(self):
        return self.active_time - self.hold_time if self.is_held else None
    def wait_for_press(self, timeout=None):
        return self._attendre(True, timeout)
    def wait_for_release(self, timeout=None):
        return self._attendre(False, timeout)
    @property
    def when_pressed(self):
        return self._quand
    @when_pressed.setter
    def when_pressed(self, f):
        self._quand = f
    @property
    def when_released(self):
        return self._fin
    @when_released.setter
    def when_released(self, f):
        self._fin = f
    @property
    def when_held(self):
        return self._tenu
    @when_held.setter
    def when_held(self, f):
        self._tenu = f

class MotionSensor(DigitalInputDevice):
    def __init__(self, pin, pull_up=False, active_state=None, queue_len=1, sample_rate=10, threshold=0.5):
        DigitalInputDevice.__init__(self, pin, pull_up, active_state)
    @property
    def motion_detected(self):
        return self.is_active
    def wait_for_motion(self, timeout=None):
        return self._attendre(True, timeout)
    def wait_for_no_motion(self, timeout=None):
        return self._attendre(False, timeout)
    @property
    def when_motion(self):
        return self._quand
    @when_motion.setter
    def when_motion(self, f):
        self._quand = f
    @property
    def when_no_motion(self):
        return self._fin
    @when_no_motion.setter
    def when_no_motion(self, f):
        self._fin = f

class DistanceSensor(Device):
    def __init__(self, echo, trigger, queue_len=9, max_distance=1, threshold_distance=0.3, partial=False):
        self.closed = False
        self._echo = _broche(echo)
        self._trigger = _broche(trigger)
        self.max_distance = max_distance
        self.threshold_distance = threshold_distance
        _sortie(self._trigger)
        _entree(self._echo, 0)
    @property
    def value(self):
        duree = _echo(self._trigger, self._echo)
        return min(1.0, duree * 343.26 / 2 / self.max_distance) if duree > 0 else 1.0
    @property
    def distance(self):
        return self.value * self.max_distance
    @property
    def in_range(self):
        return self.distance <= self.threshold_distance
`
const piGpioSource=`import time as _time
BCM = 11
BOARD = 10
OUT = 0
IN = 1
LOW = 0
HIGH = 1
PUD_OFF = 20
PUD_DOWN = 21
PUD_UP = 22
RISING = 31
FALLING = 32
BOTH = 33
_choix = {'mode': None}
_etats = {}
_fronts = {}
if _pi5:
    _dire('Note : sur un vrai Raspberry Pi 5, RPi.GPIO demande le paquet rpi-lgpio, qui garde les mêmes appels.')

def setmode(mode):
    _choix['mode'] = mode
def getmode():
    return _choix['mode']
def setwarnings(oui):
    pass
def _num(canal):
    if _choix['mode'] is None:
        raise RuntimeError('Choisis la numérotation : GPIO.setmode(GPIO.BCM) ou GPIO.setmode(GPIO.BOARD).')
    return _physique(canal) if _choix['mode'] == BOARD else _broche(canal)
def _liste(canal):
    return canal if isinstance(canal, (list, tuple)) else [canal]
def setup(canal, sens, pull_up_down=PUD_OFF, initial=None):
    for c in _liste(canal):
        p = _num(c)
        _etats[p] = sens
        if sens == OUT:
            _sortie(p)
            if initial is not None:
                _ecrire(p, initial)
        else:
            _entree(p, 1 if pull_up_down == PUD_UP else 2 if pull_up_down == PUD_DOWN else 0)
def output(canal, valeur):
    canaux = _liste(canal)
    for i in range(len(canaux)):
        p = _num(canaux[i])
        if _etats.get(p) != OUT:
            raise RuntimeError('Cette broche n\\'est pas une sortie : GPIO.setup(' + str(canaux[i]) + ', GPIO.OUT) manque.')
        _ecrire(p, valeur[i] if isinstance(valeur, (list, tuple)) else valeur)
def input(canal):
    p = _num(canal)
    if p not in _etats:
        raise RuntimeError('Prépare d\\'abord cette broche : GPIO.setup(' + str(canal) + ', GPIO.IN).')
    return _lire(p)
def cleanup(canal=None):
    for p in list(_etats) if canal is None else [_num(c) for c in _liste(canal)]:
        _surveiller(p, None)
        _entree(p, 0)
        if p in _etats:
            del _etats[p]
    if canal is None:
        _choix['mode'] = None

class _Front:
    def __init__(self, canal, sens, action, rebond):
        self.canal = canal
        self.p = _num(canal)
        self.sens = sens
        self.actions = [action] if action is not None else []
        self.rebond = rebond or 0
        self.vu = False
        self.heure = -1000000
        self.dernier = _lire(self.p)
        _surveiller(self.p, self.change)
    def change(self):
        v = _lire(self.p)
        avant = self.dernier
        self.dernier = v
        t = _time.ticks_ms()
        if v == avant or (self.sens == RISING and not v) or (self.sens == FALLING and v) or t - self.heure < self.rebond:
            return
        self.heure = t
        self.vu = True
        for a in self.actions:
            a(self.canal)

def add_event_detect(canal, sens, callback=None, bouncetime=None):
    p = _num(canal)
    if p in _fronts:
        raise RuntimeError('Cette broche est déjà surveillée : GPIO.remove_event_detect() d\\'abord.')
    _fronts[p] = _Front(canal, sens, callback, bouncetime)
def add_event_callback(canal, action):
    _fronts[_num(canal)].actions.append(action)
def remove_event_detect(canal):
    p = _num(canal)
    _surveiller(p, None)
    if p in _fronts:
        del _fronts[p]
def event_detected(canal):
    f = _fronts.get(_num(canal))
    vu = f is not None and f.vu
    if f is not None:
        f.vu = False
    return vu
def wait_for_edge(canal, sens, bouncetime=None, timeout=None):
    f = _Front(canal, sens, None, bouncetime)
    debut = _time.ticks_ms()
    while not f.vu:
        if timeout is not None and _time.ticks_ms() - debut >= timeout:
            _surveiller(f.p, None)
            return None
        _time.sleep(0.001)
    _surveiller(f.p, None)
    return canal

class PWM:
    def __init__(self, canal, frequence):
        self._p = _num(canal)
        self._f = frequence
        self._d = 0
        self._marche = False
    def _poser(self):
        if self._marche:
            _pwm(self._p, self._f, self._d / 100)
    def start(self, rapport):
        self._marche = True
        self.ChangeDutyCycle(rapport)
    def ChangeDutyCycle(self, rapport):
        if rapport < 0 or rapport > 100:
            raise ValueError('Le rapport cyclique va de 0 à 100.')
        self._d = rapport
        self._poser()
    def ChangeFrequency(self, frequence):
        self._f = frequence
        self._poser()
    def stop(self):
        self._marche = False
        _ecrire(self._p, 0)
`
