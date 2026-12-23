// Ordinateur hôte et microcontrôleur (point 47, LattePanda) : l'hôte envoie des commandes série à heures fixes,
// mesure le délai de chaque réponse, et chaque côté peut redémarrer seul.
// Une ligne du scénario : « temps en ms, puis commande ». Exemple : 200 LED 1
function parseHost(text){
 const lines=String(text).split('\n').map(s=>s.trim()).filter(Boolean),out=[]
 for(const line of lines){
  const m=line.match(/^(\d+(?:[.,]\d+)?)\s+(.+)$/)
  if(!m)throw Error('Ligne non comprise : « '+line+' ». Écris un temps en millisecondes, puis la commande.')
  out.push({at:+m[1].replace(',','.'),cmd:m[2]})
 }
 return out.sort((a,b)=>a.at-b.at)
}
// Session de l'hôte. start : heure simulée de départ. timeout : délai au-delà duquel la réponse manque.
function hostSession(script,start=0,timeout=500){
 return {items:parseHost(script).map(c=>({...c,at:start+c.at,state:'attente'})),timeout,seen:0,start,events:[]}
}
// À chaque pas : envoie les commandes dues, lit les réponses complètes du microcontrôleur.
function hostTick(s,m){
 const log=m.log
 // Le journal du microcontrôleur : une réponse est une ligne complète qui n'est pas une commande de l'hôte.
 // Serial.print() peut l'écrire en plusieurs morceaux : ils sont gardés jusqu'à la fin de ligne.
 for(;s.seen<log.length;s.seen++){
  const e=log[s.seen]
  if(e.text.startsWith('› '))continue
  if(e.text.startsWith('Redémarrage')){s.part='';s.events.push({t:e.t,text:e.text.trim()});continue}
  const lines=((s.part||'')+e.text).split('\n')
  s.part=lines.pop()
  for(const line of lines){
   const text=line.trim();if(!text)continue
   const pending=s.items.find(i=>i.state==='envoyée')
   if(pending){pending.state='reçue';pending.reply=text;pending.delay=e.t-pending.sent}
   else s.events.push({t:e.t,text})
  }
 }
 for(const item of s.items){
  if(item.state==='attente'&&m.now>=item.at&&!s.items.some(i=>i.state==='envoyée')){
   item.state='envoyée';item.sent=m.now
   m.rx+=item.cmd+'\n';m.log.push({t:m.now,text:'› '+item.cmd+'\n'});s.seen=m.log.length
  }
  if(item.state==='envoyée'&&m.now-item.sent>s.timeout)item.state='sans réponse'
 }
 return s
}
const hostDone=s=>s.items.every(i=>i.state==='reçue'||i.state==='sans réponse')

let hostRun=null,hostText='200 LED 1\n600 LED 0\n1000 N'
function hostPanel(){
 const s=hostRun
 let body=note('L’ordinateur hôte parle au microcontrôleur par la liaison série, comme sur un LattePanda : le processeur Intel ou AMD d’un côté, l’ATmega32U4 de l’autre. Le croquis reçoit chaque commande avec Serial.readStringUntil(\'\\n\').')+
  '<label>Scénario de l’hôte : temps en ms, puis commande<textarea id="hostScript" rows="5" spellcheck="false" autocapitalize="off">'+esc(hostText)+'</textarea></label>'+
  pair(action('hostStart','Lancer le scénario','play','primary'),action('hostReboot','Redémarrer le microcontrôleur','rotate'))+action('hostReset','Redémarrer l’hôte','undo')
 if(s){
  body+=elTable(['Commande','Envoyée à','Réponse','Délai'],s.items.map(i=>[esc(i.cmd),esc(i.sent==null?'—':fmtMs(i.sent)),esc(i.state==='reçue'?i.reply:i.state==='sans réponse'?'Aucune réponse':i.state==='envoyée'?'En attente…':i.state==='arrêtée'?'Simulation arrêtée':'Pas encore envoyée'),esc(i.delay==null?'—':fmtMs(i.delay))]))
  if(s.events.length)body+='<h3>Autres messages du microcontrôleur</h3>'+elTable(['À','Message'],s.events.slice(-8).map(e=>[esc(fmtMs(e.t)),esc(e.text)]))
 }
 body+=note('Le microcontrôleur redémarre sans toucher à l’hôte : les commandes déjà reçues restent affichées. L’hôte peut aussi redémarrer seul pendant que le programme de la carte continue.')
 panel('Ordinateur hôte et microcontrôleur',body,true)
 $('hostScript').onchange=()=>{hostText=val('hostScript')}
 $('hostStart').onclick=()=>{
  hostText=val('hostScript')
  try{parseHost(hostText)}catch(e){return notice(e.message)}
  if(!vm){if(!running)$('run').click()}
  if(!vm)return notice('La simulation n’a pas démarré. Corrige le programme.')
  hostRun=hostSession(hostText,vm.now);hostPanel()
 }
 $('hostReset').onclick=()=>{if(!vm)return notice('Démarre d’abord le scénario.');hostRun=hostSession(hostText,vm.now);hostPanel();toast('Hôte redémarré. Le microcontrôleur continue.')}
 $('hostReboot').onclick=()=>{if(!vm?.reboot)return notice('Démarre d’abord la simulation.');vm=vm.reboot();if(hostRun)hostRun.seen=vm.log.length-1;hostPanel();toast('Microcontrôleur redémarré. L’hôte continue.')}
}
// Appelé à chaque image pendant la simulation. Le panneau ouvert se met à jour quand une réponse arrive.
let hostState=''
// Arrêt de la simulation : le scénario est abandonné, le tableau reste lisible.
function hostStop(){
 if(!hostRun)return
 for(const i of hostRun.items)if(i.state==='attente'||i.state==='envoyée')i.state='arrêtée'
 const open=$('hostScript')?.closest('dialog')?.open
 if(open)hostPanel()
 hostRun=null;hostState=''
}
function hostFrame(){
 if(!hostRun||!vm)return
 hostTick(hostRun,vm)
 const key=hostRun.items.map(i=>i.state).join()+hostRun.events.length
 if(key===hostState)return
 hostState=key
 // Le contenu reste dans la page quand la fenêtre est fermée : ne redessiner que si elle est ouverte.
 if($('hostScript')?.closest('dialog')?.open&&document.activeElement!==$('hostScript'))hostPanel()
}
register('Simulation','Ordinateur hôte et microcontrôleur (LattePanda)',hostPanel,'serial','hôte pc série commandes redémarrer 32u4 lattepanda')
