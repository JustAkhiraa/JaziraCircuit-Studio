// Écran des pannes en cours de simulation (point 69) : choix, déclenchement et mesures avant, pendant, après.
let faultDraft={target:'',kind:'cut',end:'',for:500,every:0,at:1000},faultShown=''
const faultWires=()=>wires.map((w,i)=>[contactKey(w),(w[4]?w[4]+' · ':'')+pinLabel(w[0])+' ↔ '+pinLabel(w[1])])
const faultParts=()=>parts.filter(p=>!['half','full','miniBB','jonction'].includes(p.type)).map(p=>['part:'+p.id,'Toute la pièce · '+partLabel(p)])
function faultPanel(){
 refreshLabels()
 const d=faultDraft,list=lab.faults||[],targets=[...faultWires(),...faultParts()]
 if(!targets.some(t=>t[0]===d.target))d.target=(selected.startsWith('w')&&wires[+selected.slice(1)]?contactKey(wires[+selected.slice(1)]):targets[0]?.[0])||''
 const whole=d.target.startsWith('part:'),ends=whole?[]:d.target.split('|')
 if(whole&&(d.kind==='low'||d.kind==='high'))d.kind='cut'
 if(!ends.includes(d.end))d.end=ends.find(k=>!isBoard(part(k.split(':')[0])||{}))||ends[1]||''
 const n=(id,label,v)=>input(id,label,v,'number','min="0" step="any"')
 panel('Pannes pendant la simulation',note('Débranche un fil ou une pièce pendant que le programme tourne. Le montage enregistré ne change pas.')+
  (targets.length?'<div class="pair">'+pick('ftTarget','Ce qui tombe en panne',targets,d.target)+action('ftPick','Choisir sur le montage','cursor')+'</div><div class="pair">'+pick('ftKind','Panne',Object.entries(faultKinds).filter(([k])=>!whole||k==='cut'||k==='flicker'),d.kind)+(['low','high'].includes(d.kind)?pick('ftEnd','Borne tirée '+(d.kind==='low'?'à la masse':'au plus'),ends.map(k=>[k,pinLabel(k)]),d.end):'')+n('ftFor','Durée (ms, 0 = jusqu’à la fin)',d.for)+n('ftEvery','Recommencer tous les (ms, 0 = une fois)',d.every)+'</div>'+
   '<div class="pair">'+action('ftNow','Déclencher maintenant','bolt','primary')+n('ftAt','Ou à l’instant (ms)',d.at)+action('ftPlan','Prévoir à cet instant','timer')+'</div>'+pair(action('ftRun','Démarrer ou mettre en pause','play'),action('ftScope','Voir dans l’analyseur','search')):note('Ajoute au moins un fil ou une pièce.'))+
  (list.length?'<h3>Pannes de ce projet</h3><ul class="anList">'+list.map((f,i)=>'<li>'+(faultAlive(f)?'':'<b class="warn">Introuvable · </b>')+esc(faultKinds[f.kind]+' · '+faultTarget(f)+' · '+faultWhen(f))+'<span class="anTools">'+action('ftShow'+i,'Mesures','wave')+action('ftDel'+i,'Retirer','trash')+'</span></li>').join('')+'</ul>'+(list.length>1?action('ftClear','Retirer toutes les pannes','trash'):''):'')+'<div id="ftOut"></div>',true)
 if(targets.length){
  const read=()=>{Object.assign(d,{target:val('ftTarget'),kind:val('ftKind'),end:$('ftEnd')?val('ftEnd'):d.end,for:Math.max(0,+val('ftFor')||0),every:Math.max(0,+val('ftEvery')||0),at:Math.max(0,+val('ftAt')||0)})}
  $('ftTarget').onchange=$('ftKind').onchange=()=>{read();faultPanel()}
  const add=at=>{
   read()
   if(d.every&&(!d.for||d.every<=d.for))return notice('Pour recommencer, l’intervalle doit être plus long que la durée.')
   if((lab.faults||[]).length>=24)return notice('24 pannes au plus dans un projet.')
   const id='f'+(1+Math.max(0,...(lab.faults||[]).map(f=>+f.id.slice(1)||0))),f={id,at,for:d.for,every:d.every,kind:d.kind,wires:whole?[]:[d.target],...(whole?{part:d.target.slice(5)}:{}),...(['low','high'].includes(d.kind)?{end:d.end}:{})}
   lab.faults=[...(lab.faults||[]),f];faultShown=id;save();return f
  }
  $('ftNow').onclick=()=>{
   // La panne commence à la prochaine milliseconde simulée. Simulation arrêtée : à l'instant 0.
   const f=add(vm?Math.ceil(vm.now+1):0);if(!f)return
   if(!running)$('run').click()
   faultPanel();notice('Panne lancée : '+faultText(f)+'.')
  }
  $('ftPlan').onclick=()=>{read();const f=add(d.at);if(!f)return;faultPanel();notice('Panne prévue '+faultWhen(f)+(vm&&vm.now>f.at?'. Cet instant est passé : elle agira au prochain lancement.':'.'))}
  $('ftPick').onclick=()=>tapPrompt('Touche le fil ou la pièce qui tombe en panne.',e=>{const w=e.target.closest('[data-wire]')?.dataset.wire,p=e.target.closest('[data-id]')?.dataset.id;if(w!=null)d.target=contactKey(wires[+w]);else if(p)d.target='part:'+p;else return false;faultPanel()})
  $('ftRun').onclick=()=>$('run').click();$('ftScope').onclick=()=>analyserPanel()
 }
 list.forEach((f,i)=>{
  $('ftShow'+i).onclick=()=>{faultShown=f.id;draw()}
  $('ftDel'+i).onclick=()=>{lab.faults=lab.faults.filter(o=>o!==f);if(!lab.faults.length)delete lab.faults;save();faultPanel();notice('Panne retirée.')}
 })
 if($('ftClear'))$('ftClear').onclick=()=>{delete lab.faults;save();faultPanel();notice('Toutes les pannes sont retirées.')}
 const draw=()=>{const box=$('ftOut');if(!box)return;const f=(lab.faults||[]).find(f=>f.id===faultShown),html=f?faultTable(f):'';if(box.dataset.html!==html){box.dataset.html=html;box.innerHTML=html}}
 live6('ftOut',draw)
}
// Voies utiles pour une panne : ce que le fil relie, les noms donnés, puis les broches câblées qui bougent.
function faultKeys(f){
 const net=network(new Set()),{byRoot}=traceNames(net),keys=new Set(),tr=traceSource(-1).trace
 const ends=f.part?wires.flatMap(w=>w.slice(0,2)).filter(k=>k.split(':')[0]===f.part):(f.wires||[]).flatMap(k=>k.split('|'))
 for(const ref of ends)if(part(ref.split(':')[0]))for(const k of byRoot.get(net.root(ref))||[])if(tr.ch.has(k))keys.add(k)
 for(const k of Object.keys(traceLabels))if(tr.ch.has(k)||signals.some(s=>k in s.values))keys.add(k)
 for(const k of shownKeys())if(tr.ch.has(k))keys.add(k)
 return [...keys].slice(0,8)
}
function faultTable(f){
 const src=traceSource(-1),when='<h3>Avant, pendant, après</h3>'+note(faultText(f).replace(/^./,c=>c.toUpperCase())+' · '+faultWhen(f)+'.')
 if(src.to<=f.at)return when+note(vm?'La panne n’a pas encore commencé.':'Lance la simulation pour mesurer.')
 const cell=(c,bus)=>c.empty?'—':c.share!=null?Math.round(c.share*100)+' % allumée':bus?c.edges+' front'+(c.edges>1?'s':''):(c.floating>.5?'en l’air':c.mean==null?'—':c.max-c.min<.02?fmtVolt(c.mean):fmtVolt(c.min)+' à '+fmtVolt(c.max))+' · '+c.edges+' front'+(c.edges>1?'s':'')
 return when+elTable(['Mesure','Avant','Pendant','Après'],[...faultReport(f,src,faultKeys(f)),...faultLights(f,src)].map(r=>[esc(r.name),...r.cells.map(c=>esc(cell(c,r.bus)))]))
}
// Fil ou pièce en panne : grisé et barré sur le montage, avec un mot pour ne pas dépendre de la couleur.
let faultDrawn=''
function faultMarks(){
 if(typeof stage==='undefined'||schematic||typeof exoHides==='function'&&exoHides())return
 const cut=wires.map((w,i)=>faultState.cut.size&&(faultState.cut.has(contactKey(w)))?i:-1).filter(i=>i>=0),key=[...faultState.parts].join()+'|'+cut.join()
 if(key===faultDrawn&&(key==='|'||stage.querySelector('.faulted')))return
 faultDrawn=key
 stage.querySelectorAll('.faulted').forEach(el=>el.classList.remove('faulted'));stage.querySelectorAll('.faultTag').forEach(el=>el.remove())
 for(const id of faultState.parts)stage.querySelector('[data-id="'+id+'"]')?.classList.add('faulted')
 for(const i of cut){
  const g=stage.querySelector('#wires [data-wire="'+i+'"]'),core=g?.querySelectorAll('path')[2];if(!g)continue
  g.classList.add('faulted')
  if(core?.getTotalLength){const p=core.getPointAtLength(core.getTotalLength()/2);g.insertAdjacentHTML('beforeend',`<g class="faultTag" pointer-events="none" transform="translate(${p.x} ${p.y})"><rect x="-26" y="-9" width="52" height="18" rx="5"/><text y="4" text-anchor="middle">Coupé</text></g>`)}
 }
}
register('Simulation','Pannes pendant la simulation',()=>faultPanel(),'bolt','débrancher fil coupé faux contact temporaire avant pendant après court-circuit masse')
