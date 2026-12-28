// Écran « Veille et consommation » : qui dort, ce qui la réveillera, ce qu'elle garde, et les dernières veilles.
let sleepHost=''
// Cartes qui savent dormir dans le studio : ESP32, Pico en MicroPython et cartes AVR.
const sleepAble=type=>sleepEsp(type||'esp')||!!avrChip(type)||/^pico/.test(type||'')
const sleepRuns=()=>[...vm&&sleepAble(vm.model)?[{p:controller(),run:vm}]:[],...vm?others.filter(o=>o.run&&sleepAble(o.run.model)).map(o=>({p:o.p,run:o.run})):[]]
function sleepState(run){
 const s=run.sleep;if(s?.idle)return 'Pauses courtes : la puce se repose entre deux tours de loop().'
 if(!s)return 'Éveillée depuis '+sleepHour(Math.max(0,run.now-(run.naps?.at(-1)?.to||0)))+'.'
 return (s.name||(s.deep?'Veille profonde':'Veille légère'))+' depuis '+sleepHour(Math.max(0,run.now-s.from))+'. '+(s.until===Infinity?s.look?'Elle attend un signal.':'Aucun réveil choisi : seul le bouton EN la relance.':'Réveil dans '+sleepHour(Math.max(0,s.until-run.now))+'.')
}
function sleepSources(run){
 const nap=run.nap,out=[],level=v=>v?'à 1':'à 0'
 // Cartes AVR et Pico : broches surveillées, chien de garde et compteurs.
 if(!sleepEsp(run.model||'esp')){
  const a=run.regs,sense=['niveau LOW','un changement','un front descendant','un front montant'],pinsOn=[...run.watched?.()||[]].map(([p,irq])=>(a?'broche ':'GPIO ')+p+', '+sense[irq.mode])
  if(pinsOn.length)out.push(['Interruption de broche',pinsOn.join(' ; ')])
  if(a){
   const groups=Object.keys(a.pc);if(groups.length)out.push(['Changement (PCINT)','groupe '+groups.join(', ')])
   if(a.dog.irq)out.push(['Chien de garde','après '+sleepHour(a.dog.ms)]);else if(run.watch)out.push(['Chien de garde','redémarre après '+sleepHour(run.watch)])
   const n=[...a.jobs].filter(([,l])=>l.length).map(([k])=>k);if(n.length)out.push(['Compteurs, mode idle seulement',n.join(', ')])
  }
  return out
 }
 if(!nap)return out
 if(nap.timer!=null)out.push(['Minuterie',sleepHour(nap.timer)])
 if(nap.ext0)out.push(['Une broche (ext0)','GPIO '+nap.ext0.pin+' '+level(nap.ext0.level)])
 if(nap.ext1.size)out.push([nap.any?'Une des broches (ext1)':'Toutes ces broches (ext1)',[...nap.ext1].map(([p,v])=>'GPIO '+p+' '+level(v)).join(', ')])
 if(nap.gpio.size)out.push(['Broche, veille profonde',[...nap.gpio].map(([p,v])=>'GPIO '+p+' '+level(v)).join(', ')])
 if(nap.onGpio&&nap.light.size)out.push(['Broche, veille légère',[...nap.light].map(([p,v])=>'GPIO '+p+' '+level(v)).join(', ')])
 if(nap.onTouch){const on=touchSleeping(run);out.push(['Touche tactile',on.length?on.map(([p])=>'GPIO '+p).join(', '):'aucune broche choisie'])}
 if(nap.wifi)out.push(['Wi-Fi','un message reçu, en veille légère'])
 if(nap.bt)out.push(['Bluetooth','un échange, en veille légère'])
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
const sleepRows=run=>(run.naps||[]).slice(-8).reverse().map(n=>[sleepHour(n.from),n.name?n.name.replace(/^Veille « | »$/g,''):n.deep?'Profonde':'Légère',sleepHour(n.to-n.from),(n.said||sleepSaid[n.cause]||'—')+(n.pins.length?', GPIO '+sleepBoth(n.pins):'')])
const sleepTable=(head,rows)=>elTable(head,rows.map(r=>r.map(x=>esc(String(x)))))
function sleepBody(run){
 const from=sleepSources(run),kept=sleepKept(run),rows=sleepRows(run)
 const esp=sleepEsp(run.model||'esp')
 return '<h3>Réveils choisis</h3>'+(from.length?sleepTable(['Source','Réglage'],from):note('Aucun pour le moment.'))+
  (esp?'<h3>Mémoire gardée</h3>'+(kept.length?sleepTable(['Nom','Valeur'],kept):note('Rien. Écris RTC_DATA_ATTR devant une variable pour la garder pendant la veille profonde.')):'')+
  '<h3>Dernières veilles</h3>'+(rows.length?sleepTable(['Début','Veille','Durée','Réveil'],rows):note('La carte n’a pas encore dormi.'))
}
// Consommation : temps et courant par état, moyenne, puis durée de la batterie.
const powerField=(id,label,value,max)=>input(id,label,value??'','number','min="0" max="'+max+'" step="any" inputmode="decimal" placeholder="0"')
function powerBody(run){
 const r=powerReport(run,lab.power||{}),radio=r.links.length
 if(!r.total)return note('Le calcul commence au premier instant de la simulation.')
 const rows=r.rows.map(x=>[powerStates[x.state][0]+' · '+powerStates[x.state][1],sleepHour(x.ms)+' ('+(x.part*100).toLocaleString('fr-FR',{maximumFractionDigits:x.part<.1?1:0})+' %)',powerText(x.ma)])
 const lack=r.rows.some(x=>x.ma==null)
 return '<p class="pwMean"><strong>'+(r.mean==null?'—':esc(powerText(r.mean)))+'</strong> en moyenne'+(r.hours?' · la batterie tient environ <strong>'+esc(powerSpan(r.hours))+'</strong>':'')+'</p>'+
  sleepTable(['État','Temps','Courant'],rows)+
  (lack?note(r.chip?'Le fabricant ne publie pas ce courant pour cette carte. Mesure-le, puis écris-le dans « Courant mesuré en marche ».':'Le studio n’a pas relevé la fiche de cette puce. Mesure le courant de ta carte, puis écris-le dans « Courant mesuré en marche ».'):'')+
  (radio&&r.rows.some(x=>x.state==='radio')?note('Estimation haute : la radio est comptée en écoute sans pause. '+(r.chip?.[r.links[0]]?.[1]?'À l’émission, la pointe atteint '+r.chip[r.links[0]][1]+' mA.':'')):'')
}
const powerNote=run=>{const c=powerChip(run.model);return !c?'':c.whole?'Courants de la carte entière, sous 5 V, relevés dans la fiche du fabricant.':'Courants typiques de la puce seule, sous '+String(c.volt).replace('.',',')+' V, relevés dans la fiche du fabricant. Le régulateur et la LED de la carte s’ajoutent : écris-les dans « Reste de la carte ».'}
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
  const esp=isBoard(controller()||{})&&sleepAble(controller().type)
  panel('Veille et consommation',note(esp?'Lance la simulation : l’écran montre quand la carte dort, ce qui la réveille et ce qu’elle consomme.':'Cet écran suit les cartes ESP32, Pico et AVR (Uno, Nano, Mega). Choisis-en une, ou ouvre un exemple.')+'<div class="anTools">'+(esp?action('slRun','Lancer','play','primary'):'')+action('slEx','Exemples','book')+'</div>',true)
  if($('slRun'))$('slRun').onclick=()=>{if(!running)$('run').click();sleepPanel()};$('slEx').onclick=()=>exampleGallery();return
 }
 const {p,run}=list.find(x=>x.p.id===id)||list[0];sleepHost=p.id
 panel('Veille et consommation',(list.length>1?pick('slHost','Carte',list.map(x=>[x.p.id,partLabel(x.p)]),p.id):'')+
  '<p id="slState" role="status"></p><div class="anTools">'+action('slJump','Passer au réveil','play','primary')+'</div><div id="slBody"></div>'+
  '<h3>Consommation estimée</h3><div id="slPower"></div><div class="pwSet">'+powerField('pwCap','Batterie (mAh)',lab.power?.cap,1e6)+powerField('pwExtra','Reste de la carte et pièces (mA)',lab.power?.extra,1e5)+powerField('pwRun','Courant mesuré en marche (mA)',lab.power?.run,1e4)+'</div>'+(powerNote(run)?note(powerNote(run)):'')+
  (sleepEsp(run.model||'esp')?note('La veille profonde éteint la carte, puis relance setup(). La veille légère reprend à la ligne suivante.'):''),true)
 if($('slHost'))$('slHost').onchange=()=>sleepPanel(val('slHost'))
 const now=()=>sleepRuns().find(x=>x.p.id===p.id)?.run
 $('slJump').onclick=()=>{const r=now();if(r)sleepJump(r)}
 for(const [id,key] of [['pwCap','cap'],['pwExtra','extra'],['pwRun','run']])$(id).oninput=()=>{
  const v=parseFloat($(id).value),next=cleanPower({...lab.power,[key]:v});if(next)lab.power=next;else delete lab.power
  powerAt=0;save()
 }
 let seen='',shown='',powerAt=0
 livePanel('slState',node=>{
  const r=now(),text=r?sleepState(r):'La simulation est arrêtée.';if(node.textContent!==text)node.textContent=text
  $('slJump').disabled=!Number.isFinite(r?.sleep?.until)||!!r.sleep.idle
  if(!r)return
  const body=sleepBody(r);if(body!==seen){seen=body;$('slBody').innerHTML=body}
  // Le bilan bouge sans cesse : deux mises à jour par seconde suffisent.
  if(performance.now()-powerAt>500){powerAt=performance.now();const bill=powerBody(r);if(bill!==shown){shown=bill;$('slPower').innerHTML=bill}}
 })
}
// En bas de l'écran, l'état dit si la carte active dort.
let sleepShown=false
function sleepFrame(){
 const on=!!vm?.sleep&&!vm.sleep.idle;if(on===sleepShown)return
 sleepShown=on;if(running)state(on?vm.sleep.name?'Carte en veille':vm.sleep.deep?'Carte en veille profonde':'Carte en veille légère':'En cours')
}
register('Simulation','Veille et consommation',()=>sleepPanel(),'power','deep sleep light sleep deepsleep sommeil réveil dormir économie batterie RTC_DATA_ATTR ext0 ext1 minuterie timer wakeup touche tactile power-down LowPower sleep_cpu courant mA autonomie pile')
