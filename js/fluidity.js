// Fluidité (point 99) : vitesse réelle de la simulation, mesures sur le montage ouvert et sur un montage de référence.
// Les mesures dépendent de l'ordinateur : la référence permet de comparer deux montages sur la même machine.

// Montage de référence : n LED et n résistances sur des plaques de 830 points, deux sorties qui clignotent toutes les 20 ms.
function referenceCircuit(n=50){
 const P=[{id:'cpu',type:'esp',x:0,y:-260}],W=[],plates=Math.max(1,Math.ceil(n/25))
 for(let k=0;k<plates;k++)P.push({id:'BB'+k,type:'full',x:(k%2)*1120,y:Math.floor(k/2)*420})
 for(let i=0;i<n;i++){
  const k=Math.floor(i/25),c=1+(i%25)*2,b='BB'+k,bb=P[1+k]
  P.push({id:'D'+i,type:'led',anodeRight:true,color:'#f3262c',x:bb.x+32+(c-1)*16,y:bb.y-80-(i%4)*20},{id:'R'+i,type:'res',x:bb.x+80+(c-1)*16,y:bb.y+380+(i%4)*20,value:220})
  W.push(['cpu:'+(i%2?'t2':'b4'),b+':j'+c,2,[]],[b+':h'+c,'R'+i+':1',3,[]],['R'+i+':2',b+':a'+c,3,[]],[b+':b'+c,'D'+i+':A',0,[]],['D'+i+':K',b+':-'+(i%25),1,[]])
 }
 for(let k=0;k<plates;k++)W.push(['cpu:b1','BB'+k+':-30',1,[]])
 const src='// Deux sorties en opposition, 25 changements par seconde.\nconst int A = 4, B = 14;\nvoid setup() {\n  pinMode(A, OUTPUT);\n  pinMode(B, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(A, HIGH);\n  digitalWrite(B, LOW);\n  delay(20);\n  digitalWrite(A, LOW);\n  digitalWrite(B, HIGH);\n  delay(20);\n}\n'
 return {name:'Référence · '+n+' LED',parts:P,wires:W,files:{'sketch.ino':src,'main.py':pyExample},activeFile:'sketch.ino'}
}
const median=list=>{const s=list.slice().sort((a,b)=>a-b);return s[s.length>>1]}
const timed=(fn,n=3)=>median(Array.from({length:n},()=>{const t=performance.now();fn();return performance.now()-t}))
// Seuils : une image en 16 ms est fluide, en 50 ms elle saccade ; un redessin complet est perçu au-delà de 100 ms.
const fluidLimits={render:[100,300],drag:[16,50],frame:[16,50],check:[16,100],speed:[.9,.6]}
function fluidGrade(kind,v){const [good,bad]=fluidLimits[kind];return kind==='speed'?(v>=good?'ok':v>=bad?'moyen':'lent'):(v<=good?'ok':v<=bad?'moyen':'lent')}
// Mesure le montage ouvert. Ne touche ni au projet ni à la simulation en cours.
function measureFluidity(){
 const out={parts:parts.length,wires:wires.length,nodes:stage.querySelectorAll('*').length,size:Math.round(JSON.stringify(project()).length/1024)}
 out.render=timed(()=>{latestRoutes.place='';render()})
 out.redraw=timed(render)
 const moving=parts.find(p=>!breadboardTypes.includes(p.type))
 if(moving){const x=moving.x;out.drag=timed(()=>{moving.x+=16;followCables(new Set([moving.id]));stage.getBoundingClientRect()},5);moving.x=x;render()}
 out.frame=timed(()=>{dx+=1;adjust();$('world').getBoundingClientRect()},9);dx-=9;adjust()
 out.check=timed(()=>diagnoseNodes(network(new Set())))
 if(!running&&!vm&&controller()){
  try{prepareRun();const t=performance.now();let n=0;while(performance.now()-t<600&&vm.now<3000){runTo(vm.now+50,false);n++}out.speed=vm.now/Math.max(1,performance.now()-t);out.simulated=Math.round(vm.now)}catch(e){out.simError=e.message}
  halt()
 }else if(running)out.speed=speedRatio
 if(performance.memory)out.memory=Math.round(performance.memory.usedJSHeapSize/1e6)
 return out
}
// Le même relevé sur le montage de référence, puis le projet revient tel quel.
function measureReference(n=50){
 const kept=JSON.stringify({parts,wires,files,activeFile,lab,code:code.value,zoom,dx,dy}),was=running
 if(was)halt()
 try{const d=validateProject(referenceCircuit(n));({parts,wires,files,activeFile}=d);lab={};code.value=files[activeFile];render();centerAll();return measureFluidity()}
 finally{const k=JSON.parse(kept);({parts,wires,files,activeFile,lab,zoom,dx,dy}=k);code.value=k.code;halt();render()}
}
// Vitesse réelle : temps simulé sur temps écoulé, chaque seconde. Sous 70 % pendant trois secondes, un message propose d'en voir la raison.
let speedRatio=1,speedMark=null,slowFor=0,slowTold=false
function watchSpeed(){
 if(!running||!vm||document.hidden){speedMark=null;slowFor=0;if(!vm){slowTold=false;$('speed').textContent='100 %'}return}
 const now=performance.now()
 if(speedMark){
  speedRatio=(vm.now-speedMark.sim)/Math.max(1,now-speedMark.real)
  $('speed').textContent=Math.round(Math.min(1,speedRatio)*100)+' %'
  $('speed').title='Vitesse de la simulation par rapport au temps réel'
  slowFor=speedRatio<.7?slowFor+1:0
  if(slowFor>=3&&!slowTold){slowTold=true;guide('Simulation ralentie : '+Math.round(speedRatio*100)+' % du temps réel.','Pourquoi ?',fluidityPanel)}
 }
 speedMark={sim:vm.now,real:now}
}
const liteMode=()=>prefs.lite==='on'||prefs.lite!=='off'&&parts.length>60
function fluidityPanel(){
 panel('Fluidité du montage',note('Mesures faites sur cet ordinateur. Elles servent à comparer : ce montage, puis un montage de référence de 50 LED et 50 résistances.')+'<div id="fluidOut"></div>'+
  '<div class="pair">'+action('fluidRun','Mesurer ce montage','wave','primary')+action('fluidRef','Comparer à la référence','layers')+'</div>'+
  pick('liteMode','Affichage allégé (sans ombres)',[['auto','Automatique, au-delà de 60 pièces'],['on','Toujours'],['off','Jamais']],prefs.lite||'auto')+
  action('fluidSave','Télécharger les mesures (CSV)','download'),true)
 let mine=null,ref=null
 const ms=v=>v==null?'—':v<1?'< 1 ms':Math.round(v)+' ms'
 const rows=()=>[['Pièces et fils',r=>r.parts+' et '+r.wires],['Éléments dessinés',r=>r.nodes.toLocaleString('fr-FR')],['Redessin complet',r=>ms(r.render),'render'],['Redessin sans tracé des fils',r=>ms(r.redraw),'render'],['Déplacer une pièce (par image)',r=>ms(r.drag),'drag'],['Faire glisser le montage (par image)',r=>ms(r.frame),'frame'],['Contrôle du câblage',r=>ms(r.check),'check'],['Vitesse de simulation',r=>r.speed==null?(r.simError?'erreur':'—'):Math.round(Math.min(1,r.speed)*100)+' % du temps réel'+(r.speed>1?' (plus vite que nécessaire)':''),'speed'],['Mémoire utilisée',r=>r.memory?r.memory+' Mo':'non mesurable ici'],['Taille du projet',r=>r.size+' ko']]
 const cell=(r,[,f,k])=>{if(!r)return '';const v=f(r),g=k&&r[k==='render'?'render':k]!=null?fluidGrade(k,r[k]):'';return '<span class="'+(g==='lent'?'warn':g==='ok'?'ok':'')+'">'+esc(v)+(g==='lent'?' · lent':'')+'</span>'}
 const show=()=>{
  $('fluidOut').innerHTML=elTable(['Mesure','Ce montage',ref?'Référence':''].filter(Boolean),rows().map(row=>[esc(row[0]),cell(mine,row),...(ref?[cell(ref,row)]:[])]))+advice(mine)
 }
 const advice=r=>{
  if(!r)return ''
  const tips=[]
  if(fluidGrade('frame',r.frame)!=='ok'&&!liteMode())tips.push('Active l’affichage allégé : les ombres des pièces coûtent cher en déplacement.')
  if(fluidGrade('render',r.render)==='lent')tips.push('Les fils à angles droits se recalculent à chaque changement. Pose quelques coudes à la main sur les longs fils : ils ne sont plus recalculés.')
  if(r.speed!=null&&r.speed<.6)tips.push('La simulation n’avance pas en temps réel. Retire l’analyseur logique et les pannes prévues si tu ne t’en sers pas : ils imposent un calcul par milliseconde.')
  return tips.length?'<h3>Pistes</h3><ul class="exList">'+tips.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':''
 }
 $('fluidRun').onclick=()=>{notice('Mesure en cours…');setTimeout(()=>{mine=measureFluidity();show();notice('')},30)}
 $('fluidRef').onclick=()=>{notice('Mesure de la référence…');setTimeout(()=>{ref=measureReference(50);if(!mine)mine=measureFluidity();show();notice('')},30)}
 $('liteMode').onchange=()=>{prefs.lite=val('liteMode');persist('ocs-prefs',prefs);applyLite()}
 $('fluidSave').onclick=()=>{
  if(!mine)return notice('Lance d’abord une mesure.')
  const text=[['Mesure','Ce montage','Référence'],...rows().map(row=>[row[0],row[1](mine),ref?row[1](ref):''])].map(r=>r.join(';')).join('\n')
  download(new Blob([text+'\n'],{type:'text/csv'}),'csv','fluidite')
 }
}
function applyLite(){document.body.classList.toggle('lite',liteMode())}
function installFluidity(){
 setInterval(watchSpeed,1000)
 applyLite()
 const base=render
 render=function(){base();applyLite()}
 register('Affichage','Fluidité du montage',fluidityPanel,'wave','lent ralenti performance vitesse mémoire grand circuit référence images par seconde allégé')
 if(typeof viewActions!=='undefined')viewActions.add('Fluidité du montage')
}
