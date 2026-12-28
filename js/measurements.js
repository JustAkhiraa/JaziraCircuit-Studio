const measureEl=id=>document.getElementById(id)
const compareFixtures=crossTests()
const measureFixed=['matrix','gridLed','mux16']
const measureStates=['Mesure concordante','Module personnalisé','Sans mesure directe','Écart expliqué']
const measureGroups={extra:measureFixed,checks:repeatedTrials,adapters:adaptedIds,blocked:adapterFallback}
const measureButtons={showExtra:'extra',showChecks:'checks',showAdapters:'adapters',showFallback:'blocked',reset8:''}
const measureHint={
 remote:'Attends le démarrage, puis clique sur 1 et 2 à plus de 200 ms d’intervalle. Le moniteur doit afficher deux fois IR. Ce test contrôle la réception, sans décoder la touche.',
 probe8:'D0 et D1 relèvent deux initialisations et six transitions. Les impulsions plus courtes que le pas du tracé peuvent manquer dans le VCD.',
 buzz:'Observe le voyant pendant 600 ms. La hauteur du son et le volume ne sont pas mesurés.',
 osc:'À 1 Hz, le premier relevé commence vers 210 ms. Les cinq suivants sont espacés de 250 ms.',
 caption:'Contrôle du libellé visible sans connexion électrique.',
 logoMark:'Chaque site affiche son propre repère graphique. Le test contrôle sa présence.',
 maxLed:'Le programme configure un module de huit lignes et écrit 129 dans les première et dernière lignes.',
 tft:'Le contrôleur reçoit 12 000 pixels 0xF800 avec le réglage de couleur initial. Le bleu est en haut sur le montage de référence.',
 paper:'Le noir occupe la moitié gauche après définition de la fenêtre et rafraîchissement.',
 nokia:'Les trois premières banques noires apparaissent en bas sur le module de référence.',
 sd:'Le fichier test.txt est en mémoire pendant la simulation. La valeur 90 est le code du caractère Z.',
 rfid:'La commande SPI 0xEE lit le registre de version. Ce test ne couvre pas les échanges avec un badge.',
 meter:'Jauge étalonnée sur le premier pixel à 10 Hz. Le rouge vaut 0,08 W, le blanc 0,21 W et le noir 0 W. La répartition vert et bleu est approximative.',
 mux16:'Le commutateur relie COM à A0 pour la mesure analogique. Avec COM sur D4 en INPUT_PULLUP, le test complémentaire donne 01010101 sur les deux simulateurs, même après inversion de I0 et I1. Ce comportement est limité au mode Uno importé.',
 s31:'Firmware RISC-V chargé sur le S31. GPIO2 → GPIO4 donne 10 avec le fil et 11 sans le fil.',
 c61:'Firmware RISC-V chargé sur le C61. GPIO2 → GPIO4 donne 10 avec le fil et 11 sans le fil.',
 wifi:'Le point d’accès Atelier exige une offre Hobby+ ou Pro sur Wokwi. Le studio simule la connexion hors ligne.',
 stepper:'Position modulo 16. L’indicateur avance sur les fronts STEP.',
 e22:'La sortie RDY suit EN sous alimentation. La radio reste hors du test.',
 motor:'L’indicateur suit la commande de marche et d’arrêt.',
 capacitor:'Indicateur de charge RC commandé par un niveau numérique. Aucun retour analogique sur le réseau.',
 customChip:'Une LED indique le résultat du XOR entre P1 et P2.'
}
compareFixtures.muxDigital=digitalMuxTrial()
for(const t of ['matrix','gridLed','meter'])compareFixtures[t+'First']=compareFixtures[t].first
for(const t of ['matrix','gridLed'])measureHint[t]='Une trame courte fonctionne si rows et cols sont renseignés. Sans ces deux attributs, la matrice importée reste éteinte. Dans les options, choisis « Activer la matrice 8 × 8 » pour allumer le premier pixel.'
for(const id of [...adaptedIds,...adapterFallback])compareFixtures[id+'Adapt']=adapterTrial(id)
const reportRows=results.map(item=>{
 const r=crossResults.find(v=>v.id===item.t),adapt=adaptedResults.find(v=>v.id===item.t)
 const index=adapt&&adapt.local!==adapt.result?3:!r?1:r.local===r.result?0:adapterFallback.includes(item.t)?2:3
 return {...item,r,adapt,state:measureStates[index]}
})
measureEl('metrics').innerHTML=['mesures directes concordantes','modules personnalisés','sans mesure directe','écart expliqué'].map((v,i)=>'<span><strong>'+reportRows.filter(row=>row.state===measureStates[i]).length+'</strong> '+v+'</span>').join('')
measureEl('state').innerHTML=options([['','Tous les résultats'],...measureStates,['extra','Trois corrections'],['checks','Douze composants'],['adapters','Modules personnalisés'],['blocked','Firmwares et Wi-Fi']])
document.body.insertAdjacentHTML('beforeend','<svg width="0" height="0">'+defs+'</svg>')
// Fiche complète d'un essai (point 90) : versions, programme, signal attendu, relevés et différence.
const measureRevision=t=>modelVersions[t]?.r.length||1
function measureSheet(t){
 const r=crossResults.find(v=>v.id===t),f=compareFixtures[t],e=expectedOf(t,r.mode),gap=knownGaps[t]
 return {modele:t,nom:catalog[t].name,reference:exchangeTypes[t]||null,revision:measureRevision(t),montage:r.mode,attendu:e?.value??null,explication:e?.text||'',wokwi:r.result,studio:r.local,verdict:r.local===r.result?'identique':'différent',difference:gap?gap.why:'',programme:f.source,diagramme:f.diagram}
}
function measureSheetHtml(t){
 const s=measureSheet(t)
 return '<details class="measureSheet" data-sheet="'+t+'"><summary>Fiche de l’essai</summary><dl><dt>Attendu</dt><dd>'+esc(s.attendu??'Pas de valeur théorique')+'</dd><dt></dt><dd>'+esc(s.explication)+'</dd><dt>Wokwi</dt><dd>'+esc(s.wokwi)+'</dd><dt>Studio</dt><dd>'+esc(s.studio)+'</dd>'+(s.difference?'<dt>Différence</dt><dd>'+esc(s.difference)+'</dd>':'')+'<dt>Versions</dt><dd>Studio '+appVersion+', modèle révision '+s.revision+'. Wokwi relevé le '+wokwiReadingDate.split('-').reverse().join('/')+'.</dd></dl><div class="code9"></div></details>'
}
function measureGaps(){
 measureEl('versions9').innerHTML='<dt>Studio</dt><dd>Version '+appVersion+' du '+appDate.split('-').reverse().join('/')+', '+Object.keys(modelVersions).length+' modèles</dd><dt>Wokwi</dt><dd>'+esc(wokwiEdition)+'</dd><dt>Relevés Wokwi</dt><dd>Montages : '+wokwiReadingDate.split('-').reverse().join('/')+'. Références : 21/12/2026.</dd><dt>Résultat</dt><dd>'+crossResults.filter(r=>r.local===r.result).length+' montages identiques sur '+crossResults.length+', '+crossResults.filter(r=>expectedOf(r.id,r.mode)?.value!=null).length+' avec un signal attendu connu</dd>'
 measureEl('gapList9').innerHTML=Object.entries(knownGaps).map(([t,g])=>{const s=measureSheet(t);return '<div class="gap9"><b>'+esc(s.nom)+'</b> · '+esc(s.montage)+'<p>Attendu : <code style="display:inline">'+esc((s.attendu??'sans valeur théorique').replace('\n',' puis '))+'</code>. Wokwi : <code style="display:inline">'+esc(s.wokwi)+'</code>. Studio : <code style="display:inline">'+esc(s.studio.replace('\n',' puis '))+'</code>.</p><p>'+esc(g.why)+'</p></div>'}).join('')
 measureEl('refs9').innerHTML=referenceResults.map(r=>{
  const gaps=r.rows.filter(l=>l.why).length,near=r.rows.filter(l=>l.tol!=null).length
  return '<details class="ref9"><summary>'+esc(r.title)+'<small>'+esc(catalog[r.board].name)+' · '+r.rows.length+' lignes'+(near?', '+near+' durées proches':'')+', '+(gaps?gaps+' écart'+(gaps>1?'s expliqués':' expliqué'):'aucun écart')+' · relevé le '+esc(r.date.split('-').reverse().join('/'))+'</small></summary><p><a href="exemples/references/'+esc(r.id)+'/sketch.ino">Programme ↗</a> · <a href="exemples/references/'+esc(r.id)+'/diagram.json">Montage ↗</a>'+(r.image?' · '+esc(r.image):'')+'</p><div class="wide9"><table><thead><tr><th>Wokwi</th><th>Studio</th><th>Remarque</th></tr></thead><tbody>'+r.rows.map(l=>'<tr'+(l.why?' class="diff"':'')+'><td>'+esc(l.wokwi)+'</td><td>'+esc(l.local)+'</td><td>'+esc([l.want?'Attendu : '+l.want+'.':'',l.why||'',l.tol!=null?'Durée mesurée, '+l.tol+' ms admises.':''].filter(Boolean).join(' '))+'</td></tr>').join('')+'</tbody></table></div></details>'
 }).join('')
 const save=(text,name,type)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 const sheets=()=>crossResults.map(r=>measureSheet(r.id)),cell=v=>'"'+String(v??'').replaceAll('"','""').replaceAll('\n',' / ')+'"'
 measureEl('csv9').onclick=()=>save('\ufeff'+[['Modèle','Référence Wokwi','Révision','Montage','Signal attendu','Wokwi','Studio','Verdict','Différence'],...sheets().map(s=>[s.nom,s.reference,s.revision,s.montage,s.attendu??'',s.wokwi,s.studio,s.verdict,s.difference]),...referenceResults.flatMap(r=>r.rows.filter(l=>l.wokwi!==l.local).map(l=>[catalog[r.board].name,r.ref,measureRevision(r.board),r.title,l.want||'',l.wokwi,l.local,l.why?'différent':'proche',l.why||'Durée mesurée']))].map(r=>r.map(cell).join(';')).join('\r\n'),'ecarts-simulateurs-'+appVersion+'.csv','text/csv;charset=utf-8')
 measureEl('json9').onclick=()=>save(JSON.stringify({studio:appVersion,date:appDate,wokwi:wokwiEdition,releves:wokwiReadingDate,montages:sheets(),references:referenceResults},null,1),'ecarts-simulateurs-'+appVersion+'.json','application/json')
}
function measureLinks(id,hash,label){
 const f=compareFixtures[id]
 return `<div><a class="launch8" href="index.html#${hash}">${label} ↗</a><button data-test="${id}">diagram.json</button><button data-src="${id}">sketch.ino</button>${f.libs?'<button data-libs="'+id+'">libraries.txt</button>':''}</div>`
}
function renderReport(){
 const query=measureEl('q').value.trim().toLowerCase(),which=measureEl('state').value
 for(const [id,key] of Object.entries(measureButtons))measureEl(id).setAttribute('aria-pressed',String(which===key))
 const list=reportRows.filter(p=>(measureGroups[which]?measureGroups[which].includes(p.t):!which||which===p.state)&&[p.name,p.id,p.result,p.t,p.r?.mode,p.adapt?.mode,...pins[p.t].map(pin=>pin.name)].join(' ').toLowerCase().includes(query))
 measureEl('total').textContent=list.length+' / '+results.length
 const reading=r=>'<code>'+esc(r.mode)+'\nJaziraCircuit   '+esc(r.local)+'\nWokwi         '+esc(r.result)+'</code>'
 measureEl('rows').innerHTML=list.map(({t,name,r,adapt,state,result,n,id})=>{
  let extra=''
  if(['matrix','gridLed','meter'].includes(t))extra='<details><summary>Rejouer le test initial</summary>'+measureLinks(t+'First','comparaison-'+t+'-initial','Un seul envoi')+'</details>'
  if(t==='mux16')extra='<details><summary>COM en entrée numérique</summary>'+measureLinks('muxDigital','comparaison-mux16-numerique','Rejouer sur D4')+'</details>'
  return `<article><figure>${thumbnail(t)}</figure><em data-v="${state}">${state}</em>${measureFixed.includes(t)?'<em>Corrigé</em>':''}
 <h3>${esc(name)}</h3><small>${esc(id||'Profil local')} · ${n} contacts</small>
 <p>${esc(result)}</p>${r?reading(r):''}
 ${measureHint[t]?'<p class="measureHint">'+esc(measureHint[t])+'</p>':''}
 ${r?measureSheetHtml(t):''}
 ${r?measureLinks(t,'comparaison-'+t,'Essai direct'):''}${extra}
 ${adapt?'<a class="launch8" href="Natif.html#'+t+'">'+(r?'Diagnostic et fichiers':'Essai du module et fichiers')+' ↗</a>':''}
 <a href="index.html#essai-${t}">Montage local ↗</a></article>`
 }).join('')||'<p>Aucun résultat. Essaie une autre broche ou réinitialise les filtres.</p>'
}
measureEl('rows').onclick=e=>{
 const {test,src,libs}=e.target.dataset,f=compareFixtures[test||src||libs]
 if(!f)return
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([test?JSON.stringify(f.diagram,null,2):libs?f.libs:f.source],{type:'text/plain'}));a.download=test?'diagram.json':libs?'libraries.txt':'sketch.ino';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
if(location.hash==='#secours')measureEl('state').value='blocked'
measureEl('state').onchange=measureEl('q').oninput=renderReport
// Le programme n'est écrit dans la page qu'à l'ouverture de la fiche.
measureEl('rows').addEventListener('toggle',e=>{const d=e.target.closest?.('[data-sheet]');if(d?.open&&!d.querySelector('pre'))d.querySelector('.code9').innerHTML='<pre>'+esc(compareFixtures[d.dataset.sheet].source)+'</pre>'},true)
measureGaps()
for(const [id,key] of Object.entries(measureButtons))measureEl(id).onclick=()=>{measureEl('q').value='';measureEl('state').value=key;renderReport()}
renderReport()
