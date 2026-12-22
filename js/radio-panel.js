// Écran « Zigbee et Thread » : pièces de la maison, appareils, centrale, objets voisins et échanges. La logique est dans radio154.js, zigbee.js et thread.js.
const airLan=()=>vm&&typeof io!=='undefined'?io?.lan:null
const airGo=f=>{const lan=airLan();if(!lan)return notice('Démarre d’abord la simulation.');lan.run(vm.now);f(lan,vm.now)}
function airSave(change){
 const air={...(lab.net?.air||{})};change(air);const clean=cleanAir(air)
 lab.net={...(lab.net||{})};if(clean)lab.net.air=clean;else delete lab.net.air
 save();return clean
}
// Appareils à montrer : ceux de la simulation, sinon ceux du projet.
function airList(){
 const lan=airLan();if(lan?.air?.nodes.size)return airNodes(lan).filter(n=>n.kind!=='carte'||part(n.owner))
 const cfg=netConfig().air||{},all=airObjects(),place=(o,d=0)=>cfg.places?.[o]??d
 return [...cfg.hub?[{owner:zbHubOwner,kind:'hub',name:'Centrale',place:place(zbHubOwner)}]:[],...(cfg.near||[]).map(k=>{const o=(k in zbObjects?'zigbee-':'thread-')+k;return {owner:o,kind:'objet',name:all[k].name,place:place(o,all[k].place)}}),
  ...parts.filter(p=>isBoard(p)&&airBoards.has(p.type)&&(p.active||p.enabled)).map(p=>({owner:p.id,kind:'carte',place:place(p.id)}))]
}
// État d'un appareil, en une phrase.
function airState(n){
 const z=n.zb,h=n.th,lan=airLan();if(!lan)return 'La simulation est arrêtée.'
 if(!n.up)return 'Éteint ou débranché'
 if(z){
  if(!z.net)return z.started?'Zigbee : cherche un réseau ouvert'+(z.why?' ('+z.why+')':''):z.role===0?'Zigbee : crée son réseau':'Zigbee : démarre'
  const path=n===z.net.coord?null:airPath(zbMembers(z.net),n,z.net.coord,zbRelay)
  return 'Zigbee : '+zbRoles[z.role]+', adresse '+airHex(z.short)+(n===z.net.coord?'':path?path.length>2?' · passe '+airRoute(path):' · liaison directe':' · plus aucun chemin vers le coordinateur')
 }
 if(h){
  if(!h.on)return h.data||n.kind==='carte'?'Thread : arrêté':'Attend qu’une carte crée un réseau Thread'
  if(!h.net)return 'Thread : cherche son réseau'
  const path=n===h.net.leader?null:airPath(thMembers(h.net),n,h.net.leader,thRelay)
  return 'Thread : '+thNames[h.role]+', adresse '+airHex(h.short)+(n===h.net.leader?'':path?path.length>2?' · passe '+airRoute(path):' · liaison directe':' · plus aucun chemin vers le leader')
 }
 return 'Allumé, radio au repos'
}
// Ce que montre un objet voisin fictif.
function airShown(n){
 if(n.kind!=='objet')return ''
 if(n.object==='lampeT')return n.lamp?'Lampe allumée ('+n.lamp+')':'Lampe éteinte'
 return (n.zb?.eps||[]).flatMap(ep=>Object.keys(ep.v).filter(k=>k!=='battery').map(k=>zbValues[k].name+' : '+zbShow(k,ep.v[k]))).join(' · ')
}
// Débrancher un objet voisin : plus de radio, mais il garde son réseau en mémoire.
function airPlug(lan,n,t){n.paused=!n.paused;n.up=!n.paused;airLog(lan,t,n,n.th?'Thread':'Zigbee',n.up?'Rebranché':'Débranché',{status:''})}
const airColor=v=>'#'+v.map(x=>(x&255).toString(16).padStart(2,'0')).join('')
function airPanel(){
 const cfg=netConfig().air||{},all=airObjects()
 panel('Zigbee et Thread',note('Deux réseaux maillés pour la maison, sur les ESP32-C6, H2 et C5. Un message passe d’appareil en appareil. Rien ne sort de la page.')+
  '<div class="anTools">'+action('apRun','Démarrer','play','primary')+action('apExamples','Exemples','book')+'</div>'+
  '<h3>Appareils dans la maison</h3>'+note('La radio passe d’une pièce à la pièce voisine, pas plus loin. Entre le salon et le jardin, il faut un relais dans le couloir.')+
  '<div id="apList" class="bpList"></div>'+
  '<h3>Centrale Zigbee</h3>'+check('apHub','Une centrale est en route dans la maison',!!cfg.hub)+note('Elle joue le rôle d’une box domotique : elle accueille ta carte, montre ses valeurs et lui envoie des ordres. Sans elle, une de tes cartes doit être le coordinateur.')+
  '<p id="apHubState" role="status"></p><div id="apSeen" class="bpList"></div>'+
  '<h3>Objets voisins</h3>'+note('Des appareils fictifs, pour essayer un programme. Ils sont là au prochain démarrage.')+
  '<div class="bpList">'+Object.entries(all).map(([k,o])=>'<section class="netCard"><div><strong>'+esc(o.name)+'</strong><p>'+(k in zbObjects?'Zigbee':'Thread')+' · '+esc(o.text)+'</p></div>'+check('apObj_'+k,'Présent',cfg.near?.includes(k))+'</section>').join('')+'</div>'+
  '<h3>Réseaux</h3><div id="apNets"></div>'+
  '<h3>Échanges</h3><div id="apLog" class="netScroll" tabindex="0" role="log" aria-label="Échanges Zigbee et Thread"></div>'+
  '<details><summary>Sur une vraie carte</summary>'+note('Zigbee et Thread demandent un ESP32-C6, H2 ou C5. Les autres ESP32 n’ont pas cette radio.')+note('Zigbee, dans l’IDE Arduino, menu Outils. Pour un simple objet : Zigbee mode « Zigbee ED (end device) » et Partition Scheme « Zigbee 4MB with spiffs ».')+note('Pour un coordinateur ou un routeur : Zigbee mode « Zigbee ZCZR (coordinator/router) » et Partition Scheme « Zigbee ZCZR 4MB with spiffs ».')+note('Thread n’a pas de réglage spécial. Une carte neuve garde l’ancien réseau dans sa mémoire : efface la mémoire si elle rejoint le mauvais.')+'</details>'+
  '<details><summary>Ce qui n’est pas simulé</summary>'+note('Zigbee : les groupes, les effets de lumière, la mise à jour à distance, l’heure, les volets, les ventilateurs, les compteurs électriques et les entrées analogiques.')+note('Thread : le routeur de bordure vers Internet, Matter, DTLS, la recherche de services (DNS-SD) et les fonctions brutes « ot… ».')+note('Le mode veille n’est pas simulé, ni en Zigbee ni en Thread. Il n’existe pas de module MicroPython imité pour ces deux réseaux.')+note('Les durées sont calculées avec les règles des normes. Elles n’ont pas été comparées à une vraie carte.')+'</details>',true)
 $('apRun').onclick=()=>$('run').click()
 $('apExamples').onclick=()=>exampleGallery()
 live6('apRun',el=>{const text=running?'Pause':vm?'Reprendre':'Démarrer';if(el.dataset.t!==text){el.dataset.t=text;el.innerHTML=icon(running?'pause':'play')+'<span>'+text+'</span>'}})
 // Appareils : la liste ne se refait que si un appareil arrive, part ou change de pièce.
 const list=()=>airList().slice().sort((a,b)=>a.place-b.place||airWho(a).localeCompare(airWho(b)))
 bleLive('apList',()=>JSON.stringify([!!airLan(),list().map(n=>[n.owner,n.place,n.kind,!!n.zb,n.up])]),()=>list().length?list().map((n,i)=>'<section class="netCard apNode"><div><strong>'+esc(airWho(n))+'</strong><p id="apState'+i+'"></p><p id="apShown'+i+'" class="bpValue"></p><div id="apNotes'+i+'"></div></div>'+
   (n.object==='bouton'&&n.up?b('apPress'+i,'Appuyer sur '+airWho(n),'touch','Appuyer'):'')+(n.kind==='objet'&&airLan()?b('apPlug'+i,(n.up?'Débrancher ':'Rebrancher ')+airWho(n),'power',n.up?'Débrancher':'Rebrancher'):'')+pick('apPlace'+i,'Pièce',airPlaces.map((p,k)=>[k,p]),n.place)+'</section>').join(''):note('Aucun appareil. Pose un ESP32-C6, ouvre un exemple, ou ajoute la centrale et des objets voisins.'),
  ()=>list().forEach((n,i)=>{
   $('apPlace'+i).onchange=e=>{const v=+e.target.value;airSave(a=>{a.places={...(a.places||{}),[n.owner]:v};const own=n.kind==='objet'?all[n.owner.replace(/^\w+-/,'')]?.place||0:0;if(v===0&&!own)delete a.places[n.owner]});if(airLan())airGo((lan,t)=>airMove(lan,n,v,t));notice(airWho(n)+' : '+airPlaces[v].toLowerCase()+'.')}
   if($('apPress'+i))$('apPress'+i).onclick=()=>airGo((lan,t)=>notice(zbPress(lan,n.zb.eps[0],'toggle',null,t)?'Ordre « basculer » envoyé.':'Ce bouton n’est relié à aucune lampe : il faut un réseau et un appareil qui accepte ses ordres.'))
   if($('apPlug'+i))$('apPlug'+i).onclick=()=>airGo((lan,t)=>airPlug(lan,n,t))
  }))
 live6('apList',()=>list().forEach((n,i)=>{
  bleSet('apState'+i,airState(n));bleSet('apShown'+i,airLan()?airShown(n):'')
  const box=$('apNotes'+i),html=[...(n.notes||[])].map(t=>'<p class="warn">'+esc(t)+'</p>').join('');if(box&&box.dataset.html!==html){box.dataset.html=html;box.innerHTML=html}
 }))
 $('apHub').onchange=()=>{airSave(a=>{if($('apHub').checked)a.hub=true;else delete a.hub});notice(vm?'Pris en compte au prochain démarrage : arrête la simulation, puis relance.':'Centrale enregistrée.')}
 // Centrale : appareils vus, valeurs et ordres.
 const hub=()=>airLan()?zbHubOf(airLan()):null,seen=()=>hub()?[...hub().seen.values()].filter(c=>c.node.zb):[]
 live6('apHubState',el=>{
  const h=hub(),net=h?.node.zb.net,left=net?Math.ceil((net.open-vm.now)/1000):0
  const text=!vm?'':!h?'Aucune centrale dans cette simulation.':'Canal '+net.channel+', numéro '+airHex(net.pan)+'. '+(left>0?'Réseau ouvert encore '+left+' s.':'Réseau fermé : un nouvel appareil ne peut pas entrer.')+(seen().length?'':' Aucun appareil pour le moment.')
  if(el.textContent!==text)el.textContent=text
 })
 const lamps=()=>seen().flatMap(c=>c.node.zb.eps.filter(ep=>zbHas(ep,'on')).map(ep=>({key:c.node.owner+':'+ep.number,name:airWho(c.node)+(c.node.zb.eps.length>1?' · point '+ep.number:'')})))
 bleLive('apSeen',()=>(hub()?'h':'')+seen().map(c=>c.node.owner+c.node.zb.eps.map(e=>e.number+e.cls)+[...c.values.keys()]).join('|')+'#'+lamps().length,()=>!hub()?'':'<div class="anTools">'+action('apOpen','Ouvrir le réseau 180 s','link')+action('apShut','Fermer le réseau','close')+'</div>'+seen().map((c,i)=>'<section class="bpService"><h4>'+esc(airWho(c.node))+'</h4><p id="apSaid'+i+'" role="status"></p>'+c.node.zb.eps.map((ep,k)=>{
   const id=i+'_'+k,kind=zbKinds[ep.cls],asks=kind?.asks||[],values=Object.keys(ep.v)
   return '<div class="netCard"><div><strong>'+esc(kind?.label||'Appareil')+'</strong><p>'+esc([ep.maker,ep.model].filter(Boolean).join(' · ')+' · point '+ep.number)+'</p><p id="apVal'+id+'" class="bpValue"></p></div>'+
    (zbHas(ep,'on')?'<div class="anTools">'+b('apOn'+id,'Allumer '+airWho(c.node),'sun','Allumer')+b('apOff'+id,'Éteindre '+airWho(c.node),'power','Éteindre')+'</div>':'')+
    (zbHas(ep,'level')?'<label class="apWide">Niveau<input type="range" id="apLevel'+id+'" min="0" max="254" value="'+(+ep.v.level||0)+'"></label>':'')+
    (zbHas(ep,'color')?'<label>Couleur<input type="color" id="apColor'+id+'" value="'+airColor(Array.isArray(ep.v.color)?ep.v.color:[255,255,255])+'"></label>':'')+
    (asks.includes('on')?pick('apRelay'+id,'Commande la lampe',[['','Aucune'],...lamps().map(l=>[l.key,l.name])],hub().relay.get(zbKeyOf(ep))||''):'')+
    (values.length?'<div class="anTools">'+b('apRead'+id,'Relire les valeurs de '+airWho(c.node),'rotate','Relire')+'</div>':'')+'</div>'
  }).join('')+'</section>').join(''),()=>{
   if($('apOpen'))$('apOpen').onclick=()=>airGo((lan,t)=>zbOpenNet(lan,hub().node,180,t))
   if($('apShut'))$('apShut').onclick=()=>airGo((lan,t)=>zbOpenNet(lan,hub().node,0,t))
   seen().forEach((c,i)=>c.node.zb.eps.forEach((ep,k)=>{
    const id=i+'_'+k,order=(o,v)=>airGo((lan,t)=>zbHubOrder(lan,hub(),c.node.owner,ep.number,o,v,t)),on=(name,event,run)=>{const el=$(name+id);if(el)el[event]=run}
    on('apOn','onclick',()=>order('on'));on('apOff','onclick',()=>order('off'))
    on('apLevel','onchange',e=>order('level',+e.target.value));on('apColor','onchange',e=>order('color',e.target.value.match(/\w\w/g).map(x=>parseInt(x,16))))
    on('apRelay','onchange',e=>{if(e.target.value)hub().relay.set(zbKeyOf(ep),e.target.value);else hub().relay.delete(zbKeyOf(ep))})
    on('apRead','onclick',()=>airGo((lan,t)=>{for(const key of Object.keys(ep.v))zbRead(lan,hub().node,{node:c.node,number:ep.number},key,t,(u,v)=>{if(v===undefined)c.said='Pas de réponse : trop loin, éteint ou sans relais.';else{zbHubValue(hub(),ep,key,v,u,true);c.said='Valeurs relues.'}})}))
   }))
  })
 live6('apSeen',()=>seen().forEach((c,i)=>{
  bleSet('apSaid'+i,c.said||'Vu '+(vm.now-c.last<2000?'à l’instant':'il y a '+Math.round((vm.now-c.last)/1000)+' s'),/^(?:Pas de|Ordre refusé)/.test(c.said)?'warn':'')
  c.node.zb.eps.forEach((ep,k)=>bleSet('apVal'+i+'_'+k,[...c.values.values()].filter(v=>v.ep===ep.number).map(v=>zbValues[v.key].name+' : '+zbShow(v.key,v.value)+(v.count?' ('+v.count+' rapport'+(v.count>1?'s':'')+')':'')).join(' · ')))
 }))
 for(const k of Object.keys(all))$('apObj_'+k).onchange=()=>{
  airSave(a=>{a.near=Object.keys(all).filter(x=>$('apObj_'+x).checked)})
  notice(vm?'Pris en compte au prochain démarrage : arrête la simulation, puis relance.':'Objets voisins enregistrés.')
 }
 netLive('apNets',()=>{
  const air=airLan()?.air;if(!air||!air.zb.length&&!air.th.length)return note(vm?'Aucun réseau pour le moment.':'Démarre la simulation pour voir les réseaux.')
  return '<div class="bpList">'+air.zb.map(n=>'<section class="netCard"><div><strong>Zigbee · canal '+n.channel+'</strong><p>Numéro <code>'+airHex(n.pan)+'</code> · coordinateur : '+esc(airWho(n.coord))+' · '+zbMembers(n).length+' appareil'+(zbMembers(n).length>1?'s':'')+'</p></div></section>').join('')+
   air.th.map(n=>'<section class="netCard"><div><strong>Thread · « '+esc(n.name)+' » · canal '+n.channel+'</strong><p>Numéro <code>'+airHex(n.pan)+'</code> · leader : '+esc(airWho(n.leader))+' · '+thMembers(n).length+' appareil'+(thMembers(n).length>1?'s':'')+'</p>'+thMembers(n).map(m=>'<p>'+esc(airWho(m))+' : <code>'+esc(ip6Text(thEid(m)))+'</code></p>').join('')+'</div></section>').join('')+'</div>'
 })
 netLive('apLog',()=>{const l=(airLan()?.journal||[]).filter(e=>/^(?:Zigbee|Thread)$/.test(e.proto)).slice(-60).reverse();return l.length?'<ul class="netList">'+l.map(e=>'<li class="'+(e.error?'warn':'')+'"><b>'+esc(netTime(e.t))+'</b> '+esc([netName(e.owner),e.what,e.dest&&'vers '+e.dest,e.error||e.status,e.ms>0&&e.ms<1000?e.ms.toLocaleString('fr-FR',{maximumFractionDigits:1})+' ms':''].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>':note('Aucun échange pour le moment.')})
}
register('Simulation','Zigbee et Thread',()=>airPanel(),'mesh','zigbee thread maillé mesh domotique centrale hub coordinateur routeur leader coap ipv6 802.15.4 openthread capteur lampe maison')
