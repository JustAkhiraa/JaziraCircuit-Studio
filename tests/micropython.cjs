// Exécuter avec node tests/micropython.cjs. PyMini : banc du vrai Python, pas à pas, modules de la carte, secours.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=['draw','model','boards','solver','board-specs','rp1','pinmux','pin-jobs','trace','live-faults','net','rfid-lib','badge-memory','servo-lib','display-lib','files','files-arduino','files-python','sleep','sleep-python','touch-sense','power','avr-names','avr-registers','avr-sleep','tft-lib','net-socket','net-async','ble','ble-phone','ble-arduino','radio154','zigbee','thread','zigbee-arduino','thread-arduino','net-arduino','net-time','arduino-json','serial','net-python','cpp','kit-lib','sensor-lib','light-lib','debugger','engine','electric','programs','modules','plan','schema','workshop','versions','board-tools','ledc','extra','logic','editor-tools','bench','scenario','training','inspector','esp-family','python-translate','pymini','micro-async','micro-bus','ble-python','pi-python','linux-python','micropython','esp32-examples','starters','next-boards','pinouts','compat','peripherals','exchange','led-help','buses','scenarios','hardware-art','portable','devices','collection','oled-lib','display-bus','lcd-view','analysis-tools']
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n')
// Le banc vient de PyMini : ses attentes ont été produites par python3.
const cas=JSON.parse(readFileSync(join(__dirname,'pymini-cas.json'),'utf8'))
const attendu=JSON.parse(readFileSync(join(__dirname,'pymini-attendu.json'),'utf8'))
runInNewContext(source+`
let code={},vm,io,lastSample,lastLog,samples,lastPress
const pressed=new Set(),toast=()=>{},testButton=()=>part('B')
;(${verify.toString()})()
`,{assert,console,cas,attendu})
console.log('PyMini : banc du vrai Python, pas à pas, modules de la carte et secours vérifiés.')

function verify(){
 // 1. Le banc de PyMini : chaque programme écrit exactement ce qu'écrit python3.
 for(const [nom,src] of cas){
  const r=PYMINI.executer(src)
  assert.ok(r.ok,nom+' : '+(r.erreur&&r.erreur.message))
  assert.equal(r.sortie.join('\n')+(r.sortie.length?'\n':''),attendu[nom],nom)
 }
 // Entiers en base 2, 8 et 16, masques et décalages : attentes produites par python3 le 21 décembre 2026.
 {
  const r=PYMINI.executer("a = 0x2C\nb = 0b1010\nprint(a, b, 0o17, 0xFF_FF)\nprint(a | b, a & b, a ^ b, ~a, ~-1)\nprint(a << 3, a >> 2, -9 >> 1, 1 << 31, 1 << 40)\nprint(1 + 2 << 3, 6 & 3 == 3, 5 | 1 ^ 1 & 3)\nprint(True & False, True | 2, True ^ True)\nx = 1\nx <<= 4\nx |= 3\nx >>= 1\nx &= 0xF\nx ^= 5\nprint(x)\nprint('%02x %X %o %c%c' % (10, 255, 8, 65, 'b'))\nprint('{:08b} {:02x} {:04X}'.format(5, 10, 255), f'{a:04x}', hex(a), bin(b))\nprint({1, 2} | {3}, {1, 2} & {2})\nfor i in range(8):\n    if (a >> i) & 1:\n        print(i, end=' ')\nprint()\nprint(not a & 1, -a & 0xFF)\ntry:\n    print(1.5 | 2)\nexcept TypeError:\n    print('refus')\nprint(\"a\\rb\" == \"a\" + chr(13) + \"b\", (a & 0xF0) >> 4, a if a & 4 else 0)\n")
  assert.ok(r.ok,r.erreur&&r.erreur.message);assert.equal(r.sortie.join('\n')+'\n',"44 10 15 65535\n46 8 38 -45 0\n352 11 -5 2147483648 1099511627776\n24 False 5\nFalse 3 False\n12\n0a FF 10 Ab\n00000101 0a 00FF 002c 0x2c 0b1010\n{1, 2, 3} {2}\n2 3 5 \nTrue 212\nrefus\nTrue 2 44\n",'entiers et masques')
 }
 for(const src of ['t = (1, 2)\nt[0] = 5\n','print(inconnue)\n','print(1 / 0)\n','import module_absent\n'])
  assert.equal(PYMINI.executer(src,{plafond:300000}).ok,false,src)
 // Générateurs (mise à jour de PyMini du 20 décembre) : yield et next().
 {
  const r=PYMINI.executer('def g():\n    yield 1\n    yield 2\nprint(list(g()))\nh = g()\nprint(next(h), next(h))\n',{plafond:300000})
  assert.ok(r.ok,r.erreur&&r.erreur.message)
  assert.equal(r.sortie.join('\n'),'[1, 2]\n1 2','générateurs')
 }

 // 2. Aiguillage : PyMini, ou l'ancienne traduction en secours.
 assert.equal(pyminiReady({'main.py':'from machine import Pin, PWM\nimport time, dht'}),true)
 assert.equal(pyminiReady({'main.py':'import aides','aides.py':''}),true)
 assert.equal(pyminiReady({'main.py':'import uasyncio as asyncio, struct, framebuf, ssd1306'}),true)
 assert.equal(pyminiReady({'main.py':'import pilote_absent'}),false)
 assert.equal(pyminiReady({'main.py':'led = Pin(____, Pin.OUT)'}),false)

 // 3. Sur la carte : exemple bouton (LED sur 15, bouton sur 4) et exemple DHT22 (capteur sur 27).
 const load=(data,text,extra={})=>{
  vm=null;pressed.clear()
  ;({parts,wires,files,lab}=validateProject(data))
  lab.bounce=0
  Object.assign(files,extra,{'main.py':text})
  activeFile='main.py';code.value=text
  prepareRun()
 }
 const time=ms=>{const end=vm.now+ms;while(vm.now<end)runTo(end,false)}
 const lit=()=>io.lights().D>0
 const out=()=>vm.log.map(e=>e.text).join('')
 const board=exampleProject(0),dhtBoard=exampleProject(1)
 files={'main.py':'print(1)'};activeFile='main.py'
 assert.equal(typeof executable(),'function')

 // Une fonction qui fait des pauses avance pas à pas : la LED clignote vraiment.
 load(board,`from machine import Pin
import time
led = Pin(15, Pin.OUT)
def clignoter(n, ms):
    for i in range(n):
        led.on()
        time.sleep_ms(ms)
        led.off()
        time.sleep_ms(ms)
while True:
    clignoter(2, 100)
    print("cycle", time.ticks_ms())
    time.sleep_ms(300)`)
 assert.equal(vm.baud,115200)
 time(50);assert.equal(lit(),true)
 time(100);assert.equal(lit(),false)
 time(100);assert.equal(lit(),true)
 time(100);assert.equal(lit(),false)
 time(100);assert.match(out(),/^cycle 400\n$/)
 assert.equal(vm.log[0].t,400)

 // Interruption sur front descendant, après la fin du programme principal.
 load(board,`from machine import Pin
led = Pin(15, Pin.OUT)
bouton = Pin(4, Pin.IN, Pin.PULL_UP)
appuis = 0
def appui(p):
    global appuis
    appuis += 1
    led.value(not led.value())
    print("appui", appuis, p)
bouton.irq(trigger=Pin.IRQ_FALLING, handler=appui)
print("prêt")`)
 time(30);assert.equal(lit(),false)
 pressed.add('B');time(30);assert.equal(lit(),true)
 pressed.clear();time(30);pressed.add('B');time(30);assert.equal(lit(),false)
 assert.equal(out(),'prêt\nappui 1 Pin(4)\nappui 2 Pin(4)\n')

 // PWM, DHT22 et OSError attrapée.
 const dhtProgram=`from machine import Pin, PWM
import dht
capteur = dht.DHT22(Pin(27))
lum = PWM(Pin(15), freq=1000, duty=512)
try:
    capteur.measure()
    print("T", capteur.temperature(), "H", capteur.humidity())
except OSError as e:
    print("Erreur :", e)`
 load(dhtBoard,dhtProgram);time(20)
 const sensor=dhtBoard.parts.find(p=>p.type==='dht')
 assert.equal(out(),'T '+(sensor.temperature??22).toFixed(1)+' H '+(sensor.humidity??54).toFixed(1)+'\n')
 assert.ok(Math.abs(io.pwm[15]-512/1023)<1e-9)
 // Un DHT11 donne des nombres entiers ; la classe DHT22 lirait alors des valeurs fausses, comme en vrai.
 const small=exampleProject(1);Object.assign(small.parts.find(p=>p.type==='dht'),{kind:'DHT11',temperature:21.6,humidity:48.4})
 load(small,dhtProgram.replace('dht.DHT22','dht.DHT11'));time(20);assert.equal(out(),'T 22 H 48\n')
 load(small,dhtProgram);time(20);assert.equal(out(),'T 563.2 H 1228.8\n')
 const broken=exampleProject(1);broken.wires.shift()
 load(broken,dhtProgram);time(20)
 assert.match(out(),/^Erreur : DHT22 inaccessible/)

 // NeoPixel, ADC, math, random et ticks.
 load(board,`from machine import Pin, ADC
import neopixel, math, random, time
np = neopixel.NeoPixel(Pin(5), 3)
np[1] = (10, 20, 30)
np.fill((1, 2, 3))
np[0] = (9, 9, 9)
print(len(np), np[0])
b = Pin(4, Pin.IN, Pin.PULL_UP)
print(ADC(Pin(4)).read())
print(math.sqrt(16), math.floor(2.7), round(math.pi, 2))
random.seed(3)
print(random.randint(1, 6), random.randint(1, 6))
t0 = time.ticks_ms()
time.sleep(0.25)
print(time.ticks_diff(time.ticks_ms(), t0))`)
 time(400)
 assert.deepEqual(vm.pixelBuffers.get(5),[[9,9,9],[1,2,3],[1,2,3]])
 const lines=out().split('\n')
 assert.equal(lines[0],'3 (9, 9, 9)')
 assert.equal(lines[1],'4095')
 assert.equal(lines[2],'4.0 2 3.14')
 assert.equal(lines[4],'250')
 const dice=lines[3]
 load(board,'import random\nrandom.seed(3)\nprint(random.randint(1, 6), random.randint(1, 6))');time(10)
 assert.equal(out().trim(),dice)

 // boot.py passe avant main.py ; un fichier du projet s'importe ; ses erreurs gardent leur nom.
 load(board,'import aides\nfrom aides import double\nprint(double(4))\naides.casse()',{
  'boot.py':'print("boot")','aides.py':'def double(x):\n    return 2 * x\n\ndef casse():\n    return 1 / 0\n'})
 assert.throws(()=>time(20),/^Error: aides\.py, ligne 5 · ZeroDivisionError/)
 assert.equal(out(),'boot\n8\n')

 // Erreur de syntaxe dès le démarrage, avec sa ligne.
 assert.throws(()=>load(board,'a = 1\nif a\n    print(a)'),e=>e.line===2)

 // Une boucle sans pause compte 1 ms par tour, même dans une fonction appelée au milieu d'un calcul. Dans une compréhension, elle est arrêtée.
 load(board,'while True:\n    pass');time(100);assert.equal(Math.round(vm.now),100)
 load(board,'def f():\n    while True:\n        pass\nx = f() + 1');time(100);assert.equal(Math.round(vm.now),100)
 load(board,'def f():\n    while True:\n        pass\nx = [f() for k in range(2)]')
 assert.throws(()=>time(10),/Boucle trop longue sans pause/)

 // input() lit le moniteur série et attend la ligne suivante.
 load(board,'nom = input("Nom ? ")\nprint("Bonjour", nom)');time(30)
 assert.equal(out(),'Nom ? \n')
 vm.rx+='Ada\n';time(30)
 assert.equal(out(),'Nom ? \nBonjour Ada\n')

 // Pas à pas : la ligne exécutée est celle de main.py.
 load(board,'a = 1\nb = 2\nc = a + b\nprint(c)')
 vm.step();assert.equal(vm.line,1)
 vm.step();assert.equal(vm.line,2)
 vm.step();assert.equal(vm.line,3)
 vm.step();assert.equal(out(),'3\n')

 // sys.exit() arrête le programme sans erreur.
 load(board,'import sys\nprint("a")\nsys.exit()\nprint("b")');time(30)
 assert.equal(out(),'a\n')

 // uasyncio tourne sur PyMini.
 load(board,'import uasyncio as asyncio\nasync def a():\n    while True:\n        print("A")\n        await asyncio.sleep_ms(50)\nasyncio.run(a())')
 time(120);assert.match(out(),/^A\nA\nA\n/)
}
