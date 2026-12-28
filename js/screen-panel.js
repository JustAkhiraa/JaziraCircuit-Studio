// Écran en grand : l'image d'un écran du montage à sa vraie définition, droite même si le programme l'a tournée.
// Sur l'écran tactile, le doigt ou la souris agit comme sur la dalle.
const bigScreens=()=>parts.filter(p=>['tft','touch','oled','nokia','paper'].includes(p.type))
let bigScreen=''
// Quarts de tour à faire pour remettre droite l'image de l'ILI9341 : 0, 1, 2 ou 3.
const uprightTurn=f=>({72:0,64:0,40:1,32:1,136:2,128:2,232:3,224:3})[f?.mad]??0
function screenFrame(p){
 if(!vm)return null
 if(p.type!=='oled')return vm.rasters?.get(p.id)||null
 return vm.pixels&&moduleReady(p)&&busReady(p)?{w:128,h:64,version:vm.version||0,pixels:Uint32Array.from(vm.pixels,v=>v?0x78deff:0)}:null
}
function screenState(p){
 if(!vm)return 'Démarre la simulation pour voir l’image.'
 if(p.type==='tft'||p.type==='touch'){
  const list=[...(vm.tfts||[])],why=list.length&&!list.some(s=>!tftWhy(vm,s,p))?tftWhy(vm,list[0],p):''
  if(why)return why
  if(!screenFrame(p))return 'Aucun dessin reçu.'
  if(screenLight(p)<.02)return 'LED est à 0 : le rétroéclairage est éteint.'
  const back=io.voltage(p.id+':LED');if(back==null||back<2&&signalPin(p,'LED')==null)return 'Image reçue. LED n’est pas alimentée : un vrai module resterait noir.'
  const issue=list.some(s=>s.setup)?tftSetupIssue(files):'';return 'Image reçue.'+(list.some(s=>s.guess)?' Le studio a pris les broches de ton câblage.':'')+(issue?' '+issue:'')
 }
 return screenFrame(p)?'Image reçue.':'Aucun dessin reçu.'
}
// Fichier de réglage attendu par TFT_eSPI, écrit d'après le câblage.
function tftSetupFile(p){
 const at=k=>signalPin(p,k,network(new Set()))
 return ['#define ILI9341_DRIVER',...[['MISO','MISO'],['MOSI','MOSI'],['SCLK','SCK'],['CS','CS'],['DC','D/C'],['RST','RST']].map(([a,b])=>'#define TFT_'+a+' '+(at(b)??-1)),'#define LOAD_GLCD','#define LOAD_FONT2','#define LOAD_FONT4','#define LOAD_FONT6','#define LOAD_FONT7','#define LOAD_FONT8','#define SPI_FREQUENCY 27000000',''].join('\n')
}
function screenPanel(id=bigScreen){
 const list=bigScreens()
 if(!list.length){panel('Écran en grand',note('Ajoute un écran au montage : OLED, TFT couleur, Nokia 5110 ou papier électronique.')+action('bsEx','Exemples','book'));$('bsEx').onclick=()=>exampleGallery();return}
 const p=list.find(x=>x.id===id)||list[0],color=p.type==='tft'||p.type==='touch',espi=color&&Object.values(files).some(t=>/\bTFT_eSPI\b/.test(t));bigScreen=p.id
 panel('Écran en grand',(list.length>1?pick('bsPick','Écran',list.map(x=>[x.id,x.id+' · '+(library[x.type]?.name||catalog[x.type]?.name||x.type)]),p.id):'')+
  '<div class="bigScreen"><canvas id="bsView" role="img" aria-label="'+esc('Image de l’écran '+p.id)+'"></canvas></div><p id="bsState" role="status"></p>'+(p.type==='touch'?note('Touche l’image : la dalle le signale au programme.'):'')+
  '<div class="anTools">'+action('bsRun',running?'Pause':'Démarrer',running?'pause':'play','primary')+action('bsSave','Enregistrer l’image','download')+(espi?action('bsSetup','User_Setup.h','code'):'')+'</div>',true)
 const view=$('bsView');let seen='',turn=0,frame=null
 const draw=()=>{
  frame=screenFrame(p);turn=color?uprightTurn(frame):0
  const size=frame?[frame.w,frame.h]:color?[240,320]:p.type==='nokia'?[84,48]:p.type==='paper'?[296,128]:[128,64],[w,h]=turn&1?[size[1],size[0]]:size
  const key=[frame?.version,turn,w,h,frame?.off,screenLight(p)].join();if(key===seen)return
  seen=key;view.width=w;view.height=h;view.style.setProperty('--ratio',w/h);view.classList.toggle('dots',w<200)
  const c=view.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,w,h)
  if(!frame)return
  c.globalAlpha=color?screenLight(p):1
  // Rotation 1 : le haut de l'image est à droite de la dalle ; on tourne d'un quart de tour vers la gauche.
  if(turn===1){c.translate(0,h);c.rotate(-Math.PI/2)}else if(turn===2){c.translate(w,h);c.rotate(Math.PI)}else if(turn===3){c.translate(w,0);c.rotate(Math.PI/2)}
  c.drawImage(rasterCanvas(frame),0,0)
 }
 livePanel('bsState',el=>{draw();const s=screenState(p);if(el.textContent!==s)el.textContent=s})
 $('bsRun').onclick=()=>{$('run').click();screenPanel(p.id)}
 $('bsSave').onclick=()=>view.toBlob(b=>b&&download(b,'png','ecran-'+p.id.replace(/[^\w-]/g,'')))
 if($('bsPick'))$('bsPick').onchange=()=>screenPanel($('bsPick').value)
 if($('bsSetup'))$('bsSetup').onclick=()=>download(new Blob([tftSetupFile(p)],{type:'text/plain'}),'h','User_Setup')
 if(p.type!=='touch')return
 view.classList.add('touch');let down=false
 const touch=e=>{
  const r=view.getBoundingClientRect(),x=Math.max(0,Math.min(.999,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(.999,(e.clientY-r.top)/r.height))
  // De l'image droite vers la dalle, toujours en hauteur.
  const [u,v]=turn===1?[1-y,x]:turn===2?[1-x,1-y]:turn===3?[y,1-x]:[x,y]
  p.xAxis=Math.min(239,Math.floor(u*240));p.yAxis=Math.min(319,Math.floor(v*320))
 }
 const up=()=>{if(!down)return;down=false;p.xAxis=p.yAxis=-1}
 view.onpointerdown=e=>{if(!running){notice('Démarre la simulation pour toucher l’écran.');return}e.preventDefault();down=true;view.setPointerCapture(e.pointerId);touch(e)}
 view.onpointermove=e=>{if(down)touch(e)}
 view.onpointerup=view.onpointercancel=view.onlostpointercapture=up
}
register('Simulation','Écran en grand',()=>screenPanel(),'expand','TFT ILI9341 OLED tactile zoom image couleur')
