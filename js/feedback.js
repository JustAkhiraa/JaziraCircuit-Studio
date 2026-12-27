// Un essai complet accessible sans viser une broche.
const testButton=()=>parts.find(p=>['smallButton','button'].includes(p.type))||parts.find(p=>p.type==='touchPad')
const testButtonArt=()=>stage.querySelector('#world > [data-id="'+CSS.escape(testButton()?.id||'')+'"]')
const testLED=()=>parts.find(p=>p.type==='led')
let pulseTimer,lastResult='',heldKey=false,placement=null,failedWire=-1
function installFeedback(){
 $('editorFoot').insertAdjacentHTML('beforebegin',
 '<section id="bench"><div id="reading" role="status"></div>'+
 b('tryButton','Simuler un appui sur le bouton (B)','play','Tester le bouton <kbd>B</kbd>')+'</section>')
 $('canvas').insertAdjacentHTML('beforeend','<div id="guide" hidden></div>')
 $('tryButton').onclick=pulse
 $('mobile').insertAdjacentHTML('beforeend',b('trial','Tester le bouton','play','Tester'))
 $('trial').onclick=()=>{showCanvas();pulse()}
 $('code').setAttribute('aria-describedby','line')
 $('state').setAttribute('role','status')
 $('saved').setAttribute('role','status')
 $('stage').setAttribute('aria-label','Montage. Touche B pour essayer le bouton.')
 document.addEventListener('keydown',e=>{
 if($('popup')?.open||e.target.matches('input,textarea,select')||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.key.toLowerCase()==='b'&&!e.repeat){
 e.preventDefault()
 heldKey=true
 trialStart()
 }
 if(e.key==='Escape'){placement=null;hideGuide();clearFault();if(!vm)state('Prêt')}
 if(part(selected)?.locked)return; if(e.key==='Enter'&&selected&&part(selected)&&e.target===stage)$('moveTo')?.click()
 if(schematic)return // Sur le schéma, les flèches déplacent le symbole (plan-edit.js).
 const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowRight:[1,0],ArrowLeft:[-1,0]}[e.key]
 const p=part(selected)
 if(p&&delta&&e.target===stage){
 e.preventDefault()
 remember()
 const step=e.altKey?.8:e.shiftKey?1:16
 p.x+=delta[0]*step;p.y+=delta[1]*step
 changed()
 }
 })
 window.addEventListener('keyup',e=>{
 if(e.key.toLowerCase()==='b'&&heldKey){
 heldKey=false
 clearTimeout(pulseTimer)
 pulseTimer=setTimeout(trialEnd,lab.exercise===3?0:100)
 }
 })
 window.addEventListener('blur',trialEnd)
 updateReading({})
}
function updateReading(values){
 if(!$('bench'))return
 const led=testLED(),hasButton=!!testButton()
 $('bench').hidden=!led&&!hasButton
 $('trial').hidden=$('tryButton').hidden=!hasButton
 // Le mot suit la pièce : bouton, ou touche tactile.
 const word=testButton()?.type==='touchPad'?'la touche':'le bouton'
 if(hasButton&&$('tryButton').dataset.word!==word){$('tryButton').dataset.word=word;$('tryButton').innerHTML=$('tryButton').innerHTML.replace(/Tester l[ea] \w+/,'Tester '+word);$('trial').title='Tester '+word}
 let n=values[led?.id]||0
 let result=led?(n>0?'LED allumée':'LED éteinte'):''
 const flow=io?.shown?.currents||io?.currents
 let ma=io&&vm?flow[led?.id]||0:0
 let detail=vm&&led&&flow[led.id]===null?'Ajouter 220 Ω':vm&&led?(ma*1000).toLocaleString('fr-FR',{maximumFractionDigits:2})+' mA':''
 if(vm&&led&&!n&&detail&&vm.now>300){
 // La broche se cherche une fois par lancement : elle ne change pas pendant la lecture.
 if(io.ledPin===undefined)io.ledPin=ledPin(io,led)
 if(io.ledPin!=null&&pinIdle(io,io.ledPin))detail='GPIO '+io.ledPin+' jamais commandée'
 }
 const lamps=parts.filter(p=>p.type==='led')
 if(lamps.length>1){
 const all=lamps.filter(p=>values[p.id]>0)
 n=all.length
 result=n+' LED sur '+lamps.length
 detail=all.length?all.map(tag).join(' · '):'Toutes éteintes'
 if(lamps.length===7&&lamps.every(p=>/^L[2-8]$/.test(p.id))&&vm?.log.length){
 const draws=vm.log.map(v=>v.text.trim()).filter(v=>/^[1-6]$/.test(v))
 if(draws.length){result=n?'Dé · '+n:'Pause entre les lancers';detail=Math.min(36,draws.length)+' / 36 · '+draws.slice(-6).join('  ')}
 }
 }
 const key=[result,detail,!!vm,pressed.has(testButton()?.id)].join(':')
 if(key===lastResult)return
 lastResult=key
 $('reading').innerHTML=led?'<span class="lamp"></span><div>'+result+(detail?'<small>'+detail+'</small>':'')+'</div>':''
 $('reading').style.setProperty('--led',led?.color||'#aaa')
 $('reading').classList.toggle('on',n>0)
 $('tryButton').classList.toggle('holding',pressed.has(testButton()?.id))
 $('trial').classList.toggle('holding',pressed.has(testButton()?.id))
 $('canvas').classList.toggle('testing',!!vm&&hasButton)
 if(innerWidth<=1010&&vm&&led){
 $('counts').textContent=result+' · '+detail
 }
}
function trialStart(){
 if(!testButton())return
 if(!running)$('run').click()
 if(!running)return
 clearTimeout(pulseTimer)
 pressed.add(testButton().id)
 testButtonArt()?.classList.add('pushed')
}
function trialEnd(){
 pressed.delete(testButton()?.id)
 testButtonArt()?.classList.remove('pushed')
}
function pulse(){
 trialStart()
 pulseTimer=setTimeout(trialEnd,1200)
}
function guide(message,action,callback,isError=false){
 $('toast').hidden=true
 const el=$('guide')
 el.hidden=false
 el.className=isError?'problem':''
 el.setAttribute('role',isError?'alert':'status')
 el.innerHTML=icon(isError?'bolt':'wire')+'<span>'+escapeText(message)+'</span>'+(action?b('action',action,'',action):'')+b('dismiss','Fermer','close')
 if(action)$('action').onclick=()=>{hideGuide();callback()}
 $('dismiss').onclick=()=>{
 if(drawing){drawing=null;render()}
 placement=null
 hideGuide()
 }
}
function hideGuide(){if($('guide')){$('guide').hidden=true;$('guide').replaceChildren()}if(wireRoom)roomForWire(false)}
function clearFault(){
 $('fault')?.remove()
 stage.querySelectorAll('.bad').forEach(el=>el.classList.remove('bad'))
 failedWire=-1
 $('highlight').querySelector('.mistake')?.classList.remove('mistake')
}
function diagnose(error){
 showCanvas()
 document.body.classList.remove('focusCode')
 if(error.short){
 // Chercher une liaison dont le retrait isolerait le défaut.
 for(let i=wires.length-1;i>=0;i--){
 try{
 let net=network(new Set(),i)
 Object.assign(net.level,io.level)
 net.lights()
 failedWire=i
 break
 }catch{}
 }
 if(failedWire!==-1){
 const wire=wires[failedWire]
 const name=ref=>{
 const [id,n]=ref.split(':')
 const pin=pins[part(id).type].find(p=>p.id===n)
 return pin.name||pin.id
 }
 stage.querySelector('[data-wire="'+failedWire+'"]')?.classList.add('bad')
 guide('Court-circuit entre '+name(wire[0])+' et '+name(wire[1])+'.','Retirer ce fil',()=>{
 remember();wires.splice(failedWire,1);changed()
 toast('Fil retiré. Tu peux annuler ce geste.')
 },true)
 }else guide(error.message,'',null,true)
 }else if(error.empty)guide(error.message,'Choisir une carte',()=>newDesign(),true)
 else if(/^Puce «/.test(error.message)&&typeof chipPanel==='function')guide(error.message,'Voir les puces',chipPanel,true)
 else{
 // L'erreur peut venir d'un autre fichier du projet : il s'ouvre à la bonne ligne.
 const at=errorPlace(error),line=at.line,here=!at.file||files[at.file]!=null
 if(at.file&&here)lookFile(at.file)
 const row=line&&here&&$('highlight').children[line-1]
 if(row)row.classList.add('mistake')
 guide((line?(!at.file||['sketch.ino','main.py'].includes(at.file)?'Ligne ':at.file+', ligne ')+line+' · ':'')+(typeof cppOrigin==='function'&&!isPy()&&!/^Puce «/.test(error.message)?cppOrigin(error)+' · ':'')+error.message,'Voir le code',()=>{
 openTool('program')
 if(innerWidth<=1010)mobileView('edit')
 code.focus()
 if(!row)return
 const offset=code.value.split('\n').slice(0,line-1).reduce((a,s)=>a+s.length+1,0)
 code.setSelectionRange(offset,offset+code.value.split('\n')[line-1].length)
 $('editor').scrollTop=Math.max(0,row.offsetTop-65)
 },true)
 }
}
function wiringHelp(pin){
 const label=pin.dataset.name
 guide('Départ '+label+(matchMedia('(pointer:coarse)').matches?' · Touche la pièce d’arrivée.':' · Clique sur la broche d’arrivée.'),'Annuler',()=>{drawing=null;render()})
 const colors=document.createElement('div')
 colors.id='palette'
 palette.forEach((c,i)=>{
 const btn=document.createElement('button')
 btn.style.setProperty('--color',c)
 btn.title=['Rouge','Noir','Vert','Bleu','Orange','Violet','Rose','Turquoise','Gris'][i]+' ('+(i+1)+')'
 btn.setAttribute('aria-label',btn.title)
 btn.setAttribute('aria-pressed',i===drawing.c)
 btn.onclick=()=>chooseColor(i)
 colors.append(btn)
 })
 $('guide').prepend(colors)
 roomForWire(true)
}
function chooseColor(i){
 drawing.c=i
 $('palette')?.querySelectorAll('button').forEach((el,k)=>el.setAttribute('aria-pressed',k===i))
 if(drawing.end)previewCable()
}
function moveByClick(p,message='Choisis la nouvelle position.'){
 placement=p
 $('props').hidden=true
 guide(message,'Annuler',()=>{placement=null;properties()})
}
function placeHere(e){
 // Une pièce à deux bornes posée sur un fil le coupe et s'y raccorde.
 const wire=!schematic&&canInsert(placement.type)&&!wires.some(w=>w.slice(0,2).some(r=>r.split(':')[0]===placement.id))&&e.target.closest?.('[data-wire]')
 if(wire){
  const kept=placement;placement=null;hideGuide()
  return placeOnWire(kept.type,+wire.dataset.wire,point(e),kept)
 }
 remember()
 let [x,y]=point(e,true)
 let [a,b,w,h]=catalog[placement.type].box.split(' ').map(Number)
 const [cx,cy]=position(placement,a+w/2,b+h/2)
 placement.x+=x-cx;placement.y+=y-cy
 alignLegs(placement)
 placement=null
 changed()
}
