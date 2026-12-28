// Montages rejouables, sans identifiant de compte ni ressource distante.
const ateliers={blink:'Uno · LED intégrée',rouge:'Clignotement D13',bouton:'Bouton D12 et LED D8',inverse:'Bouton inversé',suite:'Chenillard',de:'Dé à sept LED',diagonale:'Dé · autre diagonale',gpio:'ESP32-S3 · entrées',bus:'ESP32-S3 · bus'}
function referenceWokwi(py){
 const v='3V3.1',g='GND.1',power={GND:g,VCC:v},i2c={...power,SDA:4,SCL:5}
 const spec=py?[
  ['lcd','lcd1602',i2c,{pins:'i2c'}],['lcd4','lcd2004',i2c,{pins:'i2c',i2cAddress:'0x26'}],
  ['oled','board-ssd1306',i2c],['mpu','mpu6050',{...i2c,AD0:v}],['bmp','board-bmp180',i2c],
  ['rtc','ds1307',{GND:g,'5V':'5V',SDA:4,SCL:5,SQW:12}],['ds','ds18b20',{...power,DQ:6},{temperature:'27'}],['sg','servo',{GND:g,'V+':'5V',PWM:7}]
 ]:[
  ['btn','pushbutton',{'1.l':g,'2.r':4},{bounce:'0',key:'B'}],['led','led',{C:g,A:'r:2'}],['r','resistor',{1:15},{value:'220'}],
  ['ky','ky-040',{...power,CLK:5,DT:6,SW:7}],['mq','gas-sensor',{...power,DOUT:8,AOUT:1}],['pir','pir-motion-sensor',{...power,OUT:9}],['pot','slide-potentiometer',{...power,SIG:2},{value:'512'}]]
 const diagram={version:1,editor:'wokwi',parts:[{type:'board-esp32-s3-devkitc-1',id:'esp',top:0,left:0,attrs:py?{env:'micropython-20260406-v1.28.0',flashSize:'8'}:{}},...spec.map(([id,type,pins,attrs={}],i)=>({id,type:type.startsWith('board-')?type:'wokwi-'+type,top:(i%4)*120-70,left:i<4?-230:225,attrs}))],connections:[['esp:TX','$serialMonitor:RX','',[]],['esp:RX','$serialMonitor:TX','',[]],...spec.flatMap(([id,_,pins])=>Object.entries(pins).map(([k,v])=>[id+':'+k,(''+v).includes(':')?v:'esp:'+v,v==='GND.1'?'black':v==='3V3.1'?'red':'green',[]]))],dependencies:{}}
 const source=py?`from machine import Pin, I2C, PWM
import onewire, ds18x20, time
bus = I2C(0, sda=Pin(4), scl=Pin(5))
print(bus.scan())
s = PWM(Pin(7), freq=50, duty=77)
therm = ds18x20.DS18X20(onewire.OneWire(Pin(6)))
ids = therm.scan()
print(len(ids))
therm.convert_temp()
time.sleep_ms(800)
print(therm.read_temp(ids[0]))
while True:
    time.sleep(1)`:`void setup(){
 Serial.begin(115200);
 pinMode(4,INPUT_PULLUP);
 pinMode(15,OUTPUT);
 pinMode(5,INPUT);
 pinMode(6,INPUT);
 pinMode(8,INPUT);
 pinMode(9,INPUT);
 pinMode(7,INPUT_PULLUP);
}
void loop(){
 digitalWrite(15,!digitalRead(4));
 Serial.print(digitalRead(4));
 Serial.print(digitalRead(15));
 Serial.print(" KY=");
 Serial.print(digitalRead(5));
 Serial.print(digitalRead(6));
 Serial.print(digitalRead(7));
 Serial.print(" GAS=");
 Serial.print(digitalRead(8));
 Serial.print(" PIR=");
 Serial.print(digitalRead(9));
 Serial.print(" ADC=");
 Serial.println(analogRead(2));
 delay(500);
}`
 return {...fromDiagram(diagram,{[py?'main.py':'sketch.ino']:source}),name:ateliers[py?'bus':'gpio']}
}
function atelierProject(key){
 if(key==='gpio'||key==='bus')return referenceWokwi(key==='bus')
 const data=starterData('uno','ino',ateliers[key],false)
 const cpu=data.parts[0],wire=(a,b,c=3,points=[])=>data.wires.push([a,b,c,points])
 const pin=n=>'cpu:'+pins.uno.find(k=>typeof n==='number'?k.num===n:k.label===n).id
 const put=(type,id,x,y,extra={})=>data.parts.push({type,id,x,y,...extra})
 const blink=key==='blink',red=key==='rouge',dice=['de','diagonale'].includes(key),chain=key==='suite'
 const finish=code=>{data.files['sketch.ino']=code;return data}
 const blinkCode=`int pinLed = ${blink?'LED_BUILTIN':'13'};

void setup() {
  pinMode(pinLed, OUTPUT);
}

void loop() {
  digitalWrite(pinLed, HIGH);
  delay(1000);
  digitalWrite(pinLed, LOW);
  delay(1000);
}`
 if(blink)return finish(blinkCode)
 const led=(n,x,y,color)=>put('led','L'+n,x,y,{anodeRight:true,color})
 const resistor=(n,x,y,value)=>put('res','R'+n,x,y,{rot:90,value})
 cpu.x=64;cpu.y=460
 put('half','bb',0,50)
 wire(pin('GND'),'bb:N0',1)
 if(dice){
  cpu.x=86;cpu.y=575
  const faces=[[5],key==='diagonale'?[2,8]:[4,6],[4,5,6],[2,4,6,8],[2,4,5,6,8],[2,3,4,6,7,8]]
  for(let n=2;n<=8;n++){
   const col=3+4*(n-2),x=32+16*(col-1)
   const dx=n===5?762:n<5?630:894,dy=n===5?256:110+(n<5?n-2:n-6)*146
   led(n,dx,dy,'#2685ff')
   resistor(n,x,229,150)
   wire('R'+n+':1','bb:f'+col,2)
   wire('R'+n+':2','bb:e'+col,1)
   wire('bb:a'+col,'bb:N'+(1+3*(n-2)),1)
   const returnY=dy+(n<5?33:n===5?44:55),u=550+9*(n-2)
   wire('L'+n+':K','bb:j'+col,2,[[dx-16,returnY],[u,returnY],[u,-10-12*(n-2)],[x,-10-12*(n-2)]])
   const busY=477+(n-2)*12,lead=dx+(n===2||n===6?67:n===3||n===7?55:16)
   wire(pin(n),'L'+n+':A',3,[[390-(n-2)*18,busY],[lead,busY],[lead,dy+24],[dx+16,dy+24]])
  }
  return finish(`const int TEMPO1=1500;
const int TEMPO2=2000;
void setup(){
  Serial.begin(9600);
  randomSeed(analogRead(1));
  for(int i=2;i<=8;i++){
    pinMode(i,OUTPUT);
  }
}
void loop(){
  afficheDe(random(1,7));
  delay(TEMPO2);
  eteintDe();
  delay(TEMPO1);
}
void afficheDe(int nombre){
  Serial.println(nombre);
${faces.map((ns,i)=>'  if(nombre=='+(i+1)+'){\n'+ns.map(n=>'    digitalWrite('+n+',HIGH);').join('\n')+'\n  }').join('\n')}
}
void eteintDe(){
  for(int i=2;i<=8;i++){
    digitalWrite(i,LOW);
  }
}`)
 }
 const nums=red?[13]:chain?[10,9,8]:[8]
 nums.forEach((n,i)=>{
  const col=chain?8+7*i:red?16:21,x=32+16*(col-1)
  led(n,x-16,76,chain||red?'#f3262c':'#12c96a')
  resistor(n,x,229,red?220:330)
  wire('L'+n+':A','bb:j'+col,0)
  wire('L'+n+':K','bb:j'+(col-2),1)
  wire('R'+n+':1','bb:f'+col,0)
  wire('R'+n+':2','bb:e'+col,3)
  wire(pin(n),'bb:a'+col,3)
  wire('bb:f'+(col-2),'bb:N'+(chain?4+i*6:12),1)
 })
 if(red){
  data.wires=data.wires.filter(w=>!['L13:A','L13:K'].includes(w[0])&&w[1]!=='bb:N12'&&w[1]!=='bb:a16')
  wire('L13:A','bb:j16',0);wire('L13:K','bb:j14',1)
  data.parts.find(p=>p.id==='R13').x-=32
  for(const w of data.wires)if(w[0].startsWith('R13'))w[1]=w[1].replace('16','14')
  wire('bb:a14','bb:N11',1);wire(pin(13),'bb:f16',3)
  return finish(blinkCode)
 }
 if(chain)return finish(`void setup(){
  for(int i=8;i<=10;i++) pinMode(i, OUTPUT);
}
void loop(){
  for(int i=10;i>=8;i--){
    digitalWrite(i,HIGH);
    delay(500);
    digitalWrite(i,LOW);
  }
}`)
 put('button','B',144,224,{rowContacts:true})
 put('res','pull',240,301,{value:10000})
 wire('B:1','bb:f6',0,[[112,195]]);wire('B:2','bb:e6',3,[[112,253]])
 wire('bb:h6','bb:P1',0);wire(pin('5V'),'bb:P0',0)
 wire('bb:c6','pull:1',3);wire('pull:2','bb:N13',1);wire('bb:a6',pin(12))
 return finish(`void setup(){
  pinMode(8, OUTPUT);
  pinMode(12, INPUT);
}
void loop(){
  int inputButtonState = digitalRead(12);
  if(inputButtonState == ${key==='inverse'?'LOW':'HIGH'}){
    digitalWrite(8,HIGH);
  } else {
    digitalWrite(8,LOW);
  }
  delay(10);
}`)
}
