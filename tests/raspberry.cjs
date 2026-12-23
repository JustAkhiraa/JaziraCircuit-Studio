// Exécuter avec node tests/raspberry.cjs. Python du Raspberry Pi : gpiozero, RPi.GPIO et signal.pause().
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('esp32-projects','memory-examples','pi5-projects')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,performance,TextEncoder})

function checks(){
 let count=0
 const group=(name,fn)=>{fn();count++;console.log('·',name)}
 const at=(type,k)=>'cpu:'+pins[type].find(p=>typeof k==='number'?p.num===k:p.label===k).id
 // LED sur 17, bouton entre 27 et la masse.
 function start(main,{board='pi5',extra=[],links=[]}={}){
  parts=[{id:'cpu',type:board,x:0,y:0,rot:0,active:true},{id:'D',type:'led',x:300,y:0,rot:0,color:'#f00'},{id:'R',type:'res',x:300,y:90,rot:0,value:220},{id:'B',type:'button',rowContacts:true,x:500,y:0,rot:0},...extra.map(p=>({x:0,y:300,rot:0,...p}))]
  wires=[['R:1',at(board,17),0,[]],['R:2','D:A',0,[]],['D:K',at(board,'GND'),1,[]],['B:1',at(board,'GND'),1,[]],['B:4',at(board,27),2,[]],...links.map(([a,b])=>[a,String(b).includes(':')?b:at(board,b),0,[]])]
  lab={};files={'main.py':main,'sketch.ino':''};activeFile='main.py';code.value=main;vm=null;pressed=new Set();prepareRun()
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(Math.min(end,vm.now+10),false)}
 const said=()=>vm.log.map(e=>e.text).join('').trim(),lines=()=>said().split('\n'),level=n=>io.level[n]>0?1:0
 const fails=(main,re,o)=>assert.throws(()=>{start(main,o);advance(200)},re)

 group('LED : allumer, éteindre, inverser, clignoter en arrière-plan',()=>{
  start('from gpiozero import LED\nfrom time import sleep\nled=LED(17)\nprint(led.is_lit)\nled.on()\nprint(led.is_lit, led.value)\nsleep(0.1)\nled.toggle()\nsleep(0.1)\nled.blink(0.1, 0.2)\nwhile True:\n    sleep(1)');advance(50)
  assert.deepEqual(lines(),['False','True 1']);assert.equal(level(17),1);assert((io.lights().D||0)>.05);advance(100);assert.equal(level(17),0)
  advance(100);assert.equal(level(17),1);advance(100);assert.equal(level(17),0);advance(200);assert.equal(level(17),1)
  start('from gpiozero import LED\nfrom signal import pause\nled=LED("GPIO17", active_high=False)\nled.blink(0.05, 0.05, n=2)\npause()');advance(20);assert.equal(level(17),0);advance(500);assert.equal(level(17),1)
  start('from gpiozero import LED\nled=LED(17)\nled.blink(0.05, 0.05, n=2, background=False)\nprint("fini")');advance(100);assert.equal(said(),'');advance(150);assert.equal(said(),'fini')
 })
 group('Fin du programme : les broches sont relâchées, sauf avec pause()',()=>{
  start('from gpiozero import LED\nLED(17).on()\nprint("fini")');advance(100);assert.equal(said(),'fini');assert.equal(level(17),0);assert.equal(io.modes[17],0)
  start('from gpiozero import LED\nfrom signal import pause\nled=LED(17)\nled.on()\npause()');advance(500);assert.equal(level(17),1)
  start('from gpiozero import LED\nled=LED(17)\nled.blink(0.01,0.01)');advance(200);const n=io.level[17];advance(200);assert.equal(level(17),0);assert.equal(io.level[17],n)
 })
 group('Bouton : état, attentes, fonctions appelées, appui long, rebonds',()=>{
  start('from gpiozero import LED, Button\nfrom signal import pause\nled=LED(17)\nb=Button(27)\nb.when_pressed=led.on\nb.when_released=led.off\npause()');advance(50);assert.equal(level(17),0);pressed=new Set(['B']);advance(30);assert.equal(level(17),1);pressed=new Set();advance(30);assert.equal(level(17),0)
  start('from gpiozero import Button\nfrom signal import pause\nb=Button(27, hold_time=0.3)\ndef appui():\n    print("appui")\ndef lache(x):\n    print("lache", x.pin, x.is_pressed)\nb.when_pressed=appui\nb.when_released=lache\nb.when_held=lambda: print("long", b.is_held)\npause()');advance(50);pressed=new Set(['B']);advance(400);pressed=new Set();advance(50);assert.deepEqual(lines(),['appui','long True','lache GPIO27 False'])
  pressed=new Set(['B']);advance(100);pressed=new Set();advance(400);assert.equal(lines().filter(l=>l.startsWith('long')).length,1)
  start('from gpiozero import Button\nb=Button(27)\nprint(b.wait_for_press(timeout=0.1))\nb.wait_for_press()\nprint("ok", b.value)\nb.wait_for_release()\nprint("fin")');advance(150);assert.equal(said(),'False');pressed=new Set(['B']);advance(20);assert.equal(lines().at(-1),'ok 1');pressed=new Set();advance(20);assert.equal(lines().at(-1),'fin')
  start('from gpiozero import Button\nfrom signal import pause\nn=0\ndef plus():\n    global n\n    n+=1\n    print(n)\nb=Button(27, bounce_time=0.05)\nb.when_pressed=plus\npause()');advance(50);for(let k=0;k<3;k++){pressed=new Set(['B']);advance(10);pressed=new Set();advance(10)}assert.equal(said(),'1')
 })
 group('PWM : LED progressive, couleurs, plusieurs LED',()=>{
  start('from gpiozero import PWMLED\nfrom signal import pause\nled=PWMLED(17)\nled.value=0.25\nprint(led.value, led.is_lit)\npause()');advance(50);assert(Math.abs(io.pwm[17]-.25)<.001);assert.equal(said(),'0.25 True')
  start('from gpiozero import PWMLED\nfrom signal import pause\nled=PWMLED(17)\nled.pulse()\npause()');advance(500);const half=io.pwm[17]??+(io.level[17]>0);assert(half>.4&&half<.6,String(half));advance(500);assert((io.pwm[17]??1)>.9);advance(750);assert(io.pwm[17]<.35)
  start('from gpiozero import RGBLED, LEDBoard, TrafficLights\nr=RGBLED(17,22,23)\nr.color=(1,0,0.5)\nprint(r.color)\nr.close()\nf=TrafficLights(5,6,13)\nf.red.on()\nprint(f.value)\nf.toggle()\nprint(f.value, len(f))\nwhile True:\n    pass');advance(50);assert.deepEqual(lines(),['(1, 0, 0.5)','(1, 0, 0)','(0, 1, 1) 3'])
  fails('from gpiozero import PWMLED\nPWMLED(17).value=2',/de 0 à 1/)
 })
 group('Servomoteur, moteur, distance et présence',()=>{
  start('from gpiozero import AngularServo\nfrom signal import pause\ns=AngularServo(18, min_angle=0, max_angle=180, min_pulse_width=0.0005, max_pulse_width=0.0024)\ns.angle=90\nprint(s.angle, s.value)\npause()',{extra:[{id:'S',type:'servo'}],links:[['S:SIG',18],['S:VCC','5V'],['S:GND','GND']]});advance(100);assert.deepEqual(said().split(' ').map(Number),[90,0])
  start('from gpiozero import Motor\nfrom time import sleep\nm=Motor(forward=5, backward=6)\nm.forward(0.5)\nprint(m.value)\nm.reverse()\nprint(m.value)\nm.stop()\nprint(m.is_active)\nsleep(1)');advance(50);assert.deepEqual(lines(),['0.5','-0.5','False'])
  start('from gpiozero import DistanceSensor\nfrom time import sleep\nd=DistanceSensor(echo=24, trigger=23, max_distance=2)\nwhile True:\n    print(round(d.distance*100))\n    sleep(0.2)',{extra:[{id:'U',type:'sonar',distance:50}],links:[['U:TRIG',23],['U:ECHO',24],['U:VCC','5V'],['U:GND','GND']]});advance(300);assert(Math.abs(+lines()[0]-50)<=1,said());part('U').distance=120;advance(400);assert(Math.abs(+lines().at(-1)-120)<=2,said())
 })
 group('HC-SR04 en 5 V : le pont diviseur est lu, un pont trop faible ne l’est pas',()=>{
  const loopD='from gpiozero import DistanceSensor\nfrom time import sleep\nd=DistanceSensor(echo=24, trigger=23, max_distance=2)\nwhile True:\n    print(round(d.distance*100))\n    sleep(0.1)'
  const bridge=(a,b,foot='GND')=>start(loopD,{extra:[{id:'U',type:'sonar',distance:50},{id:'E1',type:'res',value:a},{id:'E2',type:'res',value:b}],links:[['U:TRIG',23],['U:ECHO','E1:1'],['E1:2',24],['E2:1','E1:2'],['E2:2',foot],['U:VCC','5V'],['U:GND','GND']]})
  bridge(330,470);advance(300);assert(Math.abs(+lines()[0]-50)<=1,said())
  bridge(10000,1000);advance(300);assert(+lines()[0]>=199,'0,45 V ne se lit pas : '+said())
 })
 group('RPi.GPIO : numérotations, sorties, interruptions, PWM et oublis',()=>{
  start('import RPi.GPIO as GPIO\nimport time\nGPIO.setmode(GPIO.BOARD)\nGPIO.setup(11, GPIO.OUT, initial=GPIO.HIGH)\nGPIO.setup(13, GPIO.IN, pull_up_down=GPIO.PUD_UP)\ndef appui(canal):\n    print("canal", canal)\nGPIO.add_event_detect(13, GPIO.FALLING, callback=appui, bouncetime=20)\nprint(GPIO.input(13))\nwhile True:\n    time.sleep(0.1)',{board:'pi4'});advance(50);assert.equal(level(17),1);assert.equal(said(),'1');pressed=new Set(['B']);advance(50);assert.equal(lines().at(-1),'canal 13')
  start('import RPi.GPIO as GPIO, time\nGPIO.setmode(GPIO.BCM)\nGPIO.setup(17, GPIO.OUT)\np=GPIO.PWM(17, 200)\np.start(50)\np.ChangeDutyCycle(20)\ntime.sleep(0.1)\np.stop()\nGPIO.cleanup()\nprint("fin")');advance(50);assert(Math.abs(io.pwm[17]-.2)<.001);assert.match(said(),/rpi-lgpio/);advance(100);assert.equal(lines().at(-1),'fin');assert.equal(io.modes[17],0)
  fails('import RPi.GPIO as GPIO\nGPIO.setup(17, GPIO.OUT)',/numérotation/);fails('import RPi.GPIO as GPIO\nGPIO.setmode(GPIO.BCM)\nGPIO.output(17, 1)',/GPIO.setup\(17, GPIO.OUT\)/)
 })
 group('« global » dans un autre fichier .py garde sa variable dans ce fichier',()=>{
  parts=[{id:'cpu',type:'esp',x:0,y:0,rot:0,active:true}];wires=[];lab={};activeFile='main.py';vm=null
  files={'main.py':'import compteur\nn = 100\ncompteur.plus()\ncompteur.plus()\nprint(n, compteur.n, compteur.lire())\ndef f():\n    global n\n    n = 5\nf()\nprint(n, compteur.n)','compteur.py':'n = 0\ndef plus():\n    global n\n    n = n + 1\ndef lire():\n    return n\n','sketch.ino':''}
  code.value=files['main.py'];prepareRun();advance(50);assert.deepEqual(lines(),['100 2 2','5 2'])
 })
 group('Erreurs expliquées : mauvaise carte, broche absente',()=>{
  assert.throws(()=>{parts=[{id:'cpu',type:'esp',x:0,y:0,rot:0,active:true}];wires=[];lab={};files={'main.py':'from gpiozero import LED','sketch.ino':''};activeFile='main.py';code.value=files['main.py'];vm=null;prepareRun();advance(50)},/faite pour le Raspberry Pi/)
  fails('from gpiozero import LED\nLED(40)',/broche 40 n’existe pas/);fails('from gpiozero import LED\nLED("BOARD1")',/n’existe pas/)
 })
 console.log(count+' groupes : Python du Raspberry Pi OK')
}
