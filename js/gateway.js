// Passerelle locale facultative (point 77) : le programme simulé peut parler à un vrai service, si tu l'autorises.
// Fermée à chaque ouverture de la page. Le jeton reste en mémoire : il n'est jamais enregistré ni exporté.
const gateState={on:false,allow:[],url:'http://127.0.0.1:8766',token:'',busy:0,last:null,count:0,links:0,fetch:gateFetch,call:(path,body)=>gateCall(path,body)}
const gateList=()=>(lab.net?.allow||[]).map(gateOrigin).filter(Boolean)
const gateLocal=u=>/^http:\/\/(?:127\.0\.0\.1|localhost):\d{2,5}$/.test(u)
const gateCall=(path,body)=>localCall(gateState,path,body)
// Appel d'un service lancé sur cet ordinateur : passerelle ou compilateur. Une erreur garde la réponse dans « data ».
async function localCall(service,path,body,delay=20000,who='La passerelle'){
 const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),delay)
 try{
  const r=await fetch(service.url+path,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:stop.signal,headers:{'Content-Type':'application/json','X-Jazira-Jeton':service.token},body:JSON.stringify(body)})
  const data=await r.json().catch(()=>({}))
  if(!r.ok)throw Object.assign(Error(data.erreur||who+' répond '+r.status+'.'),{data})
  return data
 }catch(e){throw e?.name==='AbortError'?Error(who+' ne répond pas.'):e instanceof TypeError?Error(who+' est introuvable. L’as-tu lancé dans un terminal ?'):e}
 finally{clearTimeout(timer)}
}
// Une demande du programme simulé. La destination est vérifiée ici, puis une seconde fois par la passerelle.
async function gateFetch({origin,path,method,headers,body}){
 if(!gateState.on||!gateState.allow.includes(origin))throw Error('Destination non autorisée.')
 gateState.count++;gateState.last={origin,method,at:Date.now()};gateBadge()
 try{const r=await gateCall('/relais',{origine:origin,chemin:path,methode:method,entetes:headers,corps:body});return {status:+r.statut||502,type:String(r.type||'text/plain'),body:String(r.corps??'')}}
 finally{setTimeout(gateBadge,900)}
}
// Témoin dans la barre d'état : fermée, ouverte, échange en cours.
function gateBadge(){
 let el=$('gateBadge')
 if(!gateState.on){el?.remove();return}
 if(!el){$('state').insertAdjacentHTML('afterend','<button id="gateBadge" type="button"></button>');el=$('gateBadge');el.onclick=()=>gatePanel()}
 const now=gateState.busy>0||gateState.links>0||gateState.last&&Date.now()-gateState.last.at<800
 el.classList.toggle('live',!!now)
 el.innerHTML=icon('wifi')+'<span>'+esc(now?'Échange réel'+(gateState.last?' · '+gateState.last.origin.replace(/^\w+:\/\//,''):''):'Passerelle ouverte')+'</span>'
 el.setAttribute('aria-label',now?'Échange réel en cours':'Passerelle ouverte');el.title=now?'Échange réel en cours':'Le programme peut joindre : '+gateState.allow.join(', ')
}
function gatePanel(){
 const list=gateList(),cmd='python3 scripts/passerelle.py '+(list.length?list.join(' '):'http://localhost:3000')
 panel('Passerelle locale',note('Par défaut, rien ne sort du studio. La passerelle est un petit programme que tu lances sur ton ordinateur. Elle relaie les demandes HTTP, les messages MQTT et les WebSockets du montage, seulement vers les adresses que tu autorises ici et dans sa commande.')+
  '<p id="gwState" role="status"></p>'+
  '<h3>1. Destinations autorisées pour ce projet</h3>'+(list.length?'<ul class="anList">'+list.map((o,i)=>'<li><code>'+esc(o)+'</code><span class="anTools">'+action('gwDel'+i,'Retirer','trash')+'</span></li>').join('')+'</ul>':note('Aucune destination.'))+
  '<div class="pair">'+input('gwNew','Adresse à autoriser','','url','placeholder="http://localhost:3000" autocapitalize="off" autocorrect="off" spellcheck="false"')+action('gwAdd','Autoriser','plus')+'</div>'+note('Commence par http, mqtt ou ws. Avec un s à la fin (https, mqtts, wss), la liaison est chiffrée.')+
  '<h3>2. Lancer la passerelle</h3>'+note('Dans le dossier du studio, ouvre un terminal et lance :')+'<pre id="gwCmd">'+esc(cmd)+'</pre>'+
  '<h3>3. Ouvrir</h3><div class="pair">'+input('gwUrl','Adresse de la passerelle',gateState.url,'url','spellcheck="false"')+input('gwToken','Jeton affiché par la passerelle',gateState.token,'password','autocomplete="off" spellcheck="false"')+'</div>'+
  '<div class="pair">'+(gateState.on?action('gwClose','Fermer la passerelle','stop','primary'):action('gwOpen','Ouvrir pour cette page','play','primary'))+action('gwNet','Voir les échanges','wave')+'</div>'+
  note('Dans la simulation, localhost désigne ton ordinateur si tu l’autorises ici. Sur une vraie carte, écris plutôt l’adresse de ton ordinateur sur le réseau.')+
  note('Le programme simulé envoie alors de vraies demandes : ce qu’il écrit part vers ces adresses. La passerelle se ferme quand tu recharges la page.'),true)
 const show=()=>{$('gwState').textContent=gateState.on?'Ouverte vers '+gateState.allow.join(', ')+'. '+gateState.count+' échange'+(gateState.count>1?'s':'')+' réel'+(gateState.count>1?'s':'')+' depuis l’ouverture.':'Fermée. Aucun échange réel n’est possible.'}
 livePanel('gwState',show)
 const store=next=>{lab.net={...(lab.net||{}),allow:next};if(gateState.on)gateState.allow=next;save();gateBadge();gatePanel()}
 list.forEach((o,i)=>$('gwDel'+i).onclick=()=>store(list.filter(x=>x!==o)))
 $('gwAdd').onclick=()=>{const o=gateOrigin(val('gwNew'));if(!o)return notice('Écris une adresse sans chemin : http://localhost:3000, mqtt://localhost:1883 ou ws://localhost:8080.');if(list.includes(o))return notice('Cette adresse est déjà autorisée.');if(list.length>=12)return notice('12 destinations au plus.');store([...list,o])}
 if($('gwOpen'))$('gwOpen').onclick=async()=>{
  if(!list.length)return notice('Autorise d’abord une destination.')
  const url=val('gwUrl').trim().replace(/\/$/,'')
  if(!gateLocal(url))return notice('La passerelle tourne sur cet ordinateur : son adresse commence par http://127.0.0.1:')
  Object.assign(gateState,{url,token:val('gwToken').trim()})
  if(!gateState.token)return notice('Copie le jeton affiché par la passerelle.')
  notice('Vérification…')
  try{
   const r=await gateCall('/etat',{}),missing=list.filter(o=>!(r.destinations||[]).includes(o))
   if(missing.length)return notice('La passerelle n’a pas été lancée pour : '+missing.join(', ')+'. Relance-la avec la commande ci-dessus.')
   Object.assign(gateState,{on:true,allow:list,count:0,busy:0});if(io?.lan)io.lan.gate=gateState
   gateBadge();gatePanel();notice('Passerelle ouverte.')
  }catch(e){notice(e.message)}
 }
 if($('gwClose'))$('gwClose').onclick=()=>{gateState.on=false;gateState.token='';gateBadge();gatePanel();notice('Passerelle fermée.')}
 $('gwNet').onclick=()=>netPanel('log')
}
register('Simulation','Passerelle locale',()=>gatePanel(),'wifi','internet vrai service http mqtt websocket broker autoriser destination réseau réel')
// Chaque simulation a son réseau : la passerelle quitte l'ancien et se branche au nouveau, sauf pendant un essai.
onStep('lan',lan=>{if(gateState.lan)gateState.lan.over=true;gateState.lan=lan;if(!trialRun)lan.gate=gateState})
