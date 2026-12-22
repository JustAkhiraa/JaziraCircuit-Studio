// Écrans couleur ILI9341 : Adafruit_ILI9341, TFT_eSPI, images en mémoire (TFT_eSprite, GFXcanvas16) et tactile FT6206.
// Le croquis garde ses appels d'origine. Un dessin n'arrive à l'écran que si CS, D/C, MOSI et SCK sont sur les broches du programme.
const tftClasses=['Adafruit_ILI9341','TFT_eSPI','TFT_eSprite','GFXcanvas16','Adafruit_FT6206']
const tftAlias={Adafruit_GFX:'Adafruit_ILI9341',Adafruit_SPITFT:'Adafruit_ILI9341',Adafruit_FT6236:'Adafruit_FT6206'}
const tftConstants=(()=>{
 const base={BLACK:0,NAVY:0x000F,DARKGREEN:0x03E0,DARKCYAN:0x03EF,MAROON:0x7800,PURPLE:0x780F,OLIVE:0x7BE0,DARKGREY:0x7BEF,BLUE:0x001F,GREEN:0x07E0,CYAN:0x07FF,RED:0xF800,MAGENTA:0xF81F,YELLOW:0xFFE0,WHITE:0xFFFF}
 const out={ILI9341_TFTWIDTH:240,ILI9341_TFTHEIGHT:320,TFT_WIDTH:240,TFT_HEIGHT:320,ILI9341_RDMODE:10,ILI9341_RDMADCTL:11,ILI9341_RDPIXFMT:12,ILI9341_RDIMGFMT:13,ILI9341_RDSELFDIAG:15,
  TL_DATUM:0,TC_DATUM:1,TR_DATUM:2,ML_DATUM:3,CL_DATUM:3,MC_DATUM:4,CC_DATUM:4,MR_DATUM:5,CR_DATUM:5,BL_DATUM:6,BC_DATUM:7,BR_DATUM:8,L_BASELINE:9,C_BASELINE:10,R_BASELINE:11}
 for(const [k,v] of Object.entries({...base,LIGHTGREY:0xC618,ORANGE:0xFD20,GREENYELLOW:0xAFE5,PINK:0xFC18}))out['ILI9341_'+k]=v
 for(const [k,v] of Object.entries({...base,LIGHTGREY:0xD69A,ORANGE:0xFDA0,GREENYELLOW:0xB7E0,PINK:0xFE19,BROWN:0x9A60,GOLD:0xFEA0,SILVER:0xC618,SKYBLUE:0x867D,VIOLET:0x915C,TRANSPARENT:0x0120}))out['TFT_'+k]=v
 return out
})()
// Point touché, rendu par getPoint().
const tftPoint=()=>({name:'TS_Point',fields:['x','y','z'].map(name=>({name,type:{k:'int',bits:16,un:0}})),methods:new Map(),ctors:[]})
// TFT_eSPI lit ses broches dans son fichier User_Setup.h. On le cherche dans le projet, puis dans les #define du croquis.
function tftSetup(files){
 const names=Object.keys(files).filter(n=>/\.(?:ino|h|hpp|cpp)$/.test(n)),text=[...names.filter(n=>/setup/i.test(n)),...names.filter(n=>!/setup/i.test(n))].map(n=>files[n].replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'')).join('\n')
 if(!/\bTFT_eSPI\b/.test(text))return ''
 const pin=k=>text.match(new RegExp('^[ \\t]*#[ \\t]*define[ \\t]+TFT_'+k+'[ \\t]+\\(?(-?\\d+)','m'))?.[1]??'-2'
 return '\nint tftSetup_=tftPins('+['CS','DC','RST','MOSI','SCLK'].map(pin).join(',')+');'
}
// Ce que la vraie bibliothèque refuserait ou ignorerait : elle ne lit ni les #define du croquis, ni un autre nom de fichier.
function tftSetupIssue(files){
 const code=t=>String(t).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,''),all=Object.entries(files)
 if(!all.some(([n,t])=>/\.(?:ino|h|hpp|cpp)$/.test(n)&&/\bTFT_eSPI\b/.test(code(t))))return ''
 const own=all.find(([n])=>n==='tft_setup.h')||all.find(([n])=>n==='User_Setup.h')
 if(!own||!/^[ \t]*#[ \t]*define[ \t]+TFT_(?:CS|DC)\b/m.test(code(own[1])))return 'Sur une vraie carte, TFT_eSPI lit ses broches dans l’onglet User_Setup.h. Sans lui, l’écran reste noir.'
 return /^[ \t]*#[ \t]*define[ \t]+\w+_DRIVER\b/m.test(code(own[1]))?'':own[0]+' ne choisit pas l’écran : ajoute #define ILI9341_DRIVER, sinon le vrai compilateur refuse le programme.'
}
function tftType(cls,op){
 if(cls==='Adafruit_FT6206')return op==='getPoint'?{k:'obj',name:'TS_Point'}:op==='begin'?cppTypes.bool:cppTypes.int
 if(op==='getBuffer'||op==='getPointer')return {k:'ptr',of:{k:'int',bits:16,un:1}}
 return ['createSprite','created','getSwapBytes'].includes(op)?cppTypes.bool:cppTypes.int
}
function tftNew(cls,args){
 const n=args.filter(a=>typeof a==='number'),given=args.some(a=>typeof a!=='number'),s={w:240,h:320,turn:0,cx:0,cy:0,size:1,color:0xffff,back:null,wrap:true,font:1,datum:0,pad:0,swap:false,sent:0,sample:[]}
 if(cls==='Adafruit_FT6206')return {on:false}
 if(cls==='GFXcanvas16'){
  const [w=0,h=0]=n;if(w*h>400000)throw Error('GFXcanvas16 : image trop grande pour la mémoire de la carte.')
  return Object.assign(s,{w,h,buf:new Uint16Array(w*h)})
 }
 if(cls==='TFT_eSprite')return Object.assign(s,{sprite:true,w:0,h:0,buf:null,depth:16,parent:args.map(a=>a?.get&&!a.net?a.get():a).find(a=>a?.net)||null})
 if(cls==='TFT_eSPI')return Object.assign(s,{setup:true,w:n[0]||240,h:n[1]||320})
 // (CS, DC, RST), (&SPI, DC, CS, RST), ou (CS, DC, MOSI, SCK, RST, MISO) sans le bus de la carte.
 const [cs,dc,rst,own]=given?[n[1],n[0],n[2]]:n.length>3?[n[0],n[1],n[4],[n[2],n[3]]]:n
 return Object.assign(s,{cs,dc,rst:rst>=0?rst:-1,own:own||null})
}

// ── De la bibliothèque à l'écran ───────────────────────────────────────
const tftScreens=()=>parts.filter(p=>p.type==='tft'||p.type==='touch')
// Broches du programme. TFT_eSPI sans User_Setup.h prend celles du câblage, et l'écran « en grand » le signale.
function tftOpen(vm,s){
 if(!tftScreens().length)throw Error('Ajoute l’écran couleur (TFT ILI9341) au montage.')
 if(s.setup){
  const set=vm.tftPins||[],wired=tftScreens().find(p=>peripheralReady(p,vm.port)),at=k=>wired?signalPin(wired,k,vm.port):undefined
  const take=(i,k)=>set[i]>-2?set[i]:at(k)
  s.cs=take(0,'CS');s.dc=take(1,'D/C');s.rst=take(2,'RST')??-1
  const mosi=take(3,'MOSI'),sck=take(4,'SCK')
  if(mosi>=0&&sck>=0)s.own=[mosi,sck]
  s.guess=!(set[0]>-2&&set[1]>-2)
 }
 if(s.own){vm.spi=s.own.slice();vm.miso??=null}else if(!vm.spi)vm.call('SPI.begin',[])
 s.hz=['uno','nano','mega'].includes(vm.model)?8e6:s.setup?27e6:/^(?:pi|pico)/.test(vm.model||'')?24e6:40e6
 for(const pin of [s.cs,s.dc])if(pin>=0){vm.call('pinMode',[pin,1]);vm.call('digitalWrite',[pin,1])}
 if(s.rst>=0){vm.call('pinMode',[s.rst,1]);vm.call('digitalWrite',[s.rst,1])}
 s.on=true;(vm.tfts??=new Set()).add(s)
}
function tftPort(vm,s){
 if(!s.on)return null
 if(s.own&&String(vm.spi)!==String(s.own))vm.spi=s.own.slice()
 const port=spiPorts8(vm).find(p=>(p.t==='tft'||p.t==='touch')&&p.cs===s.cs&&p.dc===s.dc)
 return port&&!(port.rst!=null&&vm.port.level[port.rst]===0)?port:null
}
// Pourquoi rien n'arrive : première différence entre le programme et le câblage.
function tftWhy(vm,s,p){
 if(!s?.on)return 'Le programme n’a pas encore appelé begin() ou init().'
 if(!peripheralReady(p,vm.port))return 'Il manque l’alimentation, la masse, MOSI, SCK, CS ou D/C.'
 const at=k=>signalPin(p,k,vm.port),spi=s.own||vm.spi||[]
 for(const [k,want] of [['CS',s.cs],['D/C',s.dc],['MOSI',spi[0]],['SCK',spi[1]]])if(at(k)!==want)return k+' est relié à la broche '+at(k)+', mais le programme utilise '+(want>=0?'la broche '+want:'aucune broche')+'.'
 const rst=at('RST');return rst!=null&&vm.port.level[rst]===0?'RST est à 0 : l’écran reste en remise à zéro.':''
}
function tftNote(s,...bytes){for(const b of bytes)if(s.sample.length<64)s.sample.push(b&255)}
// Rectangle de points : une couleur, ou une fonction qui donne chaque point. Coordonnées déjà limitées à l'écran.
function tftSend(vm,s,x,y,w,h,color){
 s.sent+=11+2*w*h
 tftNote(s,42,x>>8,x,(x+w-1)>>8,x+w-1,43,y>>8,y,(y+h-1)>>8,y+h-1,44)
 const one=typeof color==='number';if(s.sample.length<64){const c=one?color:color(0);tftNote(s,c>>8,c)}
 const port=tftPort(vm,s);if(!port)return
 const f=spiRaster(vm,port.id,port.t);f.x=f.col=x;f.right=x+w-1;f.y=f.row=y;f.bottom=y+h-1;f.hi=null
 for(let i=0,n=w*h;i<n;i++)rasterPlot(f,one?color:color(i))
}
function tftCommand(vm,s,code,...data){
 s.sent+=1+data.length;tftNote(s,code,...data)
 const port=tftPort(vm,s);if(port)rasterCommand(spiRaster(vm,port.id,port.t),code,data)
}
// Fin d'un appel : le début du dessin apparaît dans l'analyseur, et la durée compte si « Temps des bus » est coché.
function tftDone(vm,s){
 if(!s.sent)return
 const io=vm.port,[mosi,sck]=s.own||vm.spi||[]
 if(io.trace&&sck!=null){if(s.cs>=0)vm.call('digitalWrite',[s.cs,0]);for(const b of s.sample)traceSPI(io.trace,vm.now,{mosi,sck,miso:null,out:b,back:0,hz:s.hz});if(s.cs>=0)vm.call('digitalWrite',[s.cs,1])}
 vm.slow?.(busTime.spi(s.sent,s.hz));s.sent=0;s.sample=[]
}

// ── Dessin, commun à l'écran et aux images en mémoire ──────────────────
const tftWide=s=>s.turn&1&&!s.sprite?[s.h,s.w]:[s.w,s.h]
function tftFill(vm,s,x,y,w,h,c){
 x=Math.trunc(x);y=Math.trunc(y);w=Math.trunc(w);h=Math.trunc(h)
 // Une taille négative dessine vers la gauche ou vers le haut.
 if(w<0){x+=w+1;w=-w}if(h<0){y+=h+1;h=-h}
 const [W,H]=tftWide(s),x1=Math.min(W,x+w),y1=Math.min(H,y+h);x=Math.max(0,x);y=Math.max(0,y);w=x1-x;h=y1-y
 if(w<=0||h<=0)return
 c&=0xffff
 if(s.sprite||s.buf){
  if(!s.buf)return
  if(s.depth===8)c=tft332(c);else if(s.depth===1)c=c?0xffff:0
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)s.buf[tftCell(s,i,j)]=c
 }else tftSend(vm,s,x,y,w,h,c)
}
const tftCell=(s,x,y)=>{if(s.turn&&!s.sprite)[x,y]=s.turn===1?[s.w-1-y,x]:s.turn===2?[s.w-1-x,s.h-1-y]:[y,s.h-1-x];return y*s.w+x}
// Une image en 8 bits garde 3 bits de rouge, 3 de vert et 2 de bleu.
const tft332=c=>{const r=c>>13,g=c>>8&7,b=c>>3&3;return (r<<2|r>>1)<<11|(g<<3|g)<<5|(b<<3|b<<1|b>>1)}
function tftImage(vm,s,x,y,w,h,at,skip){
 for(let j=0;j<h;j++){
  // Sans transparence, une ligne entière part d'un coup.
  if(!skip&&!s.sprite&&!s.buf){const [W,H]=tftWide(s),a=Math.max(0,x),b=Math.min(W,x+w);if(y+j>=0&&y+j<H&&b>a){tftSend(vm,s,a,y+j,b-a,1,i=>at(a-x+i,j)&0xffff);if(j)s.sent-=11}continue}
  for(let i=0;i<w;i++)if(!skip?.(i,j))tftFill(vm,s,x+i,y+j,1,1,at(i,j))
 }
}
function tftLine(vm,s,x0,y0,x1,y1,c){
 [x0,y0,x1,y1]=[x0,y0,x1,y1].map(Math.trunc)
 if(x0===x1)return tftFill(vm,s,x0,Math.min(y0,y1),1,Math.abs(y1-y0)+1,c)
 if(y0===y1)return tftFill(vm,s,Math.min(x0,x1),y0,Math.abs(x1-x0)+1,1,c)
 const steep=Math.abs(y1-y0)>Math.abs(x1-x0)
 if(steep)[x0,y0,x1,y1]=[y0,x0,y1,x1]
 if(x0>x1)[x0,y0,x1,y1]=[x1,y1,x0,y0]
 const dx=x1-x0,dy=Math.abs(y1-y0),up=y0<y1?1:-1
 let err=dx>>1
 for(let x=x0,y=y0;x<=x1;x++){if(steep)tftFill(vm,s,y,x,1,1,c);else tftFill(vm,s,x,y,1,1,c);err-=dy;if(err<0){y+=up;err+=dx}}
}
// Quart de cercle : appelle hit(x, y) pour chaque point du huitième, x ≤ y.
function tftOctant(r,hit){let x=0,y=r,d=1-r;while(x<=y){hit(x,y);x++;if(d<0)d+=2*x+1;else{y--;d+=2*(x-y)+1}}}
// Cercle, rectangle arrondi : quatre coins écartés de (w, h).
function tftRound(vm,s,x,y,w,h,r,c,full){
 r=Math.max(0,Math.min(Math.trunc(r),Math.floor(Math.min(w,h)/2)))
 const L=x+r,R=x+w-1-r,T=y+r,B=y+h-1-r
 if(full){
  const wide=new Map();tftOctant(r,(a,b)=>{wide.set(b,Math.max(wide.get(b)??0,a));wide.set(a,Math.max(wide.get(a)??0,b))})
  tftFill(vm,s,x,T,w,B-T+1,c)
  for(const [dy,dx] of wide)if(dy>0){tftFill(vm,s,L-dx,T-dy,R-L+2*dx+1,1,c);tftFill(vm,s,L-dx,B+dy,R-L+2*dx+1,1,c)}
  return
 }
 if(R>=L){tftFill(vm,s,L,y,R-L+1,1,c);tftFill(vm,s,L,y+h-1,R-L+1,1,c)}
 if(B>=T){tftFill(vm,s,x,T,1,B-T+1,c);tftFill(vm,s,x+w-1,T,1,B-T+1,c)}
 tftOctant(r,(a,b)=>{for(const [dx,dy] of a===b?[[a,b]]:[[a,b],[b,a]]){for(const px of [L-dx,R+dx])for(const py of [T-dy,B+dy])tftFill(vm,s,px,py,1,1,c)}})
}
function tftTriangle(vm,s,a,c){
 const [p,q,r]=[[a[0],a[1]],[a[2],a[3]],[a[4],a[5]]].map(k=>k.map(Math.trunc)).sort((u,v)=>u[1]-v[1])
 const cut=(u,v,y)=>u[1]===v[1]?u[0]:u[0]+Math.trunc((v[0]-u[0])*(y-u[1])/(v[1]-u[1]))
 for(let y=p[1];y<=r[1];y++){
  const xs=[cut(p,r,y)];if(y<=q[1])xs.push(cut(p,q,y));if(y>=q[1])xs.push(cut(q,r,y));if(y===q[1])xs.push(q[0]);if(p[1]===r[1])xs.push(p[0],r[0])
  const x=Math.min(...xs);tftFill(vm,s,x,y,Math.max(...xs)-x+1,1,c)
 }
}
// Points d'une zone choisis par une règle : arc, trait épais, ellipse.
function tftWhere(vm,s,x0,y0,x1,y1,inside,c){
 for(let y=Math.floor(y0);y<=y1;y++){let from=null;for(let x=Math.floor(x0);x<=x1+1;x++){const on=x<=x1&&inside(x,y);if(on)from??=x;else if(from!=null){tftFill(vm,s,from,y,x-from,1,c);from=null}}}
}

// ── Texte ──────────────────────────────────────────────────────────────
// Les grandes polices de TFT_eSPI sont remplacées par celle du studio, agrandie à leur hauteur.
const tftFonts={1:[6,8],2:[8,16],4:[14,26],6:[27,48],7:[32,48],8:[55,75]}
function tftCellSize(s,font=s.font){
 const f=tftFonts[font];if(!f)throw Error('La police '+font+' n’existe pas dans TFT_eSPI. Choisis 1, 2, 4, 6, 7 ou 8.')
 return [f[0]*s.size,f[1]*s.size]
}
const tftKnows=(code,font)=>font<6||/[\d:.\-apm ]/.test(String.fromCharCode(code))
const tftCodes=(text,font)=>glyphBytes(text).filter(c=>tftKnows(c,font))
function tftGlyph(vm,s,x,y,code,w,h,color=s.color,back=s.back){
 const rows=glyph5(code),[W,H]=tftWide(s);if(x>=W||y>=H||x+w<=0||y+h<=0)return
 for(let r=0;r<8;r++)for(let c=0;c<6;c++){
  const on=r<7&&c<5&&rows[r]>>(4-c)&1;if(!on&&back==null)continue
  const x0=Math.floor(c*w/6),y0=Math.floor(r*h/8);tftFill(vm,s,x+x0,y+y0,Math.floor((c+1)*w/6)-x0,Math.floor((r+1)*h/8)-y0,on?color:back)
 }
}
function tftPrint(vm,s,text){
 const [w,h]=tftCellSize(s),[W]=tftWide(s)
 for(const code of tftCodes(text,s.font).length||/[\r\n]/.test(text)?glyphBytes(text):[]){
  if(code===10){s.cx=0;s.cy+=h;continue}
  if(code===13||!tftKnows(code,s.font))continue
  if(s.wrap&&s.cx+w>W){s.cx=0;s.cy+=h}
  tftGlyph(vm,s,s.cx,s.cy,code,w,h);s.cx+=w
 }
 tftSaid(vm,s,text);return text.length
}
// Derniers textes écrits, pour lire l'écran à voix haute.
function tftSaid(vm,s,text){
 if(s.sprite||s.buf)return
 const port=tftPort(vm,s);if(!port)return
 const f=spiRaster(vm,port.id,port.t);f.said=((f.said||'')+text).replace(/\r/g,'').split('\n').slice(-9).join('\n').slice(-400)
}
function tftString(vm,s,text,x,y,font=s.font,datum=s.datum){
 const [w,h]=tftCellSize(s,font),codes=tftCodes(text,font),wide=codes.length*w,base=datum>8,col=datum%3,row=base?0:Math.floor(datum/3)
 const left=Math.trunc(x-(col===1?wide/2:col===2?wide:0)),top=Math.trunc(y-(base?h*7/8:row===1?h/2:row===2?h:0))
 // setTextPadding() efface la place d'un ancien nombre plus long.
 if(s.pad>wide&&s.back!=null)tftFill(vm,s,Math.trunc(x-(col===1?s.pad/2:col===2?s.pad:0)),top,s.pad,h,s.back)
 codes.forEach((c,i)=>tftGlyph(vm,s,left+i*w,top,c,w,h));tftSaid(vm,s,text+'\n');return wide
}
const tftList=(v,op)=>{if(v?.net)v=v.s.buf;if(Array.isArray(v)||ArrayBuffer.isView(v))return v;throw Error(op+'() attend un tableau.')}
const tftMix=(a,b,k)=>[[11,31],[5,63],[0,31]].reduce((o,[s,m])=>o|Math.round((a>>s&m)+((b>>s&m)-(a>>s&m))*k)<<s,0)
const tftSwap=c=>(c&255)<<8|c>>8&255

function* tftMethod(vm,s,op,args,o){
 const [a,b,c,d,e,f]=args,cls=o.cls,mem=s.sprite||cls==='GFXcanvas16',tft=cls==='TFT_eSPI'||s.sprite,[W,H]=tftWide(s)
 if(cls==='Adafruit_FT6206')return touchMethod(vm,s,op,args)
 const done=(v=0)=>{if(!mem)tftDone(vm,s);return v}
 // Réglages et mesures, sans rien envoyer.
 switch(op){
  case 'width':return W
  case 'height':return H
  case 'getRotation':return s.turn
  case 'getCursorX':return s.cx
  case 'getCursorY':return s.cy
  case 'setCursor':s.cx=Math.trunc(a);s.cy=Math.trunc(b);if(tft&&c!=null){tftCellSize(s,c);s.font=c}return 0
  case 'setTextSize':s.size=Math.max(1,Math.trunc(a)||1);return 0
  case 'setTextColor':s.color=a&0xffff;s.back=args.length>1&&(b&0xffff)!==s.color?b&0xffff:null;return 0
  case 'setTextWrap':s.wrap=!!a;return 0
  case 'color565':return (a&248)<<8|(b&252)<<3|(c&255)>>3
  case 'startWrite':case 'endWrite':case 'cp437':case 'setAttribute':case 'initDMA':case 'setSPISpeed':return 0
  case 'getTextBounds':{
   const [w,h]=tftCellSize(s),lines=String(netStr(a)).replace(/\r/g,'').split('\n');let wide=0,rows=0
   for(const line of lines){const n=glyphBytes(line).length,max=s.wrap?Math.max(1,Math.floor((W-b)/w)):n||1;wide=Math.max(wide,Math.min(n,max)*w);rows+=Math.max(1,Math.ceil(n/max))}
   for(const [ref,v] of [[d,b],[e,c],[f,wide],[args[6],wide?rows*h:0]])ref?.set?.(v)
   return 0
  }
  case 'setFont':case 'setFreeFont':case 'loadFont':if(!args.length||!a)return 0;throw Error('Les polices ajoutées ('+op+') ne sont pas imitées. Garde la police d’origine et change setTextSize().')
 }
 if(tft)switch(op){
  case 'setTextFont':tftCellSize(s,a);s.font=a;return 0
  case 'setTextDatum':s.datum=a|0;return 0
  case 'getTextDatum':return s.datum
  case 'setTextPadding':s.pad=Math.trunc(a);return 0
  case 'textWidth':return tftCodes(netStr(a),b??s.font).length*tftCellSize(s,b??s.font)[0]
  case 'fontHeight':return tftCellSize(s,a??s.font)[1]
  case 'setSwapBytes':s.swap=!!a;return 0
  case 'getSwapBytes':return +s.swap
  case 'alphaBlend':return tftMix(c,b,(a&255)/255)
  case 'color24to16':return (a>>8&0xF800)|(a>>5&0x07E0)|(a>>3&31)
  case 'color8to16':return tft332((a>>5&7)<<13|(a>>2&7)<<8|(a&3)<<3)
  case 'getTouch':case 'calibrateTouch':case 'setTouch':case 'getTouchRaw':throw Error(op+'() lit une dalle résistive XPT2046. L’écran tactile du studio a un FT6206 : utilise Adafruit_FT6206.')
 }
 // Images en mémoire.
 if(s.sprite)switch(op){
  case 'setColorDepth':s.depth=[1,4,8,16].includes(a)?a:16;if(s.buf)s.buf.fill(0);return 0
  case 'getColorDepth':return s.depth
  case 'createSprite':{
   const w=Math.trunc(a),h=Math.trunc(b),size=w*h*s.depth/8
   // Un ESP32 sans mémoire ajoutée n'a pas de bloc libre de plus de 110 Ko environ : createSprite() rend alors 0, comme en vrai.
   if(!(w>0&&h>0)||size>(['esp','esp38'].includes(vm.model)?110000:280000)){s.buf=null;s.w=s.h=0;s.refused=size;return 0}
   s.w=w;s.h=h;s.buf=new Uint16Array(w*h);s.cx=s.cy=0;return 1
  }
  case 'deleteSprite':s.buf=null;s.w=s.h=0;return 0
  case 'created':return +!!s.buf
  case 'getPointer':return s.buf
  case 'fillSprite':tftFill(vm,s,0,0,s.w,s.h,a);return 0
  case 'pushSprite':{
   const to=s.parent?.s;if(!to)throw Error('Cette image n’a pas d’écran : écris TFT_eSprite image = TFT_eSprite(&tft);')
   if(!s.buf)return 0
   tftImage(vm,to,Math.trunc(a),Math.trunc(b),s.w,s.h,(i,j)=>s.buf[j*s.w+i],c==null?null:(i,j)=>s.buf[j*s.w+i]===(s.depth===8?tft332(c):c&0xffff))
   if(!to.sprite)tftDone(vm,to);return 1
  }
  case 'scroll':{
   const old=s.buf?.slice(),dx=Math.trunc(a),dy=Math.trunc(b??0);if(!old)return 0
   for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++){const i=x-dx,j=y-dy;s.buf[y*s.w+x]=i>=0&&i<s.w&&j>=0&&j<s.h?old[j*s.w+i]:0}
   return 0
  }
 }
 if(cls==='GFXcanvas16'&&op==='getBuffer')return s.buf
 // Commandes de l'écran.
 if(!mem)switch(op){
  case 'begin':case 'init':
   if(op==='begin'&&!s.setup&&a>0)s.asked=a
   tftOpen(vm,s);if(s.asked)s.hz=s.asked
   yield* netSleep(vm,s.setup?295:s.rst>=0?700:450)
   for(const [k,...v] of [[1],[58,85],[54,72],[17],[41]])tftCommand(vm,s,k,...v)
   s.turn=0;return done()
  case 'setRotation':s.turn=a&3;tftCommand(vm,s,54,[72,40,136,232][s.turn]);return done()
  case 'invertDisplay':tftCommand(vm,s,a?33:32);return done()
  case 'scrollTo':tftCommand(vm,s,55,a>>8,a);return done()
  case 'setScrollMargins':tftCommand(vm,s,51,a>>8,a,(320-a-b)>>8,320-a-b,b>>8,b);return done()
  case 'writecommand':case 'writeCommand':s.raw=[a&255];tftCommand(vm,s,a&255);return done()
  case 'writedata':if(s.raw){s.raw.push(a&255);const port=tftPort(vm,s);if(port)rasterCommand(spiRaster(vm,port.id,port.t),s.raw[0],s.raw.slice(1))}return 0
  case 'sendCommand':tftCommand(vm,s,a&255,...(b?tftList(b,op).slice(0,c):[]));return done()
  case 'readcommand8':{
   // La réponse passe par MISO : sans ce fil, la carte lit 0.
   const port=tftPort(vm,s),p=port&&part(port.id);if(!p||signalPin(p,'MISO',vm.port)!==vm.miso)return 0
   return {10:0x9C,11:spiRaster(vm,port.id,port.t).mad||0,12:5}[a]??0
  }
  case 'setAddrWindow':s.window=[a,b,tft||c>0?c:1,d,0];return 0
  case 'pushColor':case 'writeColor':case 'pushBlock':case 'pushPixels':case 'writePixels':{
   const w=s.window;if(!w)throw Error('Appelle setAddrWindow() avant '+op+'().')
   const list=typeof a==='number'?null:tftList(a,op),n=list?Math.min(b??list.length,list.length):Math.max(1,b||1)
   for(let k=0;k<n&&w[4]<w[2]*w[3];k++,w[4]++)tftFill(vm,s,w[0]+w[4]%w[2],w[1]+Math.floor(w[4]/w[2]),1,1,list?(op==='pushPixels'&&!s.swap?tftSwap(list[k]):list[k]):a)
   s.sent=2*n;return done()
  }
 }
 switch(op){
  case 'print':return done(tftPrint(vm,s,String(a??'')))
  case 'write':return done(tftPrint(vm,s,typeof a==='number'?String.fromCharCode(a):String(a)))
  case 'fillScreen':if(!mem){const port=tftPort(vm,s);if(port)spiRaster(vm,port.id,port.t).said=''}tftFill(vm,s,0,0,W,H,a);if(tft)s.cx=s.cy=0;return done()
  case 'drawPixel':case 'writePixel':tftFill(vm,s,a,b,1,1,c);return done()
  case 'readPixel':case 'getPixel':{
   if(a<0||b<0||a>=W||b>=H)return 0
   if(mem)return s.buf?s.buf[tftCell(s,a,b)]:0
   const port=tftPort(vm,s);return port?rasterRead(spiRaster(vm,port.id,port.t),a,b):0
  }
  case 'drawFastHLine':case 'writeFastHLine':tftFill(vm,s,a,b,c,1,d);return done()
  case 'drawFastVLine':case 'writeFastVLine':tftFill(vm,s,a,b,1,c,d);return done()
  case 'fillRect':case 'writeFillRect':tftFill(vm,s,a,b,c,d,e);return done()
  case 'drawLine':case 'writeLine':tftLine(vm,s,a,b,c,d,e);return done()
  case 'drawRect':tftFill(vm,s,a,b,c,1,e);tftFill(vm,s,a,b+d-1,c,1,e);tftFill(vm,s,a,b,1,d,e);tftFill(vm,s,a+c-1,b,1,d,e);return done()
  case 'drawCircle':case 'drawSmoothCircle':case 'fillCircle':case 'fillSmoothCircle':{const r=Math.trunc(c);if(r>=0)tftRound(vm,s,Math.trunc(a)-r,Math.trunc(b)-r,2*r+1,2*r+1,r,d,op.startsWith('fill'));return done()}
  case 'drawRoundRect':case 'fillRoundRect':case 'fillSmoothRoundRect':tftRound(vm,s,...[a,b,c,d].map(Math.trunc),e,f,op!=='drawRoundRect');return done()
  case 'drawTriangle':tftLine(vm,s,a,b,c,d,args[6]);tftLine(vm,s,c,d,e,f,args[6]);tftLine(vm,s,e,f,a,b,args[6]);return done()
  case 'fillTriangle':tftTriangle(vm,s,args,args[6]);return done()
  case 'drawBitmap':case 'drawXBitmap':{
   const list=tftList(c,op),row=Math.floor((d+7)/8),bit=(i,j)=>op==='drawBitmap'?list[j*row+(i>>3)]>>(7-(i&7))&1:list[j*row+(i>>3)]>>(i&7)&1
   tftImage(vm,s,Math.trunc(a),Math.trunc(b),d,e,(i,j)=>bit(i,j)?f:args[6],args[6]==null?(i,j)=>!bit(i,j):null);return done()
  }
  case 'drawRGBBitmap':{
   const list=tftList(c,op),mask=typeof d==='number'?null:tftList(d,op),[w,h]=mask?[e,f]:[d,e],row=Math.floor((w+7)/8)
   tftImage(vm,s,Math.trunc(a),Math.trunc(b),w,h,(i,j)=>list[j*w+i]||0,mask?(i,j)=>!(mask[j*row+(i>>3)]>>(7-(i&7))&1):null);return done()
  }
  case 'drawChar':{
   // TFT_eSPI accepte aussi drawChar(signe, x, y, police).
   if(args.length<5){const [w,h]=tftCellSize(s,d??s.font);tftGlyph(vm,s,b,c,a&255,w,h);return done(w)}
   const k=Math.max(1,f||1);tftGlyph(vm,s,Math.trunc(a),Math.trunc(b),c&255,6*k,8*(args[6]||k),d&0xffff,d===e?null:e&0xffff);return done()
  }
 }
 if(tft)switch(op){
  case 'drawString':return done(tftString(vm,s,netStr(a),b,c,d))
  case 'drawCentreString':case 'drawCenterString':return done(tftString(vm,s,netStr(a),b,c,d,1))
  case 'drawRightString':return done(tftString(vm,s,netStr(a),b,c,d,2))
  case 'drawNumber':return done(tftString(vm,s,String(Math.trunc(a)),b,c,d))
  case 'drawFloat':return done(tftString(vm,s,Number(a).toFixed(Math.max(0,Math.min(7,b))),c,d,e))
  case 'pushImage':{const list=tftList(e,op);tftImage(vm,s,Math.trunc(a),Math.trunc(b),c,d,(i,j)=>s.swap?list[j*c+i]||0:tftSwap(list[j*c+i]||0),f==null?null:(i,j)=>list[j*c+i]===f);return done()}
  case 'fillRectVGradient':for(let j=0;j<d;j++)tftFill(vm,s,a,b+j,c,1,tftMix(e,f,d>1?j/(d-1):0));return done()
  case 'fillRectHGradient':for(let i=0;i<c;i++)tftFill(vm,s,a+i,b,1,d,tftMix(e,f,c>1?i/(c-1):0));return done()
  case 'drawEllipse':case 'fillEllipse':{
   const rx=Math.max(1,c),ry=Math.max(1,d),into=(x,y)=>((x-a)/(rx+.5))**2+((y-b)/(ry+.5))**2<=1,edge=op==='drawEllipse'
   tftWhere(vm,s,a-rx,b-ry,a+rx,b+ry,(x,y)=>into(x,y)&&!(edge&&into(x-1,y)&&into(x+1,y)&&into(x,y-1)&&into(x,y+1)),e);return done()
  }
  case 'drawArc':case 'drawSmoothArc':{
   // Angles en degrés, dans le sens des aiguilles d'une montre. Zéro est en bas.
   const [x,y,r,ir,from,to,fg]=args,span=((to-from)%360+360)%360||(to===from?0:360),R=Math.max(r,ir),I=Math.min(r,ir)
   tftWhere(vm,s,x-R,y-R,x+R,y+R,(px,py)=>{const q=Math.hypot(px-x,py-y);return q<=R+.5&&q>=I-.5&&((Math.atan2(x-px,py-y)*180/Math.PI-from)%360+360)%360<=span},fg);return done()
  }
  case 'drawWideLine':case 'drawWedgeLine':{
   const [x0,y0,x1,y1,w]=args,last=op==='drawWedgeLine'?f:w,fg=op==='drawWedgeLine'?args[6]:f,r=Math.max(w,last)/(op==='drawWedgeLine'?1:2),len=(x1-x0)**2+(y1-y0)**2
   tftWhere(vm,s,Math.min(x0,x1)-r,Math.min(y0,y1)-r,Math.max(x0,x1)+r,Math.max(y0,y1)+r,(x,y)=>{const k=len?Math.max(0,Math.min(1,((x-x0)*(x1-x0)+(y-y0)*(y1-y0))/len)):0;return Math.hypot(x-x0-k*(x1-x0),y-y0-k*(y1-y0))<=(op==='drawWedgeLine'?w+(last-w)*k:r)},fg);return done()
  }
 }
 unknownNet(cls,op)
}

// ── Dalle tactile FT6206, sur le bus I²C ───────────────────────────────
// Sur le vrai module, la dalle est tournée d'un demi-tour par rapport à l'image : le croquis retourne x et y avec map().
const touchFlip=p=>p.xAxis>=0&&p.yAxis>=0?{x:240-p.xAxis,y:320-p.yAxis}:null
function touchMethod(vm,s,op,args){
 if(!parts.some(p=>p.type==='touch'))throw Error('Ajoute l’écran « ILI9341 tactile » au montage.')
 ownWire(vm)
 const net=vm.port,p=parts.find(p=>p.type==='touch'&&vm.wire&&net.voltage(p.id+':GND')===0&&signalPin(p,'SDA',net)===vm.wire[0]&&signalPin(p,'SCL',net)===vm.wire[1]),at=p&&s.on?touchFlip(p):null
 const ask=(reg,bytes)=>{vm.sendFrame?.({address:56,read:false,bytes:[reg],found:!!p});if(p)vm.sendFrame?.({address:56,read:true,bytes,found:true})}
 switch(op){
  case 'begin':s.on=!!p;ask(168,[17]);return +s.on
  case 'touched':ask(2,[+!!at]);return +!!at
  case 'getPoint':ask(0,[0,0,+!!at,...(at?[at.x>>8,at.x&255,at.y>>8,at.y&255]:[0,0,0,0])]);return {$:'TS_Point',x:at?.x??0,y:at?.y??0,z:+!!at}
 }
 unknownNet('Adafruit_FT6206',op)
}
