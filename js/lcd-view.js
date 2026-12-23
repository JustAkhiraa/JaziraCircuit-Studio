// Dessin des afficheurs LCD et TM1637 d'après leur vraie mémoire, et conseils posés sur les pièces pendant l'essai.
// Un afficheur LCD a une grille fixe : chaque lettre a sa place, quelle que soit sa largeur dans la police.
const lcdGrids={
 lcd:()=>({x:10.5,w:107,font:10.5,rows:[39,59],n:16}),
 lcdParallel:w=>({x:14,w:w-28,font:11,rows:[36,53],n:16}),
 lcd20:w=>({x:13,w:w-26,font:9.4,rows:[21,35,49,63],n:20}),
 lcdWide:w=>({x:13,w:w-26,font:9.4,rows:[21,35,49,63],n:20})
}
const lcdGrid=p=>lcdGrids[p.type](p.type==='lcd'?128:modulesV4[p.type].width)
// Un signe créé par le programme : cinq points sur huit, dessinés d'un seul trait.
function lcdDots(bits,x,y,step){
 let d='';for(let r=0;r<8;r++)for(let c=0;c<5;c++)if(bits[r]>>4-c&1)d+='M'+(x+c*step).toFixed(2)+' '+(y+r*step).toFixed(2)+'h'+(step*.9).toFixed(2)+'v'+(step*.9).toFixed(2)+'h-'+(step*.9).toFixed(2)+'z'
 return d
}
function drawLcd(p,el,on){
 const view=on?vm?.lcdViews?.get(p.id):null,g=lcdGrid(p),pitch=g.w/g.n,step=Math.min(pitch/5.8,g.font/9)
 const text=view||!on?null:vm.screens?.get(p.id)??(p.type==='lcd'?[0,1].map(i=>(vm.lcd??'').slice(i*16,i*16+16)):vm.screenLines)??[]
 let marks='',ink='#1c3629'
 const nodes=[...el.querySelectorAll('.lcdRow')]
 nodes.forEach((node,r)=>{
  if(!node.dataset.grid){
   node.dataset.grid=1;node.setAttribute('text-anchor','start');node.setAttribute('font-family','ui-monospace,Menlo,Consolas,monospace');node.setAttribute('font-size',g.font)
   node.setAttribute('x',Array.from({length:g.n},(_,i)=>(g.x+i*pitch).toFixed(2)).join(' '));node.setAttribute('y',g.rows[r])
  }
  ink=node.getAttribute('fill')
  const codes=view?.rows[r],line=codes?codes.map(c=>c<16?' ':lcdSign(c)).join(''):String(text?.[r]??'').slice(0,g.n)
  codes?.forEach((c,i)=>{if(c<16)marks+=lcdDots(view.cg.subarray((c&7)*8,(c&7)*8+8),g.x+i*pitch,g.rows[r]-g.font*.78,step)})
  const shown=line.replace(/ /g,'\u00a0');if(node.textContent!==shown)node.textContent=shown
 })
 // Curseur du programme : un trait, ou un pavé qui clignote deux fois par seconde.
 const cur=view?.cursor,mine=on&&!view&&p.position>=0?{at:[Math.floor(p.position/g.n),p.position%g.n],line:true}:null,c=cur||mine
 if(c&&g.rows[c.at[0]]!=null){
  const x=g.x+c.at[1]*pitch,y=g.rows[c.at[0]]
  if(c.line)marks+='M'+x.toFixed(2)+' '+(y+1.2)+'h'+(step*5).toFixed(2)+'v1.3h-'+(step*5).toFixed(2)+'z'
  if(c.blink&&(vm.now%820<410||document.body.classList.contains('calm')))marks+='M'+x.toFixed(2)+' '+(y-g.font*.78).toFixed(2)+'h'+(step*5).toFixed(2)+'v'+(step*8).toFixed(2)+'h-'+(step*5).toFixed(2)+'z'
 }
 const path=el.querySelector('.lcdMarks');if(path&&path.getAttribute('d')!==marks){path.setAttribute('d',marks);path.setAttribute('fill',ink)}
 const face=el.querySelector('.lcdFace');if(face)face.setAttribute('fill',!on||p.light==='off'||view&&!view.light?p.type==='lcd'?'#768575':'#87957a':p.type==='lcd'?'#adf278':'#b4d782')
}
// Lignes d'un afficheur au repos, remplacées dès le premier dessin.
const lcdArt=(p,labels=[])=>{const g=lcdGrid(p);return g.rows.map((y,i)=>txt(g.x+g.w/2,y,labels[i]||'',g.font,'#1c3629','class="lcdRow"')).join('')+'<path class="lcdMarks" d="" fill="#1c3629"/>'}

// Quatre chiffres : chaque segment suit son bit. Sans masque (Python, fonctions du studio), le texte donne les segments.
function drawDigits(p,el,on){
 const masks=on?vm?.segments?.get(p.id):null,line=on&&!masks?String(vm?.screens?.get(p.id)?.[0]??vm?.screenLines?.[0]??'').padStart(4).slice(-4):''
 const level=on?vm?.brightness?.get(p.id)??1:0,list=masks||[...line].map(c=>c==='-'?64:c>='0'&&c<='9'?segments7[+c]:0)
 const paint=(node,lit)=>{const v=lit&&level>0;node.setAttribute(node.tagName==='path'?'stroke':'fill',v?'#ff3e36':'#392831');node.setAttribute('opacity',v?.35+level*.65:1)}
 el.querySelectorAll('.tmBar').forEach((node,i)=>paint(node,(list[Math.floor(i/7)]||0)>>i%7&1))
 // Module à deux-points : le bit 7 du deuxième chiffre. Module à points : un par chiffre.
 el.querySelectorAll('.tmDot').forEach((node,i)=>paint(node,(list[p.type==='tm'?1:i]||0)>>7&1))
}

// Conseil sur une pièce : un repère posé sur elle, et le texte en bas de l'écran.
let tipSeen=''
function drawTips(){
 stage.querySelectorAll('.partTip').forEach(n=>{if(!vm?.tips?.has(n.dataset.tip))n.remove()})
 if(!vm?.tips){tipSeen='';return}
 // Choisir la pièce redonne son conseil, au doigt comme à la souris.
 if(selected!==tipSeen){tipSeen=selected;if(vm.tips.has(selected))toast(vm.tips.get(selected))}
 for(const [id,text] of vm.tips){
  const el=stage.querySelector('[data-id="'+CSS.escape(id)+'"]');if(!el||el.querySelector('.partTip'))continue
  const box=(catalog[part(id)?.type]?.box||'0 0 128 100').split(' ').map(Number)
  el.insertAdjacentHTML('beforeend','<g class="partTip" data-tip="'+esc(id)+'" transform="translate('+Math.max(box[0]+16,12)+' '+Math.max(box[1]+14,8)+')"><title>'+esc(text)+'</title><circle r="22" fill="transparent"/><path d="M0-10 11 9H-11Z" fill="#ffb300" stroke="#3b2a00" stroke-width="1.4" stroke-linejoin="round"/><path d="M0-3.5V3M0 5.4v.8" stroke="#3b2a00" stroke-width="2.2" stroke-linecap="round" fill="none"/></g>')
  toast(text)
 }
}
{const base=updateModules;updateModules=function(){base();drawTips()}}
