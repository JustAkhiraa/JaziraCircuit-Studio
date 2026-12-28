// Réglages de l’analyseur : déclenchement, voies affichées et bus décodé.
// Une partie de la fenêtre de l’analyseur, ouverte par analyserPanel() (trace-panel.js). « cx » réunit ce que les parties partagent.
function traceSettings(cx){
 const {s,redraw,frames,goto}=cx
 // Déclenchement.
 const bytesField=(id,label,v,extra='')=>input(id,label,v==null?'':hex2(v),'text','placeholder="tous" autocapitalize="off" autocorrect="off" spellcheck="false" '+extra)
 const uartFields=(p,o)=>pick(p+'Key','Voie',keyOptions(),o.key)+input(p+'Baud','Débit (bauds)',o.baud||115200,'number','min="50" max="4000000"')+pick(p+'Format','Format',['8N1','8E1','8O1','7N1','7E1','7O1','8N2'],(o.bits||8)+(o.parity||'N')+(o.stop||1))
 const readUart=(p,o)=>{const f=val(p+'Format');Object.assign(o,{key:val(p+'Key'),baud:Math.max(50,+val(p+'Baud')||115200),bits:+f[0],parity:f[1],stop:+f[2]})}
 const trigger=()=>{
  const t=s.trig,k=t.kind
  if(['i2c','spi','uart'].includes(k)&&!(k==='uart'?t.key:k==='i2c'?t.sda:t.mosi))Object.assign(t,busDefaults(k))
  let fields=''
  if(k==='edge')fields=pick('trKey','Voie',keyOptions(),t.key||(t.key=shownKeys()[0]||''))+pick('trDir','Front',[['up','Montant'],['down','Descendant'],['both','Les deux']],t.dir)
  if(k==='pattern')fields='<div class="anBits">'+shownKeys().map(key=>pick('trBit'+key.replace(/\W/g,'_'),traceLabel(key),[['x','Sans effet'],['0','0'],['1','1']],t.bits?.[key]||'x')).join('')+'</div>'+input('trHold','Tenu au moins (ms, 0 = tout de suite)',t.hold||0,'number','min="0" step="any"')
  if(k==='i2c')fields=pick('trSda','SDA',keyOptions(),t.sda)+pick('trScl','SCL',keyOptions(),t.scl)+bytesField('trAddress','Adresse',t.address)+pick('trWay','Sens',[['','Lecture ou écriture'],['write','Écriture'],['read','Lecture'],['nack','Sans réponse']],t.way)+bytesField('trValue','Avec cet octet',t.value)
  if(k==='spi')fields=pick('trMosi','MOSI',keyOptions(),t.mosi)+pick('trSck','SCK',keyOptions(),t.sck)+pick('trMiso','MISO',keyOptions('Aucune'),t.miso)+pick('trCs','CS',keyOptions('Aucune'),t.cs)+bytesField('trValue','Octet',t.value)
  if(k==='uart')fields=uartFields('tr',t)+input('trText','Octets ou texte',t.text||'','text','placeholder="0x41 0x0D ou OK" autocapitalize="off" autocorrect="off" spellcheck="false"')+check('trError','Seulement une erreur de parité ou de débit',t.error)
  if(k==='serial')fields=input('trText','Texte du message',t.text||'','text','autocapitalize="off" autocorrect="off" spellcheck="false"')
  $('anTrig').innerHTML=pick('trKind','Condition',[['edge','Front sur une voie'],['pattern','Motif sur plusieurs voies'],['i2c','Adresse ou octet I²C'],['spi','Octet SPI'],['uart','Octet ou erreur UART'],['serial','Message du moniteur série'],['error','Panne, erreur ou redémarrage']],k)+(fields?'<div class="pair">'+fields+'</div>':'')+
   '<div class="pair">'+input('trSpan','Durée gardée (ms)',s.span,'number','min="0.01" max="60000" step="any"')+'<label>Part gardée avant : <output id="trPreOut"></output><input type="range" id="trPre" min="0" max="95" step="5" value="'+s.pre+'"></label></div>'+
   '<div class="pair">'+pick('trMode','Nombre de captures',[['once','Une seule'],['each','À chaque fois, 20 au plus']],s.mode)+check('trStop','Mettre en pause à la fin',s.stop)+check('trBus','Compter la durée des bus dans le programme',!!lab.busTime)+'</div>'
  const pre=()=>{$('trPreOut').textContent=s.pre+' % ('+traceTime(s.span*s.pre/100)+')'};pre()
  const read=()=>{
   if(t.kind!==val('trKind')){t.kind=val('trKind');save();trigger();return}
   if($('trDir'))t.dir=val('trDir')
   if(k==='edge')t.key=val('trKey')
   if(k==='pattern'){t.bits=Object.fromEntries(shownKeys().map(key=>[key,val('trBit'+key.replace(/\W/g,'_'))]).filter(([,v])=>v!=='x'));t.hold=Math.max(0,+val('trHold')||0)}
   const one=id=>{const v=parseBytes(val(id));if(v&&v.length!==1){notice('Écris un seul octet, par exemple 0x3C ou 60.');return null}return v?.[0]??null}
   if(k==='i2c'){Object.assign(t,{sda:val('trSda'),scl:val('trScl'),way:val('trWay'),address:one('trAddress'),value:one('trValue')});if(t.address>127){t.address=null;notice('Une adresse I²C va de 0x00 à 0x7F.')}}
   if(k==='spi')Object.assign(t,{mosi:val('trMosi'),sck:val('trSck'),miso:val('trMiso'),cs:val('trCs'),value:one('trValue')})
   if(k==='uart'){readUart('tr',t);t.text=val('trText');t.error=$('trError').checked;t.bytes=parseBytes(t.text)}
   if(k==='serial')t.text=val('trText')
   s.span=Math.max(.01,Math.min(60000,+val('trSpan')||100));s.mode=val('trMode');s.stop=$('trStop').checked
   if(!!lab.busTime!==$('trBus').checked){lab.busTime=+$('trBus').checked;if(vm)halt();notice(lab.busTime?'Les échanges sur les bus font maintenant attendre le programme, comme sur une vraie carte.':'Les échanges sur les bus sont de nouveau instantanés pour le programme.')}
   pre();save();redraw()
  }
  $('anTrig').onchange=read
  $('trPre').oninput=()=>{s.pre=+val('trPre');pre()}
 }
 trigger()
 // Voies et noms.
 const channels=()=>{
  const keys=traceKeys(),shown=shownKeys()
  $('anKeys').innerHTML=note('Choisis jusqu’à huit voies. Un nom reste le même sur le schéma, à l’écran et dans les fichiers CSV et VCD.')+'<div class="traceChoices">'+keys.map(k=>check('anKey_'+k.replace(/\W/g,'_'),traceLabel(k)+(traceLabels[k]&&/^\d+$/.test(k)?' ('+k+')':''),shown.includes(k))).join('')+'</div>'+pick('anAnalog','Voie dessinée aussi en volts',keyOptions('Aucune'),s.analog)+action('anNames','Nommer une mesure sur le schéma','pen')
  for(const k of keys)$('anKey_'+k.replace(/\W/g,'_')).onchange=e=>{
   const next=keys.filter(q=>$('anKey_'+q.replace(/\W/g,'_')).checked)
   if(next.length>8){e.target.checked=false;return notice('Huit voies au plus. Décoche-en une autre d’abord.')}
   s.keys=next;save();redraw();if(s.trig.kind==='pattern')trigger()
  }
  $('anAnalog').onchange=()=>{s.analog=val('anAnalog');save();redraw()}
  $('anNames').onclick=()=>namesPanel()
 }
 channels()
 // Décodeur.
 const busFields=()=>{
  const u=s.bus
  if(u.kind&&!(u.key||u.sda||u.mosi))Object.assign(u,busDefaults(u.kind))
  $('anBus').innerHTML='<div class="pair">'+pick('bsKind','Bus',[['','Aucun'],['uart','UART (série)'],['i2c','I²C'],['spi','SPI']],u.kind)+(u.kind==='uart'?uartFields('bs',u):u.kind==='i2c'?pick('bsSda','SDA',keyOptions(),u.sda)+pick('bsScl','SCL',keyOptions(),u.scl):u.kind==='spi'?pick('bsMosi','MOSI',keyOptions(),u.mosi)+pick('bsSck','SCK',keyOptions(),u.sck)+pick('bsMiso','MISO',keyOptions('Aucune'),u.miso)+pick('bsCs','CS',keyOptions('Aucune'),u.cs):'')+'</div>'
  $('anBus').onchange=()=>{
   if(val('bsKind')!==u.kind){for(const k of Object.keys(u))delete u[k];u.kind=val('bsKind');Object.assign(u,busDefaults(u.kind));busFields();cx.finder()}
   else if(u.kind==='uart')readUart('bs',u)
   else if(u.kind==='i2c')Object.assign(u,{sda:val('bsSda'),scl:val('bsScl')})
   else if(u.kind==='spi')Object.assign(u,{mosi:val('bsMosi'),sck:val('bsSck'),miso:val('bsMiso'),cs:val('bsCs')})
   save();redraw();frames()
  }
 }
 busFields()
 $('anFrames').onclick=e=>{const t=e.target.closest('[data-at]');if(t)goto(+t.dataset.at,+t.dataset.to)}
}
