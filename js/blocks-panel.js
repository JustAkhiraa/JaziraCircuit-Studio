// Écran des blocs (point 56). Le texte reste la source : chaque geste modifie le programme, puis tout se relit.
let blockPast=[],blockNodes=[],blockBodies=[],blockOpen=new Set()
const blockIcons={broche:'bolt',temps:'timer',serie:'serial',logique:'schema',variable:'box',appel:'code',texte:'pen'}
function blockPanel(){
 blockPast=[]
 panel('Blocs reliés au texte','<div class="pair blkBar">'+action('run6','Lecture / pause','play')+action('step6','Pas à pas','step')+action('blkUndo','Annuler','undo')+'</div><div id="blockTree"></div><details><summary>Temps passé dans les fonctions</summary><div id="stats6"></div></details>',true)
 drawBlocks()
 $('run6').onclick=()=>$('run').click()
 $('step6').onclick=()=>{if(running)$('run').click();$('step').click()}
 $('blkUndo').onclick=()=>{if(!blockPast.length)return notice('Aucune modification à annuler ici.');blockWrite(blockPast.pop());drawBlocks();notice('Modification annulée.')}
 live6('stats6',node=>{
  for(const li of document.querySelectorAll('#blockTree [data-block]'))li.classList.toggle('now',!!vm&&blockNodes[li.dataset.block].b.line===vm.line)
  const html=[...(vm?.stats||[])].map(([name,s])=>note(name+' · '+s.calls+' appel'+(s.calls>1?'s':'')+' · '+Math.round(s.ms*1000)/1000+' ms')).join('')||note('Lance la simulation pour mesurer les fonctions du programme.')
  if(node.dataset.html!==html){node.dataset.html=html;node.innerHTML=html}
 })
}
function blockWrite(text){code.value=text;code.dispatchEvent(new Event('input'))}
function drawBlocks(focus){
 const box=$('blockTree');if(!box)return
 $('blkUndo').disabled=!blockPast.length
 if(isPy()){box.innerHTML=note('Ton programme est en MicroPython. Les blocs lisent le C++ : change de langage en bas de l’éditeur pour les utiliser.');return}
 const tree=blockTree(code.value);blockNodes=[];blockBodies=[]
 if(tree.error){box.innerHTML='<p class="warn" role="alert">'+esc(tree.error)+'</p>'+note('Corrige cette ligne dans le texte. Les blocs reviennent dès que le programme se relit.')+(tree.line?action('blkFix','Voir la ligne '+tree.line,'code','primary'):'');if($('blkFix'))$('blkFix').onclick=()=>blockGoto(tree.line);return}
 const names=[...new Set(['HIGH','LOW','LED_BUILTIN','digitalRead(4)','analogRead(4)','millis()',...tree.globals.map(g=>g.title.startsWith('Constante ')?g.title.slice(10):g.fields[0]?.value).filter(Boolean)])]
 const lines=[...new Set(tree.texts.map(b=>b.line))]
 let html=lines.length?'<p class="blkText">'+(lines.length>1?lines.length+' instructions demandent':'Une instruction demande')+' l’éditeur texte : ligne'+(lines.length>1?'s ':' ')+lines.slice(0,8).map(n=>'<button class="link" data-goto="'+n+'">'+n+'</button>').join(' ')+(lines.length>8?' …':'')+'</p>':''
 if(tree.globals.length)html+='<h3>En haut du programme</h3><ol class="blk">'+tree.globals.map((b,i)=>blockItem(b,null,i)).join('')+'</ol>'
 for(const f of tree.functions)html+='<h3>'+esc(f.title)+'</h3>'+blockBody(f.body)
 box.innerHTML=html+'<datalist id="blkNames">'+names.map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist>'
 for(const el of box.querySelectorAll('[data-field]'))el.onchange=()=>{const [n,k]=el.dataset.field.split('.').map(Number),f=blockNodes[n].b.fields[k];if(el.value.trim()===f.value)return;blockDo(blockSetField(code.value,f,el.value),'[data-field="'+el.dataset.field+'"]',()=>{el.value=f.value})}
 for(const el of box.querySelectorAll('[data-add]'))el.onchange=()=>{const parent=blockBodies[el.dataset.add],snippet=blockPalette[el.value];if(snippet)blockDo(blockInsert(code.value,parent,parent.items.length,snippet[2]),'[data-add="'+el.dataset.add+'"]')}
 box.onclick=e=>{
  const go=e.target.closest('[data-goto]');if(go)return blockGoto(+go.dataset.goto)
  const btn=e.target.closest('[data-do]');if(!btn)return
  const {parent,index}=blockNodes[btn.closest('[data-block]').dataset.block],what=btn.dataset.do
  blockDo(what==='up'?blockMove(code.value,parent,index,-1):what==='down'?blockMove(code.value,parent,index,1):what==='copy'?blockDuplicate(code.value,parent,index):blockRemove(code.value,parent,index))
 }
 if(focus)box.querySelector(focus)?.focus({preventScroll:true})
}
// Applique une modification, ou explique pourquoi elle est refusée.
function blockDo(result,focus,undo){
 if(result.error){undo?.();notice(result.error);return}
 blockPast.push(code.value);if(blockPast.length>60)blockPast.shift()
 blockWrite(result.text);notice('');drawBlocks(focus)
}
function blockGoto(line){
 const l=code.value.split('\n'),at=l.slice(0,line-1).reduce((s,x)=>s+x.length+1,0)
 closePanel();openTool('program');if(innerWidth<=1010)mobileView('edit')
 code.focus();code.setSelectionRange(at,at+(l[line-1]||'').length);$('editor').scrollTop=Math.max(0,($('highlight').children[line-1]?.offsetTop||0)-65)
}
function blockField(f,id){
 if(f.options){const list=f.options.includes(f.value)?f.options:[f.value,...f.options];return '<label class="blkField"><span>'+esc(f.label)+'</span><select data-field="'+id+'">'+list.map(o=>'<option'+(o===f.value?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select></label>'}
 return '<label class="blkField" style="--n:'+Math.max(6,Math.min(34,f.value.length+2))+'"><span>'+esc(f.label)+'</span><input data-field="'+id+'" value="'+esc(f.value)+'" list="blkNames" spellcheck="false" autocapitalize="off" autocorrect="off"></label>'
}
function blockItem(b,parent,index){
 const id=blockNodes.push({b,parent,index})-1,tool=(what,label,symbol,off)=>'<button class="blkTool" data-do="'+what+'" aria-label="'+label+'" title="'+label+'"'+(off?' disabled':'')+'>'+icon(symbol)+'</button>'
 return '<li data-block="'+id+'" class="blkItem fam-'+b.kind+'"><div class="blkHead"><span class="blkName">'+icon(blockIcons[b.kind])+'<b>'+esc(b.title)+'</b></span>'+
  (b.kind==='texte'?'<code>'+esc(b.source.split('\n')[0].slice(0,60))+(b.source.length>60||b.source.includes('\n')?' …':'')+'</code>':b.fields.map((f,k)=>blockField(f,id+'.'+k)).join(''))+
  '<span class="blkSide"><button class="link blkLine" data-goto="'+b.line+'" aria-label="Voir la ligne '+b.line+' dans le texte" title="Voir la ligne '+b.line+' dans le texte">l. '+b.line+'</button>'+(parent?'<span class="blkTools">'+tool('up','Monter ce bloc','up',!parent.braces||index===0)+tool('down','Descendre ce bloc','down',!parent.braces||index===parent.items.length-1)+tool('copy','Copier ce bloc','layers')+tool('remove','Retirer ce bloc','trash')+'</span>':'')+'</span></div>'+
  b.bodies.map(x=>'<div class="blkInner"><span class="blkWhen">'+esc(x.label)+'</span>'+blockBody(x)+'</div>').join('')+'</li>'
}
function blockBody(body){
 const id=blockBodies.push(body)-1,groups=[...new Set(blockPalette.map(p=>p[0]))]
 return '<ol class="blk">'+body.items.map((b,i)=>blockItem(b,body,i)).join('')+'</ol><select class="blkAdd" data-add="'+id+'" aria-label="Ajouter un bloc à cet endroit"><option value="">Ajouter un bloc…</option>'+groups.map(g=>'<optgroup label="'+blockFamilies[g]+'">'+blockPalette.map((p,k)=>p[0]===g?'<option value="'+k+'">'+esc(p[1])+'</option>':'').join('')+'</optgroup>').join('')+'</select>'
}
