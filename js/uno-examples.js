const get=id=>document.getElementById(id)
for(const name of ['gpio','bus'])get(name).textContent=observations[name]
get('faces').innerHTML=['5','4, 6 ou 2, 8','4, 5, 6','2, 4, 6, 8','2, 4, 5, 6, 8','2, 3, 4, 6, 7, 8'].map((v,i)=>'<tr><td>'+(i+1)+'</td><td>'+v+'</td></tr>').join('')
const storage='ocs-uno-dice',cells=[],values=()=>cells.map(el=>el.value)
let previous,counts
function display(){
 unoHistogram()
 const list=values().filter(Boolean)
 counts=Array.from({length:6},(_,i)=>list.filter(v=>+v===i+1).length)
 get('count').textContent=list.length+' / 36 tirages'
 get('freq').innerHTML=counts.map((n,i)=>'<tr><td>'+(i+1)+'</td><td>'+n+'</td><td>'+(list.length?(100*n/list.length).toLocaleString('fr-FR',{maximumFractionDigits:2})+' %':'—')+'</td></tr>').join('')
 get('status').textContent='Fréquence = effectif ÷ nombre de tirages saisis × 100.'
 try{localStorage.setItem(storage,JSON.stringify(values()))}catch{get('status').textContent='Stockage indisponible. Exporte ton relevé en CSV.'}
}
function setList(list){cells.forEach((v,i)=>v.value=/^[1-6]$/.test(list[i])?list[i]:'');display()}
function load(list){previous=values();get('undo').disabled=false;setList(list)}
for(let i=0;i<36;i++){
 const el=document.createElement('input')
 el.setAttribute('aria-label','Tirage '+(i+1));el.inputMode='numeric';el.maxLength=1
 el.onfocus=()=>el.select()
 el.oninput=()=>{if(!/^[1-6]$/.test(el.value))el.value='';else cells[i+1]?.focus();display()}
 el.onpaste=e=>{
  const raw=e.clipboardData.getData('text').trim().split(/[,;\s]+/)
  if(raw.length<2)return
  e.preventDefault()
  if(raw.some(v=>!/^[1-6]$/.test(v))){get('status').textContent='Colle uniquement des valeurs de 1 à 6.';return}
  const list=values();list.splice(i,raw.length,...raw);load(list)
 }
 get('draws').append(el);cells.push(el)
}
try{setList(JSON.parse(localStorage.getItem(storage))||[])}catch{setList([])}
get('sample').onclick=()=>load(observations.de)
get('undo').onclick=()=>{setList(previous);get('undo').disabled=true}
get('csv').onclick=()=>{
 const list=values(),n=list.filter(Boolean).length
 const csv=['Tirage;Face',...list.map((v,i)=>(i+1)+';'+v),'','Face;Effectif;Pourcentage',...counts.map((v,i)=>[i+1,v,n?(100*v/n).toFixed(2).replace('.',','):''].join(';'))]
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv.join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='de-arduino.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function exerciseMode(){
 const hex=get('mode').value==='-hex'
 const tip=get('hexTip')
 tip.hidden=!hex
 tip.textContent=Object.keys(localAvrFiles).length===7?'Ouvre un montage puis clique sur « Démarrer HEX ». Les programmes compilés utilisent les sources du dossier exemples/uno.':'Ouvre un montage puis sélectionne le fichier .hex correspondant. Pour préparer les sept programmes automatiquement, consulte scripts/compiler.mjs dans le guide README.'
 for(const link of document.querySelectorAll('a[data-base], #exercises a[href*="#atelier-"], a[href$="#atelier-blink"]')){
  if(!link.dataset.base)link.dataset.base=link.getAttribute('href')
  link.setAttribute('href',hex?link.dataset.base.replace('#atelier-','#binaire-'):link.dataset.base+get('mode').value)
 }
}
get('mode').onchange=exerciseMode
exerciseMode()
function unoHistogram(){
 const a=values().filter(Boolean).map(Number),b=get('second6').value.split(/[,\s;]+/).filter(v=>/^[1-6]$/.test(v)).map(Number)
 function stats(name,arr){
  if(!arr.length)return name+' · aucun tirage'
  const m=arr.reduce((s,n)=>s+n,0)/arr.length
  return name+' · n = '+arr.length+' · moyenne '+m.toFixed(2)+' · écart type '+Math.sqrt(arr.reduce((s,n)=>s+(n-m)**2,0)/arr.length).toFixed(2)
 }
 get('hist6').innerHTML=Array.from({length:6},(_,i)=>'<div>'+[a,b].map((arr,j)=>{
  const n=arr.filter(x=>x===i+1).length
  return '<label title="'+n+' tirages">'+(j?'B':'A')+(i+1)+'<i><b style="width:'+100*n/(arr.length||1)+'%"></b></i></label>'
 }).join('')+'</div>').join('')
 get('statsDice').textContent=stats('A',a)+' | '+stats('B',b)
}
get('second6').oninput=unoHistogram
get('weight6').oninput=()=>get('ratio6').textContent='× '+get('weight6').value
function rolls(weight){return Array.from({length:36},()=>Math.min(6,1+Math.floor(Math.random()*(5+weight))))}
get('bias6').onclick=()=>{get('second6').value=rolls(+get('weight6').value).join(' ');unoHistogram()}
get('fair6').onclick=()=>{load(rolls(1));get('bias6').click()}
const blinkLines=['int pinLed = 13;','void setup()','pinMode(pinLed, OUTPUT);','void loop()','digitalWrite(pinLed, HIGH);','delay(1000);','digitalWrite(pinLed, LOW);','delay(1000);']
const unoFunctions=['Déclare la broche','Commence l’initialisation','Configure la sortie','Commence la boucle','Allume la LED','Attend une seconde','Éteint la LED']
const choices=unoFunctions.map((s,i)=>'<option value="'+i+'">'+s+'</option>').sort(()=>Math.random()-.5).join('')
get('qa').innerHTML=blinkLines.map((s,i)=>'<label><code>'+(i+1)+'. '+s+'</code><select><option value="">Rôle de la ligne</option>'+choices+'</select></label>').join('')
get('grade6').onclick=()=>{
 const boxes=[...get('qa').querySelectorAll('select')]
 if(boxes.some(s=>!s.value)){get('score6').textContent='Complète les huit lignes.';return}
 const scores=boxes.map((s,i)=>{const ok=+s.value===(i===7?5:i);s.style.borderColor=ok?'#087c52':'#c83727';return +ok})
 get('score6').textContent=scores.reduce((a,b)=>a+b,0)+' / 8'
 get('answers6').hidden=false;get('notes6').disabled=false
 get('notes6').onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['Ligne;Score sur 1\n'+scores.map((s,i)=>[i+1,s].join(';')).join('\n')]))
  a.download='clignotement.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
}
