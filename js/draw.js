// Texte rendu inoffensif : dans une page, puis dans un attribut.
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const esc=v=>escapeText(v).replaceAll('"','&quot;').replaceAll("'",'&#39;')
// Géométrie commune aux vignettes et au montage.
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
// Deux listes de lignes : combien sont identiques au début, puis à la fin. Le reste a changé.
function changedRows(old,rows){
 let from=0,same=0
 while(from<rows.length&&from<old.length&&rows[from]===old[from])from++
 while(same<rows.length-from&&same<old.length-from&&rows[rows.length-1-same]===old[old.length-1-same])same++
 return [from,same]
}
const rect=(x,y,w,h,fill,r=0,more='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`
const dot=(x,y,r,fill,more='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`
const path=(d,c,w=1,more='')=>`<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
// Un texte dessiné ne contient jamais de balise : il peut venir d'un lien ou d'un fichier reçu.
const txt=(x,y,t,size=9,c='#eee',extra='')=>`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" fill="${c}" text-anchor="middle" ${extra}>${String(t).replaceAll("<","&lt;")}</text>`
const group=(x,y,s,extra='')=>`<g transform="translate(${x} ${y})" ${extra}>${s}</g>`
const gradient=(id,colors,vertical=false)=>`<linearGradient id="${id}" x2="${vertical?0:1}" y2="${vertical?1:0}">${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
const defs=`<defs>${gradient('steel',['#858991','#ececed','#b9bec5','#eef0f1','#979da5'],true)}
${gradient('shield',['#a1a5ab','#e5e6e5','#c1c3c4','#d4d5d4','#a0a4a8'])}
${gradient('case',['#363a40','#191c21','#23272c'],true)}
${gradient('plastic',['#fafafa','#efefee','#fbfbfb','#e7e8e9'],true)}
${gradient('band',['#977041','#f9d898','#ffe7b5','#dfbc80','#987243'],true)}
${gradient('black',['#6b6e74','#292b30','#121318'],true)}
${gradient('hole',['#98999d','#d5d5d5','#fcfcfc'],true)}
${gradient('brass',['#936622','#f6dd91','#c69139'],true)}
`+gradient('goldBand',['#a37012','#f5cd49','#eab72b','#995c04'],true)+`<radialGradient id="glass" cx=".28" cy=".2" r=".84"><stop stop-color="white" stop-opacity=".85"/><stop offset=".25" stop-color="white" stop-opacity=".08"/><stop offset=".6" stop-opacity="0"/><stop offset=".93" stop-opacity=".32"/><stop offset="1" stop-opacity=".13"/></radialGradient>
<radialGradient id="lit"><stop stop-color="white"/><stop offset=".5" stop-color="white" stop-opacity=".4"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
<g id="socket">${rect(-5.4,-5.4,10.8,10.8,'url(#hole)',1.7)}${rect(-3.3,-3.3,6.6,6.6,'#56575b',1)}${rect(-3,-3,6,3,'#22242a',.6)}</g>
<pattern id="holes" width="16" height="16" patternUnits="userSpaceOnUse">${group(8,8,rect(-5.4,-5.4,10.8,10.8,'url(#hole)',1.7)+rect(-3.3,-3.3,6.6,6.6,'#56575b',1)+rect(-3,-3,6,3,'#22242a',.6))}</pattern>
</defs>`
function mount(x,y){
 return dot(x,y,10,'#0e1114')+dot(x,y,8.5,'url(#brass)')+dot(x,y,6,'#33373b')+dot(x,y+1,5.6,'#eceef1')
}
function chip(x,y,w,h,n){
 return group(x,y,seq(n,i=>rect(-4,(i+.2)*h/n,w+8,h/n*.55,'url(#steel)'))+rect(0,0,w,h,'#101113',2)+rect(2,2,w-4,h-4,'#27292b',1)+dot(6,6,2,'#111'))
}
function esp(){
 let body=rect(9,3,358,176,'#111317',13)+rect(9,0,358,176,'url(#case)',13,'stroke="#111"')
 for(let x of [25,351])for(let y of [16,160])body+=mount(x,y)
 for(let i=0;i<8;i++)body+=path(`M${40+i*18} 25v${10+i*2}l20 20v58l-15 15v20`,'#464845',.9)
 body+=rect(199,37,165,102,'#111412',2)+seq(11,i=>rect(203+10*i,36,6,103,'url(#brass)',1))
 body+=seq(10,i=>rect(196,40+10*i,7,5,'url(#steel)'))
 body+=path('M331 132h20V42h-15v12h9v12h-9v12h9v12h-9v12h9v12h-18v17','#bf9446',3)
 body+=rect(203,39,118,98,'#717679',6)+rect(204,39,116,96,'url(#shield)',6,'stroke="#f1f1ef"')
 body+=group(263,87,txt(0,-26,'ESP32',15,'#505357','font-weight="700" letter-spacing="1"')+txt(0,-12,'WROOM-32',8,'#565859','letter-spacing="1.5"')+
  path('M-42 -4h84','#8e8f91',.7)+txt(-18,16,'CE',18,'#55585c','font-weight="bold"')+txt(-18,30,'2.4 GHz',7,'#52555a')+seq(100,i=>i%7===0||i%3===0||i%11===2?rect(10+(i%10)*3,4+Math.floor(i/10)*3,2.7,2.7,'#55575a'):''))
 body+=rect(0,67,48,42,'url(#steel)',3,'stroke="#70757c"')+rect(1,65,6,46,'url(#steel)',1)+rect(13,73,10,5,'#434544',1)+rect(13,98,10,5,'#434544',1)
 body+=chip(80,73,31,31,7)+chip(141,48,33,23,4)+chip(153,110,24,20,4)
 for(let i=0;i<22;i++){
  let x=53+(i%7)*19,y=37+Math.floor(i/7)*27
  if((y===91&&x>=110)||(x>120&&y<75)||(x>64&&x<121&&y>62)||(x===53&&y===91))continue
  body+=rect(x,y,11,6,'url(#steel)')+rect(x+2,y,7,6,i%2?'#bb986d':'#121314')
 }
 for(let y of [43,132]){
  body+=rect(16,y-10,23,20,'url(#steel)',2)+dot(27.5,y,7,'#111317')+dot(27.5,y-1,5.5,'#47484c')+txt(56,y+3,y===43?'EN':'BOOT',7)
 }
 body+=rect(123,115,8,14,'url(#steel)')+rect(123,118,8,8,'#cf2226',1,'class="power"')+txt(153,96,'DevKit V1',10,'#e1e3e5')
 return body
}
function plaque(n){
 let w=n*16+48
 let s=rect(0,5,w,330,'#c2c3c6',8)+rect(0,0,w,330,'url(#plastic)',7,'stroke="#c7c9cb"')
 for(let y of [54,152,178,276])s+=path(`M2 ${y}h${w-4}`,'#ced0d1',2)+path(`M2 ${y+2}h${w-4}`,'#fff')
 s+=rect(3,154,w-6,23,'#dcdedf')+rect(3,157,w-6,20,'#ebeced')
 for(let y of [0,276]){
  for(let k of [0,1]){
   let c=k?'#407bd1':'#df4549'
   s+=rect(26,y+7+k*39,w-52,2,c)
   for(let x of [14,w-14])s+=txt(x,y+23+k*16,k?'−':'+',15,c,'font-weight="bold"')
  }}
 for(let y of [69,269])s+=seq(n,i=>i===0||(i+1)%5===0?txt(32+16*i,y,i+1,10,'#61666d'):'')
 for(let x of [14,w-14])s+=seq(10,i=>txt(x,84+16*i+(i>4?42:0),'abcdefghij'[i],11,'#62666d'))
 return s
}
function led(color='#f3262c',rgb=false,anodeRight=true){
 const d='M-21 0V-29A21 21 0 0 1 21-29V0Z'
 const pinsD=rgb?'M-24 16V4L-14-6V-18M-8 16V-18M8 16V-18M24 16V4L14-6V-18':'M-16 16V-19M16 16V10Q16 7 13 4L6-3Q4-5 4-9V-19'
 const legs=path(pinsD,'#536071',5.6)+path(pinsD,'#adb5bf',3.3)+path(pinsD,'#e1e4eb',1,'transform="translate(-1 0)"')
 const lens=rect(-23,-5,47,10,color,3,'stroke="#0005"')+
 `<path d="${d}" fill="${color}" opacity=".94"/><path d="${d}" fill="url(#glass)" stroke="#0003"/>`+
 (rgb?seq(3,i=>rect(-14+10*i,-23,8,13,['#ee3535','#37bd66','#376ff0'][i],2)):'<path d="M-18-5V-29H5L-6-16H-13V-5ZM2-5V-15L12-28V-5Z" fill="#430923" opacity=".27"/>')+
 path('M-14 -24v-6q1-8 7-11','#ffffffaa',4)+rect(-22,-4,44,3,'#fff4',2)+
 dot(0,-23,23,'url(#lit)','class="shine" opacity="0"')
 return '<g transform="scale('+(anodeRight?1:-1)+' 1)">'+legs+group(0,-15,lens)+'</g>'
}
const bandColors=['#191619','#83411e','#de221e','#ff7b13','#f8da15','#248644','#2051b7','#873d9c','#89888a','#fff','#d5a223','#b5bbcc']
const bandNames=['noir','marron','rouge','orange','jaune','vert','bleu','violet','gris','blanc','or','argent']
function bandInfo(value,tolerance=5){
 const tol=({1:1,2:2,5:10,10:11,0.5:5,0.25:6,0.1:7,0.05:8})[tolerance]
 if(tol==null||!Number.isFinite(value)||value<1)return null
 for(const n of [2,3]){
  const power=Math.floor(Math.log10(value))-n+1
  const digits=Math.round(value/10**power)
  if(power>9||power< -2||Math.abs(value-digits*10**power)>1e-7)continue
  const bands=[...String(digits).split('').map(Number),power<0?9-power:power,tol]
  return {bands,factor:10**power,digits,names:bands.map(k=>bandNames[k]),tolerance}
 }
 return null
}
function resistor(value,tolerance=5){
 const info=bandInfo(value,tolerance)
 const body=rect(-49,-2,98,5,'url(#steel)',2,'stroke="#757a80"')+
 '<path d="M-30-10Q-36-10-36 0T-30 10L-17 10L-13 8H13L17 10H30Q36 10 36 0T30-10H17L13-8H-13L-17-10Z" fill="url(#band)" stroke="#936d47"/>'
 if(!info)return body+txt(0,3,value+' Ω',8,'#412618')
 const offsets=info.bands.length===4?[-26,-13,-2,21]:[-27,-18,-9,1,21]
 return '<title>'+value+' Ω · '+info.names.join(', ')+' · ±'+info.tolerance+' %</title>'+body+info.bands.map((v,i)=>{
  const h=i===0||i===offsets.length-1?10:8
  return rect(offsets[i],-h,5,h*2,v===10?'url(#goldBand)':bandColors[v],0,'stroke="#40240540" stroke-width=".45"')
 }).join('')+rect(-32,-7,63,2,'#fff2',2)
}
function push(){
 return seq(2,i=>rect(-35,-32+i*58,70,6,'url(#steel)',1,'stroke="#797b7e"'))+rect(-30,-30,60,63,'#181a1b',6)+rect(-28,-28,56,56,'url(#shield)',5,'stroke="#565a60"')+
 [-21,21].map(x=>[-21,21].map(y=>dot(x,y,4,'#232528')).join('')).join('')+dot(0,1,20,'#16171a')+dot(0,-2,18,'url(#black)','class="cap" stroke="#151617" stroke-width="2"')
}
function mini(type){
 if((moduleTypes[type]||inherited[type]))return extendedArt({type})
 if(extras[type])return extraArt({type})
 if(type==='esp')return esp()+espPins().map(pinArt).join('')
 if(type==='full'||type==='half'){
  let n=type==='full'?63:30
  return plaque(n)+boardPins(n).map(pinArt).join('')
 }
 if(type==='nano'||type==='pico'||type==='uno'){
  let uno=type==='uno',pico=type==='pico',h=uno?212:102,w=uno?276:284
  return rect(6,0,w,h,pico?'#168367':uno?'#117eaa':'#196bc6',8)+seq(2,j=>seq(17,i=>dot(20+i*16,j?h-9:9,5,'url(#brass)')+dot(20+i*16,j?h-9:9,2.8,'#111')))+rect(0,uno?39:28,55,48,'url(#steel)',4)+chip(112,27,54,49,10)+chip(195,32,27,39,5)+seq(6,i=>rect(75+(i%2)*18,25+Math.floor(i/2)*20,9,13,'url(#steel)'))+(uno?chip(105,135,145,35,12)+rect(0,141,59,39,'#17171c')+txt(183,112,'UNO',24,'white','font-weight="bold"'):txt(250,56,pico?'PICO':'NANO',15))
 }
 if(connector[type])return moduleArt({type})
 if(type==='led')return led()
 if(type==='button')return push()
 if(type==='res')return resistor(220)
 return peripheral(type)
}
