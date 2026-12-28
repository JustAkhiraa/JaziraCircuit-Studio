// Sérigraphies originales. Les coordonnées des connecteurs électriques restent stables.
for(const t of ['pi4','pi5'])catalog[t].box='-10 -6 496 322'
catalog.uno.box='-19 -5 389 232'
const satin='url(#steel)',alu='url(#shield)',ink='#171b1c'
function smd(x,y,n,pace=8){
 return group(x,y,seq(n,i=>rect(i*pace,0,5,10,satin,.6)+rect(i*pace,2,5,6,i%4?'#caa375':'#313330')))
}
function can(x,y,r){
 return dot(x,y+2,r+1,ink)+dot(x,y,r,alu)+path(`M${x-r*.6} ${y-r*.45}l${r*1.1} ${r*.9}m-1 -${r*.9}l-${r*.9} ${r*.9}`,'#74787d',1.2)
}
function socket(x,y,w,h,tab='#25282d'){
 return group(x,y,rect(0,2,w,h,ink,3)+rect(0,0,w,h,satin,3,'stroke="#676e73"')+
  path(`M2 3h${w-4}M2 ${h-3}h${w-4}`,'#ffffff90')+rect(w-7,1,7,h-2,tab,1)+rect(w-3,1,3,h-2,alu,1)+
  seq(2,i=>rect(5+i*w*.46,h*.36,w*.24,h*.28,'#656b70',1)+rect(6+i*w*.46,h*.36,w*.19,h*.22,alu,1)))
}
function flex(x,y,n){
 return group(x,y,rect(0,1,14,n*3+9,'#151817',2)+rect(8,0,8,n*3+8,'#ede7d7',1)+seq(n,i=>rect(9,4+i*3,11,1.3,'#ebc172')))
}
function traces(x,y,n,l){
 return group(x,y,seq(n,i=>path(`M${i*4} 0v${18+i*2}l${l} ${l}v32`,'#cff6bf30',1.3)+dot(i*4+l,50+i*2+l,1.6,'#bbc6a47a')))
}
function piArt(five){
 let a=rect(0,4,464,294,'#143827',16)+rect(0,0,464,294,five?'#167443':'#156b47',16,'stroke="#145c3d" stroke-width="2"')
 a+=traces(106,45,24,39)+traces(302,42,13,35)+traces(192,163,16,37)+traces(31,130,12,23)
 for(const x of [11,372])for(const y of [16,277])a+=mount(x,y)
 for(const y of [74,210])a+=smd(78,y,5)+smd(283,y,7)
 a+=smd(137,65,13)+smd(137,178,11)+smd(347,130,6)+smd(18,243,5)
 a+=rect(19,87,68,60,ink,3)+rect(20,86,66,59,alu,3)+txt(53,114,'WIRELESS',8,'#52595b')+txt(53,127,'2.4 / 5 GHz',7,'#52595b')
 a+=chip(71,169,38,33,8)+seq(4,i=>rect(72+i*13,222,11,12,'#333b40',2))
 a+=rect(128,87,97,84,'#123734',3)+rect(132,91,89,76,'#204b41',3)+rect(138,96,77,66,alu,5,'stroke="#fbfbef"')+txt(176,126,five?'BCM2712':'BCM2711',13,'#52595b')+txt(176,141,'BROADCOM',8,'#52595b')
 a+=rect(247,90,52,78,ink,2)+txt(273,131,'RAM',9,'#b3bfc1')
 a+=rect(264,175,62,54,'#192325',2)+txt(295,205,five?'RP1':'USB',15,'#c7c9c4')
 a+=txt(182,218,'Raspberry Pi '+(five?'5':'4 B'),14,'white','font-weight="bold"')+txt(179,232,'Raspberry Pi Ltd',8)
 a+=socket(40,263,51,37)+socket(141,267,39,34)+socket(211,267,39,34)+txt(66,258,'USB-C',8)+txt(160,261,'HDMI 0',8)+txt(230,261,'HDMI 1',8)
 if(five){
  a+=flex(3,46,9)+txt(41,67,'PCIe',8)+flex(337,208,20)+flex(307,233,17)+rect(370,50,21,30,'#f9f8e6',2)+txt(381,90,'FAN',8)
  a+=rect(186,267,18,24,'#eee9d9',2)+rect(94,267,19,24,'#eee9d9',2)+rect(-3,206,18,27,alu,2)
 }else a+=flex(338,188,23)+rect(275,245,34,52,ink,3)+rect(280,284,24,21,'#2c3032',3)
 for(let i=0;i<3;i++){
  const y=13+i*97,lan=i===(five?2:0)
  a+=socket(lan?388:402,y,lan?89:75,75,lan?'#343639':i===1?'#3385cc':'#202326')
  if(lan)a+=rect(462,y+4,10,7,'#b7c94d')+rect(462,y+63,10,7,'#fcaf21')
  else a+=path('M404 '+(y+37)+'h66','#757f89',1.4)
 }
 return a
}
function unoArt(){
 let a='<path d="M12 0H346V23L361 39V179L345 194V218H12Q3 218 3 208V10Q3 0 12 0" fill="#087b99" stroke="#07556f" stroke-width="3"/>'
 a+=traces(105,35,13,38)+traces(245,30,7,24)+traces(68,79,8,16)
 a+=socket(-15,58,77,59)+rect(-10,65,9,45,'#afb4bc',2)+rect(3,153,51,38,ink,4)+rect(0,151,15,42,'#2a3033',2)
 a+=rect(10,24,25,24,alu,2)+dot(22,36,9,'#d72c31')+txt(53,44,'RESET',8)
 a+=can(75,158,13)+can(104,158,13)+chip(80,72,37,34,8)+rect(126,79,10,31,alu,5)
 a+=smd(66,121,7)+smd(196,114,10)+smd(267,56,5)
 a+=rect(130,131,181,47,'#102029',3)+seq(14,i=>rect(137+12.3*i,128,6,53,satin,1))+rect(132,135,177,39,'#212326',3)+dot(140,167,2,'#746e69')
 a+=txt(220,158,'ATMEGA328P-PU',11,'#aaadae')+txt(208,93,'UNO',32,'#fff','font-weight="bold"')+txt(207,106,'R E V   3',8)
 a+=txt(226,45,'DIGITAL    ~ PWM',9)+txt(300,93,'ARDUINO',11)+txt(296,106,'5 V  ·  16 MHz',8)
 a+=rect(114,47,19,10,satin,1)+rect(118,47,11,10,'#63482b',1,'class="onboard"')+txt(104,56,'L',11)
 a+=rect(297,110,16,9,satin)+rect(300,110,10,9,'#405343',1,'class="powerOn"')+txt(283,118,'ON',8)
 a+=seq(6,i=>rect(321+i%2*13,119+Math.floor(i/2)*13,13,13,ink)+rect(325+i%2*13,123+Math.floor(i/2)*13,5,5,'url(#brass)'))
 return a+mount(343,65)+mount(320,199)
}
function detailedBoard(t){
 if(t==='uno')return unoArt()
 if(t==='mega'){
  return rect(4,2,553,312,'#077e99',13)+traces(106,24,32,56)+traces(308,98,28,44)+socket(-4,76,80,61)+rect(2,225,65,41,ink,4)+can(95,249,16)+can(136,249,16)+chip(97,92,42,38,7)+group(286,152,group(0,0,chip(-46,-46,92,92,21)+txt(0,4,'ATmega2560',11),'style="transform:rotate(45deg)"'))+smd(369,72,13)+smd(369,216,13)+txt(230,68,'ARDUINO',26)+txt(413,165,'MEGA 2560',24)+mount(25,27)+mount(25,286)+mount(482,265)+rect(170,134,37,18,alu,8)
 }
 if(t==='stm32'||t==='stm64')return nucleoArt(t==='stm64')
 if(t==='pi4'||t==='pi5')return piArt(t==='pi5')
 if(pins[t]?.[0]?.id==='h1')return computerArt(t)
 if(t==='nano')return nanoArt()
 if(['pico','picow','pico2','pico2w'].includes(t))return picoArt(t)
}
function computerArt(t){
 const [,,width,height]=catalog[t].box.split(' ').map(Number)
 const w=width-17,h=height-12
 const bone=['bone','green'].includes(t),black=['latte','delta','bone','p4'].includes(t)
 const color=black?'#242934':t==='green'?'#117157':t.startsWith('orange')?'#19538a':'#164b6c'
 const l=t.startsWith('latte')||t==='delta',y=Math.round((h+46)/2)
 let body=rect(5,3,w,h,'#14202b',10)+rect(5,0,w,h,color,10)+traces(50,41,9,20)
 body+=socket(0,y-43,34,28)+chip(w*.35,y-30,55,50,10)+smd(w*.33,y+28,7)
 body+=txt(w*.35+28,y-2,bone?'AM335x':l?'Intel':t==='p4'?'P4':t==='orange5'?'RK3588S':'SoC',10,'#c7cdd0')
 body+=mount(23,h-17)+rect(w*.35+69,y-29,29,53,ink,3)
 if(!l)body+=smd(44,y-14,4)+can(54,y+16,10)
 if(w>245){
  body+=socket(w-49,59,58,51)+socket(w-42,117,51,44,'#1b67c1')
  if(w>340)body+=flex(w-109,64,18)+chip(w-156,76,30,30,6)
 }
 if(bone)body+=rect(43,59,25,14,alu)+seq(4,i=>rect(71+i*9,65,5,9,'#52b9ee',1))
 body+=txt(w*.52,h-9,catalog[t].name,11,'#ffffff')
 return body
}

for(const type of ['pico','picow','pico2','pico2w'])for(const p of pins[type])p.castellated=true
for(const p of pins.stm32)p.nucleo=true
catalog.stm64.box='-6 -5 488 348'
for(const p of pins.stm64){
 p.nucleo=true
 p.x+=102+(p.id[0]==='t'?(+p.id.slice(1)>=10?10:0):(+p.id.slice(1)>=8?68:50))
 p.y=p.id[0]==='t'?65:266
 p.side=p.id[0]==='t'?'top':'bottom'
}
function pushKey(x,y,r,c){
 return rect(x-r-3,y-r-3,2*r+6,2*r+6,alu,3,'stroke="#666d73"')+dot(x,y,r+1,'#202629')+dot(x,y-1,r,c)+path('M'+(x-r*.6)+' '+(y-r*.5)+'q4-5 9-2','#ffffff80',1.4)
}
function nucleoArt(wide){
 const w=wide?468:311,h=wide?332:114,y=h/2,x=wide?114:109
 const blue='#16395b'
 let art=rect(5,3,w,h,'#8e9ba8',7)+rect(5,0,w,h,'#f1f3f1',7,'stroke="#b8c2c6"')
 art+=socket(-2,y-17,41,34)+chip(54,y-17,35,34,8)+path('M'+x+' 7V'+(h-14),'#4a5054',3,'stroke-dasharray="20 8"')+smd(53,y-32,5)+txt(71,y+30,'ST-LINK',8,blue)
 if(!wide)return art+pushKey(135,y,8,'#353a3d')+chip(169,40,33,33,7)+smd(214,49,4)+txt(275,52,'NUCLEO',9,blue)+txt(275,66,'L031K6',9,blue)
 for(const yy of [15,301])art+=rect(125,yy-5,338,28,'#23292b',2)+seq(38,i=>rect(130+Math.floor(i/2)*17.7,yy+i%2*13,7,7,'url(#brass)',1)+rect(132+Math.floor(i/2)*17.7,yy+2+i%2*13,3,3,'#201e1c'))
 for(const yy of [30,271])art+=mount(30,yy)+smd(54,yy-3,5)+chip(52,yy+14,21,19,4)
 for(const yy of [104,229])art+=mount(445,yy)+smd(291,yy,9)
 art+=pushKey(148,119,13,'#24272a')+pushKey(148,212,13,'#237aef')+txt(148,146,'RESET',8,blue)+txt(148,240,'USER',8,blue)
 art+=chip(247,133,66,66,14)+txt(280,162,'STM32',12)+txt(280,178,'C031C6',10)+smd(202,132,4)+smd(202,188,4)+rect(206,153,24,12,satin,5)
 art+=dot(390,161,29,'#056b99')+txt(390,165,'STM32',13)+txt(389,208,'NUCLEO-C031C6',10,blue)+txt(189,168,'LD4',7,blue)+rect(185,147,8,12,'#50bd69',1)
 return art
}
function nanoArt(){
 let art=rect(6,2,303,112,'#10284b',6)+rect(6,0,303,111,'#185ca2',6)+traces(106,25,11,18)
 for(const x of [16,298])for(const y of [12,99])art+=dot(x,y,6,alu)+dot(x,y,4,'#12212a')
 return art+socket(-2,35,51,43)+smd(56,44,4)+smd(56,61,4)+pushKey(109,55,9,'#b93c28')+chip(141,35,43,43,9)+txt(162,60,'328P',10)+rect(196,41,23,10,alu,4)+txt(216,72,'NANO',13)
}
function picoArt(t){
 const wifi=t.endsWith('w'),second=t.includes('2'),green=second?'#106544':'#15805a'
 let art=rect(6,2,396,112,'#143843',7)+rect(6,0,396,111,green,7)+traces(71,29,19,19)
 for(const x of [16,390])for(const y of [14,99])art+=dot(x,y,7,alu)+dot(x,y,5,'#182c24')
 art+=socket(-1,37,43,38)+pushKey(78,55,8,'#f6eddc')+txt(78,78,'BOOTSEL',7)+smd(104,40,5)+smd(113,64,4)+chip(157,34,second?50:44,44,9)+txt(180,59,second?'RP2350':'RP2040',9)
 art+=txt(251,55,'Raspberry Pi',10)+txt(251,68,catalog[t].name,10)+rect(50,27,9,6,'#c7e594',1)
 if(wifi)return art+rect(295,30,67,52,alu,2)+txt(329,59,'WIRELESS',8,ink)+path('M377 31v17h12v10h-12v21','#c8bc83',3)
 return art+chip(309,41,27,27,5)+smd(348,48,3)+seq(3,i=>dot(390,38+i*18,5,alu)+dot(390,38+i*18,3,'#16382f'))
}
