const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
;(()=>{
const el=id=>document.getElementById(id)
const web={e22:'EN haut puis bas, RDY lu à 1 puis 0',customChip:'LED éteinte puis allumée avec P2 à la masse',motor:'Indicateur actif puis inactif',stepper:'Progression de l’indicateur de position',capacitor:'Variation de la barre de charge après correction'}
document.body.insertAdjacentHTML('beforeend','<svg width="0" height="0">'+defs+'</svg>')
// Un module mis de côté garde sa place dans profiles9 (numéro du module WebAssembly), sans être affiché.
const shown=profiles9.filter(id=>!asideModels.has(id))
function filter(){
 const q=el('filter').value.toLowerCase().trim()
 for(const item of el('items').children)item.classList.toggle('hide',!item.textContent.toLowerCase().includes(q))
}
// Part du budget utilisée par l'appel le plus long, et mémoire réservée.
function budget(id){
 const m=chipUse.get(id)
 if(!m)return ''
 return '<small class="budget">Budget · '+m.worst.toLocaleString('fr-FR')+' instructions au plus par appel, sur '+m.limits.steps.toLocaleString('fr-FR')+' · mémoire '+m.memory()/1024+' Ko sur '+m.limits.pages*64+'</small>'
}
function run(){
 let count=0
 el('items').innerHTML=shown.map(id=>{
 const model=catalog[id],board=!web[id]
 let result,ok=false
 try{
 result=verifyChip9(id)
 if(board){verifyChip9(id,true);result+=' · Arduino et MicroPython'}
 ok=true;count++
 }catch(e){result=e.message}
 return `<article class="module" id="${id}"><figure>${thumbnail(id)}</figure><div class="grow"><h3>${esc(model.name)}</h3><p>Wokwi Web · ${web[id]||'LED allumée puis éteinte'}</p><small class="${ok?'':'pending'}">${ok?'✓ Local':'Échec'} · ${esc(result)}</small>${budget(id)}</div><div class="actions"><a href="index.html#essai-${id}">Ouvrir ↗</a><button data-zip="${id}" aria-label="Télécharger ${esc(model.name)}">Module ZIP ↓</button></div></article>`
 }).join('')
 el('score').textContent=count+' / '+shown.length+' contrôles WebAssembly réussis à '+new Date().toLocaleTimeString('fr-FR')
 filter()
}
el('filter').oninput=filter
el('recheck').onclick=run
el('items').onclick=e=>{
 const id=e.target.dataset.zip
 if(!profiles9.includes(id))return
 const a=document.createElement('a')
 a.download='JaziraCircuit-'+id+'.zip'
 a.href=URL.createObjectURL(sourceZip(nativeBundle9(testProject(id))))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
run()
document.getElementById(location.hash.slice(1))?.scrollIntoView()
})()
