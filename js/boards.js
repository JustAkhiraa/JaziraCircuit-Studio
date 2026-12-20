// Les ordinateurs monocartes exposent des broches logiques.
// Les profils simplifiés ne reproduisent pas le routage du circuit imprimé.
const families=[
 ['ESP32','esp','esp38'],['Arduino','uno','nano'],
 ['Raspberry Pi','pico','picow','pi4','pi5'],['Orange Pi','orange3','orange5'],
 ['Banana Pi','banana0','berry'],['BeagleBone','bone','green'],
 ['LattePanda','latte','delta']
]
const models=families.flatMap(([, ...ids])=>ids)
const isBoard=p=>p&&models.includes(p.type)
function controller(){return parts.find(p=>isBoard(p)&&p.active)||parts.find(isBoard)}
function logicVoltage(){return ['uno','nano','mega','tiny','latte','delta'].includes(controller()?.type)?5:3.3}
const dataSheets={
 esp:'30 broches · logique 3,3 V',esp38:'38 broches · logique 3,3 V',
 uno:'14 numériques · 6 analogiques',nano:'14 numériques · 8 analogiques',
 pico:'40 broches · RP2040',picow:'40 broches · RP2040',
 pi4:'40 broches · GPIO BCM',pi5:'40 broches · GPIO BCM',
 orange3:'26 broches · numéros GPIO',orange5:'26 broches · numéros GPIO',
 banana0:'40 positions · numéros physiques',berry:'40 positions · numéros physiques',
 bone:'P8 · 46 positions',green:'P8 · 46 positions',
 latte:'Sorties virtuelles D0 à D13',delta:'Sorties virtuelles D0 à D23'
}
const boardNames=['ESP32 DevKit V1','ESP32 DevKitC V4','Uno R3','Nano','Pico','Pico W','Raspberry Pi 4 B','Raspberry Pi 5','Orange Pi Zero 3','Orange Pi 5','Banana Pi M2 Zero','Banana Pi M2 Berry','BeagleBone Black','BeagleBone Green','LattePanda V1','LattePanda 3 Delta']
function pinNumber(label){
 if(/^\d+$/.test(label))return +label
 if(/^A\d$/.test(label))return 14+Number(label.slice(1))
 return ({VP:36,VN:39})[label]
}
function rows(top,bottom,y=100,step=18){
 return [top,bottom].flatMap((s,r)=>s.split(' ').map((label,i)=>({
 label,num:pinNumber(label),x:34+i*step,y:r?y:14,id:(r?'b':'t')+i,name:isNaN(+label)?label:'GPIO '+label
 })))
}
pins.esp38=rows('5V CMD 10 9 13 GND 12 14 27 26 25 33 32 35 34 VN VP EN 3V3','6 7 8 15 2 0 4 16 17 5 18 19 GND 21 3 1 22 23 GND',161,17)
pins.uno=rows('SCL SDA AREF GND 13 12 11 10 9 8 7 6 5 4 3 2 1 0','NC IOREF RST 3V3 5V GND GND VIN A0 A1 A2 A3 A4 A5',205)
pins.nano=rows('13 3V3 REF A0 A1 A2 A3 A4 A5 A6 A7 5V RST GND VIN','12 11 10 9 8 7 6 5 4 3 2 GND RST 0 1')
pins.pico=pins.picow=rows('VBUS VSYS GND EN 3V3 REF 28 AGND 27 26 RUN 22 GND 21 20 19 18 GND 17 16','0 1 GND 2 3 4 5 GND 6 7 8 9 GND 10 11 12 13 GND 14 15')
function header(list,bank=''){
 return list.split(' ').map((label,i)=>({
 id:'h'+(i+1),x:30+Math.floor(i/2)*17,y:i%2?14:32,label,num:pinNumber(label),
 name:bank+(i+1)+' · '+(isNaN(+label)?label:'GPIO '+label)
 }))
}
pins.pi4=pins.pi5=header('3V3 5V 2 5V 3 GND 4 14 GND 15 17 18 27 GND 22 23 3V3 24 10 GND 9 25 11 8 GND 7 0 1 5 GND 6 12 13 GND 19 16 26 20 GND 21')
pins.orange3=header('3V3 5V 229 5V 228 GND 73 226 GND 227 70 75 69 GND 72 79 3V3 78 231 GND 232 71 230 233 GND 74')
pins.orange5=header('3V3 5V 47 5V 46 GND 54 131 GND 132 138 29 139 GND 28 59 3V3 58 49 GND 48 92 50 52 GND 35')
pins.banana0=pins.berry=header(pins.pi4.map((p,i)=>p.num==null?p.label:i+1).join(' '),'P')
pins.bone=pins.green=header('GND GND '+Array.from({length:44},(_,i)=>i+3).join(' '),'P8.')
for(let type of ['latte','delta'])pins[type]=header('GND 5V '+Array.from({length:type==='latte'?14:24},(_,i)=>i).join(' '),'D · ')
for(const p of pins.esp)p.num=pinNumber(p.label)
models.forEach((type,i)=>{
 const width=Math.max(...pins[type].map(pin=>pin.x))+40
 if(type!=='esp')catalog[type]={name:boardNames[i],box:type==='esp38'?catalog.esp.box:'-6 -5 '+width+' '+(type==='uno'?230:i<6?125:190)}
})
function boardShape(t){if(typeof caseArt==='function'){const s=caseArt(t);if(s)return s}if(typeof newSilicon==='function'){const s=newSilicon(t);if(s)return s}
 if(typeof espModels!=='undefined'&&espModels[t])return uprightESP(t)
 if(typeof detailedBoard==='function'){
 const art=detailedBoard(t)
 if(art)return art
 }
 if(t==='esp'||t==='esp38')return esp().replace('DevKit V1',t==='esp'?'DevKit V1':'DevKitC')
 const [,,width,height]=catalog[t].box.split(' ').map(Number)
 const w=width-13,h=height-12
 if(t==='tiny')return rect(12,30,99,66,'url(#case)',5)+dot(29,80,5,'#111')+txt(61,62,'ATtiny85',13)
 const colors={stm64:'#556470',stm32:'#4d5966',mega:'#17678c',x3:'#152845',xC3:'#10243e',xC6:'#202632',uno:'#167794',nano:'#1756a6',bone:'#202328',green:'#307044',orange3:'#214c86',orange5:'#174477',banana0:'#345789',berry:'#2a5492',latte:'#292e3b',delta:'#252939'}
 let pcb=rect(5,2,w,h,'#101d26',8)+rect(5,0,w,h,colors[t]||'#11775b',8)
 let y=h>120?91:58
 pcb+=seq(10,i=>path('M'+(44+i*4)+' 38v'+(8+i*2)+'l20 20h60','#ffffff30'))
 pcb+=rect(0,y-18,39,36,'url(#steel)',3)+chip(w*.36-12,y-19,46,41,9)+chip(59,y-10,23,26,6)
 pcb+=seq(7,i=>rect(43+i*7,y+16,4,8,'url(#steel)'))
 if(t==='mega')pcb+=chip(290,110,84,86,14)+txt(260,244,'MEGA 2560',19)
 else if(h>125)pcb+=rect(w-36,61,44,55,'url(#steel)',3)+rect(w-28,122,36,37,'url(#steel)',2)+mount(24,h-18)+txt(w*.5,h-25,catalog[t].name,12)
 else pcb+=txt(w*(t==='nano'?.62:.73),62,catalog[t].name,14)
 if(t==='uno')pcb+=chip(75,139,145,35,12)
 if(t==='picow'||t==='pico2w')pcb+=rect(w-55,38,47,38,'url(#steel)',2)
 return pcb
}
function headerArt(p){
 if(p.castellated)return rect(p.x-6,p.y-7,12,14,alu,4)+dot(p.x,p.y,4.6,'#665737')+dot(p.x,p.y,3.8,'#122c28')+txt(p.x,p.y===14?30:89,p.label,p.label.length>3?5:7)
 if(p.nucleo)return rect(p.x-8,p.y-8,16,16,'#292d34',1)+rect(p.x-5,p.y-5,10,10,'#525357',1)+rect(p.x-3,p.y-3,6,6,'#121315')+txt(p.x,p.y+(p.y<80?17:-11),p.label,p.label.length>3?5.5:7,'#182c42')
 if(p.silk!=null)return rect(p.x-10,p.y-10,20,20,({'3V3':'#eec22e','5V':'#aa3229',GND:'#14181a'})[p.label]||'#235f97',3)+dot(p.x,p.y,5.1,'#111b29')+rect(p.x-3,p.y-3,6,6,'url(#steel)')+txt(p.x,50,p.y===30?p.id.slice(1):'',8)
 if(p.id.startsWith('h')&&!p.vertical&&p.label){
 const accent=({'3V3':'#f6a149','5V':'#ff6556',GND:'#90979c'})[p.label]||'#fff3b7'
 return rect(p.x-8.5,p.y-9,17,18,'#1f2529',1)+rect(p.x-5,p.y-5,10,10,'#0e1114',2)+rect(p.x-3,p.y-3,6,6,'url(#brass)',.6)+rect(p.x-2,p.y-2,4,4,accent)+
 (p.y>=32?txt(p.x,p.y+18,p.id.slice(1),8,accent):'')
 }
 // Connecteur P9 des BeagleBone, en bas de la carte : numéros des broches paires au-dessus de la rangée.
 if(p.id.startsWith('p9_')){
 const accent=({'3V3':'#f6a149','5V':'#ff6556',GND:'#90979c',AGND:'#90979c',VADC:'#7cc4ff'})[p.label]||'#fff3b7',n=+p.id.slice(3)
 return rect(p.x-8.5,p.y-9,17,18,'#1f2529',1)+rect(p.x-5,p.y-5,10,10,'#0e1114',2)+rect(p.x-3,p.y-3,6,6,'url(#brass)',.6)+rect(p.x-2,p.y-2,4,4,accent)+
 (n%2?'':txt(p.x,p.y-12,String(n),7,accent))
 }
 if(p.vertical)return uprightPin(p)
 if(p.inner||p.side==='right')return rect(p.x-8,p.y-8,16,16,'#111316',2)+dot(p.x,p.y,5.6,'url(#brass)')+dot(p.x,p.y,3.8,'#111317')+txt(p.x,p.y+2.5,p.label,6)
 const y=p.y===14?30:p.y-11
 return rect(p.x-8,p.y-8,16,16,'#111316',2)+dot(p.x,p.y,5.6,'url(#brass)')+rect(p.x-3,p.y-3,6,6,'#111317')+
 (p.id.startsWith('h')?(p.y===32?txt(p.x,50,p.id.slice(1),8):''):txt(p.x,y,p.label,p.label.length>3?6:8))
}
function thumbnail(t){
 const art=models.includes(t)?boardShape(t)+pins[t].map(headerArt).join(''):mini(t)
 return `<svg aria-hidden="true" viewBox="${catalog[t].box}">${art}</svg>`
}
const modelSearch=s=>normalize(s).replace(/[^a-z0-9]/g,'')
function familyCards(q){
 const cards=families.map(([label,...types],i)=>{
 const all=(i===0?' ESP32-E22 ':'')+types.map(t=>catalog[t].name).join(' ')
 if(!modelSearch(label+' '+all+' '+types.map(t=>aliases[t]).join(' ')+' cartes microcontroleurs').includes(modelSearch(q)))return ''
 return `<button class="part family" data-family="${i}">${thumbnail(types[0])}<span>${label}${icon('down')}</span></button>`
 }).filter(Boolean)
 if(!cards.length)return ''
 if(!q)cards.push(`<button class="part family all" data-family="all">${icon('layers')}<span>Tous les modèles</span></button>`)
 return '<details open><summary>'+icon('down')+'Cartes</summary><div class="cards">'+cards.join('')+'</div></details>'
}
function popup(title,body){
 if(!$('popup'))document.body.insertAdjacentHTML('beforeend','<dialog id="popup" aria-labelledby="popTitle"></dialog>')
 const d=$('popup')
 if(d.open)d.close()
 d.className='';d.onchange=null;d.scrollTop=0
 d.innerHTML='<header><h2 id="popTitle">'+escapeText(title)+'</h2><div class="grow"></div>'+b('exit','Fermer','close')+'</header><section>'+body+'</section>'
 $('exit').onclick=()=>d.close()
 d.showModal()
 return d
}
function chooseModel(index){
 let [name,...types]=index==='all'?['Toutes les cartes',...models]:families[index]
 if(name==='ESP32'||index==='all')types.push('e22')
 const query=modelSearch($('search').value)
 if(query)types.sort((a,b)=>Number(modelSearch(catalog[b].name).includes(query))-Number(modelSearch(catalog[a].name).includes(query)))
 const d=popup(name,'<div class="modelGrid6">'+types.map(t=>`<button class="model" data-model="${t}">${thumbnail(t)}<span>${catalog[t].name}<small>${dataSheets[t]}</small></span>${icon('plus')}</button>`).join('')+
 '</div><p>Choisis un modèle à ajouter. Les programmes secondaires se règlent dans Atelier. Profils GPIO simplifiés, sans système d’exploitation.</p>')
 d.classList.add('wide','catalog6')
 d.querySelector('section').insertAdjacentHTML('beforeend',action('compare','Comparer les modèles','layers'))
 $('compare').onclick=()=>boardBrowser(types.find(t=>models.includes(t)))
 d.querySelector('section').insertAdjacentHTML('afterbegin','<div class="pickerModes">'+action('addOnly','Ajouter au montage')+action('asProject','Nouveau projet')+'<label class="find6"><input id="filter6" type="search" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Filtrer les modèles" placeholder="Rechercher un modèle…"><span role="status" id="matches6"></span></label></div>')
 const filter=$('filter6')
 filter.oninput=()=>{
 const q=modelSearch(filter.value)
 let n=0
 for(const el of d.querySelectorAll('.model')){
 el.hidden=!modelSearch(catalog[el.dataset.model].name).includes(q)
 if(!el.hidden)n++
 }
 $('matches6').textContent=n?n+' modèle'+(n>1?'s':''):'Aucun modèle'
 }
 filter.onkeydown=e=>{
 if(e.key==='Enter')d.querySelector('.model:not([hidden])')?.click()
 }
 filter.oninput()
 let fresh=false
 function refreshMode(){
 $('addOnly').classList.toggle('chosen',!fresh)
 $('asProject').classList.toggle('chosen',fresh)
 }
 $('addOnly').onclick=()=>{fresh=false;refreshMode()}
 $('asProject').onclick=()=>{fresh=true;refreshMode()}
 refreshMode()
 d.querySelectorAll('.model').forEach(el=>el.onclick=()=>{
 if(fresh)return languagePicker(el.dataset.model)
 d.close()
 add(el.dataset.model)
 })
}
function showController(){
 const p=controller()
 $('board').innerHTML=icon('chip')+(p?catalog[p.type].name:'Aucune carte')
}
