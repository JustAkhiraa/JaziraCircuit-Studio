// Lecteur d'écran (point 95). Chaque pièce et chaque borne du montage porte un nom, une fonction et un état.
// Une liste des pièces, au clavier, précède le canevas ; une fiche donne les bornes d'une pièce.
let readerTimer=0,readerLit=''
// Une phrase lue une fois par le lecteur d'écran, sans rien afficher.
function announce(text){
 let el=$('say')
 if(!el){document.body.insertAdjacentHTML('beforeend','<p id="say" class="srOnly" role="status" aria-live="polite"></p>');el=$('say')}
 el.textContent=''
 setTimeout(()=>{el.textContent=text},60)
}
// Après chaque dessin, un peu plus tard : sur un grand montage, la page reste fluide.
function labelStage(){clearTimeout(readerTimer);readerTimer=setTimeout(applyLabels,160)}
function applyLabels(){
 if(schematic||!$('world'))return
 const nets=conductiveNets(),lit=vm&&io?io.lights():{}
 readerLit=litKey(lit)
 stage.setAttribute('role','group');stage.setAttribute('aria-roledescription','montage')
 stage.setAttribute('aria-label','Montage, '+parts.length+' pièce'+(parts.length>1?'s':'')+' et '+wires.length+' fil'+(wires.length>1?'s':'')+'. Touche L pour la liste des pièces, B pour essayer le bouton.')
 for(const g of stage.querySelectorAll('#world > .device')){
  const p=part(g.dataset.id);if(!p)continue
  g.setAttribute('role','img');g.setAttribute('aria-roledescription','composant');g.setAttribute('aria-label',describePart(p,lit))
 }
 for(const el of stage.querySelectorAll('#contacts .pin')){el.setAttribute('role','img');el.setAttribute('aria-roledescription','borne');el.setAttribute('aria-label',describePin(el.dataset.key,nets))}
 const lines=$('wires')?.children||[]
 wires.forEach((w,i)=>{const g=lines[i];if(g){g.setAttribute('role','img');g.setAttribute('aria-label','Fil '+(wireNames[w[2]]||'').toLowerCase()+' de '+pinLabel(w[0])+' à '+pinLabel(w[1]))}})
 for(const el of stage.querySelectorAll('#world > :not(.device):not(#wires):not(#contacts):not(#draft)'))el.setAttribute('aria-hidden','true')
 partList(lit)
}
const litKey=lit=>parts.filter(p=>p.type==='led').map(p=>lit[p.id]>.05?1:0).join('')
// Pendant la simulation, seules les LED qui changent d'état refont les noms, une fois par seconde au plus.
function relabelRunning(){
 if(!vm||!io||schematic)return
 const lit=io.shown?.out||io.lights(),key=litKey(lit)+[...pressed].join()
 if(key===readerLit)return
 readerLit=key
 for(const g of stage.querySelectorAll('#world > .device')){const p=part(g.dataset.id);if(p&&(['led','touchPad'].includes(p.type)||roleTypes.bouton.includes(p.type)))g.setAttribute('aria-label',describePart(p,lit))}
 partList(lit)
}

// ── Liste des pièces ───────────────────────────────────────────────────
// Une seule entrée reçoit la tabulation ; les flèches passent à la suivante. La pièce choisie se sélectionne sur le montage.
function partList(lit={}){
 const nav=$('partNav');if(!nav)return
 const shown=parts.filter(p=>p.type!=='jonction'),ul=nav.querySelector('ul'),items=[...ul.children]
 const same=items.length===shown.length&&items.every((li,i)=>li.firstChild.dataset.part===shown[i].id)
 if(!same){
  const focused=document.activeElement?.dataset?.part
  ul.innerHTML=shown.map((p,i)=>'<li><button data-part="'+esc(p.id)+'" tabindex="'+(i?-1:0)+'"></button></li>').join('')||'<li><button tabindex="0" data-part="">Aucune pièce. Ouvre Composants pour en ajouter.</button></li>'
  if(focused)ul.querySelector('[data-part="'+CSS.escape(focused)+'"]')?.focus()
 }
 shown.forEach((p,i)=>{const btn=ul.children[i].firstChild,t=describePart(p,lit);if(btn.textContent!==t)btn.textContent=t})
 nav.querySelector('h2').textContent='Pièces du montage · '+shown.length
}
function moveInList(btn,step){
 const list=[...$('partNav').querySelectorAll('button[data-part]')],i=list.indexOf(btn),next=list[step==='home'?0:step==='end'?list.length-1:Math.max(0,Math.min(list.length-1,i+step))]
 if(!next)return
 for(const b2 of list)b2.tabIndex=b2===next?0:-1
 next.focus()
}
// Fiche d'une pièce : chaque borne avec sa fonction, ce à quoi elle est reliée et sa tension.
function partSheet(p){
 const nets=conductiveNets(),used=new Set(wires.flatMap(w=>w.slice(0,2)))
 const list=(layoutPins(p)||[]).filter(k=>!breadboardTypes.includes(p.type)||used.has(p.id+':'+k.id))
 panel(partLabel(p),note(describePart(p,vm?io.lights():{}))+(list.length?elTable(['Borne','Fonction','Reliée à',vm?'Tension':''].filter(Boolean),list.map(k=>{const key=p.id+':'+k.id,v=vm?io.voltage(key):undefined;return [esc(pinName(p,k)),esc(pinPurpose(p,k)),esc(linkedText(key,nets)),...(vm?[Number.isFinite(v)?v.toFixed(2).replace('.',',')+' V':'en l’air']:[])]})):note('Aucune borne branchée.'))+
  '<div class="pair">'+action('sheetSelect','Montrer sur le montage','cursor')+action('sheetWire','Câbler une borne','wire')+action('sheetPins','Brochage','chip')+(roleTypes.bouton.includes(p.type)||p.type==='touchPad'?action('sheetPress','Appuyer une seconde','hand'):'')+'</div>',true)
 $('sheetSelect').onclick=()=>{closePanel();navigate(p.id);stage.focus()}
 $('sheetWire').onclick=()=>wirePanel(undefined,[p.id+':'+(list[0]||layoutPins(p)[0]).id])
 $('sheetPins').onclick=()=>pinGuide(p)
 if($('sheetPress'))$('sheetPress').onclick=()=>{
  if(!running)$('run').click()
  pressed.add(p.id);setTimeout(()=>{pressed.delete(p.id);announce(tag(p)+' relâché.')},1000);announce(tag(p)+' appuyé.')
 }
}
function circuitText(){
 panel('Description du montage','<ul class="describe">'+describeCircuit(vm?io.lights():{}).map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>'+'<div class="pair">'+action('descCopy','Copier le texte','layers')+action('descSave','Télécharger (TXT)','download')+'</div>',true)
 const text=()=>describeCircuit(vm?io.lights():{}).join('\n')
 $('descCopy').onclick=async()=>notice(await copyText(text())?'Texte copié.':'Copie refusée par le navigateur.')
 $('descSave').onclick=()=>download(new Blob([text()+'\n'],{type:'text/plain'}),'txt',(val('title')||'montage')+'-description')
}
function installReader(){
 $('canvas').insertAdjacentHTML('afterbegin','<nav id="partNav" aria-labelledby="partNavTitle"><h2 id="partNavTitle">Pièces du montage</h2><ul></ul><p>Flèches pour passer d’une pièce à l’autre, Entrée pour la fiche, Échap pour revenir au montage.</p></nav>')
 const nav=$('partNav')
 nav.addEventListener('focusin',e=>{
  const id=e.target.dataset?.part
  if(id&&part(id)&&selected!==id){clearGroup();selected=id;render()}
 })
 nav.addEventListener('keydown',e=>{
  const btn=e.target.closest('button[data-part]');if(!btn)return
  const step={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1,Home:'home',End:'end'}[e.key]
  if(step!=null){e.preventDefault();e.stopPropagation();return moveInList(btn,step)}
  if(e.key==='Escape'){e.stopPropagation();stage.focus()}
 })
 nav.addEventListener('click',e=>{const id=e.target.closest('[data-part]')?.dataset.part;if(id&&part(id))partSheet(part(id));else if(e.target.closest('[data-part]'))openLibraryForFirstPart()})
 // L : aller à la liste des pièces depuis n'importe où, hors des champs.
 document.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()!=='l'||e.metaKey||e.ctrlKey||e.altKey||$('popup')?.open||e.target.matches('input,textarea,select'))return
  e.preventDefault();showCanvas();(nav.querySelector('[tabindex="0"]')||nav.querySelector('button'))?.focus()
 })
 stage.setAttribute('aria-keyshortcuts','L B')
 if(typeof decorate==='function'){const base=decorate;decorate=function(){base();labelStage()}}
 setInterval(relabelRunning,1000)
 register('Affichage','Décrire le montage',circuitText,'eye','lecteur d’écran accessibilité texte pièces bornes liaisons voix')
 if(typeof viewActions!=='undefined')viewActions.add('Décrire le montage')
 labelStage()
}
