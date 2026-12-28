// Mémoire du badge : ce que contient chaque secteur, qui peut le lire, et remise à neuf.
let badgeSector=0,badgeReader=''
const badgeReaders=()=>parts.filter(p=>p.type==='rfid')
// Un badge posé reste devant le lecteur jusqu'à ce qu'on le retire.
function holdBadge(p,on){p.badge=p.badgeHeld=!!on;badgeButton(p)}
function badgeButton(p){const el=$('badge')?.querySelector('span');if(el&&selected===p.id)el.textContent=p.badgeHeld?'Retirer le badge':p.badge?'Badge détecté':'Passer un badge'}
const badgeAscii=b=>b.some(v=>v)?b.map(v=>v>31&&v<127?String.fromCharCode(v):'·').join(''):'vide'
// Seize octets : un par un sur grand écran, par quatre quand la place manque.
const badgeHex=b=>bytesHex(b).match(matchMedia('(max-width:640px)').matches?/.{8}/g:/../g).join(' ')
// Une phrase par droit, dans l'ordre utile à un débutant.
function badgeRightsText(trailer){
 const bits=badgeAccess(trailer);if(!bits)return ['Les droits d’accès sont faux : un vrai badge a perdu ce secteur.']
 const who=k=>({'':'personne',A:'la clé A',B:'la clé B',AB:'les deux clés'})[k]
 const text=i=>{const [r,w,up]=badgeData[bits[i]];return 'lu par '+who(r)+', écrit par '+who(w)+(up?', augmenté par '+who(up):'')+'.'},at=badgeSector*4
 if(bits[0]===bits[1]&&bits[1]===bits[2])return ['Blocs '+at+' à '+(at+2)+' : '+text(0)]
 return [0,1,2].map(i=>'Bloc '+(at+i)+' : '+text(i))
}
const badgeKind=(n,b)=>n===0?'fabricant':n%4===3?'clés et droits':isValueBlock(b)?'valeur : '+blockValue(b):badgeAscii(b)
function badgeRow(p,n){
 const b=badgeBlock(p,n)
 return '<label class="badgeRow"><span>Bloc '+n+'<small>'+esc(badgeKind(n,b))+'</small></span><input id="bdg'+n%4+'" value="'+badgeHex(b)+'" spellcheck="false" autocapitalize="characters" autocorrect="off" maxlength="60"'+(n===0?' readonly':'')+'></label>'
}
function badgePanel(id=badgeReader){
 const list=badgeReaders()
 if(!list.length){panel('Mémoire du badge',note('Ajoute un lecteur RC522 au montage. L’exemple « Porte-monnaie sur badge » en contient un.')+action('bdgEx','Exemples','book'));$('bdgEx').onclick=()=>exampleGallery();return}
 const p=list.find(x=>x.id===id)||list[0],first=badgeSector*4,trailer=badgeBlock(p,first+3),changed=Object.keys(p.cards?.[badgeName(p)]||{}).map(n=>+n>>2),fresh=!changed.length
 badgeReader=p.id
 panel('Mémoire du badge',note('Un badge MIFARE Classic garde 1 024 octets : 16 secteurs de 4 blocs. Il faut une clé pour ouvrir un secteur. Le dernier bloc contient ces clés et les droits.')+
  (list.length>1?pick('bdgPart','Lecteur',list.map(x=>[x.id,x.id]),p.id):'')+
  pair(input('bdgName','Badge',badgeName(p),'text','maxlength="32" spellcheck="false" autocapitalize="characters"'),pick('bdgSector','Secteur',Array.from({length:16},(_,n)=>[n,n+(changed.includes(n)?' · modifié':'')]),badgeSector))+
  '<div class="badgeRows">'+[0,1,2,3].map(k=>badgeRow(p,first+k)).join('')+'</div>'+
  '<ul class="badgeRights">'+badgeRightsText(trailer).map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>'+
  '<div class="anTools">'+action('bdgHold',p.badgeHeld?'Retirer le badge':'Laisser le badge posé','wire','primary')+(fresh?'':action('bdgReset','Remettre ce badge à neuf','rotate'))+'</div>',true)
 if($('bdgPart'))$('bdgPart').onchange=()=>badgePanel(val('bdgPart'))
 $('bdgSector').onchange=()=>{badgeSector=+val('bdgSector');badgePanel(p.id)}
 $('bdgName').onchange=()=>{remember();p.uid=val('bdgName').trim().slice(0,32)||'A001';save();render();badgePanel(p.id)}
 for(let k=0;k<4;k++){
  const n=first+k,el=$('bdg'+k);if(!n)continue
  el.onchange=()=>{
   const hex=el.value.replace(/\s/g,'')
   if(!/^[\da-f]{32}$/i.test(hex)){el.setAttribute('aria-invalid','true');return notice('Bloc '+n+' : écris 16 octets, soit 32 chiffres de 0 à 9 ou de A à F.')}
   if(k===3&&!badgeAccess(hexBytes(hex))){el.setAttribute('aria-invalid','true');return notice('Ces droits d’accès sont faux. Un vrai badge perdrait ce secteur : le bloc n’est pas changé.')}
   remember();badgeStore(p,n,hexBytes(hex));save();render();badgePanel(p.id);notice('Bloc '+n+' écrit.')
  }
 }
 $('bdgHold').onclick=()=>{holdBadge(p,!p.badgeHeld);badgePanel(p.id);notice(p.badgeHeld?'Le badge reste devant le lecteur.':'Badge retiré.')}
 if($('bdgReset'))$('bdgReset').onclick=()=>{remember();delete p.cards[badgeName(p)];if(!Object.keys(p.cards).length)delete p.cards;save();render();badgePanel(p.id);notice('Badge remis à neuf. Annuler le remet comme avant.')}
 // Le programme écrit pendant que l'écran est ouvert : on relit les blocs, sauf celui que l'on modifie.
 let seen=p.cardSeen||0
 livePanel('notice',()=>{if((p.cardSeen||0)===seen)return;seen=p.cardSeen;for(let k=0;k<4;k++){const el=$('bdg'+k),b=badgeBlock(p,first+k);if(!el||document.activeElement===el)continue;el.value=badgeHex(b);el.closest('label').querySelector('small').textContent=badgeKind(first+k,b)}})
}
register('Simulation','Mémoire du badge',()=>badgePanel(),'chip','RC522 RFID MIFARE secteur bloc clé A B lire écrire badge posé porte-monnaie')
