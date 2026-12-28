const library=[
 ['Microcontrôleurs',['esp','ESP32 DevKit V1','-6 -5 380 190'],['uno','Uno R3','-6 -6 296 224'],['nano','Nano','-5 -15 300 130'],['pico','Pico','-6 -15 305 130']],
 ['Prototypage',['full','830 points','-5 -5 1066 350'],['half','400 points','-4 -4 536 347']],
 ['Affichage et lumière',['led','LED','-44 -70 88 95'],['rgb','LED RGB','-44 -70 88 95'],['oled','OLED 128×64'],['seven','7 segments']],
 ['Capteurs et entrées',['button','Bouton poussoir','-46 -38 92 76'],['pot','Potentiomètre'],['sonar','HC-SR04'],['dht','DHT22'],['rfid','RC522']],
 ['Passifs et actionneurs',['res','Résistance','-53 -25 106 50'],['servo','Servo SG90'],['buzz','Buzzer actif']]
]
const catalog=Object.fromEntries(library.flatMap(([label,...items])=>items.map(([type,name,box])=>[type,{name,box:box||'0 0 120 90'}])))
function peripheral(t){
 if(t==='seven')return rect(33,2,54,86,'#29282d',4,'stroke="#aaa"')+path('M45 10h29M45 44h29M45 78h29M42 15v23M77 15v23M42 50v22M77 50v22','#f14c44',5)
 if(t==='servo')return rect(24,22,72,65,'#1a5ada',5)+rect(8,29,104,10,'#2553aa')+rect(12,9,92,9,'white',4)+dot(58,14,10,'#ddd')
 if(t==='buzz'||t==='pot')return rect(27,30,66,42,'url(#steel)')+dot(60,40,36,'#111')+dot(60,40,30,'url(#black)')+(t==='pot'?path('M60 14v20','white',5):dot(60,40,7,'black'))
 if(t==='dht')return rect(29,3,62,70,'white',5)+seq(30,i=>rect(34+i%5*11,9+Math.floor(i/5)*10,7,5,'#70727a'))
 let s=rect(2,7,116,76,'#17569c',5)+seq(4,i=>dot(12+i%2*95,16+Math.floor(i/2)*58,5,'url(#steel)'))
 if(t==='oled')return s+rect(13,16,94,58,'#090d14')+txt(60,51,'128 × 64',15,'#47dcff')
 if(t==='sonar')return s+seq(2,i=>dot(32+i*56,46,26,'url(#steel)')+dot(32+i*56,46,20,'#252629'))
 return s+chip(24,30,25,25,6)+seq(5,i=>rect(62+i*3,14+i*3,48-i*6,63-i*6,'none',6,'stroke="#6fb8f0"'))
}
function espPins(){
 return ['VIN GND 13 12 14 27 26 25 33 32 35 34 VN VP EN','3V3 GND 15 2 4 16 17 5 18 19 21 3 1 22 23'].flatMap((row,j)=>row.split(' ').map((label,i)=>({
  x:48+20*i,y:j?161:15,label,id:j?'b'+i:'t'+i,name:isNaN(+label)?label:'GPIO '+label+({23:' / MOSI',18:' / SCK',19:' / MISO',3:' / RX',1:' / TX',21:' / SDA',22:' / SCL'}[label]||'')
 })))
}
function boardPins(n){
 let pins=[]
 for(let i=0;i<n;i++)for(let j=0;j<10;j++){
  const id='jihgfedcba'[j]+(i+1)
  pins.push({id,x:32+i*16,y:81+j*16+(j>4?42:0),name:'abcdefghij'[j].toUpperCase()+(i+1),net:(j<5?'U':'D')+i})
 }
 for(let r=0;r<4;r++)for(let j=0;j<(n===30?25:50);j++){
  let net=['+','-','P','N'][r]
  pins.push({x:(n===30?40:88)+(j+Math.floor(j/5))*16,y:19+r%2*16+(r>1?276:0),net,id:net+j,name:'Rail '+(r%2?'−':'+')+' · '+(j+1)})
 }
 return pins
}
// Rails d'alimentation coupés au milieu (plaque de 830 points, option « Rails coupés ») :
// chaque moitié forme alors son propre réseau.
function pinNet(p,pin){
 if(p.splitRails&&p.type==='full'&&/^[+\-PN]\d+$/.test(pin.id)&&+pin.id.slice(1)>=25)return pin.net+'b'
 return pin.net
}
const socketTypes=['led','button','res','capacitor','diode','inductor','dht','rgb','seven','pot','sonar','buzz','oled']
const pins={esp:espPins(),half:boardPins(30),full:boardPins(63),
 led:[{x:-16,y:16,id:'A',name:'A · Anode (+)'},{x:16,y:16,id:'K',name:'C · Cathode (−) · K'}],
 res:[{x:-48,y:0,id:'1'},{x:48,y:0,id:'2'}],
 button:[{x:-32,y:-24,id:'1',net:'L'},{x:32,y:-24,id:'2',net:'R'},{x:-32,y:24,id:'3',net:'L'},{x:32,y:24,id:'4',net:'R'}]}
// Trous d'une plaque, par blocs réguliers : un seul motif répété au lieu de 830 dessins. Même aspect, affichage bien plus rapide.
const plateArt={}
function plateHoles(type){
 if(plateArt[type])return plateArt[type]
 const left=new Set(pins[type].map(p=>p.x+','+p.y)),at=(x,y)=>left.has(x+','+y)
 let art=''
 for(const {x,y} of pins[type].slice().sort((a,b)=>a.y-b.y||a.x-b.x)){
  if(!at(x,y))continue
  let w=1,h=1
  while(at(x+16*w,y))w++
  while(Array.from({length:w},(_,i)=>at(x+16*i,y+16*h)).every(Boolean))h++
  for(let i=0;i<w;i++)for(let j=0;j<h;j++)left.delete((x+16*i)+','+(y+16*j))
  art+=group(x-8,y-8,rect(0,0,16*w,16*h,'url(#holes)'))
 }
 return plateArt[type]=art
}
function pinArt(p){
 if(p.label)return rect(p.x-9,p.y-8,18,16,'#111316',2)+dot(p.x,p.y,6,'url(#brass)')+rect(p.x-3.5,p.y-3.5,7,7,'#111317')+txt(p.x,p.y<50?34:148,p.label,8,'#f1f1f0')
 return `<use href="#socket" x="${p.x}" y="${p.y}"/>`
}
const palette=['#e63839','#252b36','#11843c','#2384e5','#f6a31c','#9153db','#e853a2','#08aab4','#878d9c']
let parts=[
 {id:'board',type:'half',x:36,y:273},
 {id:'cpu',type:'esp',x:112,y:0},
 {id:'R',type:'res',x:212,y:418,value:220},
 {id:'D',type:'led',x:244,y:370,anodeRight:true,color:'#f3262c'},
 {id:'B',type:'button',rowContacts:true,x:420,y:447}
]
// Deux demi-rangées indépendantes de part et d'autre du canal.
let wires=[
 ['cpu:b0','board:+0',0,[[160,210],[76,210]]],
 ['cpu:b1','board:-2',1,[[180,230],[108,230]]],
 ['cpu:b4','board:j7',2,[[240,251],[164,251]]],
 ['cpu:b8','board:j21',3,[[320,222],[388,222]]],
 ['board:-7','board:g11',1,[[204,402]]],
 ['board:-20','board:a25',1,[[460,328],[550,328],[550,570],[452,570]]]
]
// Copie figée de l'exemple, ouverte seulement sur demande depuis la galerie.
const exampleCircuit=JSON.stringify({parts,wires})
// Les pattes du bouton touchent les rangées f et e.
pins.button.forEach((p,i)=>{
 p.x=i<2?-32:32
 p.y=i%2?29:-29
 p.name=['1.l','2.l','1.r','2.r'][i]+' · Contact '+(1+i%2)
})
const initialCode=`// LED et bouton poussoir
const int LED = 4;
const int BOUTON = 18;

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BOUTON, INPUT_PULLUP);
  Serial.begin(115200);
}

void loop() {
  int etat = digitalRead(BOUTON);

  if (etat == LOW) {
    digitalWrite(LED, HIGH);
    Serial.println("LED allumée");
  } else {
    digitalWrite(LED, LOW);
  }

  delay(50);
}`
const part=id=>parts.find(p=>p.id===id)
function position(p,x,y){
 const angle=(p.rot||0)*Math.PI/180
 return [Math.round(p.x+x*Math.cos(angle)-y*Math.sin(angle)),Math.round(p.y+x*Math.sin(angle)+y*Math.cos(angle))]
}
// Les anciens dessins gardent leurs coordonnées de broches.
function layoutPins(p){
 if(p.type==='keypad'&&p.columns===3)return pins.keypad.slice(0,7)
 if(p.type==='customChip'&&p.ports)return p.ports.map((name,i)=>({...pins.customChip.find(k=>k.id==='P'+(i+1)),name,port:name}))
 if(p.type==='button'&&!p.rowContacts)return pins.button.map((q,i)=>({...q,x:i%2?32:-32,y:i<2?-29:29}))
 return p.type==='led'&&p.anodeRight?pins.led.map(pin=>({...pin,x:-pin.x})):pins[p.type]
}
function endpoint(ref){
 const [id,key]=ref.split(':'),p=part(id),pin=layoutPins(p).find(a=>a.id===key)
 return position(p,pin.x,pin.y)
}
