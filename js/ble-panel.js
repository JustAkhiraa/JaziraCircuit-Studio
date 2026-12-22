// Écran « Bluetooth et téléphone virtuel » : cartes, téléphone, liaison texte, objets voisins et échanges. La logique est dans ble.js et ble-phone.js.
const blePanelView={hex:new Set(),texts:new Map()}
const bleLan=()=>vm&&typeof io!=='undefined'?io?.lan:null
// Un repère qui ne change que si la structure change : les champs et le bouton touché restent en place.
const bleLive=(id,key,html,bind)=>live6(id,el=>{const k=key();if(el.dataset.key!==k){el.dataset.key=k;el.innerHTML=html();bind?.(el)}})
const bleSet=(id,text,cls)=>{const el=$(id);if(!el)return;if(el.textContent!==text)el.textContent=text;if(cls!=null&&el.className!==cls)el.className=cls}
const bleButton=(id,text)=>{const s=$(id)?.querySelector('span');if(s&&s.textContent!==text)s.textContent=text}
const bleCards=()=>[...(bleLan()?.ble?.nodes.values()||[])].filter(n=>part(n.owner))
function bleCardState(n){
 const on=n.links.filter(l=>l.peer===n),out=n.links.filter(l=>l.central===n)
 return [n.adv?'S’annonce'+(n.adv.connectable?'':', sans connexion possible'):'',n.scan?'Cherche des appareils':'',on.length?on.length+' appareil'+(on.length>1?'s':'')+' relié'+(on.length>1?'s':''):'',out.length?'Reliée à '+out.map(l=>bleWho(l.peer)).join(', '):''].filter(Boolean).join(' · ')||'Allumée, au repos'
}
const bleWatts=v=>v>-55?'tout près':v>-62?'proche':'plus loin'
function blePanel(){
 panel('Bluetooth et téléphone virtuel',note('Un téléphone virtuel cherche tes cartes, lit leurs valeurs et leur envoie des ordres. Rien ne sort de la page : ton vrai téléphone ne verra pas ces cartes.')+
  '<div class="anTools">'+action('bpRun','Démarrer','play','primary')+action('bpExamples','Exemples','book')+'</div>'+
  '<h3>Cartes</h3><div id="bpCards"></div>'+
  '<h3>Téléphone</h3><div class="anTools">'+action('bpScan','Chercher','search')+action('bpFar','Éloigner','move')+action('bpLeave','Se déconnecter','close')+'</div><p id="bpSaid" role="status"></p><div id="bpFound" class="bpList"></div><div id="bpServices" class="bpList"></div>'+
  '<div id="bpSerial" class="bpList"></div>'+
  '<h3>Objets voisins</h3>'+note('Des appareils fictifs, pour essayer un programme qui cherche ou qui se connecte. Ils sont là au prochain démarrage.')+
  '<div class="bpList">'+Object.entries(bleObjects).map(([k,o])=>'<section class="netCard"><div><strong>'+esc(o.name)+'</strong><p>'+esc(o.text)+'</p></div>'+check('bpObj_'+k,'Présent',netConfig().ble?.includes(k))+'</section>').join('')+'</div>'+
  '<h3>Échanges</h3><div id="bpLog" class="netScroll" tabindex="0" role="log" aria-label="Échanges Bluetooth"></div>'+
  '<details><summary>Ce qui n’est pas simulé</summary>'+note('L’appairage, le chiffrement, les adresses privées, les annonces étendues, le mesh, les manettes et l’audio. En MicroPython, la bibliothèque aioble n’est pas imitée.')+note('Les durées sont calculées avec les intervalles de la norme : une liaison échange toutes les 40 à 45 ms. Elles n’ont pas encore été comparées à une vraie carte.')+'</details>',true)
 const go=f=>{const lan=bleLan();if(!lan)return notice('Démarre d’abord la simulation.');lan.run(vm.now);f(lan,phoneOf(lan),vm.now)}
 $('bpRun').onclick=()=>$('run').click()
 $('bpExamples').onclick=()=>exampleGallery('bluetooth')
 live6('bpRun',el=>{const text=running?'Pause':vm?'Reprendre':'Démarrer';if(el.dataset.t!==text){el.dataset.t=text;el.innerHTML=icon(running?'pause':'play')+'<span>'+text+'</span>'}})
 netLive('bpCards',()=>{
  if(!vm)return note('Démarre la simulation pour voir les cartes qui emploient le Bluetooth.')
  const list=bleCards(),serial=phoneCards(bleLan())
  if(!list.length&&!serial.length)return note('Aucun programme n’a encore allumé le Bluetooth. Ouvre un exemple, ou appelle BLEDevice::init("nom").')
  return '<div class="bpList">'+list.map(n=>'<section class="netCard"><div><strong>'+esc(partLabel(part(n.owner)))+(n.name?' · « '+esc(n.name)+' »':'')+'</strong><p>'+esc(bleCardState(n))+'</p><p><code>'+esc(n.mac)+'</code></p>'+[...n.notes].map(t=>'<p class="warn">'+esc(t)+'</p>').join('')+'</div></section>').join('')+
   serial.map(s=>'<section class="netCard"><div><strong>'+esc(partLabel(part(s.owner))+' · « '+s.name+' »')+'</strong><p>Bluetooth classique (BluetoothSerial)'+(s.link?' · reliée à '+esc(s.link.with.name):'')+'</p></div></section>').join('')+'</div>'
 })
 $('bpScan').onclick=()=>go((lan,p,t)=>phoneScan(lan,t))
 $('bpLeave').onclick=()=>go((lan,p,t)=>phoneLeave(lan,t))
 $('bpFar').onclick=()=>go((lan,p,t)=>{const was=p.node.far;bleFar(lan,p.node,!was,t);notice(was?'Le téléphone est revenu près de la carte.':'Le téléphone s’éloigne. Une liaison muette est perdue après 4 secondes.')})
 live6('bpSaid',el=>{
  const lan=bleLan(),p=lan?.ble?.nodes.get(phoneOwner)?.phone
  $('bpScan').disabled=$('bpFar').disabled=!vm;$('bpLeave').disabled=!p?.link
  bleButton('bpScan',p?.node.scan?'Arrêter la recherche':'Chercher');bleButton('bpFar',p?.node.far?'Rapprocher':'Éloigner')
  const text=!vm?'La simulation est arrêtée.':p?.link?'Relié à « '+bleWho(p.link.peer)+' ». Paquets de '+p.link.mtu+' octets.'+(p.said?' '+p.said:''):p?.said||(p?.node.scan?p.found.size?'':'Recherche en cours…':p?.found.size?'Recherche arrêtée.':'Appuie sur Chercher.')
  if(el.textContent!==text)el.textContent=text
 })
 // Appareils trouvés. La puissance change à chaque annonce, la liste non.
 const found=()=>{const p=bleLan()?.ble?.nodes.get(phoneOwner)?.phone;return p&&!p.link?[...p.found.values()]:[]}
 bleLive('bpFound',()=>found().map(f=>f.mac+f.name+f.connectable).join('|'),()=>found().map((f,i)=>'<section class="netCard"><div><strong>'+esc(f.name||'Sans nom')+'</strong><p id="bpSeen'+i+'"></p><p><code>'+esc(f.mac)+'</code>'+(f.uuids.length?' · '+f.uuids.map(u=>esc(bleNamed(u))).join(', '):'')+(f.maker?' · données du fabricant <code>'+esc(bleHex(f.maker))+'</code>':'')+'</p></div>'+(f.connectable?b('bpJoin'+i,'Se connecter à '+(f.name||f.mac),'link','Se connecter'):'<p>Sans connexion</p>')+'</section>').join(''),
  ()=>found().forEach((f,i)=>{if($('bpJoin'+i))$('bpJoin'+i).onclick=()=>go((lan,p,t)=>phoneConnect(lan,f.mac,t))}))
 live6('bpFound',()=>found().forEach((f,i)=>bleSet('bpSeen'+i,f.rssi+' dBm, '+bleWatts(f.rssi)+' · '+f.count+' annonce'+(f.count>1?'s':'')+' reçue'+(f.count>1?'s':''))))
 // Services de l'appareil relié.
 const services=()=>{const p=bleLan()?.ble?.nodes.get(phoneOwner)?.phone;return p?.link?p.services:[]},chars=()=>services().flatMap(s=>s.chars)
 const rights=p=>[[2,'lecture'],[4,'écriture sans accusé'],[8,'écriture'],[16,'notification'],[32,'indication']].filter(([k])=>p&k).map(([,t])=>t).join(', ')
 bleLive('bpServices',()=>services().map(s=>s.uuid.text+s.chars.map(c=>c.handle+':'+c.props)).join('|'),()=>services().map(s=>'<section class="bpService"><h4>'+esc(bleNamed(s.uuid))+' <code>'+esc(bleShort(s.uuid))+'</code></h4>'+s.chars.map(c=>{
  const h=c.handle,name=c.note?bleText(c.note.value):bleNamed(c.uuid)
  return '<div class="netCard bpChar"><div><strong>'+esc(name)+'</strong><p><code>'+esc(bleShort(c.uuid))+'</code> · '+esc(rights(c.props))+'</p><p id="bpVal'+h+'" class="bpValue"></p><p id="bpMsg'+h+'"></p></div><div class="anTools">'+
   (c.props&2?b('bpRead'+h,'Lire '+name,'eye','Lire'):'')+(c.props&48?b('bpSub'+h,'Suivre '+name,'bell','S’abonner'):'')+'</div>'+
   (c.props&12?'<div class="pair bpWrite">'+input('bpText'+h,'Valeur à envoyer',blePanelView.texts.get(c.uuid.text)||'','text','maxlength="512" autocomplete="off" autocapitalize="off" spellcheck="false"')+check('bpHex'+h,'Octets (01 FF)',blePanelView.hex.has(c.uuid.text))+b('bpSend'+h,'Envoyer à '+name,'serial','Envoyer')+'</div>':'')+'</div>'}).join('')+'</section>').join(''),
  ()=>chars().forEach(c=>{
   const h=c.handle,key=c.uuid.text
   if($('bpRead'+h))$('bpRead'+h).onclick=()=>go((lan,p,t)=>phoneRead(lan,h,t))
   if($('bpSub'+h))$('bpSub'+h).onclick=()=>go((lan,p,t)=>phoneFollow(lan,h,t))
   if(!$('bpSend'+h))return
   const send=()=>{blePanelView.texts.set(key,val('bpText'+h));let bytes;try{bytes=phoneBytes(val('bpText'+h),$('bpHex'+h).checked)}catch(e){return notice(e.message)}go((lan,p,t)=>phoneWrite(lan,h,bytes,t))}
   $('bpSend'+h).onclick=send;$('bpText'+h).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();send()}}
   $('bpHex'+h).onchange=()=>blePanelView.hex[$('bpHex'+h).checked?'add':'delete'](key)
  }))
 live6('bpServices',()=>chars().forEach(c=>{
  const h=c.handle,mean=c.value?bleMeaning(c.uuid,c.value):''
  bleSet('bpVal'+h,c.value?(mean?mean+' · ':'')+bleShow(c.value)+(c.count?' · '+c.count+' reçue'+(c.count>1?'s':''):''):'')
  bleSet('bpMsg'+h,c.error||c.sent||'',c.error||/^Refusé/.test(c.sent||'')?'warn':'');bleButton('bpSub'+h,c.follow?'Se désabonner':'S’abonner')
 }))
 // Bluetooth classique : un terminal texte.
 const lines=()=>{const p=bleLan()?.ble?.nodes.get(phoneOwner)?.phone;return p?.serial},cards=()=>bleLan()?phoneCards(bleLan()):[]
 bleLive('bpSerial',()=>cards().map(s=>s.owner+s.name).join('|'),()=>cards().length?'<h3>Liaison texte (Bluetooth classique)</h3>'+cards().map((s,i)=>'<section class="netCard"><div><strong>'+esc(s.name)+'</strong><p id="bpPair'+i+'"></p></div>'+action('bpLink'+i,'Relier','link')+'</section>').join('')+'<div class="pair bpWrite">'+input('bpSay','Message','','text','maxlength="500" autocomplete="off"')+action('bpSayGo','Envoyer','serial')+'</div><div id="bpTalk" class="netScroll" tabindex="0" role="log" aria-label="Messages reçus"></div>':'',
  ()=>{
   cards().forEach((s,i)=>$('bpLink'+i).onclick=()=>go((lan,p,t)=>{if(p.serial.link?.with===s)phoneUnpair(lan,t);else if(p.serial.link)notice('Le téléphone est déjà relié à une autre carte.');else phonePair(lan,s.owner,t)}))
   if(!$('bpSayGo'))return
   const say=()=>{const text=val('bpSay');if(!text)return;go((lan,p,t)=>{if(!p.serial.link)return notice('Relie d’abord le téléphone à la carte.');phoneSay(lan,text+'\n',t);$('bpSay').value=''})}
   $('bpSayGo').onclick=say;$('bpSay').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();say()}}
  })
 live6('bpSerial',()=>{
  const mine=lines();cards().forEach((s,i)=>{const on=mine?.link?.with===s;bleSet('bpPair'+i,on?'Relié au téléphone':s.link?'Relié à « '+s.link.with.name+' »':'Libre');bleButton('bpLink'+i,on?'Couper':'Relier')})
  const box=$('bpTalk');if(!box)return
  const text=(mine?.lines||[]).map(l=>(l.mine?'→ ':'')+l.text).join('').slice(-6000);if(box.textContent!==text){box.textContent=text;box.scrollTop=box.scrollHeight}
 })
 for(const k of Object.keys(bleObjects))$('bpObj_'+k).onchange=()=>{
  const list=cleanObjects(Object.keys(bleObjects).filter(x=>$('bpObj_'+x).checked))
  lab.net={...(lab.net||{}),ble:list};if(!list.length)delete lab.net.ble
  save();notice(vm?'Pris en compte au prochain démarrage : arrête la simulation, puis relance.':'Objets voisins enregistrés.')
 }
 netLive('bpLog',()=>{const l=(bleLan()?.journal||[]).filter(e=>/^Bluetooth/.test(e.proto)).slice(-60).reverse();return l.length?'<ul class="netList">'+l.map(e=>'<li class="'+(e.error?'warn':'')+'"><b>'+esc(netTime(e.t))+'</b> '+esc([netName(e.owner),e.what,e.dest&&'vers '+e.dest,e.error||e.status].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>':note('Rien pour l’instant.')})
}
register('Simulation','Bluetooth et téléphone virtuel',()=>blePanel(),'phone','bluetooth ble gatt service caractéristique notification téléphone annonce balise uuid bluetoothserial smartphone')
