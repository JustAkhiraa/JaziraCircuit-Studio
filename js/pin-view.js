// Repères des broches sur le montage : fonction, position ou nom dans le programme (points 16 et 17), et lignes d'un faisceau (26).
// Les fonctions viennent de pin-jobs.js. Réglages de l'utilisateur, jamais écrits dans le projet.
const pinShowChoices=[['','Ne rien montrer'],['tout','Toutes les broches'],...Object.entries(pinKinds).map(([k,v])=>[k,v[0]])]
const pinNaming=()=>pinNamings.some(([k])=>k===prefs.naming)?prefs.naming:'nom'
// Nom court, sans le numéro de connecteur : « D21 », « GPIO 2 », « GND ».
function pinShort(type,pin){
 const naming=pinNaming();if(naming!=='nom')return pinCalled(type,pin,naming)
 if(pin.num==null&&pin.label)return String(pin.label)
 const all=String(pin.name||pin.label||pin.id).split(/ · | \/ /),good=all.find(s=>/[A-Za-z]/.test(s)&&!/^(?:[PJ]\d*\.?\d+|D)$/.test(s))
 if((type==='bone'||type==='green')&&(!good||/^GPIO/.test(good)))return pinInCode(type,pin)
 return (good||all[0]).replace(/\.\d+$/,'')
}
// Texte lu au survol et dans les listes.
function pinTitle(p,pin){
 const name=pin.name||pin.label||pin.id;if(!isBoard(p))return name
 const naming=pinNaming(),head=naming==='nom'?name:naming==='position'?'Position '+pinSpot(p.type,pin)+' · '+name:pin.num==null?name:pinInCode(p.type,pin)+' dans le programme · '+name
 if(!prefs.pinShow)return head
 const jobs=pinJobs(p.type,pin).filter(j=>prefs.pinShow==='tout'||j.kind===prefs.pinShow).filter(j=>!name.includes(j.text)).slice(0,5)
 return head+(jobs.length?' · '+jobs.map(j=>j.text).join(', '):'')
}
const pinOrder=['garde','masse','alim','i2c','spi','uart','dac','adc','touch','pwm']
function pinFlag(type,pin){
 const show=prefs.pinShow,jobs=pinJobs(type,pin)
 if(show==='tout'){const main=pinOrder.map(k=>jobs.find(j=>j.kind===k&&j.main)).find(Boolean)||jobs[0];return {text:pinShort(type,pin),color:main?pinKinds[main.kind][2]:'#52525b',full:true}}
 const mine=jobs.filter(j=>j.kind===show);if(!mine.length)return null
 const best=mine.find(j=>j.main)||mine[0],text=show==='garde'?'!':show==='masse'||show==='alim'||pinNaming()!=='nom'?pinShort(type,pin):best.text.replace(/^(I2C|SPI|UART|USART|LPUART)\d+ /,m=>m.replace(/^\D+(?=\d)/,'').replace(/^2C/,'').trim()+' ').replace('tactile','T')
 return {text,color:pinKinds[show][2],full:best.main}
}
// Une étiquette par broche, tournée vers l'extérieur de la carte ; vers l'intérieur si une autre broche la gêne.
function pinFlags(p){
 const list=pins[p.type],xs=list.map(q=>q.x),ys=list.map(q=>q.y),[l,r,t,b]=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)],[bx,by,bw,bh]=catalog[p.type].box.split(' ').map(Number)
 const wide=r-l>b-t
 let art=''
 for(const pin of list){
  const f=pinFlag(p.type,pin);if(!f)continue
  // Une rangée horizontale pousse ses étiquettes en haut ou en bas ; une colonne, à gauche ou à droite.
  const row=list.filter(q=>q!==pin&&Math.abs(q.y-pin.y)<2).length,col=list.filter(q=>q!==pin&&Math.abs(q.x-pin.x)<2).length,flat=row===col?wide:row>col
  let dx=0,dy=0;if(flat)dy=pin.y-by<by+bh-pin.y?-1:1;else dx=pin.x-bx<bx+bw-pin.x?-1:1
  if(list.some(q=>q!==pin&&(flat?Math.abs(q.x-pin.x)<6&&(q.y-pin.y)*dy>4&&(q.y-pin.y)*dy<30:Math.abs(q.y-pin.y)<6&&(q.x-pin.x)*dx>4&&(q.x-pin.x)*dx<30))){dx=-dx;dy=-dy}
  const w=Math.max(13,f.text.length*5.3+7),turn=dy?-90:0,cx=pin.x+dx*(9+w/2),cy=pin.y+dy*(9+w/2)
  art+='<g transform="translate('+cx+' '+cy+') rotate('+turn+')">'+rect(-w/2,-6.2,w,12.4,f.full?f.color:'#fff',3.2)+(f.full?'':'<rect x="'+(-w/2+.6)+'" y="-5.6" width="'+(w-1.2)+'" height="11.2" rx="2.8" fill="none" stroke="'+f.color+'" stroke-width="1.2"/>')+txt(0,3.1,esc(f.text),8.6,f.full?'#fff':f.color)+'</g>'+dot(pin.x,pin.y,7.6,'none','stroke="'+f.color+'" stroke-width="2"')
 }
 return art
}
function paintPinFlags(){
 $('pinFlags')?.remove()
 if(schematic||!prefs.pinShow)return
 const art=parts.filter(isBoard).map(p=>'<g transform="translate('+p.x+' '+p.y+') rotate('+(p.rot||0)+')">'+pinFlags(p)+'</g>').join('')
 if(art)$('world').insertAdjacentHTML('beforeend','<g id="pinFlags" pointer-events="none" aria-hidden="true">'+art+'</g>')
}
{const base=decorate;decorate=function(){base();paintPinFlags()}}
let pinBoard=''
function pinViewPanel(kind){
 if(typeof kind==='string')prefs.pinShow=kind
 const boards=parts.filter(isBoard),first=boards.find(p=>p.id===pinBoard)||boards.find(p=>p.id===selected)||controller()
 if(!first)return toast('Ajoute une carte pour voir ses broches.')
 pinBoard=first.id
 panel('Broches par fonction',note('Chaque broche porte une étiquette sur le montage. Une étiquette pleine montre le choix habituel, une étiquette vide un autre choix possible.')+
  pair(pick('pvKind','Faire ressortir',pinShowChoices,prefs.pinShow||''),pick('pvName','Nommer les broches par',pinNamings,pinNaming()))+
  (boards.length>1?pick('pvBoard','Carte',boards.map(p=>[p.id,partLabel(p)]),pinBoard):'')+
  '<div id="pvTable" class="pinTable"></div>'+pair(action('pvSee','Voir sur le montage','eye','primary'),action('pvOff','Retirer les étiquettes','close')),true)
 const paint=()=>{
  const p=part(pinBoard),show=val('pvKind'),rows=pins[p.type].map(pin=>({pin,jobs:pinJobs(p.type,pin)})).filter(r=>show&&show!=='tout'?r.jobs.some(j=>j.kind===show):r.jobs.length||r.pin.num!=null)
  const chips=pinChipOf[p.type]&&['i2c','spi','uart'].includes(show)?note('Sur un ESP32, un bus accepte presque toute broche libre. La liste montre les broches par défaut du cœur Arduino.'):''
  const wifi=p.type.startsWith('esp')&&show==='adc'?note('GPIO 0, 2, 4, 12 à 15 et 25 à 27 : l’entrée analogique ne marche pas quand le Wi-Fi est allumé. Préfère les GPIO 32 à 39.'):''
  $('pvTable').innerHTML=chips+wifi+(rows.length?elTable(['Broche','Position','Programme','Fonctions'],rows.map(({pin,jobs})=>[esc(pin.name||pin.label||pin.id),esc(pinSpot(p.type,pin)),esc(pinInCode(p.type,pin)||'·'),jobs.map(j=>'<span class="pinJob'+(j.main?' main':'')+'" style="--job:'+pinKinds[j.kind][2]+'">'+esc(j.text)+'</span>').join(' ')||'entrée ou sortie'])):note('Aucune broche de cette carte n’a cette fonction.'))
 }
 const keep=()=>{prefs.pinShow=val('pvKind');prefs.naming=val('pvName');persist('ocs-prefs',prefs);render();paint()}
 $('pvKind').onchange=$('pvName').onchange=keep
 if($('pvBoard'))$('pvBoard').onchange=()=>{pinBoard=val('pvBoard');paint()}
 $('pvSee').onclick=()=>{if(!prefs.pinShow){prefs.pinShow='tout';persist('ocs-prefs',prefs)}closePanel();showCanvas();render();toast('Pour retirer les étiquettes : Atelier, « Broches par fonction ».')}
 $('pvOff').onclick=()=>{prefs.pinShow='';persist('ocs-prefs',prefs);closePanel();render()}
 paint()
}
register('Montage','Broches par fonction',()=>pinViewPanel(),'chip','GPIO PWM I2C SPI UART analogique masse numérotation position connecteur couleur')

// ── Lignes d'un faisceau ───────────────────────────────────────────────
const openBundles=new Set()
function bundlePanel(name){
 const lines=bundleLines(name);if(!lines.length)return
 const net=vm?io:network(pressed)
 panel('Faisceau « '+name+' »',note(lines.length+(lines.length>1?' fils':' fil')+'. Déplie le faisceau pour suivre chaque fil sur le montage.')+
  '<ul class="bundleList">'+lines.map((l,k)=>{
   const v=vm?net.voltage(l.from):undefined
   return '<li><span class="swatch" style="background:'+palette[l.color]+'"></span><span>'+esc(pinLabel(l.from))+' → '+esc(pinLabel(l.to))+(l.bus&&l.bus!==name?'<small>'+esc(l.bus)+'</small>':'')+(v!==undefined?'<small>'+v.toLocaleString('fr-FR',{maximumFractionDigits:2})+' V</small>':'')+(l.twin?'<small class="warn">Ce fil en double un autre.</small>':'')+'</span>'+b('bl'+k,'Montrer ce fil','eye','')+'</li>'
  }).join('')+'</ul>'+
  pair(action('blOpen',prefs.fold&&!openBundles.has(name)?'Déplier':'Replier','layers','primary'),viewGuardOn()?'':action('blFree','Défaire le faisceau','trash')))
 lines.forEach((l,k)=>$('bl'+k).onclick=()=>{openBundles.add(name);selected='w'+l.i;closePanel();showCanvas();render()})
 $('blOpen').onclick=()=>{
  if(prefs.fold&&!openBundles.has(name))openBundles.add(name);else{prefs.fold=true;openBundles.delete(name);persist('ocs-prefs',prefs)}
  closePanel();render()
 }
 if($('blFree'))$('blFree').onclick=()=>{remember();for(const l of lines)wires[l.i][5]='';closePanel();changed()}
}
const viewGuardOn=()=>typeof viewOnly!=='undefined'&&viewOnly
