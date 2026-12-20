// Disposition de l'atelier par projet (point 98) : zoom, position du montage, panneaux, onglet, fichier et ligne du code.
// Rangée à part, sous ocs-dispositions : elle ne quitte jamais l'ordinateur avec le projet.
const layoutKey='ocs-dispositions'
let layoutTimer=0,layoutReady=false
function layoutState(){
 const r=stage.getBoundingClientRect()
 return {zoom:Math.round(zoom*1000)/1000,dx:Math.round(dx),dy:Math.round(dy),w:Math.round(r.width),h:Math.round(r.height),size:sizeClass().width,
  schema:!!schematic,tool,view:[...$('mobile').children].find(el=>el.classList.contains('active'))?.id||'work',
  code:document.body.classList.contains('focusCode'),lib:document.body.classList.contains('hideLib'),grid,snap,
  file:activeFile,line:code.selectionStart,scroll:Math.round($('editor').scrollTop),at:Date.now()}
}
// Un réglage reçu d'un ancien studio ou abîmé est ignoré champ par champ.
function cleanLayout(s){
 if(!s||typeof s!=='object')return null
 const num=(v,a,b)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):undefined
 return {zoom:num(s.zoom,.25,5)??1,dx:num(s.dx,-1e5,1e5)??0,dy:num(s.dy,-1e5,1e5)??0,w:num(s.w,0,1e4)??0,h:num(s.h,0,1e4)??0,size:['compacte','moyenne','large'].includes(s.size)?s.size:'',
  schema:!!s.schema,tool:['program','serial','scope'].includes(s.tool)?s.tool:'program',view:['work','components','edit'].includes(s.view)?s.view:'work',
  code:!!s.code,lib:!!s.lib,grid:s.grid!==false,snap:s.snap!==false,file:typeof s.file==='string'?s.file:'',line:num(s.line,0,3e5)??0,scroll:num(s.scroll,0,1e7)??0,at:num(s.at,0,1e14)??0}
}
function saveLayout(){
 if(!layoutReady||viewOnly||!$('world'))return
 const all=readStore(layoutKey,{}),list=Object.entries({...all,[storageKey]:layoutState()}).sort((a,b)=>(b[1].at||0)-(a[1].at||0)).slice(0,60)
 try{localStorage.setItem(layoutKey,JSON.stringify(Object.fromEntries(list)))}catch{}
}
const laterLayout=()=>{clearTimeout(layoutTimer);layoutTimer=setTimeout(saveLayout,700)}
// Même taille d'écran : tout revient à l'identique. Autre taille : les panneaux reviennent, le montage est recentré.
function restoreLayout(){
 const s=cleanLayout(readStore(layoutKey,{})[storageKey])
 if(!s)return false
 grid=s.grid;snap=s.snap;$('grid').classList.toggle('active',grid);$('magnet').classList.toggle('active',snap)
 if(s.file&&files[s.file]&&s.file!==activeFile)switchFile(s.file)
 if(s.lib!==document.body.classList.contains('hideLib'))$('collapse').click()
 if(s.schema)switchView(true)
 if(s.tool!=='program')openTool(s.tool)
 const same=s.size===sizeClass().width,r=stage.getBoundingClientRect()
 if(same&&s.view!=='work'&&innerWidth<=1010)mobileView(s.view)
 if(same&&s.code&&innerWidth>1010)focusCode()
 try{code.setSelectionRange(s.line,s.line);$('editor').scrollTop=s.scroll}catch{}
 if(same&&Math.abs(r.width-s.w)<=s.w*.15&&Math.abs(r.height-s.h)<=s.h*.15){zoom=s.zoom;dx=s.dx;dy=s.dy;adjust()}
 else if(parts.length)requestAnimationFrame(centerAll)
 return true
}
function forgetLayout(key){const all=readStore(layoutKey,{});if(all[key]){delete all[key];persist(layoutKey,all)}}
function installWorkspace(restore){
 // Premier affichage d'un projet, exemple compris : le montage entier est visible.
 if(restore&&!restoreLayout()&&parts.length)requestAnimationFrame(centerAll)
 layoutReady=true
 const base=adjust
 adjust=function(){base();laterLayout()}
 for(const id of ['program','serial','scope','work','components','edit','only','expand','collapse','schema','circuit','grid','magnet'])$(id)?.addEventListener('click',laterLayout)
 code.addEventListener('keyup',laterLayout);code.addEventListener('click',laterLayout);$('editor').addEventListener('scroll',laterLayout,{passive:true})
 addEventListener('pagehide',saveLayout)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)saveLayout()})
}
