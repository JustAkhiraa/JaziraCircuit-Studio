// Écrans sur leur bus : ce que les bibliothèques envoient vraiment, et ce que l'écran en comprend.
// 1. Une police de 5 × 7 points, dessinée pour le studio, au pas de la bibliothèque graphique d'Arduino (6 × 8).
// 2. Le contrôleur SSD1306 et l'afficheur HD44780 sur PCF8574, lus octet par octet (Wire.write, machine.I2C).
// 3. Les trames de display.display(), lcd.print(), TM1637 et rubans WS2812, dessinées dans l'analyseur.

// Sept lignes par signe, de l'espace (32) au tilde (126). Un chiffre de 0 à v donne les cinq points d'une ligne.
const glyphs5='0000000'+'4444404'+'aaa0000'+'aavavaa'+'4fke5u4'+'op248j3'+'cik8lid'+'4480000'+'2488842'+'8422248'+'04lel40'+'044v440'+'0000c48'+'000v000'+'00000cc'+'01248g0'+
 'ehjlphe'+'4c4444e'+'eh1248v'+'v2421he'+'26aiv22'+'vgu11he'+'68guhhe'+'v124888'+'ehhehhe'+'ehhf12c'+'0cc0cc0'+'0cc0c48'+'248g842'+'00v0v00'+'8421248'+'eh12404'+
 'ehnlnge'+'ehhvhhh'+'uhhuhhu'+'ehggghe'+'sihhhis'+'vgguggv'+'vgguggg'+'ehgnhhf'+'hhhvhhh'+'e44444e'+'72222ic'+'hikokih'+'ggggggv'+'hrllhhh'+'hhpljhh'+'ehhhhhe'+
 'uhhuggg'+'ehhhlid'+'uhhukih'+'fgge11u'+'v444444'+'hhhhhhe'+'hhhhha4'+'hhhllla'+'hha4ahh'+'hhha444'+'v1248gv'+'e88888e'+'0g84210'+'e22222e'+'4ah0000'+'000000v'+
 '8420000'+'00e1fhf'+'ggmphhu'+'00egghe'+'11djhhf'+'00ehvge'+'698s888'+'0fhhf1e'+'ggmphhh'+'40c444e'+'20622ic'+'ggikoki'+'c44444e'+'00qllhh'+'00mphhh'+'00ehhhe'+
 '00uhugg'+'00djf11'+'00mpggg'+'00ege1u'+'88s8896'+'00hhhjd'+'00hhha4'+'00hhlla'+'00ha4ah'+'00hhf1e'+'00v248v'+'2448442'+'4444444'+'8442448'+'008l200'
// Le degré (247 ou 248 selon les réglages) existe dans la police d'origine. Les autres octets montrent une case vide.
const glyph5=code=>code===247||code===248?[12,18,18,12,0,0,0]:code<32||code>126?[31,17,17,17,17,17,31]:[...glyphs5.slice((code-32)*7,(code-32)*7+7)].map(c=>parseInt(c,32))
// Un texte du croquis devient des octets : « é » en fait deux, comme sur la carte. (char)247 reste seul.
const glyphBytes=s=>[...s].flatMap(c=>c==='÷'||c==='ø'?[c.charCodeAt(0)]:utf8(c))
function drawGlyph(set,x,y,code,color,back,size){
 const rows=glyph5(code)
 for(let r=0;r<8;r++)for(let c=0;c<6;c++){
  const on=r<7&&c<5&&rows[r]>>(4-c)&1
  if(!on&&back==null)continue
  for(let i=0;i<size;i++)for(let j=0;j<size;j++)set(x+c*size+i,y+r*size+j,on?color:back)
 }
}

// Les bibliothèques d'écran appellent Wire.begin() elles-mêmes, sur les broches par défaut de la carte.
const ownWire=m=>m.wire??=typeof wirePins==='undefined'?null:wirePins[m.model]||null

// ── Contrôleur SSD1306 ─────────────────────────────────────────────────
const oledArgs={0x20:1,0x21:2,0x22:2,0x26:6,0x27:6,0x29:5,0x2A:5,0x81:1,0x8D:1,0xA3:2,0xA8:1,0xD3:1,0xD5:1,0xD9:1,0xDA:1,0xDB:1}
function oledChip(m,id){
 m.oledChips??=new Map()
 if(!m.oledChips.has(id))m.oledChips.set(id,{ram:new Uint8Array(1024),mode:2,col:0,page:0,c0:0,c1:127,p0:0,p1:7,remap:false,flip:false,invert:false,on:false,pump:false,full:false,cmd:[]})
 return m.oledChips.get(id)
}
function oledCommand(s,byte){
 const q=s.cmd;q.push(byte)
 const op=q[0];if(q.length<=(oledArgs[op]||0))return
 s.cmd=[]
 if(op===0x20)s.mode=q[1]&3
 else if(op===0x21){s.c0=s.col=q[1]&127;s.c1=q[2]&127}
 else if(op===0x22){s.p0=s.page=q[1]&7;s.p1=q[2]&7}
 else if(op===0x8D)s.pump=!!(q[1]&4)
 else if(op<0x10)s.col=s.col&0xF0|op
 else if(op<0x20)s.col=s.col&15|(op&7)<<4
 else if(op===0xA0||op===0xA1)s.remap=op===0xA1
 else if(op===0xC0||op===0xC8)s.flip=op===0xC8
 else if(op===0xA4||op===0xA5)s.full=op===0xA5
 else if(op===0xA6||op===0xA7)s.invert=op===0xA7
 else if(op===0xAE||op===0xAF)s.on=op===0xAF
 else if(op>=0xB0&&op<0xB8)s.page=op&7
}
function oledData(s,byte){
 s.ram[s.page*128+s.col]=byte
 if(s.mode===2){s.col=s.col+1&127;return}
 if(s.mode===1){if(s.page===s.p1){s.page=s.p0;s.col=s.col===s.c1?s.c0:s.col+1&127}else s.page=s.page+1&7;return}
 if(s.col===s.c1){s.col=s.c0;s.page=s.page===s.p1?s.p0:s.page+1&7}else s.col=s.col+1&127
}
// Une écriture I²C : l'octet de contrôle dit si la suite est faite de commandes ou de points.
function oledReceive(m,p,bytes){
 const s=oledChip(m,p.id)
 for(let i=0;i<bytes.length;){
  const c=bytes[i++],data=!!(c&0x40)
  if(c&0x80){if(i<bytes.length)(data?oledData:oledCommand)(s,bytes[i++])}
  else{while(i<bytes.length)(data?oledData:oledCommand)(s,bytes[i++])}
 }
 oledPicture(m,s)
}
function oledPicture(m,s){
 const out=m.pixels=new Uint8Array(8192),lit=s.on&&s.pump
 if(lit)for(let y=0;y<64;y++)for(let x=0;x<128;x++){
  const col=s.remap?x:127-x,row=s.flip?y:63-y,bit=s.full?1:s.ram[(row>>3)*128+col]>>(row&7)&1
  out[y*128+x]=s.invert?1-bit:bit
 }
 m.screen='';m.screenInk=true;m.version=(m.version||0)+1
}
// La bibliothèque Arduino, réglage par réglage, puis l'image entière à 400 kHz.
const oledStart=(h,external)=>[[0xAE,0xD5,0x80,0xA8],[h-1],[0xD3,0,0x40,0x8D],[external?0x10:0x14],[0x20,0,0xA1,0xC8],[0xDA],[h===64?0x12:2],[0x81],[h===64?external?0x9F:0xCF:0x8F],[0xD9],[external?0x22:0xF1],[0xDB,0x40,0xA4,0xA6,0x2E,0xAF]]
function oledBus(m,o,what){
 if(!m.sendFrame||!ownWire(m))return
 const p=parts.find(p=>p.id===o.part);if(!p)return
 const send=bytes=>m.sendFrame({address:p.address??60,read:false,bytes,found:true,hz:400000})
 if(what==='begin'){for(const c of oledStart(o.h,o.external))send([0,...c]);return}
 if(what==='invert'){send([0,o.invert?0xA7:0xA6]);return}
 send([0,0x22,0,0xFF,0x21,0]);send([0,o.w-1])
 const size=['uno','nano','mega','tiny','latte','delta'].includes(m.model)?32:128,ram=new Uint8Array(o.w*o.h/8)
 for(let y=0;y<o.h;y++)for(let x=0;x<o.w;x++)if(o.buf[y*o.w+x])ram[(y>>3)*o.w+x]|=1<<(y&7)
 for(let i=0;i<ram.length;i+=size-1)send([0x40,...ram.subarray(i,i+size-1)])
}

// ── Afficheur HD44780 derrière un PCF8574 ──────────────────────────────
// P0 RS, P1 R/W, P2 E, P3 rétroéclairage, P4 à P7 les données. Un demi-octet se lit quand E retombe.
function lcdChip(m,p){
 m.lcdChips??=new Map()
 if(!m.lcdChips.has(p.id))m.lcdChips.set(p.id,{e:0,half:null,four:false,at:0,cg:false,step:1,on:false,light:true,ram:new Uint8Array(128).fill(32)})
 return m.lcdChips.get(p.id)
}
const lcdRows=p=>p.type==='lcd20'?[0,0x40,0x14,0x54]:[0,0x40]
function lcdReceive(m,p,bytes){
 const s=lcdChip(m,p),wide=p.type==='lcd20'?20:16;let changed=false
 for(const b of bytes){
  s.light=!!(b&8)
  const e=b&4
  if(s.e&&!e&&!(b&2)){
   const nib=b>>4,rs=b&1
   if(!s.four){if(!rs&&nib===2)s.four=true;s.half=null}
   else if(s.half==null)s.half=nib
   else{lcdByte(s,s.half<<4|nib,rs);s.half=null;changed=true}
  }
  s.e=e
 }
 if(!changed)return
 m.screens??=new Map()
 m.screens.set(p.id,lcdRows(p).map(at=>s.on?[...s.ram.subarray(at,at+wide)].map(c=>c===223?'°':c<8?'▮':c<32||c>126?'▯':String.fromCharCode(c)).join('').trimEnd():''))
 m.version=(m.version||0)+1
}
function lcdByte(s,v,rs){
 if(rs){if(!s.cg)s.ram[s.at]=v;s.at=s.at+s.step&127;return}
 if(v&0x80){s.at=v&127;s.cg=false}
 else if(v&0x40)s.cg=true
 else if(v&0x20){}
 else if(v&0x10){if(!(v&8))s.at=s.at+(v&4?1:-1)&127}
 else if(v&8)s.on=!!(v&4)
 else if(v&4)s.step=v&2?1:-1
 else if(v&2){s.at=0;s.cg=false}
 else if(v&1){s.ram.fill(32);s.at=0;s.cg=false;s.step=1}
}
const lcdNibbles=(v,rs)=>[v&0xF0,v<<4&0xF0].flatMap(n=>[n|rs|8,n|rs|12,n|rs|8])
// lcd.print() et les autres : les mêmes octets que LiquidCrystal_I2C, un par transmission.
function lcdBus(m,p,op,x,y){
 const offsets=p.type.startsWith('lcd20')||p.type==='lcdWide'?[0,0x40,0x14,0x54]:[0,0x40],cmd=v=>[[v,0]]
 const list=op==='print'?utf8(String(x)).map(c=>[c,1]):op==='clear'?cmd(1):op==='setCursor'?cmd(0x80|(+x||0)+(offsets[+y||0]||0)):op==='init'||op==='begin'?[[0x28,0],[0x0C,0],[1,0],[6,0],[2,0]]:[]
 if(!list.length)return
 if(['lcd','lcd20'].includes(p.type)){
  if(!m.sendFrame)return
  ownWire(m)
  const send=b=>m.sendFrame({address:p.address??39,read:false,bytes:[b],found:true})
  if(op==='init'||op==='begin'){send(8);for(const n of [0x30,0x30,0x30,0x20])for(const b of [n|8,n|12,n|8])send(b)}
  for(const [v,rs] of list)for(const b of lcdNibbles(v,rs))send(b)
 }else if(m.port.trace&&['lcdParallel','lcdWide'].includes(p.type)){
  const keys=requiredBus[p.type].split(' ').map(k=>signalPin(p,k,m.port));if(keys.includes(undefined))return
  const tr=m.port.trace;let t=Math.max(m.now,m.wake,tr.busy)
  if(t-m.now>250){tr.lost++;return}
  const set=(i,v)=>traceSet(tr,keys[i],t,v,'lcd')
  for(const [v,rs] of list)for(const n of [v>>4,v&15]){set(0,rs);for(let k=0;k<4;k++)set(2+k,n>>k&1);t+=.001;set(1,1);t+=.001;set(1,0);t+=.1}
  tr.busy=t;m.slow?.(t-Math.max(m.now,m.wake))
 }
}
// ── TM1637 : deux fils, bit de poids faible en premier, sans adresse ───
const segments7=[63,6,91,79,102,109,125,7,127,111]
function tmBus(m,p,text){
 const tr=m.port.trace;if(!tr)return
 const [clk,dio]=['CLK','DIO'].map(k=>signalPin(p,k,m.port));if(clk==null||dio==null)return
 let t=Math.max(m.now,m.wake,tr.busy);const from=t,h=.1
 if(t-m.now>250){tr.lost++;return}
 const set=(k,v)=>traceSet(tr,k,t,v,'tm1637')
 set(clk,1);set(dio,1)
 const send=bytes=>{
  t+=h;set(dio,0);t+=h
  for(const b of bytes){for(let k=0;k<8;k++){set(clk,0);t+=h/2;set(dio,b>>k&1);t+=h/2;set(clk,1);t+=h}set(clk,0);set(dio,0);t+=h;set(clk,1);t+=h;set(clk,0);t+=h/2}
  set(dio,0);t+=h;set(clk,1);t+=h;set(dio,1);t+=h
 }
 const digits=[...text.padEnd(4)].slice(0,4).map(c=>c==='-'?64:segments7[c]??0)
 send([0x40]);send([0xC0,...digits]);send([0x88|Math.max(0,Math.round((m.brightness?.get(p.id)??1)*8)-1)])
 tr.busy=t;m.slow?.(t-from)
}
// ── Rubans WS2812 : 1,25 µs par bit, vert puis rouge puis bleu ─────────
function pixelBus8(m,pin,list,light=1){
 const time=list.length*24*.00125+.3
 m.slow?.(time)
 const tr=m.port.trace;if(!tr)return
 // Un ruban long et rapide remplirait la mémoire du relevé : 200 000 fronts par seconde au plus.
 const edges=list.length*48;let t=Math.max(m.now,m.wake,tr.busy&&tr.busy<m.now+1?tr.busy:0)
 tr.budget=Math.min(20000,(tr.budget??20000)+(t-(tr.budgetAt??t))*200);tr.budgetAt=t
 if(edges>tr.budget){tr.lost++;return}
 tr.budget-=edges
 for(const c of list)for(const v of [c[1],c[0],c[2]]){
  const b=Math.max(0,Math.min(255,Math.round((Number(v)||0)*light)))
  for(let k=7;k>=0;k--){traceSet(tr,pin,t,1,'ws2812');traceSet(tr,pin,t+(b>>k&1?.0008:.0004),0,'ws2812');t+=.00125}
 }
}
