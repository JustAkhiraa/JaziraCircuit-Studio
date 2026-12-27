// Consommation estimée d'une carte : temps passé dans chaque état, courant de la fiche du fabricant, durée d'une batterie.
// Courants typiques de la puce seule, à 25 °C. Le régulateur, la LED et la prise USB de la carte s'ajoutent. Aucun accès à la page.
// Sources : fiches Espressif ESP32 v5.3, S2 v1.9, S3 v2.2, C3 v2.5, C5 v1.5, C6 v1.6, H2 v1.3 ; Microchip DS40002061B et DS40002211A ; Raspberry Pi Pico et Pico 2.
// cpu : MHz → [en attente, en calcul] en mA. light, deep, rtc, touch : µA. rx et tx : radio en mA.
const powerChips={
 esp:{volt:3.3,cpu:{240:[30,68],160:[27,44],80:[20,31]},light:800,deep:10,touch:100,wifi:[100,240]},
 s2:{volt:3.3,cpu:{240:[20,23],160:[14,16],80:[10.5,12]},light:750,deep:25,touch:22,wifi:[63,310]},
 s3:{volt:3.3,cpu:{240:[32.9,51.2],160:[27.6,39.9],80:[22,28.4],40:[13.2,16.2]},light:240,deep:7,rtc:8,touch:18,wifi:[88,340],ble:[93,335]},
 c3:{volt:3.3,cpu:{160:[16,23],80:[13,17]},light:130,deep:5,wifi:[84,335]},
 c5:{volt:3.3,cpu:{240:[18,26],160:[15,20],80:[12,15],40:[8,10]},light:250,deep:12,wifi:[87,320],air:[78,null]},
 c6:{volt:3.3,cpu:{160:[17,27],80:[14,19]},light:180,deep:7,wifi:[78,354],ble:[71,null],air:[74,305]},
 h2:{volt:3.3,cpu:{96:[6,10],64:[5,8],48:[5,7],32:[3,4]},light:85,deep:7,ble:[24,140],air:[25,140]},
 // AVR à 16 MHz et 5 V : lu sur les courbes des fiches (figures 31-333, 31-338, 31-342 et 31-343 ; 32-2 et 32-7).
 m328:{volt:5,cpu:{16:[2.4,9.5]},down:.1,dog:6.5},
 m2560:{volt:5,cpu:{16:[5.4,20]},down:1,dog:5},
 // Carte Pico entière, mesurée sur VBUS. Son courant en marche n'est pas publié pour un programme simple.
 pico:{volt:5,whole:true,sleep:1300,dormant:800},
 pico2:{volt:5,whole:true,cpu:{150:[null,9.4]}}
}
const powerModels={...typeof sleepModels==='undefined'?{}:sleepModels,uno:'m328',nano:'m328',mega:'m2560',pico:'pico',picow:'pico',pico2:'pico2',pico2w:'pico2'}
const powerChip=model=>powerChips[powerModels[model||'esp']]||null
// États, dans l'ordre d'affichage : nom, puis explication courte.
const powerStates={run:['En marche','le programme calcule'],idle:['En attente','delay(), la puce patiente'],radio:['Radio allumée','écoute sans pause'],light:['Veille légère','mémoire gardée'],deep:['Veille profonde','presque tout est éteint'],nap:['Veille « idle »','minuteries en marche'],down:['Veille « power-down »','horloge arrêtée'],dormant:['Horloges arrêtées','réveil par une broche'],sleep:['Horloges ralenties','réveil par le temps']}
// Attentes où la puce se repose. Sur AVR, delay() tourne en rond : la puce calcule toujours.
const powerRests=new Set(['delay','sleep','vTaskDelay','asyncio'])
const powerNew=t=>({last:t,rest:0,ms:new Map(),links:new Set(),starts:1})
const powerOf=vm=>vm.power??=powerNew(vm.born||0)
const powerSpeed=vm=>{const c=powerChip(vm.model);if(!c?.cpu)return 0;const list=Object.keys(c.cpu).map(Number).sort((a,b)=>a-b),want=vm.mhz??list.at(-1);return list.find(f=>f>=want)??list.at(-1)}
function powerRest(vm,name,ms){if(powerRests.has(name)&&typeof sleepEsp==='function'&&sleepEsp(vm.model||'esp'))powerOf(vm).rest+=ms}
// Radios allumées en ce moment : wifi, ble, air (Zigbee et Thread).
function powerRadio(vm){
 const lan=vm.port?.lan,out=[];if(!lan||typeof netOwner!=='function')return out
 const me=netOwner(vm),st=lan.stations.get(me),ble=lan.ble?.nodes.get(me),air=lan.air?.nodes.get(me)
 if(st&&(st.started||st.soft))out.push('wifi')
 if(ble&&(ble.adv||ble.scan||ble.links.length))out.push('ble')
 if(air?.up&&!air.poll&&(air.zb||air.th))out.push('air')
 return out
}
// Range le temps écoulé depuis le dernier passage dans l'état où la carte se trouvait.
function powerMark(vm,t=vm.now,state=null){
 const pw=powerOf(vm),span=t-pw.last;if(span<=0)return
 pw.last=t
 const add=(key,ms)=>{if(ms>0)pw.ms.set(key,(pw.ms.get(key)||0)+ms)},s=vm.sleep
 if(state||s){const kind=state||s.power||(s.deep?'deep':'light');add(kind+'|'+(s?.level||0),span);return}
 const links=powerRadio(vm),speed=powerSpeed(vm),rest=Math.min(span,pw.rest);pw.rest-=rest
 for(const l of links)pw.links.add(l)
 if(links.length){add('radio|'+speed+'|'+links.join('+')+'|0',span-rest);add('radio|'+speed+'|'+links.join('+')+'|1',rest)}
 else{add('run|'+speed,span-rest);add('idle|'+speed,rest)}
}
// Courant d'un état en mA, ou null quand le fabricant ne le publie pas. « run » : mesure de l'utilisateur, à la place de la fiche.
function powerDraw(chip,key,run=null){
 const [state,a,links,rest]=key.split('|'),cpu=chip?.cpu?.[a]
 if(state==='run')return run??cpu?.[1]??null
 if(state==='idle')return run??cpu?.[0]??null
 if(state==='nap')return chip?.cpu?.[16]?.[0]??null
 if(state==='radio'){
  if(run!=null)return run
  const list=links.split('+').map(l=>chip?.[l]?.[0]).filter(v=>v!=null);if(!list.length||!cpu)return null
  return Math.max(...list)+(rest==='1'?0:cpu[1]-cpu[0])
 }
 const micro=state==='deep'?a==='touch'?chip?.touch:a==='rtc'?chip?.rtc??chip?.deep:chip?.deep:state==='light'?chip?.light:state==='down'?a==='dog'?chip?.dog:chip?.down:chip?.[state]
 return micro==null?null:micro/1000
}
// Bilan : une ligne par état, courant moyen, et durée d'une batterie. « extra » : le reste de la carte et les pièces, en mA.
function powerReport(vm,{cap=null,extra=0,run=null}={}){
 const chip=powerChip(vm.model),rows=new Map(),pw=vm.power;let total=0,charge=0,known=0
 for(const [key,ms] of pw?.ms||[]){
  const [state]=key.split('|'),ma=powerDraw(chip,key,run),r=rows.get(state)||{state,ms:0,charge:0,known:0};rows.set(state,r)
  r.ms+=ms;total+=ms;if(ma!=null){r.charge+=ma*ms;r.known+=ms;charge+=ma*ms;known+=ms}
 }
 const list=Object.keys(powerStates).filter(k=>rows.has(k)).map(k=>{const r=rows.get(k);return {...r,ma:r.known?r.charge/r.known:null,part:total?r.ms/total:0}})
 const whole=total>0&&known>=total*.999,mean=whole?charge/total+extra:null
 return {chip,rows:list,total,mean,extra,hours:cap&&mean>0?cap/mean:null,links:[...pw?.links||[]],silent:[...pw?.links||[]].filter(l=>!chip?.[l])}
}
// Courant lisible : µA sous 1 mA.
const powerText=ma=>ma==null?'non publié':ma<1?(ma*1000).toLocaleString('fr-FR',{maximumFractionDigits:ma<.01?1:0})+' µA':ma.toLocaleString('fr-FR',{maximumFractionDigits:ma<10?1:0})+' mA'
const powerSpan=h=>h>=24*730?Math.round(h/24/365.25).toLocaleString('fr-FR')+' ans':h>=24*60?Math.round(h/24/30.44)+' mois':h>=48?Math.floor(h/24)+' jours':h>=1?Math.floor(h)+' h '+Math.round(h%1*60)+' min':Math.round(h*60)+' min'
// Réglages du projet (lab.power) : capacité, reste de la carte, courant mesuré.
function cleanPower(p){
 if(!p||typeof p!=='object')return null
 const out={},num=(k,max)=>{const v=p[k];if(Number.isFinite(v)&&v>0)out[k]=Math.min(max,v)}
 num('cap',1e6);num('extra',1e5);num('run',1e4)
 return Object.keys(out).length?out:null
}
