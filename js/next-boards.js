// Connecteurs publiés et adaptateurs pédagogiques, distingués dans le sélecteur.
const s31Pins=header('GND GND 58 59 61 60 2 GND 0 3 49 1 47 48 45 46 43 44 40 42 39 38 37 36 35 20 21 22 23 24 25 4 GND GND 3V3 3V3 GND GND 5V 5V','J2.')
for(const [i,p] of s31Pins.entries()){
 p.x+=16;p.y+=5
 const fn=({58:'TX0',59:'RX0',61:'BOOT',60:'RGB',20:'D0',21:'D1',22:'D2',23:'D3',24:'CLK',25:'CMD'})[p.num]
 if(fn)p.name+=' / '+fn
 if(p.num===58||p.num===59)p.port=fn
}
addProfile(0,'s31','ESP32-S31 Function CoreBoard-1',s31Pins,'-46 -5 486 380','J2 · 40 contacts · GPIO · radio non émulée','https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s31/esp32-s31-function-coreboard-1/user_guide.html')
for(const [id,n] of [['h21',26],['h4',40]]){
 const row=sequence(0,n/2),other=sequence(n/2,n/2)
 addProfile(0,id,'ESP32-'+id.toUpperCase()+' · GPIO',rows('3V3 '+row,'GND '+other),'-6 -5 '+(78+n*9)+' 128',n+' GPIO · adaptateur virtuel, sans radio','https://docs.espressif.com/projects/esp-idf/en/stable/esp32'+id+'/api-reference/peripherals/gpio.html')
}
families[0]=['ESP32','esp','s3','s3cam','s31','p4','c5','c6','c61','h2','h21','h4','esp38','s2','s2m','c3','x3','xC3','xC6']
Object.assign(aliases,{s31:'S31 WROOM-3 J2',h4:'ESP32-H4 BLE GPIO virtuels',h21:'ESP32-H21 BLE 802.15.4 GPIO virtuels',orange3:'Orange Pi Zero 3 Allwinner H618'})
// Les IDs h1 à h26 ne changent pas, même pour les projets antérieurs.
const orangeMap='3V3 5V PH5/SDA 5V PH4/SCL GND PC9 PH2/TX GND PH3/RX PC6 PC11 PC5 GND PC8 PC15 3V3 PC14 PH7/MOSI GND PH8/MISO PC7 PH6/SCK PH9/CS GND PC10'.split(' ')
for(const [i,p] of pins.orange3.entries()){
 p.x=343-Math.floor(i/2)*21;p.y=i%2?30:10;p.side='top';p.silk=(i%2===0?i+1:'')
 p.name=(i+1)+' · '+orangeMap[i]+(p.num!=null?' · GPIO '+p.num:'')
}
catalog.orange3.box='-24 -6 447 476'
dataSheets.orange3='H618 · 26 broches · repère 1 à droite'
function newSilicon(t){
 if(t==='orange3')return zero3Art()
 if(t==='s31'){
 let s=rect(0,4,430,360,'#16171c',17)+rect(0,0,430,360,'#2d3035',16)
 for(const x of [19,410])for(const y of [20,338])s+=mount(x,y)
 s+=traces(166,53,17,46)+traces(202,189,12,32)
 s+=rect(-40,153,190,148,'#171a20',4)+path('M4 165h-30v14h17v18h-17v18h17v18h-17v18h17v18h-17v18h30','#c89c50',3)+rect(6,158,142,137,alu,4)
 s+=txt(77,222,'ESP32-S31',19,'#393c44','font-weight="700"')+txt(77,241,'WROOM-3',12,'#51535b')
 for(let i=0;i<2;i++)s+=rect(120,58+34*i,31,24,alu,2)+dot(136,70+i*34,10,ink)+txt(175,74+i*34,i?'RST':'BOOT',9)
 s+=rect(8,117,18,18,'#ece8de',2)+dot(17,126,6,'#a4a9af')+rect(0,59,25,43,'#ebe6dc')+chip(48,108,25,24,5)
 s+=txt(287,84,'ESP32-S31',19)+txt(288,102,'Function CoreBoard-1',12)
 return s+chip(247,141,41,88,17)+smd(174,184,6)+socket(325,121,110,108)+socket(307,246,128,40)+socket(170,319,56,42)+socket(253,319,56,42)+txt(198,311,'USB UART',9)+txt(282,311,'USB DBG',9)+txt(375,113,'1 GbE',10)
 }
 if(t==='h21'||t==='h4'){
 const w=pins[t].at(-1).x+30
 return rect(4,1,w-4,112,'#21333e',7)+traces(69,32,8,7)+chip(47,36,45,43,9)+smd(105,52,5)+txt(w*.722,56,'ESP32-'+t.toUpperCase(),15)+txt(w*.722,72,'GPIO VIRTUELS',8)
 }
}
function zero3Art(){
 let body=rect(0,4,410,451,'#172a49',18)+rect(0,0,410,450,'#154b9a',18,'stroke="#0c4078" stroke-width="2"')
 for(const x of [20,390])for(const y of [20,429])body+=dot(x,y,18,'url(#brass)')+dot(x,y,12,'#edf2f7')
 for(const [x,y,n,l] of [[145,32,12,28],[212,125,18,20],[162,206,21,30],[274,248,14,30],[57,54,10,22],[49,211,12,44],[168,311,13,16]])body+=traces(x,y,n,l)
 for(const [x,y,n] of [[92,57,9],[113,108,6],[110,145,8],[112,232,8],[288,147,8],[324,79,6],[318,98,6],[182,286,9],[276,287,8],[215,400,7],[325,408,4]])body+=smd(x,y,n)
 body+=socket(-6,53,48,38)+socket(-12,140,115,37)+socket(-17,210,117,50)
 body+=rect(-13,272,178,135,'#152033',5)+rect(-15,269,178,135,alu,5,'stroke="#868784" stroke-width="2"')+path('M-8 273H154V400','#fff8',2)+rect(-15,271,6,131,'#8c8f93')
 body+=rect(194,59,123,83,ink,2)+txt(255,91,'SEC    031',11,'#abb0b5')+txt(255,111,'LPDDR4',13,'#c7c7c7')
 body+=rect(196,169,121,108,'#131519',2)+rect(198,169,117,104,'#28292c',3)+dot(205,179,2,'#acb0b3')+txt(257,206,'Allwinner',12,'#aaa9a1')+txt(257,239,'H618',28,'#c1c0b9','font-weight="bold"')
 body+=chip(141,183,36,48,5)+txt(159,211,'PMU',8)+chip(129,68,25,24,6)+chip(185,332,45,46,11)+txt(208,359,'YT8531',9)
 body+=seq(12,i=>rect(287,298+i*8,105,4,satin))+rect(290,298,98,101,'#111a22',3)+rect(294,303,90,90,alu,5)+txt(339,345,'WiFi 5',14,'#52514d')+txt(339,361,'BT 5.0',10,'#52514d')
 body+=txt(360,153,'Orange Pi',13,'#fff','transform="rotate(-90 360 153)"')+txt(376,155,'Zero 3',11,'#fff','transform="rotate(-90 376 155)"')
 body+=seq(13,i=>rect(83+i*20,427,20,21,ink,1)+rect(89+i*20,434,7,7,'url(#brass)'))+seq(3,i=>rect(391,59+i*20,17,20,ink)+rect(396,64+i*20,7,7,'url(#brass)'))
 body+=dot(390,274,11,'url(#brass)')+dot(390,274,6,alu)+dot(390,274,3,ink)+rect(385,218,8,12,'#f8a229',1)+rect(385,233,8,12,'#57d392',1)
 return body+txt(77,200,'USB',9)+txt(110,122,'PWR',9)+txt(358,13,'1',9)+txt(72,34,'26',9)
}
function radioArt(){
 return rect(0,0,170,213,'#143c40',7)+traces(32,23,9,28)+rect(19,38,132,113,alu,5)+txt(85,85,'ESP32-E22',18,'#293943','font-weight="700"')+txt(85,103,'M2-1',13,'#293943')+txt(85,126,'RCP',10,'#293943')+dot(15,14,7,'url(#brass)')+dot(154,14,7,'url(#brass)')+smd(19,162,9)+chip(111,157,24,23,4)+txt(85,196,'INTERFACE VIRTUELLE',9)+seq(4,i=>rect(33+i*34,210,9,20,'url(#brass)')+txt(37+i*34,208,['3V3','GND','EN','RDY'][i],8))
}
