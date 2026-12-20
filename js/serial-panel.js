// Écran « Liaisons série » : qui parle à qui, à quelle vitesse, et ce qui empêche les octets de passer. La logique est dans serial.js.
function serialPanel(){
 const names=()=>parts.filter(isBoard).length
 panel('Liaisons série',note('Un TX va sur le RX d’en face, avec une masse commune. Les deux côtés gardent la même vitesse.')+
  action('slRun','Démarrer','play','primary')+'<div id="slList"></div>'+
  '<h3>Broches de cette carte</h3><div id="slPins"></div>'+
  pair(action('slScope','Voir les signaux','search'),action('slMulti','Programmes des cartes','code')),true)
 $('slRun').onclick=()=>$('run').click()
 live6('slRun',el=>{const text=running?'Pause':vm?'Reprendre':'Démarrer';if(el.dataset.t!==text){el.dataset.t=text;el.innerHTML=icon(running?'pause':'play')+'<span>'+text+'</span>'}})
 $('slScope').onclick=()=>analyserPanel()
 $('slMulti').hidden=names()<2;$('slMulti').onclick=()=>multiPanel()
 const cpu=controller(),units=serialUnits[cpu?.type]
 $('slPins').innerHTML=units?elTable(['Liaison','TX','RX'],units.flatMap((u,i)=>u?[['<code>Serial'+(i||'')+'</code>','<code>'+serialPinName(cpu,u[0])+'</code>','<code>'+serialPinName(cpu,u[1])+'</code>']]:[]))+note(serialAvr(cpu.type)?'SoftwareSerial ouvre d’autres liaisons, lentes de préférence (9 600 bauds).':'D’autres broches se choisissent avec begin(vitesse, SERIAL_8N1, rx, tx).'):note('Cette carte n’a pas de broches série connues du studio.')
 netLive('slList',()=>{
  const list=vm&&io?.lan?serialReport(io.lan):[]
  if(!list.length)return note(vm?'Aucune liaison ouverte sur un fil. Le programme doit appeler begin(), et TX ou RX doit être relié.':'Démarre la simulation pour voir les liaisons ouvertes.')
  return list.map(e=>'<section class="netCard"><div><strong>'+esc(e.name)+'</strong><p>'+e.baud+' bauds · '+e.format+' · '+e.sent+' octet'+(e.sent>1?'s':'')+' envoyé'+(e.sent>1?'s':'')+', '+e.got+' reçu'+(e.got>1?'s':'')+'</p>'+
   (e.to.length?'<p>Envoie vers '+esc(e.to.join(', '))+'</p>':'')+(e.from.length?'<p>Écoute '+esc(e.from.join(', '))+'</p>':'')+
   (e.out?'<p>Envoyé : <code>'+esc(serialText(e.out))+'</code></p>':'')+(e.seen?'<p>Reçu : <code>'+esc(serialText(e.seen))+'</code></p>':'')+
   e.notes.map(n=>'<p class="warn">'+esc(n)+'</p>').join('')+'</div></section>').join('')
 })
}
const serialPinName=(p,num)=>{const k=pins[p.type].find(x=>x.num===num);return esc(k?k.label:String(num))}
register('Simulation','Liaisons série',()=>serialPanel(),'code','uart serial1 serial2 softwareserial tx rx bauds machine.uart deux cartes')
