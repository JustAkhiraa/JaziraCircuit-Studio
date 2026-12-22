// Les mêmes identifiants de réseau apparaissent sur chaque symbole.
// La plaque disparaît, ses connexions restent dans le graphe.
let schematic=false
function schemaArt(){
 const notes=parts.filter(p=>p.note&&(!sheet||p.sheet===sheet))
 return circuitSchematic()+notes.map((p,i)=>txt(28,597+i*17,esc(tag(p)+' · '+p.note),13,'#50438b','style="text-anchor:start"')).join('')
}
function circuitSchematic(){
 const net=network(new Set()),seen=new Map(),labels=new Map()
 const diagram=typeof sheet!=='undefined'&&sheet?'':branchDiagram(net);if(diagram)return diagram
 const available=parts.filter(p=>!['half','full','miniBB'].includes(p.type)&&(!sheet||p.sheet===sheet))
 const lines=[]
 for(const p of available){
 for(const pin of layoutPins(p)){
 const ref=p.id+':'+pin.id,key=net.root(ref)
 seen.set(key,(seen.get(key)||0)+1)
 if(isBoard(p)){
 const name=pin.name||pin.label
 if(!labels.has(key)||pin.label==='GND')labels.set(key,name.split(' /')[0])
 }
 }
 }
 // Point 66 : le nom donné à une mesure remplace celui du réseau.
 for(const [ref,name] of Object.entries(typeof lab==='undefined'?{}:lab.names||{}))if(part(ref.split(':')[0]))labels.set(net.root(ref),name)
 const colors=['#2474c5','#0f8766','#9655b9','#a25912','#453ece']
 let serial=0
 function label(k){
 if(!labels.has(k))labels.set(k,'N'+(++serial))
 return labels.get(k)
 }
 for(const p of available){
 let arr=layoutPins(p).filter(pin=>!['button','smallButton'].includes(p.type)||['1','2'].includes(pin.id))
 if(isBoard(p))arr=arr.filter(pin=>wires.some(w=>w.slice(0,2).includes(p.id+':'+pin.id)))
 if(!arr.length)lines.push({p,pin:null})
 for(const pin of arr)lines.push({p,pin,key:net.root(p.id+':'+pin.id)})
 }
 const buses=new Map()
 let y=40,s='',base='#272b40',colorIndex=0,paint=new Map()
 for(const p of available){
 const rows=lines.filter(line=>line.p===p)
 const h=Math.max(86,rows.length*24+32),cy=y+h/2
 const name=tag(p)+' · '+catalog[p.type].name
 let symbol=''
 if(p.type==='res')symbol=path('M30 0H43l5-8 9 16 9-16 9 16 9-16 5 8h13',base,2)
 else if(p.type==='led')symbol=path('M30 0H52l20-12v24L52 0M52-12v24M72 0h26M64-14l-9-9m0 5v-5h5m14 7-9-9m0 5v-5h5',base,2)
 else if(p.type==='diode')symbol=path('M30 0H52l20-12v24L52 0M52-12v24M72 0h26',base,2)
 else if(p.type==='inductor')symbol=path('M28 0H40a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0H100',base,2)
 else if(p.type==='capacitor')symbol=path('M28 0H59M59-14v28M69-14v28M69 0H100',base,2)
 else if(['button','smallButton'].includes(p.type))symbol=path('M28 0h20l28-16M76 0h23',base,2)+dot(48,0,4,base)+dot(76,0,4,base)
 else symbol=rect(39,-24,50,48,'#edeaff',3,'stroke="#6750ba" stroke-width="2"')+seq(4,i=>path('M32 '+(i*11-16)+'h7m50 0h7','#6750ba',2))+txt(64,5,isBoard(p)?'MCU':'I/O',12,'#5641a6')
 s+=group(4,cy,symbol)
 s+=rect(122,y,250,h,'white',5,'stroke="#42485d" stroke-width="1.6"')
 s+=txt(211,cy-4,name,name.length>20?10:13,base,'font-weight="bold"')+txt(203,cy+17,p.type==='res'?p.value+' Ω':p===controller()?'Carte active':'',13,'#6653a6')
 rows.forEach(({pin,key},j)=>{
 if(!pin)return
 const yy=cy+(j-(rows.length-1)/2)*24
 const attached=seen.get(key)>1||wires.some(w=>w.slice(0,2).some(k=>net.root(k)===key))
 const name=attached?label(key):'Libre'
 if(!paint.has(key))paint.set(key,colors[colorIndex++%colors.length])
 const c=name==='Libre'?'#777e8a':name==='GND'?'#232939':paint.get(key)
 s+=txt(326,yy+4,pin.port||pin.label||pin.id,13,base)+path('M372 '+yy+'h55',c,2)+dot(427,yy,6,c,'data-terminal="'+p.id+':'+pin.id+'" style="cursor:crosshair"')
 if(attached){
 if(!buses.has(key))buses.set(key,{c,points:[]})
 buses.get(key).points.push(yy)
 }
 s+=rect(437,yy-10,93,20,'#f8fafc',3)+txt(442,yy+5,name,name.length>10?10:13,c,'style="text-anchor:start" font-weight="600"')
 })
 y+=h+24
 }
 if(!s)return txt(300,300,'Ajoute une carte ou un composant.',18,base)
 let lane=547
 for(const {points,c} of buses.values()){
 if(points.length<2)continue
 lane+=12;s+=path('M'+lane+' '+points[0]+'V'+points.at(-1),c,2)
 for(const yy of points)s=path('M427 '+yy+'H'+lane,c,2)+dot(lane,yy,3,c)+s
 }
 const factor=Math.min(1,570/y,570/(lane+15))
 return `<g transform="translate(${300-285*factor} ${(608-y*factor)/2}) scale(${factor})">${s}</g>`
}
function switchView(value){
 schematicStart='';schematic=value;selected='';drawing=null;placement=null
 hideGuide()
 // Un seul bouton pour les deux vues : il annonce celle où il mène.
 $('schema').innerHTML=icon(value?'wire':'schema')+'<span>'+(value?'Câblage':'Schéma')+'</span>'
 $('schema').title=value?'Revenir au câblage':'Voir le schéma'
 $('schema').setAttribute('aria-label',$('schema').title)
 markTabs()
 $('magnet').hidden=value
 if(!$('schemaEdit')){$('tools').insertAdjacentHTML('beforeend',b('schemaEdit','Modifier les connexions','wire'));$('schemaEdit').onclick=()=>wirePanel()}
 $('schemaEdit').hidden=!value
 $('select').disabled=value
 setMode(value?'pan':'select')
 dx=dy=0;zoom=1
 render()
}
// Reconnaître deux branches usuelles à partir des connexions réelles.
function branchDiagram(net){
 if(parts.length!==5||wires.length!==6||!part('R')||!part('D')||!part('B')||part('cpu')?.type!=='esp')return ''
 const pinFor=key=>pins.esp.find(p=>net.root('cpu:'+p.id)===net.root(key))
 const out=pinFor('R:1'),input=pinFor('B:1')
 if(out?.num==null||input?.num==null||out.num===input.num||pinFor('D:K')?.label!=='GND'||pinFor('B:2')?.label!=='GND'||net.root('D:A')!==net.root('R:2')||pinFor('D:A')||!wires.some(w=>w.includes('cpu:b0')&&w.some(x=>typeof x==='string'&&x.startsWith('board:+'))))return ''
 const c='#293348',g='#147856',blue='#2461c7'
 const label=(x,y,name)=>txt(x,y,name,16,c,'font-weight="600"')
 const ln=(d,color=c,extra='')=>path(d,color,3,extra)
 return rect(80,54,440,116,'#ffffff',5,'stroke="#36415b" stroke-width="2.5"')+
 label(300,94,'ESP32 DevKit V1')+txt(300,117,'U1',14,'#5d6480')+
 label(165,156,'GPIO '+out.num)+label(434,156,'GPIO '+input.num)+label(300,156,'GND')+
 ln('M165 170v64M165 308v55M165 408v86',g)+dot(165,170,5,g)+
 ln('M434 170v139M434 378v116',blue)+dot(434,170,5,blue)+
 ln('M300 170v365M165 494H434M280 535h40m-33 8h26m-19 8h12')+
 dot(300,494,5,c)+dot(300,170,5,c)+
 rect(150,234,30,74,'white',0,'stroke="'+c+'" stroke-width="3"')+
 label(103,264,'R1')+txt(103,286,part('R').value+' Ω',15,c)+
 ln('M141 363h48l-24 45zM140 408h50')+
 '<path id="diagramLED" d="M144 365h42l-21 39z" fill="'+part('D').color+'" opacity=".22"/>'+
 ln('M198 366l17 17m0-9v9h-9m-13-5 17 17m0-9v9h-9',part('D').color)+label(104,394,'LED')+
 dot(434,309,5,c)+dot(434,378,5,c)+ln('M434 378l-34-62',c,'id="contactLine"')+
 label(498,350,'SW1')+txt(300,579,'GND',15,c)+
 Object.entries({'R:1':[178,214],'D:A':[178,340],'B:1':[448,240]}).map(([ref,[x,y]])=>{const name=Object.entries(typeof lab==='undefined'?{}:lab.names||{}).find(([k])=>part(k.split(':')[0])&&net.root(k)===net.root(ref))?.[1];return name?txt(x,y,name.slice(0,14),13,'#5641a6','style="text-anchor:start" font-weight="600"'):''}).join('')+
 ln('M520 93h38V52m-9 10 9-10 9 10','#c03444')+txt(558,39,'3V3',14,'#ab2132')+
 txt(486,100,'3V3',14,c)
}
