// Exécuter avec node tests/micro.cjs. MicroPython sur la carte : octets, struct, asyncio, minuteries, I²C, framebuf, écran ssd1306.
// Les sorties attendues de tests/micro-cas.json viennent du vrai Python (outils/micropython-cas.py).
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const root=join(__dirname,'..')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
const source=files.map(name=>readFileSync(join(root,'js',name+'.js'),'utf8')).join('\n;\n')
const cases=JSON.parse(readFileSync(join(__dirname,'micro-cas.json'),'utf8'))
const store=()=>{const d=new Map();return {get length(){return d.size},key:i=>[...d.keys()][i]??null,getItem:k=>d.get(k)??null,setItem:(k,v)=>d.set(k,String(v)),removeItem:k=>d.delete(k),clear:()=>d.clear()}}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,cases,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast:()=>{},setTimeout,clearTimeout,structuredClone,TextEncoder,TextDecoder,URL,performance})
function checks(){
 let count=0
 const group=(name,fn)=>{fn();count++;console.log('·',name)}
 const pinOf=(id,x)=>{const p=parts.find(p=>p.id===id);return id+':'+(typeof x==='number'?pins[p.type].find(k=>k.num===x):pins[p.type].find(k=>k.label===x)).id}
 // links : [borne du module, broche de la carte].
 function start(text,modules=[],links=[],{board='esp',busTime=true,extra={}}={}){
  parts=[{id:'A',type:board,x:0,y:0,rot:0,active:true},...modules.map(p=>({x:400,y:0,rot:0,enabled:true,...p}))]
  wires=links.map(([a,b])=>[a,pinOf('A',b),'#2563eb',[]]);lab={busTime}
  files={'main.py':text,'sketch.ino':'',...extra};activeFile='main.py';code.value=text
  vm=null;pressed=new Set();prepareRun();startTrace(io)
 }
 const advance=ms=>{const end=vm.now+ms;while(vm.now<end-1e-9)runTo(end,false)}
 const out=()=>vm.log.map(e=>e.text).join('')
 const supply=id=>[[id+':VCC','3V3'],[id+':GND','GND'],[id+':SDA',21],[id+':SCL',22]]
 const picture=(x0,y0,w,h)=>Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=>vm.pixels?.[(y0+y)*128+x0+x]?'#':'.').join(''))

 for(const c of cases)group('Comme le vrai Python : '+c.nom,()=>{start(c.source);advance(7000);assert.equal(out(),c.sortie)})
 group('asyncio : heures exactes, sleep_ms, tâches perdues, erreurs',()=>{
  start('import uasyncio as asyncio\nimport time\nasync def a(nom, ms):\n    while True:\n        print(nom, time.ticks_ms())\n        await asyncio.sleep_ms(ms)\nasync def main():\n    asyncio.create_task(a("a", 50))\n    asyncio.create_task(a("b", 120))\n    await asyncio.sleep(0.13)\n    time.sleep_ms(100)\n    print("bloqué", time.ticks_ms())\n    await asyncio.sleep_ms(1)\nasyncio.run(main())\nprint("fini")')
  advance(500)
  // time.sleep() bloque toutes les tâches, comme sur la carte.
  assert.equal(out(),'a 0\nb 0\na 50\na 100\nb 120\nbloqué 230\na 230\nfini\n')
  start('import asyncio\nasync def f():\n    print("x")\nf()\nasync def main():\n    asyncio.create_task(f())\nasyncio.run(main())');advance(20)
  assert.match(out(),/asyncio\.run\(\) est fini avant f\(\)/)
  start('import asyncio\nasync def rate():\n    raise ValueError("oups")\nasync def main():\n    asyncio.create_task(rate())\n    await asyncio.sleep_ms(5)\n    print("ici")\nasyncio.run(main())');advance(20)
  assert.match(out(),/Task exception wasn't retrieved\nrate\(\), ligne 3 · ValueError : oups\nici\n/)
  assert.throws(()=>{start('import asyncio\nasync def main():\n    await 5\nasyncio.run(main())');advance(20)},e=>e.line===3&&/await attend/.test(e.message))
  assert.throws(()=>{start('async def f():\n    pass\nx = await f()');advance(20)},e=>/await/.test(e.message)&&e.line===3)
 })
 group('asyncio avec une interruption et un signal',()=>{
  start('import asyncio\nfrom machine import Pin, Timer\ndrapeau = asyncio.ThreadSafeFlag()\nTimer(0).init(period=30, mode=Timer.PERIODIC, callback=lambda t: drapeau.set())\nasync def main():\n    for i in range(3):\n        await drapeau.wait()\n        print("vu", i)\nasyncio.run(main())')
  advance(62);assert.equal(out(),'vu 0\nvu 1\n');advance(40);assert.equal(out(),'vu 0\nvu 1\nvu 2\n')
 })
 group('machine.Timer : répétée, unique, arrêtée, WDT, reset',()=>{
  start('from machine import Timer\nimport time\nn = 0\ndef tic(t):\n    global n\n    n += 1\n    print("tic", time.ticks_ms())\n    if n == 3:\n        t.deinit()\nTimer(0, mode=Timer.PERIODIC, freq=10, callback=tic)\nTimer(1).init(mode=Timer.ONE_SHOT, period=250, callback=lambda t: print("une fois"))\nwhile True:\n    time.sleep(1)')
  advance(1000);assert.equal(out(),'tic 100\ntic 200\nune fois\ntic 300\n')
  start('from machine import WDT\nimport time\nprint("départ")\nw = WDT(timeout=100)\nfor i in range(3):\n    time.sleep_ms(80)\n    w.feed()\ntime.sleep(5)');advance(330);assert.equal(out(),'départ\n')
  advance(40);assert.match(out(),/chien de garde/)
 })
 group('I²C octet par octet : registres, adresse absente, trame dessinée',()=>{
  start('from machine import Pin, I2C\nimport struct\ni2c = I2C(0, scl=Pin(22), sda=Pin(21), freq=100000)\nprint(i2c.scan())\ni2c.writeto_mem(0x68, 0x6B, b"\\x00")\nprint(i2c.readfrom_mem(0x68, 0x75, 1))\ni2c.writeto(0x68, b"\\x3b", False)\nprint(struct.unpack(">hhh", i2c.readfrom(0x68, 6)))\nt = bytearray(2)\ni2c.readfrom_mem_into(0x68, 0x3B, t)\nprint(t)\ntry:\n    i2c.writeto(0x20, b"a")\nexcept OSError as e:\n    print("absent")',[{id:'M',type:'imu',value:.5}],supply('M'))
  advance(200);assert.equal(out(),"[104]\nb'h'\n(8192, 0, 16384)\nbytearray(b' \\x00')\nabsent\n")
  const seen=decodeI2C(io.trace,{sda:'21',scl:'22'}).frames.filter(f=>f.bytes.length);assert.deepEqual(JSON.parse(JSON.stringify(seen.at(-2).bytes.map(b=>b.value))),[59]);assert.equal(seen.at(-1).read,true)
  // Sans broches, I2C(0) prend 18 et 19 sur un ESP32 : la documentation de MicroPython, pas celle d'Arduino.
  start('from machine import I2C\nprint(I2C(0).scan())',[{id:'M',type:'imu'}],supply('M'));advance(50);assert.equal(out(),'[]\n')
  // Une erreur dans un module de la carte montre la ligne du programme.
  assert.throws(()=>{start('from machine import Pin, I2C\ni2c = I2C(0, scl=Pin(22), sda=Pin(21))\n\ni2c.writeto(0x3c, b"a")');advance(50)},e=>e.line===4&&/Personne ne répond/.test(e.message))
 })
 const screen='from machine import Pin, I2C\nimport ssd1306\nE = ssd1306.SSD1306_I2C(128, 64, I2C(0, scl=Pin(22), sda=Pin(21)))\n'
 group('Écran ssd1306 : texte, formes, inversion, extinction',()=>{
  start(screen+'E.text("I", 0, 0)\nE.rect(10, 10, 5, 4, 1)\nE.fill_rect(20, 10, 3, 2, 1)\nE.line(0, 20, 3, 23, 1)\nE.pixel(127, 63, 1)\nprint(E.pixel(127, 63), E.pixel(5, 50))\nE.show()\nE.text("caché", 0, 40)',[{id:'O',type:'oled'}],supply('O'))
  advance(400);assert.equal(out(),'1 0\n')
  assert.deepEqual(picture(0,0,7,7),['..###..','...#...','...#...','...#...','...#...','...#...','..###..'])
  assert.deepEqual(picture(10,10,13,4),['#####.....###','#...#.....###','#...#........','#####........'])
  assert.deepEqual(picture(0,20,4,4),['#...','.#..','..#.','...#']);assert.equal(picture(127,63,1,1)[0],'#')
  assert.equal(picture(0,40,60,8).join('').includes('#'),false,'sans show(), rien ne change')
  start(screen+'E.fill(0)\nE.show()\nE.invert(1)',[{id:'O',type:'oled'}],supply('O'));advance(400);assert.equal(picture(5,5,1,1)[0],'#')
  start(screen+'E.fill(1)\nE.show()\nE.poweroff()',[{id:'O',type:'oled'}],supply('O'));advance(400);assert.equal(picture(5,5,1,1)[0],'.')
 })
 group('Un pilote du projet passe avant celui du studio',()=>{
  const own='import framebuf\nclass Ecran(framebuf.FrameBuffer):\n    def __init__(self, bus):\n        self.bus = bus\n        self.tampon = bytearray(1024)\n        self.liste = [b"\\x40", None]\n        super().__init__(self.tampon, 128, 64, framebuf.MONO_VLSB)\n        for c in (0xae, 0x20, 0, 0xa1, 0xc8, 0x8d, 0x14, 0xaf):\n            bus.writeto(0x3c, bytearray((0x80, c)))\n    def show(self):\n        self.liste[1] = self.tampon\n        self.bus.writevto(0x3c, self.liste)\ndef SSD1306_I2C(l, h, bus):\n    return Ecran(bus)\n'
  start(screen+'E.fill_rect(0, 0, 2, 2, 1)\nE.scroll(3, 0)\nE.show()\nprint(type(E).__name__)',[{id:'O',type:'oled'}],supply('O'),{extra:{'ssd1306.py':own}})
  advance(400);assert.equal(out(),'Ecran\n');assert.deepEqual(picture(0,0,6,2),['##.##.','##.##.'],'scroll() laisse la trace des anciens points, comme sur la carte')
 })
 group('framebuf : rangements de points et image collée',()=>{
  start('import framebuf\na = bytearray(2)\nf = framebuf.FrameBuffer(a, 8, 2, framebuf.MONO_HLSB)\nf.pixel(0, 0, 1)\nf.hline(4, 1, 4, 1)\nprint(a)\nb = bytearray(8)\ng = framebuf.FrameBuffer(b, 8, 8, framebuf.MONO_VLSB)\ng.blit(f, 0, 0)\nprint(b)\nc = bytearray(4)\nframebuf.FrameBuffer(c, 2, 1, framebuf.RGB565).fill(0xF800)\nprint(c)\ntry:\n    framebuf.FrameBuffer(bytearray(3), 8, 8, framebuf.MONO_VLSB)\nexcept ValueError:\n    print("petit")')
  advance(20);assert.equal(out(),"bytearray(b'\\x80\\x0f')\nbytearray(b'\\x01\\x00\\x00\\x00\\x02\\x02\\x02\\x02')\nbytearray(b'\\x00\\xf8\\x00\\xf8')\npetit\n")
 })
 console.log('MicroPython sur la carte : '+count+' groupes.')
}
