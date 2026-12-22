// Message de démarrage : mettre le studio sur l'écran d'accueil, pour l'avoir en plein écran sans barre d'adresse.
// Il s'affiche une seule fois, sur téléphone et tablette. L'Atelier permet de le revoir.
const homeTipKey='ocs-astuce-accueil'
let homePrompt=null
// Android donne parfois un vrai bouton d'installation : on le garde pour le proposer nous-mêmes.
addEventListener('beforeinstallprompt',e=>{e.preventDefault();homePrompt=e})
const fromHomeScreen=()=>!!navigator.standalone||matchMedia('(display-mode: standalone)').matches
function homeDevice(ua=navigator.userAgent,platform=navigator.platform,touches=navigator.maxTouchPoints){
 // Un iPad se présente comme un Mac : seul le nombre de doigts les distingue.
 if(/iP(hone|ad|od)/.test(ua)||/Mac/.test(platform)&&touches>1)return /Safari\//.test(ua)?'apple':'apple-integre'
 return /Android/.test(ua)?'android':''
}
function homeSteps(device){
 const add=['addHome','Choisis <b>Sur l’écran d’accueil</b>.'],open=['check','Touche <b>Ajouter</b>, puis ouvre le studio avec sa nouvelle icône.']
 if(device==='android')return [['more','Ouvre le menu <b>⋮</b> du navigateur.'],['addHome','Choisis <b>Ajouter à l’écran d’accueil</b>.'],open]
 if(device==='apple-integre')return [['expand','Ouvre d’abord cette page dans <b>Safari</b>.'],['share','Touche <b>Partager</b>.'],add]
 return [['share','Touche <b>Partager</b>. Pas visible ? Ouvre le menu à côté de l’adresse.'],['addHome','Choisis <b>Sur l’écran d’accueil</b>, parfois rangé sous <b>En voir plus</b>.'],open]
}
function homeTip(device=homeDevice()||'apple'){
 $('homeTip')?.remove()
 const box=document.createElement('section')
 box.id='homeTip';box.setAttribute('role','dialog');box.setAttribute('aria-labelledby','homeTipTitle')
 // iPhone et iPad : l'appli de l'écran d'accueil a son propre stockage.
 const keep=device.startsWith('apple')&&savedProjects().some(p=>p.size)
 box.innerHTML='<header><h2 id="homeTipTitle">Le studio en plein écran</h2>'+b('homeTipClose','Fermer','close')+'</header>'+
  '<p>Mets-le sur ton écran d’accueil : il s’ouvre comme une appli, sans barre d’adresse.</p>'+
  (homePrompt?'':'<ol>'+homeSteps(device).map(([i,text])=>'<li>'+icon(i)+'<span>'+text+'</span></li>').join('')+'</ol>')+
  (keep?'<p class="keep">Tes projets restent dans ce navigateur. Pour en garder un, exporte-le avant.</p>':'')+
  (homePrompt?action('homeTipAdd','Ajouter à l’écran d’accueil','addHome','primary'):action('homeTipDone','J’ai compris','','primary'))
 document.body.append(box)
 const close=()=>{box.remove();persist(homeTipKey,true)}
 $('homeTipClose').onclick=close
 if($('homeTipDone'))$('homeTipDone').onclick=close
 if($('homeTipAdd'))$('homeTipAdd').onclick=()=>{homePrompt.prompt();homePrompt=null;close()}
 box.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close()}}
}
function installHomeTip(){
 if(!homeDevice()||fromHomeScreen()||!location.protocol.startsWith('http')||readStore(homeTipKey,false))return
 // Un message d'erreur ou un exercice passe avant : l'astuce attendra le prochain démarrage.
 if(viewOnly||$('exoBar')||$('guide')?.hidden===false)return
 homeTip()
}
register('Affichage','Mettre le studio sur l’écran d’accueil',()=>{closePanel();homeTip()},'addHome','plein écran barre d’adresse installer application appli iPhone iPad Android PWA')
