// Connecteurs vus de face, antenne en haut. Profils GPIO simplifiés.
const espModels={
 h2:['ESP32-H2-DevKitM-1','H2 MINI-1','3V3 RST 0 1 2 3 NC NC 4 5 NC VBAT GND 5V GND','GND 24 23 10 11 25 12 8 22 GND 9 GND 27 26 GND','esp32h2/esp32-h2-devkitm-1/user_guide.html'],
 c5:['ESP32-C5-DevKitC-1','C5 WROOM','3V3 RST 2 3 0 1 6 7 8 9 10 26 25 5V GND NC','GND 11 12 24 23 NC 27 4 5 NC 28 GND 14 13 GND NC','esp32c5/esp32-c5-devkitc-1/user_guide.html'],
 c61:['ESP32-C61-DevKitC-1','C61 WROOM','3V3 RST 4 5 6 7 0 1 8 29 NC 2 3 5V GND NC','GND 11 10 24 23 22 28 27 26 25 9 GND 13 12 GND NC','esp32c61/esp32-c61-devkitc-1/user_guide.html'],
 s2m:['ESP32-S2-DevKitM-1','S2 MINI','3V3 0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 5V GND','GND RST 46 45 44 43 42 41 40 39 38 37 36 35 34 33 26 21 20 19 18','esp32s2/esp32-s2-devkitm-1/user_guide.html'],
 s3:['ESP32-S3-DevKitC-1','S3 WROOM 1 v1.1','3V3 3V3 RST 4 5 6 7 15 16 17 18 8 3 46 9 10 11 12 13 14 5V GND','GND 43 44 1 2 42 41 40 39 38 37 36 35 0 45 48 47 21 20 19 GND GND','esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html'],
 s3cam:['ESP32-S3 WROOM · caméra','S3 WROOM 1 N8R8 caméra microSD 40 broches','3V3 RST 4 5 6 7 15 16 17 18 8 3 46 9 10 11 12 13 14 5V','43 44 1 2 42 41 40 39 38 37 36 35 0 45 48 47 21 20 19 GND','esp32s3/index.html'],
 s2:['ESP32-S2-DevKitC-1','S2 SOLO WROOM','3V3 3V3 RST 4 5 6 7 15 16 17 18 8 3 46 9 10 11 12 13 14 5V GND','GND 43 44 1 2 42 41 40 39 38 37 36 35 0 45 34 33 21 20 19 GND GND','esp32s2/esp32-s2-devkitc-1/user_guide.html'],
 c3:['ESP32-C3-DevKitM-1','C3 MINI RISC-V','GND 3V3 3V3 2 3 GND RST GND 0 1 10 GND 5V 5V GND','GND 21 20 GND 9 8 GND 7 6 5 4 GND 18 19 GND','esp32c3/esp32-c3-devkitm-1/user_guide.html'],
 c6:['ESP32-C6-DevKitC-1','C6 WROOM v1.2','3V3 RST 4 5 6 7 0 1 8 10 11 2 3 5V GND NC','GND 16 17 15 23 22 21 20 19 18 9 GND 13 12 GND NC','esp32c6/esp32-c6-devkitc-1/user_guide.html']
}
for(const [type,[name,hint,left,right]] of Object.entries(espModels)){
 const list=[left,right].flatMap((side,k)=>side.split(' ').map((label,i)=>{
  const num=pinNumber(label)
  const suffix=type.startsWith('s3')&&[0,3,45,46].includes(num)?' · strapping':type==='s3cam'&&k===1&&i<2?[' / TX',' / RX'][i]:type==='s3cam'?'':k===1&&i===(type==='s2m'?5:1)?' / TX':k===1&&i===(type==='s2m'?4:2)?' / RX':''
  return {x:k?181:11,y:50+i*18,label,num,id:(k?'r':'l')+i,name:num==null?label:'GPIO '+num+suffix,vertical:true}
 }))
 pins[type]=list
 catalog[type]={name,box:'-4 -5 200 '+(list.at(-1).y+62)}
 aliases[type]=hint;dataSheets[type]=list.length+' broches · logique 3,3 V'
 families[0].push(type);models.push(type)
}
// Module caméra replié sur sa nappe, lecteur microSD au dos, LED de la broche 2.
function cameraArt(){
 return rect(62,282,68,9,'#2a2f36',2)+seq(12,i=>rect(65+i*5.3,279,2.6,5,'#c89c50',.5))+rect(76,291,40,18,'#b9793b',1)+
  rect(62,305,68,52,'#1b1f25',5)+dot(96,331,20,'#0c0e11')+dot(96,331,14,'#20303f')+dot(96,331,8,'#0b1218')+dot(91,326,3,'#6f8ea8')+
  rect(140,286,8,12,'#e5e4d7',1.5)+rect(141.5,288,5,8,'#5b6b78',1,'class="led2"')+txt(144,308,'IO2',7)
}
function uprightPin(p){
 return dot(p.x,p.y,7,'#111')+dot(p.x,p.y,5.5,'url(#brass)')+rect(p.x-3,p.y-3,6,6,'#111',.6)+txt(p.x<90?30:162,p.y+3,p.port||p.label,9,'white')
}
function uprightESP(t){
 const end=pins[t].at(-1).y, dual=t==='s3'||t==='s3cam'
 const title=espModels[t][0].split('-Dev')[0].split(' WROOM')[0]
 let s=rect(0,27,192,end+14,'#10151b',9)+rect(1,24,190,end+14,'url(#case)',9)+rect(40,0,112,182,'#13191f',4)
 s+=path('M48 30V8h12v15h12V8h12v15h12V8h12v15h12V8h18v26','#c89c50',3)
 s+=seq(12,i=>rect(36,47+i*11,120,6,'url(#brass)',1))
 s+=rect(43,39,106,138,'url(#shield)',6)+txt(96,72,title,16,'#3b4149','font-weight="bold"')+txt(96,91,['c3','s2m','h2'].includes(t)?'MINI-1':'WROOM',10,'#4d5158')+txt(96,136,'CE',23,'#595e62','font-weight="bold"')
 s+=chip(83,198,45,43,9)+chip(47,208,19,30,5)+seq(9,i=>rect(48+i*11,184,6,10,'url(#steel)'))
 s+=rect(48,253,17,17,'#e5e4d7',2)+dot(56,261,5,'#c7c7bc')+rect(78,256,7,10,'#ce3836')
 if(rgbPins[t])s+=rect(111,253,15,15,'#e5e4d7',2)+dot(118.5,260.5,5,'#c7c7bc','class="onboard"')
 if(t==='s3cam')s+=cameraArt()
 else if(end>350)s+=chip(74,303,44,37,8)+seq(8,i=>rect(47+i*13,279,7,11,'url(#steel)'))+txt(96,364,t==='s3'?'DevKitC-1 v1.1':t==='s2m'?'DevKitM-1':'DevKitC-1',11)
 for(const x of [51,140])s+=rect(x-11,end-23,22,21,'url(#steel)',2)+dot(x,end-13,8,'url(#black)')+txt(x,end-29,x===51?'BOOT':'RST',8)
 for(const x of dual?[51,140]:[96])s+=rect(x-21,end+5,42,38,'url(#steel)',3)+rect(x-22,end+36,44,6,'#666971',3)+rect(x-16,end+38,32,3,'#222')
 return s
}
