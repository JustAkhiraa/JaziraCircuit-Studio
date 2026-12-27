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
$('tools').innerHTML=b('select','Sélectionner (V)','cursor','','active')+b('pan','Déplacer le canevas (Espace)','hand')+'<i></i>'+b('undo','Annuler','undo')+b('redo','Rétablir','redo')
$('zoom').innerHTML=b('out','Réduire','minus')+b('percent','Taille initiale','','100 %')+b('in','Agrandir','plus')+'<i></i>'+b('fit','Centrer le montage','fit')+'<i></i>'+b('schema','Voir le schéma','schema','Schéma')
$('snaps').innerHTML=b('tidy','Ranger les fils à angles droits','wire')+b('grid','Afficher la grille','grid','','active')+b('magnet','Grille magnétique','magnet','','active')
$('tabs').innerHTML=b('program','Code','code','Code','active')+b('serial','Moniteur série','serial','Série')+b('scope','Instruments','wave','Instruments')+b('expand','Agrandir le code','expand')
$('files').innerHTML='<button id="file"><b>C++</b> sketch.ino</button>'+b('addFile','Ajouter un fichier','plus')+'<div class="grow"></div>'+b('libs','Bibliothèques','book')
$('editorFoot').innerHTML='<span id="language">C++ (Arduino)</span><div class="grow"></div><span id="line"></span><span>UTF-8</span>'
$('status').innerHTML=`<div id="state"><span class="dot"></span>Prêt</div><i></i><div id="board">${icon('chip')} ESP32 DevKit V1</div><div class="grow"></div><div id="counts"></div><i></i><div id="saved">${icon('save')} Enregistré en local</div>`
$('tidy').onclick=()=>tidyWires()
$('mobile').innerHTML=b('components','Composants','box','Composants')+b('work','Câblage','wire','Câblage','active')+b('schemaTab','Schéma','schema','Schéma')+b('edit','Programme','code','Code')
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
// Lignes déjà dessinées. Une frappe ne redessine que les lignes changées : un programme de 3 000 lignes reste fluide.
let codeRows=[],codePy=null
function syntax(){
 const tokens=isPy()?/(#[^\n]*|"[^"\n]*"|\b(?:from|import|while|if|else|True|False|Pin|print|sleep_ms|value|OUT|IN|PULL_UP|\d+)\b)/g:/(\/\/[^\n]*|"[^"\n]*"|\b(?:void|int|const|float|bool|if|else|while|return|long|unsigned|for)\b|\b[A-Za-z_]\w*(?=\()|\b(?:[A-Z_]{2,}|Serial|\d+)\b)/g
 const box=$('highlight'),nums=$('lines'),py=isPy(),rows=code.value.split('\n'),old=codePy===py&&box.children.length===codeRows.length?codeRows:[]
 const [from,same]=changedRows(old,rows)
 const html=rows.slice(from,rows.length-same).map(row=>'<div>'+row.split(tokens).map((token,i)=>{
 if(i%2===0)return escapeText(token)
 const cls=(token.startsWith('//')||token.startsWith('#'))?'comment':token.startsWith('"')?'str':/^\d/.test(token)?'num':/^[A-Z]/.test(token)?'const':/^(void|int|const|float|bool|if|else|while|return|long|unsigned|for|while|from|import)$/.test(token)?'kw':'fn'
 return '<span class="'+cls+'">'+escapeText(token)+'</span>'
 }).join('')+'\n</div>').join('')
 if(!old.length)box.innerHTML=html
 else{
 for(const row of Array.from(box.children).slice(from,old.length-same))row.remove()
 if(html){const next=box.children[from];next?next.insertAdjacentHTML('beforebegin',html):box.insertAdjacentHTML('beforeend',html)}
 // Les marques (erreur, ligne en cours, mot inconnu) partent à chaque frappe, comme avant.
 for(const row of box.children)if(row.className)row.className=''
 }
 for(const n of nums.children){if(n.className)n.className='';if(n.title)n.title=''}
 while(nums.children.length>rows.length)nums.lastElementChild.remove()
 if(nums.children.length<rows.length)nums.insertAdjacentHTML('beforeend',seq(rows.length-nums.children.length,i=>'<div>'+(nums.children.length+i+1)+'</div>'))
 codeRows=rows;codePy=py
 alignCode()
 cursor()
}
// Toutes les hauteurs se lisent d'abord, puis s'écrivent : alterner les deux obligeait à recalculer la page à chaque ligne.
function alignCode(){
 const rows=$('highlight'),nums=$('lines').children,all=Array.from(rows.children,row=>row.getBoundingClientRect().height+'px'),full=rows.offsetHeight+'px'
 if(code.style.height!==full)code.style.height=full
 all.forEach((h,i)=>{if(nums[i]&&nums[i].style.height!==h)nums[i].style.height=h})
}
function cursor(){
 let rows=code.value.slice(0,code.selectionStart).split('\n')
 if($('line'))$('line').textContent='Ln '+rows.length+', Col '+(rows.at(-1).length+1)
}
code.addEventListener('input',syntax)
code.addEventListener('keyup',cursor)
code.addEventListener('click',cursor)
// Tab ajoute un retrait. Pour quitter l'éditeur au clavier : Maj + Tab, ou Échap puis Tab.
let leaveCode=false
code.setAttribute('aria-description','Tab ajoute un retrait. Échap puis Tab, ou Maj et Tab : sortir de l’éditeur.')
code.onkeydown=e=>{
 const leave=leaveCode;leaveCode=e.key==='Escape'
 if(e.key==='Tab'&&!e.shiftKey&&!leave){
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
