// Écran des puces WebAssembly (points 60 et puce personnalisée) : import, limites, consommation et messages.
async function importChip(list,target=null){
 const all=[...list],wasm=all.find(f=>/\.wasm$/i.test(f.name)),json=all.find(f=>/\.json$/i.test(f.name))
 if(!wasm||!json)throw Error('Choisis les deux fichiers ensemble : la puce (.chip.wasm) et sa description (.chip.json).')
 if(wasm.size>262144)throw Error('Cette puce pèse '+Math.ceil(wasm.size/1024)+' Ko. La limite est de 256 Ko.')
 if(json.size>65536)throw Error('Le fichier .json est trop grand.')
 return placeChip(chipSpec(await json.text()),new Uint8Array(await wasm.arrayBuffer()),target)
}
function placeChip(spec,bytes,target=null){
 guardWasm(bytes,spec.name,chipBudget())
 if(target){remember();const linked=new Set(spec.ports.map((_,i)=>'P'+(i+1)));wires=wires.filter(w=>!w.slice(0,2).some(k=>k.startsWith(target.id+':')&&!linked.has(k.split(':')[1])))}else add('customChip')
 const p=target||parts.at(-1)
 Object.assign(p,{rawType:'chip-'+(normalize(spec.name).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'puce'),chipLabel:spec.name,ports:spec.ports,wasm:toBase64(bytes),controls:spec.controls,attrs:{}})
 delete p.logic;if(spec.display)p.display=spec.display;else delete p.display
 changed();return p
}
function chipPanel(){
 const own=parts.filter(p=>p.type==='customChip'&&p.wasm),limits=chipBudget()
 panel('Puces WebAssembly',note('Une puce personnalisée écrite pour Wokwi tourne ici avec les mêmes fichiers. Elle ne voit que ses contacts : ni la page, ni le réseau, ni tes fichiers.')+
  '<label>Ajouter une puce : choisis le .chip.wasm et le .chip.json ensemble<input type="file" id="chipFiles" multiple accept=".wasm,.json"></label>'+action('chipDemo','Essayer avec une puce d’exemple (OU exclusif)','chip')+
  '<div id="chipList"></div><h3>Limites de chaque puce</h3><div class="pair">'+input('chipSteps','Instructions par milliseconde simulée',limits.steps,'number','min="1000" max="20000000" step="1000"')+input('chipMemory','Mémoire (Ko)',limits.pages*64,'number','min="64" max="16384" step="64"')+'</div>'+
  note('Une puce qui dépasse une limite est arrêtée. Le message donne son nom et la limite. Pas encore imités : la liaison série (UART) et la lecture de la mémoire du processeur.'),true)
 $('chipFiles').onchange=async()=>{try{const p=await importChip($('chipFiles').files);chipPanel();notice(chipName(p)+' est sur le montage, avec '+p.ports.length+' contacts. Relie-les, puis lance la simulation.')}catch(e){notice(e.message)}}
 $('chipDemo').onclick=()=>{
  try{const d=testProject('customChip'),made=buildNativeChip(d.parts.find(p=>p.type==='customChip'),d,false);placeChip({name:'OU exclusif',ports:['P1','P2','P3'],controls:[],display:null},made.bytes);chipPanel();notice('Puce ajoutée. P1 et P2 sont les entrées, P3 la sortie.')}catch(e){notice(e.message)}
 }
 $('chipSteps').onchange=()=>{if(!$('chipSteps').reportValidity())return;lab.chipSteps=+val('chipSteps');halt();save();notice('Limite enregistrée. Elle s’applique au prochain lancement.')}
 $('chipMemory').onchange=()=>{if(!$('chipMemory').reportValidity())return;lab.chipPages=Math.ceil(+val('chipMemory')/64);halt();save();notice('Limite enregistrée. Elle s’applique au prochain lancement.')}
 livePanel('chipList',node=>{
  const live=chipRuns.size?[...chipRuns.values()].map(chipState):chipReport
  const html=own.length?'<h3>Sur le montage</h3>'+elTable(['Puce','Au plus fort','Mémoire','État'],own.map(p=>{
   const s=live.find(x=>x.id===p.id);if(!s)return [esc(chipName(p)),'—','—','Pas encore lancée']
   const part=s.worst/s.limits.steps
   return [esc(s.name),esc(s.worst.toLocaleString('fr-FR')+' instr. · '+(part<.001?'moins de 0,1':(part*100).toLocaleString('fr-FR',{maximumFractionDigits:1}))+' %'),esc(s.memory/1024+' Ko sur '+s.limits.pages*64),part>=1?'<span class="warn">Budget dépassé</span>':chipRuns.size?'En marche':'Arrêtée']
  }))+live.filter(s=>s.logs.length).map(s=>'<h3>Messages de '+esc(s.name)+'</h3><pre class="chipLog">'+esc(s.logs.map(l=>fmtMs(l.t)+'  '+l.text).join('\n'))+'</pre>').join(''):note('Aucune puce .wasm sur ce montage.')
  if(node.dataset.html!==html){node.dataset.html=html;node.innerHTML=html}
 })
}
register('Simulation','Puces WebAssembly et leurs limites',chipPanel,'chip','puce personnalisée wasm budget mémoire wokwi chip json')
// Réglages d'une puce dans le panneau du composant.
function chipSettings(p){
 return note(chipName(p)+' · '+p.ports.length+' contacts · programme .wasm')+(p.controls||[]).map(c=>'<label>'+esc(c.label)+' · <output id="chipOut-'+esc(c.id)+'">'+esc(String(p.attrs?.[c.id]??c.min))+'</output><input type="range" data-control="'+esc(c.id)+'" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" value="'+esc(String(p.attrs?.[c.id]??c.min))+'"></label>').join('')+
  '<label>Remplacer le programme (.chip.wasm et .chip.json)<input type="file" id="chipSwap" multiple accept=".wasm,.json"></label>'+action('chipOpen','Limites et consommation','chip')
}
function bindChipSettings(p){
 for(const el of document.querySelectorAll('[data-control]'))el.oninput=()=>{p.attrs??={};p.attrs[el.dataset.control]=+el.value;$('chipOut-'+el.dataset.control).textContent=el.value;save()}
 $('chipSwap').onchange=async()=>{try{await importChip($('chipSwap').files,p);notice('Programme remplacé. Vérifie les fils : les contacts absents ont été débranchés.')}catch(e){notice(e.message)}}
 $('chipOpen').onclick=chipPanel
}
// Écran dessiné par la puce.
function chipScreen(p,el){
 const image=el.querySelector('.chipScreen'),run=chipRuns.get(p.id);if(!image)return
 if(!run?.frame){if(image.dataset.v){image.removeAttribute('href');delete image.dataset.v}return}
 if(image.dataset.v===String(run.version))return
 const f=run.frame,canvas=document.createElement('canvas');canvas.width=f.width;canvas.height=f.height
 canvas.getContext('2d').putImageData(new ImageData(f.data,f.width,f.height),0,0);image.setAttribute('href',canvas.toDataURL());image.dataset.v=run.version
}
