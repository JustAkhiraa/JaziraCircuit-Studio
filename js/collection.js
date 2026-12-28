// Illustrations de face. Les connecteurs auxiliaires décoratifs n'ont pas de point actif.
const formFactors={banana0:[387,179],berry:[441,286],bone:[467,290],green:[467,290],orange5:[426,299],latte:[410,320],delta:[493,317],p4:[474,278]}
for(const [id,[w,h]] of Object.entries(formFactors))catalog[id].box='-9 -6 '+(w+26)+' '+(h+20)
function packageIC(x,y,w,h,top,sub=''){
 return group(x,y,rect(0,3,w,h,'#101418',3)+rect(0,0,w,h,'#292c30',3,'stroke="#141719"')+dot(5,5,1.7,'#aaa9a1')+txt(w/2,h/2+(sub?-1:4),top,Math.min(w/(top.length*.62),13),'#c3c4c0','font-weight="600"')+(sub?txt(w/2,h/2+12,sub,9,'#a9acae'):''))
}
function caseArt(t){
 if(t.startsWith('x')&&['xC3','xC6','x3'].includes(t)){
  const c6=t==='xC6',s3=t==='x3'
  return rect(5,3,179,112,ink,9)+rect(5,0,179,112,c6?'#1e2f38':s3?'#122331':'#153451',8)+socket(-3,34,54,46)+smd(57,36,3)+smd(57,65,3)+rect(84,33,66,47,alu,3)+txt(117,51,'XIAO',11,ink,'font-weight="700"')+txt(117,67,'ESP32-'+(s3?'S3':t.slice(1)),10,ink)+dot(165,57,9,'url(#brass)')+dot(165,57,5,ink)+dot(165,57,2,alu)+seq(2,i=>rect(156,30+i*42,17,13,alu,1)+dot(164,36+i*42,5,ink))+(c6?rect(177,38,5,38,'#dcd5c1',1):'')
 }
 if(t==='tiny')return seq(4,i=>rect(29+i*18,16,10,82,satin,2))+rect(17,29,89,55,ink,5)+rect(20,30,83,49,'url(#case)',5)+dot(26,73,3,'#828484')+txt(61,56,'ATtiny85',13)+txt(61,70,'DIP-8',8,'#bbb')
 if(!formFactors[t])return
 const [w,h]=formFactors[t],bone=t==='bone'||t==='green',zero=t==='banana0',latte=t==='latte'||t==='delta',delta=t==='delta'
 const color=({bone:'#27292b',green:'#128066',orange5:'#174b8e',banana0:'#155780',berry:'#164d89',p4:'#26282f',latte:'#191e26',delta:'#272a31'})[t]
 let a=rect(1,4,w,h,'#142234',bone?24:12)+rect(1,0,w,h,color,bone?24:12)
 for(let i=0;i<5;i++)a+=traces(36+i*(w-108)/5,35+(i%2)*30,9,21)
 const holes=(x,y)=>dot(x,y,11,'url(#brass)')+dot(x,y,8,'#e9edf3')
 const btn=(x,y)=>rect(x,y,23,17,alu,2)+dot(x+11,y+8.5,6,ink)
 const usb=(x,y)=>socket(x,y,44,32)
 const label=(x,y,s)=>txt(x,y,s,12,'white','font-weight="bold"')
 if(bone){
  const green=t==='green'
  a+=rect(40,245,391,37,ink,3)+seq(46,i=>rect(43+Math.floor(i/2)*17,248+i%2*17,13,13,'#494949',1)+rect(46+Math.floor(i/2)*17,251+i%2*17,7,7,'#101214'))
  a+=txt(52,239,'P9',10)+txt(431,26,'P8',10)+socket(-4,100,104,89)+usb(422,120)+packageIC(195,83,93,90,'AM335x','SITARA')+packageIC(304,85,40,86,'DDR')+packageIC(118,104,57,64,'eMMC')+smd(186,187,13)+smd(117,83,8)
  a+=seq(4,i=>rect(380+i*12,68,6,11,'#57b5ef',1))+btn(38,63)+btn(382,211)+chip(344,182,32,28,5)+label(215,228,green?'BeagleBone Green':'BeagleBone Black')
  a+=green?seq(2,i=>rect(410,93+77*i,54,23,'#eee9d9',2)+seq(4,j=>rect(416+j*11,97+i*77,5,13,'url(#brass)'))):rect(-3,196,63,38,ink,4)+rect(0,198,12,34,'#3f444c')+socket(398,164,77,37)
  return a+holes(16,54)+holes(450,56)+holes(16,236)+holes(450,234)
 }
 if(zero)return a+holes(15,17)+holes(15,161)+holes(373,17)+holes(373,161)+packageIC(141,61,65,56,'Allwinner','H2+')+packageIC(219,61,39,55,'DDR')+rect(32,58,56,52,alu,4)+txt(60,88,'WiFi',10,ink)+smd(99,67,4)+chip(286,62,32,32,6)+smd(274,106,7)+socket(64,140,64,43)+usb(195,150)+usb(271,150)+flex(350,52,24)+btn(143,149)+label(265,136,'BPI-M2 ZERO')
 if(latte){
  a+=packageIC(139,101,118,99,'Intel',delta?'N5105':'Atom')+seq(2,i=>packageIC(273,98+i*54,64,42,'RAM'))+chip(65,84,38,42,8)+smd(48,142,8)+smd(124,67,14)+flex(95,177,26)+flex(119,185,24)+socket(0,192,50,45)+socket(w-81,47,90,77)+socket(w-70,136,78,56,'#1685ed')+socket(w-70,209,78,56,'#1685ed')+usb(37,h-30)+socket(161,h-40,94,45)+btn(29,55)+chip(295,216,34,37,8)
  if(delta)a+=usb(290,h-32)+packageIC(349,148,42,46,'eMMC')+socket(356,270,77,37)
  else a+=rect(280,9,96,55,alu,2)+txt(328,41,'Wi-Fi',12,ink)
  return a+label(214,242,catalog[t].name)+holes(w-20,20)+holes(w-20,h-17)+holes(20,h-17)
 }
 if(t==='p4')return a+holes(15,16)+holes(454,16)+holes(454,257)+holes(15,257)+socket(382,61,99,93)+usb(435,171)+usb(0,118)+usb(0,180)+packageIC(160,84,84,81,'ESP32-P4','Espressif')+smd(154,179,13)+rect(275,67,65,76,alu,4)+txt(307,104,'ESP32',11,ink)+txt(307,119,'C6',10,ink)+flex(125,69,32)+flex(350,151,27)+btn(64,76)+btn(64,106)+chip(72,159,35,34,7)+rect(48,235,43,43,ink,4)+label(234,236,'P4  ·  FUNCTION EV BOARD')+smd(275,156,7)
 const orange=t==='orange5'
 a+=holes(15,14)+holes(w-19,15)+holes(w-19,h-19)+holes(18,h-18)+socket(w-83,47,91,78)+socket(w-71,134,79,51,'#167fce')+socket(w-71,196,79,51)+usb(47,h-32)+socket(138,h-45,91,49)+flex(318,140,30)
 a+=packageIC(129,91,100,92,orange?'Rockchip':'Allwinner',orange?'RK3588S':'V40')+packageIC(244,80,40,83,'DDR')+chip(53,99,45,47,10)+smd(100,67,14)+smd(130,192,12)+smd(250,173,7)+btn(15,184)+label(178,228,orange?'Orange Pi 5':'BPI-M2 BERRY')
 return a+(orange?usb(260,h-33)+flex(15,73,27)+flex(48,166,19)+usb(271,33):rect(5,54,62,31,ink)+rect(252,211,37,76,ink,3)+can(76,179,15)+txt(270,202,'SATA',9))
}

function faceKit(t,w,c,body,face){
 const shade=({ntc:'#17678f',remote:ink,imu:'#0c437b',rtc:'#143f79',baro:'#583784',load5:'#13834a',load50:'#116842',sd:'#14519c',ir:'#282b32',driver:'#944034',tft:'#a5262d',touch:'#a5262d',grove:'#08766e',lcdWide:'#176747',lcdParallel:'#176747',lcd20:'#176747',nokia:'#bf2726',gas:'#224ea1',motion:'#0c6a48',dualRelay:'#185a8b',twoAxis:'#373c43',probe8:'#4b359d',meter:'#12293c',gridLed:'#1c2028',maxLed:'#15354b',tm:'#1861a4',tmDP:'#1861a4',paper:'#285596'})[t]
 const pcb=(col)=>rect(0,2,w,96,'#122634',6)+rect(0,0,w,96,col,6)+seq(4,i=>dot(i%2?w-9:9,i<2?9:87,4,'url(#brass)')+dot(i%2?w-9:9,i<2?9:87,2.4,'#233342'))
 const lamp=dot(w-19,13,3,'#9b9ba2','class="v4light"')
 if(shade)body=pcb(shade)
 if(['imu','baro','rtc','ntc','load5','load50','ir','driver','dualRelay','sd'].includes(t))body+=smd(15,55,4)+smd(w-51,57,4)+lamp
 if(t==='ntc')face=chip(52,26,30,22,4)+smd(51,53,4)+path('M25 29v34m10-34v34','#adb9c4',3)+dot(30,27,13,'url(#black)')+txt(61,15,'NTC',9)
 if(t==='ds'){
  body=seq(3,i=>rect(c-25+i*22,52,6,47,alu,1))+rect(c-36,4,72,65,'url(#case)',12)+rect(c-35,25,70,44,'#212329',3)+txt(c,39,'DS18B20',11)+txt(c,54,'1-WIRE',8,'#bbb')
  face=rect(c-25,72,50,16,ink,3)
 }
 if(t==='ir')face=rect(38,7,43,62,satin,4)+rect(44,8,31,56,ink,5)+dot(c,32,14,'url(#black)')+dot(c-5,25,3,'#fff5')+txt(c,58,'IR',8)
 if(t==='remote'){
  body=rect(24,0,70,98,'url(#case)',10)+rect(29,3,60,89,'#dddfe3',7)
  face=seq(12,i=>group(42+i%3*17,13+Math.floor(i/3)*16,dot(0,0,7,i===0?'#d3352c':i===10?'#077fb5':ink)+txt(0,3,'⏻−+123456789'[i],8),'data-ir="'+(i<3?10+i:i-2)+'" style="cursor:pointer"'))+rect(37,71,44,17,ink,3)
 }
 if(t==='imu')face=packageIC(c-22,17,44,46,'MPU','6050')+path('M28 42V20m-5 5 5-5 5 5m-5 17h21m-5-5 5 5-5 5','#fff',1.6)+txt(17,25,'Y',8)+txt(56,44,'X',8)+smd(c+38,25,5)+txt(c,74,'GY-521',9)
 if(t==='baro')face=rect(16,25,20,19,alu)+rect(26,21,26,27,ink)+rect(61,16,45,36,alu,3)+dot(96,24,3,ink)+txt(84,39,'BMP180',9,ink)
 if(t==='rtc')face=dot(41,36,32,'#25272b')+dot(41,36,28,alu)+txt(41,30,'+',15,ink)+txt(41,43,'CR2032',9,ink)+rect(15,51,52,5,satin)+chip(80,21,28,25,4)
 if(t==='load5'||t==='load50')face=chip(22,16,31,29,6)+txt(37,33,'HX711',8)+rect(59,19,50,23,alu,3)+seq(2,i=>dot(68+31*i,30,5,'#2c393f'))+txt(83,33,t==='load5'?'5 kg':'50 kg',8,ink)+smd(52,54,2)
 if(t==='driver')face=dot(37,37,18,alu)+path('M30 37h14m-7-7v14','#616367',3)+chip(75,15,37,40,8)+smd(128,18,5)+smd(127,34,4)+txt(93,39,'4988',9)
 if(t==='sd')face=rect(32,13,68,54,ink,3)+rect(36,9,65,56,alu,3)+rect(41,13,55,8,ink)+rect(55,23,28,14,'#5d6164',2)+txt(68,53,'microSD',10,ink)
 if(t==='dualRelay')face=rect(26,7,w-52,57,'#20252b',5)+txt(c,29,'DPDT',15)+txt(c,47,'DC 5V',10,'#ddd')
 if(t==='motion')face=dot(c,38,34,'url(#shield)')+dot(c,38,30,'url(#plastic)')+seq(3,j=>seq(6*(j+1),i=>dot(c+(7+9*j)*Math.cos(i*Math.PI/(3*j+3)),38+(7+9*j)*Math.sin(i*Math.PI/(3*j+3)),3.9,'#e4e6ed','stroke="#fff"')))+smd(9,39,2)
 if(t==='gas')face=dot(c,38,34,alu)+dot(c,38,28,'#24262b')+seq(121,i=>{const x=i%11*5-25,y=Math.floor(i/11)*5-25;return x*x+y*y<700?dot(c+x,38+y,1.35,'#c7ccd1'):''})+rect(7,31,14,24,'#3392e6',2)+dot(14,39,5,'url(#brass)')
 if(['shiftOut','shiftIn','nlsf','customChip'].includes(t)){
  body=seq(Math.floor((w-12)/22),i=>rect(13+i*22,0,8,96,satin,2))+rect(2,7,w-4,83,'url(#case)',6)+rect(8,12,w-16,71,'#24262b',4)+dot(16,74,4,'#aaa')
  face=txt(c,46,t==='customChip'?'IC':catalog[t].name,17,'#d1d1cb')+txt(c,64,t==='shiftIn'?'PISO':t==='customChip'?'P1':'SIPO',9,'#98989b')
 }
 if(t==='twoAxis'){
  body=rect(c-44,0,88,96,'#2b2c31',29)+dot(c,39,39,'#43444b')+seq(10,i=>path('M'+c+' 36v-31','#87888b',4,'transform="rotate('+(i*36)+' '+c+' 39)"'))+dot(c,39,17,ink)+dot(c,39,11,alu)+rect(c-34,74,68,20,ink,3)
  face=seq(2,i=>group(c,39,group(0,0,path('M0 0V-'+(i?28:34),i?'#ddd':'#fac441',i?4:5),'class="rotor"')))+dot(c,39,5,'url(#brass)')
 }
 if(t==='mux16')face=chip(c-47,20,94,42,16)+txt(c,46,'CD74HC4067',11)+smd(56,39,7)+smd(w-110,39,7)
 if(t==='bar'){
  body=rect(4,4,w-8,89,'url(#plastic)',6,'stroke="#848893"')
  face=seq(10,i=>rect(10+i*22,14,14,50,i<6?'#1f5738':i<8?'#d5a750':'#a63842',2)+rect(12+i*22,16,10,46,'#394859',1,'class="v4pixel"'))+rect(c-49,70,98,19,ink,3)
 }
 if(t==='ring'||t==='strip'||t==='pixel'||t==='meter'){
  const ring=t==='ring',one=t==='pixel'
  if(ring)body=dot(c,40,32,'none','stroke="#24272e" stroke-width="16"')+rect(c-39,72,78,24,ink,4)
  if(one)body=dot(c,46,49,'#21262a')+seq(4,i=>dot(26+i*22,70,4,'url(#brass)'))
  if(t==='strip')body=rect(3,0,w-6,97,ink,6)+rect(2,17,w-4,44,'#e9e9e9',2)+seq(6,i=>rect(4+(i%3)*49,19+Math.floor(i/3)*35,11,5,'#c68f50',2))
  const n=ring?16:one?1:8
  face='<g class="pixelFaces7">'+stripFaces(t,w,n)+'</g>'
 }
 if(t==='meter'){
  body=rect(1,1,w-2,94,'#171921',5)
  face=rect(6,7,w-12,63,ink,2,'stroke="#777"')+txt(c,32,'0 Hz',13,'#ccc','class="rate6"')+txt(c,55,'0,00 W',14,'#ddd','class="watts6"')
 }
 if(t==='toggle'||t==='slider')body=rect(0,4,w,92,'url(#case)',7)+rect(3,4,w-6,66,alu,6)+seq(11,i=>rect(15+i*8.6,10,1.5,i%5?5:10,ink))
 if(t==='dip')body=rect(2,0,w-4,96,'#8e202d',4)+txt(20,11,'ON',8)
 if(t==='wifi')body=pcb('#553992')+path('M48 9q11-10 22 0','#fff',2)
 if(['paper','nokia','touch','grove','tft'].includes(t)){
  const bg=t==='paper'?'#f7f6ec':t==='nokia'?'#a1bb94':'#101520',fg=t==='paper'||t==='nokia'?ink:t.startsWith('tm')?'#ff3e42':'#a3edf9'
  face=rect(7,6,w-14,64,ink,4)+rect(11,10,w-22,56,bg,2)+path('M15 14h34L15 41Z','#fff2',1,'style="fill:#fff1"')+txt(c,37,'',11,fg,'class="v4output"')+txt(c,53,'',10,fg,'class="v4line"')
 }
 if(t==='tm'||t==='tmDP'){
  const bars=['M3 0H14','M17 3V16','M17 22V35','M3 38H14','M0 22V35','M0 3V16','M3 19H14']
  face=rect(7,6,w-14,64,ink,4)+rect(11,10,w-22,56,'#131622',2)+seq(4,i=>group(c-44+i*22+(i>=2?5:0),19,bars.map(d=>path(d,'#392831',3,'class="tmBar"')).join('')+(t==='tmDP'?dot(20,38,1.5,'#392831','class="tmDot"'):'')))+(t==='tm'?dot(c,32,1.7,'#392831','class="tmDot"')+dot(c,44,1.7,'#392831','class="tmDot"'):'')
 }
 return body+face
}
function stripFaces(t,w,n){
 const ring=t==='ring',one=t==='pixel'
 return seq(n,i=>{
  const x=ring?w/2+32*Math.sin(2*i*Math.PI/n):one?w/2:n===1?w/2:12+(w-24)/(n-1)*i
  const y=ring?40-32*Math.cos(2*i*Math.PI/n):40
  const r=one?21:Math.min(6,(ring?93:(w-20)/2)/n)
  return rect(x-r,y-r,2*r,2*r,'#edece6',1)+dot(x,y,r*.78,'#394859','class="v4pixel"')+dot(x-r*.74,y-r*.74,r*.13,'#c89d50')
 })
}
