// Exécuter avec node tests/veille.cjs. Veille des ESP32 : profonde, légère, réveils, mémoire RTC, broches maintenues, radios, Python.
const { readFileSync }=require('node:fs')
const { join }=require('node:path')
const { runInNewContext }=require('node:vm')
const assert=require('node:assert/strict')
const files=readFileSync(join(__dirname,'references.cjs'),'utf8').match(/const files=\[([^\]]+)\]/)[1].replaceAll("'",'').split(',')
files.push('library-index','libraries','esp32-projects','memory-examples')
const source=files.map(name=>readFileSync(join(__dirname,'..','js',name+'.js'),'utf8')).join('\n;\n')
const store=()=>({getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0})
function checks(){
 const load=d=>{({parts,wires,files}=validateProject(JSON.parse(JSON.stringify(d))));lab=d.lab?JSON.parse(JSON.stringify(d.lab)):{};activeFile=d.activeFile||'sketch.ino';code.value=files[activeFile];vm=null;pressed=new Set();prepareRun()}
 const advance=ms=>{const end=vm.now+ms;let n=0;while(vm.now<end-1e-9&&++n<2000)runTo(Math.min(end,vm.now+50),false)}
 const said=()=>vm.log.map(e=>e.text).join(''),lines=()=>said().trim().split(/\r?\n/),tips=()=>JSON.stringify([...vm.tips||[]])
 const same=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b)
 // Une carte, des boutons vers la masse ou le 3,3 V, et des LED.
 const board=(body,{type='esp',ms=1500,low=[],high=[],led=[],lab}={})=>{
  const all=[{id:'A',type,x:0,y:0,rot:0,active:true}],links=[],pin=n=>'A:'+pins[type].find(p=>p.num===n).id,gnd='A:'+pins[type].find(p=>p.net==='GND').id,vcc='A:'+pins[type].find(p=>/3V3|3\.3 ?V/.test(p.label+p.name)).id
  for(const n of low){all.push({id:'B'+n,type:'button',rowContacts:true,x:400,y:0,rot:0});links.push(['B'+n+':1',pin(n),2,[]],['B'+n+':4',gnd,2,[]])}
  for(const n of high){all.push({id:'B'+n,type:'button',rowContacts:true,x:400,y:0,rot:0});links.push(['B'+n+':1',pin(n),2,[]],['B'+n+':4',vcc,2,[]])}
  for(const n of led){all.push({id:'L'+n,type:'led',x:400,y:0,rot:0,color:'red'},{id:'R'+n,type:'res',x:400,y:0,rot:0,value:220});links.push([pin(n),'R'+n+':1',2,[]],['R'+n+':2','L'+n+':A',2,[]],['L'+n+':K',gnd,2,[]])}
  load({parts:all,wires:links,files:{'sketch.ino':(/void setup/.test(body)?body:'void setup(){Serial.begin(115200);'+body+'}\nvoid loop(){}')},lab});advance(ms);return lines()
 }
 const press=(id,ms=30)=>{pressed.add(id);advance(ms);pressed.delete(id);advance(280)}
 const start='#include "esp_sleep.h"\n#include "driver/rtc_io.h"\n',boot='Serial.begin(115200);Serial.printf("cause %d raison %d\\n",esp_sleep_get_wakeup_cause(),esp_reset_reason());'
 const sketch=(top,body,loop='')=>start+top+'\nvoid setup(){'+boot+body+'}\nvoid loop(){'+loop+'}'

 // ── Minuterie et mémoire RTC. Le même croquis passe dans le vrai compilateur. ──
 const memory=sketch('RTC_DATA_ATTR int tours=0;\nRTC_DATA_ATTR float mesures[4];\nRTC_DATA_ATTR char nom[12]="vide";\nRTC_DATA_ATTR struct{int a;uint8_t b[3];} fiche;\nRTC_NOINIT_ATTR int brut;\nRTC_DATA_ATTR String perdu="debut";\nint normal=0;\nstatic RTC_DATA_ATTR unsigned long total=5;',
  'static RTC_DATA_ATTR int local=100;local++;tours++;normal++;mesures[tours%4]=tours*1.5;total+=10;fiche.a+=3;fiche.b[1]++;brut++;perdu+="!";Serial.printf("%d %d %d %lu %d\\n",tours,normal,local,total,(int)millis());Serial.printf("%s %.1f %.1f %d %d %d %s\\n",nom,mesures[1],mesures[2],fiche.a,fiche.b[1],brut,perdu.c_str());strcpy(nom,"garde");if(tours==3){delay(20);ESP.restart();}esp_sleep_enable_timer_wakeup(2*1000000ULL);delay(100);esp_deep_sleep_start();Serial.println("jamais");')
 same(board(memory,{ms:5000}),['cause 0 raison 1','1 1 101 15 0','vide 1.5 0.0 3 1 1 debut!','Redémarrage · réveil par la minuterie, après 2 s','cause 4 raison 8','2 1 102 25 0','garde 1.5 3.0 6 2 2 debut!','Redémarrage · réveil par la minuterie, après 2 s','cause 4 raison 8','3 1 103 35 0','garde 1.5 3.0 9 3 3 debut!','Redémarrage · ESP.restart()','cause 0 raison 3','1 1 101 15 0','vide 1.5 0.0 3 1 4 debut!'])
 // Le bouton EN coupe tout : la mémoire RTC repart de sa valeur de départ.
 advance(1000);vm=vm.reboot();advance(10);same(lines().slice(-3),['cause 0 raison 1','1 1 101 15 0','vide 1.5 0.0 3 1 1 debut!'])
 board(memory,{ms:200});assert.match(tips(),/ne survit pas à la veille.*perdu/)
 // esp_deep_sleep() et ESP.deepSleep() règlent la minuterie et dorment. Sans réveil choisi, la carte ne revient pas.
 assert.equal(board(sketch('','esp_deep_sleep(300000);'),{ms:1900}).filter(l=>l==='cause 4 raison 8').length,3)
 assert.equal(board(sketch('','ESP.deepSleep(300000);'),{ms:1900}).filter(l=>l==='cause 4 raison 8').length,3)
 same(board(sketch('','esp_deep_sleep_start();'),{ms:5000}),['cause 0 raison 1']);assert.match(tips(),/Veille sans fin/);assert.equal(vm.sleep.deep,true)

 // ── Réveil par une broche ──
 const ext0=pull=>sketch('RTC_DATA_ATTR int n=0;','n++;pinMode(33,INPUT_PULLUP);'+pull+'Serial.println(esp_sleep_enable_ext0_wakeup(GPIO_NUM_33,0));Serial.println(n);Serial.flush();esp_deep_sleep_start();')
 same(board(ext0(''),{low:[33],ms:3000}),['cause 0 raison 1','0','1'],'le rappel tient sur l’ESP32 d’origine');press('B33');same(lines().slice(-4),['Redémarrage · réveil par une broche (ext0), GPIO 33, après 3 s','cause 2 raison 8','0','2'])
 // Sur ESP32-S3, pinMode() ne suffit pas pendant la veille : la broche flotte et l'appli le dit.
 const s3=pull=>ext0(pull).replaceAll('33','4')
 board(s3(''),{type:'s3',low:[4],ms:400});assert.match(tips(),/GPIO 4 perd le rappel choisi par pinMode\(\).*rtc_gpio_pullup_en\(GPIO_NUM_4\)/)
 same(board(s3('rtc_gpio_pullup_en(GPIO_NUM_4);rtc_gpio_pulldown_dis(GPIO_NUM_4);'),{type:'s3',low:[4],ms:2000}),['cause 0 raison 1','0','1']);press('B4');assert.match(said(),/ext0\), GPIO 4, après 2 s\ncause 2/)
 // ext1 : plusieurs broches, dont une au-delà de 32, et le masque dit laquelle.
 const ext1=sketch('#define B(x) (1ULL<<(x))','uint64_t m=esp_sleep_get_ext1_wakeup_status();if(m){int p=log(m)/log(2);Serial.printf("GPIO %d %d %d\\n",p,(m&B(33))!=0,(m&B(4))!=0);}rtc_gpio_pulldown_en(GPIO_NUM_33);rtc_gpio_pulldown_en(GPIO_NUM_4);Serial.println(esp_sleep_enable_ext1_wakeup(B(33)|B(4),ESP_EXT1_WAKEUP_ANY_HIGH));esp_deep_sleep_start();')
 same(board(ext1,{high:[33,4],ms:1000}),['cause 0 raison 1','0']);press('B33');same(lines().slice(-4),['Redémarrage · réveil par une broche (ext1), GPIO 33, après 1 s','cause 3 raison 8','GPIO 33 1 0','0']);advance(500);press('B4');assert.match(said(),/GPIO 4 0 1/)
 // ALL_LOW de l'ESP32 : toutes les broches ensemble.
 board(sketch('','rtc_gpio_pullup_en(GPIO_NUM_32);rtc_gpio_pullup_en(GPIO_NUM_33);esp_sleep_enable_ext1_wakeup((1ULL<<32)|(1ULL<<33),ESP_EXT1_WAKEUP_ALL_LOW);esp_deep_sleep_start();'),{low:[32,33],ms:500})
 press('B32');assert.ok(vm.sleep);pressed.add('B32');press('B33');assert.match(said(),/GPIO 32 et 33/)
 // Puces RISC-V : esp_deep_sleep_enable_gpio_wakeup() pose elle-même son rappel.
 same(board(sketch('','Serial.println(esp_deep_sleep_enable_gpio_wakeup(1ULL<<3,ESP_GPIO_WAKEUP_GPIO_LOW));esp_deep_sleep_start();'),{type:'c3',low:[3],ms:800}),['cause 0 raison 1','0']);press('B3');assert.match(said(),/GPIO 3, après 0,8 s\ncause 7 raison 8/)
 // Refus : mauvaise broche, puce sans ext0, carte sans veille.
 same(board(sketch('','Serial.println(esp_sleep_enable_ext0_wakeup(GPIO_NUM_5,0));Serial.println(esp_sleep_disable_wakeup_source(ESP_SLEEP_WAKEUP_TIMER));')).slice(1),['258','259']);assert.match(tips(),/refuse GPIO 5/)
 assert.throws(()=>board(sketch('','esp_sleep_enable_ext0_wakeup(GPIO_NUM_3,0);'),{type:'c3'}),/n’existe pas sur l’ESP32-C3.*esp_deep_sleep_enable_gpio_wakeup/)
 assert.throws(()=>board('esp_deep_sleep_start();',{type:'uno'}),/fonction des ESP32/)
 assert.throws(()=>board('esp_sleep_enable_touchpad_wakeup();',{type:'c3'}),/tactile/)

 // ── Broches ──
 const lamp=()=>io.lights().L26>0,pwr=(before,after='')=>sketch('','pinMode(26,OUTPUT);'+after+'digitalWrite(26,HIGH);'+before+'if(esp_reset_reason()!=ESP_RST_DEEPSLEEP){delay(200);esp_deep_sleep(1000000);}')
 board(pwr(''),{led:[26],ms:150});assert.ok(lamp());advance(300);assert.ok(!lamp(),'la veille relâche la broche');advance(1000);assert.ok(lamp())
 const held=sketch('','if(esp_reset_reason()!=ESP_RST_DEEPSLEEP){pinMode(26,OUTPUT);digitalWrite(26,HIGH);gpio_hold_en(GPIO_NUM_26);delay(200);esp_deep_sleep(1000000);}','delay(500);pinMode(26,OUTPUT);digitalWrite(26,LOW);delay(500);gpio_hold_dis(GPIO_NUM_26);delay(5000);')
 board(held,{led:[26],ms:600});assert.ok(lamp(),'gpio_hold_en() garde la LED');advance(900);assert.ok(lamp(),'encore maintenue après le réveil');advance(500);assert.ok(lamp());assert.match(tips(),/gpio_hold_dis/);advance(500);assert.ok(!lamp(),'le dernier ordre s’applique')

 // ── Veille légère : le programme continue, la mémoire et les sorties restent. ──
 same(board(sketch('int n=0;','pinMode(26,OUTPUT);digitalWrite(26,HIGH);esp_sleep_enable_timer_wakeup(500000);','n++;unsigned long a=millis();int e=esp_light_sleep_start();Serial.printf("%d %d %d %d\\n",n,e,esp_sleep_get_wakeup_cause(),(int)((millis()-a)/100));'),{led:[26],ms:1200}),['cause 0 raison 1','1 0 4 5','2 0 4 5']);assert.ok(lamp())
 same(board(sketch('','pinMode(14,INPUT_PULLUP);gpio_wakeup_enable(GPIO_NUM_14,GPIO_INTR_LOW_LEVEL);esp_sleep_enable_gpio_wakeup();','esp_light_sleep_start();Serial.println(esp_sleep_get_wakeup_cause());while(digitalRead(14)==LOW)delay(5);'),{low:[14],ms:700}),['cause 0 raison 1']);press('B14');press('B14');same(lines().slice(-2),['7','7'])
 // Une broche déjà au niveau du réveil : la veille légère est refusée.
 same(board(sketch('','pinMode(14,INPUT_PULLDOWN);gpio_wakeup_enable(GPIO_NUM_14,GPIO_INTR_LOW_LEVEL);esp_sleep_enable_gpio_wakeup();Serial.println(esp_light_sleep_start()==ESP_ERR_SLEEP_REJECT);')).slice(1),['1'])
 board(sketch('','esp_sleep_enable_uart_wakeup(0);','esp_light_sleep_start();Serial.println(esp_sleep_get_wakeup_cause());while(Serial.read()>=0);'));vm.rx+='a';advance(20);assert.equal(lines().at(-1),'8')
 // Une interruption ou une minuterie ne passe pas pendant la veille profonde.
 same(board(sketch('hw_timer_t *h;int k=0;void t(){k++;Serial.println("tic");}','h=timerBegin(1000000);timerAttachInterrupt(h,&t);timerAlarm(h,100000,true,0);delay(250);esp_deep_sleep_start();'),{ms:2000}).slice(1),['tic','tic'])

 // ── Nombres de 64 bits ──
 same(board('uint64_t a=(1ULL<<40)|5ULL;Serial.println((unsigned long)(a>>32));Serial.println((unsigned long)(a&0xFFULL));Serial.println((unsigned long)((a^(1ULL<<40))));Serial.println((unsigned long)((~a)&0xFULL));'),['256','5','5','10'])

 // ── Radios ──
 // Plusieurs cartes : A est la carte active, puis B et C.
 const cards=(sources,types,air)=>{load({parts:sources.map((source,i)=>({id:'ABC'[i],type:types[i],x:400*i,y:0,rot:0,...i?{enabled:true,source}:{active:true}})),wires:[],files:{'sketch.ino':sources[0]},lab:{net:cleanNet({air:air||{}})}})}
 const other=i=>others[i].run,heard=m=>m.log.map(e=>e.text).join('')
 // Wi-Fi : la veille légère coupe la connexion, sans toucher au programme.
 const wifi=lab=>board('#include <WiFi.h>\nvoid setup(){Serial.begin(115200);WiFi.begin("Wokwi-GUEST","");while(WiFi.status()!=WL_CONNECTED)delay(50);Serial.println("relie");esp_sleep_enable_timer_wakeup(500000);esp_light_sleep_start();Serial.println(WiFi.status()==WL_CONNECTED);}\nvoid loop(){delay(100);}',{ms:9000})
 same(wifi().slice(0,2),['relie','0']);assert.match(tips(),/veille légère coupe le Wi-Fi/)
 // Zigbee : le capteur dort 5 s et retrouve vite son réseau, car il est retenu.
 const sensor='#include "Zigbee.h"\nZigbeeTempSensor capteur(10);\nRTC_DATA_ATTR int n=0;\nvoid setup(){Serial.begin(115200);n++;Zigbee.addEndpoint(&capteur);esp_zb_cfg_t cfg=ZIGBEE_DEFAULT_ED_CONFIG();Serial.println(cfg.nwk_cfg.zed_cfg.keep_alive);cfg.nwk_cfg.zed_cfg.keep_alive=10000;if(!Zigbee.begin(&cfg,false)){ESP.restart();}while(!Zigbee.connected())delay(50);Serial.printf("tour %d en %lu\\n",n,millis());capteur.setTemperature(20+n);capteur.report();delay(200);esp_sleep_enable_timer_wakeup(5000000);esp_deep_sleep_start();}\nvoid loop(){}'
 cards([sensor],['c6'],{hub:true});advance(16000);const trips=[...said().matchAll(/tour (\d) en (\d+)/g)].map(m=>[+m[1],+m[2]])
 assert.equal(trips.length,3,said());assert.match(said(),/^3000\r?\n/);assert(trips[0][1]>1000&&trips[1][1]<500,JSON.stringify(trips))
 // Thread : un objet qui dort reçoit son courrier à sa prochaine question.
 const thread=(mode,body)=>`#include "OThread.h"
#include <openthread/link.h>
OThreadUDP udp;
void setup(){Serial.begin(115200);OThread.begin(false);DataSet d;${mode==='chef'?'d.initNew();':'d.clear();'}d.setNetworkName("Maison");d.setChannel(15);uint8_t k[16]={1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16};d.setNetworkKey(k);OThread.commitDataSet(d);OThread.networkInterfaceUp();
${mode==='dort'?'otLinkModeConfig m=otThreadGetLinkMode(OThread.getInstance());m.mRxOnWhenIdle=false;Serial.println(otThreadSetLinkMode(OThread.getInstance(),m));m.mDeviceType=false;Serial.println(otThreadSetLinkMode(OThread.getInstance(),m));Serial.println(otLinkSetPollPeriod(OThread.getInstance(),4000));':''}OThread.start();${body}}
`
 cards([thread('chef','')+'void loop(){static bool dit=false;if(!dit&&millis()>20000){dit=true;IPAddress tous;tous.fromString("ff03::1");udp.beginPacket(tous,1234);udp.print("bonjour");udp.endPacket();}delay(20);}',thread('dort','udp.begin(1234);')+'void loop(){if(udp.parsePacket()){Serial.printf("recu a %lu\\n",millis());}delay(5);}'],['c6','h2'])
 advance(26000);const got=heard(other(0));assert.match(got,/^7\r?\n0\r?\n0/,got);const at=+/recu a (\d+)/.exec(got)?.[1];assert(at>20050&&at<=24100,got)

 // ── MicroPython ──
 const py=(text,{type='esp',ms=3000,low=[]}={})=>{board('',{type,low,ms:0});files={'main.py':text};activeFile='main.py';code.value=text;vm=null;pressed=new Set();prepareRun();advance(ms);return lines()}
 const loopPy=(extra,tail='machine.deepsleep(1000)')=>'import machine, esp32, time\nfrom machine import Pin, RTC\nrtc = RTC()\nn = int(rtc.memory() or b"0") + 1\nrtc.memory(str(n))\nprint(n, machine.reset_cause(), machine.wake_reason(), time.ticks_ms())\n'+extra+'\n'+tail+'\nprint("jamais")\n'
 same(py(loopPy('')),['1 1 0 0','Redémarrage · réveil par la minuterie, après 1 s','2 4 4 0','Redémarrage · réveil par la minuterie, après 1 s','3 4 4 0'])
 py(loopPy('b = Pin(33, Pin.IN, Pin.PULL_UP)\nesp32.wake_on_ext0(pin=b, level=esp32.WAKEUP_ALL_LOW)','machine.deepsleep()'),{low:[33]});press('B33');assert.match(said(),/ext0\), GPIO 33.*\r?\n2 4 2 0/)
 py(loopPy('esp32.wake_on_ext1([Pin(4, Pin.IN, Pin.PULL_UP)], esp32.WAKEUP_ALL_LOW)','machine.deepsleep()'),{low:[4]});press('B4');assert.match(said(),/ext1\), GPIO 4.*\r?\n2 4 3 0/)
 same(py('import machine, time\nt = time.ticks_ms()\nmachine.lightsleep(250)\nprint(time.ticks_diff(time.ticks_ms(), t), machine.wake_reason() == machine.TIMER_WAKE)\nif machine.reset_cause() != machine.HARD_RESET:\n    machine.reset()\nprint("fin")',{ms:2000}),['250 True','Redémarrage · machine.reset()','250 True','fin'])
 same(py('import machine\nprint(machine.reset_cause())\nif machine.reset_cause() == machine.PWRON_RESET:\n    machine.soft_reset()',{ms:1000}).slice(-1),['5'])
 assert.throws(()=>py('import esp32\nesp32.wake_on_ext0(5, 0)',{ms:100}),/Broches de réveil/)
 assert.throws(()=>py('import esp32\nesp32.wake_on_ext0(3, 0)',{type:'c3',ms:100}),/n’a pas esp32\.wake_on_ext0/)
 // ── L'exemple de la galerie, dans les deux langages ──
 for(const lang of ['sketch.ino','main.py']){
  const d=espProjects.find(e=>e.id==='projet-veille').make();load({...d,activeFile:lang});advance(12000)
  same([...said().matchAll(/Mesure (\d)/g)].map(m=>+m[1]),[1,2,3]);assert(!said().includes('bouton'),said())
  press('B',100);assert.match(said(),/Mesure 4.*bouton/,said());if(lang==='sketch.ino'){advance(7000);assert.match(said(),/Moyenne des 5 mesures : \d+/)}
  assert(!vm.tips?.size,tips())
 }
 console.log('Veille : profonde, légère, broches, radios et MicroPython OK')
}
runInNewContext(source+"\n;let code={value:''},io,vm,running=true,selected='',frame=0;const controls=()=>{},state=()=>{},save=()=>{},halt=()=>{},traceTick=()=>{};("+checks.toString()+')()',{assert,console,localStorage:store(),sessionStorage:store(),crypto:globalThis.crypto,toast(){},setTimeout,clearTimeout,structuredClone,performance,TextEncoder})
