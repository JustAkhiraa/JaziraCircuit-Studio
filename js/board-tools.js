let profiles=readStore('ocs-profiles',[])
const aliases={esp:'WROOM 32 30 pins',esp38:'WROOM 32 38 pins',uno:'ATmega328P R3',nano:'ATmega328P',pico:'RP2040',picow:'RP2040 WiFi',pi4:'BCM2711',pi5:'BCM2712',orange3:'H618',orange5:'RK3588S',banana0:'BPI M2 Zero',berry:'BPI M2 Berry',bone:'BBB P8',green:'BBG P8',delta:'3 Delta',latte:'V1'}
const sourceLinks=[
 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html',
 'https://docs.arduino.cc/hardware/uno-rev3/',
 'https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html',
 'https://deepbluembedded.com/orange-pi-5-pinout-datasheet-schematic/',
 'https://docs.banana-pi.org/en/BPI-M2_Berry/BananaPi_BPI-M2_Berry',
 'https://docs.beagleboard.org/boards/beaglebone/black/ch07.html',
 'https://docs.lattepanda.com/content/IO_Playability/Blink/'
]
function validateProfile(d){
 const safe=s=>typeof s==='string'&&/^[a-zA-Z0-9 _.-]{1,34}$/.test(s)
 if(!safe(d.name)||!/^custom[0-9a-f]{12}$/.test(d.type)||!Array.isArray(d.pins)||!d.pins.length||d.pins.length>100)throw Error('Profil incorrect. Utilise le format proposé.')
 const list=d.pins.map((pin,i)=>{
 if(!safe(pin.label)||![pin.x,pin.y].every(n=>Number.isInteger(n)&&n>=10&&n<=720))throw Error('Vérifie les coordonnées et le nom de la broche '+(i+1))
 const label=pin.label
 return {id:'h'+i,x:pin.x,y:pin.y,label,name:label,num:pinNumber(label)}
 })
 return {type:d.type,name:d.name,pins:list}
}
function registerProfile(d){
 if(models.includes(d.type))return
 models.push(d.type);pins[d.type]=d.pins
 const dim=k=>Math.max(145,...d.pins.map(p=>p[k]))+30
 catalog[d.type]={name:d.name,box:'0 0 '+dim('x')+' '+dim('y')}
 dataSheets[d.type]=d.pins.length+' broches · profil local'
}
function importProfile(){
 const example={name:'Carte perso',pins:[{label:'GND',x:30,y:20},{label:'3V3',x:60,y:20},{label:'4',x:90,y:20}]}
 panel('Profil local',note('Coordonnées de 10 à 720. Utilise un numéro pour les GPIO et GND, 3V3 ou 5V pour les alimentations.')+input('profileFile','Charger un fichier JSON','','file','accept=".json"')+'<textarea id="profileText" rows="9" aria-label="Profil">'+esc(JSON.stringify(example,null,2))+'</textarea>'+action('accept','Ajouter à la bibliothèque','plus','primary'))
 $('profileFile').onchange=async e=>{const f=e.target.files[0];if(f&&f.size<30000)$('profileText').value=await f.text()}
 $('accept').onclick=()=>{
 try{
 const d=validateProfile({...JSON.parse(val('profileText')),type:'custom'+idFor().slice(1,13)})
 registerProfile(d);profiles.push(d);persist('ocs-profiles',profiles);list();boardBrowser(d.type)
 }catch{notice('Profil invalide. Vérifie le nom, les broches et les positions.')}
 }
}
function pinRole(p,t){
 if(['GND','AGND'].includes(p.label))return 'Masse'
 if(['5V','VIN','3V3','VBUS'].includes(p.label))return 'Alimentation'
 if(p.num==null)return 'Autre'
 return pinCan(t,p,'adc')?'Analogique':'GPIO'
}
// Liaisons simulées d'une carte, lues dans les tables du moteur : l'écran suit ce que le studio sait faire.
const simulatedRadios=t=>['GPIO','série',typeof wifiBoards!=='undefined'&&wifiBoards.has(t)&&'Wi-Fi',typeof bleBoards!=='undefined'&&bleBoards[t]&&'Bluetooth LE',typeof airBoards!=='undefined'&&airBoards.has(t)&&'Zigbee et Thread'].filter(Boolean).join(', ')
function boardBrowser(first=controller()?.type||'esp',replaceId=null){
 const menu=models.map(t=>[t,catalog[t].name])
 const favorite=readStore('ocs-fav',[])
 panel(replaceId?'Remplacer la carte':'Explorer les cartes',pair(input('filterBoards','Recherche ou processeur'),input('minimum','Entrées analogiques min.',0,'number','min="0" max="40"'))+
 pair(pick('modelA','Modèle',menu,first),pick('modelB','Comparer avec',menu,first==='uno'?'esp':'uno'))+
 '<div id="comparison"></div>'+pair(pick('pinGroup','Mettre en évidence',['Toutes','Masse','Alimentation','Analogique','GPIO','PWM','I²C','SPI','Liaison série','Tactile','À éviter']),pick('naming','Libellés',['Broche','Position','Code']))+
 '<div id="explore"></div><p id="pinReadout" role="status">Survole ou touche une broche.</p><div id="rewire"></div>'+
 pair(action('commitModel',replaceId?'Appliquer':'Ajouter','plus','primary'),action('star','Favori','save'),action('fresh','Exemple','code'),action('custom','Importer','download')),true)
 $('custom').onclick=importProfile
 function refresh(){
 const t=val('modelA'),other=val('modelB')
 if(!t){$('comparison').innerHTML=note('Aucun modèle correspondant.');$('explore').innerHTML='';$('commitModel').disabled=$('fresh').disabled=$('star').disabled=true;return}
 $('commitModel').disabled=$('fresh').disabled=$('star').disabled=false
 const desc=k=>{
 const list=pins[k]
 return [catalog[k].name,aliases[k]||'Personnalisé',list.length,['uno','nano','mega','tiny','latte','delta'].includes(k)?'5 V':'3,3 V',list.filter(p=>pinRole(p,k)==='Analogique').length,simulatedRadios(k),/Wi-Fi|Bluetooth|Zigbee/.test(simulatedRadios(k))?'PWM, ADC, durées des radios':'PWM, ADC',Object.hasOwn(linuxI2c,k)?'Système d’exploitation et USB absents':'USB absent']
 }
 const left=desc(t),right=desc(other)
 const family=families.findIndex(([, ...ids])=>ids.includes(t))
 const url=modelLinks[t]||(espModels[t]?'https://docs.espressif.com/projects/esp-dev-kits/en/latest/'+espModels[t][4]:({nano:'https://docs.arduino.cc/hardware/nano/',pi4:'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html',pi5:'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html',orange3:'https://uelectronics.com/wp-content/uploads/2026/01/OrangePi_Zero3_H618_user-manual_v1.3.pdf#page=134'})[t]||sourceLinks[family])
 $('comparison').innerHTML='<table>'+['Carte','Profil','Positions','Niveau','ADC repérées','Simulé','Simplifié','Limites'].map((l,i)=>`<tr><th>${l}</th><td>${esc(left[i])}</td><td>${esc(right[i])}</td></tr>`).join('')+'</table>'+(url?`<a href="${url}" target="_blank" rel="noopener noreferrer">Référence de la famille · en ligne</a>`:'')
 const highlight=p=>{
 const g=val('pinGroup')
 if(g==='Toutes'||pinRole(p,t)===g)return true
 return pinCan(t,p,({PWM:'pwm','I²C':'i2c',SPI:'spi','Liaison série':'uart',Tactile:'touch','À éviter':'garde'})[g])
 }
 const readable=(p,i)=>val('naming')==='Broche'?p.name:val('naming')==='Code'?pinInCode(t,p)||p.label:pinSpot(t,p)
 $('explore').innerHTML=`<svg viewBox="${catalog[t].box}" class="drawing">${boardShape(t)+pins[t].map((p,i)=>`<g data-index="${i}" style="cursor:pointer" opacity="${highlight(p)?1:.28}">${headerArt(p)}${dot(p.x,p.y,7,highlight(p)?'#7952ef':'#555')}${txt(p.x,p.y+2.6,String(readable(p,i)).length<=3?readable(p,i):i+1,7)}</g>`).join('')}</svg>`
 $('explore').onpointerover=$('explore').onclick=e=>{
 const i=e.target.closest('[data-index]')?.dataset.index,p=pins[t][i]
 if(p)$('pinReadout').textContent=readable(p,+i)+' · '+p.name+' · '+(pinJobs(t,p).map(j=>j.text).join(', ')||pinRole(p,t))
 }
 $('pinReadout').textContent='Survole ou touche une broche. Les positions suivent le dessin simulé.'
 $('star').classList.toggle('primary',favorite.includes(t))
 if(replaceId)replacement(part(replaceId),t)
 }
 $('filterBoards').oninput=$('minimum').oninput=()=>{
 $('modelA').innerHTML=options(menu.filter(([t,n])=>modelSearch(n+' '+(aliases[t]||'')).includes(modelSearch(val('filterBoards')))&&pins[t].filter(p=>pinRole(p,t)==='Analogique').length>=+val('minimum')))
 refresh()
 }
 for(const id of ['modelA','modelB','pinGroup','naming'])$(id).onchange=refresh
 $('star').onclick=()=>{
 const t=val('modelA'),i=favorite.indexOf(t)
 if(i<0)favorite.unshift(t);else favorite.splice(i,1)
 persist('ocs-fav',favorite);list();refresh()
 }
 if(!replaceId)$('commitModel').onclick=()=>{closePanel();add(val('modelA'))}
 $('fresh').onclick=()=>languagePicker(val('modelA'),'',true)
 refresh()
}
function replacement(p,type){
 const map=new Map()
 for(const w of wires)for(const ref of w.slice(0,2))if(ref.startsWith(p.id+':')){
 const old=pins[p.type].find(a=>a.id===ref.split(':')[1])
 const match=pins[type].find(a=>old.num!=null?a.num===old.num:old.label===a.label)
 map.set(ref,match?.id||'')
 }
 const menu=[['','À reconnecter'],...pins[type].map(a=>[a.id,a.name])]
 $('rewire').innerHTML=note('Vérifie chaque correspondance. Les fils sans destination seront retirés du montage. La version précédente sera conservée.')+
 [...map].map(([ref,id],i)=>pick('target'+i,pinLabel(ref),menu,id)).join('')
 $('commitModel').onclick=()=>{
 if(!checkpoint('Avant remplacement de '+catalog[p.type].name))return
 remember()
 let i=0
 for(const ref of map.keys())map.set(ref,val('target'+i++))
 wires=wires.filter(w=>w.slice(0,2).every(r=>!map.has(r)||map.get(r)))
 for(const w of wires)for(let k=0;k<2;k++)if(map.has(w[k]))w[k]=p.id+':'+map.get(w[k])
 p.type=type;closePanel();changed();centerAll()
 toast('Carte remplacée. Vérifie les numéros dans le code.')
 }
}
function exampleFor(t){
 const list=pins[t],pin=list.find(p=>p.num===4)||list.find(p=>p.num!=null),gnd=list.find(p=>p.label==='GND')
 if(!pin||!gnd)return notice('Ce modèle doit avoir un GPIO et une masse.')
 const src=`const int LED = ${pin.num};
void setup(){ pinMode(LED, OUTPUT); }
void loop(){
  digitalWrite(LED, HIGH);
  delay(500);
  digitalWrite(LED, LOW);
  delay(500);
}`
 copyProject({name:'Clignotement · '+catalog[t].name,profiles,parts:[{type:t,id:'cpu',x:90,y:65},{id:'R',type:'res',x:217,y:366,value:330},{id:'D',type:'led',x:360,y:350}],wires:[['cpu:'+pin.id,'R:1',2,[]],['R:2','D:A',0,[]],['D:K','cpu:'+gnd.id,1,[[470,366],[470,260]]]],code:src},'')
}
