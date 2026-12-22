// Écran « Contrôleur RP1 » : ce que chaque broche du Raspberry Pi 5 fait vraiment, et ses registres. La logique est dans rp1.js.
let rp1Choice=17
// Cartes Raspberry Pi 5 en marche : la carte active d'abord.
const rp1Running=()=>[vm,...(typeof others==='undefined'?[]:others.map(o=>o.run))].filter(m=>m?.rp1)
function rp1Panel(){
 const board=parts.find(p=>rp1Has(p.type))
 if(!board)return panel('Contrôleur RP1',note('Cet écran sert au Raspberry Pi 5 : son contrôleur RP1 gère les 28 broches GPIO.')+note('Ajoute un Raspberry Pi 5 au montage, ou ouvre l’exemple « Raspberry Pi 5 · Lampe inclinée ».')+action('rpGallery','Ouvrir les exemples','book','primary'),false),void($('rpGallery').onclick=()=>exampleGallery())
 panel('Contrôleur RP1',note('Le processeur du Raspberry Pi 5 ne touche pas ses broches : le RP1 le fait à sa place. Chaque broche choisit une fonction parmi neuf.')+
  action('rpRun','Démarrer','play','primary')+
  '<h3>Broches employées</h3><div id="rpPins"></div>'+
  '<h3>Une broche en détail</h3><label>GPIO<select id="rpPick">'+options(rp1Range(28,n=>[String(n),'GPIO '+n]),String(rp1Choice))+'</select></label><div id="rpFuncs"></div><div id="rpRegs"></div>'+
  '<h3>Bus</h3><div id="rpBus"></div>'+
  '<details><summary>Ce qui n’est pas simulé</summary>'+note('Le filtre anti-rebond, le DMA, les blocs PIO, l’affichage DPI, le son I²S, la carte SDIO, l’USB et l’Ethernet. Le trajet sur PCI Express, environ une microseconde par écriture, n’est pas compté.')+'<p>Source : <a href="'+rp1Source+'" target="_blank" rel="noopener">RP1 Peripherals, Raspberry Pi</a></p></details>',true)
 $('rpRun').onclick=()=>$('run').click()
 live6('rpRun',el=>{const text=running?'Pause':vm?'Reprendre':'Démarrer';if(el.dataset.t!==text){el.dataset.t=text;el.innerHTML=icon(running?'pause':'play')+'<span>'+text+'</span>'}})
 $('rpPick').onchange=e=>{rp1Choice=+e.target.value}
 const machineOf=()=>rp1Running()[0]
 netLive('rpPins',()=>{
  const m=machineOf();if(!m)return note('Démarre la simulation pour voir les broches au travail.')
  const list=rp1Range(28,n=>rp1Pin(m,n)).filter(p=>p.used)
  if(!list.length)return note('Le programme n’emploie encore aucune broche.')
  return elTable(['GPIO','Fonction','Sens','Niveau','Fronts'],list.map(p=>['<b>'+p.n+'</b>','<code>'+esc(p.name)+'</code>'+(p.soft?'<br><small>'+esc(p.soft)+'</small>':''),p.oe?'Sortie':'Entrée',p.duty!=null?Math.round(p.duty*100)+' %':p.level?'1 · haut':'0 · bas',p.mask||p.edges?p.edges+(p.mask?'<br><small>'+p.irqs+' appel'+(p.irqs>1?'s':'')+'</small>':''):'<small>0</small>']))+
   [...m.rp1.notes].map(note).join('')
 })
 netLive('rpFuncs',()=>{
  const m=machineOf(),now=m?rp1Pin(m,rp1Choice).fsel:null
  return '<ul class="rpFuncs">'+rp1Functions(rp1Choice).map((f,i)=>'<li'+(i===now?' class="on" aria-current="true"':'')+'><small>a'+i+'</small> <code>'+esc(f==='-'?'réservée':f)+'</code>'+(i===now?' <b>choisie</b>':'')+'</li>').join('')+'</ul>'
 })
 netLive('rpRegs',()=>{
  const m=machineOf();if(!m)return ''
  return rp1Decode(m,rp1Choice).map(r=>'<section class="netCard"><div><strong>'+esc(r.name)+'</strong><p><code>'+rp1Hex(r.value)+'</code> à l’adresse <code>'+rp1Hex(r.address)+'</code></p>'+r.facts.map(f=>'<p>'+esc(f)+'</p>').join('')+'</div></section>').join('')
 })
 netLive('rpBus',()=>{
  const c=machineOf()?.rp1,rows=[]
  for(const [u,b] of Object.entries(c?.i2c||{}))rows.push(['<code>I2C'+u+'</code>','SDA '+b.sda+', SCL '+b.scl,b.frames+' trame'+(b.frames>1?'s':'')+(b.missing?', '+b.missing+' sans réponse':'')])
  for(const [u,b] of Object.entries(c?.spi||{}))rows.push(['<code>SPI'+u+'</code>','SCK '+b.sck+', MOSI '+b.mosi+', MISO '+b.miso,b.bytes+' octet'+(b.bytes>1?'s':'')])
  for(const [u,b] of Object.entries(c?.uart||{}))rows.push(['<code>UART'+u+'</code>',[b.tx!=null&&'TX '+b.tx,b.rx!=null&&'RX '+b.rx].filter(Boolean).join(', '),'ouverte'])
  return rows.length?elTable(['Contrôleur','Broches','Trafic'],rows):note('Aucun bus ouvert. I²C possible sur '+rp1Pairs.map(p=>p.sda+' et '+p.scl).join(', ')+'.')
 })
}
register('Simulation','Contrôleur RP1 du Raspberry Pi 5',()=>rp1Panel(),'chip','rp1 raspberry pi 5 broche fonction registre funcsel pads ctrl status interruption gpio i2c spi pwm uart')
