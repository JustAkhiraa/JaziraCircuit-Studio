// Écran « Veille de la carte » : qui dort, ce qui la réveillera, ce qu'elle garde, et les dernières veilles.
let sleepHost=''
const sleepRuns=()=>[...vm&&sleepEsp(vm.model||'esp')?[{p:controller(),run:vm}]:[],...vm?others.filter(o=>o.run&&sleepEsp(o.run.model||'esp')).map(o=>({p:o.p,run:o.run})):[]]
function sleepState(run){
 const s=run.sleep;if(!s)return 'Éveillée depuis '+sleepHour(Math.max(0,run.now-(run.naps?.at(-1)?.to||0)))+'.'
 return (s.deep?'Veille profonde':'Veille légère')+' depuis '+sleepHour(Math.max(0,run.now-s.from))+'. '+(s.until===Infinity?s.look?'Elle attend un signal.':'Aucun réveil choisi : seul le bouton EN la relance.':'Réveil dans '+sleepHour(Math.max(0,s.until-run.now))+'.')
}
function sleepSources(run){
 const nap=run.nap,out=[],level=v=>v?'à 1':'à 0';if(!nap)return out
 if(nap.timer!=null)out.push(['Minuterie',sleepHour(nap.timer)])
 if(nap.ext0)out.push(['Une broche (ext0)','GPIO '+nap.ext0.pin+' '+level(nap.ext0.level)])
 if(nap.ext1.size)out.push([nap.any?'Une des broches (ext1)':'Toutes ces broches (ext1)',[...nap.ext1].map(([p,v])=>'GPIO '+p+' '+level(v)).join(', ')])
 if(nap.gpio.size)out.push(['Broche, veille profonde',[...nap.gpio].map(([p,v])=>'GPIO '+p+' '+level(v)).join(', ')])
 if(nap.onGpio&&nap.light.size)out.push(['Broche, veille légère',[...nap.light].map(([p,v])=>'GPIO '+p+' '+level(v)).join(', ')])
 if(nap.uart)out.push(['Liaison série','un caractère reçu'])
 if(nap.holds.size)out.push(['Broches maintenues','GPIO '+[...nap.holds].join(', ')])
 return out
}
// Une valeur gardée, en clair : nombre, texte, tableau ou structure.
function sleepValue(v,deep=0){
 if(v==null)return '—'
 if(Array.isArray(v)||ArrayBuffer.isView(v)){const l=[...v];return l.length>1&&l.every(x=>typeof x==='number')&&l.some(x=>x>31&&x<127)&&l.includes(0)&&l.slice(0,l.indexOf(0)).every(x=>x>=32||x===10)?'« '+cppText(l)+' »':'['+l.slice(0,8).map(x=>sleepValue(x,deep+1)).join(' ; ')+(l.length>8?' ; …':'')+']'}
 if(typeof v==='object')return deep>1?'…':'{'+Object.entries(v).filter(([k])=>k[0]!=='$').slice(0,6).map(([k,x])=>k+' '+sleepValue(x,deep+1)).join(' ; ')+'}'
 return typeof v==='number'&&!Number.isInteger(v)?String(Math.round(v*1000)/1000).replace('.',','):String(v)
}
const sleepKept=run=>[...(run.rtcVars||[]).map(r=>[r.sym.name,sleepValue(r.get())]),...run.pyRtc?.length?[['RTC().memory()',sleepValue([...run.pyRtc,0])]]:[]]
const sleepRows=run=>(run.naps||[]).slice(-8).reverse().map(n=>[sleepHour(n.from),n.deep?'Profonde':'Légère',sleepHour(n.to-n.from),(sleepSaid[n.cause]||'—')+(n.pins.length?', GPIO '+sleepBoth(n.pins):'')])
const sleepTable=(head,rows)=>elTable(head,rows.map(r=>r.map(x=>esc(String(x)))))
function sleepBody(run){
 const from=sleepSources(run),kept=sleepKept(run),rows=sleepRows(run)
 return '<h3>Réveils choisis</h3>'+(from.length?sleepTable(['Source','Réglage'],from):note('Aucun pour le moment.'))+
  '<h3>Mémoire gardée</h3>'+(kept.length?sleepTable(['Nom','Valeur'],kept):note('Rien. Écris RTC_DATA_ATTR devant une variable pour la garder pendant la veille profonde.'))+
  '<h3>Dernières veilles</h3>'+(rows.length?sleepTable(['Début','Veille','Durée','Réveil'],rows):note('La carte n’a pas encore dormi.'))
}
// Aller au réveil sans attendre. Avec plusieurs cartes, les autres continuent de vivre : le saut est joué, pas sauté.
function sleepJump(run){
 const goal=run.sleep?.until;if(!Number.isFinite(goal))return
 if(run===vm&&!others.length){vm.now=vm.wake=Math.max(vm.now,goal)}
 else{const stop=performance.now()+1500;while(vm.now<goal&&!vm.paused&&performance.now()<stop)runTo(goal,false)}
 start=performance.now()-vm.now
}
function sleepPanel(id=sleepHost){
 const list=sleepRuns()
 if(!list.length){
  const esp=isBoard(controller()||{})&&sleepEsp(controller().type)
  panel('Veille de la carte',note(esp?'Lance la simulation : l’écran montre quand la carte dort et ce qui la réveille.':'La veille est une fonction des cartes ESP32. Choisis-en une, ou ouvre un exemple.')+'<div class="anTools">'+(esp?action('slRun','Lancer','play','primary'):'')+action('slEx','Exemples','book')+'</div>',true)
  if($('slRun'))$('slRun').onclick=()=>{if(!running)$('run').click();sleepPanel()};$('slEx').onclick=()=>exampleGallery();return
 }
 const {p,run}=list.find(x=>x.p.id===id)||list[0];sleepHost=p.id
 panel('Veille de la carte',(list.length>1?pick('slHost','Carte',list.map(x=>[x.p.id,partLabel(x.p)]),p.id):'')+
  '<p id="slState" role="status"></p><div class="anTools">'+action('slJump','Passer au réveil','play','primary')+'</div><div id="slBody"></div>'+
  note('La veille profonde éteint la carte, puis relance setup(). La veille légère reprend à la ligne suivante.'),true)
 if($('slHost'))$('slHost').onchange=()=>sleepPanel(val('slHost'))
 const now=()=>sleepRuns().find(x=>x.p.id===p.id)?.run
 $('slJump').onclick=()=>{const r=now();if(r)sleepJump(r)}
 let seen=''
 live6('slState',node=>{
  const r=now(),text=r?sleepState(r):'La simulation est arrêtée.';if(node.textContent!==text)node.textContent=text
  $('slJump').disabled=!Number.isFinite(r?.sleep?.until)
  if(!r)return
  const body=sleepBody(r);if(body!==seen){seen=body;$('slBody').innerHTML=body}
 })
}
// En bas de l'écran, l'état dit si la carte active dort.
let sleepShown=false
function sleepFrame(){
 const on=!!vm?.sleep;if(on===sleepShown)return
 sleepShown=on;if(running)state(on?vm.sleep.deep?'Carte en veille profonde':'Carte en veille légère':'En cours')
}
register('Simulation','Veille de la carte',()=>sleepPanel(),'power','deep sleep light sleep deepsleep sommeil réveil dormir économie batterie RTC_DATA_ATTR ext0 ext1 minuterie timer wakeup')
