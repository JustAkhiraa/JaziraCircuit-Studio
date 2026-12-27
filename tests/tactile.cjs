// Exécuter avec node tests/tactile.cjs. Touches tactiles des ESP32, réveil par une touche ou par le Wi-Fi, en C++ et en MicroPython.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0})
function checks(){
 const same=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b)
 const advance=ms=>{const end=vm.now+ms;let n=0;while(vm.now<end-1e-9&&++n<4000)runTo(Math.min(end,vm.now+25),false)}
 const lines=()=>vm.log.map(e=>e.text).join('').trim().split(/\r?\n/),tips=()=>JSON.stringify([...vm.tips||[]])
 // Une carte et une touche tactile par broche citée.
 const board=(text,{type='esp',on=[],ms=100}={})=>{
  const name=/^(?:import|from)/.test(text)?'main.py':'sketch.ino',at=n=>'A:'+pins[type].find(p=>p.num===n).id
  parts=[{id:'A',type,x:0,y:0,rot:0,active:true},...on.map(n=>({id:'T'+n,type:'touchPad',x:300,y:0,rot:0}))];wires=on.map(n=>['T'+n+':1',at(n),2,[]])
  lab={};files={[name]:text};activeFile=name;code.value=text;vm=null;pressed=new Set();prepareRun();advance(ms);return lines()
 }
 const press=(n,ms=50)=>{pressed.add('T'+n);advance(ms);pressed.delete('T'+n)}
 const sketch=(top,body,loop='')=>top+'\nvoid setup(){Serial.begin(115200);'+body+'}\nvoid loop(){'+loop+'}'

 // ── Lire : la valeur baisse au toucher sur l'ESP32, elle monte sur l'ESP32-S3 ──
 for(const [type,pin,up] of [['esp',27,false],['s3',3,true]]){
  board(sketch('','','Serial.println(touchRead('+pin+'));delay(50);'),{type,on:[pin],ms:40});const idle=+lines()[0]
  press(pin,60);const held=+lines().at(-1);assert.ok(idle>0&&(up?held>2*idle:held<idle/2),type+' '+idle+' '+held)
 }
 same(board(sketch('','Serial.println(touchRead(5));')),['0']);assert.match(tips(),/GPIO 5 n’est pas tactile/)
 same(board(sketch('','Serial.println(T0);Serial.println(T7);')),['4','27'])
 assert.throws(()=>board(sketch('','touchRead(2);'),{type:'c3'}),/pas de capteur tactile/)

 // ── Interruption au toucher, puis réveil de veille profonde ──
 board(sketch('volatile int n=0;void IRAM_ATTR f(){n++;}','touchAttachInterrupt(T3,f,0);','delay(10);'),{type:'s3',on:[3]});assert.equal(vm.vars.n,0);press(3,60);assert.equal(vm.vars.n,1);advance(60);assert.equal(vm.vars.n,2)
 const nap='touchSleepWakeUpEnable(T7,40);touchSleepWakeUpEnable(T3,40);Serial.printf("%d %d\\n",esp_sleep_get_wakeup_cause(),esp_sleep_get_touchpad_wakeup_status());Serial.flush();esp_deep_sleep_start();'
 board(sketch('',nap),{on:[27,15],ms:500});press(27);advance(700);press(15);advance(700)
 const said=lines().filter(l=>/^\d/.test(l));same(said.map(l=>l.split(' ')[0]),['0','5','5']);assert.notEqual(said[1],said[2]);assert.match(lines()[1],/touche tactile, GPIO 27/)
 // Ancienne façon, en veille légère. Sur l'ESP32, ext0 et le tactile ne vont pas ensemble : ESP_ERR_INVALID_STATE.
 board(sketch('void f(){}','touchAttachInterrupt(T0,f,40);esp_sleep_enable_touchpad_wakeup();esp_light_sleep_start();Serial.println(esp_sleep_get_wakeup_cause());Serial.println(esp_sleep_enable_ext0_wakeup(GPIO_NUM_33,0));'),{on:[4],ms:300});press(4);advance(50);same(lines(),['5','259'])

 // ── MicroPython ──
 board('from machine import TouchPad, Pin\nimport machine, esp32\nprint(machine.wake_reason())\nt=TouchPad(Pin(14))\nt.config(40)\nesp32.wake_on_touch(True)\nprint(t.read())\nmachine.deepsleep(60000)',{on:[14],ms:500})
 const first=lines();press(14);advance(700);same([first[0],lines()[3]],['0','5']);assert.ok(+first[1]>40)
 assert.throws(()=>board('from machine import TouchPad, Pin\nTouchPad(Pin(5))'),/invalid pin for touchpad/)

 // ── Wi-Fi : une visite réveille un ESP32-S3 en veille légère. L'ESP32 refuse : ESP_ERR_NOT_SUPPORTED ──
 const web=sketch('#include <WiFi.h>\n#include <WebServer.h>\n#include "esp_sleep.h"\nWebServer server(80);','WiFi.begin("Wokwi-GUEST","");while(WiFi.status()!=WL_CONNECTED)delay(100);server.on("/",[](){server.send(200,"text/plain","ok");});server.begin();Serial.println("pret");','Serial.println(esp_sleep_enable_wifi_wakeup());esp_light_sleep_start();Serial.printf("cause %d relie %d\\n",esp_sleep_get_wakeup_cause(),WiFi.status()==WL_CONNECTED);for(int i=0;i<30;i++){server.handleClient();delay(10);}')
 board(web,{type:'s3',ms:6000});assert.equal(vm.sleep?.deep,false);const visit=netVisit(io.lan,'A',{path:'/'},vm.now);advance(1000);assert.equal(visit.status,200);same(lines().slice(0,3),['pret','0','cause 11 relie 1'])
 board(web,{ms:6000});same(lines(),['pret','262'])
 // ── ADC2 et Wi-Fi : sur l'ESP32 d'origine, la lecture rend 0. ADC1 continue ──
 const both=sketch('#include <WiFi.h>','pinMode(27,INPUT_PULLUP);pinMode(33,INPUT_PULLUP);Serial.println(analogRead(27)>4000);WiFi.begin("Wokwi-GUEST","");delay(50);Serial.println(analogRead(27));Serial.println(analogRead(33)>4000);')
 same(board(both,{ms:300}),['1','0','1']);assert.match(tips(),/ADC1 : 32/)
 console.log('Tactile : lecture, interruption, réveils, MicroPython et Wi-Fi OK')
}
runInNewContext(source+`
;var code={value:''},vm,io,lastSample,lastLog,samples,lastPress,pressed=new Set(),toast=()=>{},testButton=()=>null
;(${checks.toString()})()`,{assert,console,structuredClone,TextEncoder,TextDecoder,localStorage:store(),sessionStorage:store()})
