// Bibliothèque Adafruit_SSD1306 (point 42) : display-lib.js reçoit les appels du croquis, ce fichier dessine.
// Les dessins vont dans une mémoire de 128 × 64 points ; l'écran ne change qu'à l'appel de display(), comme en vrai.
const oledConstants={SSD1306_SWITCHCAPVCC:2,SSD1306_EXTERNALVCC:1,SSD1306_WHITE:1,SSD1306_BLACK:0,SSD1306_INVERSE:2,WHITE:1,BLACK:0,INVERSE:2}
// Écran câblé à l'adresse demandée, ou le premier écran prêt.
function oledPart(m,address){
 return parts.find(p=>p.type==='oled'&&(address==null||(p.address??60)===address)&&moduleReady(p,m.port)&&busReady(p))||null
}
function oledOp(args,m){
 const [handle,op,...a]=args
 m.oleds??=[]
 if(op==='new'){
  const w=Math.max(1,Math.min(128,+a[0]||128)),h=Math.max(1,Math.min(64,+a[1]||64))
  m.oleds.push({w,h,buf:new Uint8Array(w*h),cx:0,cy:0,size:1,color:1,back:null,wrap:true,turn:0,rows:[],invert:false})
  return m.oleds.length
 }
 const o=m.oleds[handle-1]
 if(!o)throw Error('Écran OLED inconnu : déclare Adafruit_SSD1306 avant de l’utiliser.')
 const {w,h,buf}=o,side=o.turn&1,W=side?h:w,H=side?w:h
 // Écran tourné : la bibliothèque échange les axes avant d'écrire dans sa mémoire.
 const set=(x,y,c=o.color)=>{x=Math.round(x);y=Math.round(y);if(o.turn===1)[x,y]=[w-1-y,x];else if(o.turn===2){x=w-1-x;y=h-1-y}else if(o.turn===3)[x,y]=[y,h-1-x];if(x>=0&&x<w&&y>=0&&y<h){const i=y*w+x;buf[i]=c===2?buf[i]^1:c?1:0}}
 const hline=(x,y,n,c)=>{for(let k=0;k<n;k++)set(x+k,y,c)}
 const line=(x0,y0,x1,y1,c)=>{
  // Tracé de Bresenham : pente forte, axes échangés ; points de gauche à droite.
  const steep=Math.abs(y1-y0)>Math.abs(x1-x0)
  if(steep){[x0,y0]=[y0,x0];[x1,y1]=[y1,x1]}
  if(x0>x1){[x0,x1]=[x1,x0];[y0,y1]=[y1,y0]}
  const dx=x1-x0,dy=Math.abs(y1-y0),step=y0<y1?1:-1
  let err=Math.floor(dx/2)
  for(let x=x0,y=y0;x<=x1;x++){
   if(steep)set(y,x,c);else set(x,y,c)
   err-=dy
   if(err<0){y+=step;err+=dx}
  }
 }
 switch(op){
  case 'begin':o.part=oledPart(m,a[1]!=null?+a[1]:null)?.id||null;o.external=a[0]===1;buf.fill(0);o.rows=[];oledBus(m,o,'begin');return 1
  case 'clearDisplay':buf.fill(0);o.rows=[];return 0
  case 'display':{
   m.pixels=new Uint8Array(8192)
   for(let y=0;y<h;y++)for(let x=0;x<w;x++)m.pixels[y*128+x]=o.invert?1-buf[y*w+x]:buf[y*w+x]
   m.screen=o.rows.map(r=>r||'').join('\n');m.screenInk=true;m.version=(m.version||0)+1
   oledBus(m,o,'display')
   return 0
  }
  case 'drawPixel':set(a[0],a[1],a[2]);return 0
  case 'drawFastHLine':hline(a[0],a[1],a[2],a[3]);return 0
  case 'drawFastVLine':for(let k=0;k<a[2];k++)set(a[0],a[1]+k,a[3]);return 0
  case 'drawLine':line(...a.slice(0,4).map(Math.round),a[4]);return 0
  case 'drawRoundRect':case 'fillRoundRect':{
   const [x,y,rw,rh]=a.slice(0,4).map(Math.round),r=Math.max(0,Math.min(Math.round(a[4]),Math.floor(Math.min(rw,rh)/2))),c=a[5],edge=new Array(rh).fill(0)
   // Bords arrondis : le retrait de chaque ligne vient d'un quart de cercle au point milieu.
   for(let i=0,j=r,d=1-r;i<=j;){for(const [u,v] of [[i,j],[j,i]])if(r-u>=0&&r-u<rh)edge[r-u]=Math.max(0,r-v);i++;if(d<0)d+=2*i+1;else{j--;d+=2*(i-j)+1}}
   for(let k=0;k<r;k++)edge[rh-1-k]=edge[k]
   for(let k=0;k<rh;k++){
    const from=edge[k],n=rw-2*from
    if(op==='fillRoundRect')hline(x+from,y+k,n,c)
    else if(!k||k===rh-1)hline(x+from,y+k,n,c)
    else{const next=Math.max(1,(k<rh/2?edge[k-1]:edge[k+1])-from);hline(x+from,y+k,next,c);hline(x+rw-from-next,y+k,next,c)}
   }
   return 0
  }
  case 'drawRect':{
   const [x,y,rw,rh,c]=a
   if(rw<=0||rh<=0)return 0
   hline(x,y,rw,c);if(rh>1)hline(x,y+rh-1,rw,c)
   for(let k=1;k<rh-1;k++){set(x,y+k,c);if(rw>1)set(x+rw-1,y+k,c)}
   return 0
  }
  case 'writePixel':set(a[0],a[1],a[2]);return 0
  case 'getPixel':{let [x,y]=a.map(Math.round);if(o.turn===1)[x,y]=[w-1-y,x];else if(o.turn===2){x=w-1-x;y=h-1-y}else if(o.turn===3)[x,y]=[y,h-1-x];return x>=0&&x<w&&y>=0&&y<h?buf[y*w+x]:0}
  case 'drawChar':drawGlyph(set,a[0],a[1],a[2]&255,a[3],a[4]===a[3]?null:a[4],Math.max(1,a[5]||1));return 0
  case 'setFont':if(!a[0])return 0;throw Error('Les polices ajoutées (setFont) ne sont pas imitées. Garde la police d’origine et change setTextSize().')
  case 'getRotation':return o.turn
  case 'startWrite':case 'endWrite':return 0
  case 'fillRect':{const c=a[4];for(let k=0;k<a[3];k++)hline(a[0],a[1]+k,a[2],c);return 0}
  case 'fillScreen':buf.fill(a[0]?1:0);return 0
  case 'drawCircle':case 'fillCircle':{
   // Cercle au point milieu : un huitième calculé, puis les symétries.
   const [cx,cy,r,c]=a
   let x=0,y=Math.round(r),d=1-y
   while(x<=y){
    if(op==='fillCircle')for(const [px,py] of [[x,y],[y,x]]){hline(cx-px,cy+py,2*px+1,c);hline(cx-px,cy-py,2*px+1,c)}
    else for(const [px,py] of [[x,y],[y,x],[-x,y],[-y,x],[x,-y],[y,-x],[-x,-y],[-y,-x]])set(cx+px,cy+py,c)
    x++
    if(d<0)d+=2*x+1;else{y--;d+=2*(x-y)+1}
   }
   return 0
  }
  case 'invertDisplay':if(o.invert!==!!a[0]&&m.pixels){m.pixels=m.pixels.map(v=>1-v);m.version=(m.version||0)+1}o.invert=!!a[0];oledBus(m,o,'invert');return 0
  case 'setTextSize':o.size=Math.max(1,Math.round(+a[0]||1));return 0
  case 'setTextColor':o.color=a[0]===2?2:a[0]?1:0;o.back=a.length>1&&a[1]!==a[0]?a[1]?1:0:null;return 0
  case 'setCursor':o.cx=+a[0]||0;o.cy=+a[1]||0;return 0
  case 'getCursorX':return o.cx
  case 'getCursorY':return o.cy
  case 'width':return W
  case 'height':return H
  case 'setRotation':o.turn=a[0]&3;return 0
  case 'setTextWrap':o.wrap=!!a[0];return 0
  case 'drawTriangle':line(a[0],a[1],a[2],a[3],a[6]);line(a[2],a[3],a[4],a[5],a[6]);line(a[4],a[5],a[0],a[1],a[6]);return 0
  case 'fillTriangle':{
   // Balayage de haut en bas : pour chaque ligne, du bord gauche au bord droit.
   const [p,q,r]=[[a[0],a[1]],[a[2],a[3]],[a[4],a[5]]].map(k=>k.map(Math.round)).sort((u,v)=>u[1]-v[1])
   if(p[1]===r[1]){const xs=[p[0],q[0],r[0]],x=Math.min(...xs);hline(x,p[1],Math.max(...xs)-x+1,a[6]);return 0}
   const cut=(u,v,y)=>u[0]+Math.trunc((v[0]-u[0])*(y-u[1])/(v[1]-u[1]))
   for(let y=p[1];y<=r[1];y++){
    const one=cut(p,r,y),two=y<q[1]||y===q[1]&&q[1]===r[1]?cut(p,q,y):q[1]===r[1]?q[0]:cut(q,r,y),x=Math.min(one,two)
    hline(x,y,Math.abs(one-two)+1,a[6])
   }
   return 0
  }
  case 'drawBitmap':{
   const [x,y,data,bw,bh,c,back]=a,row=Math.floor((bw+7)/8)
   if(!Array.isArray(data))throw Error('drawBitmap() attend un tableau d’octets.')
   for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const on=data[j*row+(i>>3)]>>(7-(i&7))&1;if(on)set(x+i,y+j,c);else if(back!=null)set(x+i,y+j,back)}
   return 0
  }
  case 'write':if(typeof a[0]==='number')a[0]=[a[0]&255]
  case 'print':case 'println':{
   // Les lettres sont dessinées point par point. Les lignes de texte servent à la lecture de l'écran à voix haute.
   const s=Array.isArray(a[0])?String.fromCharCode(...a[0].slice(0,a[1]??a[0].length)):a.length?String(a[0]):''
   const note=(text,y=o.cy,x=o.cx)=>{const row=Math.floor(y/8),col=Math.floor(x/(6*o.size));if(text&&row>=0&&row<8){const old=(o.rows[row]||'').padEnd(col);o.rows[row]=(old.slice(0,col)+text+old.slice(col+text.length)).slice(0,21)}}
   s.replace(/\r/g,'').split('\n').forEach((text,i)=>note(text,o.cy+i*8*o.size,i?0:o.cx))
   for(const code of Array.isArray(a[0])?a[0].slice(0,a[1]??a[0].length):glyphBytes(s)){
    if(code===10){o.cx=0;o.cy+=8*o.size;continue}
    if(code===13)continue
    if(o.wrap&&o.cx+6*o.size>W){o.cx=0;o.cy+=8*o.size}
    drawGlyph(set,o.cx,o.cy,code,o.color,o.back,o.size);o.cx+=6*o.size
   }
   if(op==='println'){o.cx=0;o.cy+=8*o.size}
   return s.length
  }
  case 'dim':case 'stopscroll':case 'startscrollright':case 'startscrollleft':case 'startscrolldiagright':case 'startscrolldiagleft':case 'ssd1306_command':case 'cp437':return 0
  default:throw Error('Méthode non prise en charge : display.'+op+'().')
 }
}
// Mémoire de l'écran telle que la bibliothèque la range : un octet pour huit points, de haut en bas.
function oledMemory(m,handle){
 const {w,h,buf}=m.oleds[handle-1],ram=Array(w*Math.ceil(h/8)).fill(0)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(buf[y*w+x])ram[(y>>3)*w+x]|=1<<(y&7)
 return ram
}
// getTextBounds() : place prise par un texte, avec le passage à la ligne.
function oledBounds(m,handle,text,x,y){
 const o=m.oleds[handle-1],W=o.turn&1?o.h:o.w,cw=6*o.size,ch=8*o.size;let cx=x,cy=y,left=1e6,right=-1e6,low=1e6,high=-1e6
 for(const code of glyphBytes(cppText(text))){
  if(code===10){cx=0;cy+=ch;continue}
  if(code===13)continue
  if(o.wrap&&cx+cw>W){cx=0;cy+=ch}
  left=Math.min(left,cx);right=Math.max(right,cx+cw-1);low=Math.min(low,cy);high=Math.max(high,cy+ch-1);cx+=cw
 }
 return right<left?[x,y,0,0]:[left,low,right-left+1,high-low+1]
}
