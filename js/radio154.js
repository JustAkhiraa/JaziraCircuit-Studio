// Radio IEEE 802.15.4 simulée (point 48) : la radio commune à Zigbee et à Thread. Rien ne sort de la page.
// Elle porte la place de chaque appareil, le chemin d'un message de relais en relais et la durée d'une trame.
// Tout est daté avec lan.at(), comme le Wi-Fi et le Bluetooth : jamais de hasard, les mêmes réglages donnent le même résultat.
// Les durées sont calculées avec les règles de la norme (250 kbit/s). Elles n'ont pas été comparées à une vraie carte.

const airBoards=new Set(['c5','c6','xC6','h2','h21','h4','s31'])
// Puces que le cœur Arduino pour ESP32 3.3 ne propose pas encore : le studio les imite, une vraie carte demande ESP-IDF.
const airNoCore=new Set(['h21','h4','s31'])
// Trois pièces en ligne : la radio passe d'une pièce à la voisine, pas au-delà. « Dehors » : hors de portée de tous.
const airPlaces=['Salon','Couloir','Jardin','Dehors']
const airOut=3
const airExtra=48 // Octets d'enveloppe d'un message protégé : adresses, compteurs, contrôle.
const airTries=4  // Une trame sans accusé part quatre fois.

// Réglages du projet : lab.net.air = {hub, near, places}. Relus champ par champ à l'import.
function cleanAir(source){
 if(!source||typeof source!=='object')return null
 const out={},near=(Array.isArray(source.near)?source.near:[]).filter((k,i,all)=>typeof airObjects==='function'&&Object.hasOwn(airObjects(),k)&&all.indexOf(k)===i)
 if(source.hub)out.hub=true
 if(near.length)out.near=near
 const places=Object.entries(source.places&&typeof source.places==='object'?source.places:{}).filter(([k,v])=>/^[\w-]{1,80}$/.test(k)&&Number.isInteger(v)&&v>0&&v<=airOut).slice(0,40)
 if(places.length)out.places=Object.fromEntries(places)
 return Object.keys(out).length?out:null
}

// ── Appareils ──────────────────────────────────────────────────────────
const airOf=lan=>lan.air??={nodes:new Map(),zb:[],th:[]}
const airNodes=lan=>[...(lan.air?.nodes.values()||[])]
function airNode(lan,owner,kind='carte'){
 const air=airOf(lan);let n=air.nodes.get(owner)
 if(!n){
  const k=lan.stations.get(owner)?.n??lan.ble?.nodes.get(owner)?.n??++lan.macs
  const eui=[kind==='carte'?2:kind==='hub'?0x5a:0xc2,0x4a,0x5a,0xff,0xfe,0,k>>8&255,k&255]
  n={owner,kind,n:k,eui,name:'',place:lan.cfg.air?.places?.[owner]||0,up:true,events:[],notes:new Set(),zb:null,th:null}
  air.nodes.set(owner,n)
 }
 n.up=!n.paused&&!n.asleep
 return n
}
const airWho=n=>n.kind==='carte'?typeof part==='function'&&part(n.owner)&&typeof partLabel==='function'?partLabel(part(n.owner)):n.owner:n.name
const airEui=eui=>eui.map(b=>b.toString(16).padStart(2,'0')).join(':')
const airHex=(v,n=4)=>'0x'+(v>>>0).toString(16).padStart(n,'0')
const airTell=(node,t,run)=>{node.events.push({t,run});if(node.events.length>2000)node.events.splice(0,500)}
const airLog=(lan,t,node,proto,what,more={})=>log(lan,{t,owner:node.owner,proto,dest:'',what,...more})
// Un nombre entier fixé par la graine du réseau et par un nom.
const airDraw=(lan,key,from,to)=>from+Math.floor(netRandom(lan,'air|'+key)*(to-from+1))

// ── Portée, chemin et durée ────────────────────────────────────────────
const airReach=(a,b)=>a!==b&&a.up&&b.up&&a.place!==airOut&&b.place!==airOut&&Math.abs(a.place-b.place)<=1
function airRssi(lan,a,b){const [x,y]=[a.owner,b.owner].sort();let h=5;for(const c of x+'|'+y)h=h*31+c.charCodeAt(0)>>>0;return (a.place===b.place?-48:-74)-h%9}
const airLqi=rssi=>Math.max(0,Math.min(255,Math.round((rssi+100)*4.6)))
// Attente avant d'émettre (1,1 ms en moyenne), trame à 32 µs par octet, puis accusé.
const airTime=bytes=>1.12+(6+airExtra+bytes)*.032+.54
// Chemin le plus court entre deux appareils du même réseau. Seuls les relais (routeurs, coordinateur, leader) font suivre.
function airPath(members,from,to,relay){
 if(from===to)return [from]
 const back=new Map([[from,null]]),line=[from]
 while(line.length){
  const n=line.shift();if(n!==from&&!relay(n))continue
  for(const o of members){
   if(back.has(o)||!airReach(n,o))continue
   if(n===from&&!relay(from)&&!relay(o))continue // Un objet simple ne parle qu'à un relais.
   back.set(o,n);if(o===to){const path=[o];for(let k=n;k;k=back.get(k))path.unshift(k);return path}
   line.push(o)
  }
 }
 return null
}
// Après avoir parlé, l'objet interroge vite pendant une seconde (188 ms dans OpenThread) ; sinon, il suit son rythme.
function airPoll(to,t){
 const p=to.poll;if(!p)return t
 const every=t-(to.spoke??-Infinity)<1000?Math.min(188,p.every):p.every
 return p.from+Math.ceil(Math.max(0,t-p.from)/every)*every
}
// Envoi d'un message : run(t) à l'arrivée, fail(t) si personne n'accuse réception.
function airSend(lan,members,from,to,relay,bytes,t,run,fail){
 const path=airPath(members(),from,to,relay)
 if(!path){lan.at(t+airTries*airTime(bytes)+20,u=>fail?.(u));return null}
 // Un objet dont la radio dort garde son courrier chez son relais, jusqu'à sa prochaine question.
 from.spoke=t
 lan.at(airPoll(to,t+Math.max(1,path.length-1)*airTime(bytes)),u=>{if(to.up&&to.place!==airOut)run(u,path);else fail?.(u)})
 return path
}
// Une carte en veille explique mieux un silence qu'un chemin coupé.
const airWhy=(node,text)=>node?.asleep?'l’appareil est en veille':text
// Chemin en toutes lettres, pour l'écran : « Prise → Couloir → Centrale ».
const airRoute=path=>path?.length>2?'par '+path.slice(1,-1).map(airWho).join(' puis '):''

// ── Choix d'un canal ───────────────────────────────────────────────────
// Canaux 11 à 26. Le Wi-Fi occupe quatre canaux autour du sien : 1 gêne 11 à 14, 6 gêne 16 à 19, 11 gêne 21 à 24.
const airChannels=mask=>Array.from({length:16},(_,k)=>k+11).filter(c=>(mask>>>c)&1)
function airQuiet(lan,mask=0x07fff800){
 const busy=c=>[...lan.aps.values()].filter(a=>a.on&&Math.abs(c-10-a.channel)<=3).length+airNetworks(lan).filter(n=>n.channel===c).length*3
 return airChannels(mask).map(c=>({c,busy:busy(c)})).sort((a,b)=>a.busy-b.busy||a.c-b.c)[0]?.c??11
}
const airNetworks=lan=>[...(lan.air?.zb||[]),...(lan.air?.th||[])]

// ── Cartes ─────────────────────────────────────────────────────────────
function airCheck(vm,name){
 const type=vm.model||'c6'
 if(!airBoards.has(type))throw Error('Cette carte n’a pas la radio de '+name+' (IEEE 802.15.4). Choisis un ESP32-C6, un ESP32-H2 ou un ESP32-C5.')
 vm.net=true;const lan=lanOf(vm);lan.run(netClock(vm))
 const node=airNode(lan,netOwner(vm))
 if(airNoCore.has(type))node.notes.add('Le cœur Arduino pour ESP32 ne propose pas encore cette puce. Sur une vraie carte, il faut ESP-IDF, ou un ESP32-C6 ou H2.')
 return node
}
function airEvents(vm,until,out){
 const n=lanOf(vm).air?.nodes.get(netOwner(vm));if(!n)return
 for(let k=0;k<n.events.length;)if(n.events[k].t<=until)out.push({...n.events.splice(k,1)[0],ble:true});else k++
}
// Une fonction du programme appelée par la radio : elle va jusqu'au bout sans rendre la main.
function airCall(vm,name,args){if(!name)return;const g=vm.flow(String(name),args);let n=0;while(!g.next().done)if(vm.sleep?.deep||vm.restart)return;else if(++n>20000)throw Error('Boucle trop longue dans '+name+'().')}
function airBusy(vm,op,name){if(vm.inEvent)throw Error(op+'() attend une réponse de la radio. Elle bloque la vraie carte dans une fonction appelée par '+name+'. Note ce qu’il faut faire dans une variable, puis fais-le dans loop().')}
// Carte éteinte ou redémarrée. Le réseau rejoint reste noté dans la mémoire de la carte.
function airOff(lan,owner,t){
 const n=lan.air?.nodes.get(owner);if(!n)return
 n.events=[];n.up=false;n.paused=false
 if(typeof zbOff==='function')zbOff(lan,n,t)
 if(typeof thOff==='function')thOff(lan,n,t)
}
function airMove(lan,node,place,t){
 if(node.place===place)return
 node.place=place;airLog(lan,t,node,node.th?.on?'Thread':'Zigbee','Déplacement',{status:airPlaces[place].toLowerCase()})
}
// Objets globaux des bibliothèques : Zigbee, OThread… Ils existent sans être déclarés.
const airGlobals={Zigbee:'ZigbeeCore',OThread:'OpenThread',OThreadCLI:'OpenThreadCLI',OThreadScan:'OThreadScanClass',OThreadCoAPServer:'OThreadCoAPServerClass',OThreadCoAP:'OThreadCoAP'}
const airObject=(vm,name)=>(vm.airObjects??={})[name]??=netNew(airGlobals[name])
// Constantes de compilation : dans l'IDE Arduino, elles viennent du menu Outils, « Zigbee mode ».
function airDefines(source){
 const out={}
 if(/\bZigbee\.h\b/.test(source))Object.assign(out,/\bZIGBEE_(?:COORDINATOR|ROUTER|DEFAULT_COORDINATOR_CONFIG|DEFAULT_ROUTER_CONFIG)\b/.test(source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,''))?{ZIGBEE_MODE_ZCZR:1}:{ZIGBEE_MODE_ED:1})
 return out
}
