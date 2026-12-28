// Dessin des signaux : zoom, déplacement, curseurs, gestes à la souris, au doigt et au clavier.
// Une partie de la fenêtre de l’analyseur, ouverte par analyserPanel() (trace-panel.js). « cx » réunit ce que les parties partagent.
function traceView(cx){
 const s=scopeOf();refreshLabels()
 const fold=(id,title,body,open)=>`<details id="${id}" ${open?'open':''}><summary>${title}</summary><div class="anBody">${body}</div></details>`
 const d=panel('Analyseur logique',
  '<div class="anBar">'+action('anRun','Lecture / pause','play')+action('anArm','Armer','enclose','primary')+pick('anView','Affichage',[[-1,'En direct']])+'</div><p id="anState" role="status"></p>'+
  '<canvas id="anCanvas" tabindex="0" role="img" aria-label="Chronogramme des voies"></canvas>'+
  '<div class="anBar anZoom">'+b('anLeft','Vers la gauche','left')+b('anOut','Dézoomer','minus')+b('anIn','Zoomer','plus')+b('anRight','Vers la droite','right')+action('anAll','Tout voir')+action('anFollow','Suivre')+'<span class="anGap"></span>'+action('anA','Curseur A')+action('anB','Curseur B')+'</div><output id="anRead"></output>'+
  fold('anTrigBox','Déclenchement','<div id="anTrig"></div>',true)+
  fold('anKeysBox','Voies et noms','<div id="anKeys"></div>')+
  fold('anBusBox','Décoder un bus (UART, I²C, SPI)','<div id="anBus"></div><div id="anFrames"></div>',!!s.bus.kind)+
  fold('anFindBox','Rechercher un événement','<div id="anFind"></div>')+
  fold('anTimeBox','Durée des fonctions et retards','<div id="anTime"></div>')+
  fold('anRefBox','Relevé de référence','<div id="anRef"></div>')+
  fold('anOutBox','Exporter',pair(action('anVcd','VCD · fronts exacts','download'),action('anCsv','CSV · fronts exacts','download'))+note('L’export reprend la fenêtre affichée et les voies choisies, avec leurs noms. Les heures partent du début de la fenêtre.')),true)
 d.classList.add('xl');d.scrollTop=0;analyser.open=true
 let layout=null;cx.drawn=''
 const redraw=()=>{
  const canvas=$('anCanvas');if(!canvas)return
  const src=traceSource(),[from,to]=viewWindow(src),keys=shownKeys()
  layout=drawTrace(canvas,src,{from,to,keys,analog:s.analog,bus:s.bus,cursors:analyser.cursors,found:analyser.found,compare:analyser.compare?.src===analyser.shown?analyser.compare:null})
  $('anFollow').classList.toggle('chosen',analyser.follow);$('anA').classList.toggle('chosen',analyser.active===0);$('anB').classList.toggle('chosen',analyser.active===1)
  $('anAll').disabled=!src.trace.ch.size;$('anFollow').disabled=analyser.shown>=0
  $('anArm').querySelector('span').textContent=analyser.armed?'Désarmer':'Armer';$('anArm').classList.toggle('primary',!analyser.armed)
  const play=running?'Pause':vm?'Reprendre':'Démarrer'
  if($('anRun').dataset.play!==play){$('anRun').dataset.play=play;$('anRun').innerHTML=icon(running?'pause':'play')+'<span>'+play+'</span>';$('anRun').title=play;$('anRun').setAttribute('aria-label',play)}
  const lost=src.trace.lost,n=analyser.segments.length
  $('anState').textContent=(analyser.armed?analyser.hit?'Déclenché à '+traceTime(analyser.hit.hit)+' : '+analyser.hit.why+'. La fenêtre se remplit.':'Armé. J’attends : '+trigText(s.trig)+(s.mode==='each'?' · '+n+' capture'+(n>1?'s':'')+' sur 20':'')+'.':src.hit!=null?'Capture à '+traceTime(src.hit)+' : '+src.why.replace(/\.$/,'')+'.'+(src.short?' La simulation a commencé trop tard pour garder tout l’avant.':''):src.trace.ch.size?running?'En direct. Arme un déclenchement pour figer un instant précis.':'Simulation en pause ou arrêtée : tu lis le dernier essai.':'Lance la simulation pour voir les signaux.')+
   (lost?' '+lost+' trame'+(lost>1?'s':'')+' non dessinée'+(lost>1?'s':'')+' : le programme envoie plus que le bus ne transporte. Coche « Compter la durée des bus ».':'')
  const [a,z]=analyser.cursors,delta=a!=null&&z!=null?z-a:null
  $('anRead').textContent=[a!=null?'A '+traceTime(a):'',z!=null?'B '+traceTime(z):'',delta!=null?'Δt '+traceTime(Math.abs(delta))+(delta?' · '+Number((1000/Math.abs(delta)).toPrecision(4)).toLocaleString('fr-FR')+' Hz':''):''].filter(Boolean).join('   ')||'Touche le chronogramme pour poser le curseur '+'AB'[analyser.active]+'. Glisse pour te déplacer.'
  const cursor=analyser.cursors[analyser.active]
  if(cursor!=null)$('anRead').textContent+='   Niveaux en '+'AB'[analyser.active]+' : '+keys.map(k=>traceLabel(k)+' '+levelText(traceLevel(src.trace,k,cursor))).join(', ')
 }
 const views=()=>{const list=[[-1,'En direct'],...analyser.segments.map((c,i)=>[i,'Capture '+(i+1)+' · '+traceTime(c.hit)])];$('anView').innerHTML=options(list,analyser.shown)}
 const frames=()=>{
  const box=$('anFrames');if(!box||!s.bus.kind)return box&&(box.innerHTML='')
  const src=traceSource(),[from,to]=[analyser.from,analyser.to],all=decodeBus(src.trace,s.bus,src.from,src.to),bad=all.filter(f=>f.error),list=all.filter(f=>f.to>=from&&f.from<=to)
  let html=note(all.length?all.length+' trame'+(all.length>1?'s':'')+' en tout, '+list.length+' dans la fenêtre'+(bad.length?', '+bad.length+' en erreur':'')+'.':'Aucune trame sur ces voies.')
  if(s.bus.kind==='uart'){
   const g=guessBaud(src.trace,s.bus.key,src.from,src.to)
   if(g&&(bad.length||g.baud!==s.bus.baud)&&Math.abs(g.measured/s.bus.baud-1)>.04)html+='<p class="warn">Le plus court niveau dure '+traceTime(1000/g.measured)+' : la voie semble être à '+g.baud.toLocaleString('fr-FR')+' bauds, pas '+s.bus.baud.toLocaleString('fr-FR')+'.</p>'
  }
  if(list.length)html+=elTable(['Heure','Trame'],list.slice(0,40).map(f=>['<button class="link" data-at="'+f.from+'" data-to="'+f.to+'">'+esc(traceTime(f.from))+'</button>','<span class="'+(f.error?'warn':'')+'">'+esc(f.text)+'</span>']))+(list.length>40?note('Les 40 premières. Zoome pour voir les autres.'):'')
  if(box.dataset.html!==html){box.dataset.html=html;box.innerHTML=html}
 }
 const goto=(t,to=t)=>{const now=analyser.to-analyser.from,span=to>t?Math.min(now,(to-t)*25):now;analyser.follow=false;analyser.from=t-span*.3;analyser.to=t+span*.7;analyser.found={t,to};redraw();frames()}
 const zoomAt=(k,at)=>{const src=traceSource(),seen=t=>t!=null&&t>=analyser.from&&t<=analyser.to?t:null,mid=at??seen(analyser.found?.t)??seen(analyser.cursors[analyser.active])??(analyser.from+analyser.to)/2,span=Math.max(.002,Math.min(Math.max(src.to-src.from,10)*1.5,(analyser.to-analyser.from)*k)),f=(mid-analyser.from)/(analyser.to-analyser.from);analyser.follow=analyser.follow&&k>1;analyser.from=mid-span*f;analyser.to=analyser.from+span;redraw();frames()}
 const pan=k=>{const n=(analyser.to-analyser.from)*k;analyser.follow=false;analyser.from+=n;analyser.to+=n;redraw();frames()}
 analyserPanel.refresh=()=>{views();redraw();frames();cx.times()}
 // Commandes principales.
 $('anRun').onclick=()=>{$('run').click();redraw()}
 $('anArm').onclick=()=>{
  if(analyser.armed){analyser.armed=false;analyser.hit=null;redraw();return}
  const problem=trigProblem(s.trig)
  if(problem)return notice(problem)
  Object.assign(analyser,{armed:true,hit:null,segments:[],scanned:vm?vm.now:-1e-9});showCapture(-1);notice('')
  if(!running)$('run').click()
  redraw()
 }
 $('anView').onchange=()=>showCapture(+val('anView'))
 $('anLeft').onclick=()=>pan(-.4);$('anRight').onclick=()=>pan(.4);$('anIn').onclick=()=>zoomAt(.5);$('anOut').onclick=()=>zoomAt(2)
 $('anAll').onclick=()=>{const src=traceSource();analyser.follow=false;analyser.from=src.from;analyser.to=src.to;redraw();frames()}
 $('anFollow').onclick=()=>{analyser.follow=!analyser.follow;redraw()}
 $('anA').onclick=()=>{analyser.active=0;redraw()};$('anB').onclick=()=>{analyser.active=1;redraw()}
 const canvas=$('anCanvas');let grab=null
 canvas.onpointerdown=e=>{grab={x:e.clientX,from:analyser.from,to:analyser.to,moved:false};canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(!grab)return;const move=e.clientX-grab.x;if(Math.abs(move)>5)grab.moved=true;if(grab.moved){const k=(grab.to-grab.from)/(canvas.clientWidth-(layout?.gut||0))*move;analyser.follow=false;analyser.from=grab.from-k;analyser.to=grab.to-k;redraw()}}
 canvas.onpointercancel=()=>grab=null
 canvas.onpointerup=e=>{
  if(!grab)return
  if(grab.moved)frames()
  else if(layout){
   // Le curseur s'accroche au front le plus proche, à moins de 8 points.
   const src=traceSource(),t=layout.T(e.offsetX),near=8*(analyser.to-analyser.from)/canvas.clientWidth
   let best=t,gap=near
   for(const k of shownKeys())for(const v of traceEdges(src.trace,k,t-near,t+near))if(Math.abs(v.t-t)<gap){gap=Math.abs(v.t-t);best=v.t}
   analyser.follow=analyser.follow&&running;analyser.cursors[analyser.active]=Math.max(0,best);redraw();cx.times()
  }
  grab=null
 }
 canvas.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoomAt(e.deltaY>0?1.25:.8,layout?.T(e.offsetX))}else if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();pan(e.deltaX/canvas.clientWidth)}},{passive:false})
 canvas.onkeydown=e=>{const k={ArrowLeft:()=>pan(-.1),ArrowRight:()=>pan(.1),'+':()=>zoomAt(.5),'=':()=>zoomAt(.5),'-':()=>zoomAt(2),Home:()=>$('anAll').click()}[e.key];if(k){e.preventDefault();k()}}
 Object.assign(cx,{s,redraw,frames,goto,views,canvas})
}
