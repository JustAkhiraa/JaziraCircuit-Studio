// Exemples ESP32 : bouton et LED, front et rebonds, capteur DHT22.
// Chaque exemple s’ouvre dans son propre projet, sans toucher aux autres.
const lessonButton=`from machine import Pin
from time import sleep

led = Pin(15, Pin.OUT)
button = Pin(4, Pin.IN, Pin.PULL_UP)

while True:
    if button.value() == 0:
        led.on()
    else:
        led.off()
    sleep(0.1)`
const lessonSensor=`from machine import Pin
from time import sleep
import dht

capteur = dht.DHT22(Pin(27))
led = Pin(15, Pin.OUT)
led.off()

while True:
    sleep(2)
    try:
        capteur.measure()
        temp = capteur.temperature()
        hum = capteur.humidity()
        temp_f = temp * 9 / 5 + 32
        print("Temp : %3.1f °C" % temp)
        print("Temp : %3.1f °F" % temp_f)
        print("Humidité : %3.1f %%" % hum)
        if temp > 25:
            led.on()
        else:
            led.off()
    except OSError:
        print("Erreur DHT22")`
const lessonHysteresis=lessonSensor.replace('temp > 25','temp > 26').replace('        else:','        elif temp < 24:')
const lessonEdge=`from machine import Pin
from time import sleep, ticks_ms

button = Pin(4, Pin.IN, Pin.PULL_UP)
led = Pin(15, Pin.OUT)
avant = 1
sortie = 0
candidat = 1
depuis = ticks_ms()
while True:
    etat = button.value()
    if etat != candidat:
        candidat = etat
        depuis = ticks_ms()
    if ticks_ms() - depuis >= 35:
        if avant == 1 and candidat == 0:
            sortie = 1 - sortie
            led.value(sortie)
        avant = candidat
    sleep(0.005)`
function lessonArduino(n){
 if(n===0)return initialCode.replace('LED = 4','LED = 15').replace('BOUTON = 18','BOUTON = 4').replace('delay(50)','delay(100)')
 if(n===3)return `const int LED = 15;
const int BOUTON = 4;
int candidat = HIGH;
int avant = HIGH;
int sortie = LOW;
unsigned long depuis = 0;
void setup() {
  pinMode(BOUTON, INPUT_PULLUP);
  pinMode(LED, OUTPUT);
}
void loop() {
  int etat = digitalRead(BOUTON);
  if (etat != candidat) {
    candidat = etat;
    depuis = millis();
  }
  if (millis() - depuis >= 35) {
    if (avant == HIGH && candidat == LOW) {
      sortie = !sortie;
      digitalWrite(LED, sortie);
    }
    avant = candidat;
  }
  delay(5);
}`
 return `#include <DHT.h>
DHT capteur(27, DHT22);
const int LED = 15;

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  capteur.begin();
}

void loop() {
  delay(2000);
  float t = capteur.readTemperature();
  float h = capteur.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("Erreur DHT22");
  } else {
    Serial.print(t, 1);
    Serial.println(" °C");
    Serial.print(t * 1.8 + 32, 1);
    Serial.println(" °F");
    Serial.print(h, 1);
    Serial.println(" %");
    if (t > ${n===2?26:25}) {
      digitalWrite(LED, HIGH);
    } else ${n===2?'if (t < 24) ':''}{
      digitalWrite(LED, LOW);
    }
  }
}`
}
const lessonCodes=[lessonButton,lessonSensor,lessonHysteresis,lessonEdge]
const lessonNames=['Bouton et LED','Alerte à 25 °C','Hystérésis 24 / 26 °C','Front et rebonds']
// Ancre de chaque exemple : #exemple-bouton, #exemple-temperature-code, #exemple-hysteresis-cablage…
const exampleSlugs=['bouton','temperature','hysteresis','rebonds'],exampleModes={demo:'',fill:'-code',wire:'-cablage'}
function exampleProject(n,mode='demo'){
 const basic=n===0||n===3
 const cpu=basic?{id:'cpu',type:'s3',x:306,y:55}:{id:'cpu',type:'esp38',x:220,y:490,rot:270}
 let items=[cpu],links
 if(basic){
  items.push({id:'B',type:'button',rowContacts:true,x:115,y:151},{id:'D',type:'led',anodeRight:true,color:'#13d4e5',x:126,y:429},{id:'R',type:'res',x:185,y:309,value:220,rot:90})
  links=[
   ['cpu:l3','B:4',2,[]],['cpu:r0','B:1',1,[]],
   ['cpu:l7','R:1',2,[[185,231]]],['R:2','D:A',0,[[185,445]]],
   ['D:K','cpu:l21',1,[[110,483]]]]
 }else{
  items.push({id:'sensor',type:'dht',x:42,y:95,temperature:20,humidity:55},{id:'D',type:'led',color:'#f3262c',anodeRight:true,x:506,y:236},{id:'R',type:'res',x:522,y:335,value:220,rot:90})
  links=[
   ['sensor:VCC','cpu:t18',0,[[78,265],[182,265],[182,150]]],
   ['sensor:DATA','cpu:t8',2,[[94,320]]],
   ['sensor:GND','cpu:t5',1,[[126,371]]],
   ['cpu:b3','R:2',0,[[522,405]]],['R:1','D:A',0,[]],['D:K','cpu:b12',1,[]]]
 }
 let src=lessonCodes[n]
 if(mode==='fill'){
  src=basic?src.replace('Pin(15','Pin(____').replace('Pin(4','Pin(____'):`from machine import Pin
from time import sleep
import ____

capteur = dht.____(Pin(____))
led = Pin(15, Pin.OUT)

while True:
    sleep(____)
    capteur.____()
    temp = capteur.____()
    hum = capteur.____()
    temp_f = ____
    # Afficher les trois valeurs
    # Ajouter le seuil et gérer OSError`
 }
 return {name:(basic?'ESP32-S3':'ESP32')+' · '+lessonNames[n],parts:items,wires:mode==='wire'?[]:links,activeFile:'main.py',files:{'main.py':src,'sketch.ino':lessonArduino(n)},lab:{exercise:n,bounce:n===3?25:0}}
}
function exampleKey(n,mode){return projectPrefix+'exemple-v1-'+n+'-'+mode}
// Lit une ancre d'exemple. Rend [numéro, mode] ou null.
function exampleAnchor(hash){
 const m=hash.match(/^#exemple-(bouton|temperature|hysteresis|rebonds)(-code|-cablage)?$/)
 if(!m)return null
 const mode=m[2]==='-code'?'fill':m[2]==='-cablage'?'wire':'demo'
 return [exampleSlugs.indexOf(m[1]),mode]
}
function startExample(n,mode){
 const key=exampleKey(n,mode)
 if(!readStore(key,null)&&!persist(key,exampleProject(n,mode)))return
 localStorage.setItem(activeStorage,key)
 location.replace(location.pathname+'#exemple-'+exampleSlugs[n]+exampleModes[mode])
 location.reload()
}
function examplesMenu(){
 panel('Exemples à compléter',action('openUno','Arduino Uno · sept montages et relevé du dé','book','primary')+'<h3>ESP32 · MicroPython et Arduino</h3>'+note('Chaque exemple commence en MicroPython. Pour l’essayer en Arduino, choisis le langage au bas de l’éditeur. Les fichiers sont indépendants.')+
  lessonNames.map((name,i)=>`<section class="lessonChoice"><h3>${i===0||i===3?'ESP32-S3':'DevKitC V4'} · ${name}</h3>${pair(action('openExample'+i,'Essayer','play','primary'),...(i<2?[action('fillExample'+i,'Compléter','code'),action('wireExample'+i,'Câbler','wire')]:[]))}</section>`).join('')+
  action('allExamples','Tous les exemples','book')+action('leaveExamples','Mes autres projets','box'),true)
 for(let i=0;i<4;i++){
  $('openExample'+i).onclick=()=>startExample(i,'demo')
  if(i<2){
   $('fillExample'+i).onclick=()=>startExample(i,'fill')
   $('wireExample'+i).onclick=()=>startExample(i,'wire')
  }
 }
 $('openUno').onclick=()=>window.open('Exemples-Uno.html','_blank','noopener')
 $('allExamples').onclick=exampleGallery
 $('leaveExamples').onclick=openProjects
}
// Barre d'un exemple ESP32 : aide, températures du DHT22 et panne du capteur.
function initExampleBar(){
 $('workshop').insertAdjacentHTML('beforebegin',action('examplesButton','Exemples','book'))
 $('examplesButton').onclick=exampleGallery
 register('Apprentissage','Exemples à compléter ou câbler',examplesMenu,'book','exercice MicroPython Arduino')
 if(lab.exercise==null)return
 document.body.classList.add('guided')
 const sensor=part('sensor')
 const n=lab.exercise,steps=n===2?[23,25,27,25,23]:[20,25,30]
 // Sur téléphone et sur un canevas bas, les curseurs restent repliés : le montage garde la place.
 const narrow=innerWidth<=660||$('canvas').clientHeight<600
 $('canvas').insertAdjacentHTML('beforeend',`<section id="exampleBar"><div>${sensor?action('barTune','Réglages'):''}<strong>${lessonNames[n]}</strong>${action('exampleHelp','Aide','code')}</div>${sensor?`<div id="temps">${steps.map((t,i)=>action('preset'+i,t+'°')).join('')}${action('barFault','Panne','bolt')}</div><div id="barSliders"${narrow?' hidden':''}><label>Température <input type="range" min="-40" max="80" step="0.1" id="barTemp" value="${sensor.temperature}"><output id="tempOut"></output></label><label>Humidité <input type="range" min="0" max="100" step="0.1" id="barHum" value="${sensor.humidity}"><output id="humOut"></output></label></div>`:''}<div id="barMessage" role="status"></div></section>`)
 $('exampleHelp').onclick=()=>{
  const answer=isPy()?lessonCodes[n]:lessonArduino(n),target=isPy()?'main.py':'sketch.ino'
  panel(isPy()?'Aide MicroPython':'Aide Arduino',note('Le programme complet peut remplacer ton fichier. La version actuelle est sauvegardée avant.')+'<pre>'+esc(answer)+'</pre>'+action('loadFull','Charger ce programme','code','primary'))
  $('loadFull').onclick=()=>{
   if(!checkpoint('Avant le programme complet'))return
   if(activeFile!==target)switchFile(target)
   code.value=answer;code.dispatchEvent(new Event('input'));closePanel();openTool('program')
  }
 }
 if(sensor){
  $('barTune').classList.toggle('chosen',!$('barSliders').hidden)
  $('barTune').onclick=()=>{
   $('barSliders').hidden=!$('barSliders').hidden
   $('barTune').classList.toggle('chosen',!$('barSliders').hidden)
   adjust()
  }
  const change=()=>{
   const sensor=part('sensor');if(!sensor)return
   sensor.temperature=+val('barTemp');sensor.humidity=+val('barHum');save()
   updateExampleBar()
  }
  $('barTemp').oninput=$('barHum').oninput=change
  steps.forEach((v,i)=>$('preset'+i).onclick=()=>{
   $('barTemp').value=v;change()
   if(!running)$('run').click()
  })
  $('barFault').onclick=()=>{
   const sensor=part('sensor');if(!sensor)return
   sensor.unplugged=!sensor.unplugged
   $('barFault').classList.toggle('failed',!!sensor.unplugged)
   $('barFault').querySelector('span').textContent=sensor.unplugged?'Rétablir':'Panne'
  }
 }
 updateExampleBar()
 // Le cadrage du canevas tient compte de la barre qui vient d'apparaître.
 adjust()
}
function updateExampleBar(){
 if(!$('barMessage'))return
 const sensor=part('sensor')
 if(sensor&&$('tempOut')){
  $('barFault').classList.toggle('failed',!!sensor.unplugged)
  const buttonLabel=sensor.unplugged?'Rétablir':'Panne'
  if($('barFault').querySelector('span').textContent!==buttonLabel)$('barFault').querySelector('span').textContent=buttonLabel
  $('tempOut').textContent=sensor.temperature+' °C';$('humOut').textContent=sensor.humidity+' %'
  $('barTemp').value=sensor.temperature;$('barHum').value=sensor.humidity
 }
 const msg=vm?(sensor?(vm.log.at(-1)?.text?.includes('Erreur')?'Erreur DHT22 · nouvelle tentative dans 2 s':vm.measurement?vm.measurement.temp.toFixed(1)+' °C  ·  '+(vm.measurement.temp*1.8+32).toFixed(1)+' °F  ·  '+vm.measurement.hum.toFixed(1)+' %  ·  LED '+(io.lights().D>0?'allumée':'éteinte'):'Première lecture dans 2 secondes…'):'GPIO4  ·  '+(io.read(4)>1.65?'1 · relâché':'0 · appuyé')+'     →     GPIO15  ·  '+(io.read(15)>1.65?'1':'0')):sensor?'Lance la simulation puis choisis une température.':'Clique sur Tester le bouton ou maintiens B.'
 if($('barMessage').textContent!==msg)$('barMessage').textContent=msg
}
