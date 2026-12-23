// Écran Réseau (points 72 à 80) : cartes, conditions et scénario, services de test, journal des échanges.
let netView={tab:'cartes',visit:null,socket:null,ws:{port:80,path:'/ws',text:''},filter:'',draft:{do:'wifi',target:'',value:'',for:5000,at:5000}}
const netLan=()=>typeof io!=='undefined'?io?.lan:null
const netCfg=()=>{const c=netConfig();return lab.net={...(lab.net||{}),delay:c.delay,jitter:c.jitter,loss:c.loss,seed:c.seed,dhcp:c.dhcp,events:c.events,http:structuredClone(c.http),mqtt:structuredClone(c.mqtt),saved:c.saved}}
// Les réglages changés pendant la simulation agissent tout de suite.
function netApply(){
 save();const lan=netLan();if(!lan||!vm)return
 const old=lan.cfg;lan.cfg=netConfig();lan.cfg.seed=old.seed;recompute(lan,vm.now)
}
const netName=owner=>owner==='visiteur'?'Studio':owner==='telephone'?'Téléphone':owner==='centrale'?'Centrale':typeof owner==='string'&&airObjects()[owner.replace(/^(?:zigbee|thread)-/,'')]&&/^(?:zigbee|thread)-/.test(owner)?airObjects()[owner.replace(/^(?:zigbee|thread)-/,'')].name:owner?.startsWith?.('objet-')?bleObjects[owner.slice(6)]?.name||owner:owner?part(owner)?partLabel(part(owner)):owner:'Réseau'
const wifiOf=p=>isBoard(p)&&wifiBoards.has(p.type)
const netTime=t=>traceTime(Math.max(0,t))
const netStates={off:'Wi-Fi éteint',idle:'Non reliée',search:'Cherche le réseau',auth:'Vérifie la clé',dhcp:'Attend une adresse',failed:'Échec, nouvel essai',linked:'Reliée'}
function netState(owner){
 const s=netLan()?.stations.get(owner),p=part(owner)
 if(!vm)return 'Simulation arrêtée'
 if(p!==controller()&&!p.enabled)return 'Programme désactivé'
 if(!s)return 'Le programme n’utilise pas le Wi-Fi'
 const own=s.soft?'Crée « '+s.soft.ssid+' » ('+s.soft.net.gateway+')':'',cut=s.cut?' · liaison coupée':''
 if(s.phase==='linked')return 'Reliée à « '+s.ap.ssid+' » · '+s.ip+' · '+s.ap.rssi+' dBm'+cut+(own?' · '+own:'')
 return (own||netStates[s.phase]+(s.reason&&['search','failed'].includes(s.phase)?' ('+(wifiReasons[s.reason]||s.reason)+')':''))+cut
}
// Réseaux demandés par les programmes et absents du montage.
function missingNetworks(){
 const known=new Set([...parts.filter(p=>p.type==='wifi').map(p=>p.note||'MyNetwork')]);if(!known.size)known.add(openWifi)
 const list=findSecrets({files:{[activeFile]:code.value},parts:parts.filter(p=>p.enabled||p===controller()).map(p=>({id:p.id,source:p===controller()?'':p.source}))}),key=list.find(s=>s.label==='Clé Wi-Fi')?.value||''
 const soft=[...[code.value,...parts.map(p=>p.source||'')].join('\n').matchAll(/softAP\s*\(\s*"([^"]+)"/g)].map(m=>m[1])
 return list.filter(s=>s.kind==='reseau'&&!known.has(s.value)&&!soft.includes(s.value)&&!/^<</.test(s.value)).slice(0,3).map(s=>({ssid:s.value,key}))
}
function addNetwork(ssid,key){
 const box=parts.length?parts.map(p=>[p.x,p.y]):[[0,0]],x=Math.min(...box.map(b=>b[0])),y=Math.min(...box.map(b=>b[1]))-110
 remember();parts.push({id:idFor(),type:'wifi',x,y,rot:0,value:220,color:'#5848b5',note:String(ssid).slice(0,32),demoKey:String(key||'').slice(0,63),channel:6,enabled:true});changed()
}

function netPanel(tab=netView.tab){
 netView.tab=tab;netCfg()
 const tabs=[['cartes','Cartes'],['scenario','Conditions'],['services','Services'],['log','Échanges']]
 const d=panel('Réseau','<div class="netTabs" role="tablist">'+tabs.map(([k,t])=>'<button type="button" role="tab" id="ntTab_'+k+'" aria-selected="'+(k===tab)+'" class="'+(k===tab?'chosen':'')+'">'+t+'</button>').join('')+'<span class="anGap"></span><button type="button" id="ntRun"></button></div><div id="ntBody" role="tabpanel" aria-labelledby="ntTab_'+tab+'">'+({cartes:cardsHtml,scenario:scenarioHtml,services:servicesHtml,log:logHtml})[tab]()+'</div>',true)
 d.classList.add('xl');d.scrollTop=0
 for(const [k] of tabs)$('ntTab_'+k).onclick=()=>netPanel(k)
 d.querySelector('.netTabs').onkeydown=e=>{const i=tabs.findIndex(([k])=>k===tab),n=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:-1;if(tabs[n]){netPanel(tabs[n][0]);$('ntTab_'+tabs[n][0]).focus()}}
 $('ntRun').onclick=()=>$('run').click()
 live6('ntRun',el=>{const text=running?'Pause':vm?'Reprendre':'Démarrer';if(el.dataset.t!==text){el.dataset.t=text;el.innerHTML=icon(running?'pause':'play')+'<span>'+text+'</span>'}})
 ;({cartes:bindCards,scenario:bindScenario,services:bindServices,log:bindLog})[tab]()
}
// Un bloc vivant ne se réécrit que s'il change : la saisie et le défilement restent en place.
const netLive=(id,html,after)=>live6(id,el=>{const h=html();if(el.dataset.html!==h){el.dataset.html=h;el.innerHTML=h;after?.(el)}})

// ── Cartes ─────────────────────────────────────────────────────────────
function cardsHtml(){
 const boards=parts.filter(wifiOf),aps=parts.filter(p=>p.type==='wifi'),miss=missingNetworks()
 return miss.map((m,i)=>'<div class="netHint"><p>Le programme cherche « '+esc(m.ssid)+' ». Ce réseau n’est pas dans le montage.</p>'+action('ntAdd'+i,'Ajouter ce réseau','plus','primary')+'</div>').join('')+
  (boards.length?boards.map((p,i)=>'<section class="netCard"><div><strong>'+esc(partLabel(p))+'</strong><p id="ntSt'+i+'"></p></div><div class="anTools">'+action('ntCut'+i,'Couper son Wi-Fi','wifi')+action('ntBoot'+i,'Redémarrer','rotate')+action('ntLog'+i,'Moniteur série','code')+'</div><pre id="ntOut'+i+'" class="netOut" hidden></pre></section>').join(''):note('Aucune carte avec Wi-Fi dans ce montage. Ajoute un ESP32 ou un Raspberry Pi Pico W.'))+
  (parts.filter(isBoard).length>1?action('ntMulti','Programmes des autres cartes','code'):'')+
  '<h3>Points d’accès</h3>'+(aps.length?aps.map((p,i)=>'<section class="netCard"><div><strong>'+esc(p.note||'MyNetwork')+'</strong><p>Canal '+(p.channel||6)+' · '+(p.demoKey?'protégé par une clé':'ouvert')+'</p></div>'+check('ntAp'+i,'Allumé',p.enabled)+'</section>').join(''):note('Sans point d’accès dans le montage, le studio propose le réseau ouvert « '+openWifi+' », comme Wokwi.')+action('ntNew','Ajouter un point d’accès','plus'))+
  '<h3>Ouvrir une page servie par une carte</h3><div class="pair">'+(boards.length?pick('ntWho','Carte',boards.map(p=>[p.id,partLabel(p)]),netView.visit?.who||'')+input('ntPath','Page',netView.visit?.path||'/','text','spellcheck="false" autocapitalize="off"')+pick('ntMethod','Demande',['GET','POST'],netView.visit?.method||'GET')+action('ntGo','Demander','search','primary'):'')+'</div><div id="ntPage"></div>'+(boards.length?socketHtml(boards):'')+
  '<h3>Coupures et reprises</h3><div id="ntOutage"></div><h3>Événements Wi-Fi</h3><div id="ntWifi" class="netScroll" tabindex="0"></div>'
}
function bindCards(){
 bindSocket()
 const boards=parts.filter(wifiOf),aps=parts.filter(p=>p.type==='wifi')
 missingNetworks().forEach((m,i)=>$('ntAdd'+i).onclick=()=>{addNetwork(m.ssid,m.key);netPanel();notice('Réseau « '+m.ssid+' » ajouté au montage.')})
 if($('ntNew'))$('ntNew').onclick=()=>{addNetwork('Atelier','');netPanel();notice('Point d’accès « Atelier » ajouté. Change son nom et sa clé dans ses options.')}
 if($('ntMulti'))$('ntMulti').onclick=()=>multiPanel()
 aps.forEach((p,i)=>$('ntAp'+i).onchange=()=>{p.enabled=$('ntAp'+i).checked;save();render()})
 boards.forEach((p,i)=>{
  live6('ntSt'+i,el=>{const t=netState(p.id);if(el.textContent!==t)el.textContent=t;const s=netLan()?.stations.get(p.id),cut=$('ntCut'+i),span=cut?.querySelector('span');if(span){cut.disabled=!vm||!s;const w=s?.cut?'Rétablir son Wi-Fi':'Couper son Wi-Fi';if(span.textContent!==w)span.textContent=w};if($('ntBoot'+i))$('ntBoot'+i).disabled=!vm})
  $('ntCut'+i).onclick=()=>{
   const lan=netLan(),s=lan?.stations.get(p.id);if(!s)return
   if(s.cut){
    // La coupure en cours se termine maintenant, dans le scénario aussi.
    for(const e of lan.active.filter(e=>e.do==='carte'&&e.target===p.id)){const saved=lab.net.events.find(x=>x.id===e.id);if(saved)saved.for=Math.max(1,Math.round(vm.now-saved.at))}
    lan.active=lan.active.filter(e=>!(e.do==='carte'&&e.target===p.id));recompute(lan,vm.now);save()
   }else netNowEvent({do:'carte',target:p.id,value:0,for:0})
  }
  $('ntBoot'+i).onclick=()=>netNowEvent({do:'reset',target:p.id,value:0,for:0})
  $('ntLog'+i).onclick=()=>{$('ntOut'+i).hidden=!$('ntOut'+i).hidden;$('ntLog'+i).classList.toggle('chosen',!$('ntOut'+i).hidden)}
  live6('ntOut'+i,el=>{if(el.hidden)return;const m=p===controller()?vm:others.find(o=>o.p===p)?.run,t=(m?.log||[]).map(e=>e.text).join('').split('\n').slice(-14).join('\n').trim()||'Rien pour l’instant.';if(el.textContent!==t){el.textContent=t;el.scrollTop=el.scrollHeight}})
 })
 netLive('ntOutage',()=>{
  const rows=boards.flatMap(p=>netOutages(netLan()?.stations.get(p.id),vm?.now||0).map(o=>[esc(partLabel(p)),esc(netTime(o.from)),esc(wifiReasons[o.why]||'arrêt de la carte'),o.to==null?'<span class="warn">pas encore</span>':esc(netTime(o.to)),esc(netTime(o.ms))]))
  return rows.length?elTable(['Carte','Liaison perdue à','Cause','Reprise à','Durée'],rows):note(vm?'Aucune coupure. Essaie « Couper son Wi-Fi », ou un scénario dans Conditions.':'Lance la simulation pour les mesurer.')
 })
 netLive('ntWifi',()=>{const l=(netLan()?.wifi||[]).slice(-60).reverse();return l.length?'<ul class="netList">'+l.map(e=>'<li class="'+(e.kind==='cut'?'warn':e.kind==='ok'?'ok':'')+'"><b>'+esc(netTime(e.t))+'</b> '+esc((e.owner?netName(e.owner)+' · ':'')+e.text)+'</li>').join('')+'</ul>':note('Aucun événement.')})
 const ask=()=>{
  if(!vm)return notice('Démarre d’abord la simulation.')
  const path=val('ntPath').trim()||'/',method=val('ntMethod'),who=val('ntWho'),[p,q='']=path.split(/\?(.*)/s),lan=netLan()
  lan.stations.get(who)||station(lan,who)
  netView.visit={who,path,method,at:vm.now,r:netVisit(lan,who,method==='POST'?{path:p,method,body:q}:{path:path[0]==='/'?path:'/'+path,method},vm.now)}
  if(!running)notice('La simulation est en pause : reprends-la pour recevoir la page.')
 }
 if($('ntGo'))$('ntGo').onclick=ask
 if($('ntPath'))$('ntPath').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();ask()}}
 // Liens et formulaires de la page reçue : un bouton par action, puisque le cadre est inerte.
 $('ntPage').onclick=e=>{const k=e.target.closest('[data-go]');if(!k)return;$('ntPath').value=k.dataset.go;$('ntMethod').value=k.dataset.way;$('ntWho').value=netView.visit.who;ask()}
 netLive('ntPage',()=>{
  const v=netView.visit;if(!v)return ''
  if(v.r.state==='opening')return note(vm?'La carte n’a pas encore répondu…':'Simulation arrêtée.')
  if(v.r.state==='failed')return '<p class="warn">'+esc(v.r.error)+'</p>'
  // Redirection : un navigateur suit seul, dix fois au plus.
  const go=[301,302,303,307,308].includes(v.r.status)&&v.r.headers.find(([k])=>/^location$/i.test(k))?.[1]
  if(go&&(v.hops||0)<10&&vm){
   let to=null;try{const u=new URL(go,'http://carte'+(v.path[0]==='/'?v.path:'/'+v.path));if(u.host==='carte')to=u.pathname+u.search}catch{}
   if(to){netView.visit={who:v.who,path:to,method:'GET',at:vm.now,hops:(v.hops||0)+1,r:netVisit(netLan(),v.who,{path:to},vm.now)};return note('La carte renvoie vers '+to+'…')}
  }
  const html=/html/i.test(v.r.type),page=html?netAssets(v):null
  return '<p>Réponse <b>'+v.r.status+' '+esc(httpText[v.r.status]||'')+'</b> en '+esc(netTime(v.r.ms))+' · '+esc(v.r.type)+'</p>'+(html?'<iframe class="netPage" sandbox="" title="Page envoyée par la carte" srcdoc="'+esc(netFrame+page.body)+'"></iframe>'+page.list+netLinks(v.r.body,v.path)+'<details><summary>Texte reçu</summary><pre>'+esc(v.r.body)+'</pre></details>':'<pre>'+esc(v.r.body||'(vide)')+'</pre>')
 })
}
// ── WebSocket ouvert à la main vers une carte ──────────────────────────
function socketHtml(boards){
 const w=netView.ws
 return '<details class="netRoute" id="ntWs"'+(netView.socket?' open':'')+'><summary>Essayer un WebSocket servi par une carte</summary>'+note('Une page reçue s’affiche sans ses scripts. Ici, tu envoies et tu lis les messages à sa place.')+
  '<div class="pair">'+pick('ntWsWho','Carte',boards.map(p=>[p.id,partLabel(p)]),w.who||'')+input('ntWsPort','Port',w.port,'number','min="1" max="65535"')+input('ntWsPath','Adresse',w.path,'text','spellcheck="false" autocapitalize="off"')+action('ntWsGo','Ouvrir','play','primary')+'</div>'+
  '<div class="pair">'+input('ntWsText','Message',w.text,'text','spellcheck="false" autocapitalize="off" maxlength="2000"')+action('ntWsSend','Envoyer','serial')+'</div><p id="ntWsState" role="status"></p><div id="ntWsLog" class="netScroll" tabindex="0" aria-label="Messages du WebSocket"></div></details>'
}
function bindSocket(){
 if(!$('ntWsGo'))return
 const live=()=>netView.socket&&vm&&netView.socket.lan===netLan()?netView.socket:null
 $('ntWsGo').onclick=()=>{
  const s=live();if(s&&['open','opening'].includes(s.state)){s.close();return}
  if(!vm)return notice('Démarre d’abord la simulation.')
  const port=+val('ntWsPort'),path=val('ntWsPath').trim()||'/',who=val('ntWsWho')
  if(!Number.isInteger(port)||port<1||port>65535)return notice('Le port va de 1 à 65535.')
  Object.assign(netView.ws,{port,path:path[0]==='/'?path:'/'+path,who});netLan().stations.get(who)||station(netLan(),who)
  netView.socket=netSocket(netLan(),who,port,netView.ws.path.replace(/\s/g,'%20'),vm.now)
  if(!running)notice('La simulation est en pause : reprends-la pour ouvrir la liaison.')
 }
 const send=()=>{const text=val('ntWsText'),s=live();netView.ws.text=text;if(!s?.send(text))return notice('Ouvre d’abord la liaison.');if(!running)notice('La simulation est en pause : reprends-la pour recevoir la réponse.')}
 $('ntWsSend').onclick=send;$('ntWsText').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();send()}}
 live6('ntWsState',el=>{
  const s=live(),t=!s?(netView.socket?'La simulation a redémarré. Ouvre de nouveau la liaison.':'Fermé.'):({opening:'Ouverture…',open:'Ouvert.',closed:s.error||'Fermé.',failed:s.error})[s.state]
  if(el.textContent!==t)el.textContent=t
  const span=$('ntWsGo').querySelector('span'),word=s&&['open','opening'].includes(s.state)?'Fermer':'Ouvrir';if(span&&span.textContent!==word)span.textContent=word
 })
 netLive('ntWsLog',()=>{const l=(netView.socket?.log||[]).slice(-60).reverse();return l.length?'<ul class="netList">'+l.map(m=>'<li><b>'+esc(netTime(m.t))+'</b> '+(m.out?'envoyé · ':'reçu · ')+esc(String(m.text).slice(0,500))+'</li>').join('')+'</ul>':note('Aucun message.')})
}
// La page reçue ne charge rien d'extérieur : ni image, ni script, ni feuille de style distante. Ses liens restent inertes.
const netFrame='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><base target="_blank">'
// Feuilles de style et images de la carte : demandées une par une, comme un navigateur, puis posées dans la page.
function netAssets(v){
 const from=v.path[0]==='/'?v.path:'/'+v.path,find=doc=>[...doc.querySelectorAll('link[rel~="stylesheet"][href],img[src]')].slice(0,8)
 const full=h=>{try{const u=new URL(h,'http://carte'+from);return u.host==='carte'?u.pathname+u.search:null}catch{return null}},link=el=>full(el.getAttribute(el.tagName==='IMG'?'src':'href'))
 const read=()=>new DOMParser().parseFromString(v.r.body,'text/html')
 if(!v.assets)v.assets=[...new Set(find(read()).map(link).filter(Boolean))].map(path=>({path,r:null}))
 const lan=netLan(),next=v.assets.find(a=>!a.r||a.r.state==='opening')
 if(next&&!next.r&&lan&&vm)next.r=netVisit(lan,v.who,{path:next.path},vm.now)
 const list=v.assets.length?'<ul class="netList">'+v.assets.map(a=>'<li class="'+(a.r?.state==='done'&&a.r.status===200?'ok':a.r&&a.r.state!=='opening'?'warn':'')+'"><b>'+esc(a.path)+'</b>'+(!a.r||a.r.state==='opening'?'demandé…':a.r.state==='failed'?esc(a.r.error):a.r.status+' '+esc(httpText[a.r.status]||'')+' · '+esc(a.r.type||'sans type'))+'</li>').join('')+'</ul>':''
 if(next||!v.assets.length)return {body:v.r.body,list}
 if(v.dressed==null){
  const doc=read()
  for(const el of find(doc)){
   const r=v.assets.find(a=>a.path===link(el))?.r;if(r?.state!=='done'||r.status!==200)continue
   if(el.tagName==='IMG'){if(/^image\//.test(r.type)){const raw=/[^\x00-\xff]/.test(r.body)||/svg/.test(r.type)?rawBytes(r.body):r.body;el.setAttribute('src','data:'+r.type.split(';')[0]+';base64,'+base64(raw))}}
   else if(/css/.test(r.type)){const s=doc.createElement('style');s.textContent=r.body.replaceAll('</','<\\/');el.replaceWith(s)}
  }
  v.dressed=doc.documentElement.outerHTML
 }
 return {body:v.dressed,list}
}
function netLinks(html,from){
 const doc=new DOMParser().parseFromString(html,'text/html'),out=[],full=h=>{try{const u=new URL(h,'http://carte'+(from[0]==='/'?from:'/'+from));return u.host==='carte'?u.pathname+u.search:null}catch{return null}}
 for(const a of doc.querySelectorAll('a[href]')){const go=full(a.getAttribute('href'));if(go)out.push([go,'GET',a.textContent.trim()||go])}
 for(const f of doc.querySelectorAll('form')){
  const way=/post/i.test(f.getAttribute('method')||'')?'POST':'GET',go=full(f.getAttribute('action')||from),fields=[...f.querySelectorAll('[name]')].filter(i=>!['checkbox','radio'].includes(i.type)||i.hasAttribute('checked')).map(i=>encodeURIComponent(i.getAttribute('name'))+'='+encodeURIComponent(i.getAttribute('value')||i.textContent.trim()||'')).join('&')
  if(go)out.push([go.split('?')[0]+(fields?'?'+fields:''),way,'Envoyer le formulaire'])
 }
 return out.length?'<div class="pair netLinks">'+out.slice(0,12).map(([go,way,text])=>'<button type="button" data-go="'+esc(go)+'" data-way="'+way+'" title="'+esc(way+' '+go)+'">'+esc(text.slice(0,40))+'</button>').join('')+'</div>':''
}
// Une action faite à la main entre dans le scénario, à l'heure simulée : elle se rejoue au prochain lancement.
function netNowEvent(e){
 const cfg=netCfg(),lan=netLan(),live=lan&&vm,id='n'+(1+Math.max(0,...cfg.events.map(x=>+x.id?.slice(1)||0))),item={id,...e,at:live?Math.round(vm.now):0}
 if(cfg.events.length>=60)return notice('60 actions au plus dans un scénario.')
 lab.net.events=[...cfg.events,item];save()
 if(live){lan.cfg.events=lab.net.events;plan(lan,item);if(!running)$('run').click()}
 return item
}

// ── Conditions et scénario ─────────────────────────────────────────────
const netPresets=[
 ['Réseau coupé 10 s, puis rétabli',{events:[{do:'wifi',at:8000,for:10000}]}],
 ['Mauvais canal, puis retour',{events:[{do:'canal',at:8000,for:8000,value:11}]}],
 ['Clé changée, puis remise',{events:[{do:'cle',at:8000,for:15000,value:'autre-cle'}]}],
 ['Adresse lente (6 s)',{dhcp:{mode:'slow',wait:6000}}],
 ['Aucune adresse pendant 15 s',{events:[{do:'dhcp',at:0,for:15000,value:-1}]}],
 ['Réseau lent et bruité',{delay:250,jitter:200,loss:15}],
 ['Service HTTP arrêté 10 s',{events:[{do:'http',at:6000,for:10000}]}],
 ['Serveur MQTT arrêté 10 s',{events:[{do:'mqtt',at:6000,for:10000}]}]]
function eventText(e){
 const who=e.target?' · '+netName(e.target):['wifi','canal','cle'].includes(e.do)?' · tous les réseaux':'',v={canal:' : '+e.value,cle:' : nouvelle clé',dhcp:e.value<0?' : aucune réponse':' : après '+netTime(e.value),delai:' : '+netTime(e.value),perte:' : '+e.value+' %'}[e.do]||''
 return netActions[e.do]+who+v
}
const eventWhen=e=>'à '+netTime(e.at)+(e.do==='reset'?'':e.for?' pendant '+netTime(e.for):' jusqu’à la fin')
function scenarioHtml(){
 const c=netCfg(),d=netView.draft,boards=parts.filter(wifiOf),aps=parts.filter(p=>p.type==='wifi'),n=(id,label,v,extra='')=>input(id,label,v,'number','min="0" step="any" '+extra)
 const targets=['carte','reset'].includes(d.do)?(d.do==='reset'?parts.filter(isBoard):boards).map(p=>[p.id,partLabel(p)]):['wifi','canal','cle'].includes(d.do)?[['','Tous les réseaux'],...aps.map(p=>[p.id,p.note||'MyNetwork'])]:null
 if(targets&&!targets.some(t=>t[0]===d.target))d.target=targets[0]?.[0]??''
 return '<h3>Qualité du réseau</h3><div class="pair">'+n('ntDelay','Aller-retour (ms)',c.delay,'max="10000"')+n('ntJitter','Variation (ms)',c.jitter,'max="10000"')+n('ntLoss','Paquets perdus (%)',c.loss,'max="100"')+n('ntSeed','Tirage n°',c.seed,'max="1000000000"')+'</div>'+note('Le même tirage donne les mêmes pertes, au même endroit. Change son numéro pour un autre essai.')+
  '<h3>Attribution de l’adresse (DHCP)</h3><div class="pair">'+pick('ntDhcp','Réponse',[['ok','Normale'],['slow','Lente'],['fail','Aucune réponse']],c.dhcp.mode)+n('ntWait','Délai (ms)',c.dhcp.wait,c.dhcp.mode==='fail'?'disabled':'')+'</div>'+
  '<h3>Heure servie par Internet (NTP)</h3>'+input('ntDate','Date fixe, en temps universel',c.date||'','datetime-local','min="2017-01-01T00:00" max="2037-12-31T23:59"')+note('Vide : l’heure de cet ordinateur. Une date fixe redonne le même essai, par exemple un jour de changement d’heure. Elle agit au prochain lancement.')+
  '<h3>Scénario</h3>'+(c.events.length?'<ol class="anList">'+[...c.events].sort((a,b)=>a.at-b.at).map(e=>'<li>'+esc(eventText(e)+' · '+eventWhen(e))+'<span class="anTools">'+action('ntDel_'+e.id,'Retirer','trash')+'</span></li>').join('')+'</ol>':note('Aucune action prévue. Ajoute une panne, ou choisis un scénario prêt.'))+
  '<div class="pair">'+pick('ntDo','Action',Object.entries(netActions).filter(([k])=>k!=='carte'||boards.length),d.do)+(targets?pick('ntTarget','Sur',targets,d.target):'')+
  (({canal:n('ntValue','Nouveau canal',d.value||11,'max="13"'),cle:input('ntValue','Nouvelle clé',d.value||'autre-cle','text','maxlength="63" autocomplete="off"'),dhcp:input('ntValue','Délai en ms (-1 = aucune réponse)',d.value===''?-1:d.value,'number','min="-1" step="any"'),delai:n('ntValue','Aller-retour (ms)',d.value||500),perte:n('ntValue','Pertes (%)',d.value||30,'max="100"')})[d.do]||'')+
  (d.do==='reset'?'':n('ntFor','Durée (ms, 0 = jusqu’à la fin)',d.for))+'</div>'+
  '<div class="pair">'+action('ntNow','Maintenant','bolt','primary')+n('ntAt','Ou à l’instant (ms)',d.at)+action('ntPlan','Prévoir','timer')+'</div>'+
  '<div class="pair">'+pick('ntPreset','Scénarios prêts',[['','Choisir…'],...netPresets.map((p,i)=>[i,p[0]])],'')+(c.events.length?action('ntClear','Vider le scénario','trash'):'')+action('ntReplay','Rejouer depuis le début','undo')+'</div>'+
  '<h3>Scénarios enregistrés</h3>'+((c.saved||[]).length?'<ul class="anList">'+c.saved.map((s,i)=>'<li>'+esc(s.name+' · '+s.events.length+' action'+(s.events.length>1?'s':'')+' · '+s.delay+' ms · '+s.loss+' % de pertes')+'<span class="anTools">'+action('ntLoad'+i,'Charger','play')+action('ntForget'+i,'Retirer','trash')+'</span></li>').join('')+'</ul>':note('Enregistre les conditions et les actions actuelles pour les rejouer plus tard.'))+
  '<div class="pair">'+input('ntSaveName','Nom','','text','maxlength="60"')+action('ntSave','Enregistrer ce scénario','save')+'</div>'
}
function bindScenario(){
 const c=netCfg(),d=netView.draft,num=(id,a,b,def)=>{const v=+val(id);return Number.isFinite(v)&&val(id)!==''?Math.max(a,Math.min(b,v)):def}
 const read=()=>{
  Object.assign(lab.net,{delay:num('ntDelay',1,10000,20),jitter:num('ntJitter',0,10000,0),loss:num('ntLoss',0,100,0),seed:Math.trunc(num('ntSeed',1,1e9,1)),dhcp:{mode:val('ntDhcp'),wait:num('ntWait',1,120000,1000)}});$('ntWait').disabled=val('ntDhcp')==='fail';netApply()
 }
 for(const id of ['ntDelay','ntJitter','ntLoss','ntSeed','ntDhcp','ntWait'])$(id).onchange=read
 $('ntDate').onchange=()=>{const v=val('ntDate').slice(0,16);if(v&&!cleanDate(v))return notice('Choisis une date entre 2017 et 2037.');if(v)lab.net.date=v;else delete lab.net.date;save();notice(v?'Cette date servira au prochain lancement.':'Le montage recevra l’heure de cet ordinateur.')}
 const draft=()=>{d.do=val('ntDo');if($('ntTarget'))d.target=val('ntTarget');if($('ntValue'))d.value=d.do==='cle'?val('ntValue'):+val('ntValue');if($('ntFor'))d.for=Math.max(0,+val('ntFor')||0);d.at=Math.max(0,+val('ntAt')||0)}
 $('ntDo').onchange=()=>{draft();d.value='';d.target='';netPanel('scenario')}
 const item=()=>{draft();return {do:d.do,target:$('ntTarget')?d.target:'',value:$('ntValue')?d.value:0,for:d.do==='reset'?0:d.for}}
 $('ntNow').onclick=()=>{const e=netNowEvent(item());if(e){netPanel('scenario');notice(eventText(e)+', '+eventWhen(e)+'.')}}
 $('ntPlan').onclick=()=>{
  if(c.events.length>=60)return notice('60 actions au plus dans un scénario.')
  const e={id:'n'+(1+Math.max(0,...c.events.map(x=>+x.id?.slice(1)||0))),...item(),at:d.at}
  lab.net.events=[...c.events,e];save();const lan=netLan(),late=vm&&vm.now>e.at
  if(vm&&lan&&!late){lan.cfg.events=lab.net.events;plan(lan,e)}
  netPanel('scenario');notice('Prévu '+eventWhen(e)+(late?'. Cet instant est passé : l’action agira au prochain lancement.':'.'))
 }
 for(const e of c.events)$('ntDel_'+e.id).onclick=()=>{lab.net.events=lab.net.events.filter(x=>x.id!==e.id);const lan=netLan();if(lan&&vm){lan.active=lan.active.filter(x=>x.id!==e.id);recompute(lan,vm.now)}save();netPanel('scenario')}
 $('ntPreset').onchange=()=>{const p=netPresets[+val('ntPreset')];if(!p||val('ntPreset')==='')return;Object.assign(lab.net,{delay:20,jitter:0,loss:0,dhcp:{mode:'ok',wait:1000}},structuredClone(p[1]),{events:(p[1].events||[]).map((e,i)=>({id:'n'+(i+1),target:'',value:0,...e}))});save();if(vm)halt();netPanel('scenario');notice('« '+p[0]+' » est prêt. Lance la simulation pour le jouer.')}
 if($('ntClear'))$('ntClear').onclick=()=>{lab.net.events=[];save();const lan=netLan();if(lan&&vm){lan.active=[];recompute(lan,vm.now)}netPanel('scenario');notice('Scénario vidé.')}
 $('ntReplay').onclick=()=>{halt();$('run').click();netPanel('cartes');notice('Même scénario, même tirage : la simulation repart de zéro.')}
 $('ntSave').onclick=()=>{const name=val('ntSaveName').trim();if(!name)return notice('Donne un nom au scénario.');const {delay,jitter,loss,seed,dhcp,events}=lab.net;lab.net.saved=[...(c.saved||[]).filter(s=>s.name!==name),structuredClone({name,delay,jitter,loss,seed,dhcp,events})].slice(-12);save();netPanel('scenario');notice('Scénario « '+name+' » enregistré avec le projet.')}
 ;(c.saved||[]).forEach((s,i)=>{
  $('ntLoad'+i).onclick=()=>{const {name,...rest}=structuredClone(s);Object.assign(lab.net,rest);save();if(vm)halt();netPanel('scenario');notice('« '+name+' » est chargé. Lance la simulation pour le rejouer.')}
  $('ntForget'+i).onclick=()=>{lab.net.saved=c.saved.filter(x=>x!==s);save();netPanel('scenario')}
 })
}

// ── Services de test ───────────────────────────────────────────────────
function servicesHtml(){
 const c=netCfg()
 return '<h3>Service HTTP</h3>'+note('Ces réponses arrivent sans Internet. Une adresse absente de la liste donne l’erreur 404, un nom inconnu donne le code -1.')+input('nsHost','Nom du service',c.http.host,'text','spellcheck="false" autocapitalize="off"')+
  c.http.routes.map((r,i)=>'<details class="netRoute"><summary><code>'+esc(r.method+' '+(r.host&&r.host!==c.http.host?r.host:'')+r.path)+'</code><span>'+r.status+(r.wait?' · après '+esc(netTime(r.wait)):'')+'</span></summary><div class="anBody"><div class="pair">'+pick('nrM'+i,'Demande',['GET','POST','PUT','PATCH','DELETE','ANY'],r.method)+input('nrP'+i,'Chemin',r.path,'text','spellcheck="false" autocapitalize="off"')+input('nrS'+i,'Code',r.status,'number','min="100" max="599"')+input('nrW'+i,'Attente (ms)',r.wait||0,'number','min="0" max="120000"')+'</div><div class="pair">'+input('nrH'+i,'Autre nom (facultatif)',r.host||'','text','placeholder="'+esc(c.http.host)+'" spellcheck="false" autocapitalize="off"')+input('nrT'+i,'Type',r.type,'text','spellcheck="false" autocapitalize="off"')+'</div><label>Contenu<textarea id="nrB'+i+'" rows="3" spellcheck="false">'+esc(r.body)+'</textarea></label><div class="pair">'+action('nrUse'+i,'Copier l’adresse','code')+action('nrDel'+i,'Retirer','trash')+'</div></div></details>').join('')+
  '<div class="pair">'+action('nsAdd','Ajouter une réponse','plus')+action('nsReset','Réponses de départ','undo')+'</div>'+note('Dans un contenu, {corps} reprend ce que la carte a envoyé et {n} compte les demandes.')+
  '<h3>Serveur MQTT</h3>'+note('Il répond sur le port 1883, pour n’importe quel nom de serveur si le champ reste vide.')+'<div class="pair">'+input('nmHost','Nom du serveur',c.mqtt.host,'text','placeholder="tous les noms" spellcheck="false" autocapitalize="off"')+input('nmUser','Utilisateur demandé',c.mqtt.user,'text','autocomplete="off" spellcheck="false"')+input('nmPass','Clé demandée',c.mqtt.pass,'text','autocomplete="off" spellcheck="false"')+'</div>'+
  '<h4>Messages envoyés aux cartes</h4>'+(c.mqtt.messages.length?'<ul class="anList">'+c.mqtt.messages.map((m,i)=>'<li><code>'+esc(m.topic)+'</code> '+esc('« '+m.payload.slice(0,60)+' » à '+netTime(m.at)+(m.every?', puis toutes les '+netTime(m.every):'')+(m.retain?' · gardé':''))+'<span class="anTools">'+action('nmDel'+i,'Retirer','trash')+'</span></li>').join('')+'</ul>':'')+
  '<div class="pair">'+input('nmTopic','Sujet','','text','spellcheck="false" autocapitalize="off" placeholder="atelier/lampe"')+input('nmText','Message','','text','spellcheck="false"')+input('nmAt','À l’instant (ms)',3000,'number','min="0"')+input('nmEvery','Répéter toutes les (ms, 0 = non)',0,'number','min="0"')+check('nmKeep','Garder ce message',false)+'</div><div class="pair">'+action('nmSend','Envoyer maintenant','bolt','primary')+action('nmAdd','Prévoir','timer')+'</div>'+
  '<h4>Ce que le serveur a vu</h4><div id="nmLog" class="netScroll" tabindex="0"></div>'+
  '<h3>Vrai service</h3><div class="pair">'+action('nsGate','Passerelle locale','wifi')+'</div>'+note('Facultatif. Rien ne sort du studio tant que tu ne l’ouvres pas.')
}
function bindServices(){
 const c=netCfg(),again=text=>{netApply();netPanel('services');if(text)notice(text)},host=v=>v.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/[^\w.:-].*$/,'')
 $('nsHost').onchange=()=>{lab.net.http.host=host(val('nsHost'))||'atelier.test';again()}
 c.http.routes.forEach((r,i)=>{
  const put=()=>{Object.assign(lab.net.http.routes[i],{method:val('nrM'+i),path:'/'+val('nrP'+i).trim().replace(/^\/+/,'').replace(/[\s?#].*$/,''),status:Math.max(100,Math.min(599,Math.trunc(+val('nrS'+i))||200)),wait:Math.max(0,Math.min(120000,+val('nrW'+i)||0)),host:host(val('nrH'+i)),type:val('nrT'+i).trim()||'text/plain',body:val('nrB'+i)});netApply()}
  for(const k of 'MPSWHTB')$('nr'+k+i).onchange=put
  $('nrUse'+i).onclick=()=>{const u='http://'+(val('nrH'+i)||c.http.host)+val('nrP'+i);navigator.clipboard?.writeText(u).then(()=>notice('Copié : '+u),()=>notice(u))}
  $('nrDel'+i).onclick=()=>{lab.net.http.routes.splice(i,1);again('Réponse retirée.')}
 })
 $('nsAdd').onclick=()=>{if(c.http.routes.length>=40)return notice('40 réponses au plus.');lab.net.http.routes.push({method:'GET',path:'/nouveau',status:200,type:'text/plain',body:'Bonjour',wait:0});again();const all=document.querySelectorAll('.netRoute');all[all.length-1].open=true;all[all.length-1].scrollIntoView({block:'nearest'})}
 $('nsReset').onclick=()=>{lab.net.http=structuredClone(netDefault.http);again('Réponses de départ remises.')}
 for(const [id,k] of [['nmHost','host'],['nmUser','user'],['nmPass','pass']])$(id).onchange=()=>{lab.net.mqtt[k]=k==='host'?host(val(id)):val(id);netApply()}
 c.mqtt.messages.forEach((m,i)=>$('nmDel'+i).onclick=()=>{lab.net.mqtt.messages.splice(i,1);again('Message retiré. Il disparaît au prochain lancement.')})
 const message=()=>{const topic=val('nmTopic').trim();if(!topic||/[#+]/.test(topic)){notice('Écris un sujet complet, sans # ni +.');return null}return {topic,payload:val('nmText'),at:Math.max(0,+val('nmAt')||0),every:Math.max(0,+val('nmEvery')||0),retain:$('nmKeep').checked}}
 $('nmSend').onclick=()=>{const m=message();if(!m)return;if(!vm)return notice('Démarre d’abord la simulation.');const n=brokerPublish(netLan(),m.topic,m.payload,m.retain,vm.now,'studio');notice(n?'Envoyé à '+n+' carte'+(n>1?'s':'')+'.':'Aucune carte n’est abonnée à ce sujet.')}
 $('nmAdd').onclick=()=>{const m=message();if(!m)return;if(c.mqtt.messages.length>=40)return notice('40 messages au plus.');lab.net.mqtt.messages.push(m);save();netPanel('services');notice('Message prévu. Il partira au prochain lancement.')}
 $('nsGate').onclick=()=>gatePanel()
 netLive('nmLog',()=>{const l=(netLan()?.broker.log||[]).slice(-80).reverse();return l.length?'<ul class="netList">'+l.map(e=>'<li class="'+(/perdue|refusés/.test(e.what)?'warn':'')+'"><b>'+esc(netTime(e.t))+'</b> '+esc(e.what+' · '+e.who+(e.topic?' · '+e.topic:'')+(e.payload?' · '+e.payload.slice(0,120):''))+'</li>').join('')+'</ul>':note('Aucun échange pour l’instant.')})
}

// ── Journal ────────────────────────────────────────────────────────────
function logHtml(){return '<h3>Services appelés</h3><div id="nlSum"></div><h3>Détail</h3><div class="pair">'+pick('nlShow','Afficher',[['','Tout'],['bad','Seulement les erreurs'],['http','HTTP'],['mqtt','MQTT'],['wifi','Adresses et messages directs']],netView.filter)+action('nlCsv','Exporter en CSV','download')+'</div><div id="nlList" class="netScroll tall" tabindex="0"></div><p id="nlPackets"></p>'}
const logKeep=e=>({'':()=>true,bad:()=>!!e.error,http:()=>/^HTTPS?$|Page servie|TCP|TLS/.test(e.proto),mqtt:()=>e.proto==='MQTT',wifi:()=>/DHCP|UDP|ESP-NOW/.test(e.proto)})[netView.filter]()
function bindLog(){
 $('nlShow').onchange=()=>{netView.filter=val('nlShow')}
 netLive('nlSum',()=>{const l=netServices(netLan()).sort((a,b)=>b.errors-a.errors||b.count-a.count);return l.length?'<div class="netTable">'+elTable(['Carte','Destination','Échanges','Erreurs','Délai moyen','Le plus long'],l.map(r=>[esc(netName(r.owner)),esc(r.proto+' · '+r.dest)+(r.real?' <b>réel</b>':''),String(r.count),r.errors?'<span class="warn">'+r.errors+' · '+esc(r.why)+'</span>':'0',r.mean==null?'—':esc(netTime(r.mean)),r.timed?esc(netTime(r.max)):'—']))+'</div>':note(vm?'Le programme n’a encore appelé aucun service.':'Lance la simulation : chaque service appelé apparaîtra ici, avec ses délais et ses erreurs.')})
 netLive('nlList',()=>{const l=(netLan()?.journal||[]).filter(logKeep).slice(-120).sort((a,b)=>b.t-a.t);return l.length?'<ul class="netList">'+l.map(e=>'<li class="'+(e.error?'warn':'')+'"><b>'+esc(netTime(e.t))+'</b> '+esc(netName(e.owner)+' · '+e.proto+' · '+e.dest+' · '+e.what+' · '+(e.error||e.status||'')+(Number.isFinite(e.ms)?' · '+netTime(e.ms):'')+(e.real?' · échange réel':''))+'</li>').join('')+'</ul>':note('Rien à afficher.')})
 live6('nlPackets',el=>{const p=netLan()?.packets||[],lost=p.filter(x=>x.lost).length,t=p.length?p.length+' paquets suivis, '+lost+' perdu'+(lost>1?'s':'')+' ('+(lost/p.length*100).toFixed(1).replace('.',',')+' %).':'';if(el.textContent!==t)el.textContent=t})
 $('nlCsv').onclick=()=>{const l=netLan()?.journal||[];if(!l.length)return notice('Rien à exporter.');download(new Blob([netCSV(netLan())],{type:'text/csv'}),'csv','echanges-reseau')}
}
function netCSV(lan){const cell=v=>{const s=String(v??'');return /[;"\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s};return [['ms','carte','protocole','destination','demande','resultat','erreur','duree_ms','reel'],...lan.journal.map(e=>[e.t.toFixed(1),netName(e.owner),e.proto,e.dest,e.what,e.status||'',e.error||'',Number.isFinite(e.ms)?e.ms.toFixed(1):'',e.real?'oui':'non'])].map(r=>r.map(cell).join(';')).join('\n')}
register('Simulation','Réseau Wi-Fi et services',()=>netPanel(),'wifi','http mqtt dhcp adresse ip paquets perte délai panne scénario point d’accès deux cartes esp-now')
