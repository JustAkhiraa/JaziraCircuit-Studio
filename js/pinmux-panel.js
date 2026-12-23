// Écran « Fonctions des broches » : qui tient chaque broche d'une carte Linux, bus ouverts, broches possibles. La logique est dans pinmux.js.
const muxChoice={}
const muxRunning=()=>[vm,...(typeof others==='undefined'?[]:others.map(o=>o.run))].filter(m=>m?.mux)
// Réglage de la vraie carte. Raspberry Pi : noms relus dans la liste des overlays du noyau.
function muxEnable(type,unit){
 const [,kind,n]=/^(I2C|SPI|UART)(\d+)/.exec(unit)||[]
 if(!kind)return ''
 if(type!=='pi4')return 'Sur la vraie carte, active '+unit+' dans la configuration de Linux (« device tree overlay »).'
 const line=kind==='I2C'?n==='1'?'dtparam=i2c_arm=on':'dtoverlay=i2c'+n:kind==='SPI'?n==='0'?'dtparam=spi=on':'dtoverlay=spi'+n+'-1cs':+n<2?'enable_uart=1':'dtoverlay=uart'+n
 return 'Sur la vraie carte, ajoute « '+line+' » dans /boot/firmware/config.txt, puis redémarre.'
}
function muxPanel(){
 const board=[controller(),...parts].find(p=>p&&muxHas(p.type))
 if(!board)return panel('Fonctions des broches',note('Cet écran sert aux cartes Linux : Raspberry Pi 4, Orange Pi, Banana Pi et BeagleBone. Une broche y a plusieurs fonctions, mais une seule à la fois.')+
  note(parts.some(p=>typeof rp1Has==='function'&&rp1Has(p.type))?'Le Raspberry Pi 5 a son propre écran : « Contrôleur RP1 ».':'Ajoute une de ces cartes au montage.')+(typeof rp1Panel==='function'&&parts.some(p=>rp1Has(p.type))?action('mxRp','Ouvrir le contrôleur RP1','chip'):'')),$('mxRp')&&($('mxRp').onclick=()=>rp1Panel())
 const type=board.type,list=pins[type].filter(p=>p.num!=null&&muxFns(type,p.num).length).map(p=>p.num).filter((n,i,a)=>a.indexOf(n)===i)
 if(!list.includes(muxChoice[type]))muxChoice[type]=wirePins[type]?.[0]??list[0]
 panel('Fonctions des broches',note(partLabel(board)+' : une broche a plusieurs fonctions, mais une seule à la fois. Le programme choisit en ouvrant une liaison ou avec pinMode().')+
  action('mxRun','Démarrer','play','primary')+
  '<h3>Broches employées</h3><div id="mxPins"></div>'+
  '<h3>Une broche en détail</h3><label>Broche<select id="mxPick">'+options(list.map(n=>[String(n),muxPin(type,n)]),String(muxChoice[type]))+'</select></label><div id="mxFuncs"></div>'+
  '<h3>Liaisons ouvertes</h3><div id="mxBus"></div>'+
  '<details><summary>Broches possibles pour chaque liaison</summary>'+Object.keys(muxRoles).map(kind=>{
   const sets=muxSets(type,kind);return sets.length?'<h4>'+muxTitles[kind][0].toUpperCase()+muxTitles[kind].slice(1)+'</h4>'+elTable(['Contrôleur','Broches'],sets.map(s=>['<code>'+esc(s.unit)+'</code>',esc(muxSay(type,kind,s))])):''
  }).join('')+'</details>'+
  '<details><summary>Ce qui n’est pas simulé</summary>'+note('Le réglage de Linux au démarrage, la vidéo, le son I²S, les cartes mémoire et les coprocesseurs. Le studio laisse ouvrir toute liaison que la puce permet, sans demander de l’activer avant.')+'</details>')
 $('mxRun').onclick=()=>$('run').click()
 live6('mxRun',el=>{const text=running?'Pause':vm?'Reprendre':'Démarrer';if(el.dataset.t!==text){el.dataset.t=text;el.innerHTML=icon(running?'pause':'play')+'<span>'+text+'</span>'}})
 $('mxPick').onchange=e=>{muxChoice[type]=+e.target.value}
 const machineOf=()=>muxRunning().find(m=>m.model===type)
 netLive('mxPins',()=>{
  const m=machineOf();if(!m)return note('Démarre la simulation pour voir les broches au travail.')
  const used=list.map(n=>muxState(m,n)).filter(s=>s.used)
  return (used.length?elTable(['Broche','Fonction','Sens','Niveau'],used.map(s=>['<b>'+esc(muxPin(type,s.n))+'</b>','<code>'+esc(s.name)+'</code>'+(s.mode!=null?'<br><small>mode '+s.mode+'</small>':''),s.out?'Sortie':'Entrée',s.duty!=null?Math.round(s.duty*100)+' %':s.level?'1 · haut':'0 · bas'])):note('Le programme n’emploie encore aucune broche.'))+
   [...m.mux.notes].map(t=>note(esc(t))).join('')
 })
 netLive('mxFuncs',()=>{
  const n=muxChoice[type],m=machineOf(),now=m?.mux.pins.get(n)?.name,plain=m&&!now&&muxState(m,n).used
  const items=[['GPIO',plain],...muxFns(type,n).map(f=>[f.name,f.name===now,f.mode])]
  return '<ul class="rpFuncs">'+items.map(([name,on,mode])=>'<li'+(on?' class="on" aria-current="true"':'')+'>'+(mode!=null?'<small>'+mode+'</small> ':'')+'<code>'+esc(name)+'</code>'+(on?' <b>choisie</b>':'')+'</li>').join('')+'</ul>'
 })
 netLive('mxBus',()=>{
  const units=[...machineOf()?.mux.units.values()||[]]
  if(!units.length)return note('Aucune liaison ouverte.')
  return units.map(u=>'<section class="netCard"><div><strong>'+esc(u.unit)+'</strong><p>'+u.pins.map(([n,f])=>esc((f.role||f.name)+' '+muxPin(type,n))).join(', ')+'</p>'+
   (u.count?'<p>'+u.count+(u.kind==='SPI'?' octet':' trame')+(u.count>1?'s':'')+'</p>':'')+(muxHeld(machineOf().mux,u)?'':'<p class="warn">Une broche a changé de fonction : ouvre la liaison de nouveau.</p>')+'<p>'+esc(muxEnable(type,u.unit))+'</p></div></section>').join('')
 })
}
register('Simulation','Fonctions des broches',()=>muxPanel(),'chip','broche fonction multiplexage pinmux raspberry pi 4 orange pi banana pi beaglebone i2c spi uart série pwm overlay linux config')
