const b=button
$('top').innerHTML=`<div class="brand"><img src="logo.svg" alt=""><strong>JaziraCircuit <em>Studio</em></strong></div><i></i><label class="project"><input id="title" value="LED et bouton" aria-label="Nom du projet" maxlength="60">${icon('pen')}</label>
<div class="grow"></div>
${b('run','Démarrer la simulation','play','Démarrer la simulation')}
${b('stop','Arrêter','stop')}${b('step','Pas à pas','step')}
<div class="clock">${icon('timer')}<time id="time">00:00.000</time><small id="speed">100 %</small></div>
<i></i>${b('export','Exporter','download','Exporter'+icon('down'))}${b('theme','Thème clair','sun')}`
$('heading').innerHTML+=b('startDesign','Nouveau projet · carte et langage','plus')+b('collapse','Masquer les composants','side')
$('find').insertAdjacentElement('beforebegin',$('startDesign'))
$('startDesign').insertAdjacentHTML('beforeend','<span>Nouveau projet</span>')
$('startDesign').onclick=()=>newDesign()
$('find').insertAdjacentHTML('afterbegin',icon('search'))
$('modes').innerHTML=b('circuit','Vue câblage','wire','Câblage','active')+b('schema','Vue schématique','schema','Schéma')+b('only','Code seul','code','Code')
$('tools').innerHTML=b('select','Sélectionner (V)','cursor','','active')+b('pan','Déplacer le canevas (Espace)','hand')+'<i></i>'+b('undo','Annuler','undo')+b('redo','Rétablir','redo')
$('zoom').innerHTML=b('out','Réduire','minus')+b('percent','Taille initiale','','100 %')+b('in','Agrandir','plus')+'<i></i>'+b('fit','Centrer le montage','fit')
$('snaps').innerHTML=b('tidy','Ranger les fils à angles droits','wire')+b('grid','Afficher la grille','grid','','active')+b('magnet','Grille magnétique','magnet','','active')
$('tabs').innerHTML=b('program','Code','code','Code','active')+b('serial','Moniteur série','serial','Série')+b('scope','Instruments','wave','Instruments')+b('expand','Agrandir le code','expand')
$('files').innerHTML='<button id="file"><b>C++</b> sketch.ino</button>'+b('addFile','Ajouter un fichier','plus')+'<div class="grow"></div>'+b('libs','Bibliothèques','book')
$('editorFoot').innerHTML='<span id="language">C++ (Arduino)</span><div class="grow"></div><span id="line"></span><span>UTF-8</span>'
$('status').innerHTML=`<div id="state"><span class="dot"></span>Prêt</div><i></i><div id="board">${icon('chip')} ESP32 DevKit V1</div><div class="grow"></div><div id="counts"></div><i></i><div id="saved">${icon('save')} Enregistré en local</div>`
$('tidy').onclick=()=>tidyWires()
$('mobile').innerHTML=b('components','Composants','box','Composants')+b('work','Montage','wire','Montage','active')+b('edit','Programme','code','Code')
let timeout
function toast(message){
 $('toast').hidden=false
 $('toast').textContent=message
 clearTimeout(timeout)
 timeout=setTimeout(()=>$('toast').hidden=true,3200)
}
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function list(){
 const q=normalize($('search').value.trim())
 $('list').innerHTML=favoriteCards(q)+familyCards(q)+library.slice(1).map(([label,...items])=>{
 const cards=items.filter(([t,n])=>normalize(n+' '+label+' '+t+' '+(exchangeTypes[t]||'')).includes(q))
 if(!cards.length)return ''
 return `<details open><summary>${icon('down')}${label}</summary><div class="cards">${cards.map(([type,name])=>`<button class="part" data-type="${type}" draggable="true" title="Ajouter · ${name}"><svg aria-hidden="true" viewBox="${catalog[type].box}">${mini(type)}</svg><span>${name}</span></button>`).join('')}</div></details>`
 }).join('')||'<p>Aucun composant trouvé.</p>'
}
$('search').oninput=list
$('search').onkeydown=e=>{
 let first=$('list').querySelector('.part')
 if(e.key==='ArrowDown')first?.focus()
 if(e.key==='Enter')first?.click()
}
const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const code=$('code')
code.value=initialCode
code.setSelectionRange(0,0)
function syntax(){
 const tokens=isPy()?/(#[^\n]*|"[^"\n]*"|\b(?:from|import|while|if|else|True|False|Pin|print|sleep_ms|value|OUT|IN|PULL_UP|\d+)\b)/g:/(\/\/[^\n]*|"[^"\n]*"|\b(?:void|int|const|float|bool|if|else|while|return|long|unsigned|for)\b|\b[A-Za-z_]\w*(?=\()|\b(?:[A-Z_]{2,}|Serial|\d+)\b)/g
 const rows=code.value.split('\n')
 $('highlight').innerHTML=rows.map(row=>'<div>'+row.split(tokens).map((token,i)=>{
 if(i%2===0)return escapeText(token)
 const cls=(token.startsWith('//')||token.startsWith('#'))?'comment':token.startsWith('"')?'str':/^\d/.test(token)?'num':/^[A-Z]/.test(token)?'const':/^(void|int|const|float|bool|if|else|while|return|long|unsigned|for|while|from|import)$/.test(token)?'kw':'fn'
 return '<span class="'+cls+'">'+escapeText(token)+'</span>'
 }).join('')+'\n</div>').join('')
 $('lines').innerHTML=seq(rows.length,i=>'<div>'+(i+1)+'</div>')
 alignCode()
 cursor()
}
function alignCode(){
 code.style.height=$('highlight').offsetHeight+'px'
 Array.from($('highlight').children).forEach((row,i)=>$('lines').children[i].style.height=row.getBoundingClientRect().height+'px')
}
function cursor(){
 let rows=code.value.slice(0,code.selectionStart).split('\n')
 if($('line'))$('line').textContent='Ln '+rows.length+', Col '+(rows.at(-1).length+1)
}
code.addEventListener('input',syntax)
code.addEventListener('keyup',cursor)
code.addEventListener('click',cursor)
code.onkeydown=e=>{
 if(e.key==='Tab'){
 e.preventDefault()
 code.setRangeText('  ',code.selectionStart,code.selectionEnd,'end')
 code.dispatchEvent(new Event('input'))
 }
}
new ResizeObserver(alignCode).observe($('source'))
$('list').onkeydown=e=>{
 const item=e.target.closest('.part')
 if(!item)return
 if(e.key==='Enter'){e.preventDefault();item.click();return}
 const items=[...$('list').querySelectorAll('details[open] .part')]
 const col=Math.max(1,Math.round(item.parentNode.clientWidth/(item.offsetWidth+8)))
 const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-col,ArrowDown:col}[e.key]
 if(offset){e.preventDefault();items[items.indexOf(item)+offset]?.focus()}
}
